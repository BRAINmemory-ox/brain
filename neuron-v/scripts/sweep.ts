/**
 * Real sweep: asks "Say OK" to every free model with tools and measures
 * whether it responds. Anything above 200 is "alive"; anything else stays
 * geo-blocked, out of quota, broken or badly listed.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadConfig } from '../src/config.ts';
import { ADAPTERS } from '../src/providers/index.ts';
import type { ModelInfo } from '../src/providers/types.ts';

const config = loadConfig();

interface Result {
  model: string;
  provider: string;
  status: number;
  ms: number;
  ok: boolean;
  note: string;
}

async function probeOne(model: ModelInfo, adapter = ADAPTERS.find((a) => a.id === model.provider)): Promise<Result> {
  const started = Date.now();
  const url = `${model.baseUrl.replace(/\/+$/, '')}/chat/completions`;
  const headers: Record<string, string> = { 'content-type': 'application/json', accept: 'application/json' };
  if (adapter) Object.assign(headers, adapter.headers(config));

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: model.id,
        messages: [{ role: 'user', content: 'Say OK' }],
        max_tokens: 8,
        stream: false,
      }),
      signal: AbortSignal.timeout(45_000),
    });
    const text = await res.text();
    let note = text.replace(/\s+/g, ' ').slice(0, 180);
    if (res.ok) {
      try {
        const j = JSON.parse(text) as { choices?: Array<{ message?: { content?: string } }> };
        const msg = j.choices?.[0]?.message?.content;
        if (msg) note = String(msg).replace(/\s+/g, ' ').slice(0, 80);
      } catch {
        /* leave the raw text */
      }
    }
    return { model: model.key, provider: model.provider, status: res.status, ms: Date.now() - started, ok: res.ok, note };
  } catch (error) {
    return { model: model.key, provider: model.provider, status: 0, ms: Date.now() - started, ok: false, note: (error as Error).message };
  }
}

async function refresh(): Promise<number> {
  await fetch('http://127.0.0.1:8787/api/refresh', { method: 'POST' });
  const status = (await fetch('http://127.0.0.1:8787/api/status').then((r) => r.json())) as { totals: { routableFree: number } };
  return status.totals.routableFree;
}

console.log('Refreshing catalog...');
const free = await fetch('http://127.0.0.1:8787/api/models?limit=500')
  .then((r) => r.json())
  .then((j) => ((j as { models?: ModelInfo[] }).models ?? []).filter((m) => m.tools));
console.log(`Testing ${free.length} models with tools (4 in parallel)...`);

const results: Result[] = [];
const queue = [...free];
async function worker(): Promise<void> {
  for (;;) {
    const next = queue.shift();
    if (!next) return;
    const r = await probeOne(next);
    results.push(r);
    const mark = r.ok ? 'OK  ' : `FAIL(${String(r.status).padEnd(3)})`;
    console.log(`  ${mark} ${String(r.ms).padStart(5)}ms  ${r.provider.padEnd(10)} ${r.model.padEnd(50)}  ${r.note}`);
  }
}
await Promise.all([worker(), worker(), worker(), worker()]);

const ok = results.filter((r) => r.ok);
const fail = results.filter((r) => !r.ok);

console.log(`\nSummary: ${ok.length}/${results.length} respond`);

const reasons = new Map<string, string[]>();
for (const r of fail) {
  const key = `${r.status} ${r.note.slice(0, 50)}`;
  const list = reasons.get(key) ?? [];
  list.push(r.model);
  reasons.set(key, list);
}
console.log('\nFailure causes:');
for (const [key, models] of reasons) {
  console.log(`  ${key} -- ${models.length}`);
  for (const m of models.slice(0, 3)) console.log(`     - ${m}`);
  if (models.length > 3) console.log(`     - ... ${models.length - 3} more`);
}
