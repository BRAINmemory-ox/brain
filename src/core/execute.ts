import { randomUUID } from 'node:crypto';
import { ADAPTER_BY_ID } from '../providers/index.ts';
import type { ModelInfo } from '../providers/types.ts';
import type { Deps } from './deps.ts';
import { virtualProfile, type ChainResult, type VirtualProfile } from './router.ts';

export interface AttemptLog {
  model: string;
  status: number;
  ms: number;
  error?: string;
}

export interface ExecuteResult {
  ok: boolean;
  model: ModelInfo | null;
  requested: string;
  profile: VirtualProfile;
  status: number;
  json: Record<string, unknown> | null;
  text: string;
  attempts: AttemptLog[];
  error?: string;
  _cacheHit?: boolean;
  _cacheModel?: string;
}

const INTERNAL_FIELDS = [
  'brain_fallback',
  'brain_strict',
  'brain_ambition',
  'neuron_fallback',
  'neuron_strict',
  'neuron_ambition',
  'freeport_fallback',
  'brain_provider_hint',
  'brain_deltas',
  'neuron_deltas',
  'store',
  'metadata',
  'user',
  'parallel_tool_calls',
  'service_tier',
  'prediction',
  'web_search_options',
  'reasoning_effort',
];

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

/* ───────────────────────────── response cache ───────────────────────────── */

interface CacheEntry {
  text: string;
  model: string;
  ts: number;
}

const RESPONSE_CACHE = new Map<string, CacheEntry>();
const CACHE_MAX = 400;

/**
 * The key includes the model and sampling parameters: two requests with a different
 * `temperature`, `max_tokens` or `model` never share a cached response.
 */
export function cacheKey(requested: string, body: Record<string, unknown>): string {
  const sample = {
    model: (requested || 'auto').trim().toLowerCase(),
    temperature: body.temperature ?? null,
    top_p: body.top_p ?? null,
    max_tokens: body.max_tokens ?? body.max_completion_tokens ?? null,
    presence_penalty: body.presence_penalty ?? null,
    frequency_penalty: body.frequency_penalty ?? null,
    seed: body.seed ?? null,
    stop: body.stop ?? null,
    response_format: body.response_format ?? null,
    messages: body.messages ?? null,
  };
  return JSON.stringify(sample);
}

function cacheGet(key: string, ttlMs: number): { text: string; model: string } | null {
  const entry = RESPONSE_CACHE.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > ttlMs) {
    RESPONSE_CACHE.delete(key);
    return null;
  }
  return { text: entry.text, model: entry.model };
}

function cacheSet(key: string, text: string, model: string): void {
  if (RESPONSE_CACHE.size >= CACHE_MAX) {
    const firstKey = RESPONSE_CACHE.keys().next().value;
    if (firstKey !== undefined) RESPONSE_CACHE.delete(firstKey);
  }
  RESPONSE_CACHE.set(key, { text, model, ts: Date.now() });
}

export function cacheStats(): { entries: number; max: number } {
  return { entries: RESPONSE_CACHE.size, max: CACHE_MAX };
}

/**
 * Conservative estimate of the prompt size (chars/3.5 + 5% margin).
 * It is used to avoid sending requests to models whose window is too small.
 */
export function estimatePromptTokens(body: Record<string, unknown>): number {
  try {
    const text = JSON.stringify({ messages: body.messages ?? null, tools: body.tools ?? null });
    return Math.ceil((text.length / 3.5) * 1.05);
  } catch {
    return 0;
  }
}

export function clearCache(): number {
  const total = RESPONSE_CACHE.size;
  RESPONSE_CACHE.clear();
  return total;
}

/* ───────────────────── context adjustment ───────────────────── */

const MAX_MESSAGE_CHARS = 12_000;

function shrinkContent(content: unknown): unknown {
  if (typeof content === 'string' && content.length > MAX_MESSAGE_CHARS) {
    return `${content.slice(0, 8_000)}\n\n[…truncated for size…]\n\n${content.slice(-3_000)}`;
  }
  if (Array.isArray(content)) {
    return content.map((part) => {
      if (part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string') {
        const text = String((part as { text?: unknown }).text);
        if (text.length > MAX_MESSAGE_CHARS) {
          return { ...part, text: `${text.slice(0, 8_000)}\n\n[…truncated for size…]` };
        }
      }
      return part;
    });
  }
  return content;
}

