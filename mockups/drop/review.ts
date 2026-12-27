import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import './review.css';
import { Vector3, type WebGLRenderer } from 'three';
import { parseBoard, slideRange } from '../../src/engine/board.ts';
import { shownPosition } from '../../src/game/play.ts';
import { dress } from '../../src/render/appearance.ts';
import { BoardCamera } from '../../src/render/camera.ts';
import { loadVehicles, putOnBoard } from '../../src/render/models.ts';
import { Stage } from '../../src/render/stage.ts';
import { find, reducedMotion } from '../../src/ui/dom.ts';
import { capture, jump, Marker } from './marker.ts';
import { GROUPS, NOW, type Option } from './marks.ts';

// The page that compares the marks. Every board on it is live, but they are all drawn by 1 renderer and then copied, because
// a browser only allows a few renderers on a page. Any of them opens to play.

const LISTED = GROUPS.flatMap(({ options }) => options);
/** The options in the order of their numbers, which stay the same when more of them are added. */
const NUMBERED = [...LISTED.filter(({ added }) => !added), ...LISTED.filter(({ added }) => added)];
const OPTIONS: (Option & { title: string })[] = [{ ...NOW, title: 'White glow' }, ...LISTED.map(option => ({ ...option, title: `${NUMBERED.indexOf(option) + 1}. ${option.name}` }))];
const all = <Type extends HTMLElement = HTMLElement>(selector: string) => document.querySelectorAll<Type>(selector);

/** The level on the small boards, where a car, a truck, and the cabrio all have room to move. */
const BOARD = parseBoard('BBoooE' + 'FFoxoE' + 'AAoooo' + 'GGHHox' + 'TTTooo' + 'oIIoJJ');
const LOOKS = dress(BOARD, 1);
/** The vehicles to watch, with the cells to show around each one: the middle, and how many across. */
const VEHICLES = [
  { name: 'Car', vehicle: 1, x: 2.6, z: 0.95, across: 6 },
  { name: 'Truck', vehicle: BOARD.vehicles.findIndex(({ kind }) => kind === 'truck'), x: 2.9, z: 4.3, across: 6.6 },
  { name: 'Cabrio', vehicle: 0, x: 3.9, z: 2.5, across: 8.7 },
];
const VIEWS = [{ name: 'Overhead', tilt: 0, turn: 0 }, { name: 'Tilted', tilt: 0.6, turn: 0.35 }];
const LEVELS = [8, 10, 13];

const shown = { vehicle: 0, view: 0, level: 1, short: false, paused: false };
/** Where the list was scrolled to. */
let scrolled = 0;

// --- The shortlist ----------------------------------------------------------------------------------------------

const STORE = 'box-junction-drop';
const kept = new Set<string>();
// A browser can refuse to store anything, and then the shortlist lasts for as long as the page is open.
try {
  for (const id of JSON.parse(localStorage.getItem(STORE) ?? '[]') as string[]) if (OPTIONS.some(option => option.id === id)) kept.add(id);
} catch { /* It starts empty. */ }

function toggle(id: string): void {
  if (!kept.delete(id)) kept.add(id);
  try { localStorage.setItem(STORE, JSON.stringify([...kept])); } catch { /* It is not stored. */ }
  refresh();
}

// --- The list ---------------------------------------------------------------------------------------------------

const card = ({ id, title, note }: Option & { title: string }) => `
  <article data-id="${id}">
    <a href="#${id}" aria-label="Play with ${title.replace(/^\d+\. /, '')}"><canvas></canvas></a>
    <div><h3><a href="#${id}">${title}</a></h3><p>${note}</p></div>
    <button type="button" class="keep"></button>
  </article>`;
const byId = (id: string) => OPTIONS.find(option => option.id === id)!;
find('#options').innerHTML = GROUPS.map(({ name, options }, i) => `
  <section>
    <h2>${name}</h2>
    <div class="cards">${[...(i ? [] : [NOW]), ...options].map(({ id }) => card(byId(id))).join('')}</div>
  </section>`).join('') + '<p id="none">Nothing is on the shortlist yet. Press Shortlist beside any option to add it.</p>';
for (const button of all('article .keep')) button.addEventListener('click', () => { toggle(button.closest('article')!.dataset.id!); });

