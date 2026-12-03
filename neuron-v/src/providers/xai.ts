import type { AppConfig } from '../config.ts';
import type { Modality, ModelInfo, ProviderAdapter } from './types.ts';
import { slug } from './types.ts';

/**
 * xAI Grok (OpenAI-compatible).
 */
const BASE = 'https://api.x.ai/v1';

function headers(config: AppConfig): Record<string, string> {
  const h: Record<string, string> = {};
  const key = config.keys.XAI_API_KEY;
  if (key) h.Authorization = `Bearer ${key}`;
  return h;
}

interface XaiModel {
  id: string;
}

function toModel(raw: XaiModel): ModelInfo {
  const input: Modality[] = ['text'];
  return {
    key: slug('xai', raw.id),
    id: raw.id,
    provider: 'xai',
    name: raw.id,
    free: true,
    context: 131072,
    maxOutput: 8192,
    tools: true,
    reasoning: /grok-3|grok-2|reason/i.test(raw.id),
    input,
    baseUrl: BASE,
    description: 'xAI Grok Inference',
    routable: true,
  };
}

export const xai: ProviderAdapter = {
  id: 'xai',
  label: 'xAI (Grok)',
  home: 'https://console.x.ai',
  worksWithoutKey: false,
  keyName: 'XAI_API_KEY',
  headers,
  async listModels(config) {
    if (!config.keys.XAI_API_KEY) return [];
    const res = await fetch(`${BASE}/models`, {
      headers: headers(config),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) throw new Error(`xAI /models returned ${res.status}`);
    const json = (await res.json()) as { data?: XaiModel[] };
    const list = (json.data ?? []).filter((m) => /grok/i.test(m.id));
    if (!list.length) throw new Error('xAI returned no models');
    return list.map(toModel);
  },
};
