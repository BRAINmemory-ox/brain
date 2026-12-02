/**
 * Real test: which of the free models respond RIGHT NOW.
 *
 *   node scripts/probe.ts
 *   node scripts/probe.ts --provider=zen
 *   node scripts/probe.ts --limit=5
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadConfig } from '../src/config.ts';
import { ADAPTERS } from '../src/providers/index.ts';
import type { ModelInfo } from '../src/providers/types.ts';

const args = process.argv.slice(2);
const value = (flag: string): string => {
  const found = args.find((a) => a.startsWith(`--${flag}=`));
  return found ? found.slice(flag.length + 3) : '';
};

const config = loadConfig();
const onlyProvider = value('provider');
const limit = Number(value('limit')) || 0;

const models: ModelInfo[] = [];
for (const adapter of ADAPTERS) {
  try {
    const list = await adapter.listModels(config);
    models.push(...list.filter((m) => m.free && m.routable));
    console.log(`  ${adapter.id.padEnd(11)} ${list.length} models`);
  } catch (error) {
    console.log(`  ${adapter.id.padEnd(11)} ERROR: ${(error as Error).message}`);
  }
}

const targets = models
  .filter((m) => !onlyProvider || m.provider === onlyProvider)
  .slice(0, limit || undefined);

console.log(`\nTesting ${targets.length} free models with "Say OK"...\n`);

interface Result {
  model: ModelInfo;
  status: number;
  ms: number;
  ok: boolean;
  note: string;
}

async function probe(model: ModelInfo): Promise<Result> {
  const adapter = ADAPTERS.find((a) => a.id === model.provider);
  const started = Date.now();
  try {
    const res = await fetch(`${model.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(adapter ? adapter.headers(config) : {}) },
      body: JSON.stringify({
        model: model.id,
        messages: [{ role: 'user', content: 'Say OK' }],
        max_tokens: 64,
      }),
      signal: AbortSignal.timeout(60_000),
    });
    const text = await res.text();
    return {
      model,
      status: res.status,
      ms: Date.now() - started,
      ok: res.ok,
      note: res.ok ? '' : text.replace(/\s+/g, ' ').slice(0, 90),
    };
  } catch (error) {
    return { model, status: 0, ms: Date.now() - started, ok: false, note: (error as Error).message };
  }
}

const results: Result[] = [];
const queue = [...targets];
async function worker(): Promise<void> {
  for (;;) {
    const next = queue.shift();
    if (!next) return;
    const result = await probe(next);
    results.push(result);
    const mark = result.ok ? 'OK  ' : 'FAIL';
    console.log(`  ${mark} ${result.model.key.padEnd(48)} ${String(result.status).padStart(3)} ${String(result.ms).padStart(6)}ms ${result.note}`);
  }
}

await Promise.all(Array.from({ length: 4 }, () => worker()));

const ok = results.filter((r) => r.ok);
console.log(`\nSummary: ${ok.length}/${results.length} respond.`);
if (ok.length) {
  console.log('  ' + ok.map((r) => r.model.key).join('\n  '));
}

writeFileSync(
  join(config.dataDir, 'probe-report.json'),
  JSON.stringify(
    {
      at: new Date().toISOString(),
      total: results.length,
      ok: ok.length,
      results: results.map((r) => ({ model: r.model.key, status: r.status, ms: r.ms, ok: r.ok, note: r.note })),
    },
    null,
    2,
  ),
  'utf8',
);
console.log(`\nReport: ${join(config.dataDir, 'probe-report.json')}`);
