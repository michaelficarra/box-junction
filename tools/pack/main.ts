import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATALOGUE_PATH } from '../../src/catalogue/format.ts';
import { buildCatalogue } from './build.ts';
import { exploreAll } from './explore.ts';
import { readSource } from './source.ts';

// Packs the source database into the files that the game loads: `npm run pack -- rush.txt.gz`.
const [source = 'rush.txt.gz'] = process.argv.slice(2);
const inRepo = (path: string) => fileURLToPath(new URL(`../../${path}`, import.meta.url));

const records = await exploreAll(readSource(source), inRepo('.pack'));
const files = await buildCatalogue(records);

const directory = inRepo(`public/${CATALOGUE_PATH}`);
rmSync(directory, { recursive: true, force: true });
mkdirSync(directory, { recursive: true });
for (const [path, bytes] of files) writeFileSync(join(directory, path), bytes);

const sizes = [...files.values()].map(bytes => bytes.length);
const kilobytes = (bytes: number) => `${Math.round(bytes / 1000).toLocaleString('en-GB')} kB`;
console.log(`Wrote ${records.length.toLocaleString('en-GB')} levels to ${files.size} files in ${directory}: ${kilobytes(sizes.reduce((a, b) => a + b))} in total, and ${kilobytes(Math.max(...sizes))} at most`);
