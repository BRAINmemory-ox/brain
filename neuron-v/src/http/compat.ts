import { randomUUID } from 'node:crypto';
import type { Ctx, HttpApp } from './server.ts';
import { sendError, sendJson } from './server.ts';
import type { Deps } from '../core/deps.ts';
import { executeNonStream, extractText } from '../core/execute.ts';
import { NoModelError, streamChat, UpstreamFailureError } from '../core/stream.ts';
import { virtualProfile } from '../core/router.ts';

/* ─────────────────────────── utilities ─────────────────────────── */

const newId = (prefix: string): string => `${prefix}_${randomUUID().replace(/-/g, '').slice(0, 24)}`;
const nowIso = (): string => new Date().toISOString();

function safeParse(text: unknown, fallback: unknown = {}): unknown {
  if (typeof text !== 'string' || !text.trim()) return fallback;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return fallback;
  }
}

function textOf(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(textOf).filter(Boolean).join('\n');
  if (value && typeof value === 'object' && 'text' in value) {
    const t = (value as { text?: unknown }).text;
    return typeof t === 'string' ? t : '';
  }
  return '';
}

/* ───────────────────────── Anthropic Messages ───────────────────── */

interface AnthBlock {
  type?: string;
  text?: string;
  source?: { type?: string; media_type?: string; data?: string; url?: string };
  id?: string;
  name?: string;
  input?: unknown;
  tool_use_id?: string;
  content?: unknown;
  is_error?: boolean;
}

interface AnthRequest {
  model?: string;
  max_tokens?: number;
  system?: unknown;
  messages?: Array<{ role?: string; content?: unknown }>;
  tools?: Array<{ name?: string; description?: string; input_schema?: unknown }>;
  tool_choice?: Record<string, unknown>;
  stream?: boolean;
  temperature?: number;
  top_p?: number;
  stop_sequences?: string[];
  [key: string]: unknown;
}

function toOpenAIMessages(system: unknown, messages: AnthRequest['messages']): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = [];
  const sys = textOf(system);
  if (sys.trim()) out.push({ role: 'system', content: sys });

  for (const message of messages ?? []) {
    const role = message.role === 'assistant' ? 'assistant' : 'user';
    const content = message.content;

    if (typeof content === 'string') {
      out.push({ role, content });
      continue;
    }

    const blocks = (Array.isArray(content) ? content : []) as AnthBlock[];

    if (role === 'assistant') {
      const text = textOf(blocks);
      const toolCalls = blocks
        .filter((b) => b.type === 'tool_use')
        .map((b) => ({
          id: b.id ?? newId('call'),
          type: 'function',
          function: { name: b.name ?? 'tool', arguments: JSON.stringify(b.input ?? {}) },
        }));
      const msg: Record<string, unknown> = { role: 'assistant', content: text || null };
      if (toolCalls.length) msg.tool_calls = toolCalls;
      out.push(msg);
      continue;
    }

    // tool_result goes as role=tool messages BEFORE the user's text.
    for (const block of blocks.filter((b) => b.type === 'tool_result')) {
      out.push({
        role: 'tool',
        tool_call_id: block.tool_use_id ?? '',
        content: typeof block.content === 'string' ? block.content : JSON.stringify(block.content ?? ''),
      });
    }

    const parts: Array<Record<string, unknown>> = [];
    for (const block of blocks) {
      if (block.type === 'text' && block.text) parts.push({ type: 'text', text: block.text });
      if (block.type === 'image' && block.source?.type === 'base64' && block.source.data) {
        parts.push({
          type: 'image_url',
          image_url: { url: `data:${block.source.media_type ?? 'image/png'};base64,${block.source.data}` },
        });
      }
    }

    if (parts.length) {
      const onlyText = parts.every((p) => p.type === 'text');
      out.push({
        role: 'user',
        content: onlyText ? parts.map((p) => String(p.text ?? '')).join('\n') : parts,
      });
    }
  }

  return out;
}

function mapToolChoice(choice: unknown): unknown {
  if (!choice || typeof choice !== 'object') return undefined;
  const type = (choice as { type?: string }).type;
  if (type === 'auto') return 'auto';
  if (type === 'any') return 'required';
  if (type === 'none') return 'none';
  if (type === 'tool') {
    const name = (choice as { name?: string }).name;
    return name ? { type: 'function', function: { name } } : 'auto';
  }
  return undefined;
}

