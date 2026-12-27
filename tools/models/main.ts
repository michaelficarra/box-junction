import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { encodeModel, modelPath, PARTS, type Mesh, type Part } from '../../src/render/format.ts';
import { VEHICLES } from '../../src/render/models.ts';
import { inRepo } from '../pack/files.ts';
import { order, simplify, smooth } from './mesh.ts';
import { readStl } from './stl.ts';
import { onlyVisible } from './visible.ts';

/** How far packing can move a surface, in cells. This is about 1/8 of a pixel on a large, sharp screen. */
const ERROR = 0.0005;

// Packs the vehicles' STL files, 1 for each part, into the files that the game loads.
const [directory] = process.argv.slice(2);
if (!directory) {
  console.error('Usage: npm run models -- <directory of STL files, such as saloon-paint.stl>');
  process.exit(1);
}
const files = new Set(await readdir(directory));

for (const { file } of Object.values(VEHICLES).flat()) {
  const parts = PARTS.filter(part => files.has(`${file}-${part}.stl`));
  if (!parts.length) throw new Error(`${directory} has no parts for ${file}`);
  const drafts = await Promise.all(parts.map(async part => smooth(readStl(await readFile(join(directory, `${file}-${part}.stl`))))));
  // The only glass with something to see behind it is the cabrio's windscreen.
  const visible = onlyVisible(drafts.map((draft, i) => ({ mesh: simplify(draft, ERROR), clear: file === 'cabrio' && parts[i] === 'glass' })));
  const model: Partial<Record<Part, Mesh>> = Object.fromEntries(parts.map((part, i) => [part, order(visible[i])]));
  const packed = await encodeModel(model);
  const path = inRepo(`public/${modelPath(file)}`);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, packed);
  const count = (meshes: readonly { indices: ArrayLike<number> }[]) => (meshes.reduce((sum, { indices }) => sum + indices.length, 0) / 3).toLocaleString('en');
  console.log(`${file}: ${count(drafts)} triangles became ${count(Object.values(model))}, in ${Math.round(packed.length / 1024)} kB`);
}