/**
 * If the prompt exceeds what the pool can accept, the history is trimmed:
 * system messages and the most recent ones are kept, and giant
 * messages are shortened. Goal: always answer instead of returning 413.
 */
export function fitToContext(
  deps: Deps,
  body: Record<string, unknown>,
): { body: Record<string, unknown>; truncated: boolean; estimated: number } {
  const maxContext = deps.catalog
    .free()
    .filter((model) => model.routable && deps.router.providerReady(model.provider))
    .reduce((max, model) => Math.max(max, model.context || 0), 0);
  const estimated = estimatePromptTokens(body);
  if (!maxContext) return { body, truncated: false, estimated };

  const configured = deps.config.promptBudget > 0 ? deps.config.promptBudget : Number.POSITIVE_INFINITY;
  const budget = Math.min(Math.floor(maxContext * 0.9), configured);
  if (estimated <= budget) return { body, truncated: false, estimated };

  const messages = Array.isArray(body.messages) ? body.messages : [];
  if (!messages.length) return { body, truncated: false, estimated };

  const shrunk = messages.map((raw) => {
    if (!raw || typeof raw !== 'object') return raw;
    const message = raw as Record<string, unknown>;
    return { ...message, content: shrinkContent(message.content) };
  });

  const systems = shrunk.filter((m) => (m as { role?: string })?.role === 'system');
  const rest = shrunk.filter((m) => (m as { role?: string })?.role !== 'system');

  const kept: unknown[] = [];
  for (let i = rest.length - 1; i >= 0; i -= 1) {
    const candidate = [rest[i], ...kept];
    const trial = { ...body, messages: [...systems, ...candidate] };
    if (estimatePromptTokens(trial) > budget && kept.length > 0) break;
    kept.unshift(rest[i]);
  }

  // A history that starts with tool results is usually invalid.
  while (kept.length && (kept[0] as { role?: string })?.role === 'tool') kept.shift();

  let finalMessages = [...systems, ...kept];
  let finalBody: Record<string, unknown> = { ...body, messages: finalMessages };
  if (estimatePromptTokens(finalBody) > budget && systems.length) {
    finalMessages = finalMessages.map((m) =>
      (m as { role?: string })?.role === 'system'
        ? { ...(m as Record<string, unknown>), content: String((m as { content?: unknown }).content ?? '').slice(0, 4_000) }
        : m,
    );
    finalBody = { ...body, messages: finalMessages };
  }

  return { body: finalBody, truncated: true, estimated: estimatePromptTokens(finalBody) };
}

/* ───────────────────────────── upstream preparation ───────────────────────────── */

export function upstreamHeaders(model: ModelInfo, deps: Deps): Record<string, string> {
  const adapter = ADAPTER_BY_ID.get(model.provider);
  return {
    'content-type': 'application/json',
    ...(adapter ? adapter.headers(deps.config) : {}),
  };
}

