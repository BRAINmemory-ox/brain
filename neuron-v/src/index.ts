import { timingSafeEqual } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import { join } from 'node:path';
import { KEY_NAMES, loadConfig, weakTokenReason, type AppConfig } from './config.ts';
import { Catalog } from './core/catalog.ts';
import { Router } from './core/router.ts';
import { UsageStore } from './core/usage.ts';
import type { Deps } from './core/deps.ts';
import { HttpApp, sendJson, type Authorize } from './http/server.ts';
import { registerOpenAIBridge } from './http/openai.ts';
import { registerAdmin, registerMaintenance } from './http/admin.ts';
import { registerCompat } from './http/compat.ts';
import { registerResponses } from './http/responses.ts';
import { registerAgents } from './http/agents.ts';
import { initLogger, logEvent } from './core/logger.ts';
import { Maintenance } from './core/maintenance.ts';
import { Limits, Metrics } from './core/limits.ts';
import { QuotaStore } from './core/quota.ts';

const VERSION = '0.5.0';

function isLoopback(req: IncomingMessage): boolean {
  const address = req.socket.remoteAddress ?? '';
  return (
    address === '127.0.0.1' ||
    address === '::1' ||
    address === '::ffff:127.0.0.1' ||
    address === '::ffff:7f00:1'
  );
}

function isLoopbackHost(host: string): boolean {
  const value = host.trim().toLowerCase();
  return value === '127.0.0.1' || value === 'localhost' || value === '::1' || value === '[::1]';
}

