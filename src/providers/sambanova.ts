import type { AppConfig } from '../config.ts';
import type { Modality, ModelInfo, ProviderAdapter } from './types.ts';
import { asNumber, isZeroPrice, slug } from './types.ts';

/** SambaNova API (OpenAI-compatible). */
const BASE = 'https://api.sambanova.ai/v1';

function headers(config: AppConfig): Record<string, string> {
  const h: Record<string, string> = {};
  const key = config.keys.SAMBANOVA_API_KEY;
  if (key) h.Authorization = `Bearer ${key}`;
  return h;
}

interface SambaNovaModel {
  id: string;
  name?: string;
  description?: string;
  context_length?: number;
  pricing?: Record<string, string>;
  capabilities?: { tools?: { supported?: boolean }; reasoning?: { supported?: boolean } };
}

function toModel(raw: SambaNovaModel): ModelInfo {
  const pricing = raw.pricing ?? {};
  const free = !raw.pricing || (isZeroPrice(pricing.prompt) && isZeroPrice(pricing.completion));
  const input: Modality[] = ['text'];
  return {
    key: slug('sambanova', raw.id),
    id: raw.id,
    provider: 'sambanova',
    name: raw.name ?? raw.id,
    free,
    context: asNumber(raw.context_length, 0),
    maxOutput: 0,
    tools: raw.capabilities?.tools?.supported === true,
    reasoning: raw.capabilities?.reasoning?.supported === true,
    input,
    baseUrl: BASE,
    description: raw.description?.slice(0, 400),
    routable: true,
  };
}

export const sambanova: ProviderAdapter = {
  id: 'sambanova',
  label: 'SambaNova',
  home: 'https://sambanova.ai',
  worksWithoutKey: false,
  keyName: 'SAMBANOVA_API_KEY',
  headers,
  async listModels(config) {
    const res = await fetch(`${BASE}/models`, {
      headers: headers(config),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`SambaNova /models returned ${res.status}`);
    const json = (await res.json()) as { data?: SambaNovaModel[] };
    const list = json.data ?? [];
    if (!list.length) throw new Error('SambaNova returned an empty catalog');
    return list.map(toModel);
  },
};
