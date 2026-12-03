import type { AppConfig } from '../config.ts';
import type { Modality, ModelInfo, ProviderAdapter } from './types.ts';
import { asNumber, isZeroPrice, slug } from './types.ts';

/** DeepInfra API (requires a positive balance). */
const BASE = 'https://api.deepinfra.com/v1/openai';

function headers(config: AppConfig): Record<string, string> {
  const h: Record<string, string> = {};
  const key = config.keys.DEEPINFRA_API_KEY;
  if (key) h.Authorization = `Bearer ${key}`;
  return h;
}

interface DeepInfraModel {
  id: string;
  name?: string;
  description?: string;
  context_length?: number;
  pricing?: Record<string, string>;
  capabilities?: { tools?: { supported?: boolean }; reasoning?: { supported?: boolean } };
}

function toModel(raw: DeepInfraModel): ModelInfo {
  const pricing = raw.pricing ?? {};
  // Free only if it explicitly has a documented price of 0
  const free = isZeroPrice(pricing.prompt) && isZeroPrice(pricing.completion);
  const input: Modality[] = ['text'];
  return {
    key: slug('deepinfra', raw.id),
    id: raw.id,
    provider: 'deepinfra',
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

export const deepinfra: ProviderAdapter = {
  id: 'deepinfra',
  label: 'DeepInfra',
  home: 'https://deepinfra.com',
  worksWithoutKey: false,
  keyName: 'DEEPINFRA_API_KEY',
  headers,
  async listModels(config) {
    if (!config.keys.DEEPINFRA_API_KEY) return [];
    const res = await fetch(`${BASE}/models`, {
      headers: headers(config),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`DeepInfra /models returned ${res.status}`);
    const json = (await res.json()) as { data?: DeepInfraModel[] };
    const list = json.data ?? [];
    return list.map(toModel);
  },
};