export function sanitizeMessages(messages: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(messages)) return [];
  const cleaned: Array<Record<string, unknown>> = [];

  for (const raw of messages) {
    if (!raw || typeof raw !== 'object') continue;
    const msg = raw as Record<string, unknown>;
    const role = typeof msg.role === 'string' ? msg.role : 'user';

    const out: Record<string, unknown> = { role };

    if (typeof msg.content === 'string') {
      out.content = msg.content;
    } else if (Array.isArray(msg.content)) {
      out.content = msg.content
        .filter((part): part is Record<string, unknown> => Boolean(part && typeof part === 'object'))
        .map((part) => {
          if (part.type === 'text') {
            return { type: 'text', text: String(part.text ?? '') };
          }
          if (part.type === 'image_url' && part.image_url) {
            return { type: 'image_url', image_url: part.image_url };
          }
          return part;
        });
    } else if (msg.content === null) {
      out.content = null;
    } else {
      out.content = '';
    }

    if (typeof msg.name === 'string' && msg.name.trim()) out.name = msg.name.trim();

    if (role === 'assistant' && Array.isArray(msg.tool_calls) && msg.tool_calls.length > 0) {
      out.tool_calls = msg.tool_calls
        .filter((tc): tc is Record<string, unknown> => Boolean(tc && typeof tc === 'object'))
        .map((tc) => {
          const fn = tc.function && typeof tc.function === 'object' ? (tc.function as Record<string, unknown>) : {};
          return {
            id: typeof tc.id === 'string' ? tc.id : `call_${Math.random().toString(36).slice(2, 10)}`,
            type: 'function',
            function: {
              name: typeof fn.name === 'string' ? fn.name : 'tool',
              arguments: typeof fn.arguments === 'string' ? fn.arguments : JSON.stringify(fn.arguments ?? {}),
            },
          };
        });
      if (out.content === '') out.content = null;
    }

    if (role === 'tool' && typeof msg.tool_call_id === 'string') {
      out.tool_call_id = msg.tool_call_id;
    }

    // Fields outside the OpenAI specification are omitted (reasoning_details,
    // reasoning_content, thought, annotations…) to avoid a 400 on Cerebras/NIM/vLLM.
    cleaned.push(out);
  }

  return cleaned;
}

export function toUpstreamBody(body: Record<string, unknown>, model: ModelInfo): string {
  const payload: Record<string, unknown> = { ...body };
  for (const field of INTERNAL_FIELDS) delete payload[field];
  payload.model = model.id;

  if (Array.isArray(payload.messages)) {
    payload.messages = sanitizeMessages(payload.messages);
  }

  if (typeof payload.max_completion_tokens === 'number' && payload.max_tokens === undefined) {
    payload.max_tokens = payload.max_completion_tokens;
    delete payload.max_completion_tokens;
  }

  if (!payload.stream) delete payload.stream_options;

  const hasTools = Array.isArray(payload.tools) && payload.tools.length > 0;
  if (!hasTools) {
    delete payload.tool_choice;
    delete payload.tools;
  }

  return JSON.stringify(payload);
}

function chatUrl(model: ModelInfo): string {
  return `${model.baseUrl.replace(/\/+$/, '')}/chat/completions`;
}

export function extractText(json: Record<string, unknown>): string {
  const choices = json.choices as
    | Array<{ message?: { content?: unknown; reasoning?: unknown; reasoning_content?: unknown } }>
    | undefined;
  const message = choices?.[0]?.message;
  const content = message?.content;
  if (typeof content === 'string' && content.trim()) return content;
  if (Array.isArray(content)) {
    const joined = content
      .map((part) => (typeof part === 'object' && part && 'text' in part ? String((part as { text: unknown }).text) : ''))
      .join('');
    if (joined.trim()) return joined;
  }
  for (const field of [message?.reasoning, message?.reasoning_content]) {
    if (typeof field === 'string' && field.trim()) return field;
  }
  return typeof content === 'string' ? content : '';
}

