import type { Deps } from './deps.ts';
import { estimatePromptTokens, fitToContext, toUpstreamBody, upstreamHeaders } from './execute.ts';
import type { ModelInfo } from '../providers/types.ts';
import { virtualProfile, type ChainResult, type VirtualProfile } from './router.ts';

const FALSEY = new Set(['false', '0', 'no', 'off']);
const TRUTHY = new Set(['true', '1', 'yes', 'on', 'strict']);

function boolField(body: Record<string, unknown>, names: string[], fallback: boolean): boolean {
  for (const name of names) {
    const value = body[name];
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      if (FALSEY.has(normalized)) return false;
      if (TRUTHY.has(normalized)) return true;
    }
  }
  return fallback;
}

export class NoModelError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string) {
    super(code);
    this.name = 'NoModelError';
    this.status = status;
    this.code = code;
  }
}

export class UpstreamFailureError extends Error {
  attempts: string[];

  constructor(attempts: string[]) {
    super('all models failed');
    this.name = 'UpstreamFailureError';
    this.attempts = attempts;
  }
}

export interface StreamItem {
  model: ModelInfo;
  requested: string;
  profile: VirtualProfile;
  chunk: Record<string, unknown>;
}

function chatUrl(model: ModelInfo): string {
  return `${model.baseUrl.replace(/\/+$/, '')}/chat/completions`;
}

/** Budget until the first *real* token: it grows with the prompt size. */
function ttftBudgetMs(minContext: number): number {
  return Math.min(30_000, 10_000 + Math.ceil(minContext / 25_000) * 1_000);
}

function deltaOf(chunk: Record<string, unknown>): {
  delta: Record<string, unknown>;
  finish: string | null;
} {
  const first = ((chunk.choices as Array<Record<string, unknown>>) ?? [])[0];
  return {
    delta: (first?.delta ?? {}) as Record<string, unknown>,
    finish: (first?.finish_reason ?? null) as string | null,
  };
}

/**
 * Streaming with "zero-commit" failover: while no real content has been emitted
 * to the client, a failure or an exceeded TTFT allows jumping to the next
 * candidate without breaking the connection. Reasoning fragments are deferred
 * and only sent if the model produced no text.
 */
