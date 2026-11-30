import type { AppConfig } from '../config.ts';
import type { ModelInfo, ProviderAdapter } from './types.ts';
import { slug } from './types.ts';

/**
 * Ollama on your own machine.
 *
 * Only the `:cloud` models are exposed (the ones Ollama serves from its cloud
 * with your account). The local 7B/27B ones are toys for agent work and
 * would sit in the rotation stealing turns from the good models.
 */
const BASE = 'http://127.0.0.1:11434/v1';

interface OllamaModel {
  id?: string;
  name?: string;
}

export const ollama: ProviderAdapter = {
  id: 'ollama',
  label: 'Ollama (cloud)',
  home: 'https://ollama.com',
  worksWithoutKey: true,
  keyName: null,
  headers: () => ({}),
  async listModels(_config: AppConfig) {
    const res = await fetch(`${BASE}/models`, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`Ollama /models returned ${res.status}`);
    const json = (await res.json()) as { data?: OllamaModel[] };
    const list = json.data ?? [];
    const cloud = list
      .map((m) => m.id ?? m.name ?? '')
      .filter((id) => id.toLowerCase().includes(':cloud'));

    return cloud.map<ModelInfo>((id) => ({
      key: slug('ollama', id),
      id,
      provider: 'ollama',
      name: id,
      free: true,
      // Ollama does not publish the window in /v1/models; conservative value.
      context: 131072,
      maxOutput: 32768,
      tools: true,
      reasoning: false,
      input: ['text'],
      baseUrl: BASE,
      description: 'Cloud model served by your local Ollama',
      routable: true,
    }));
  },
};
