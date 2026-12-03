import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AppConfig } from '../config.ts';
import { ADAPTER_BY_ID } from '../providers/index.ts';
import type { ModelInfo, ProviderId } from '../providers/types.ts';
import type { Catalog } from './catalog.ts';
import type { UsageStore } from './usage.ts';
import type { QuotaStore } from './quota.ts';
import { rankForTier, type VirtualProfile } from './tiers.ts';

export type { VirtualProfile } from './tiers.ts';

export const VIRTUAL_MODELS = {
  neuron: {
    id: 'neuron',
    name: 'NEURON V',
    profile: 'neuron' as const,
    description:
      'NEURON V: virtual model (V) from Brain. Routes to the best free AI available at each moment, with 1M declared context, tools and continuous failover. It does not sell tokens: it uses your own free keys.',
    context_window: 1_000_000,
    max_output_tokens: 8192,
  },
  brain: {
    id: 'brain',
    name: 'NEURON V · Alias',
    profile: 'neuron' as const,
    description:
      'Alias of NEURON V for clients that expect the historical Brain name. Same engine, same rotation.',
    context_window: 1_000_000,
    max_output_tokens: 8192,
  },
} as const;

export const VIRTUAL_MODEL_IDS = Object.keys(VIRTUAL_MODELS) as Array<keyof typeof VIRTUAL_MODELS>;

export const AUTO_ALIASES = new Set([
  '',
  'auto',
  'free',
  'best',
  'default',
  'fast',
  'speed',
  'instant',
  'code',
  'coding',
  'coder',
  'reason',
  'reasoning',
  'reasoner',
  'deep',
  'smart',
  'brain',
  'neuron',
  'neuron-v',
  'neuronv',
  'gv',
  ...VIRTUAL_MODEL_IDS,
]);

/**
 * Model names from other vendors (Claude Code, Cursor, SDKs) that arrive
 * when a client was not reconfigured. They are mapped to neuron instead of
 * returning 404, so as not to break agents that bring their default model.
 */
const FOREIGN_FAMILIES =
  /^(claude|gpt|chatgpt|o[1-9](?:$|[-_.])|gemini|gemma|grok|llama|mixtral|mistral|codestral|magistral|devstral|pixtral|qwen|deepseek|kimi|glm|command|sonar|phi|nemotron|minimax|nova|titan|jamba|dbrx|yi-|internlm|baichuan|ernie)/i;

export type ModelIntent = 'virtual' | 'catalog' | 'foreign' | 'unknown';

export function virtualProfile(_requested: string): VirtualProfile {
  // Unified architecture: all virtual traffic runs on NEURON.
  return 'neuron';
}

export function isVirtualModel(requested: string): boolean {
  const normalized = (requested ?? '').trim().toLowerCase();
  return AUTO_ALIASES.has(normalized);
}

export function isForeignFamily(requested: string): boolean {
  return FOREIGN_FAMILIES.test((requested ?? '').trim());
}

export interface ChainResult {
  requested: string;
  profile: VirtualProfile;
  auto: boolean;
  chain: ModelInfo[];
  substituted: boolean;
  error: 'not-found' | 'paid-only' | 'unavailable' | 'context-too-large' | null;
  paidMatches: string[];
  intent: ModelIntent;
}

interface Cooldown {
  until: number;
  reason: string;
}

interface BlockEntry {
  reason: string;
  until: number;
}

export interface WarmEntry {
  modelKey: string;
  provider: ProviderId;
  lastSeen: number;
  rttMs: number;
  consecutiveOk: number;
}

const BLOCK_TTL_MS = 6 * 60 * 60_000;
const WARM_TTL_MS = 15 * 60_000;

/**
 * Router with measured health: scores by real success rate (model and provider),
 * observed latency and tool compatibility. Providers that
 * fail stop receiving traffic without manual intervention.
 */
export class Router {
  private cooldowns = new Map<string, Cooldown>();
  private failures = new Map<string, number>();
  private providerCooldowns = new Map<ProviderId, Cooldown>();
  private providerFailures = new Map<ProviderId, number>();
  private providerStats = new Map<ProviderId, { ok: number; err: number }>();
  private blocked = new Map<string, BlockEntry>();

