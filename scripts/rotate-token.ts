/**
 * Generates a strong BRAIN_TOKEN and stores it in .env.
 *
 *   node scripts/rotate-token.ts
 *
 * After rotating it, update ANTHROPIC_AUTH_TOKEN / BRAIN_API_KEY
 * in your agents: the previous token stops working.
 */
import { randomBytes } from 'node:crypto';
import { loadConfig, saveKey } from '../src/config.ts';

const config = loadConfig();
const token = randomBytes(24).toString('hex');
saveKey(config, 'BRAIN_TOKEN', token);

console.log('New token (save it in your agents):');
console.log(token);
console.log('\nWritten to .env as BRAIN_TOKEN.');
