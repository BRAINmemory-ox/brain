import { randomBytes } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { networkInterfaces } from 'node:os';
import type { HttpApp } from './server.ts';
import { sendError, sendJson } from './server.ts';
import type { Deps } from '../core/deps.ts';
import { IS_SEA, KEY_NAMES, maskedKey, saveKey, weakTokenReason, type KeyName } from '../config.ts';
import { cacheStats, clearCache, executeNonStream } from '../core/execute.ts';
import { Maintenance } from '../core/maintenance.ts';
import { VIRTUAL_MODELS, VIRTUAL_MODEL_IDS } from '../core/router.ts';

function lanAddress(): string | null {
  for (const list of Object.values(networkInterfaces())) {
    for (const net of list ?? []) {
      if (net.family === 'IPv4' && !net.internal) return net.address;
    }
  }
  return null;
}

function isLoopback(req: IncomingMessage): boolean {
  const address = req.socket.remoteAddress ?? '';
  return (
    address === '127.0.0.1' ||
    address === '::1' ||
    address === '::ffff:127.0.0.1' ||
    address === '::ffff:7f00:1'
  );
}

/** Sensitive actions: only from this machine and with an explicit header. */
function localOnly(req: IncomingMessage): boolean {
  return isLoopback(req) && req.headers['x-brain-local'] === '1';
}

function statusPayload(deps: Deps): Record<string, unknown> {
  const totals = deps.catalog.totals();
  const diagnostics = deps.router.diagnostics();
  return {
    ok: true,
    version: deps.version,
    host: deps.config.host,
    port: deps.config.port,
    baseUrl: `http://${deps.config.host}:${deps.config.port}/v1`,
    authRequired: Boolean(deps.config.token),
    startedAt: deps.startedAt,
    uptimeMs: Date.now() - deps.startedAt,
    refreshedAt: deps.catalog.refreshedAt,
    refreshAgeMs: deps.catalog.refreshedAt ? Date.now() - deps.catalog.refreshedAt : null,
    totals,
    virtualModels: VIRTUAL_MODEL_IDS.map((id) => VIRTUAL_MODELS[id]),
    providers: [...deps.catalog.statuses.values()],
    providerHealth: deps.router.providerHealth(),
    keys: KEY_NAMES.map((name) => ({
      name,
      set: Boolean(deps.config.keys[name]),
      masked: maskedKey(deps.config.keys[name]),
    })),
    warmPool: diagnostics.warmPool,
    cooldowns: diagnostics.cooldowns,
    providerCooldowns: diagnostics.providers,
    blocklist: {
      total: diagnostics.blocked.length,
      models: diagnostics.blocked.slice(0, 30),
    },
    cache: cacheStats(),
    maintenance: {
      alive: deps.maintenance.isAlive(),
      heartbeatMs: deps.maintenance.heartbeatMs(),
      last: deps.maintenance.status(),
      intervalMs: deps.config.keepAliveMs,
      probes: deps.config.keepAliveProbes,
    },
    security: {
      tokenConfigured: Boolean(deps.config.token),
      tokenWeak: weakTokenReason(deps.config.token),
      allowedOrigins: deps.config.allowedOrigins,
      hostValidation: true,
      lenientUnknownModels: deps.config.lenientUnknownModels,
    },
    storage: {
      dataDir: deps.config.dataDir,
      singleBinary: IS_SEA,
    },
  };
}

