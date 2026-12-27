import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import './play.css';
import './layouts.css';
import { Matrix4, Vector3, type PerspectiveCamera } from 'three';
import page from '../../index.html?raw';
import { pickLevel } from '../../src/catalogue/search.ts';
import { LevelClient } from '../../src/levels/client.ts';
import type { Level, LinkProblem } from '../../src/levels/library.ts';
import { BoardCamera, VISIBLE } from '../../src/render/camera.ts';
import { loadVehicles } from '../../src/render/models.ts';
import { openAbout } from '../../src/ui/about.ts';
import { BoardView } from '../../src/ui/board-view.ts';
import { find } from '../../src/ui/dom.ts';
import { Game } from '../../src/ui/game.ts';
import { SearchPanel } from '../../src/ui/search.ts';
import { ICONS, LAYOUTS } from './layouts.ts';

// A layout for the real game, filling the whole page. The game's own controls are taken from its page and moved into the
// layout that the address names, so everything in a mock-up works.

const ui = find('#ui');
const layout = LAYOUTS.find(({ id }) => id === location.hash.slice(1)) ?? LAYOUTS[0];
document.body.className = layout.id;

// --- The game's own parts ------------------------------------------------------------------------------------------

const parts = document.createElement('div');
parts.hidden = true;
parts.append(...new DOMParser().parseFromString(page, 'text/html').body.children);
parts.querySelector('script')!.remove();
document.body.prepend(parts);
for (const id of ['#about', '#announce', '#win', '#board']) document.body.prepend(find(id));
find('.top h1').id = 'name';
for (const [id, icon] of Object.entries(ICONS)) {
  const button = document.querySelector(`#${id}`);
  if (button) button.innerHTML = `${icon}<span>${button.textContent}</span>`;
}

const levels = new LevelClient();
const models = loadVehicles(async path => new Uint8Array(await (await fetch(new URL(`${import.meta.env.BASE_URL}${path}`, document.baseURI))).arrayBuffer()));
let requests = 0;

async function show(request: Promise<Level | LinkProblem>): Promise<Level | null> {
  const number = ++requests;
  const [level] = await Promise.all([request, models]);
  if (number !== requests || typeof level === 'string') return null;
  game.open(level);
  return level;
}

const search = new SearchPanel((buckets, filters) => {
  document.querySelector<HTMLElement>('[popover]:popover-open')?.hidePopover();
  const { bucket, offset } = pickLevel(buckets, filters, Math.random)!;
  void show(levels.pick(bucket, offset));
});
const view = new BoardView(find<HTMLCanvasElement>('#board'));
const game = new Game(view);
// This lets a script play the game to take pictures of it.
Object.assign(window, { game });
openAbout();
find('#copy').addEventListener('click', () => {
  const label = find('#copy span');
  label.textContent = 'Link copied';
  setTimeout(() => { label.textContent = 'Copy link'; }, 2000);
});

// --- The layout ----------------------------------------------------------------------------------------------------

ui.innerHTML = layout.html;
for (const place of ui.querySelectorAll<HTMLElement>('[data-put]')) {
  const part = find(place.dataset.put!);
  part.classList.add(...place.classList);
  place.replaceWith(part);
}
for (const id of ['#undo', '#reset', '#solve', '#copy']) find(id).classList.add('act');

/** The part of the window that nothing in the layout covers, which is where the board goes. */
let safe = { left: 0, top: 0, width: 1, height: 1 };

/** Works out where the board can go. Anything that keeps to an edge says so in the stylesheet, because that can depend on the window's shape. */
function measure(): void {
  const gap = 8;
  const edges = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
  for (const element of ui.querySelectorAll('[data-edge]')) {
    const box = element.getBoundingClientRect();
    if (!box.width) continue;
    const edge = getComputedStyle(element).getPropertyValue('--edge').trim();
    if (edge === 'left') edges.left = Math.max(edges.left, box.right);
    if (edge === 'right') edges.right = Math.min(edges.right, box.left);
    if (edge === 'top') edges.top = Math.max(edges.top, box.bottom);
    if (edge === 'bottom') edges.bottom = Math.min(edges.bottom, box.top);
  }
  safe = { left: edges.left + gap, top: edges.top + gap, width: Math.max(100, edges.right - edges.left - gap * 2), height: Math.max(100, edges.bottom - edges.top - gap * 2) };
  // The message for a win belongs in the middle of the board, and not of the page.
  find('#win').style.padding = `${safe.top}px ${innerWidth - safe.left - safe.width}px ${innerHeight - safe.top - safe.height}px ${safe.left}px`;
  const tall = innerHeight > innerWidth;
  if (layout.ground) Object.assign(VISIBLE, tall ? layout.ground.tall : layout.ground.wide);
  view.look(view.tilt, view.turn);
}

