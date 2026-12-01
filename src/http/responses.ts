import { randomUUID } from 'node:crypto';
import type { Ctx, HttpApp } from './server.ts';
import { sendError, sendJson } from './server.ts';
import type { Deps } from '../core/deps.ts';
import { executeNonStream } from '../core/execute.ts';
import { NoModelError, streamChat, UpstreamFailureError } from '../core/stream.ts';
import { virtualProfile } from '../core/router.ts';

/**
 * OpenAI Responses API (`POST /v1/responses`).
 *
 * This is the protocol Codex CLI uses by default and the one the new OpenAI
 * SDKs adopted. It is translated to chat/completions and wrapped again in
 * `response.*` events.
 */

const nid = (prefix: string): string => `${prefix}_${randomUUID().replace(/-/g, '').slice(0, 24)}`;
const nowSec = (): number => Math.floor(Date.now() / 1000);

interface RespRequest {
  model?: string;
  input?: unknown;
  instructions?: unknown;
  stream?: boolean;
  max_output_tokens?: number;
  temperature?: number;
  top_p?: number;
  tools?: unknown;
  tool_choice?: unknown;
  [key: string]: unknown;
}

type ChatMessage = Record<string, unknown>;

function contentToChat(content: unknown): unknown {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  const parts: Array<Record<string, unknown>> = [];
  for (const part of content as Array<Record<string, unknown>>) {
    if (!part || typeof part !== 'object') continue;
    if (part.type === 'input_text' || part.type === 'text' || part.type === 'output_text') {
      parts.push({ type: 'text', text: String(part.text ?? '') });
    } else if (part.type === 'input_image') {
      parts.push({ type: 'image_url', image_url: { url: String(part.image_url ?? part.url ?? '') } });
    }
  }
  if (!parts.length) return '';
  const onlyText = parts.every((p) => p.type === 'text');
  return onlyText ? parts.map((p) => String(p.text ?? '')).join('\n') : parts;
}

function inputToMessages(input: unknown): ChatMessage[] {
  if (typeof input === 'string') return [{ role: 'user', content: input }];
  if (!Array.isArray(input)) return [];

  const messages: ChatMessage[] = [];
  for (const item of input as Array<Record<string, unknown>>) {
    if (!item || typeof item !== 'object') continue;

    if (item.type === 'function_call_output') {
      messages.push({
        role: 'tool',
        tool_call_id: String(item.call_id ?? ''),
        content: typeof item.output === 'string' ? item.output : JSON.stringify(item.output ?? ''),
      });
      continue;
    }

    if (item.type === 'function_call') {
      const last = messages[messages.length - 1];
      const call = {
        id: String(item.call_id ?? nid('call')),
        type: 'function',
        function: { name: String(item.name ?? 'tool'), arguments: String(item.arguments ?? '{}') },
      };
      if (last && last.role === 'assistant') {
        const calls = (last.tool_calls as unknown[]) ?? [];
        calls.push(call);
        last.tool_calls = calls;
      } else {
        messages.push({ role: 'assistant', content: null, tool_calls: [call] });
      }
      continue;
    }

    const role = item.role === 'assistant' || item.role === 'system' ? item.role : 'user';
    messages.push({ role, content: contentToChat(item.content) });
  }
  return messages;
}

function buildChatBody(req: RespRequest): Record<string, unknown> {
  const messages: ChatMessage[] = [];
  if (typeof req.instructions === 'string' && req.instructions.trim()) {
    messages.push({ role: 'system', content: req.instructions });
  }
  messages.push(...inputToMessages(req.input));

  const body: Record<string, unknown> = {
    model: typeof req.model === 'string' && req.model.trim() ? req.model : 'auto',
    messages,
  };
  if (typeof req.max_output_tokens === 'number') body.max_tokens = req.max_output_tokens;
  if (typeof req.temperature === 'number') body.temperature = req.temperature;
  if (typeof req.top_p === 'number') body.top_p = req.top_p;

  const tools = Array.isArray(req.tools)
    ? (req.tools as Array<Record<string, unknown>>).filter((t) => t && t.type === 'function')
    : [];
  if (tools.length) {
    body.tools = tools.map((t) => ({
      type: 'function',
      function: {
        name: String(t.name ?? 'tool'),
        description: String(t.description ?? ''),
        parameters: t.parameters ?? { type: 'object', properties: {} },
      },
    }));
    const choice = req.tool_choice as Record<string, unknown> | string | undefined;
    if (choice === 'auto' || choice === 'required' || choice === 'none') body.tool_choice = choice;
    else if (choice && typeof choice === 'object' && choice.name) {
      body.tool_choice = { type: 'function', function: { name: choice.name } };
    }
  }

  return body;
}

