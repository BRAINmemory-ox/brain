import { execFile, spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AppConfig } from '../config.ts';
import type { Ctx, HttpApp } from './server.ts';
import { sendError, sendJson } from './server.ts';

/**
 * Launcher for external agents (Claude Code and Codex CLI).
 *
 * - Detects whether they are installed and their version.
 * - Checks the latest version published on npm (cached).
 * - Installs/updates with `npm install -g` at the user's request.
 * - Opens a terminal with the environment pointing to this Brain.
 *
 * Everything requires loopback + the `x-brain-local: 1` header, because it
 * runs processes and installs software on the machine.
 */

interface AgentDef {
  id: 'claude' | 'codex';
  name: string;
  packageName: string;
  command: string;
  docs: string;
}

const AGENTS: AgentDef[] = [
  {
    id: 'claude',
    name: 'Claude Code',
    packageName: '@anthropic-ai/claude-code',
    command: 'claude',
    docs: 'https://docs.anthropic.com/en/docs/claude-code',
  },
  {
    id: 'codex',
    name: 'OpenAI Codex',
    packageName: '@openai/codex',
    command: 'codex',
    docs: 'https://github.com/openai/codex',
  },
];

interface AgentStatus extends AgentDef {
  installed: boolean;
  version: string | null;
  latest: string | null;
  updateAvailable: boolean;
  path: string | null;
}

const versionCache = new Map<string, { value: string | null; at: number }>();
const LATEST_TTL_MS = 10 * 60_000;

function isLoopback(req: Ctx['req']): boolean {
  const address = req.socket.remoteAddress ?? '';
  return (
    address === '127.0.0.1' ||
    address === '::1' ||
    address === '::ffff:127.0.0.1' ||
    address === '::ffff:7f00:1'
  );
}

function localOnly(req: Ctx['req']): boolean {
  return isLoopback(req) && req.headers['x-brain-local'] === '1';
}

function run(file: string, args: string[], timeoutMs: number): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    execFile(
      file,
      args,
      { timeout: timeoutMs, windowsHide: true, maxBuffer: 4 * 1024 * 1024, shell: process.platform === 'win32' },
      (error, stdout, stderr) => {
        const code = error && typeof (error as { code?: unknown }).code === 'number' ? Number((error as { code?: number }).code) : error ? 1 : 0;
        resolve({ code, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') });
      },
    );
  });
}

async function latestVersion(packageName: string): Promise<string | null> {
  const cached = versionCache.get(packageName);
  if (cached && Date.now() - cached.at < LATEST_TTL_MS) return cached.value;
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const result = await run(npm, ['view', packageName, 'version', '--silent'], 15_000);
  const value = result.code === 0 ? result.stdout.trim().split(/\s+/).pop() || null : null;
  versionCache.set(packageName, { value, at: Date.now() });
  return value;
}

async function statusOf(def: AgentDef): Promise<AgentStatus> {
  const where = process.platform === 'win32' ? 'where' : 'which';
  const found = await run(where, [def.command], 4_000);
  const path = found.code === 0 ? found.stdout.split(/\r?\n/).map((l) => l.trim()).find(Boolean) ?? null : null;
  const installed = Boolean(path);
  let version: string | null = null;
  if (installed) {
    const out = await run(def.command, ['--version'], 6_000);
    const text = `${out.stdout} ${out.stderr}`.trim();
    const match = text.match(/\d+\.\d+\.\d+(?:[-+][\w.]+)?/);
    version = match ? match[0] : text.slice(0, 40) || null;
  }
  const latest = await latestVersion(def.packageName);
  const updateAvailable = Boolean(installed && latest && version && latest !== version);
  return { ...def, installed, version, latest, updateAvailable, path };
}

function quote(value: string): string {
  return `"${value.replace(/"/g, '')}"`;
}

function claudeSettings(config: AppConfig): string {
  const base = `http://127.0.0.1:${config.port}`;
  const token = config.token || 'brain';
  const sonnet = process.env.BRAIN_CLAUDE_SONNET || 'claude-sonnet-5';
  const opus = process.env.BRAIN_CLAUDE_OPUS || 'claude-opus-5';
  const haiku = process.env.BRAIN_CLAUDE_HAIKU || 'claude-haiku-4-5-20251001';
  return `${JSON.stringify(
    {
      env: {
        ANTHROPIC_BASE_URL: base,
        ANTHROPIC_AUTH_TOKEN: token,
        ANTHROPIC_DEFAULT_OPUS_MODEL: opus,
        ANTHROPIC_DEFAULT_SONNET_MODEL: sonnet,
        ANTHROPIC_DEFAULT_HAIKU_MODEL: haiku,
        CLAUDE_CODE_DISABLE_UNKNOWN_MODEL_WINDOW_ENFORCEMENT: '1',
      },
      model: 'sonnet',
      modelOverrides: {
        [sonnet]: 'neuron',
        [opus]: 'neuron',
        [haiku]: 'neuron',
      },
    },
    null,
    2,
  )}\n`;
}

