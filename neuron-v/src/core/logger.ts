import { appendFileSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Structured log in JSON Lines with daily rotation and age-based cleanup.
 * If the logger is not initialized, all calls are no-ops.
 */

let logDir: string | null = null;
let keepDays = 7;
let currentDay = '';
let currentFile = '';

type Fields = Record<string, unknown>;

function dayKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function cleanup(): void {
  if (!logDir) return;
  try {
    const cutoff = Date.now() - keepDays * 86_400_000;
    for (const name of readdirSync(logDir)) {
      if (!name.startsWith('app-') || !name.endsWith('.log')) continue;
      const stamp = Date.parse(name.slice(4, 14));
      if (Number.isFinite(stamp) && stamp < cutoff) {
        try {
          unlinkSync(join(logDir, name));
        } catch {
          /* file in use */
        }
      }
    }
  } catch {
    /* no permissions */
  }
}

function rotate(): void {
  if (!logDir) return;
  const day = dayKey();
  if (day === currentDay && currentFile) return;
  currentDay = day;
  currentFile = join(logDir, `app-${day}.log`);
  cleanup();
}

export function initLogger(baseDir: string, options: { keepDays?: number } = {}): void {
  try {
    logDir = join(baseDir, 'logs');
    mkdirSync(logDir, { recursive: true });
    keepDays = options.keepDays ?? 7;
    rotate();
  } catch {
    logDir = null;
  }
}

export function logEvent(event: string, fields: Fields = {}, level: 'info' | 'warn' | 'error' = 'info'): void {
  rotate();
  const entry = { ts: new Date().toISOString(), level, event, ...fields };
  const line = JSON.stringify(entry);
  if (currentFile) {
    try {
      appendFileSync(currentFile, `${line}\n`);
    } catch {
      /* disk full or file locked: do not break the service */
    }
  }
  if (level === 'error') console.error(line);
  else if (process.env.BRAIN_LOG_CONSOLE === '1') console.log(line);
}

export function logDirPath(): string | null {
  return logDir;
}
