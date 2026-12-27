import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

// Checks that every claim in docs/behaviour.md has a test, and that the name of every test begins with the claims that it checks.

const root = fileURLToPath(new URL('../', import.meta.url));
const document = 'docs/behaviour.md';

/** A test, as its runner lists it. */
interface Listed { name: string; file: string }

/** The parts that matter here of how Playwright lists its tests: files that hold tests and groups, which can hold more of both. */
interface Suite { specs?: { title: string; file: string }[]; suites?: Suite[] }

async function list(command: string, ...options: string[]): Promise<string> {
  const { stdout } = await promisify(execFile)(process.execPath, [`${root}node_modules/${command}`, ...options], { cwd: root, maxBuffer: 2 ** 26 });
  return stdout;
}

async function fastTests(): Promise<Listed[]> {
  // Some names are only complete once a file has run, because they come from its fixtures.
  const tests = JSON.parse(await list('vitest/vitest.mjs', 'list', '--json', '--no-static-parse')) as Listed[];
  // The names of any groups come first.
  return tests.map(({ name, file }) => ({ name: name.split(' > ').at(-1)!, file: relative(root, file) }));
}

async function browserTests(): Promise<Listed[]> {
  const within = ({ specs = [], suites = [] }: Suite): Listed[] => [
    ...specs.map(({ title, file }) => ({ name: title, file: `tests/browser/${file}` })), ...suites.flatMap(within),
  ];
  return within(JSON.parse(await list('@playwright/test/cli.js', 'test', '--list', '--reporter=json')) as Suite);
}

const claims = [...(await readFile(`${root}${document}`, 'utf8')).matchAll(/^- \*\*(\d+\.\d+)\*\* /gm)].map(([, number]) => number);
const tests = (await Promise.all([fastTests(), browserTests()])).flat();

const problems = claims.filter((claim, i) => claims.indexOf(claim) !== i).map(claim => `${claim} stands for more than 1 claim`);
const tested = new Set<string>();
for (const { name, file } of tests) {
  const numbers = /^(\d+\.\d+(?:, \d+\.\d+)*): /.exec(name)?.[1].split(', ') ?? [];
  if (!numbers.length) problems.push(`${file}: "${name}" does not begin with a claim`);
  for (const number of numbers) {
    tested.add(number);
    if (!claims.includes(number)) problems.push(`${file}: "${name}" checks ${number}, which is not in ${document}`);
  }
}
problems.push(...claims.filter(claim => !tested.has(claim)).map(claim => `${claim} has no test`));

for (const problem of new Set(problems)) console.error(problem);
if (problems.length) process.exitCode = 1;
else console.log(`All ${claims.length} claims in ${document} have a test, and every test has a claim.`);
