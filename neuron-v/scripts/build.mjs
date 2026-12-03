/**
 * Reproducible build of Brain:
 *   1. CJS bundle with esbuild
 *   2. SEA blob (Node Single Executable Application) with embedded assets
 *   3. injection into a copy of node.exe with postject
 *   4. startup verification of the resulting .exe
 *
 * Usage:  npm run build
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { build } from 'esbuild';

const root = process.cwd();
const dist = join(root, 'dist');
const exePath = join(root, 'Brain.exe');
const blobPath = join(dist, 'sea-prep.blob');
const FUSE = 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2';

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

console.log('[1/4] Bundling src/index.ts → dist/bundle.cjs');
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

console.log('[2/4] Preparing SEA blob with embedded assets');
const staticDir = join(root, 'src', 'static');
const assets = {};
for (const file of walk(staticDir)) {
  const key = `static/${relative(staticDir, file).split('\\').join('/')}`;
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
writeFileSync(join(root, 'sea-config.json'), `${JSON.stringify(seaConfig, null, 2)}\n`, 'utf8');
execFileSync(process.execPath, ['--experimental-sea-config', 'sea-config.json'], { cwd: root, stdio: 'inherit' });
if (!existsSync(blobPath)) throw new Error('dist/sea-prep.blob was not generated');
console.log(`      embedded assets: ${Object.keys(assets).length} · blob ${(statSync(blobPath).size / 1024).toFixed(1)} KB`);

console.log('[3/4] Injecting blob into Brain.exe');
copyFileSync(process.execPath, exePath);
const postjectCli = join(root, 'node_modules', 'postject', 'dist', 'cli.js');
if (!existsSync(postjectCli)) throw new Error('postject is missing. Run: npm install');
execFileSync(
  process.execPath,
  [postjectCli, exePath, 'NODE_SEA_BLOB', blobPath, '--sentinel-fuse', FUSE],
  { cwd: root, stdio: 'inherit' },
);

console.log('[4/4] Verifying the binary…');
const dataDir = mkdtempSync(join(tmpdir(), 'brain-build-'));
// Reuses the cached catalog so verification does not depend on the network.
const cachedCatalog = join(root, 'data', 'catalog.json');
if (existsSync(cachedCatalog)) copyFileSync(cachedCatalog, join(dataDir, 'catalog.json'));
const port = 8899;
const { spawn } = await import('node:child_process');
const proc = spawn(exePath, [], {
  cwd: root,
  env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', BRAIN_DATA_DIR: dataDir, BRAIN_KEEPALIVE_MS: '0' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let stderr = '';
let stdout = '';
proc.stdout.on('data', (chunk) => {
  stdout += String(chunk);
});
proc.stderr.on('data', (chunk) => {
  stderr += String(chunk);
});

const deadline = Date.now() + 45_000;
let ok = false;
let version = '';
while (Date.now() < deadline) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/ping`);
    if (res.ok) {
      const json = await res.json();
      version = json.version ?? '';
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
  throw new Error('The .exe did not respond on /api/ping');
}
console.log(`      OK · Brain.exe responds (version ${version})`);
console.log(`\nDone: ${exePath} (${(statSync(exePath).size / 1024 / 1024).toFixed(1)} MB)`);
