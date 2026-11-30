import { ROOT } from '../config.ts';
import { loadGenericProviders } from './generic.ts';
import type { ProviderAdapter, ProviderId } from './types.ts';
import { kilo } from './kilo.ts';
import { ollama } from './ollama.ts';
import { zen } from './zen.ts';
import { cerebras } from './cerebras.ts';
import { mistral } from './mistral.ts';
import { nvidia } from './nvidia.ts';
import { deepinfra } from './deepinfra.ts';
import { sambanova } from './sambanova.ts';
import { gemini } from './gemini.ts';
import { fireworks } from './fireworks.ts';
import { groq } from './groq.ts';
import { openrouter } from './openrouter.ts';
import { xai } from './xai.ts';

const BASE_ADAPTERS: ProviderAdapter[] = [
  kilo,
  cerebras,
  groq,
  mistral,
  gemini,
  nvidia,
  openrouter,
  xai,
  zen,
  ollama,
  deepinfra,
  sambanova,
  fireworks,
];

/** Base + any extra provider declared in data/providers.json */
export const ADAPTERS: ProviderAdapter[] = [...BASE_ADAPTERS, ...loadGenericProviders(ROOT)];

export const ADAPTER_BY_ID = new Map<ProviderId, ProviderAdapter>(
  ADAPTERS.map((a) => [a.id, a]),
);

export type { ModelInfo, ProviderAdapter, ProviderId } from './types.ts';
