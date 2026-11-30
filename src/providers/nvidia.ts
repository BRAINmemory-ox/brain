import type { AppConfig } from '../config.ts';
import type { Modality, ModelInfo, ProviderAdapter } from './types.ts';
import { slug } from './types.ts';

/**
 * NVIDIA NIM (OpenAI-compatible).
 * Whitelist of proven high-performance conversational models.
 * Safety-classification models (llama-guard), OCR parsers, and translation models are excluded.
 */
const BASE = 'https://integrate.api.nvidia.com/v1';

const NVIDIA_CHAT_MODELS = new Set([
  'nvidia/nemotron-3.5-bolt-e4b',
  'nvidia/nemotron-3.5-super-vl-120b-a12b',
  'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning',
  'nvidia/nemotron-3.5-lightning-30b-a3b',
  'nvidia/nemotron-3-ultra-550b-a55b',
  'meta/llama-3.2-90b-vision-instruct',
  'poolside/laguna-xs-2.1',
  'stepfun-ai/step-5-preview',
  'minimaxai/minimax-m3.1-flash',
  'meta/muse-glimmer-30b',
]);

/** Models that support tool calls (function/tool calling) */
const NVIDIA_TOOL_CAPABLE = new Set([
  'nvidia/nemotron-3.5-bolt-e4b',
  'nvidia/nemotron-3.5-super-vl-120b-a12b',
  'nvidia/nemotron-3-ultra-550b-a55b',
  'meta/llama-3.2-90b-vision-instruct',
  'minimaxai/minimax-m3.1-flash',
]);

function headers(config: AppConfig): Record<string, string> {
  const h: Record<string, string> = {};
  const key = config.keys.NVIDIA_API_KEY;
  if (key) h.Authorization = `Bearer ${key}`;
  return h;
}

interface NvidiaModel {
  id: string;
  name?: string;
}

function toModel(raw: NvidiaModel): ModelInfo {
  const input: Modality[] = ['text'];
  return {
    key: slug('nvidia', raw.id),
    id: raw.id,
    provider: 'nvidia',
    name: raw.name ?? raw.id,
    free: true,
    context: 131072,
    maxOutput: 8192,
    tools: NVIDIA_TOOL_CAPABLE.has(raw.id),
    reasoning: /reason|ultra|super|bolt|laguna|omni/i.test(raw.id),
    input,
    baseUrl: BASE,
    description: 'NVIDIA NIM High-Performance Inference',
    routable: true,
  };
}

export const nvidia: ProviderAdapter = {
  id: 'nvidia',
  label: 'NVIDIA NIM',
  home: 'https://build.nvidia.com',
  worksWithoutKey: false,
  keyName: 'NVIDIA_API_KEY',
  headers,
  async listModels(config) {
    if (!config.keys.NVIDIA_API_KEY) return [];
    const res = await fetch(`${BASE}/models`, {
      headers: headers(config),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) throw new Error(`NVIDIA /models returned ${res.status}`);
    const json = (await res.json()) as { data?: NvidiaModel[] };
    const list = (json.data ?? []).filter((m) => NVIDIA_CHAT_MODELS.has(m.id));
    if (!list.length) throw new Error('NVIDIA NIM returned no valid whitelisted models');
    return list.map(toModel);
  },
};
