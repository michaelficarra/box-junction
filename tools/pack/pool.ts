import { availableParallelism, constants, setPriority } from 'node:os';
import { parentPort, Worker } from 'node:worker_threads';

/**
 * Runs jobs across worker threads, and calls `done` with each result as it arrives. It uses half of the processor's
 * cores, at a low priority, so that the computer stays usable during long runs.
 */
export async function runJobs<Job, Result>(script: URL, jobs: Iterable<Job>, done: (result: Result) => void): Promise<void> {
  setPriority(constants.priority.PRIORITY_BELOW_NORMAL);
  const queue = jobs[Symbol.iterator]();
  const threads = Math.max(1, Math.floor(availableParallelism() / 2));
  const workers = Array.from({ length: threads }, () => new Worker(script));
  try {
    await Promise.all(workers.map(worker => new Promise<void>((resolve, reject) => {
      const next = () => {
        const job = queue.next();
        if (job.done) resolve(); else worker.postMessage(job.value);
      };
      worker.on('message', (result: Result) => { done(result); next(); });
      worker.on('error', reject);
      next();
    })));
  } finally {
    await Promise.all(workers.map(worker => worker.terminate()));
  }
}

/** Handles jobs in a worker thread that `runJobs` started. */
export function handleJobs<Job, Result>(handle: (job: Job) => Result | Promise<Result>): void {
  // A failure is left unhandled, so that it stops the worker and reaches `runJobs` as an error.
  parentPort!.on('message', (job: Job) => void Promise.resolve(handle(job)).then(result => parentPort!.postMessage(result)));
}
