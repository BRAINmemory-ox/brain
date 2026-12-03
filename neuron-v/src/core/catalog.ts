import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AppConfig } from '../config.ts';
import { ADAPTERS } from '../providers/index.ts';
import type { ModelInfo, ProviderAdapter, ProviderId } from '../providers/types.ts';

export type ProviderState = 'ok' | 'error' | 'disabled';

export interface ProviderStatus {
  id: ProviderId;
  label: string;
  home: string;
  keyName: string | null;
  keyConfigured: boolean;
  worksWithoutKey: boolean;
  state: ProviderState;
  models: number;
  free: number;
  routable: number;
  latencyMs: number;
  error: string | null;
  checkedAt: number;
  source: 'live' | 'cache' | 'none';
}

interface Persisted {
  v: 1;
  refreshedAt: number;
  models: ModelInfo[];
  statuses: ProviderStatus[];
}

/**
 * Aggregated catalog: joins the models from all providers,
 * tolerates partial failures (keeps the last good one) and caches on disk.
 */
export class Catalog {
  models: ModelInfo[] = [];
  statuses = new Map<ProviderId, ProviderStatus>();
  refreshedAt = 0;
  private byKey = new Map<string, ModelInfo>();
  private byProvider = new Map<ProviderId, ModelInfo[]>();
  private refreshing: Promise<void> | null = null;

  private config: AppConfig;

  constructor(config: AppConfig) {
    this.config = config;
    this.load();
  }

  get file(): string {
    return join(this.config.dataDir, 'catalog.json');
  }

  private load(): void {
    if (!existsSync(this.file)) return;
    try {
      const raw = JSON.parse(readFileSync(this.file, 'utf8')) as Persisted;
      if (!raw || raw.v !== 1 || !Array.isArray(raw.models)) return;
      this.setModels(raw.models);
      for (const st of raw.statuses ?? []) {
        this.statuses.set(st.id, { ...st, source: 'cache' });
      }
      this.refreshedAt = raw.refreshedAt ?? 0;
    } catch {
      /* corrupt cache: ignored and rebuilt on the next refresh */
    }
  }

  private setModels(models: ModelInfo[]): void {
    this.models = models;
    this.byKey.clear();
    this.byProvider.clear();
    for (const m of models) {
      this.byKey.set(m.key.toLowerCase(), m);
      const list = this.byProvider.get(m.provider) ?? [];
      list.push(m);
      this.byProvider.set(m.provider, list);
    }
  }

  private persist(): void {
    const payload: Persisted = {
      v: 1,
      refreshedAt: this.refreshedAt,
      models: this.models,
      statuses: [...this.statuses.values()],
    };
    try {
      writeFileSync(this.file, JSON.stringify(payload), 'utf8');
    } catch {
      /* no write permission: we continue in memory only */
    }
  }

  /** Refreshes all providers in parallel; never throws. */
  async refresh(): Promise<void> {
    if (this.refreshing) return this.refreshing;
    this.refreshing = this.doRefresh().finally(() => {
      this.refreshing = null;
    });
    return this.refreshing;
  }

  private async doRefresh(): Promise<void> {
    const started = Date.now();
    const results = await Promise.allSettled(
      ADAPTERS.map(async (adapter) => {
        const t0 = Date.now();
        const models = await adapter.listModels(this.config);
        return { adapter, models, latencyMs: Date.now() - t0 };
      }),
    );

    const merged: ModelInfo[] = [];
    results.forEach((result, index) => {
      const adapter = ADAPTERS[index] as ProviderAdapter;
      const keyConfigured = adapter.keyName ? Boolean(this.config.keys[adapter.keyName]) : true;
      const previous = this.byProvider.get(adapter.id) ?? [];

      if (result.status === 'fulfilled') {
        const { models, latencyMs } = result.value;
        merged.push(...models);
        this.statuses.set(adapter.id, {
          id: adapter.id,
          label: adapter.label,
          home: adapter.home,
          keyName: adapter.keyName,
          keyConfigured,
          worksWithoutKey: adapter.worksWithoutKey,
          state: 'ok',
          models: models.length,
          free: models.filter((m) => m.free).length,
          routable: models.filter((m) => m.routable && m.free).length,
          latencyMs,
          error: null,
          checkedAt: Date.now(),
          source: 'live',
        });
      } else {
        const message = result.reason instanceof Error ? result.reason.message : String(result.reason);
        merged.push(...previous);
        this.statuses.set(adapter.id, {
          id: adapter.id,
          label: adapter.label,
          home: adapter.home,
          keyName: adapter.keyName,
          keyConfigured,
          worksWithoutKey: adapter.worksWithoutKey,
          state: previous.length ? 'ok' : 'error',
          models: previous.length,
          free: previous.filter((m) => m.free).length,
          routable: previous.filter((m) => m.routable && m.free).length,
          latencyMs: Date.now() - started,
          error: message,
          checkedAt: Date.now(),
          source: previous.length ? 'cache' : 'none',
        });
      }
    });

    this.setModels(merged);
    this.refreshedAt = Date.now();
    this.persist();
  }

  get(key: string): ModelInfo | undefined {
    return this.byKey.get(key.trim().toLowerCase());
  }

  byProviderId(id: ProviderId): ModelInfo[] {
    return this.byProvider.get(id) ?? [];
  }

  free(): ModelInfo[] {
    return this.models.filter((m) => m.free && m.routable);
  }

  totals(): { models: number; free: number; routableFree: number } {
    return {
      models: this.models.length,
      free: this.models.filter((m) => m.free).length,
      routableFree: this.models.filter((m) => m.free && m.routable).length,
    };
  }

  /**
   * Resolves what the client requested: canonical key, upstream id,
   * or unique suffix (e.g. "deepseek-v4.1-flash-free").
   */
  resolve(requested: string): ModelInfo[] {
    const q = requested.trim();
    if (!q) return [];
    const exact = this.get(q);
    if (exact) return [exact];

    const sameId = this.models.filter((m) => m.id === q);
    if (sameId.length) return sameId;

    const lower = q.toLowerCase();
    const sameIdLower = this.models.filter((m) => m.id.toLowerCase() === lower);
    if (sameIdLower.length) return sameIdLower;

    return this.models.filter(
      (m) => m.key.toLowerCase().endsWith('/' + lower) || m.id.toLowerCase().endsWith('/' + lower),
    );
  }
}