/** Snippets ready to paste into each agent. Never includes the real token. */
function connectPayload(deps: Deps): Record<string, unknown> {
  const port = deps.config.port;
  const loop = `http://127.0.0.1:${port}`;
  const lan = lanAddress();
  const lanBase = lan ? `http://${lan}:${port}` : null;
  const authRequired = Boolean(deps.config.token);
  const token = authRequired ? '<YOUR_TOKEN>' : 'brain';

  const blocks = [
    {
      id: 'generic',
      title: 'Generic (OpenAI-compatible)',
      language: 'text',
      content: `# Cursor · Cline · DeepSeek · Continue · Windsurf · any OpenAI client\nBASE_URL = ${loop}/v1\nAPI_KEY  = ${token}\nMODEL    = neuron`,
    },
    {
      id: 'claude-code',
      title: 'Claude Code',
      language: 'bash',
      content: `// ~/.claude/settings.json  (or: claude --settings file.json)
{
  "env": {
    "ANTHROPIC_BASE_URL": "${loop}",
    "ANTHROPIC_AUTH_TOKEN": "${token}"
  },
  "model": "sonnet",
  "modelOverrides": {
    "claude-sonnet-5": "neuron",
    "claude-opus-5": "neuron",
    "claude-haiku-4-5-20251001": "neuron"
  }
}`,
    },
    {
      id: 'codex',
      title: 'Codex CLI',
      language: 'toml',
      content: `model = "neuron"\nmodel_provider = "brain"\n\n[model_providers.brain]\nname = "BRAIN"\nbase_url = "${loop}/v1"\nenv_key = "BRAIN_API_KEY"\nwire_api = "responses"\n\n# in your terminal:\n# export BRAIN_API_KEY="${token}"`,
    },
    {
      id: 'cline-cursor',
      title: 'Cline / Cursor / Continue',
      language: 'json',
      content: `{\n  "api_provider": "openai",\n  "base_url": "${loop}/v1",\n  "api_key": "${token}",\n  "model": "neuron"\n}`,
    },
    {
      id: 'ollama',
      title: 'Ollama-style tools',
      language: 'bash',
      content: `export OLLAMA_HOST="${loop}"\n# or in the app: http://127.0.0.1:${port}`,
    },
    {
      id: 'openai',
      title: 'OpenAI SDK (Python / Bots)',
      language: 'python',
      content: `from openai import OpenAI\n\nclient = OpenAI(base_url="${loop}/v1", api_key="${token}")\nresponse = client.chat.completions.create(\n    model="neuron",\n    messages=[{"role": "user", "content": "Hello"}],\n)\nprint(response.choices[0].message.content)`,
    },
    {
      id: 'curl',
      title: 'curl',
      language: 'bash',
      content: `curl ${loop}/v1/chat/completions \\\n  -H "content-type: application/json" \\\n  -d '{"model":"neuron","messages":[{"role":"user","content":"hello"}]}'`,
    },
  ];

  if (lanBase) {
    blocks.push({
      id: 'lan',
      title: 'From another machine on your network / WSL',
      language: 'text',
      content: `base_url = ${lanBase}/v1\ntoken    = ${token}\n\n# The client must send: Authorization: Bearer ${token}\n# The real value is shown by the "Show token" button in the dashboard.`,
    });
  }

  return {
    baseUrl: `${loop}/v1`,
    rootUrl: loop,
    lanUrl: lanBase ? `${lanBase}/v1` : null,
    modelCount: deps.catalog.free().length,
    virtualModels: VIRTUAL_MODEL_IDS.map((id) => VIRTUAL_MODELS[id]),
    auth: {
      required: authRequired,
      header: 'Authorization: Bearer <token>',
      token: null,
      tokenConfigured: authRequired,
      note: authRequired
        ? 'Loopback connects without a token; any other IP must present it. The token is not shown here for security.'
        : 'No BRAIN_TOKEN: anyone who can reach it can use the port.',
    },
    blocks,
  };
}

function usagePayload(deps: Deps): Record<string, unknown> {
  const snapshot = deps.usage.snapshot();
  const perProvider: Record<string, { requests: number; ok: number; errors: number; tokens: number }> = {};
  const models = Object.entries(snapshot)
    .map(([key, entry]) => {
      const provider = key.split('/')[0] ?? 'unknown';
      const bucket = (perProvider[provider] ??= { requests: 0, ok: 0, errors: 0, tokens: 0 });
      bucket.requests += entry.requests;
      bucket.ok += entry.ok;
      bucket.errors += entry.errors;
      bucket.tokens += entry.tokensIn + entry.tokensOut;
      return { model: key, provider, ...entry };
    })
    .sort((a, b) => b.requests - a.requests);

  return {
    totals: models.reduce(
      (acc, m) => ({
        requests: acc.requests + m.requests,
        ok: acc.ok + m.ok,
        errors: acc.errors + m.errors,
        tokens: acc.tokens + m.tokensIn + m.tokensOut,
      }),
      { requests: 0, ok: 0, errors: 0, tokens: 0 },
    ),
    perProvider,
    models: models.slice(0, 100),
  };
}

