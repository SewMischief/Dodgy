// Prints the guest-list line for a name (src/lib/guests.ts): node scripts/guest-key.mjs "Nick Last"
import { pbkdf2Sync } from 'node:crypto';

const name = process.argv.slice(2).join(' ');
if (!name.trim()) {
  console.error('Usage: node scripts/guest-key.mjs "Their Name"');
  process.exit(1);
}
const plain = name.trim().replace(/\s+/g, ' ').toLowerCase();
const key = pbkdf2Sync(plain, 'dodgy-guest-v1', 210000, 32, 'sha256').toString('hex');
console.log(`  '${key}', // ${name.trim().replace(/\s+/g, ' ')}`);