function responseObject(json: Record<string, unknown>, requestedModel: string): Record<string, unknown> {
  const choices = (json.choices as Array<Record<string, unknown>>) ?? [];
  const choice = choices[0] ?? {};
  const message = (choice.message ?? {}) as Record<string, unknown>;
  const output: Array<Record<string, unknown>> = [];

  const text = typeof message.content === 'string' ? message.content : '';
  if (text) {
    output.push({
      type: 'message',
      id: nid('msg'),
      status: 'completed',
      role: 'assistant',
      content: [{ type: 'output_text', text, annotations: [] }],
    });
  }

  for (const call of (message.tool_calls as Array<Record<string, unknown>>) ?? []) {
    const fn = (call.function ?? {}) as Record<string, unknown>;
    output.push({
      type: 'function_call',
      id: nid('fc'),
      call_id: String(call.id ?? nid('call')),
      name: String(fn.name ?? 'tool'),
      arguments: String(fn.arguments ?? '{}'),
      status: 'completed',
    });
  }

  if (!output.length) {
    output.push({
      type: 'message',
      id: nid('msg'),
      status: 'completed',
      role: 'assistant',
      content: [{ type: 'output_text', text: '', annotations: [] }],
    });
  }

  const usage = (json.usage ?? {}) as Record<string, number>;
  const inputTokens = usage.prompt_tokens ?? 0;
  const outputTokens = usage.completion_tokens ?? 0;

  return {
    id: nid('resp'),
    object: 'response',
    created_at: nowSec(),
    status: 'completed',
    model: requestedModel,
    output,
    output_text: text,
    error: null,
    incomplete_details: null,
    usage: {
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      total_tokens: inputTokens + outputTokens,
    },
  };
}