const frame = BoardCamera.prototype.frame;
BoardCamera.prototype.frame = function (_ratio, tilt, turn) {
  this.camera.clearViewOffset();
  frame.call(this, safe.width / safe.height, tilt, turn);
  // The camera sees the clear part of the window as its whole view, and this extends that out to the rest.
  this.camera.setViewOffset(safe.width, safe.height, -safe.left, -safe.top, innerWidth, innerHeight);
  follow(this.camera, turn);
};

/** Moves whatever is attached to the road along with it. */
function follow(camera: PerspectiveCamera, turn: number): void {
  // Controls beside the way out stay where they are once the board turns, because the road can lead off any edge of the page.
  if (turn === 0) {
    const down = (z: number) => (1 - new Vector3(8, 0, z).project(camera).y) / 2 * innerHeight;
    ui.style.setProperty('--road-top', `${down(1.5)}px`);
    ui.style.setProperty('--road-bottom', `${down(3.5)}px`);
  }
  const ground = ui.querySelector<HTMLElement>('#ground');
  if (!ground) return;
  // This lays the element on the road, with 100 of its pixels to a cell, and its top left corner at that of the board.
  const m = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
  const column = (i: number, scale: number) => {
    const [x, y, w] = [m[i], m[i + 1], m[i + 3]];
    return [(x + w) / 2 * innerWidth * scale, (w - y) / 2 * innerHeight * scale, 0, w * scale];
  };
  const origin = column(12, 1);
  ground.style.transform = `matrix3d(${[...column(0, 0.01), ...column(8, 0.01), 0, 0, 1, 0, ...origin].map(value => value / origin[3]).map(value => value.toFixed(9)).join()})`;
}

// --- Numbers that the layouts show in their own way ----------------------------------------------------------------

const first = (selector: string) => Number(/\d+/.exec(find(selector).textContent)?.[0] ?? 0);

function sync(): void {
  const solution = !find('#player').hidden;
  const best = first('#best');
  const moves = solution ? first('#step') : first('#moves');
  const [required, trucks, cars, cones] = [...document.querySelectorAll('#filters legend span, fieldset legend span')].map(span => span.textContent);
  const values: Record<string, string> = { moves: String(moves), best: String(best), required, trucks, cars, cones, count: find('#count').textContent, unit: moves === 1 ? 'move' : 'moves', step: solution ? 'Solution' : 'Your game' };
  for (const element of ui.querySelectorAll<HTMLElement>('[data-show]')) {
    const value = values[element.dataset.show!];
    if (element.textContent !== value) element.textContent = value;
  }
  document.body.classList.toggle('solution', solution);
  document.body.classList.toggle('over', moves > best);
  ui.style.setProperty('--progress', String(best ? Math.min(1, moves / best) : 0));
  layout.update?.(ui, { moves, best, required: (required ?? '1 to 60').split(' to ').map(Number) });
}
for (const id of ['#moves', '#best', '#step', '#player', '#count', '#matches']) new MutationObserver(sync).observe(find(id), { childList: true, characterData: true, subtree: true, attributes: id === '#player' });

ui.querySelector('#tip')?.addEventListener('click', () => {
  const [from, to, begun] = [view.tilt, view.tilt > 0.1 ? 0 : 0.6, performance.now()];
  const step = (now: number) => {
    const progress = Math.max(0, Math.min(1, (now - begun) / 350));
    view.look(from + (to - from) * progress ** 2 * (3 - 2 * progress), view.turn);
    if (progress < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
});

const watch = new ResizeObserver(measure);
watch.observe(document.body);
for (const element of ui.querySelectorAll('[data-edge]')) watch.observe(element);
measure();
sync();

const buckets = await levels.buckets();
search.show(buckets);
// Every layout opens the same level in the middle of a game, so that they can be compared.
const bucket = buckets.find(({ cones, moves, trucks, cars }) => cones === 1 && moves === 14 && trucks === 3 && cars === 7)!;
const level = await show(levels.pick(bucket, 5));
// There is no first level if someone has already asked for another one.
for (const { vehicle, to } of level?.solution.slice(0, 5) ?? []) game.slide(vehicle, to);
document.body.dataset.ready = '';
