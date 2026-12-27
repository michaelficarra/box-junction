import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ExploreJob } from './explore-worker.ts';
import { runJobs } from './pool.ts';

const CHUNK = 5000;

/**
 * Reduces every row to a record. This is the slow part of packing, so each chunk is saved as it is finished, and a run
 * that is interrupted carries on from there the next time. Delete the directory to start again.
 */
export async function exploreAll(rows: readonly string[], directory: string): Promise<Float64Array> {
  mkdirSync(directory, { recursive: true });
  const paths = Array.from({ length: Math.ceil(rows.length / CHUNK) }, (_, i) => join(directory, `records-${String(i).padStart(4, '0')}.bin`));
  const missing = paths.flatMap((path, i) => (existsSync(path) ? [] : [i]));
  let finished = rows.length - missing.reduce((sum, i) => sum + Math.min(CHUNK, rows.length - i * CHUNK), 0);
  if (missing.length) {
    const begun = performance.now();
    const already = finished;
    let reported = begun;
    const jobs = function* (): Generator<ExploreJob> { for (const i of missing) yield { rows: rows.slice(i * CHUNK, (i + 1) * CHUNK), path: paths[i] }; };
    await runJobs<ExploreJob, number>(new URL('explore-worker.ts', import.meta.url), jobs(), count => {
      finished += count;
      if (performance.now() - reported < 30_000 && finished < rows.length) return;
      reported = performance.now();
      const left = (reported - begun) / (finished - already) * (rows.length - finished) / 60_000;
      console.log(`Explored ${finished.toLocaleString('en-GB')} of ${rows.length.toLocaleString('en-GB')} levels, with about ${Math.ceil(left)} minutes left`);
    });
  }
  const records = new Float64Array(rows.length);
  paths.forEach((path, i) => {
    const bytes = readFileSync(path);
    records.set(new Float64Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)), i * CHUNK);
  });
  return records;
}