  private warmPool = new Map<string, WarmEntry>();

  private windowMs = 10 * 60_000;
  private recent = new Map<string, number[]>();

  private config: AppConfig;
  private catalog: Catalog;
  private usage: UsageStore;
  private quota: QuotaStore;

  constructor(config: AppConfig, catalog: Catalog, usage: UsageStore, quota: QuotaStore) {
    this.config = config;
    this.catalog = catalog;
    this.usage = usage;
    this.quota = quota;
    this.loadBlocklist();
  }

  /* ───────────────────────── blocklist with TTL ───────────────────────── */

  private blocklistPath(): string {
    return join(this.config.dataDir, 'blocklist.json');
  }

  private loadBlocklist(): void {
    try {
      const path = this.blocklistPath();
      if (!existsSync(path)) return;
      const data = JSON.parse(readFileSync(path, 'utf8')) as unknown;

      // v1: array of strings (permanent). v2: { models: [{key, until, reason}] }
      if (Array.isArray(data)) {
        const until = Date.now() + BLOCK_TTL_MS;
        for (const key of data) if (typeof key === 'string') this.blocked.set(key, { reason: 'legacy', until });
        return;
      }
      const list = (data as { models?: unknown })?.models;
      if (!Array.isArray(list)) return;
      for (const item of list) {
        if (typeof item === 'string') {
          this.blocked.set(item, { reason: 'legacy', until: Date.now() + BLOCK_TTL_MS });
        } else if (item && typeof item === 'object') {
          const entry = item as { key?: string; reason?: string; until?: number };
          if (typeof entry.key === 'string') {
            this.blocked.set(entry.key, {
              reason: entry.reason ?? 'no reason',
              until: Number(entry.until) || Date.now() + BLOCK_TTL_MS,
            });
          }
        }
      }
    } catch {
      /* corrupt blocklist: ignored */
    }
  }

  private saveBlocklist(): void {
    try {
      this.pruneBlocklist();
      const payload = {
        v: 2,
        at: new Date().toISOString(),
        total: this.blocked.size,
        models: [...this.blocked.entries()].map(([key, entry]) => ({ key, ...entry })),
      };
      writeFileSync(this.blocklistPath(), JSON.stringify(payload, null, 2), 'utf8');
    } catch {
      /* no write permission */
    }
  }

  private pruneBlocklist(): void {
    const now = Date.now();
    for (const [key, entry] of this.blocked) if (entry.until <= now) this.blocked.delete(key);
  }

  blockModel(key: string, reason: string, ttlMs = BLOCK_TTL_MS): void {
    this.blocked.set(key, { reason, until: Date.now() + Math.max(ttlMs, 60_000) });
    this.warmPool.delete(key);
    this.saveBlocklist();
  }

  unblockModel(key: string): boolean {
    const existed = this.blocked.delete(key);
    if (existed) this.saveBlocklist();
    return existed;
  }

  clearBlocklist(): number {
    const total = this.blocked.size;
    this.blocked.clear();
    this.saveBlocklist();
    return total;
  }

  blocklist(): Array<{ model: string; reason: string; minutesLeft: number }> {
    this.pruneBlocklist();
    const now = Date.now();
    return [...this.blocked.entries()]
      .map(([model, entry]) => ({
        model,
        reason: entry.reason,
        minutesLeft: Math.max(0, Math.ceil((entry.until - now) / 60_000)),
      }))
      .sort((a, b) => b.minutesLeft - a.minutesLeft);
  }

  isBlocked(key: string): boolean {
    const entry = this.blocked.get(key);
    if (!entry) return false;
    if (entry.until <= Date.now()) {
      this.blocked.delete(key);
      return false;
    }
    return true;
  }

  /* ───────────────────────── health and warm pool ───────────────────────── */

  markAlive(model: ModelInfo, rttMs: number): void {
    const existing = this.warmPool.get(model.key);
    this.warmPool.set(model.key, {
      modelKey: model.key,
      provider: model.provider,
      lastSeen: Date.now(),
      rttMs,
      consecutiveOk: (existing?.consecutiveOk ?? 0) + 1,
    });
    const stats = this.providerStats.get(model.provider) ?? { ok: 0, err: 0 };
    stats.ok += 1;
    this.providerStats.set(model.provider, stats);
    this.reward(model);
  }

