import type { AppConfig } from '../config.ts';
import type { Modality, ModelInfo, ProviderAdapter } from './types.ts';
import { asNumber, isZeroPrice, slug } from './types.ts';

/**
 * OpenRouter (OpenAI-compatible).
 * Contains more than 20 completely free models with the :free suffix.
 */
const BASE = 'https://openrouter.ai/api/v1';

function headers(config: AppConfig): Record<string, string> {
  const h: Record<string, string> = {
    'HTTP-Referer': 'http://127.0.0.1:8787',
    'X-Title': 'BRAIN',
  };
  const key = config.keys.OPENROUTER_API_KEY;
  if (key) h.Authorization = `Bearer ${key}`;
  return h;
}

interface OpenRouterModel {
  id: string;
  name?: string;
  description?: string;
  context_length?: number;
  pricing?: { prompt?: string; completion?: string };
  architecture?: { modality?: string; instruct_type?: string };
}

function toModel(raw: OpenRouterModel): ModelInfo {
  const pricing = raw.pricing ?? {};
  const isFree =
    raw.id.endsWith(':free') ||
    (isZeroPrice(pricing.prompt) && isZeroPrice(pricing.completion));

  const input: Modality[] = ['text'];
  return {
    key: slug('openrouter', raw.id),
    id: raw.id,
    provider: 'openrouter',
    name: raw.name ?? raw.id,
    free: isFree,
    context: asNumber(raw.context_length, 32768),
    maxOutput: 8192,
    tools: !raw.id.includes('liquid') && !raw.id.includes('crouton'),
    reasoning: /r1|reason|deepseek/i.test(raw.id),
    input,
    baseUrl: BASE,
    description: raw.description?.slice(0, 400),
    routable: isFree,
  };
}

export const openrouter: ProviderAdapter = {
  id: 'openrouter',
  label: 'OpenRouter',
  home: 'https://openrouter.ai/keys',
  worksWithoutKey: false,
  keyName: 'OPENROUTER_API_KEY',
  headers,
  async listModels(config) {
    const res = await fetch(`${BASE}/models`, {
      headers: headers(config),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`OpenRouter /models returned ${res.status}`);
    const json = (await res.json()) as { data?: OpenRouterModel[] };
    const list = (json.data ?? []).filter((m) => m.id.endsWith(':free'));
    return list.map(toModel);
  },
};
