import { openPacked } from './files.ts';
import { runJobs } from './pool.ts';
import { readSource } from './source.ts';
import { rowLevel } from './unpack.ts';
import type { VerifyJob } from './verify-worker.ts';

// Checks every packed level against the source database: `npm run verify -- rush.txt.gz`. This works out each level's
// start again from its packed form, just as the game does, so it takes about as long as packing.
const CHUNK = 2000;
const [source = 'rush.txt.gz'] = process.argv.slice(2);

const missing = new Set(readSource(source).map(rowLevel));
const total = missing.size;
const { buckets } = await openPacked();

const jobs = function* (): Generator<VerifyJob> {
  for (const [bucket, { count }] of buckets.entries()) {
    for (let from = 0; from < count; from += CHUNK) yield { bucket, from, to: Math.min(count, from + CHUNK) };
  }
};
let checked = 0;
let wrong = 0;
let reported = performance.now();
await runJobs<VerifyJob, string[]>(new URL('verify-worker.ts', import.meta.url), jobs(), levels => {
  // Each level has to be in the source, and can only be there once.
  for (const level of levels) if (!missing.delete(level)) wrong++;
  checked += levels.length;
  if (performance.now() - reported < 30_000) return;
  reported = performance.now();
  console.log(`Checked ${checked.toLocaleString('en-GB')} of ${total.toLocaleString('en-GB')} levels`);
});

console.log(`Checked ${checked.toLocaleString('en-GB')} levels: ${wrong} are not in the source, and ${missing.size} are missing from the catalogue`);
if (wrong || missing.size) process.exitCode = 1;