function buildOpenAIBody(req: AnthRequest, stream: boolean): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model: typeof req.model === 'string' && req.model.trim() ? req.model : 'auto',
    messages: toOpenAIMessages(req.system, req.messages),
  };
  if (typeof req.max_tokens === 'number') body.max_tokens = req.max_tokens;
  if (typeof req.temperature === 'number') body.temperature = req.temperature;
  if (typeof req.top_p === 'number') body.top_p = req.top_p;
  if (Array.isArray(req.stop_sequences) && req.stop_sequences.length) body.stop = req.stop_sequences;

  const tools = (req.tools ?? [])
    .filter((t) => t && t.name)
    .map((t) => ({
      type: 'function',
      function: {
        name: t.name,
        description: t.description ?? '',
        parameters: t.input_schema ?? { type: 'object', properties: {} },
      },
    }));
  if (tools.length) {
    body.tools = tools;
    const choice = mapToolChoice(req.tool_choice);
    if (choice !== undefined) body.tool_choice = choice;
  }

  if (stream) {
    body.stream = true;
    body.stream_options = { include_usage: true };
  }
  return body;
}

function mapStop(reason: unknown): string {
  switch (reason) {
    case 'length':
      return 'max_tokens';
    case 'tool_calls':
    case 'function_call':
      return 'tool_use';
    case 'stop':
      return 'end_turn';
    default:
      return 'end_turn';
  }
}

function toAnthropicResponse(json: Record<string, unknown>, requestedModel: string): Record<string, unknown> {
  const choices = json.choices as Array<Record<string, unknown>> | undefined;
  const choice = choices?.[0] ?? {};
  const message = (choice.message ?? {}) as Record<string, unknown>;
  const content: AnthBlock[] = [];

  const text = typeof message.content === 'string' ? message.content : '';
  const toolCalls = (message.tool_calls as Array<Record<string, unknown>>) ?? [];

  // Reasoning models: if there is neither text nor tools, the reasoning is
  // shown so as not to return an empty block to the agent.
  if (!text.trim() && !toolCalls.length) {
    for (const field of [message.reasoning, message.reasoning_content]) {
      if (typeof field === 'string' && field.trim()) {
        content.push({ type: 'text', text: field });
        break;
      }
    }
  } else if (text) {
    content.push({ type: 'text', text });
  }
  for (const call of toolCalls) {
    const fn = (call.function ?? {}) as Record<string, unknown>;
    content.push({
      type: 'tool_use',
      id: typeof call.id === 'string' ? call.id : newId('toolu'),
      name: typeof fn.name === 'string' ? fn.name : 'tool',
      input: safeParse(fn.arguments, {}),
    });
  }
  if (!content.length) content.push({ type: 'text', text: '' });

  const usage = (json.usage ?? {}) as Record<string, number>;
  return {
    id: newId('msg'),
    type: 'message',
    role: 'assistant',
    model: requestedModel,
    content,
    stop_reason: toolCalls.length ? 'tool_use' : mapStop(choice.finish_reason),
    stop_sequence: null,
    usage: {
      input_tokens: usage.prompt_tokens ?? 0,
      output_tokens: usage.completion_tokens ?? 0,
    },
  };
}

function sendAnthropicError(ctx: Ctx, status: number, message: string, type = 'api_error'): void {
  if (ctx.res.writableEnded) return;
  sendJson(ctx.res, status, { type: 'error', error: { type, message } });
}

