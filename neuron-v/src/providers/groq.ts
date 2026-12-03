import type { AppConfig } from '../config.ts';
import type { Modality, ModelInfo, ProviderAdapter } from './types.ts';
import { slug } from './types.ts';

/**
 * Groq Cloud Inference (OpenAI-compatible).
 * Extreme speed (500+ tok/s) and a generous daily free quota.
 */
const BASE = 'https://api.groq.com/openai/v1';

const GROQ_CHAT_MODELS = new Set([
  'llama-3.3-70b-versatile',
  'llama-3.1-8b-instant',
  'llama-3.1-70b-versatile',
  'mixtral-8x7b-32768',
  'gemma2-9b-it',
  'qwen-2.5-coder-32b',
  'deepseek-r1-distill-llama-70b',
]);

const GROQ_TOOL_CAPABLE = new Set([
  'llama-3.3-70b-versatile',
  'llama-3.1-8b-instant',
  'llama-3.1-70b-versatile',
  'mixtral-8x7b-32768',
  'qwen-2.5-coder-32b',
]);

function headers(config: AppConfig): Record<string, string> {
  const h: Record<string, string> = {};
  const key = config.keys.GROQ_API_KEY;
  if (key) h.Authorization = `Bearer ${key}`;
  return h;
}

interface GroqModel {
  id: string;
  context_window?: number;
}

function toModel(raw: GroqModel): ModelInfo {
  const input: Modality[] = ['text'];
  return {
    key: slug('groq', raw.id),
    id: raw.id,
    provider: 'groq',
    name: raw.id,
    free: true,
    context: raw.context_window ?? 131072,
    maxOutput: 8192,
    tools: GROQ_TOOL_CAPABLE.has(raw.id),
    reasoning: /r1|deepseek|reason/i.test(raw.id),
    input,
    baseUrl: BASE,
    description: 'Groq LPUs Ultra-Fast Inference',
    routable: true,
  };
}

export const groq: ProviderAdapter = {
  id: 'groq',
  label: 'Groq LPU',
  home: 'https://console.groq.com/keys',
  worksWithoutKey: false,
  keyName: 'GROQ_API_KEY',
  headers,
  async listModels(config) {
    if (!config.keys.GROQ_API_KEY) return [];
    const res = await fetch(`${BASE}/models`, {
      headers: headers(config),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) throw new Error(`Groq /models returned ${res.status}`);
    const json = (await res.json()) as { data?: GroqModel[] };
    const list = (json.data ?? []).filter((m) => GROQ_CHAT_MODELS.has(m.id) || !/guard|whisper|vision/i.test(m.id));
    if (!list.length) throw new Error('Groq returned no models');
    return list.map(toModel);
  },
};