export async function executeNonStream(
  deps: Deps,
  body: Record<string, unknown>,
  signal: AbortSignal,
  decisionOverride?: ChainResult,
): Promise<ExecuteResult> {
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

  const attempts: AttemptLog[] = [];

  const key = hasTools ? null : cacheKey(requested, body);
  const cached = key ? cacheGet(key, deps.config.cacheTtlMs) : null;
  if (cached) {
    const synthJson: Record<string, unknown> = {
      id: `cmpl_cache_${randomUUID().replace(/-/g, '').slice(0, 20)}`,
      object: 'chat.completion',
      created: Math.floor(Date.now() / 1000),
      model: profile,
      choices: [{ index: 0, message: { role: 'assistant', content: cached.text }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
    };
    return {
      ok: true,
      model: null,
      requested,
      profile,
      status: 200,
      json: synthJson,
      text: cached.text,
      attempts: [],
      _cacheHit: true,
      _cacheModel: cached.model,
    };
  }

  if (!decision.chain.length) {
    const status =
      decision.error === 'paid-only'
        ? 400
        : decision.error === 'context-too-large'
          ? 413
          : decision.error === 'unavailable'
            ? 503
            : 404;
    return {
      ok: false,
      model: null,
      requested,
      profile,
      status,
      json: null,
      text: '',
      attempts,
      error: decision.error ?? 'not-found',
    };
  }

  const candidateTimeoutMs = Math.min(60_000, 15_000 + Math.ceil(minContext / 20_000) * 1_000);

  const passes: ModelInfo[][] = [decision.chain];
  const emergency = deps.router.emergencyCandidates(3, hasTools, minContext);
  if (emergency.length) passes.push(emergency);

  for (const models of passes) {
    for (const candidate of models) {
    if (signal.aborted) {
      return { ok: false, model: null, requested, profile, status: 499, json: null, text: '', attempts, error: 'aborted' };
    }
    if (deps.router.isProviderCooling(candidate.provider)) continue;

    if (!deps.limits.tryAcquire(candidate.provider)) {
      attempts.push({ model: candidate.key, status: 0, ms: 0, error: 'provider saturated (local limit)' });
      continue;
    }

    const t0 = Date.now();
    deps.router.noteRequest(candidate.key);

    const candidateAbort = new AbortController();
    const timer = setTimeout(() => candidateAbort.abort(), candidateTimeoutMs);
    const onParentAbort = (): void => candidateAbort.abort();
    signal.addEventListener('abort', onParentAbort, { once: true });

    try {
      const res = await fetch(chatUrl(candidate), {
        method: 'POST',
        headers: upstreamHeaders(candidate, deps),
        body: toUpstreamBody(body, candidate),
        signal: candidateAbort.signal,
      });

      clearTimeout(timer);
      signal.removeEventListener('abort', onParentAbort);

      if (!res.ok) {
        const errText = (await res.text()).slice(0, 400);
        const resetAt = Number(res.headers.get('x-ratelimit-reset')) || undefined;
        attempts.push({ model: candidate.key, status: res.status, ms: Date.now() - t0, error: errText });
        deps.usage.record(candidate.key, { ok: false, status: res.status, error: errText });
        deps.router.penalize(candidate, res.status, errText, resetAt);
        deps.metrics.record(0, true);
        continue;
      }

      const json = (await res.json()) as Record<string, unknown>;
      const usage = json.usage as { prompt_tokens?: number; completion_tokens?: number } | undefined;
      const rttMs = Date.now() - t0;

      deps.usage.record(candidate.key, {
        ok: true,
        status: 200,
        tokensIn: usage?.prompt_tokens ?? 0,
        tokensOut: usage?.completion_tokens ?? 0,
      });
      deps.router.markAlive(candidate, rttMs);
      const totalTokens = (usage?.prompt_tokens ?? 0) + (usage?.completion_tokens ?? 0);
      deps.metrics.record(totalTokens);
      deps.quota.addTokens(String(candidate.provider), totalTokens);
      json.model = profile;
      const text = extractText(json);
      attempts.push({ model: candidate.key, status: 200, ms: rttMs });
      if (key) cacheSet(key, text, candidate.key);
      return { ok: true, model: candidate, requested, profile, status: 200, json, text, attempts };
    } catch (error) {
      clearTimeout(timer);
      signal.removeEventListener('abort', onParentAbort);

      if (signal.aborted) {
        return { ok: false, model: null, requested, profile, status: 499, json: null, text: '', attempts, error: 'aborted' };
      }

      const message = error instanceof Error ? error.message : String(error);
      const isTimeout = candidateAbort.signal.aborted && !signal.aborted;
      const desc = isTimeout ? `candidate timeout (${candidateTimeoutMs}ms)` : message;

      attempts.push({ model: candidate.key, status: 0, ms: Date.now() - t0, error: desc });
      deps.usage.record(candidate.key, { ok: false, status: 0, error: desc });
      deps.router.penalize(candidate, 0);
      deps.metrics.record(0, true);
    } finally {
      deps.limits.release(candidate.provider);
    }
    }

    if (models !== passes[passes.length - 1]) {
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }

  return { ok: false, model: null, requested, profile, status: 502, json: null, text: '', attempts, error: 'all-failed' };
}
