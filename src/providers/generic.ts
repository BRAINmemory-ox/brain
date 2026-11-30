import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AppConfig } from '../config.ts';
import type { ModelInfo, ProviderAdapter } from './types.ts';
import { asNumber, slug } from './types.ts';

/**
 * Extra OpenAI-compatible providers, defined in `data/providers.json`.
 *
 * It lets you add any new free tier (Groq, Cerebras, Mistral,
 * GitHub Models, NVIDIA NIM, Hyperbolic, Together…) without touching the code:
 * you just add an object with baseUrl and apiKey.
 */
export interface GenericProviderConfig {
  id: string;
  label?: string;
  baseUrl: string;
  apiKey?: string;
  home?: string;
  context?: number;
  free?: boolean;
}

interface RemoteModel {
  id?: string;
  name?: string;
  context_length?: number;
  context_window?: number;
  max_completion_tokens?: number;
}

function toModel(provider: string, baseUrl: string, raw: RemoteModel, fallbackContext: number): ModelInfo {
  const id = raw.id ?? raw.name ?? '';
  return {
    key: slug(provider as never, id),
    id,
    provider: provider as never,
    name: raw.name ?? id,
    free: true,
    context: asNumber(raw.context_length ?? raw.context_window, fallbackContext),
    maxOutput: asNumber(raw.max_completion_tokens, 8192),
    tools: true,
    reasoning: false,
    input: ['text'],
    baseUrl,
    routable: true,
  };
}

export function loadGenericProviders(root: string): ProviderAdapter[] {
  const file = join(root, 'data', 'providers.json');
  if (!existsSync(file)) return [];

  let entries: GenericProviderConfig[] = [];
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as unknown;
    if (Array.isArray(parsed)) entries = parsed as GenericProviderConfig[];
  } catch {
    return [];
  }

  return entries
    .filter((entry) => entry && entry.id && entry.baseUrl && entry.apiKey)
    .map<ProviderAdapter>((entry) => {
      const base = entry.baseUrl.replace(/\/+$/, '');
      const apiKey = entry.apiKey ?? '';
      return {
        id: entry.id as never,
        label: entry.label ?? entry.id,
        home: entry.home ?? base,
        worksWithoutKey: false,
        keyName: null,
        headers: () => ({ authorization: `Bearer ${apiKey}` }),
        async listModels(_config: AppConfig) {
          const res = await fetch(`${base}/models`, {
            headers: { authorization: `Bearer ${apiKey}` },
            signal: AbortSignal.timeout(15000),
          });
          if (!res.ok) throw new Error(`${entry.id} /models returned ${res.status}`);
          const json = (await res.json()) as { data?: RemoteModel[] };
          const list = json.data ?? [];
          if (!list.length) throw new Error(`${entry.id} returned an empty catalog`);
          return list
            .filter((m) => (m.id ?? '').length > 0)
            .map((m) => toModel(entry.id, base, m, entry.context ?? 32768));
        },
      };
    });
}
