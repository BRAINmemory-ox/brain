import type { AppConfig } from '../config.ts';
import type { Modality, ModelInfo, ProviderAdapter } from './types.ts';
import { asNumber, slug } from './types.ts';

/** Cerebras Ultra-Fast API (OpenAI-compatible). */
const BASE = 'https://api.cerebras.ai/v1';

function headers(config: AppConfig): Record<string, string> {
  const h: Record<string, string> = {};
  const key = config.keys.CEREBRAS_API_KEY;
  if (key) h.Authorization = `Bearer ${key}`;
  return h;
}

interface CerebrasModel {
  id: string;
  name?: string;
  description?: string;
  context_length?: number;
  pricing?: Record<string, string>;
  capabilities?: { tools?: { supported?: boolean }; reasoning?: { supported?: boolean } };
}

function toModel(raw: CerebrasModel): ModelInfo {
  const input: Modality[] = ['text'];
  // gpt-oss-120b natively supports tool calling, confirmed
  const isToolCapable = /oss|120b/i.test(raw.id);

  return {
    key: slug('cerebras', raw.id),
    id: raw.id,
    provider: 'cerebras',
    name: raw.name ?? raw.id,
    free: true,
    context: asNumber(raw.context_length, 131072),
    maxOutput: 8192,
    tools: isToolCapable,
    reasoning: /oss|reason/i.test(raw.id),
    input,
    baseUrl: BASE,
    description: 'Cerebras Ultra-Fast Wafer-Scale Engine',
    routable: true,
  };
}

export const cerebras: ProviderAdapter = {
  id: 'cerebras',
  label: 'Cerebras',
  home: 'https://cerebras.ai',
  worksWithoutKey: false,
  keyName: 'CEREBRAS_API_KEY',
  headers,
  async listModels(config) {
    if (!config.keys.CEREBRAS_API_KEY) return [];
    const res = await fetch(`${BASE}/models`, {
      headers: headers(config),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`Cerebras /models returned ${res.status}`);
    const json = (await res.json()) as { data?: CerebrasModel[] };
    const list = json.data ?? [];
    if (!list.length) throw new Error('Cerebras returned an empty catalog');
    return list.map(toModel);
  },
};