async function handleResponses(ctx: Ctx, deps: Deps): Promise<void> {
  const req = (await ctx.body()) as RespRequest;
  const requestedModel = typeof req.model === 'string' && req.model.trim() ? req.model : 'auto';
  const body = buildChatBody(req);

  if (!Array.isArray(body.messages) || (body.messages as unknown[]).length === 0) {
    sendError(
      ctx.res,
      400,
      'Missing "input": send a string or at least one message item.',
      'invalid_request_error',
      'missing_input',
    );
    return;
  }

  if (req.stream !== true) {
    const result = await executeNonStream(deps, body, AbortSignal.timeout(300_000));
    if (result.ok && result.json) {
      ctx.res.setHeader('x-brain-model', result.model?.key ?? result.profile);
      ctx.res.setHeader('x-brain-provider', result.model?.provider ?? result.profile);
      ctx.res.setHeader('x-brain-virtual-model', result.profile);
      sendJson(ctx.res, 200, responseObject(result.json, result.profile));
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
    const message =
      result.error === 'not-found'
        ? `No model named "${requestedModel}" exists. Use model="neuron".`
        : `Could not complete: ${result.attempts.map((a) => `${a.model}:${a.status}`).join(', ').slice(0, 300)}`;
    ctx.res.setHeader('retry-after', '5');
    sendError(ctx.res, status, message, 'upstream_error', 'all_models_failed');
    return;
  }

  // Without this, the upstream returns full JSON and the SSE parser sees no chunks.
  body.stream = true;
  body.stream_options = { include_usage: true };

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

  const emit = (event: string, data: unknown): void => {
    if (res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const responseId = nid('resp');
  const baseResponse = {
    id: responseId,
    object: 'response',
    created_at: nowSec(),
    status: 'in_progress',
    model: requestedModel,
    output: [] as Array<Record<string, unknown>>,
    output_text: '',
    usage: null,
  };
  emit('response.created', { type: 'response.created', response: baseResponse });

  const messageItemId = nid('msg');
  let textOpen = false;
  let text = '';
  let toolCounter = 0;
  const tools = new Map<number, { itemId: string; callId: string; name: string; args: string; index: number }>();
  // The Codex TUI duplicates the text if it receives the final item in
  // addition to the deltas. By default they are off; `brain_deltas: true`
  // re-enables them for clients that need token-by-token streaming.
  const emitDeltas = req.brain_deltas === true || req.neuron_deltas === true;

  try {
    for await (const item of streamChat(deps, body, controller.signal)) {
      const choice = ((item.chunk.choices as Array<Record<string, unknown>>) ?? [])[0] ?? {};
      const delta = (choice.delta ?? {}) as Record<string, unknown>;

      if (typeof delta.content === 'string' && delta.content) {
        // Without `output_item.added`: Codex creates a new message per item and
        // ended up painting the response twice. We only send the close.
        textOpen = true;
        text += delta.content;
        if (emitDeltas) {
          emit('response.output_text.delta', {
            type: 'response.output_text.delta',
            item_id: messageItemId,
            output_index: 0,
            content_index: 0,
            delta: delta.content,
          });
        }
      }

      for (const call of (delta.tool_calls as Array<Record<string, unknown>>) ?? []) {
        const slot = typeof call.index === 'number' ? call.index : 0;
        const fn = (call.function ?? {}) as Record<string, unknown>;
        let entry = tools.get(slot);
        if (!entry) {
          // The text message always takes index 0; the tools come after.
          const index = 1 + toolCounter;
          toolCounter += 1;
          entry = {
            itemId: nid('fc'),
            callId: String(call.id ?? nid('call')),
            name: String(fn.name ?? 'tool'),
            args: '',
            index,
          };
          tools.set(slot, entry);
          emit('response.output_item.added', {
            type: 'response.output_item.added',
            output_index: entry.index,
            item: {
              id: entry.itemId,
              type: 'function_call',
              status: 'in_progress',
              name: entry.name,
              arguments: '',
              call_id: entry.callId,
            },
          });
        }
        if (typeof fn.arguments === 'string' && fn.arguments) {
          entry.args += fn.arguments;
          emit('response.function_call_arguments.delta', {
            type: 'response.function_call_arguments.delta',
            item_id: entry.itemId,
            output_index: entry.index,
            delta: fn.arguments,
          });
        }
      }
    }

    const output: Array<Record<string, unknown>> = [];
    if (textOpen) {
      // The text goes only in `response.completed`: emitting the item as well
      // made Codex paint the same response twice.
      const messageItem = {
        id: messageItemId,
        type: 'message',
        status: 'completed',
        role: 'assistant',
        content: [{ type: 'output_text', text, annotations: [] }],
      };
      emit('response.output_item.done', {
        type: 'response.output_item.done',
        output_index: 0,
        item: messageItem,
      });
      output.push(messageItem);
    } else {
      const emptyItem = {
        id: messageItemId,
        type: 'message',
        status: 'completed',
        role: 'assistant',
        content: [{ type: 'output_text', text: '', annotations: [] }],
      };
      emit('response.output_item.added', {
        type: 'response.output_item.added',
        output_index: 0,
        item: { ...emptyItem, status: 'in_progress', content: [] },
      });
      emit('response.output_item.done', {
        type: 'response.output_item.done',
        output_index: 0,
        item: emptyItem,
      });
      output.push(emptyItem);
    }

    for (const entry of tools.values()) {
      const fnItem = {
        id: entry.itemId,
        type: 'function_call',
        status: 'completed',
        name: entry.name,
        arguments: entry.args || '{}',
        call_id: entry.callId,
      };
      emit('response.output_item.done', {
        type: 'response.output_item.done',
        output_index: entry.index,
        item: fnItem,
      });
      output.push(fnItem);
    }

    emit('response.completed', {
      type: 'response.completed',
      response: {
        ...baseResponse,
        status: 'completed',
        // The text travels in the final output of the completed event.
        output,
        output_text: text,
        usage: { input_tokens: 0, output_tokens: 0, total_tokens: 0 },
      },
    });
    res.end();
  } catch (error) {
    const message =
      error instanceof NoModelError
        ? 'model unavailable'
        : error instanceof UpstreamFailureError
          ? `all free models failed: ${error.attempts.join(' | ').slice(0, 200)}`
          : 'brain failure';
    emit('response.failed', {
      type: 'response.failed',
      response: { ...baseResponse, status: 'failed', error: { code: 'upstream_error', message } },
    });
    res.end();
  } finally {
    res.off('close', onClose);
  }
}

export function registerResponses(app: HttpApp, deps: Deps): void {
  const handler = (ctx: Ctx): Promise<void> => handleResponses(ctx, deps);
  app.post('/v1/responses', handler);
  app.post('/api/v1/responses', handler);
  app.post('/responses', handler);
}