/** Opens the panel in the browser. Only used on direct launch of the .exe. */
function openBrowser(port: number): void {
  if (process.env.BRAIN_OPEN_BROWSER === '0') return;
  const url = `http://127.0.0.1:${port}`;
  try {
    if (process.platform === 'win32') {
      spawn('cmd.exe', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
  } catch {
    /* no browser available */
  }
}

/** true when the binary opens on its own (double click), not via the supervisor or as a child. */
function isDirectLaunch(): boolean {
  return isSeaRuntime() && !process.argv.includes('--child') && !process.argv.includes('--supervise');
}

function sameSecret(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function buildAuthorize(config: AppConfig): Authorize {
  const token = config.token;
  return (req, url) => {
    if (!token) {
      return isLoopback(req)
        ? { ok: true }
        : { ok: false, reason: 'No BRAIN_TOKEN: this service only accepts local connections.' };
    }
    if (isLoopback(req)) return { ok: true };
    const header = req.headers.authorization ?? '';
    const bearer = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const apiKey = typeof req.headers['x-api-key'] === 'string' ? req.headers['x-api-key'] : '';
    const query = url.searchParams.get('key') ?? '';
    const given = [bearer, apiKey, query].filter(Boolean);
    if (given.some((value) => sameSecret(value, token))) return { ok: true };
    return {
      ok: false,
      reason: 'Missing or invalid token. Send Authorization: Bearer <BRAIN_TOKEN>',
    };
  };
}

function banner(deps: Deps): void {
  const totals = deps.catalog.totals();
  const active = [...deps.catalog.statuses.values()].filter((s) => s.state === 'ok').length;
  const keys = KEY_NAMES.filter((name) => deps.config.keys[name]).length;
  const line = '═'.repeat(64);
  const exposed = deps.config.host !== '127.0.0.1' && deps.config.host !== 'localhost';
  const authLine = deps.config.token
    ? `with token (${deps.config.token.slice(0, 3)}•••)`
    : 'no token (free loopback mode)';

  console.log('');
  console.log('  ██████╗ ██████╗ ███╗   ██╗███████╗ ██████╗████████╗ ██████╗ ██████╗ ');
  console.log('  ██╔════╝██╔═══██╗████╗  ██║██╔════╝██╔════╝╚══██╔══╝██╔═══██╗██╔══██╗');
  console.log('  ██║     ██║   ██║██╔██╗ ██║█████╗  ██║        ██║   ██║   ██║██████╔╝');
  console.log('  ██║     ██║   ██║██║╚██╗██║██╔══╝  ██║        ██║   ██║   ██║██╔══██╗');
  console.log('  ╚██████╗╚██████╔╝██║ ╚████║███████╗╚██████╗   ██║   ╚██████╔╝██║  ██║');
  console.log('   ╚═════╝ ╚═════╝ ╚═╝  ╚═══╝╚══════╝ ╚═════╝   ╚═╝    ╚═════╝ ╚═╝  ╚═╝');
  console.log(`  ${line}`);
  console.log(`  ★ BRAIN v${deps.version} — PRIVATE HIGH-RESILIENCE ARSENAL`);
  console.log(`  Local port     http://${deps.config.host}:${deps.config.port}`);
  console.log(`  OpenAI API     http://${deps.config.host}:${deps.config.port}/v1`);
  console.log(`  Dashboard      http://${deps.config.host}:${deps.config.port}/`);
  console.log(`  ${line}`);
  console.log(`  neuron flagship engine (sub-second speed · Code · Tools · Immortal)`);
  console.log(`  Free models    ${totals.routableFree} routable of ${totals.free} (catalog total ${totals.models})`);
  console.log(`  Providers      ${active} active / ${deps.catalog.statuses.size} registered`);
  console.log(`  Active keys    ${keys} configured · ${authLine}`);
  console.log(
    `  Keep-Alive     ${
      deps.config.keepAliveMs > 0
        ? `every ${Math.round(deps.config.keepAliveMs / 1000)}s · ${deps.config.keepAliveProbes} models`
        : 'disabled'
    }`,
  );
  console.log(`  Data           ${deps.config.dataDir}`);
  console.log(`  ${line}`);
  if (exposed && !deps.config.token) {
    console.log('  ⚠  Listening outside loopback without BRAIN_TOKEN.');
    console.log('     Anyone on your network can consume your quotas. Set BRAIN_TOKEN in .env.');
    console.log(`  ${line}`);
  }
  const weak = weakTokenReason(deps.config.token);
  if (weak) {
    console.log(`  ⚠  Weak token: ${weak}.`);
    console.log('     Generate a strong one with: node scripts/rotate-token.ts');
    console.log(`  ${line}`);
  }
  console.log('');
}

async function main(): Promise<void> {
  const config = loadConfig();
  if (!isLoopbackHost(config.host) && !config.token) {
    throw new Error('BRAIN_TOKEN is required when HOST is not loopback. Set a token in .env or go back to 127.0.0.1.');
  }
  initLogger(config.dataDir);
  const catalog = new Catalog(config);
  const usage = new UsageStore(join(config.dataDir, 'usage.json'));
  const quota = new QuotaStore(join(config.dataDir, 'quota.json'), config.quotaTzOffset);
  const router = new Router(config, catalog, usage, quota);
  const maintenance = new Maintenance(config, catalog, router, usage);
  const limits = new Limits(config);
  const metrics = new Metrics();
  const deps: Deps = { config, catalog, router, maintenance, usage, limits, metrics, quota, startedAt: Date.now(), version: VERSION };
  logEvent('start', {
    version: VERSION,
    host: config.host,
    port: config.port,
    dataDir: config.dataDir,
    token: Boolean(config.token),
    models: catalog.models.length,
  });

  const app = new HttpApp(join(config.root, 'src', 'static'), buildAuthorize(config), {
    allowedOrigins: config.allowedOrigins,
    allowedHosts: config.allowedHosts,
    host: config.host,
    port: config.port,
  });
  registerOpenAIBridge(app, deps);
  registerAdmin(app, deps);
  registerCompat(app, deps);
  registerResponses(app, deps);
  registerAgents(app, config, config.port);
  app.get('/api/ping', (ctx) => sendJson(ctx.res, 200, { pong: true, version: VERSION }));

  if (!catalog.models.length) {
    console.log('  Initial catalog empty: querying providers...');
    await catalog.refresh();
  }

  const server = await app.listen(config.host, config.port);
  banner(deps);
  if (isDirectLaunch()) openBrowser(config.port);

  // Maintenance and Warm Pool: configurable cadence (0 = disabled)
  if (config.keepAliveMs > 0) maintenance.start(config.keepAliveMs);
  registerMaintenance(app, maintenance);

  if (catalog.models.length) void catalog.refresh();

  const everyMs = Math.max(config.refreshMinutes, 1) * 60_000;
  const timer = setInterval(() => {
    void catalog.refresh();
  }, everyMs);
  timer.unref();

  const shutdown = (signal: string): void => {
    console.log(`\n  ${signal}: shutting down BRAIN...`);
    logEvent('stop', { signal });
    maintenance.stop();
    clearInterval(timer);
    const force = setTimeout(() => process.exit(0), 3000);
    force.unref();
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  process.on('uncaughtException', (err) => {
    logEvent('uncaught', { message: err.message, stack: err.stack?.slice(0, 2000) ?? null }, 'error');
    console.error('  [BRAIN SHIELD] Uncaught exception intercepted (server protected):', err);
  });
  process.on('unhandledRejection', (reason) => {
    logEvent('unhandled-rejection', { reason: String(reason).slice(0, 500) }, 'error');
    console.error('  [BRAIN SHIELD] Unhandled rejection intercepted (server protected):', reason);
  });
}

function isSeaRuntime(): boolean {
  try {
    const get = (process as unknown as { getBuiltinModule?: (id: string) => { isSea?: () => boolean } }).getBuiltinModule;
    return Boolean(get?.('node:sea')?.isSea?.());
  } catch {
    return false;
  }
}

/**
 * Supervisor mode: launches the server as a child, restarts it if it crashes,
 * and leaves a trace in data/supervisor.pid and in the structured log.
 */
async function supervise(): Promise<void> {
  const config = loadConfig();
  if (!isLoopbackHost(config.host) && !config.token) {
    throw new Error('BRAIN_TOKEN is required when HOST is not loopback. Set a token in .env or go back to 127.0.0.1.');
  }
  initLogger(config.dataDir);
  try {
    writeFileSync(join(config.dataDir, 'supervisor.pid'), String(process.pid), 'utf8');
  } catch {
    /* no write permissions */
  }

  let child: ChildProcess | null = null;
  let stopping = false;
  let backoff = 1_000;
  let startedAt = Date.now();

  const launch = (): void => {
    if (stopping) return;
    startedAt = Date.now();
    const sea = isSeaRuntime();
    const args = sea ? ['--child'] : [process.argv[1], '--child'];
    child = spawn(process.execPath, args, {
      env: { ...process.env, BRAIN_CHILD: '1', BRAIN_SUPERVISED: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    logEvent('supervisor.child', { pid: child.pid ?? null, sea });
    child.on('error', (error) => logEvent('supervisor.spawn-error', { message: error.message }, 'error'));
    child.stdout?.on('data', (chunk: Buffer) => process.stdout.write(chunk));
    child.stderr?.on('data', (chunk: Buffer) => process.stderr.write(chunk));
    child.on('exit', (code, signal) => {
      const uptimeMs = Date.now() - startedAt;
      child = null;
      if (stopping) return;
      logEvent('supervisor.exit', { code, signal, uptimeMs }, 'warn');
      backoff = uptimeMs > 60_000 ? 1_000 : Math.min(backoff * 2, 30_000);
      logEvent('supervisor.restart', { inMs: backoff });
      setTimeout(launch, backoff);
    });
  };

  const stop = (signal: string): void => {
    if (stopping) return;
    stopping = true;
    clearInterval(heartbeat);
    logEvent('supervisor.stop', { signal });
    try {
      child?.kill();
    } catch {
      /* it already exited */
    }
    setTimeout(() => process.exit(0), 2_000).unref();
  };

  const heartbeat = setInterval(() => {}, 60_000);
  process.on('SIGINT', () => stop('SIGINT'));
  process.on('SIGTERM', () => stop('SIGTERM'));
  console.log(`  [BRAIN] Supervisor active (PID ${process.pid}). Automatic restart enabled.`);
  launch();
}

const argv = process.argv.slice(2);
if (argv.includes('--supervise') && !argv.includes('--child')) {
  supervise().catch((error: unknown) => {
    console.error('  The supervisor could not start:', error);
    process.exit(1);
  });
} else {
  main().catch(async (error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`\n  BRAIN could not start: ${message}`);
    if (message.includes('EADDRINUSE')) {
      console.error('  The port is in use. Change PORT in .env or close the other process.');
      if (isDirectLaunch()) {
        try {
          const port = loadConfig().port;
          const res = await fetch(`http://127.0.0.1:${port}/api/ping`, { signal: AbortSignal.timeout(1500) });
          if (res.ok) openBrowser(port);
        } catch {
          /* the port is taken by another program */
        }
      }
    }
    process.exit(1);
  });
}
