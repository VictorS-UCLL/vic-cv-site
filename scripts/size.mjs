// Prints the gzipped size of all JavaScript in the last build and fails over the 350 KB limit.
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const LIMIT_KB = 350;
const folder = 'dist/_astro/';

let total = 0;
for (const file of readdirSync(folder).filter((name) => name.endsWith('.js'))) {
  const kb = gzipSync(readFileSync(folder + file)).length / 1024;
  total += kb;
  console.log(`${kb.toFixed(1).padStart(7)} KB  ${file}`);
}
console.log(`${total.toFixed(1).padStart(7)} KB  total gzipped (limit ${LIMIT_KB} KB)`);
if (total > LIMIT_KB) process.exit(1);
