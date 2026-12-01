import { existsSync, readFileSync, writeFileSync } from 'node:fs';

export interface UsageEntry {
  requests: number;
  ok: number;
  errors: number;
  tokensIn: number;
  tokensOut: number;
  lastUsedAt: number;
  lastStatus: number;
  lastError: string | null;
}

const empty = (): UsageEntry => ({
  requests: 0,
  ok: 0,
  errors: 0,
  tokensIn: 0,
  tokensOut: 0,
  lastUsedAt: 0,
  lastStatus: 0,
  lastError: null,
});

/** Contadores de uso por modelo, persistidos con debounce. */
export class UsageStore {
  private data = new Map<string, UsageEntry>();
  private timer: ReturnType<typeof setTimeout> | null = null;

  private file: string;

  constructor(file: string) {
    this.file = file;
    this.load();
  }

  private load(): void {
    if (!existsSync(this.file)) return;
    try {
      const raw = JSON.parse(readFileSync(this.file, 'utf8')) as Record<string, UsageEntry>;
      for (const [key, entry] of Object.entries(raw)) this.data.set(key, { ...empty(), ...entry });
    } catch {
      /* ignore */
    }
  }

  get(key: string): UsageEntry {
    return this.data.get(key) ?? empty();
  }

  record(
    key: string,
    outcome: { ok: boolean; status: number; error?: string; tokensIn?: number; tokensOut?: number },
  ): void {
    const entry = this.data.get(key) ?? empty();
    entry.requests += 1;
    if (outcome.ok) entry.ok += 1;
    else entry.errors += 1;
    entry.tokensIn += outcome.tokensIn ?? 0;
    entry.tokensOut += outcome.tokensOut ?? 0;
    entry.lastUsedAt = Date.now();
    entry.lastStatus = outcome.status;
    if (!outcome.ok && outcome.error) entry.lastError = outcome.error.slice(0, 300);
    this.data.set(key, entry);
    this.schedule();
  }

  snapshot(): Record<string, UsageEntry> {
    return Object.fromEntries(this.data);
  }

  private schedule(): void {
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      try {
        writeFileSync(this.file, JSON.stringify(this.snapshot()), 'utf8');
      } catch {
        /* ignore */
      }
    }, 2000);
    this.timer.unref?.();
  }
}
