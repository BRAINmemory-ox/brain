import { randomUUID } from 'node:crypto';
import type { Ctx, HttpApp } from './server.ts';
import { sendError, sendJson } from './server.ts';
import type { Deps } from '../core/deps.ts';
import { executeNonStream, extractText, estimatePromptTokens, fitToContext } from '../core/execute.ts';
import { NoModelError, streamChat, UpstreamFailureError } from '../core/stream.ts';
import {
  VIRTUAL_MODELS,
  VIRTUAL_MODEL_IDS,
  virtualProfile,
  type ChainResult,
  type VirtualProfile,
} from '../core/router.ts';
import { ADAPTER_BY_ID } from '../providers/index.ts';
import type { ModelInfo } from '../providers/types.ts';

const REQUEST_TIMEOUT_MS = 300_000;

function virtualModelPayload(deps: Deps, profile: VirtualProfile): Record<string, unknown> {
  const created = Math.floor(deps.startedAt / 1000);
  const spec = VIRTUAL_MODELS[profile];
  return {
    id: spec.id,
    object: 'model',
    created,
    owned_by: 'brain',
    name: spec.name,
    provider: 'brain',
    upstream_id: spec.id,
    context_window: spec.context_window,
    context_length: spec.context_window,
    max_context_length: spec.context_window,
    max_input_tokens: spec.context_window,
    max_output_tokens: spec.max_output_tokens,
    top_provider: {
      context_length: spec.context_window,
      max_completion_tokens: spec.max_output_tokens,
      is_moderated: false,
    },
    pricing: { prompt: '0', completion: '0' },
    free: true,
    tools: true,
    reasoning: true,
    input_modalities: ['text'],
    description: spec.description,
  };
}

function modelsPayload(deps: Deps): Array<Record<string, unknown>> {
  return VIRTUAL_MODEL_IDS.map((id) => virtualModelPayload(deps, id));
}

function explainNoChain(res: Ctx['res'], deps: Deps, requested: string, decision: ChainResult): void {
  if (decision.error === 'paid-only') {
    sendError(
      res,
      400,
      `"${requested}" is a paid model. Brain only serves free models. Use model="neuron" or query GET /v1/models.`,
      'invalid_request_error',
      'paid_model_blocked',
    );
    return;
  }
  if (decision.error === 'unavailable') {
    sendError(
      res,
      503,
      `"${requested}" exists but is temporarily out of quota, cooling down or blocked. Retry in a few minutes or use model="neuron".`,
      'service_unavailable',
      'model_unavailable',
    );
    return;
  }
  if (decision.error === 'context-too-large') {
    const maxContext = deps.catalog.free().reduce((max, m) => Math.max(max, m.context || 0), 0);
    sendError(
      res,
      413,
      `The prompt does not fit in the context window of any available free model (current maximum: ${Math.round(maxContext / 1000)}k tokens). Reduce the context or split the task.`,
      'invalid_request_error',
      'context_too_large',
    );
    return;
  }
  const suggestions = deps.catalog
    .free()
    .slice(0, 6)
    .map((m) => m.key)
    .join(', ');
  sendError(
    res,
    404,
    `No model named "${requested}" exists. Use "neuron", "brain", "coder" or "reasoner", or a model from the catalog. Available: ${suggestions}`,
    'invalid_request_error',
    'model_not_found',
  );
}

/** Traceability headers common to every inference response. */
function setRouteHeaders(res: Ctx['res'], deps: Deps, result: { model: ModelInfo | null; attempts: unknown[]; profile: string }, extra: Record<string, string> = {}): void {
  const served = result.model?.key ?? result.profile;
  res.setHeader('x-brain-model', served);
  res.setHeader('x-brain-provider', result.model?.provider ?? result.profile);
  res.setHeader('x-brain-virtual-model', result.profile);
  res.setHeader('x-brain-attempts', String(result.attempts.length));
  for (const [key, value] of Object.entries(extra)) res.setHeader(key, value);
  void deps;
}

