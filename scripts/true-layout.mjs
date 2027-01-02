// Takes only the bunkers out of a layout file Goldy saved (Save or send › Save to Files), for a true layout in both apps:
//   node scripts/true-layout.mjs <file>.dodgy.json <layout id>
// Writes src/lib/trueLayouts/<layout id>-<n>.json. Names, notes, lanes, and breakouts never go in: Field Day is for anyone.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const [file, id] = process.argv.slice(2);
if (!file || !/^[\w-]+$/.test(id ?? '')) throw new Error('Say which file, and which layout id.');
const KEEP = ['id', 'typeId', 'x', 'y', 'rot', 'orientation', 'flip', 'over', 'twinId', 'set'];
const bunkers = JSON.parse(readFileSync(file, 'utf8')).bunkers.map((b) => Object.fromEntries(KEEP.filter((k) => b[k] !== undefined).map((k) => [k, b[k]])));
const dir = new URL('../src/lib/trueLayouts/', import.meta.url);
mkdirSync(dir, { recursive: true });
let n = 1;
while (existsSync(new URL(`${id}-${n}.json`, dir))) n++;
writeFileSync(new URL(`${id}-${n}.json`, dir), '[\n' + bunkers.map((b) => '  ' + JSON.stringify(b)).join(',\n') + '\n]\n');
console.log(`${bunkers.length} bunkers in src/lib/trueLayouts/${id}-${n}.json`);
