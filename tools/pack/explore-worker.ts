import { renameSync, writeFileSync } from 'node:fs';
import { handleJobs } from './pool.ts';
import { reduceRows } from './reduce.ts';

/** A run of rows to reduce, and the file to save their records in. */
export interface ExploreJob {
  rows: string[];
  path: string;
}

handleJobs<ExploreJob, number>(({ rows, path }) => {
  // The file only gets its final name once it is complete, so an interrupted run never leaves a partial one behind.
  writeFileSync(`${path}.part`, reduceRows(rows));
  renameSync(`${path}.part`, path);
  return rows.length;
});