export function registerAdmin(app: HttpApp, deps: Deps): void {
  app.get('/api/status', (ctx) => {
    sendJson(ctx.res, 200, statusPayload(deps));
  });

  app.post('/api/refresh', async (ctx) => {
    const t0 = Date.now();
    await deps.catalog.refresh();
    sendJson(ctx.res, 200, { ...statusPayload(deps), refreshMs: Date.now() - t0 });
  });

  app.get('/api/connect', (ctx) => {
    sendJson(ctx.res, 200, connectPayload(deps));
  });

  app.get('/api/models', (ctx) => {
    const q = (ctx.url.searchParams.get('q') ?? '').trim().toLowerCase();
    const limit = Math.min(Number(ctx.url.searchParams.get('limit') ?? 500) || 500, 2000);
    const all = deps.catalog.free();
    const filtered = q
      ? all.filter(
          (m) =>
            m.key.toLowerCase().includes(q) ||
            m.id.toLowerCase().includes(q) ||
            m.name.toLowerCase().includes(q),
        )
      : all;
    const models = filtered.slice(0, limit).map((m) => ({
      ...m,
      usage: deps.usage.get(m.key),
      cooling: deps.router.cooldownReason(m.key),
      blocked: deps.router.isBlocked(m.key),
      health: deps.router.providerRate(m.provider),
    }));
    sendJson(ctx.res, 200, { total: filtered.length, shown: models.length, models });
  });

  app.get('/api/usage', (ctx) => {
    sendJson(ctx.res, 200, usagePayload(deps));
  });

  app.get('/api/metrics', (ctx) => {
    const metrics = deps.metrics.snapshot();
    sendJson(ctx.res, 200, {
      ok: true,
      uptimeSec: metrics.uptimeSec,
      totals: metrics.totals,
      last10s: metrics.last10s,
      last60s: metrics.last60s,
      limits: deps.limits.snapshot(),
      cache: cacheStats(),
      warmPool: deps.router.getWarmPool().length,
      quota: deps.quota.snapshot(deps.config.dailyTokens, deps.config.dailyBudgets),
      quotaConfig: { defaultDailyTokens: deps.config.dailyTokens, overrides: deps.config.dailyBudgets },
    });
  });

  app.get('/api/blocklist', (ctx) => {
    sendJson(ctx.res, 200, { total: deps.router.diagnostics().blocked.length, models: deps.router.diagnostics().blocked });
  });

  app.post('/api/blocklist/unblock', async (ctx) => {
    const body = await ctx.body();
    const key = String(body.model ?? body.key ?? '').trim();
    if (!key) {
      sendError(ctx.res, 400, 'Missing "model" to unblock.', 'invalid_request_error', 'missing_model');
      return;
    }
    const removed = deps.router.unblockModel(key);
    sendJson(ctx.res, 200, { ok: true, model: key, removed, total: deps.router.diagnostics().blocked.length });
  });

  app.post('/api/blocklist/clear', (ctx) => {
    const removed = deps.router.clearBlocklist();
    sendJson(ctx.res, 200, { ok: true, removed });
  });

  app.post('/api/cache/clear', (ctx) => {
    const removed = clearCache();
    sendJson(ctx.res, 200, { ok: true, removed });
  });

  app.post('/api/keys', async (ctx) => {
    const body = await ctx.body();
    const name = String(body.name ?? '') as KeyName;
    const value = String(body.value ?? '');
    if (!KEY_NAMES.includes(name)) {
      sendError(ctx.res, 400, `Unknown key: ${name}`, 'invalid_request_error', 'unknown_key');
      return;
    }
    saveKey(deps.config, name, value);
    void deps.catalog.refresh();
    sendJson(ctx.res, 200, {
      ok: true,
      name,
      set: Boolean(value.trim()),
      masked: maskedKey(deps.config.keys[name]),
    });
  });

  app.del('/api/keys/:name', (ctx) => {
    const name = ctx.params.name as KeyName;
    if (!KEY_NAMES.includes(name)) {
      sendError(ctx.res, 400, `Unknown key: ${name}`, 'invalid_request_error', 'unknown_key');
      return;
    }
    saveKey(deps.config, name, '');
    sendJson(ctx.res, 200, { ok: true, name, set: false });
  });

  /* ───────────── token: never travels in a GET; reveal/rotate local only ───────────── */

  app.post('/api/token/reveal', (ctx) => {
    if (!localOnly(ctx.req)) {
      sendError(ctx.res, 403, 'Only available from this machine.', 'permission_error', 'local_only');
      return;
    }
    sendJson(ctx.res, 200, {
      token: deps.config.token || null,
      configured: Boolean(deps.config.token),
      weak: weakTokenReason(deps.config.token),
    });
  });

  app.post('/api/token/rotate', (ctx) => {
    if (!localOnly(ctx.req)) {
      sendError(ctx.res, 403, 'Only available from this machine.', 'permission_error', 'local_only');
      return;
    }
    const token = randomBytes(24).toString('hex');
    saveKey(deps.config, 'BRAIN_TOKEN', token);
    deps.config.token = token;
    sendJson(ctx.res, 200, {
      ok: true,
      token,
      warning: 'Update ANTHROPIC_AUTH_TOKEN / BRAIN_API_KEY in your agents: the previous token no longer works.',
    });
  });

  app.post('/api/test', async (ctx) => {
    const body = await ctx.body();
    const model = typeof body.model === 'string' && body.model.trim() ? body.model : 'neuron';
    const prompt =
      typeof body.prompt === 'string' && body.prompt.trim()
        ? body.prompt
        : 'Reply with exactly one word: WORKING';
    const t0 = Date.now();
    const result = await executeNonStream(
      deps,
      {
        model,
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 64,
        temperature: 0,
      },
      AbortSignal.timeout(60_000),
    );
    sendJson(ctx.res, 200, {
      ok: result.ok,
      requested: model,
      answeredBy: result.model?.key ?? null,
      provider: result.model?.provider ?? null,
      status: result.status,
      text: result.text,
      ms: Date.now() - t0,
      attempts: result.attempts,
      error: result.error ?? null,
    });
  });
}

export function registerMaintenance(app: HttpApp, maintenance: Maintenance): void {
  app.get('/api/maintenance', (ctx) => {
    const result = maintenance.status();
    sendJson(ctx.res, 200, {
      ok: true,
      last: result ?? null,
      message: result
        ? `Last cycle: ${result.alive}/${result.checked} active models (${result.warmCount} in Warm Pool)`
        : 'No maintenance cycle has run yet.',
    });
  });

  app.post('/api/maintenance/run', async (ctx) => {
    const result = await maintenance.run();
    sendJson(ctx.res, 200, { ok: true, result });
  });
}