async function handleStream(
  ctx: Ctx,
  deps: Deps,
  body: Record<string, unknown>,
  decision: ChainResult,
): Promise<void> {
  const { res } = ctx;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const onClose = (): void => {
    if (!res.writableEnded) controller.abort();
  };
  res.on('close', onClose);

  let started = false;
  let served: ModelInfo | null = null;
  let attemptCount = 0;

  try {
    for await (const item of streamChat(deps, body, controller.signal, decision)) {
      served = item.model;
      attemptCount += 1;
      if (!started) {
        started = true;
        res.writeHead(200, {
          'content-type': 'text/event-stream; charset=utf-8',
          'cache-control': 'no-cache, no-transform',
          connection: 'keep-alive',
          'x-accel-buffering': 'no',
          'x-brain-model': item.model.key,
          'x-brain-provider': item.model.provider,
          'x-brain-virtual-model': item.profile,
          'x-brain-fallback': decision.substituted ? '1' : '0',
        });
        res.flushHeaders?.();
      }
      res.write(`data: ${JSON.stringify(item.chunk)}\n\n`);
    }

    if (!started) {
      res.writeHead(200, {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache, no-transform',
        connection: 'keep-alive',
      });
      const profile = virtualProfile(String(body.model ?? 'auto'));
      res.write(
        `data: ${JSON.stringify({
          id: `${profile}-empty`,
          object: 'chat.completion.chunk',
          created: Math.floor(Date.now() / 1000),
          model: profile,
          choices: [{ index: 0, delta: { role: 'assistant', content: '' }, finish_reason: 'stop' }],
        })}\n\n`,
      );
    }

    res.write('data: [DONE]\n\n');
    res.end();
    void served;
    void attemptCount;
  } catch (error) {
    if (!res.headersSent) {
      res.setHeader('retry-after', '5');
      const status =
        error instanceof NoModelError ? error.status : error instanceof UpstreamFailureError ? 502 : 500;
      const message =
        error instanceof NoModelError
          ? 'No free model available for that name'
          : error instanceof UpstreamFailureError
            ? `All free models failed: ${error.attempts.join(' | ').slice(0, 400)}`
            : 'Brain failure';
      sendError(res, status, message, 'upstream_error', 'all_models_failed');
      return;
    }
    res.write(
      `event: error\ndata: ${JSON.stringify({ error: { message: 'stream interrupted', type: 'upstream_error' } })}\n\n`,
    );
    res.end();
  } finally {
    clearTimeout(timer);
    res.off('close', onClose);
  }
}