  /** Can the provider serve with the current configuration? (key present if it requires one) */
  providerReady(provider: ProviderId): boolean {
    const adapter = ADAPTER_BY_ID.get(provider);
    if (!adapter) return false;
    if (adapter.worksWithoutKey) return true;
    if (!adapter.keyName) return true;
    return Boolean(this.config.keys[adapter.keyName]);
  }

  /** Configured daily budget for a provider (0 = no limit). */
  budgetFor(provider: ProviderId): number {
    return this.config.dailyBudgets[String(provider)] ?? this.config.dailyTokens;
  }

  /** 0..1 (or more) consumption over budget; 0 if there is no budget. */
  providerPressure(provider: ProviderId): number {
    return this.quota.pressure(String(provider), this.budgetFor(provider));
  }

  /** Smoothed success rate (Laplace) of the provider, 0..1. */
  providerRate(provider: ProviderId): number {
    const stats = this.providerStats.get(provider);
    if (!stats) return 0.5;
    return (stats.ok + 2) / (stats.ok + stats.err + 4);
  }

  providerHealth(): Array<{ provider: string; ok: number; errors: number; rate: number; cooling: boolean }> {
    return [...this.providerStats.entries()]
      .map(([provider, stats]) => ({
        provider: String(provider),
        ok: stats.ok,
        errors: stats.err,
        rate: Math.round(this.providerRate(provider) * 1000) / 1000,
        cooling: this.isProviderCooling(provider),
      }))
      .sort((a, b) => a.rate - b.rate);
  }

  getWarmPool(): WarmEntry[] {
    const now = Date.now();
    const alive: WarmEntry[] = [];
    const catalogKeys = new Set(this.catalog.free().map((m) => m.key));
    for (const [key, entry] of this.warmPool) {
      if (!catalogKeys.has(key)) {
        this.warmPool.delete(key);
        continue;
      }
      if (
        now - entry.lastSeen < WARM_TTL_MS &&
        !this.isCooling(key) &&
        !this.isProviderCooling(entry.provider)
      ) {
        alive.push(entry);
      }
    }
    return alive.sort((a, b) => a.rttMs - b.rttMs);
  }

  /* ───────────────────────── circuit breaker ───────────────────────── */

  isProviderCooling(provider: ProviderId): boolean {
    const entry = this.providerCooldowns.get(provider);
    if (!entry) return false;
    if (entry.until <= Date.now()) {
      this.providerCooldowns.delete(provider);
      return false;
    }
    return true;
  }

  providerCooldownReason(provider: ProviderId): string | null {
    const entry = this.providerCooldowns.get(provider);
    if (!entry || entry.until <= Date.now()) return null;
    return `${entry.reason} (${Math.ceil((entry.until - Date.now()) / 60000)} min)`;
  }

  tripCircuit(provider: ProviderId, reason: string, durationMs: number): void {
    this.providerCooldowns.set(provider, { until: Date.now() + durationMs, reason });
  }

  isCooling(key: string): boolean {
    const c = this.cooldowns.get(key);
    if (!c) return false;
    if (c.until <= Date.now()) {
      this.cooldowns.delete(key);
      return false;
    }
    return true;
  }

  cooldownReason(key: string): string | null {
    const c = this.cooldowns.get(key);
    if (!c || c.until <= Date.now()) return null;
    return `${c.reason} (${Math.ceil((c.until - Date.now()) / 1000)}s)`;
  }

  cool(key: string, seconds: number, reason: string): void {
    this.cooldowns.set(key, { until: Date.now() + seconds * 1000, reason });
  }

