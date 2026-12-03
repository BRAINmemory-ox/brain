import type { AppConfig } from '../config.ts';
import type { Modality, ModelInfo, ProviderAdapter } from './types.ts';
import { asNumber, isZeroPrice, slug } from './types.ts';

/** Google AI Studio via an OpenAI-compatible endpoint. */
const BASE = 'https://generativelanguage.googleapis.com/v1beta/openai';

function headers(config: AppConfig): Record<string, string> {
  const h: Record<string, string> = {};
  const key = config.keys.GEMINI_API_KEY;
  if (key) h.Authorization = `Bearer ${key}`;
  return h;
}

interface GeminiModel {
  id: string;
  name?: string;
  description?: string;
  context_length?: number;
  pricing?: Record<string, string>;
  capabilities?: { tools?: { supported?: boolean }; reasoning?: { supported?: boolean } };
}

/**
 * Gemini's OpenAI-compatible endpoint does not publish prices. Without prices,
 * only the models Google includes in its free tier are considered free;
 * the rest are marked as non-routable to avoid wasting attempts on 429/403.
 */
const FREE_TIER = /gemini-2\.[05]-(flash|flash-lite)|gemini-2\.0-flash|gemini-1\.5-flash(?!-8b)|gemma-/i;
const NOT_FREE = /pro|ultra|image|tts|live|embedding|aqa|learnlm|computer-use|veo|imagen/i;

function toModel(raw: GeminiModel): ModelInfo {
  const pricing = raw.pricing ?? {};
  const priced = pricing.prompt !== undefined && pricing.completion !== undefined;
  const free = priced
    ? isZeroPrice(pricing.prompt) && isZeroPrice(pricing.completion)
    : FREE_TIER.test(raw.id) && !NOT_FREE.test(raw.id);
  const input: Modality[] = ['text'];
  return {
    key: slug('gemini', raw.id),
    id: raw.id,
    provider: 'gemini',
    name: raw.name ?? raw.id,
    free,
    context: asNumber(raw.context_length, 0),
    maxOutput: 0,
    tools: raw.capabilities?.tools?.supported === true,
    reasoning: raw.capabilities?.reasoning?.supported === true,
    input,
    baseUrl: BASE,
    description: raw.description?.slice(0, 400),
    routable: free,
  };
}

export const gemini: ProviderAdapter = {
  id: 'gemini',
  label: 'Google AI Studio',
  home: 'https://aistudio.google.com/apikey',
  worksWithoutKey: false,
  keyName: 'GEMINI_API_KEY',
  headers,
  async listModels(config) {
    const res = await fetch(`${BASE}/models`, {
      headers: headers(config),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`Gemini /models returned ${res.status}`);
    const json = (await res.json()) as { data?: GeminiModel[] };
    const list = json.data ?? [];
    if (!list.length) throw new Error('Gemini returned an empty catalog');
    return list.map(toModel);
  },
};
