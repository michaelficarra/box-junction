import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { CATALOGUE_PATH } from '../../src/catalogue/format.ts';
import { buildCatalogue } from './build.ts';
import { exploreAll } from './explore.ts';
import { CATALOGUE_DIRECTORY, inRepo } from './files.ts';
import { readSource } from './source.ts';

// Packs the source database into the files that the game loads: `npm run pack -- rush.txt.gz`.
const [source = 'rush.txt.gz'] = process.argv.slice(2);

// What is saved along the way depends on the format too, so each version has its own.
const records = await exploreAll(readSource(source), inRepo(`.pack/${basename(CATALOGUE_PATH)}`));
const files = await buildCatalogue(records);

rmSync(CATALOGUE_DIRECTORY, { recursive: true, force: true });
mkdirSync(CATALOGUE_DIRECTORY, { recursive: true });
for (const [path, bytes] of files) writeFileSync(join(CATALOGUE_DIRECTORY, path), bytes);

const sizes = [...files.values()].map(bytes => bytes.length);
const kilobytes = (bytes: number) => `${Math.round(bytes / 1000).toLocaleString('en-GB')} kB`;
console.log(`Wrote ${records.length.toLocaleString('en-GB')} levels to ${files.size} files in ${CATALOGUE_DIRECTORY}: ${kilobytes(sizes.reduce((a, b) => a + b))} in total, and ${kilobytes(Math.max(...sizes))} at most`);