async function anthropicStream(
  ctx: Ctx,
  deps: Deps,
  req: AnthRequest,
  body: Record<string, unknown>,
): Promise<void> {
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
    'x-accel-buffering': 'no',
  });

  const requestedModel = String(req.model ?? 'auto');
  const messageId = newId('msg');
  const emit = (event: string, data: unknown): void => {
    if (res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  let started = false;
  let nextIndex = 0;
  let textIndex = -1;
  let textOpen = false;
  let stopReason = 'end_turn';
  let outputTokens = 0;
  const toolBlocks = new Map<number, { index: number; id: string; name: string; open: boolean }>();

  try {
    for await (const item of streamChat(deps, body, controller.signal)) {
      if (!started) {
        started = true;
        emit('message_start', {
          type: 'message_start',
          message: {
            id: messageId,
            type: 'message',
            role: 'assistant',
            model: requestedModel,
            content: [],
            stop_reason: null,
            stop_sequence: null,
            usage: { input_tokens: 0, output_tokens: 0 },
          },
        });
      }

      const choice = ((item.chunk.choices as Array<Record<string, unknown>>) ?? [])[0] ?? {};
      const delta = (choice.delta ?? {}) as Record<string, unknown>;
      const usage = item.chunk.usage as { completion_tokens?: number } | undefined;
      if (usage?.completion_tokens) outputTokens = usage.completion_tokens;

      if (typeof delta.content === 'string' && delta.content) {
        if (!textOpen) {
          textOpen = true;
          textIndex = nextIndex++;
          emit('content_block_start', {
            type: 'content_block_start',
            index: textIndex,
            content_block: { type: 'text', text: '' },
          });
        }
        emit('content_block_delta', {
          type: 'content_block_delta',
          index: textIndex,
          delta: { type: 'text_delta', text: delta.content },
        });
      }

      const calls = (delta.tool_calls as Array<Record<string, unknown>>) ?? [];
      for (const call of calls) {
        const slot = typeof call.index === 'number' ? call.index : 0;
        let block = toolBlocks.get(slot);
        const fn = (call.function ?? {}) as Record<string, unknown>;
        if (!block) {
          block = {
            index: nextIndex++,
            id: typeof call.id === 'string' ? call.id : newId('toolu'),
            name: typeof fn.name === 'string' ? fn.name : 'tool',
            open: true,
          };
          toolBlocks.set(slot, block);
          emit('content_block_start', {
            type: 'content_block_start',
            index: block.index,
            content_block: { type: 'tool_use', id: block.id, name: block.name, input: {} },
          });
        }
        if (typeof fn.arguments === 'string' && fn.arguments) {
          emit('content_block_delta', {
            type: 'content_block_delta',
            index: block.index,
            delta: { type: 'input_json_delta', partial_json: fn.arguments },
          });
        }
      }

      if (choice.finish_reason) stopReason = mapStop(choice.finish_reason);
    }

    if (!started) {
      emit('message_start', {
        type: 'message_start',
        message: {
          id: messageId,
          type: 'message',
          role: 'assistant',
          model: requestedModel,
          content: [],
          stop_reason: null,
          stop_sequence: null,
          usage: { input_tokens: 0, output_tokens: 0 },
        },
      });
    }

    if (textOpen) emit('content_block_stop', { type: 'content_block_stop', index: textIndex });
    for (const block of toolBlocks.values()) {
      if (block.open) emit('content_block_stop', { type: 'content_block_stop', index: block.index });
    }
    if (toolBlocks.size) stopReason = 'tool_use';

    emit('message_delta', {
      type: 'message_delta',
      delta: { stop_reason: stopReason, stop_sequence: null },
      usage: { output_tokens: outputTokens },
    });
    emit('message_stop', { type: 'message_stop' });
    res.end();
  } catch (error) {
    if (error instanceof NoModelError) {
      emit('error', { type: 'error', error: { type: 'not_found_error', message: 'model unavailable' } });
    } else if (error instanceof UpstreamFailureError) {
      emit('error', {
        type: 'error',
        error: { type: 'api_error', message: `all free models failed: ${error.attempts.join(' | ').slice(0, 300)}` },
      });
    } else {
      emit('error', { type: 'error', error: { type: 'api_error', message: 'brain failure' } });
    }
    res.end();
  } finally {
    res.off('close', onClose);
  }
}

async function anthropicMessages(ctx: Ctx, deps: Deps): Promise<void> {
  const req = (await ctx.body()) as AnthRequest;
  const stream = req.stream === true;
  const body = buildOpenAIBody(req, stream);

  if (!Array.isArray(body.messages) || (body.messages as unknown[]).length === 0) {
    sendAnthropicError(ctx, 400, 'messages is required: send at least one turn.', 'invalid_request_error');
    return;
  }

  if (stream) {
    await anthropicStream(ctx, deps, req, body);
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 300_000);
  try {
    const result = await executeNonStream(deps, body, controller.signal);
    if (result.ok && result.json) {
      ctx.res.setHeader('x-brain-model', result.model?.key ?? result.profile);
      ctx.res.setHeader('x-brain-provider', result.model?.provider ?? result.profile);
      ctx.res.setHeader('x-brain-virtual-model', result.profile);
      sendJson(ctx.res, 200, toAnthropicResponse(result.json, result.profile));
      return;
    }
    const status =
      result.error === 'not-found'
        ? 404
        : result.error === 'paid-only'
          ? 400
          : result.error === 'unavailable'
            ? 503
            : result.error === 'context-too-large'
              ? 413
              : 502;
    const attemptsMsg = result.attempts.map((a) => `${a.model}:${a.status}${a.error ? ` (${a.error.slice(0, 50)})` : ''}`).join(', ');
    sendAnthropicError(
      ctx,
      status,
      `Could not complete: ${attemptsMsg || result.error || 'no model available'}`,
    );
  } finally {
    clearTimeout(timer);
  }
}

function estimateTokens(value: unknown): number {
  try {
    return Math.max(1, Math.ceil(JSON.stringify(value ?? '').length / 4));
  } catch {
    return 1;
  }
}

/* ───────────────────────── native Ollama ───────────────────────── */

function ollamaModels(deps: Deps): Record<string, unknown> {
  const now = nowIso();
  const virtual = [
    {
      name: 'neuron',
      model: 'neuron',
      modified_at: now,
      size: 0,
      digest: 'brain-neuron',
      details: {
        parent_model: '',
        format: 'brain',
        family: 'neuron',
        families: ['neuron', 'brain'],
        parameter_size: 'virtual',
        quantization_level: 'free',
      },
      model_info: { 'general.context_length': 1_000_000, context_length: 1_000_000, tools: true },
    },
    {
      name: 'brain',
      model: 'brain',
      modified_at: now,
      size: 0,
      digest: 'brain-brain',
      details: {
        parent_model: '',
        format: 'brain',
        family: 'brain',
        families: ['brain'],
        parameter_size: 'virtual',
        quantization_level: 'free',
      },
      model_info: { 'general.context_length': 1_000_000, context_length: 1_000_000, tools: true },
    },
  ];
  return {
    models: [
      ...virtual,
      ...deps.catalog.free().map((m) => ({
        name: m.key,
        model: m.key,
        modified_at: now,
        size: 0,
        digest: `brain-${m.provider}`,
        details: {
          parent_model: '',
          format: 'brain',
          family: m.provider,
          families: [m.provider],
          parameter_size: '',
          quantization_level: 'free',
        },
        model_info: { context_length: m.context || 1_000_000, tools: m.tools ?? false },
      })),
    ],
  };
}

async function ollamaChat(ctx: Ctx, deps: Deps): Promise<void> {
  const req = await ctx.body();
  const messages = Array.isArray(req.messages) ? (req.messages as Array<Record<string, unknown>>) : [];
  const model = typeof req.model === 'string' && req.model.trim() ? req.model : 'auto';
  const stream = req.stream !== false;

  const body: Record<string, unknown> = {
    model,
    messages: messages.map((m) => {
      const msg: Record<string, unknown> = {
        role: m.role ?? 'user',
        content: typeof m.content === 'string' ? m.content : JSON.stringify(m.content ?? ''),
      };
      if (Array.isArray(m.tool_calls)) msg.tool_calls = m.tool_calls;
      if (typeof m.tool_call_id === 'string') msg.tool_call_id = m.tool_call_id;
      return msg;
    }),
    stream,
  };

  const options = (req.options ?? {}) as Record<string, unknown>;
  if (typeof options.num_predict === 'number') body.max_tokens = options.num_predict;
  if (typeof options.temperature === 'number') body.temperature = options.temperature;
  if (typeof options.top_p === 'number') body.top_p = options.top_p;
  if (Array.isArray(req.tools) && req.tools.length) body.tools = req.tools;

  if (!stream) {
    const result = await executeNonStream(deps, body, AbortSignal.timeout(300_000));
    if (!result.ok || !result.json) {
      sendError(ctx.res, 502, 'all free models failed', 'upstream_error', 'all_models_failed');
      return;
    }
    const choices = result.json.choices as Array<Record<string, unknown>> | undefined;
    const message = (choices?.[0]?.message ?? {}) as Record<string, unknown>;
    const toolCalls = (message.tool_calls as Array<Record<string, unknown>>) ?? [];
    sendJson(ctx.res, 200, {
      model: result.profile,
      created_at: nowIso(),
      message: {
        role: 'assistant',
        content: typeof message.content === 'string' ? message.content : '',
        ...(toolCalls.length
          ? {
              tool_calls: toolCalls.map((c) => {
                const fn = (c.function ?? {}) as Record<string, unknown>;
                return { function: { name: fn.name, arguments: safeParse(fn.arguments, {}) } };
              }),
            }
          : {}),
      },
      done: true,
      done_reason: 'stop',
      total_duration: 0,
      eval_count: (result.json.usage as { completion_tokens?: number } | undefined)?.completion_tokens ?? 0,
    });
    return;
  }

  // NDJSON streaming
  const { res } = ctx;
  const controller = new AbortController();
  const onClose = (): void => {
    if (!res.writableEnded) controller.abort();
  };
  res.on('close', onClose);
  res.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-cache' });

  let answeredModel = virtualProfile(String(model));
  try {
    for await (const item of streamChat(deps, body, controller.signal)) {
      answeredModel = item.profile;
      const choice = ((item.chunk.choices as Array<Record<string, unknown>>) ?? [])[0] ?? {};
      const delta = (choice.delta ?? {}) as Record<string, unknown>;
      const content = typeof delta.content === 'string' ? delta.content : '';
      if (content) {
        res.write(
          JSON.stringify({
            model: answeredModel,
            created_at: nowIso(),
            message: { role: 'assistant', content },
            done: false,
          }) + '\n',
        );
      }
      const calls = (delta.tool_calls as Array<Record<string, unknown>>) ?? [];
      for (const call of calls) {
        const fn = (call.function ?? {}) as Record<string, unknown>;
        if (!fn.name) continue;
        res.write(
          JSON.stringify({
            model: answeredModel,
            created_at: nowIso(),
            message: {
              role: 'assistant',
              content: '',
              tool_calls: [{ function: { name: fn.name, arguments: safeParse(fn.arguments, {}) } }],
            },
            done: false,
          }) + '\n',
        );
      }
    }
    res.write(
      JSON.stringify({
        model: answeredModel,
        created_at: nowIso(),
        message: { role: 'assistant', content: '' },
        done: true,
        done_reason: 'stop',
        total_duration: 0,
        eval_count: 0,
      }) + '\n',
    );
    res.end();
  } catch {
    res.write(JSON.stringify({ model: answeredModel, created_at: nowIso(), message: { role: 'assistant', content: '' }, done: true, done_reason: 'error' }) + '\n');
    res.end();
  } finally {
    res.off('close', onClose);
  }
}

async function ollamaGenerate(ctx: Ctx, deps: Deps): Promise<void> {
  const req = await ctx.body();
  const prompt = typeof req.prompt === 'string' ? req.prompt : '';
  const model = typeof req.model === 'string' && req.model.trim() ? req.model : 'auto';
  const body: Record<string, unknown> = {
    model,
    messages: [{ role: 'user', content: prompt }],
    stream: false,
  };
  const result = await executeNonStream(deps, body, AbortSignal.timeout(300_000));
  if (!result.ok || !result.json) {
    sendJson(ctx.res, 200, { model, created_at: nowIso(), response: '', done: true, done_reason: 'error' });
    return;
  }
  sendJson(ctx.res, 200, {
    model: result.profile,
    created_at: nowIso(),
    response: extractText(result.json),
    done: true,
    done_reason: 'stop',
    eval_count: (result.json.usage as { completion_tokens?: number } | undefined)?.completion_tokens ?? 0,
  });
}

/* ───────────────────────── registry ───────────────────────── */

export function registerCompat(app: HttpApp, deps: Deps): void {
  // Claude Code / any Anthropic client (and prefix variants some clients add)
  const anthropic = (ctx: Ctx) => anthropicMessages(ctx, deps);
  for (const prefix of ['', '/v1', '/api', '/api/v1', '/v1/v1']) {
    app.post(`${prefix}/messages`, anthropic);
    app.post(`${prefix}/messages/count_tokens`, async (ctx) => {
      const body = await ctx.body();
      sendJson(ctx.res, 200, { input_tokens: estimateTokens(body) });
    });
  }

  // Native Ollama API (some agents detect models with /api/tags)
  app.get('/api/tags', (ctx) => sendJson(ctx.res, 200, ollamaModels(deps)));
  app.get('/api/version', (ctx) => sendJson(ctx.res, 200, { version: '0.0.0-brain' }));
  app.post('/api/chat', (ctx) => ollamaChat(ctx, deps));
  app.post('/api/generate', (ctx) => ollamaGenerate(ctx, deps));
  app.get('/api/ps', (ctx) => sendJson(ctx.res, 200, { models: [] }));
  app.post('/api/show', async (ctx) => {
    const body = await ctx.body();
    const name = String(body.model ?? '');
    if (name === 'neuron' || name === 'brain') {
      sendJson(ctx.res, 200, {
        modelfile: `# ${name === 'neuron' ? 'NEURON (fast)' : 'BRAIN (original)'} — virtual model`,
        parameters: '',
        template: '',
        details: { family: name, families: [name, 'brain'], format: 'brain', quantization_level: 'free' },
        model_info: { 'general.context_length': 1_000_000, context_length: 1_000_000, tools: true },
      });
      return;
    }
    const model = deps.catalog.get(name);
    sendJson(ctx.res, 200, {
      modelfile: `# BRAIN: ${model?.key ?? 'unknown'}`,
      parameters: '',
      template: '',
      details: { family: model?.provider ?? 'brain', quantization_level: 'free' },
      model_info: { context_length: model?.context ?? 0, tools: model?.tools ?? false },
    });
  });
}