async function handleChat(ctx: Ctx, deps: Deps): Promise<void> {
  let body = await ctx.body();
  const requested = typeof body.model === 'string' && body.model.trim() ? body.model : 'auto';
  const profile = virtualProfile(requested);
  const stream = body.stream === true;
  const allowFallback = (body.brain_fallback ?? body.neuron_fallback ?? body.freeport_fallback) !== false;

  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    sendError(
      ctx.res,
      400,
      'Missing "messages": send at least one message [{role, content}].',
      'invalid_request_error',
      'missing_messages',
    );
    return;
  }

  const fitted = fitToContext(deps, body);
  body = fitted.body;
  if (fitted.truncated) ctx.res.setHeader('x-brain-truncated', '1');

  const strict = body.brain_strict === true || body.neuron_strict === true;
  const hasTools = Array.isArray(body.tools) && body.tools.length > 0;
  const minContext = estimatePromptTokens(body);
  const decision = strict
    ? deps.router.chain(requested, allowFallback, hasTools, minContext)
    : deps.router.chainLenient(requested, allowFallback, hasTools, minContext);

  if (!decision.chain.length) {
    explainNoChain(ctx.res, deps, requested, decision);
    return;
  }

  if (stream) {
    await handleStream(ctx, deps, body, decision);
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const result = await executeNonStream(deps, body, controller.signal, decision);

    if (result.ok) {
      if (result._cacheHit === true) {
        const cacheJson = {
          id: `cmpl_cache_${randomUUID().replace(/-/g, '').slice(0, 20)}`,
          object: 'chat.completion',
          created: Math.floor(Date.now() / 1000),
          model: profile,
          choices: [{ index: 0, message: { role: 'assistant', content: result.text }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
        };
        ctx.res.setHeader('x-brain-model', result._cacheModel ?? profile);
        ctx.res.setHeader('x-brain-provider', `${profile}-cache`);
        ctx.res.setHeader('x-brain-virtual-model', profile);
        ctx.res.setHeader('x-brain-cache', '1');
        ctx.res.setHeader('x-brain-attempts', '0');
        sendJson(ctx.res, 200, cacheJson);
        return;
      }

      setRouteHeaders(
        ctx.res,
        deps,
        { model: result.model, attempts: result.attempts, profile: result.profile },
        { 'x-brain-fallback': decision.substituted ? '1' : '0' },
      );
      sendJson(ctx.res, 200, result.json);
      return;
    }

    if (result.error === 'aborted') {
      sendError(ctx.res, 499, 'Request cancelled by the client', 'cancelled', 'aborted');
      return;
    }
    if (
      result.error === 'not-found' ||
      result.error === 'paid-only' ||
      result.error === 'unavailable' ||
      result.error === 'context-too-large'
    ) {
      explainNoChain(ctx.res, deps, requested, { ...decision, error: result.error as ChainResult['error'] });
      return;
    }

    // Real failure of every candidate: a 200 response is never simulated.
    // Retry-After tells the agent to retry: NEURON will rotate to another engine.
    ctx.res.setHeader('retry-after', '5');
    sendError(
      ctx.res,
      502,
      `No free provider could complete the request (${result.attempts.length} attempts). ${result.attempts
        .map((a) => `${a.model}:${a.status}`)
        .join(', ')
        .slice(0, 300)}`,
      'upstream_error',
      'all_models_failed',
    );
  } finally {
    clearTimeout(timer);
  }
}

async function handleCompletions(ctx: Ctx, deps: Deps): Promise<void> {
  const body = await ctx.body();
  const rawPrompt = body.prompt;
  const prompt = Array.isArray(rawPrompt) ? rawPrompt.map(String).join('\n') : String(rawPrompt ?? '');
  const stream = body.stream === true;

  if (!prompt.trim()) {
    sendError(ctx.res, 400, 'Missing "prompt" (text to complete).', 'invalid_request_error', 'missing_prompt');
    return;
  }

  const chatBody: Record<string, unknown> = {
    model: typeof body.model === 'string' && body.model.trim() ? body.model : 'auto',
    messages: [{ role: 'user', content: prompt }],
    stream,
  };
  if (typeof body.max_tokens === 'number') chatBody.max_tokens = body.max_tokens;
  if (typeof body.temperature === 'number') chatBody.temperature = body.temperature;
  if (typeof body.top_p === 'number') chatBody.top_p = body.top_p;
  if (body.stop !== undefined) chatBody.stop = body.stop;

  if (!stream) {
    const result = await executeNonStream(deps, chatBody, AbortSignal.timeout(REQUEST_TIMEOUT_MS));
    if (result.ok) {
      const isCacheHit = result._cacheHit === true;
      const modelKey = isCacheHit ? (result._cacheModel ?? result.profile) : (result.model?.key ?? result.profile);
      const provider = isCacheHit ? `${result.profile}-cache` : (result.model?.provider ?? result.profile);
      const text = isCacheHit ? result.text : extractText(result.json ?? {});
      const usage = isCacheHit ? { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 } : result.json?.usage ?? null;
      ctx.res.setHeader('x-brain-model', modelKey);
      ctx.res.setHeader('x-brain-provider', provider);
      ctx.res.setHeader('x-brain-virtual-model', result.profile);
      sendJson(ctx.res, 200, {
        id: `cmpl_${randomUUID().replace(/-/g, '').slice(0, 20)}`,
        object: 'text_completion',
        created: Math.floor(Date.now() / 1000),
        model: result.profile,
        choices: [{ text, index: 0, logprobs: null, finish_reason: 'stop' }],
        usage,
      });
      return;
    }
    sendError(ctx.res, 502, 'No free provider could complete the request.', 'upstream_error', 'all_models_failed');
    return;
  }

  const { res } = ctx;
  const controller = new AbortController();
  const onClose = (): void => {
    if (!res.writableEnded) controller.abort();
  };
  res.on('close', onClose);
  res.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    connection: 'keep-alive',
  });

  let answered = virtualProfile(String(chatBody.model ?? 'auto'));
  try {
    for await (const item of streamChat(deps, chatBody, controller.signal)) {
      answered = item.profile;
      const choice = ((item.chunk.choices as Array<Record<string, unknown>>) ?? [])[0] ?? {};
      const delta = (choice.delta ?? {}) as Record<string, unknown>;
      const text = typeof delta.content === 'string' ? delta.content : '';
      if (!text) continue;
      res.write(
        `data: ${JSON.stringify({
          id: 'cmpl_stream',
          object: 'text_completion',
          created: Math.floor(Date.now() / 1000),
          model: answered,
          choices: [{ text, index: 0, logprobs: null, finish_reason: null }],
        })}\n\n`,
      );
    }
    res.write('data: [DONE]\n\n');
    res.end();
  } catch {
    res.write('data: [DONE]\n\n');
    res.end();
  } finally {
    res.off('close', onClose);
  }
}

