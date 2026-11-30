import type { AppConfig, KeyName } from '../config.ts';

export type ProviderId =
  | 'kilo'
  | 'zen'
  | 'ollama'
  | 'cerebras'
  | 'mistral'
  | 'nvidia'
  | 'groq'
  | 'openrouter'
  | 'gemini'
  | 'xai'
  | 'deepinfra'
  | 'sambanova'
  | 'fireworks'
  // Extra providers defined in data/providers.json
  | (string & {});

export type Modality = 'text' | 'image' | 'audio' | 'file';

/**
 * A model as BRAIN sees it.
 * `id` is the upstream identifier; `key` is the canonical id we expose
 * in /v1/models with the provider prefix to avoid collisions.
 */
export interface ModelInfo {
  key: string;
  id: string;
  provider: ProviderId;
  name: string;
  free: boolean;
  context: number;
  maxOutput: number;
  tools: boolean;
  reasoning: boolean;
  input: Modality[];
  /** OpenAI-compatible endpoint base, without /chat/completions */
  baseUrl: string;
  description?: string;
  /** false when the upstream does not offer chat/completions for this model */
  routable: boolean;
}

export interface ProviderAdapter {
  id: ProviderId;
  label: string;
  home: string;
  /** Without a key, can this provider answer anything? */
  worksWithoutKey: boolean;
  keyName: KeyName | null;
  listModels(config: AppConfig): Promise<ModelInfo[]>;
  headers(config: AppConfig): Record<string, string>;
}

export function slug(provider: ProviderId, id: string): string {
  return `${provider}/${id}`;
}

export function asNumber(value: unknown, fallback = 0): number {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : fallback;
}

export function isZeroPrice(value: unknown): boolean {
  if (value === undefined || value === null || value === '') return false;
  return asNumber(value, -1) === 0;
}