  penalize(model: ModelInfo, status: number, detail = '', resetAt?: number): void {
    this.failures.set(model.key, (this.failures.get(model.key) ?? 0) + 1);
    const pf = (this.providerFailures.get(model.provider) ?? 0) + 1;
    this.providerFailures.set(model.provider, pf);
    const stats = this.providerStats.get(model.provider) ?? { ok: 0, err: 0 };
    stats.err += 1;
    this.providerStats.set(model.provider, stats);
    this.warmPool.delete(model.key);

    const now = Date.now();

    if (status === 404) {
      // The model does not exist at that provider: out of the pool for a while (not forever).
      this.blockModel(model.key, 'error 404: model does not exist at provider', BLOCK_TTL_MS);
    }

    if (status === 429) {
      const exhausted = /daily|per-day|per day|freeusage|free usage|quota|credit|exceeded|insufficient/i.test(detail);
      // Quota exhausted: it is not retried for 10 min (that caused cut-offs). It waits
      // for the reported reset or one hour, so that the client never sees the 429.
      const cooldownMs = resetAt && resetAt > now ? resetAt - now : exhausted ? 60 * 60_000 : 90_000;
      if (exhausted) this.quota.markExhausted(String(model.provider));
      this.tripCircuit(model.provider, exhausted ? 'daily quota exhausted' : 'temporary rate-limit', cooldownMs);
      this.cool(model.key, 30, 'rate-limit');
    } else if (status >= 500 || status === 0) {
      this.cool(model.key, 25, status === 0 ? 'timeout/no response' : `error ${status}`);
      if (pf >= 3) this.tripCircuit(model.provider, `repeated failures (${pf})`, 2 * 60_000);
    } else if (status === 401 || status === 403) {
      this.tripCircuit(model.provider, `not authorized for the configured key (${status})`, 20 * 60_000);
      this.cool(model.key, 120, `authorization error ${status}`);
    } else if (status === 402 || status === 412) {
      // Payment required: a provider/key problem, not a model problem.
      this.tripCircuit(model.provider, `provider requires payment or balance (${status})`, 20 * 60_000);
      this.cool(model.key, 300, `payment required (${status})`);
    } else if (status === 400 && /tool/i.test(detail)) {
      this.cool(model.key, 60, 'incompatible with tool schema');
    }
  }

  reward(model: ModelInfo): void {
    this.failures.delete(model.key);
    const pf = this.providerFailures.get(model.provider) ?? 0;
    if (pf > 0) this.providerFailures.set(model.provider, Math.max(0, pf - 1));
  }

  noteRequest(key: string): void {
    const now = Date.now();
    const list = (this.recent.get(key) ?? []).filter((t) => now - t < this.windowMs);
    list.push(now);
    this.recent.set(key, list);
  }

  loadOf(key: string): number {
    const now = Date.now();
    return (this.recent.get(key) ?? []).filter((t) => now - t < this.windowMs).length;
  }

  /** Score 0..~2000: measured success overrides any fixed preference. */
  scoreOf(model: ModelInfo): number {
    const usage = this.usage.get(model.key);
    const successRate = (usage.ok + 1) / (usage.requests + 2);
    const providerRate = this.providerRate(model.provider);
    const context = Math.min(model.context || 0, 200_000) / 2_000;
    const warm = this.warmPool.get(model.key);

    let warmBoost = 0;
    if (warm) {
      warmBoost = 300;
      if (warm.rttMs < 600) warmBoost += 200;
      else if (warm.rttMs < 1200) warmBoost += 120;
      else if (warm.rttMs > 5000) warmBoost -= 150;
    }

    return (
      1000 +
      (model.tools ? 120 : 0) +
      (model.reasoning ? 20 : 0) +
      context +
      400 * (successRate - 0.5) +
      350 * (providerRate - 0.5) +
      warmBoost -
      this.loadOf(model.key) * 3 -
      // Quota pressure: near the daily ceiling, the provider drops in the ranking.
      Math.min(this.providerPressure(model.provider), 1.2) * 600 -
      (this.failures.get(model.key) ?? 0) * 40
    );
  }

