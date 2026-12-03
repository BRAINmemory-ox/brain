import type { AppConfig } from '../config.ts';
import type { Modality, ModelInfo, ProviderAdapter } from './types.ts';
import { asNumber, isZeroPrice, slug } from './types.ts';

/** Catalog of the Zen service (the same one OpenCode uses). */
const CATALOG = 'https://opencode.ai/zen/v1/models';
/** Fallback if the catalog does not bring a base_url for a model. */
const FALLBACK_BASE = 'https://opencode.ai/inference/openai/v1';

function headers(config: AppConfig): Record<string, string> {
  const h: Record<string, string> = {};
  const key = config.keys.OPENCODE_API_KEY;
  if (key) h.Authorization = `Bearer ${key}`;
  return h;
}

interface ZenModel {
  id: string;
  name?: string;
  type?: string;
  description?: string;
  modalities?: { input?: string[] };
  capabilities?: { tools?: { supported?: boolean }; reasoning?: { supported?: boolean } };
  limit?: { context?: number; output?: number };
  cost?: { text?: { input?: { price?: number | string }; output?: { price?: number | string } } };
  api?: Record<string, { base_url?: string }>;
}

function toModel(raw: ZenModel): ModelInfo {
  const chat = raw.api?.['chat-completions'];
  const input = (raw.modalities?.input ?? ['text']).filter(
    (m): m is Modality => m === 'text' || m === 'image' || m === 'audio' || m === 'file',
  );
  const priceIn = raw.cost?.text?.input?.price;
  const priceOut = raw.cost?.text?.output?.price;
  return {
    key: slug('zen', raw.id),
    id: raw.id,
    provider: 'zen',
    name: raw.name ?? raw.id,
    free: isZeroPrice(priceIn) && isZeroPrice(priceOut),
    context: asNumber(raw.limit?.context, 0),
    maxOutput: asNumber(raw.limit?.output, 0),
    tools: raw.capabilities?.tools?.supported === true,
    reasoning: raw.capabilities?.reasoning?.supported === true,
    input: input.length ? input : ['text'],
    baseUrl: chat?.base_url || FALLBACK_BASE,
    description: raw.description?.slice(0, 400),
    // Only models with the chat-completions protocol can be routed without a translator.
    routable: Boolean(chat),
  };
}

export const zen: ProviderAdapter = {
  id: 'zen',
  label: 'OpenCode Zen',
  home: 'https://opencode.ai/auth',
  worksWithoutKey: false,
  keyName: 'OPENCODE_API_KEY',
  headers,
  async listModels(config) {
    const res = await fetch(CATALOG, {
      headers: headers(config),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`Zen /models returned ${res.status}`);
    const json = (await res.json()) as { data?: ZenModel[] };
    const list = (json.data ?? []).filter((m) => !m.type || m.type === 'chat');
    if (!list.length) throw new Error('Zen returned an empty catalog');
    return list.map(toModel);
  },
};
