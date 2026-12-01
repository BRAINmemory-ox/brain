import { ADAPTER_BY_ID } from '../providers/index.ts';
import type { AppConfig } from '../config.ts';
import type { Catalog } from './catalog.ts';
import type { Router } from './router.ts';
import type { UsageStore } from './usage.ts';
import type { ModelInfo } from '../providers/types.ts';

function chatUrl(model: ModelInfo): string {
  return `${model.baseUrl.replace(/\/+$/, '')}/chat/completions`;
}

export interface TickResult {
  ok: boolean;
  at: number;
  refreshed: boolean;
  checked: number;
  alive: number;
  cooled: Array<{ model: string; reason: string }>;
  reason?: string;
  warmCount: number;
}

/**
 * Cheap keep-alive: probes a few models per cycle (the best-scored ones from
 * each provider) to keep the Warm Pool alive without burning free quotas.
 */
export class Maintenance {
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;
  private lastTick = 0;
  private lastResult: TickResult | null = null;
  private config: AppConfig;
  private catalog: Catalog;
  private router: Router;
  private usage: UsageStore;

  constructor(config: AppConfig, catalog: Catalog, router: Router, usage: UsageStore) {
    this.config = config;
    this.catalog = catalog;
    this.router = router;
    this.usage = usage;
  }

  start(intervalMs = 180_000): void {
    this.stop();
    this.timer = setInterval(() => {
      void this.tick();
    }, intervalMs);
    this.timer.unref();
    void this.tick();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  status(): TickResult | null {
    return this.lastResult;
  }

  async run(): Promise<TickResult> {
    return this.tick();
  }

  heartbeatMs(): number {
    return this.lastTick ? Date.now() - this.lastTick : -1;
  }

  isAlive(): boolean {
    return this.lastResult !== null;
  }

  private async tick(): Promise<TickResult> {
    if (this.running) {
      return {
        ok: false,
        at: Date.now(),
        refreshed: false,
        checked: 0,
        alive: 0,
        cooled: [],
        warmCount: this.router.getWarmPool().length,
        reason: 'Cycle already in progress',
      };
    }

    this.running = true;
    const t0 = Date.now();
    const result: TickResult = {
      ok: true,
      at: t0,
      refreshed: false,
      checked: 0,
      alive: 0,
      cooled: [],
      warmCount: 0,
    };

    try {
      let free = this.catalog.free().filter((m) => !this.router.isBlocked(m.key) && this.router.providerReady(m.provider));

      if (free.length < 5) {
        await this.catalog.refresh();
        result.refreshed = true;
        free = this.catalog.free().filter((m) => !this.router.isBlocked(m.key) && this.router.providerReady(m.provider));
      }

      result.checked = free.length;

      // The best of each healthy provider, without repeating a provider.
      const byProvider = new Map<string, ModelInfo[]>();
      for (const model of free) {
        if (this.router.isProviderCooling(model.provider)) continue;
        const bucket = byProvider.get(model.provider) ?? [];
        bucket.push(model);
        byProvider.set(model.provider, bucket);
      }

      const probe: ModelInfo[] = [];
      for (const bucket of byProvider.values()) {
        bucket.sort((a, b) => this.router.scoreOf(b) - this.router.scoreOf(a));
        const best = bucket[0];
        if (best) probe.push(best);
        if (probe.length >= this.config.keepAliveProbes) break;
      }

      const queue = [...probe].slice(0, this.config.keepAliveProbes);
      const worker = async (): Promise<void> => {
        for (;;) {
          const model = queue.shift();
          if (!model) return;
          const ping = await this.pingModel(model);
          if (ping.alive) {
            result.alive += 1;
            this.router.markAlive(model, ping.rttMs);
          } else {
            this.router.cool(model.key, 60, 'keep-alive: no response');
            result.cooled.push({ model: model.key, reason: 'no response' });
          }
        }
      };

      await Promise.all([worker(), worker(), worker()]);

      this.lastTick = Date.now();
      result.warmCount = this.router.getWarmPool().length;
    } catch (error) {
      result.ok = false;
      result.reason = error instanceof Error ? error.message : String(error);
    } finally {
      this.running = false;
    }

    this.lastResult = result;
    return result;
  }

  private async pingModel(model: ModelInfo): Promise<{ alive: boolean; rttMs: number }> {
    const adapter = ADAPTER_BY_ID.get(model.provider);
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (adapter) Object.assign(headers, adapter.headers(this.config));

    const t0 = Date.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8_000);
    try {
      const res = await fetch(chatUrl(model), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: model.id,
          messages: [{ role: 'user', content: 'OK' }],
          max_tokens: 8,
          temperature: 0,
          stream: false,
        }),
        signal: controller.signal,
      });
      // 200 = the model exists and the key/endpoint works, even if the text comes back empty.
      return { alive: res.ok, rttMs: Date.now() - t0 };
    } catch {
      return { alive: false, rttMs: Date.now() - t0 };
    } finally {
      clearTimeout(timeout);
    }
  }
}
