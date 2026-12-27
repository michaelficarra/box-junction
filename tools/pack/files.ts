import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Catalogue } from '../../src/catalogue/catalogue.ts';
import { CATALOGUE_PATH } from '../../src/catalogue/format.ts';

/** Returns the full path of something in the repo. */
export const inRepo = (path: string) => fileURLToPath(new URL(`../../${path}`, import.meta.url));

/** Where the packed catalogue is kept, ready to be copied into the site. */
export const CATALOGUE_DIRECTORY = inRepo(`public/${CATALOGUE_PATH}`);

export const openPacked = () => Catalogue.open(async path => new Uint8Array(await readFile(join(CATALOGUE_DIRECTORY, path))));