  /**
   * Auto candidates: best score first, avoiding repeating a provider and
   * discarding clearly sick providers unless nothing else is left.
   */
  autoCandidates(limit = 5, profile: VirtualProfile = 'neuron', needsTools = false, minContext = 0): ModelInfo[] {
    let free = this.catalog.free().filter(
      (m) =>
        this.providerReady(m.provider) &&
        this.providerPressure(m.provider) < 1 &&
        !this.isProviderCooling(m.provider) &&
        !this.isCooling(m.key) &&
        !this.isBlocked(m.key),
    );
    if (needsTools) free = free.filter((m) => m.tools === true);
    if (minContext > 0) free = free.filter((m) => (m.context || 0) >= minContext);
    if (!free.length) return [];

    const ranked = rankForTier(this, free, 'fast', Math.max(limit * 6, 24), profile, needsTools);

    // With large prompts, prioritize models with real window headroom.
    const withHeadroom =
      minContext > 0
        ? [...ranked].sort((a, b) => {
            const ha = (a.context || 0) >= minContext * 2 ? 1 : 0;
            const hb = (b.context || 0) >= minContext * 2 ? 1 : 0;
            if (ha !== hb) return hb - ha;
            return this.scoreOf(b) - this.scoreOf(a);
          })
        : ranked;

    const healthy = withHeadroom.filter((m) => this.providerRate(m.provider) >= 0.3);
    const pool = healthy.length >= Math.min(limit, 2) ? healthy : withHeadroom;

    const out: ModelInfo[] = [];
    const seenProviders = new Set<ProviderId>();

    for (const model of pool) {
      if (seenProviders.has(model.provider)) continue;
      seenProviders.add(model.provider);
      out.push(model);
      if (out.length >= limit) return out;
    }
    for (const model of pool) {
      if (out.some((m) => m.key === model.key)) continue;
      out.push(model);
      if (out.length >= limit) break;
    }
    return out;
  }

  /**
   * Decides what the client meant to request and builds the candidate chain.
   * - virtual/alias → automatic pool
   * - catalog model → that model + reinforcements
   * - foreign family (claude/gpt/gemini/…) → neuron, marked as substituted
   * - unknown → 404 error (unless BRAIN_LENIENT_MODELS=1)
   */
  chain(requested: string, allowFallback = true, needsTools = false, minContext = 0): ChainResult {
    const raw = (requested ?? '').trim();
    const lower = raw.toLowerCase();
    const profile = virtualProfile(raw);

    if (AUTO_ALIASES.has(lower)) {
      const chain = this.autoCandidates(allowFallback ? 5 : 1, profile, needsTools, minContext);
      return {
        requested: raw || profile,
        profile,
        auto: true,
        chain,
        substituted: false,
        error: chain.length === 0 && minContext > 0 ? 'context-too-large' : null,
        paidMatches: [],
        intent: 'virtual',
      };
    }

    const resolved = this.catalog.resolve(raw);
    if (resolved.length) {
      let free = resolved.filter(
        (m) =>
          m.free &&
          m.routable &&
          this.providerReady(m.provider) &&
          this.providerPressure(m.provider) < 1 &&
          !this.isProviderCooling(m.provider) &&
          !this.isCooling(m.key) &&
          !this.isBlocked(m.key),
      );
      if (needsTools) free = free.filter((m) => m.tools === true);

      const withinContext = minContext > 0 ? free.filter((m) => (m.context || 0) >= minContext) : free;
      const paid = resolved.filter((m) => !m.free);

      if (withinContext.length) {
        const ordered = [...withinContext].sort((a, b) => this.scoreOf(b) - this.scoreOf(a));
        const chain = [...ordered];
        if (allowFallback) {
          for (const candidate of this.autoCandidates(5, profile, needsTools, minContext)) {
            if (chain.length >= 6) break;
            if (!chain.some((m) => m.key === candidate.key)) chain.push(candidate);
          }
        }
        return {
          requested: raw,
          profile,
          auto: false,
          chain,
          substituted: false,
          error: null,
          paidMatches: paid.map((m) => m.key),
          intent: 'catalog',
        };
      }

      // There are free models, but none with a window large enough for this prompt.
      if (free.length && minContext > 0) {
        const chain = this.autoCandidates(5, profile, needsTools, minContext);
        if (allowFallback && chain.length) {
          return {
            requested: raw,
            profile,
            auto: true,
            chain,
            substituted: true,
            error: null,
            paidMatches: paid.map((m) => m.key),
            intent: 'catalog',
          };
        }
        return {
          requested: raw,
          profile,
          auto: false,
          chain: [],
          substituted: false,
          error: 'context-too-large',
          paidMatches: paid.map((m) => m.key),
          intent: 'catalog',
        };
      }

      if (allowFallback && paid.length === 0) {
        // The model is free but there is no healthy candidate right now: failover to the pool.
        return {
          requested: raw,
          profile,
          auto: true,
          chain: this.autoCandidates(5, profile, needsTools, minContext),
          substituted: true,
          error: null,
          paidMatches: paid.map((m) => m.key),
          intent: 'catalog',
        };
      }

      return {
        requested: raw,
        profile,
        auto: false,
        chain: [],
        substituted: false,
        error: paid.length ? 'paid-only' : minContext > 0 ? 'context-too-large' : 'unavailable',
        paidMatches: paid.map((m) => m.key),
        intent: 'catalog',
      };
    }

    // There is no usable free match.
    const foreign = isForeignFamily(raw);
    if (foreign || this.config.lenientUnknownModels) {
      const chain = this.autoCandidates(5, profile, needsTools, minContext);
      return {
        requested: raw,
        profile,
        auto: true,
        chain,
        substituted: true,
        error: chain.length === 0 && minContext > 0 ? 'context-too-large' : null,
        paidMatches: resolved.filter((m) => !m.free).map((m) => m.key),
        intent: foreign ? 'foreign' : 'unknown',
      };
    }

    return {
      requested: raw,
      profile,
      auto: false,
      chain: [],
      substituted: false,
      error: resolved.length ? 'unavailable' : 'not-found',
      paidMatches: resolved.filter((m) => !m.free).map((m) => m.key),
      intent: resolved.length ? 'catalog' : 'unknown',
    };
  }

