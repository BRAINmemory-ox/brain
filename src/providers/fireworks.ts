import type { AppConfig } from '../config.ts';
import type { Modality, ModelInfo, ProviderAdapter } from './types.ts';
import { asNumber, isZeroPrice, slug } from './types.ts';

/** Fireworks AI API (OpenAI-compatible). */
const BASE = 'https://api.fireworks.ai/inference/v1';

function headers(config: AppConfig): Record<string, string> {
  const h: Record<string, string> = {};
  const key = config.keys.FIREWORKS_API_KEY;
  if (key) h.Authorization = `Bearer ${key}`;
  return h;
}

interface FireworksModel {
  id: string;
  name?: string;
  description?: string;
  context_length?: number;
  pricing?: Record<string, string>;
  capabilities?: { tools?: { supported?: boolean }; reasoning?: { supported?: boolean } };
}

function toModel(raw: FireworksModel): ModelInfo {
  const pricing = raw.pricing ?? {};
  const free = isZeroPrice(pricing.prompt) && isZeroPrice(pricing.completion);
  const input: Modality[] = ['text'];
  return {
    key: slug('fireworks', raw.id),
    id: raw.id,
    provider: 'fireworks',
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

export const fireworks: ProviderAdapter = {
  id: 'fireworks',
  label: 'Fireworks AI',
  home: 'https://fireworks.ai',
  worksWithoutKey: false,
  keyName: 'FIREWORKS_API_KEY',
  headers,
  async listModels(config) {
    if (!config.keys.FIREWORKS_API_KEY) return [];
    const res = await fetch(`${BASE}/models`, {
      headers: headers(config),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`Fireworks /models returned ${res.status}`);
    const json = (await res.json()) as { data?: FireworksModel[] };
    const list = json.data ?? [];
    return list.map(toModel);
  },
};
