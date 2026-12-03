/**
 * Brain build for macOS and Linux (Node SEA).
 *
 *   1. CJS bundle with esbuild
 *   2. SEA blob with embedded assets
 *   3. injection into the local node with postject
 *   4. ad-hoc/Developer ID signing on macOS, +x on Linux
 *   5. startup verification
 *
 * Usage: npm run build:unix   (must be run ON macOS or Linux)
 */
import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { build } from 'esbuild';

if (process.platform === 'win32') {
  console.error('build:unix is for macOS/Linux. On Windows use: npm run build');
  process.exit(1);
}

const root = process.cwd();
const dist = join(root, 'dist');
const outPath = join(root, 'Brain');
const blobPath = join(dist, 'sea-prep.blob');
const FUSE = 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2';

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 6)) {
  console.error(`Node ${process.versions.node} does not support SEA. 22.6+ is required.`);
  process.exit(1);
}

mkdirSync(dist, { recursive: true });

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

console.log('[1/5] Bundling src/index.ts → dist/bundle.cjs');
await build({
  entryPoints: [join(root, 'src', 'index.ts')],
  outfile: join(dist, 'bundle.cjs'),
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  sourcemap: false,
  legalComments: 'none',
  logLevel: 'warning',
  logOverride: { 'empty-import-meta': 'silent' },
});

console.log('[2/5] Preparing SEA blob with embedded assets');
const staticDir = join(root, 'src', 'static');
const assets = {};
for (const file of walk(staticDir)) {
  const key = `static/${relative(staticDir, file).split(sep).join('/')}`;
  assets[key] = file;
}
const seaConfig = {
  main: 'dist/bundle.cjs',
  output: 'dist/sea-prep.blob',
  disableExperimentalSEAWarning: true,
  useSnapshot: false,
  useCodeCache: false,
  assets,
};
writeFileSync(join(dist, 'sea-config.json'), `${JSON.stringify(seaConfig, null, 2)}\n`, 'utf8');
execFileSync(process.execPath, ['--experimental-sea-config', join('dist', 'sea-config.json')], {
  cwd: root,
  stdio: 'inherit',
});
if (!existsSync(blobPath)) throw new Error('dist/sea-prep.blob was not generated');
console.log(`      embedded assets: ${Object.keys(assets).length} · blob ${(statSync(blobPath).size / 1024).toFixed(1)} KB`);

console.log('[3/5] Injecting blob into Brain');
copyFileSync(process.execPath, outPath);
const postjectCli = join(root, 'node_modules', 'postject', 'dist', 'cli.js');
if (!existsSync(postjectCli)) throw new Error('postject is missing. Run: npm install');
execFileSync(
  process.execPath,
  [postjectCli, outPath, 'NODE_SEA_BLOB', blobPath, '--sentinel-fuse', FUSE],
  { cwd: root, stdio: 'inherit' },
);

console.log('[4/5] Permissions and signing');
if (process.platform === 'darwin') {
  try {
    execFileSync('xattr', ['-cr', outPath], { stdio: 'ignore' });
  } catch {
    /* no xattr */
  }
  const identity = (process.env.MACOS_SIGN_IDENTITY ?? '').trim() || '-';
  const args = ['--force', '--sign', identity];
  if (identity !== '-') args.push('--options', 'runtime', '--timestamp');
  try {
    execFileSync('codesign', [...args, outPath], { cwd: root, stdio: 'inherit' });
    execFileSync('codesign', ['--verify', '--strict', outPath], { cwd: root, stdio: 'inherit' });
    console.log(`      codesign OK · ${identity === '-' ? 'ad-hoc (only valid on this machine)' : identity}`);
  } catch (error) {
    throw new Error(`codesign failed: ${error instanceof Error ? error.message : String(error)}`);
  }
} else {
  chmodSync(outPath, 0o755);
  console.log('      chmod +x OK (Linux does not use PE signing; SHA-256/GPG is published)');
}

console.log('[5/5] Verifying the binary…');
const dataDir = mkdtempSync(join(tmpdir(), 'brain-build-'));
const cachedCatalog = join(root, 'data', 'catalog.json');
if (existsSync(cachedCatalog)) copyFileSync(cachedCatalog, join(dataDir, 'catalog.json'));
const port = 8899;
const { spawn } = await import('node:child_process');
const proc = spawn(outPath, [], {
  cwd: root,
  env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', BRAIN_DATA_DIR: dataDir, BRAIN_KEEPALIVE_MS: '0' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let stderr = '';
let stdout = '';
proc.stdout.on('data', (chunk) => (stdout += String(chunk)));
proc.stderr.on('data', (chunk) => (stderr += String(chunk)));

const deadline = Date.now() + 45_000;
let ok = false;
let version = '';
while (Date.now() < deadline) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/ping`);
    if (res.ok) {
      version = (await res.json()).version ?? '';
      ok = true;
      break;
    }
  } catch {
    /* still starting */
  }
  await new Promise((resolve) => setTimeout(resolve, 400));
}

proc.kill();
rmSync(dataDir, { recursive: true, force: true });

if (!ok) {
  console.error('--- stdout ---');
  console.error(stdout.slice(-1500));
  console.error('--- stderr ---');
  console.error(stderr.slice(-1500));
  throw new Error('The binary did not respond on /api/ping');
}
console.log(`      OK · Brain responds (version ${version})`);
console.log(`\nDone: ${outPath} (${(statSync(outPath).size / 1024 / 1024).toFixed(1)} MiB)`);
