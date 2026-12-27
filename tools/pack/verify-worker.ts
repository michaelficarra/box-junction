import { openPacked } from './files.ts';
import { handleJobs } from './pool.ts';
import { unpackLevels, type Span } from './unpack.ts';

const catalogue = openPacked();

/** A span of levels, whose bucket is given by its place in the index. */
export type VerifyJob = Omit<Span, 'bucket'> & { bucket: number };

handleJobs<VerifyJob, string[]>(async ({ bucket, from, to }) => {
  const opened = await catalogue;
  return unpackLevels(opened, { bucket: opened.buckets[bucket], from, to });
});
