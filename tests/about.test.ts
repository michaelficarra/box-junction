import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { inRepo } from '../tools/pack/files.ts';

/** Reads a file without its line breaks, which can differ between copies of a licence. */
const read = async (path: string) => (await readFile(inRepo(path), 'utf8')).replace(/\s+/g, ' ').trim();
/** Reads every script and shader in a directory. */
const readAll = async (path: string) => {
  const files = (await readdir(inRepo(path), { recursive: true })).filter(name => /\.[jt]s$/.test(name));
  return (await Promise.all(files.map(name => read(join(path, name))))).join(' ');
};

const licences = await read('public/licences.txt');
const headings = [...licences.matchAll(/=== (.+?) ===/g)].map(([, heading]) => heading);
const packages = Object.keys((JSON.parse(await read('package.json')) as { dependencies: Record<string, string> }).dependencies);

describe('11.4: the licences cover', () => {
  test.each(packages)('11.4: the package %s, in its own words', async name => {
    expect(licences).toContain(await read(`node_modules/${name}/LICENSE`));
  });

  test('11.4: every library that three.js has a copy of', async () => {
    for (const file of await readdir(inRepo('node_modules/three/src/extras/lib'))) {
      expect(headings).toContainEqual(expect.stringMatching(new RegExp(`^${file.replace('.js', '')}\\b`)));
    }
  });

  test('11.4: only work that is in the game, whose code says where it is from', async () => {
    const sources = (await Promise.all([readAll('src'), readAll('node_modules/three/src'), ...packages.flatMap(name => ['LICENSE', 'package.json'].map(file => read(`node_modules/${name}/${file}`)))])).join(' ');
    const links = headings.flatMap(heading => heading.match(/https:\/\/[^\s,]+/g) ?? []);
    expect(links.length).toBeGreaterThanOrEqual(headings.length);
    for (const link of links) expect(sources).toContain(link);
  });
});
