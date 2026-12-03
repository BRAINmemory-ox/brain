import type { AppConfig } from '../config.ts';

/**
 * Per-provider rate control.
 *
 * Avoids the quota-burning pattern: 20 simultaneous requests against the same
 * provider end in 429 and leave the pool cooling down. Instead, if a
 * provider is saturated, the router rotates to the next one without waiting.
 */
export class Limits {
  private inflight = new Map<string, number>();
  private stamps = new Map<string, number[]>();
  private total = 0;
  private rejected = 0;

  private config: AppConfig;

  constructor(config: AppConfig) {
    this.config = config;
  }

  /** true if there is a slot (concurrency + RPM) for this provider right now. */
  tryAcquire(provider: string): boolean {
    if (this.total >= this.config.globalInflight) {
      this.rejected += 1;
      return false;
    }
    const current = this.inflight.get(provider) ?? 0;
    if (current >= this.config.providerConcurrency) {
      this.rejected += 1;
      return false;
    }
    const now = Date.now();
    const window = (this.stamps.get(provider) ?? []).filter((t) => now - t < 60_000);
    if (window.length >= this.config.providerRpm) {
      this.stamps.set(provider, window);
      this.rejected += 1;
      return false;
    }
    window.push(now);
    this.stamps.set(provider, window);
    this.inflight.set(provider, current + 1);
    this.total += 1;
    return true;
  }

  release(provider: string): void {
    const current = this.inflight.get(provider) ?? 0;
    if (current > 0) this.inflight.set(provider, current - 1);
    this.total = Math.max(0, this.total - 1);
  }

  snapshot(): {
    inflight: number;
    rejected: number;
    perProvider: Array<{ provider: string; inflight: number; rpm: number; limitRpm: number; limitConcurrency: number }>;
  } {
    const now = Date.now();
    const providers = new Set([...this.inflight.keys(), ...this.stamps.keys()]);
    return {
      inflight: this.total,
      rejected: this.rejected,
      perProvider: [...providers]
        .map((provider) => {
          const window = (this.stamps.get(provider) ?? []).filter((t) => now - t < 60_000);
          return {
            provider: String(provider),
            inflight: this.inflight.get(provider) ?? 0,
            rpm: window.length,
            limitRpm: this.config.providerRpm,
            limitConcurrency: this.config.providerConcurrency,
          };
        })
        .sort((a, b) => b.rpm - a.rpm),
    };
  }
}

/**
 * Counters for observing real throughput: tokens/second and requests/second
 * in a sliding 120 s window.
 */
export class Metrics {
  private buckets = new Map<number, { requests: number; tokens: number; errors: number }>();
  private startedAt = Date.now();
  private totalRequests = 0;
  private totalTokens = 0;
  private totalErrors = 0;

  private bucket(second: number): { requests: number; tokens: number; errors: number } {
    let entry = this.buckets.get(second);
    if (!entry) {
      entry = { requests: 0, tokens: 0, errors: 0 };
      this.buckets.set(second, entry);
    }
    return entry;
  }

  private prune(nowSec: number): void {
    for (const key of this.buckets.keys()) {
      if (nowSec - key > 120) this.buckets.delete(key);
    }
  }

  record(tokens: number, error = false): void {
    const nowSec = Math.floor(Date.now() / 1000);
    const entry = this.bucket(nowSec);
    entry.requests += 1;
    entry.tokens += Math.max(0, tokens);
    if (error) entry.errors += 1;
    this.totalRequests += 1;
    this.totalTokens += Math.max(0, tokens);
    if (error) this.totalErrors += 1;
    this.prune(nowSec);
  }

  snapshot(): {
    uptimeSec: number;
    totals: { requests: number; tokens: number; errors: number };
    last10s: { requests: number; tokens: number; tokensPerSecond: number; requestsPerSecond: number };
    last60s: { requests: number; tokens: number; tokensPerSecond: number };
  } {
    const nowSec = Math.floor(Date.now() / 1000);
    this.prune(nowSec);
    let r10 = 0;
    let t10 = 0;
    let r60 = 0;
    let t60 = 0;
    for (const [sec, entry] of this.buckets) {
      const age = nowSec - sec;
      if (age <= 10) {
        r10 += entry.requests;
        t10 += entry.tokens;
      }
      if (age <= 60) {
        r60 += entry.requests;
        t60 += entry.tokens;
      }
    }
    return {
      uptimeSec: Math.floor((Date.now() - this.startedAt) / 1000),
      totals: { requests: this.totalRequests, tokens: this.totalTokens, errors: this.totalErrors },
      last10s: {
        requests: r10,
        tokens: t10,
        tokensPerSecond: Math.round((t10 / 10) * 10) / 10,
        requestsPerSecond: Math.round((r10 / 10) * 10) / 10,
      },
      last60s: { requests: r60, tokens: t60, tokensPerSecond: Math.round((t60 / 60) * 10) / 10 },
    };
  }
}