  /**
   * Last line of defense: ignores cooldowns and blocklist (but not keys or
   * context window) so that NEURON keeps emitting when everything is in
   * cooldown due to a burst of errors.
   */
  emergencyCandidates(limit = 3, needsTools = false, minContext = 0): ModelInfo[] {
    let free = this.catalog.free().filter(
      (m) => this.providerReady(m.provider) && (minContext <= 0 || (m.context || 0) >= minContext),
    );
    if (needsTools) free = free.filter((m) => m.tools === true);
    if (!free.length) return [];

    const ranked = rankForTier(this, free, 'fast', Math.max(limit * 8, 32), 'neuron', needsTools);
    const out: ModelInfo[] = [];
    const seen = new Set<ProviderId>();
    for (const model of ranked) {
      if (seen.has(model.provider)) continue;
      seen.add(model.provider);
      out.push(model);
      if (out.length >= limit) break;
    }
    return out;
  }

  /** Compatibility: fallback already lives inside chain(); it does not substitute unknown models. */
  chainLenient(requested: string, allowFallback = true, needsTools = false, minContext = 0): ChainResult {
    return this.chain(requested, allowFallback, needsTools, minContext);
  }

  diagnostics(): {
    cooldowns: Array<{ model: string; reason: string; secondsLeft: number }>;
    providers: Array<{ provider: string; reason: string; minutesLeft: number }>;
    warmPool: WarmEntry[];
    blocked: Array<{ model: string; reason: string; minutesLeft: number }>;
  } {
    const now = Date.now();
    const list = [...this.cooldowns.entries()]
      .filter(([, c]) => c.until > now)
      .map(([model, c]) => ({
        model,
        reason: c.reason,
        secondsLeft: Math.ceil((c.until - now) / 1000),
      }))
      .sort((a, b) => b.secondsLeft - a.secondsLeft);

    const providers = [...this.providerCooldowns.entries()]
      .filter(([, c]) => c.until > now)
      .map(([provider, c]) => ({
        provider: String(provider),
        reason: c.reason,
        minutesLeft: Math.ceil((c.until - now) / 60_000),
      }))
      .sort((a, b) => b.minutesLeft - a.minutesLeft);

    return {
      cooldowns: list,
      providers,
      warmPool: this.getWarmPool(),
      blocked: this.blocklist(),
    };
  }
}