/** Fills a group with buttons, of which 1 is on at a time. */
function choices(selector: string, names: readonly string[], key: 'vehicle' | 'view' | 'level', changed: () => void): void {
  names.forEach((name, i) => {
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: name });
    button.addEventListener('click', () => { shown[key] = i; refresh(); changed(); });
    button.dataset.key = key;
    button.dataset.value = String(i);
    find(selector).append(button);
  });
}
choices('#vehicles', VEHICLES.map(({ name }) => name), 'vehicle', () => { stale = true; });
choices('#views', VIEWS.map(({ name }) => name), 'view', () => { stale = true; });
choices('#levels', LEVELS.map(count => `${count} vehicles`), 'level', () => { show(); });
find('#kept').addEventListener('click', () => { shown.short = !shown.short; refresh(); });
find('#pause').addEventListener('click', () => { shown.paused = !shown.paused; refresh(); });
find('#keep').addEventListener('click', () => { toggle(open()!.id); });

/** Brings the whole page into line with what was chosen. */
function refresh(): void {
  const mark = (button: HTMLElement, id: string) => {
    button.setAttribute('aria-pressed', String(kept.has(id)));
    button.textContent = kept.has(id) ? 'Shortlisted' : 'Shortlist';
  };
  for (const button of all('[data-key]')) button.setAttribute('aria-pressed', String(shown[button.dataset.key as 'level'] === Number(button.dataset.value)));
  for (const article of all('article')) {
    const id = article.dataset.id!;
    article.hidden = shown.short && !kept.has(id);
    mark(article.querySelector('.keep')!, id);
  }
  for (const section of all('section')) section.hidden = !section.querySelector('article:not([hidden])');
  find('#none').hidden = !shown.short || kept.size > 0;
  find('#count').textContent = String(kept.size);
  find('#kept').setAttribute('aria-pressed', String(shown.short));
  find('#pause').setAttribute('aria-pressed', String(shown.paused));
  const option = open();
  if (option) mark(find('#keep'), option.id);
}

// --- 1 option ---------------------------------------------------------------------------------------------------

/** The option that the address names, if any. */
const open = () => OPTIONS.find(({ id }) => `#${id}` === location.hash);

function show(): void {
  const option = open();
  if (option && !find('#all').hidden) scrolled = scrollY;
  find('#all').hidden = option !== undefined;
  find('#one').hidden = option === undefined;
  if (!option) {
    find('#stage').replaceChildren();
    scrollTo(0, scrolled);
    return;
  }
  // Previous and Next stay within the shortlist when that is what the list shows, as long as this option is on it.
  const among = shown.short && kept.has(option.id) ? OPTIONS.filter(({ id }) => kept.has(id)) : OPTIONS;
  const index = among.indexOf(option);
  find('#title').textContent = option.title;
  find('#note').textContent = option.note;
  find<HTMLAnchorElement>('#previous').href = `#${among.at(index - 1)!.id}`;
  find<HTMLAnchorElement>('#next').href = `#${among[(index + 1) % among.length].id}`;
  const frame = document.createElement('iframe');
  frame.src = `play.html#${option.id}-${shown.level}`;
  frame.title = `A level to play with ${option.name}`;
  find('#stage').replaceChildren(frame);
  refresh();
}

// --- The boards -------------------------------------------------------------------------------------------------

/** Whether every board has to be drawn again, even if nothing is moving. */
let stale = true;
const visible = new Set<HTMLElement>();
const watcher = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    if (isIntersecting) visible.add(target as HTMLElement); else visible.delete(target as HTMLElement);
  }
  stale = true;
}, { rootMargin: '80px' });

/** Returns how far along its range a vehicle has been dragged, from 0 to 1. It goes there and back, with a rest at each end. */
function dragged(time: number, range: number): number {
  const [rest, travel] = [0.7, range * 0.62];
  const at = time % (2 * (rest + travel));
  const way = at < rest ? 0 : at < rest + travel ? (at - rest) / travel : at < 2 * rest + travel ? 1 : 1 - (at - 2 * rest - travel) / travel;
  return way ** 2 * (3 - 2 * way);
}

