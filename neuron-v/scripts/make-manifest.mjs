/**
 * Generates release/MANIFEST.txt with real version, sizes and SHA-256.
 *
 * Usage: npm run manifest
 * ALWAYS run after signing and repackaging: the signature changes the bytes
 * of the binary and therefore its hash.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;

function sha256(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex').toUpperCase();
}

/** Counts ZIP entries by reading the End of Central Directory. */
function zipEntries(path) {
  const buf = readFileSync(path);
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) return buf.readUInt16LE(i + 10);
  }
  return null;
}

function pad(value, width = 2) {
  return String(value).padStart(width, '0');
}

const now = new Date();
const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

const exe = join(root, 'Brain.exe');
const win = join(root, 'release', `Brain-v${version}-win64.zip`);
const src = join(root, 'release', `Brain-v${version}-source.zip`);

if (!existsSync(exe)) {
  console.error('Brain.exe is missing. Build it first with: npm run build');
  process.exit(1);
}

const artifacts = [
  { label: '1) Brain.exe', path: exe, name: 'Brain.exe' },
  { label: `2) release\\Brain-v${version}-win64.zip`, path: win, name: `Brain-v${version}-win64.zip` },
  { label: `3) release\\Brain-v${version}-source.zip`, path: src, name: `Brain-v${version}-source.zip` },
].filter((item) => existsSync(item.path));

const lines = [
  'BRAIN / GORILLA V · DELIVERY MANIFEST',
  '=============================================',
  `Version:           ${version}`,
  `Date:               ${stamp}`,
  `Built with:         Node.js ${process.version} (${process.platform} ${process.arch})`,
  'Recommended mode:   START.vbs / Brain.exe --supervise',
  '',
  'ARTIFACTS',
  '----------',
];

for (const item of artifacts) {
  const bytes = statSync(item.path).size;
  const entries = item.path.endsWith('.zip') ? zipEntries(item.path) : null;
  lines.push(item.label);
  lines.push(`   bytes:  ${bytes}${entries === null ? '' : ` · files: ${entries}`}`);
  lines.push(`   sha256: ${sha256(item.path)}`);
  lines.push('');
}

lines.push(
  'CLOSED PENDING ITEMS',
  '--------------------',
  '- Mandatory token outside loopback (does not start without a token).',
  '- TLS/LAN documented in the README.',
  '- fitToContext only measures usable providers.',
  '- Daily quota at local midnight (configurable offset).',
  '- Streaming inactivity timeout (60 s).',
  '- Console-less launcher (START.vbs).',
  '- Claude model names configurable via .env.',
  '- macOS/Linux builds with build:unix and package:unix scripts.',
  '',
);

const out = join(root, 'release', 'MANIFEST.txt');
writeFileSync(out, `${lines.join('\n')}`, 'utf8');
console.log(`Manifest generated: ${out}`);
for (const item of artifacts) console.log(`  ${item.name} · ${sha256(item.path).slice(0, 16)}…`);
