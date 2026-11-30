import type { AppConfig } from '../config.ts';
import type { Modality, ModelInfo, ProviderAdapter } from './types.ts';
import { asNumber, slug } from './types.ts';

/**
 * Mistral La Plateforme (OpenAI-compatible).
 *
 * The /v1/models endpoint lists 55+ models, but with a free tier only
 * the ones in the free plan work: Mistral Large, Mistral Small (versions
 * from the 2026 line), Z.ai GLM 5.3, DeepSeek V4 Flash 1017. The rest are
 * paid, Labs, OCR, embed, moderation or transcription.
 */
const BASE = 'https://api.mistral.ai/v1';

/** IDs that Mistral La Plateforme's free tier accepts without a 402/429 error. */
const MISTRAL_FREE = new Set([
  'mistral-large-4-0',
  'mistral-large-4-1t-a52b',
  'mistral-small-4-0-26-03',
  'mistral-small-4-0',
  'ministral-3b-2512',
  'ministral-8b-2512',
  'ministral-14b-2512',
  'zai-glm-5-3-flash',
  'deepseek-v4.1-flash-1017',
  'deepseek-v4.1-flash',
]);

interface MistralModel {
  id: string;
  name?: string;
  description?: string;
  context_length?: number;
  max_context_length?: number;
  capabilities?: {
    completion_chat?: boolean;
    function_calling?: boolean;
    tools?: { supported?: boolean };
    reasoning?: boolean | { supported?: boolean };
  };
}

function isChatModel(raw: MistralModel): boolean {
  if (!raw.id) return false;
  if (MISTRAL_FREE.has(raw.id)) return true;
  // Any OCR / Embed / Moderation / Voxtral / Pixtral: never free chat.
  if (/\b(ocr|embed|moderation|voxtral|pixtral|transcribe|classify|codestral-2508)\b/i.test(raw.id)) return false;
  // Labs (the "mistral-small-...-latest" ones not listed) are usually premium.
  if (/labs-mistral/i.test(raw.id)) return false;
  return /(mistral|ministral|devstral|codestral|llama|deepseek|qwen|glm)\w*-(instruct|chat|preview)/i.test(raw.id);
}

function toModel(raw: MistralModel): ModelInfo {
  const caps = raw.capabilities ?? {};
  const hasTools =
    caps.function_calling === true ||
    caps.tools?.supported === true ||
    (MISTRAL_FREE.has(raw.id) && !/3b/i.test(raw.id));
  const hasReasoning =
    caps.reasoning === true ||
    (typeof caps.reasoning === 'object' && caps.reasoning?.supported === true);

  return {
    key: slug('mistral', raw.id),
    id: raw.id,
    provider: 'mistral',
    name: raw.name ?? raw.id,
    free: true,
    context: asNumber(raw.max_context_length ?? raw.context_length, 32768),
    maxOutput: 8192,
    tools: Boolean(hasTools),
    reasoning: Boolean(hasReasoning),
    input: ['text'] as Modality[],
    baseUrl: BASE,
    description: raw.description?.slice(0, 400),
    routable: true,
  };
}

function headers(config: AppConfig): Record<string, string> {
  const h: Record<string, string> = {};
  const key = config.keys.MISTRAL_API_KEY;
  if (key) h.Authorization = `Bearer ${key}`;
  return h;
}

export const mistral: ProviderAdapter = {
  id: 'mistral',
  label: 'Mistral',
  home: 'https://mistral.ai',
  worksWithoutKey: false,
  keyName: 'MISTRAL_API_KEY',
  headers,
  async listModels(config) {
    const res = await fetch(`${BASE}/models`, {
      headers: headers(config),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`Mistral /models returned ${res.status}`);
    const json = (await res.json()) as { data?: MistralModel[] };
    const list = (json.data ?? []).filter((m) => MISTRAL_FREE.has(m.id) || isChatModel(m));
    if (!list.length) throw new Error('Mistral: none in free tier');
    return list.map(toModel);
  },
};