function handleModelById(ctx: Ctx, deps: Deps): void {
  const wanted = ctx.params.rest ?? '';
  if (wanted in VIRTUAL_MODELS) {
    sendJson(ctx.res, 200, virtualModelPayload(deps, wanted as VirtualProfile));
    return;
  }
  const free = deps.catalog.free();
  const model = free.find((m) => m.key === wanted) ?? free.find((m) => m.id === wanted);
  if (!model) {
    sendError(
      ctx.res,
      404,
      `No model named "${wanted}" exists. Use model="neuron", model="brain", model="coder" or model="reasoner", or query GET /v1/models.`,
      'invalid_request_error',
      'model_not_found',
    );
    return;
  }
  sendJson(ctx.res, 200, {
    id: model.key,
    object: 'model',
    created: Math.floor(deps.startedAt / 1000),
    owned_by: model.provider,
    name: model.name,
    provider: model.provider,
    upstream_id: model.id,
    context_window: model.context,
    free: true,
    tools: model.tools,
    reasoning: model.reasoning,
  });
}

export function registerOpenAIBridge(app: HttpApp, deps: Deps): void {
  const listModels = (ctx: Ctx): void => {
    sendJson(ctx.res, 200, { object: 'list', data: modelsPayload(deps) });
  };
  const chat = (ctx: Ctx): Promise<void> => handleChat(ctx, deps);
  const completions = (ctx: Ctx): Promise<void> => handleCompletions(ctx, deps);
  const modelById = (ctx: Ctx): void => handleModelById(ctx, deps);

  const health = (ctx: Ctx): void => {
    const free = deps.catalog.free();
    const warm = deps.router.getWarmPool();
    sendJson(ctx.res, 200, {
      status: 'ok',
      ok: true,
      models: free.length,
      warmModels: warm.length,
      providers: [...new Set(free.map((m) => m.provider))],
      uptimeMs: Date.now() - deps.startedAt,
    });
  };

  const embeddings = (ctx: Ctx): void => {
    sendError(
      ctx.res,
      501,
      'BRAIN does not offer embeddings: none of the free providers in the catalog expose them. Use a chat model.',
      'invalid_request_error',
      'embeddings_not_supported',
    );
  };

  app.get('/v1/models/count', (ctx) => {
    const free = deps.catalog.free();
    sendJson(ctx.res, 200, {
      free: free.length,
      warm: deps.router.getWarmPool().length,
      providers: [...new Set(free.map((m) => m.provider))],
    });
  });

  for (const prefix of ['/v1', '/api/v1']) {
    app.get(`${prefix}/models`, listModels);
    app.get(`${prefix}/models/*`, modelById);
    app.post(`${prefix}/chat/completions`, chat);
    app.post(`${prefix}/completions`, completions);
    app.post(`${prefix}/embeddings`, embeddings);
    app.get(`${prefix}/health`, health);
  }

  app.get('/models', listModels);
  app.post('/chat/completions', chat);
  app.post('/completions', completions);
  app.get('/health', health);
}

export function adapterLabel(model: ModelInfo): string {
  return ADAPTER_BY_ID.get(model.provider)?.label ?? model.provider;
}