function codexConfig(config: AppConfig): string {
  const base = `http://127.0.0.1:${config.port}/v1`;
  return [
    'model = "neuron"',
    'model_provider = "brain"',
    '',
    '[model_providers.brain]',
    'name = "Brain"',
    `base_url = "${base}"`,
    'env_key = "BRAIN_API_KEY"',
    'wire_api = "responses"',
    '',
  ].join('\n');
}

function launchTerminal(def: AgentDef, config: AppConfig): { ok: boolean; error?: string } {
  const dir = join(config.dataDir, 'agents');
  mkdirSync(dir, { recursive: true });
  const token = config.token || 'brain';
  let env: Record<string, string> = {};
  let args: string[] = [];

  if (def.id === 'claude') {
    const settingsPath = join(dir, 'claude-settings.json');
    writeFileSync(settingsPath, claudeSettings(config), 'utf8');
    env = { ANTHROPIC_BASE_URL: `http://127.0.0.1:${config.port}`, ANTHROPIC_AUTH_TOKEN: token };
    args = ['--settings', settingsPath];
  } else {
    const codexHome = join(dir, 'codex-home');
    mkdirSync(codexHome, { recursive: true });
    writeFileSync(join(codexHome, 'config.toml'), codexConfig(config), 'utf8');
    env = { CODEX_HOME: codexHome, BRAIN_API_KEY: token };
  }

  const file = join(dir, `${def.id}.cmd`);
  const lines = ['@echo off', `title Brain · ${def.name}`];
  for (const [key, value] of Object.entries(env)) lines.push(`set "${key}=${value.replace(/"/g, '')}"`);
  lines.push(`echo ${def.name} via NEURON V (http://127.0.0.1:${config.port})`);
  lines.push([def.command, ...args.map(quote)].join(' '));
  lines.push('echo.');
  lines.push('pause');
  writeFileSync(file, `${lines.join('\r\n')}\r\n`, 'utf8');

  if (process.platform === 'win32') {
    execFile('cmd.exe', ['/c', 'start', '', file], { windowsHide: false }, () => {});
  } else {
    const shell = process.env.SHELL || '/bin/sh';
    const child = spawn(shell, ['-lc', `cd ~ && ${[def.command, ...args].join(' ')}`], {
      env: { ...process.env, ...env },
      detached: true,
      stdio: 'ignore',
    });
    child.unref();
  }
  return { ok: true };
}
export function registerAgents(app: HttpApp, config: AppConfig, port: number): void {
  app.get('/api/agents', async (ctx) => {
    const agents = await Promise.all(AGENTS.map(statusOf));
    sendJson(ctx.res, 200, {
      agents,
      local: isLoopback(ctx.req),
      endpoint: `http://127.0.0.1:${port}/v1`,
      model: 'neuron',
      tokenConfigured: Boolean(config.token),
    });
  });

  app.post('/api/agents/:id/install', async (ctx) => {
    if (!localOnly(ctx.req)) {
      sendError(ctx.res, 403, 'Only from this machine.', 'permission_error', 'local_only');
      return;
    }
    const def = AGENTS.find((a) => a.id === ctx.params.id);
    if (!def) {
      sendError(ctx.res, 404, `Unknown agent: ${ctx.params.id}`, 'invalid_request_error', 'unknown_agent');
      return;
    }
    const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const result = await run(npm, ['install', '-g', def.packageName], 300_000);
    const ok = result.code === 0;
    sendJson(
      ctx.res,
      ok ? 200 : 500,
      {
        ok,
        agent: def.id,
        output: `${result.stdout}\n${result.stderr}`.trim().slice(-2000),
        hint: ok ? null : 'Install Node.js (includes npm) or update npm and try again.',
      },
    );
  });

  app.post('/api/agents/:id/launch', (ctx) => {
    if (!localOnly(ctx.req)) {
      sendError(ctx.res, 403, 'Only from this machine.', 'permission_error', 'local_only');
      return;
    }
    const def = AGENTS.find((a) => a.id === ctx.params.id);
    if (!def) {
      sendError(ctx.res, 404, `Unknown agent: ${ctx.params.id}`, 'invalid_request_error', 'unknown_agent');
      return;
    }
    const result = launchTerminal(def, config);
    if (!result.ok) {
      sendError(ctx.res, 500, result.error ?? 'Could not open the terminal', 'server_error', 'launch_failed');
      return;
    }
    sendJson(ctx.res, 200, { ok: true, agent: def.id, endpoint: `http://127.0.0.1:${port}/v1`, model: 'neuron' });
  });
}