export async function* streamChat(
  deps: Deps,
  body: Record<string, unknown>,
  signal: AbortSignal,
  decisionOverride?: ChainResult,
): AsyncGenerator<StreamItem> {
  body = fitToContext(deps, body).body;
  const requested = typeof body.model === 'string' && body.model.trim() ? body.model : 'auto';
  const profile = virtualProfile(requested);
  const allowFallback = boolField(body, ['brain_fallback', 'neuron_fallback', 'freeport_fallback'], true);
  const strict = boolField(body, ['brain_strict', 'neuron_strict'], false);
  const hasTools = Array.isArray(body.tools) && body.tools.length > 0;
  const minContext = estimatePromptTokens(body);

  const decision =
    decisionOverride ??
    (strict
      ? deps.router.chain(requested, allowFallback, hasTools, minContext)
      : deps.router.chainLenient(requested, allowFallback, hasTools, minContext));

  if (!decision.chain.length) {
    throw new NoModelError(
      decision.error === 'paid-only' ? 400 : decision.error === 'context-too-large' ? 413 : 404,
      decision.error ?? 'not-found',
    );
  }

  const attempts: string[] = [];

  const passes: ModelInfo[][] = [decision.chain];
  const emergency = deps.router.emergencyCandidates(3, hasTools, minContext);
  if (emergency.length) passes.push(emergency);

  for (const models of passes) {
    for (const candidate of models) {
    if (signal.aborted) return;
    if (deps.router.isProviderCooling(candidate.provider)) continue;

    deps.router.noteRequest(candidate.key);

    if (!deps.limits.tryAcquire(candidate.provider)) {
      attempts.push(`${candidate.key}: provider saturated (local limit)`);
      continue;
    }

    const budget = ttftBudgetMs(minContext);
    const candidateAbort = new AbortController();
    const ttftTimeout = setTimeout(() => candidateAbort.abort(), budget);
    const onParentAbort = (): void => candidateAbort.abort();
    signal.addEventListener('abort', onParentAbort, { once: true });

    const t0 = Date.now();
    let response: Response;

    try {
      response = await fetch(chatUrl(candidate), {
        method: 'POST',
        headers: upstreamHeaders(candidate, deps),
        body: toUpstreamBody(body, candidate),
        signal: candidateAbort.signal,
      });
    } catch (error) {
      clearTimeout(ttftTimeout);
      signal.removeEventListener('abort', onParentAbort);
      if (signal.aborted) return;

      const message = error instanceof Error ? error.message : String(error);
      const isTimeout = candidateAbort.signal.aborted && !signal.aborted;
      const desc = isTimeout ? `timeout TTFT (${budget}ms)` : message;
      attempts.push(`${candidate.key}: ${desc}`);
      deps.usage.record(candidate.key, { ok: false, status: 0, error: desc });
      deps.router.penalize(candidate, 0);
      continue;
    }

    if (!response.ok || !response.body) {
      clearTimeout(ttftTimeout);
      signal.removeEventListener('abort', onParentAbort);
      const text = (await response.text().catch(() => '')).slice(0, 400);
      const resetAt = Number(response.headers.get('x-ratelimit-reset')) || undefined;
      attempts.push(`${candidate.key}: ${response.status} ${text}`);
      deps.usage.record(candidate.key, { ok: false, status: response.status, error: text });
      deps.router.penalize(candidate, response.status, text, resetAt);
      deps.metrics.record(0, true);
      deps.limits.release(candidate.provider);
      continue;
    }

    const STREAM_IDLE_MS = Number(process.env.BRAIN_STREAM_IDLE_MS ?? '60000') || 0;
    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    const armIdle = (): void => {
      if (idleTimer) clearTimeout(idleTimer);
      if (STREAM_IDLE_MS > 0) idleTimer = setTimeout(() => candidateAbort.abort(), STREAM_IDLE_MS);
    };
    armIdle();

    const reader = (response.body as ReadableStream<Uint8Array>).getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let tokensIn = 0;
    let tokensOut = 0;
    /** true when the client has already received content or a tool call. */
    let committed = false;
    let sawFinish = false;
    const deferred: Array<Record<string, unknown>> = [];

    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        armIdle();

        buffer += decoder.decode(value, { stream: true });
        let index: number;

        while ((index = buffer.indexOf('\n\n')) !== -1) {
          const block = buffer.slice(0, index);
          buffer = buffer.slice(index + 2);

          for (const line of block.split('\n')) {
            if (!line.startsWith('data:')) continue;
            const data = line.slice(5).trim();
            if (!data || data === '[DONE]') continue;

            let chunk: Record<string, unknown>;
            try {
              chunk = JSON.parse(data) as Record<string, unknown>;
            } catch {
              continue; // incomplete fragment
            }
            chunk.model = profile;

            const usage = chunk.usage as { prompt_tokens?: number; completion_tokens?: number } | undefined;
            if (usage) {
              tokensIn = usage.prompt_tokens ?? tokensIn;
              tokensOut = usage.completion_tokens ?? tokensOut;
            }

            const { delta, finish } = deltaOf(chunk);
            const content = typeof delta.content === 'string' ? delta.content : '';
            const calls = Array.isArray(delta.tool_calls) ? (delta.tool_calls as unknown[]) : [];
            const hasContent = content.length > 0;
            const hasCalls = calls.length > 0;

            if (hasContent || hasCalls) {
              committed = true;
              clearTimeout(ttftTimeout);
              deferred.length = 0; // the reasoning is no longer needed
              yield { model: candidate, requested, profile, chunk };
              continue;
            }

            const reasoning = delta.reasoning ?? delta.reasoning_content;
            if (typeof reasoning === 'string' && reasoning.trim()) {
              const clone = { ...chunk };
              const first = ((clone.choices as Array<Record<string, unknown>>) ?? [])[0];
              if (first) {
                first.delta = { ...((first.delta ?? {}) as Record<string, unknown>), content: reasoning };
              }
              deferred.push(clone);
              continue;
            }

            if (finish) {
              sawFinish = true;
              if (committed) {
                clearTimeout(ttftTimeout);
                yield { model: candidate, requested, profile, chunk };
              } else {
                deferred.push(chunk);
              }
              continue;
            }
            // Empty or whitespace-only chunks: they are not forwarded (they break clients and
            // falsify the failover commit).
          }
        }
      }

      // Model that only emitted reasoning: delivered at the end as text.
      if (!committed && deferred.length > 0) {
        for (const pending of deferred) {
          committed = true;
          const first = ((pending.choices as Array<Record<string, unknown>>) ?? [])[0];
          if (first) first.finish_reason = null;
          yield { model: candidate, requested, profile, chunk: pending };
        }
        const closing = {
          id: `chatcmpl-${Date.now().toString(36)}`,
          object: 'chat.completion.chunk',
          created: Math.floor(Date.now() / 1000),
          model: profile,
          choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
        };
        yield { model: candidate, requested, profile, chunk: closing };
      } else if (committed && !sawFinish) {
        // Some providers close without finish_reason. It is synthesized so that
        // agents (Codex, DSH, Claude Code) do not abort with
        // "Stream ended without finish_reason".
        yield {
          model: candidate,
          requested,
          profile,
          chunk: {
            id: `chatcmpl-${Date.now().toString(36)}`,
            object: 'chat.completion.chunk',
            created: Math.floor(Date.now() / 1000),
            model: profile,
            choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
          },
        };
        sawFinish = true;
      }
    } catch (readError) {
      clearTimeout(ttftTimeout);
      if (idleTimer) clearTimeout(idleTimer);
      signal.removeEventListener('abort', onParentAbort);
      try {
        reader.releaseLock();
      } catch {
        /* ignore */
      }

      if (signal.aborted) return;

      if (!committed) {
        const message = readError instanceof Error ? readError.message : String(readError);
        attempts.push(`${candidate.key}: cut before the first token (${message})`);
        deps.usage.record(candidate.key, { ok: false, status: 0, error: message });
        deps.router.penalize(candidate, 0);
        continue;
      }
      if (candidateAbort.signal.aborted && !signal.aborted) {
        // Inactive stream with content already sent: it is closed with finish_reason.
        yield {
          model: candidate,
          requested,
          profile,
          chunk: {
            id: 'chatcmpl-' + Date.now().toString(36),
            object: 'chat.completion.chunk',
            created: Math.floor(Date.now() / 1000),
            model: profile,
            choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
          },
        };
        return;
      }
      throw readError; // content has already been sent: it cannot be restarted
    } finally {
      clearTimeout(ttftTimeout);
      if (idleTimer) clearTimeout(idleTimer);
      signal.removeEventListener('abort', onParentAbort);
      deps.limits.release(candidate.provider);
      try {
        reader.releaseLock();
      } catch {
        /* ignore */
      }
    }

    if (committed) {
      const rttMs = Date.now() - t0;
      deps.router.markAlive(candidate, rttMs);
      deps.usage.record(candidate.key, { ok: true, status: 200, tokensIn, tokensOut });
      deps.metrics.record(tokensIn + tokensOut);
      deps.quota.addTokens(String(candidate.provider), tokensIn + tokensOut);
      return;
    }

    attempts.push(`${candidate.key}: empty stream (0 tokens)`);
    deps.usage.record(candidate.key, { ok: false, status: 0, error: 'empty stream' });
    deps.router.penalize(candidate, 0);
    }

    if (models !== passes[passes.length - 1]) {
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }

  throw new UpstreamFailureError(attempts);
}
