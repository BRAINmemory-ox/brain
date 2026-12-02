/**
 * Exhaustive sweep: tests ALL free models and classifies
 * exactly why they fail (geo-blocking, quota, upstream outage, etc.)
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
  classify: string;
  region: boolean;
}

function classifyError(status: number, text: string): { classify: string; region: boolean } {
  const t = text.toLowerCase();
  if (t.includes('region') || t.includes('country') || t.includes('location') || t.includes('not available in your')) {
    return { classify: 'region-blocked', region: true };
  }
  if (status === 429 || t.includes('rate') || t.includes('quota') || t.includes('limit')) {
    return { classify: 'rate-limited', region: false };
  }
  if (status === 401 || status === 403 || t.includes('auth') || t.includes('key')) {
    return { classify: 'auth-required', region: false };
  }
  if (status === 404 || t.includes('not found') || t.includes('does not exist')) {
    return { classify: 'not-found', region: false };
  }
  if (status >= 500) {
    return { classify: 'upstream-5xx', region: false };
  }
  return { classify: 'unknown', region: false };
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
      signal: AbortSignal.timeout(30_000),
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
    const classified = res.ok ? { classify: 'ok', region: false } : classifyError(res.status, text);
    return { model: model.key, provider: model.provider, status: res.status, ms: Date.now() - started, ok: res.ok, note, classify: classified.classify, region: classified.region };
  } catch (error) {
    return { model: model.key, provider: model.provider, status: 0, ms: Date.now() - started, ok: false, note: (error as Error).message, classify: 'unreachable', region: false };
  }
}

console.log('Loading fresh catalog...');
await fetch('http://127.0.0.1:8787/api/refresh', { method: 'POST' });
const catalog = await fetch('http://127.0.0.1:8787/api/models?limit=2000')
  .then((r) => r.json())
  .then((j) => (((j as { models?: ModelInfo[] }).models ?? []).filter((m) => m.free && m.routable)));
const concurrency = 4;
console.log(`Testing ${catalog.length} models (concurrency ${concurrency})...`);

const queue = [...catalog];
const results: Result[] = [];

async function worker(): Promise<void> {
  for (;;) {
    const next = queue.shift();
    if (!next) return;
    results.push(await probeOne(next));
  }
}

await Promise.all(Array.from({ length: concurrency }, () => worker()));

const ok = results.filter((r) => r.ok);
console.log(`\nFull summary: ${ok.length}/${results.length} models alive.`);