async function run(): Promise<void> {
  await loadVehicles(async path => new Uint8Array(await (await fetch(new URL(`${import.meta.env.BASE_URL}${path}`, document.baseURI))).arrayBuffer()));
  const source = find<HTMLCanvasElement>('#source');
  const { made: stage, scene } = capture(() => new Stage(source));
  let renderer: WebGLRenderer | null = null;
  scene.onBeforeRender = made => { renderer = made; };
  stage.show(BOARD, LOOKS);
  stage.draw({ positions: BOARD.positions, chosen: null, landing: null, clear: { left: 0, top: 0, width: 60, height: 40 }, tilt: 0, turn: 0 });
  const { shadowMap } = renderer!;
  shadowMap.autoUpdate = false;
  // The stage adds the cones and vehicles last, in the order of the board.
  const models = scene.children.find(({ children }) => children.length === BOARD.cones.length + BOARD.vehicles.length)!.children.slice(BOARD.cones.length);

  const cards = new Map([...all('article')].map(article => {
    const option = byId(article.dataset.id!);
    const marker = new Marker(option, scene);
    marker.show(BOARD, LOOKS);
    const canvas = article.querySelector('canvas')!;
    watcher.observe(canvas);
    return [canvas as HTMLElement, { option, marker, canvas, pen: canvas.getContext('2d')!, jumped: 0 }];
  }));

  const view = new BoardCamera();
  let [width, height, before, time] = [0, 0, performance.now(), 0];
  const aim = () => {
    const { x, z, across } = VEHICLES[shown.vehicle];
    const { tilt, turn } = VIEWS[shown.view];
    // The board is 8.8 cells across in a square, so this makes the square as large as it takes for the right cells to fill the card.
    const side = width * 8.8 / across;
    view.frame({ left: 0, top: 0, width: side, height: side }, { width: side, height: side }, tilt, turn);
    const middle = new Vector3(x, 0, z).project(view.camera);
    view.camera.setViewOffset(side, side, (middle.x + 1) / 2 * side - width / 2, (1 - middle.y) / 2 * side - height / 2, width, height);
  };

  const draw = (now: number) => {
    requestAnimationFrame(draw);
    const first = [...visible][0];
    if (!first || find('#all').hidden) { before = now; return; }
    const still = shown.paused || reducedMotion();
    if (still && !stale) { before = now; return; }
    const passed = Math.min(0.1, (now - before) / 1000);
    before = now;
    if (!still) time += passed;
    const scale = Math.min(devicePixelRatio, 2);
    const size = [Math.round(first.clientWidth * scale), Math.round(first.clientHeight * scale)];
    if (stale || size[0] !== width || size[1] !== height) {
      [width, height] = size;
      renderer!.setSize(width, height, false);
      aim();
    }

    const { vehicle } = VEHICLES[shown.vehicle];
    const [low, last] = slideRange(BOARD, vehicle);
    const high = shownPosition(vehicle, last);
    // Without motion, the vehicle is part of the way between 2 cells, which is where the marks differ the most.
    const position = reducedMotion() ? low + 1.36 : low + (high - low) * dragged(time, high - low);
    const landing = shownPosition(vehicle, Math.min(last, Math.round(position)));
    BOARD.vehicles.forEach((other, i) => { putOnBoard(models[i], other, BOARD.positions[i]); });
    let casting = NaN;
    for (const canvas of visible) {
      const board = cards.get(canvas)!;
      board.jumped = still ? landing : jump(board.jumped, landing, passed);
      const at = board.option.shows ? board.jumped : position;
      putOnBoard(models[vehicle], BOARD.vehicles[vehicle], at);
      // The shadows only have to be drawn again when a vehicle is somewhere else than on the last board.
      shadowMap.needsUpdate = at !== casting;
      casting = at;
      board.marker.place(vehicle, position, landing, [low, high], time);
      renderer!.render(scene, view.camera);
      board.marker.hide();
      if (board.canvas.width !== width || board.canvas.height !== height) Object.assign(board.canvas, { width, height });
      board.pen.drawImage(source, 0, 0);
    }
    stale = false;
  };
  requestAnimationFrame(draw);
  document.body.dataset.ready = '';
}

addEventListener('hashchange', show);
addEventListener('resize', () => { stale = true; });
refresh();
show();
run().catch((error: unknown) => {
  console.error(error);
  find('header').append(Object.assign(document.createElement('p'), { textContent: 'The boards need WebGL, which this browser has turned off or does not have.' }));
});
