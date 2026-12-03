import type { AppConfig } from '../config.ts';
import type { Modality, ModelInfo, ProviderAdapter } from './types.ts';
import { asNumber, slug } from './types.ts';

const BASE = 'https://ai-gateway.kilo.ai/api/v1';

const KILO_EXCLUDED = new Set([
  'stealth/crouton-alpha', // Fails with a timeout
]);

function headers(config: AppConfig): Record<string, string> {
  const h: Record<string, string> = {};
  const key = config.keys.KILO_API_KEY;
  if (key) h.Authorization = `Bearer ${key}`;
  return h;
}

interface KiloModel {
  id: string;
  name?: string;
  description?: string;
  context_length?: number;
  isFree?: boolean;
  architecture?: { input_modalities?: string[] };
  top_provider?: { max_completion_tokens?: number; context_length?: number };
  supported_parameters?: string[];
  autoRouting?: { models?: string[] };
}

function toModel(raw: KiloModel): ModelInfo {
  const params = raw.supported_parameters ?? [];
  const input = (raw.architecture?.input_modalities ?? ['text']).filter(
    (m): m is Modality => m === 'text' || m === 'image' || m === 'audio' || m === 'file',
  );

  // liquid/lfm-3-1.7b fails with a 400 error if the tools schema has more than 10 levels of nesting
  const supportsComplexTools = params.includes('tools') && !raw.id.includes('liquid') && !raw.id.includes('lfm-3');

  return {
    key: slug('kilo', raw.id),
    id: raw.id,
    provider: 'kilo',
    name: raw.name ?? raw.id,
    free: raw.isFree === true || raw.id.startsWith('kilo-auto/free'),
    context: asNumber(raw.context_length ?? raw.top_provider?.context_length, 0),
    maxOutput: asNumber(raw.top_provider?.max_completion_tokens, 0),
    tools: supportsComplexTools,
    reasoning: params.includes('reasoning') || params.includes('include_reasoning'),
    input: input.length ? input : ['text'],
    baseUrl: BASE,
    description: raw.description?.slice(0, 400),
    routable: true,
  };
}

export const kilo: ProviderAdapter = {
  id: 'kilo',
  label: 'Kilo Gateway',
  home: 'https://app.kilo.ai',
  worksWithoutKey: true,
  keyName: 'KILO_API_KEY',
  headers,
  async listModels(config) {
    const res = await fetch(`${BASE}/models`, {
      headers: headers(config),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`Kilo /models returned ${res.status}`);
    const json = (await res.json()) as { data?: KiloModel[] };
    const list = (json.data ?? []).filter((m) => !KILO_EXCLUDED.has(m.id));
    if (!list.length) throw new Error('Kilo returned an empty catalog');
    return list.map(toModel);
  },
};
