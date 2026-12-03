/**
 * End-to-end smoke test of the gateway (without depending on external providers).
 *
 *   npm run smoke
 *   SMOKE_LIVE=1 npm run smoke   # also tests a real completion
 *
 * Starts the server on an ephemeral port with a temporary data directory,
 * verifies HTTP contract, security and compatibility, and shuts it down.
 */
import { spawn } from 'node:child_process';
import http from 'node:http';
import { copyFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = process.cwd();
const port = 8931;
const base = `http://127.0.0.1:${port}`;
const dataDir = mkdtempSync(join(tmpdir(), 'brain-smoke-'));

// Reuses the cached catalog so startup does not depend on the network.
const cached = join(root, 'data', 'catalog.json');
if (existsSync(cached)) copyFileSync(cached, join(dataDir, 'catalog.json'));

interface Check {
  name: string;
  ok: boolean;
  detail?: string;
}
const results: Check[] = [];
let failed = 0;

function check(name: string, condition: unknown, detail = ''): void {
  results.push({ name, ok: Boolean(condition), detail });
  if (!condition) failed += 1;
}

const proc = spawn(process.execPath, ['src/index.ts'], {
  cwd: root,
  env: {
    ...process.env,
    PORT: String(port),
    HOST: '127.0.0.1',
    BRAIN_DATA_DIR: dataDir,
    BRAIN_KEEPALIVE_MS: '0',
    BRAIN_REFRESH_MIN: '600',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let serverLog = '';
proc.stdout.on('data', (chunk) => {
  serverLog += String(chunk);
});
proc.stderr.on('data', (chunk) => {
  serverLog += String(chunk);
});

async function waitReady() {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${base}/api/ping`);
      if (res.ok) return true;
    } catch {
      /* starting */
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return false;
}

const json = (res: Response): Promise<any> => res.json();

try {
  const ready = await waitReady();
  check('server starts and responds on /api/ping', ready);
  if (!ready) throw new Error('server did not start');

  // 1. OpenAI contract
  const models = await fetch(`${base}/v1/models`).then(json);
  check('/v1/models expone neuron y brain', models.data?.length === 2 && models.data[0].id === 'neuron');

  const badJson = await fetch(`${base}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{no es json',
  });
  const badBody = await badJson.text();
  check('invalid JSON → 400 without mojibake', badJson.status === 400 && badBody.includes('inválido') && !badBody.includes('Ã'));

  const missing = await fetch(`${base}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'neuron', messages: [] }),
  });
  check('empty messages → 400', missing.status === 400);

  const unknown = await fetch(`${base}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'modelo-que-no-existe-xyz', messages: [{ role: 'user', content: 'hola' }] }),
  });
  const unknownBody = (await unknown.json()) as { error?: { code?: string } };
  check('unknown model → 404 (no silent substitution)', unknown.status === 404 && unknownBody.error?.code === 'model_not_found');

  const foreign = await fetch(`${base}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'claude-3-5-sonnet', messages: [{ role: 'user', content: 'hola' }] }),
  });
  // It may fail over the network (502) but must never be 404: foreign families are mapped.
  check('foreign family (claude-*) does not return 404', foreign.status !== 404);

  const huge = 'x'.repeat(5_200_000);
  const oversized = await fetch(`${base}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'neuron', messages: [{ role: 'user', content: huge }] }),
  });
  check(
    'giant prompt is truncated instead of failing with 413',
    oversized.status !== 413,
    `status ${oversized.status} · truncated=${oversized.headers.get('x-brain-truncated') ?? 'no'}`,
  );

  // 2. Security
  const evil = await fetch(`${base}/api/status`, { headers: { origin: 'https://evil.example' } });
  check('CORS: foreign origin receives no ACAO', evil.headers.get('access-control-allow-origin') === null);

  const evilPre = await fetch(`${base}/api/status`, { method: 'OPTIONS', headers: { origin: 'https://evil.example' } });
  check('CORS: foreign preflight → 403', evilPre.status === 403);

  const self = await fetch(`${base}/api/status`, { headers: { origin: `http://127.0.0.1:${port}` } });
  check('CORS: same origin allowed', self.headers.get('access-control-allow-origin') === `http://127.0.0.1:${port}`);

  const rebindStatus = await new Promise<number>((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port, path: '/api/status', headers: { host: `evil.example:${port}` } },
      (res) => {
        res.resume();
        resolve(res.statusCode ?? 0);
      },
    );
    req.on('error', reject);
    req.end();
  });
  check('anti DNS-rebinding: foreign Host → 403', rebindStatus === 403, `status ${rebindStatus}`);

  const connect = await fetch(`${base}/api/connect`).then(json);
  check('/api/connect does not leak the token', connect.auth?.token === null && typeof connect.auth?.tokenConfigured === 'boolean');

  const revealNoHeader = await fetch(`${base}/api/token/reveal`, { method: 'POST' });
  check('reveal token requires local header', revealNoHeader.status === 403);

  const status = await fetch(`${base}/api/status`).then(json);
  check('/api/status reports security and health', status.security?.hostValidation === true && Array.isArray(status.providerHealth));
  check('/api/status does not include plaintext keys', !JSON.stringify(status.keys).match(/[A-Za-z0-9]{20,}/));

  // 3. Protocol compatibility
  const anth = await fetch(`${base}/v1/messages`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'neuron', max_tokens: 8, messages: [{ role: 'user', content: 'hola' }] }),
  });
  check('Anthropic /v1/messages responds or fails with a structured error', anth.status === 200 || anth.status === 502 || anth.status === 503);

  const tags = await fetch(`${base}/api/tags`).then(json);
  check('Ollama /api/tags lists models', Array.isArray(tags.models) && tags.models.length > 0);

  const blocklist = await fetch(`${base}/api/blocklist`).then(json);
  check('/api/blocklist responds', typeof blocklist.total === 'number');

  // 4. Optional real test
  if (process.env.SMOKE_LIVE === '1') {
    const live = await fetch(`${base}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'neuron', messages: [{ role: 'user', content: 'Responde solo: OK' }], max_tokens: 16 }),
    });
    const liveBody = (await live.json()) as any;
    check(
      'real completion (SMOKE_LIVE)',
      live.status === 200 && typeof liveBody.choices?.[0]?.message?.content === 'string',
      live.status === 200 ? '' : JSON.stringify(liveBody).slice(0, 200),
    );
  }
} catch (error) {
  check('smoke completed without exceptions', false, error instanceof Error ? error.message : String(error));
} finally {
  proc.kill();
  rmSync(dataDir, { recursive: true, force: true });
}

for (const result of results) {
  console.log(`${result.ok ? '  ✓' : '  ✗'} ${result.name}${result.detail ? ` — ${result.detail}` : ''}`);
}
console.log(`\n${results.length - failed}/${results.length} checks OK`);

if (failed > 0) {
  console.error('\n--- server log ---');
  console.error(serverLog.slice(-3000));
  process.exit(1);
}
