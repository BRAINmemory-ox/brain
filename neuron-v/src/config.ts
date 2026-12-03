import { accessSync, constants, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * BRAIN configuration.
 *
 * Priority: process variables > .env > defaults.
 * The .env file is the source editable by the user (and by the dashboard).
 *
 * Path resolution: works in three scenarios.
 *  1. Running from sources (`node src/index.ts`): ROOT = project folder.
 *  2. Compiled to CJS (`dist/bundle.cjs`): ROOT = executable folder.
 *  3. Single binary (Node SEA): ROOT = folder of the .exe.
 */

function isSea(): boolean {
  try {
    const sea = (process as unknown as { getBuiltinModule?: (id: string) => unknown }).getBuiltinModule?.(
      'node:sea',
    ) as { isSea?: () => boolean } | undefined;
    return Boolean(sea?.isSea?.());
  } catch {
    return false;
  }
}

function detectRoot(): string {
  const override = process.env.BRAIN_ROOT;
  if (override && override.trim()) return resolve(override);

  // Real ESM: import.meta.url exists. In CJS bundles it is undefined (without throwing).
  const meta = import.meta as unknown as { url?: string };
  if (meta && typeof meta.url === 'string' && meta.url) {
    try {
      return resolve(fileURLToPath(new URL('..', meta.url)));
    } catch {
      /* we continue with the other strategies */
    }
  }

  // CJS / SEA: the root is the executable folder (or node.exe's in development).
  return dirname(process.execPath);
}

export const ROOT = detectRoot();
export const IS_SEA = isSea();

const ENV_PATH = join(ROOT, '.env');

function ensureWritableDir(dir: string): boolean {
  try {
    mkdirSync(dir, { recursive: true });
    accessSync(dir, constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * Writable data folder. For an .exe installed in a protected path
 * (Program Files) it falls back to %LOCALAPPDATA%\Brain so as not to break startup.
 */
function detectDataDir(): string {
  const override = process.env.BRAIN_DATA_DIR;
  if (override && override.trim()) {
    const target = resolve(override);
    ensureWritableDir(target);
    return target;
  }

  const besideRoot = join(ROOT, 'data');
  if (ensureWritableDir(besideRoot)) return besideRoot;

  const base =
    process.env.LOCALAPPDATA ||
    process.env.XDG_DATA_HOME ||
    join(homedir(), '.local', 'share');
  const fallback = join(base, 'Brain', 'data');
  ensureWritableDir(fallback);
  return fallback;
}

export type KeyName =
  | 'OPENCODE_API_KEY'
  | 'KILO_API_KEY'
  | 'CEREBRAS_API_KEY'
  | 'MISTRAL_API_KEY'
  | 'NVIDIA_API_KEY'
  | 'GROQ_API_KEY'
  | 'OPENROUTER_API_KEY'
  | 'GEMINI_API_KEY'
  | 'XAI_API_KEY'
  | 'DEEPINFRA_API_KEY'
  | 'SAMBANOVA_API_KEY'
  | 'FIREWORKS_API_KEY'
  | 'COHERE_API_KEY'
  | 'TOGETHER_API_KEY';

export const KEY_NAMES: KeyName[] = [
  'CEREBRAS_API_KEY',
  'GROQ_API_KEY',
  'MISTRAL_API_KEY',
  'GEMINI_API_KEY',
  'NVIDIA_API_KEY',
  'OPENROUTER_API_KEY',
  'XAI_API_KEY',
  'KILO_API_KEY',
  'OPENCODE_API_KEY',
  'SAMBANOVA_API_KEY',
  'DEEPINFRA_API_KEY',
  'FIREWORKS_API_KEY',
  'COHERE_API_KEY',
  'TOGETHER_API_KEY',
];

export interface AppConfig {
  root: string;
  host: string;
  port: number;
  dataDir: string;
  refreshMinutes: number;
  cooldown429: number;
  cooldownError: number;
  /** Token that clients NOT coming from loopback must present. Empty = no auth. */
  token: string;
  keys: Record<KeyName, string>;
  /** Exact origins authorized for CORS. Empty = only the dashboard itself. */
  allowedOrigins: string[];
  /** Hosts accepted in the Host header (anti DNS-rebinding). */
  allowedHosts: string[];
  /** Keep-alive cadence (ms). 0 disables the automatic cycle. */
  keepAliveMs: number;
  /** How many models are probed per cycle. */
  keepAliveProbes: number;
  /** Response cache TTL (ms). */
  cacheTtlMs: number;
  /** Accepts unknown models by substituting them with neuron (permissive mode). */
  lenientUnknownModels: boolean;
  /** Requests per minute allowed per provider (anti-429 protection). */
  providerRpm: number;
  /** Concurrent requests per provider. */
  providerConcurrency: number;
  /** Total concurrent requests of the process. */
  globalInflight: number;
  /** Cap on prompt tokens before trimming context (0 = only the pool maximum). */
  promptBudget: number;
  /** Offset in minutes for the daily quota cut (undefined = local time). */
  quotaTzOffset?: number;
  /** Daily token budget per provider (0 = no limit). */
  dailyTokens: number;
  /** Per-provider overrides: { cerebras: 1000000, ... } */
  dailyBudgets: Record<string, number>;
}

function parseDotenv(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key) out[key] = value;
  }
  return out;
}

function num(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function bool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === '') return fallback;
  return /^(1|true|yes|on)$/i.test(value.trim());
}

function parseBudgets(raw: string): Record<string, number> {
  if (!raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, number> = {};
    for (const [key, value] of Object.entries(parsed ?? {})) {
      const n = Number(value);
      if (Number.isFinite(n) && n > 0) out[key] = Math.round(n);
    }
    return out;
  } catch {
    return {};
  }
}

function list(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function loadConfig(): AppConfig {
  let fromFile: Record<string, string> = {};
  if (existsSync(ENV_PATH)) {
    try {
      fromFile = parseDotenv(readFileSync(ENV_PATH, 'utf8'));
    } catch {
      fromFile = {};
    }
  }

  const get = (name: string, fallback = ''): string => {
    const fromProcess = process.env[name];
    if (fromProcess !== undefined && fromProcess !== '') return fromProcess;
    return fromFile[name] ?? fallback;
  };

  const dataDir = detectDataDir();

  const keys = {} as Record<KeyName, string>;
  for (const name of KEY_NAMES) keys[name] = get(name, '').trim();

  const port = num(get('PORT', '8787'), 8787);

  return {
    root: ROOT,
    host: get('HOST', '127.0.0.1').trim() || '127.0.0.1',
    port,
    dataDir,
    refreshMinutes: Math.max(num(get('BRAIN_REFRESH_MIN', '10'), 10), 1),
    cooldown429: num(get('BRAIN_COOLDOWN_429', '90'), 90),
    cooldownError: num(get('BRAIN_COOLDOWN_ERROR', '45'), 45),
    token: get('BRAIN_TOKEN', '').trim(),
    keys,
    allowedOrigins: list(get('BRAIN_ALLOWED_ORIGINS', '')),
    allowedHosts: list(get('BRAIN_ALLOWED_HOSTS', '')),
    keepAliveMs: num(get('BRAIN_KEEPALIVE_MS', '180000'), 180_000),
    keepAliveProbes: Math.min(Math.max(num(get('BRAIN_KEEPALIVE_PROBES', '6'), 6), 1), 32),
    cacheTtlMs: num(get('BRAIN_CACHE_TTL_MS', '600000'), 600_000),
    lenientUnknownModels: bool(get('BRAIN_LENIENT_MODELS', ''), false),
    providerRpm: Math.max(num(get('BRAIN_PROVIDER_RPM', '60'), 60), 1),
    providerConcurrency: Math.max(num(get('BRAIN_PROVIDER_CONCURRENCY', '3'), 3), 1),
    globalInflight: Math.max(num(get('BRAIN_GLOBAL_INFLIGHT', '24'), 24), 1),
    promptBudget: num(get('BRAIN_PROMPT_BUDGET', '128000'), 128_000),
    quotaTzOffset: get('BRAIN_QUOTA_TZ_OFFSET', '').trim() === '' ? undefined : num(get('BRAIN_QUOTA_TZ_OFFSET', ''), 0),
    dailyTokens: num(get('BRAIN_DAILY_TOKENS', '0'), 0),
    dailyBudgets: parseBudgets(get('BRAIN_DAILY_BUDGETS', '')),
  };
}

/**
 * Writes (or deletes with "" ) a key in .env preserving comments and order,
 * and mirrors it in memory so it takes effect without a restart.
 * The write is atomic (tmp + rename) so as not to leave the .env half-written.
 */
export function saveKey(config: AppConfig, name: KeyName | string, value: string): void {
  const clean = value.trim().replace(/[\r\n]/g, '');
  let lines: string[] = [];
  if (existsSync(ENV_PATH)) lines = readFileSync(ENV_PATH, 'utf8').split(/\r?\n/);

  const next: string[] = [];
  let replaced = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('#') && trimmed.includes('=')) {
      const key = trimmed.slice(0, trimmed.indexOf('=')).trim();
      if (key === name) {
        next.push(`${name}=${clean}`);
        replaced = true;
        continue;
      }
    }
    next.push(line);
  }
  if (!replaced) next.push(`${name}=${clean}`);

  const text = next.join('\n').replace(/\n{3,}/g, '\n\n');
  const tmp = `${ENV_PATH}.tmp`;
  writeFileSync(tmp, text, 'utf8');
  renameSync(tmp, ENV_PATH);

  if (name in config.keys) config.keys[name as KeyName] = clean;
  if (clean) process.env[name] = clean;
  else delete process.env[name];
}

export function maskedKey(value: string): string {
  if (!value) return '';
  if (value.length <= 8) return '••••';
  return `${value.slice(0, 4)}••••${value.slice(-4)}`;
}

/** Weak tokens: short or equal to the example/documentation value. */
export function weakTokenReason(token: string): string | null {
  if (!token) return null;
  const normalized = token.toLowerCase();
  if (normalized === 'brain' || normalized === 'token' || normalized === 'changeme') {
    return 'the token is the public example value ("brain"); anyone can guess it';
  }
  if (token.length < 24) return `the token has ${token.length} characters; 32+ recommended`;
  return null;
}

export function envPath(): string {
  return ENV_PATH;
}

export function relativeToRoot(absolute: string): string {
  const prefix = ROOT.endsWith(sep) ? ROOT : ROOT + sep;
  return absolute.startsWith(prefix) ? absolute.slice(prefix.length) : absolute;
}
