import { spawn } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');

console.log('════════════════════════════════════════════════════════════════');
console.log('  🛡️ BRAIN WATCHDOG SUPERVISOR (AUTO-RECOVERY ACTIVE)');
console.log('════════════════════════════════════════════════════════════════');

let isShuttingDown = false;

function startServer() {
  if (isShuttingDown) return;

  console.log(`\n[${new Date().toISOString()}] Starting BRAIN instance...`);
  
  const child = spawn(process.execPath, ['src/index.ts'], {
    cwd: rootDir,
    stdio: 'inherit',
    env: process.env,
  });

  child.on('error', (err) => {
    console.error(`[WATCHDOG ERROR] Failed to launch BRAIN:`, err);
  });

  child.on('exit', (code, signal) => {
    if (isShuttingDown) {
      console.log('[WATCHDOG] Shutdown requested, exiting.');
      process.exit(0);
      return;
    }
    console.warn(`[WATCHDOG ALERT] BRAIN terminated (code: ${code}, signal: ${signal}).`);
    console.log('[WATCHDOG] Restarting server in 2 seconds...');
    setTimeout(startServer, 2000);
  });
}

process.on('SIGINT', () => {
  isShuttingDown = true;
  process.exit(0);
});

process.on('SIGTERM', () => {
  isShuttingDown = true;
  process.exit(0);
});

startServer();
