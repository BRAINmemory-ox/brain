import { existsSync, readFileSync, writeFileSync } from 'node:fs';

export interface ProviderQuota {
  /** Tokens consumed today (input + output). */
  tokens: number;
  /** Requests completed today. */
  requests: number;
  /** Budget learned upon receiving a quota 429: it is not exceeded again. */
  learnedBudget: number;
  /** Last time it was touched. */
  lastAt: number;
}

interface Persisted {
  v: 1;
  /** Day in YYYY-MM-DD format (local time or configured offset). */
  date: string;
  providers: Record<string, ProviderQuota>;
}

function dayKey(offsetMinutes?: number): string {
  if (offsetMinutes === undefined) {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return now.getFullYear() + '-' + month + '-' + day;
  }
  return new Date(Date.now() + offsetMinutes * 60_000).toISOString().slice(0, 10);
}

function emptyProvider(): ProviderQuota {
  return { tokens: 0, requests: 0, learnedBudget: 0, lastAt: 0 };
}

/**
 * Daily accounting per provider.
 *
 * Goal: rotate BEFORE the vendor returns a quota 429. The budget
 * can be set by hand (`BRAIN_DAILY_TOKENS`) or learned automatically: when a
 * provider responds "daily quota exhausted", the consumption up to that
 * moment is memorized as the ceiling for the rest of the day.
 */
export class QuotaStore {
  private data: Persisted;
  private file: string;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private offsetMinutes?: number;

  constructor(file: string, offsetMinutes?: number) {
    this.file = file;
    this.offsetMinutes = offsetMinutes;
    this.data = { v: 1, date: dayKey(offsetMinutes), providers: {} };
    this.load();
  }

  private load(): void {
    if (!existsSync(this.file)) return;
    try {
      const raw = JSON.parse(readFileSync(this.file, 'utf8')) as Persisted;
      if (!raw || raw.v !== 1 || typeof raw.date !== 'string') return;
      this.data = raw;
    } catch {
      /* corrupt file: rebuilt */
    }
    this.rollover();
  }

  /** If the day changed, consumption is reset (the learned ceiling is per day). */
  private rollover(): void {
    const day = dayKey(this.offsetMinutes);
    if (this.data.date === day) return;
    this.data = { v: 1, date: day, providers: {} };
    this.schedule();
  }

  private provider(provider: string): ProviderQuota {
    this.rollover();
    let entry = this.data.providers[provider];
    if (!entry) {
      entry = emptyProvider();
      this.data.providers[provider] = entry;
    }
    return entry;
  }

  addTokens(provider: string, tokens: number): void {
    if (!Number.isFinite(tokens) || tokens <= 0) return;
    const entry = this.provider(provider);
    entry.tokens += Math.round(tokens);
    entry.requests += 1;
    entry.lastAt = Date.now();
    this.schedule();
  }

  addRequest(provider: string): void {
    const entry = this.provider(provider);
    entry.requests += 1;
    entry.lastAt = Date.now();
    this.schedule();
  }

  /**
   * Marks the quota as exhausted: current consumption becomes the effective ceiling for the day.
   * Returns the ceiling (0 if there was no recorded consumption).
   */
  markExhausted(provider: string): number {
    const entry = this.provider(provider);
    if (entry.tokens > entry.learnedBudget) entry.learnedBudget = entry.tokens;
    this.schedule();
    return entry.learnedBudget;
  }

  tokensToday(provider: string): number {
    this.rollover();
    return this.data.providers[provider]?.tokens ?? 0;
  }

  budgetFor(provider: string, explicit: number): number {
    this.rollover();
    const learned = this.data.providers[provider]?.learnedBudget ?? 0;
    if (explicit > 0 && learned > 0) return Math.min(explicit, learned);
    return explicit > 0 ? explicit : learned;
  }

  /** 0..1 (or >1 if exceeded). 0 = no known budget. */
  pressure(provider: string, explicit: number): number {
    const budget = this.budgetFor(provider, explicit);
    if (budget <= 0) return 0;
    return this.tokensToday(provider) / budget;
  }

  snapshot(defaultBudget: number, overrides: Record<string, number> = {}): {
    date: string;
    providers: Array<{ provider: string; tokens: number; requests: number; budget: number; pressure: number }>;
  } {
    this.rollover();
    const budgetFor = (provider: string): number => overrides[provider] ?? defaultBudget;
    return {
      date: this.data.date,
      providers: Object.entries(this.data.providers)
        .map(([provider, entry]) => {
          const budget = budgetFor(provider);
          return {
            provider,
            tokens: entry.tokens,
            requests: entry.requests,
            budget,
            pressure: budget > 0 ? Math.round((entry.tokens / budget) * 1000) / 1000 : 0,
          };
        })
        .sort((a, b) => b.tokens - a.tokens),
    };
  }

  private schedule(): void {
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      try {
        writeFileSync(this.file, JSON.stringify(this.data), 'utf8');
      } catch {
        /* no write permission */
      }
    }, 1500);
    this.timer.unref?.();
  }
}
