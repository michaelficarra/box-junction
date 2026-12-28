import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import '../../src/style.css';
import './try.css';
import { type Group, type Mesh, type PerspectiveCamera, Scene, Vector3, type WebGLRenderer } from 'three';
import { parseBoard, SIZE } from '../../src/engine/board.ts';
import { dress, turnCone } from '../../src/render/appearance.ts';
import finish from '../../src/render/asphalt-finish.webp';
import stones from '../../src/render/asphalt-stones.webp';
import wear from '../../src/render/asphalt-wear.webp';
import { BoardCamera, MAX_TILT } from '../../src/render/camera.ts';
import concrete from '../../src/render/concrete.webp';
import { loadVehicles } from '../../src/render/models.ts';
import { loadPicture, type Picture } from '../../src/render/scenery.ts';
import { Stage } from '../../src/render/stage.ts';
import { find } from '../../src/ui/dom.ts';
import { buildSloped, type Keep, KEEPS, leaning } from './cone.ts';

// The game's board with 2 cones on it, today's and one whose slope can be adjusted, from 2 directions at once.

/**
 * ```text
 * o o o o o o
 * o B B B o o
 * o o A A o C
 * o D x x o C
 * o D o o o o
 * o o o o o o
 * ```
 */
const BOARD = parseBoard('oooooo' + 'oBBBoo' + 'ooAAoC' + 'oDxxoC' + 'oDoooo' + 'oooooo');
/** The cells of the 2 cones, in the order that the board has them. */
const CONES = BOARD.cones.map((cell, i) => ({ cell, name: ['Today', 'Yours'][i], x: cell % SIZE + 0.5, z: Math.floor(cell / SIZE) + 0.5 }));
const SIZES = { 'Close up': 3.6, 'Whole board': 1 } as const;
type Size = keyof typeof SIZES;

/** The settings to begin with: a little less slope than today. */
let settings: { slope: number; keep: Keep } = { slope: 75, keep: 'bottom' };
let size: Size = 'Close up';
const KEPT = 'box-junction-cones';
try {
  const { slope, keep } = JSON.parse(localStorage.getItem(KEPT)!) as typeof settings;
  if (slope >= 0 && slope <= 130 && keep in KEEPS) settings = { slope, keep };
} catch { /* There is nothing from an earlier visit. */ }

// --- The road ---

const canvas = find<HTMLCanvasElement>('#road');
// The scene and what draws it belong to the game, so they are caught on their way past. The other scenes are made first.
let scene: Scene | undefined;
const { add } = Scene.prototype;
Scene.prototype.add = function (...things) {
  scene = this;
  return add.apply(this, things);
};
const stage = new Stage(canvas);
delete (Scene.prototype as Partial<Scene>).add;
let renderer: WebGLRenderer | undefined;
scene!.onBeforeRender = by => { renderer = by; };

const labels = ['above', 'tilted'].flatMap(() => CONES.map(({ name }) => {
  const label = document.createElement('span');
  label.textContent = name;
  find('#names').append(label);
  return label;
}));

/** Draws a part of the window from an angle of `tilt`, with its corner at `left` and `top`. */
function drawView(tilt: number, left: number, top: number, width: number, height: number, names: readonly HTMLElement[]): void {
  const zoom = SIZES[size];
  const view = new BoardCamera();
  const clear = { left: width * (1 - zoom) / 2, top: height * (1 - zoom) / 2, width: width * zoom, height: height * zoom };
  const onScreen = (x: number, y: number, z: number, camera: PerspectiveCamera) => {
    const at = new Vector3(x, y, z).project(camera);
    return { x: (at.x + 1) / 2 * width, y: (1 - at.y) / 2 * height };
  };
  view.frame(clear, { width, height }, tilt, 0);
  if (zoom > 1) {
    // The middle of the view is between the cones instead of in the middle of the board.
    const middle = onScreen((CONES[0].x + CONES[1].x) / 2, 0.25, CONES[0].z, view.camera);
    clear.left += width / 2 - middle.x;
    clear.top += height / 2 - middle.y;
    view.frame(clear, { width, height }, tilt, 0);
  }
  const scale = canvas.width / canvas.clientWidth;
  const area = [left, canvas.clientHeight - top - height, width, height].map(length => Math.round(length * scale)) as [number, number, number, number];
  renderer!.setViewport(...area);
  renderer!.setScissor(...area);
  renderer!.render(scene!, view.camera);
  for (const [i, { x, z }] of CONES.entries()) {
    const below = onScreen(x, 0, z + 0.47, view.camera);
    names[i].style.transform = `translate(${left + below.x}px, ${top + below.y}px) translateX(-50%)`;
    names[i].hidden = zoom === 1;
  }
}

let ready = false;
/** Draws both views, with a cone of the current shape. */
function draw(): void {
  if (!ready) return;
  const { clientWidth: width, clientHeight: height } = canvas;
  // This also draws the shadows, which both views share.
  stage.show(BOARD, dress(BOARD, 0));
  const models = (scene!.children.filter(child => (child as Group).isGroup) as Group[])[1];
  const { cell, x, z } = CONES[1];
  const mine = models.children.find(({ position }) => position.x === x && position.z === z) as Group;
  const cone = buildSloped(settings.slope / 100, settings.keep);
  for (const mesh of mine.children as Mesh[]) mesh.geometry = (cone.getObjectByName(mesh.name) as Mesh).geometry;
  // Both cones stand the same way around, to be easier to compare.
  for (const thing of models.children) if (CONES.some(place => thing.position.x === place.x && thing.position.z === place.z)) thing.rotation.y = turnCone(BOARD, cell);
  stage.draw({ positions: BOARD.positions, chosen: null, landing: null, clear: { left: 0, top: 0, width, height }, tilt: 0, turn: 0 });

  const free = height - find('form').getBoundingClientRect().height;
  const beside = width > free;
  const [half, tall] = beside ? [width / 2, free] : [width, free / 2];
  renderer!.setScissorTest(true);
  drawView(0, 0, 0, half, tall, labels.slice(0, 2));
  drawView(MAX_TILT, width - half, free - tall, half, tall, labels.slice(2));
  renderer!.setScissorTest(false);
  renderer!.setViewport(0, 0, canvas.width, canvas.height);
  Object.assign(find('#tilted').style, { left: `${width - half}px`, top: `${free - tall}px` });
  for (const mesh of cone.children as Mesh[]) spent.push(mesh.geometry);
  // Only the shapes of the last cone are still in use.
  while (spent.length > cone.children.length) spent.shift()!.dispose();
}
const spent: Mesh['geometry'][] = [];

let waiting = false;
/** Draws once for each frame at most. */
function redraw(): void {
  if (waiting) return;
  waiting = true;
  requestAnimationFrame(() => { waiting = false; draw(); });
}
new ResizeObserver(redraw).observe(canvas);
new ResizeObserver(redraw).observe(find('form'));

// --- The settings ---

const amount = find<HTMLInputElement>('#amount');
const degrees = (slope: number) => `${Number(leaning(slope / 100).toFixed(1))}°`;
function show(): void {
  amount.valueAsNumber = settings.slope;
  find('#slope output').textContent = `${settings.slope}% of today’s (${degrees(settings.slope)})`;
  find('#copied').textContent = '';
  find('#text').hidden = true;
  try { localStorage.setItem(KEPT, JSON.stringify(settings)); } catch { /* The settings then only last as long as the page. */ }
  redraw();
}
amount.addEventListener('input', () => { settings = { ...settings, slope: amount.valueAsNumber }; show(); });

/** Adds a group of choices, with 1 of them already made. */
function choices<Name extends string>(group: string, names: readonly Name[], chosen: Name, choose: (name: Name) => void): void {
  for (const name of names) {
    const [label, input] = [document.createElement('label'), document.createElement('input')];
    Object.assign(input, { type: 'radio', name: group, checked: name === chosen });
    input.addEventListener('change', () => { choose(name); show(); });
    label.append(input, name[0].toUpperCase() + name.slice(1));
    find(`#${group}`).append(label);
  }
}
choices('keep', Object.keys(KEEPS) as Keep[], settings.keep, keep => { settings = { ...settings, keep }; });
choices('size', Object.keys(SIZES) as Size[], size, name => { size = name; });

find('#copy').addEventListener('click', async () => {
  const text = `Box Junction cone: slope ${settings.slope}% of today’s (${degrees(settings.slope)} from upright), keeping the width of the ${settings.keep}.`;
  const box = find<HTMLTextAreaElement>('#text');
  box.value = text;
  try {
    await navigator.clipboard.writeText(text);
    box.hidden = true;
    find('#copied').textContent = 'Copied. Paste it into your chat with Claude.';
  } catch {
    // Some browsers refuse, and then the text can still be copied by hand.
    box.hidden = false;
    box.focus();
    box.select();
    find('#copied').textContent = 'Your browser would not copy this, so copy it from here:';
  }
});
find('form').addEventListener('submit', event => event.preventDefault());
show();

const download = async (path: string) => (await fetch(new URL(path, document.baseURI))).blob();
const pictures: Record<Picture, string> = { concrete, stones, wear, finish };
await Promise.all([
  loadVehicles(async path => new Uint8Array(await (await download(`${import.meta.env.BASE_URL}${path}`)).arrayBuffer())),
  ...(Object.entries(pictures) as [Picture, string][]).map(([name, path]) => loadPicture(name, () => download(path))),
]);
ready = true;
draw();
document.body.dataset.ready = '';
