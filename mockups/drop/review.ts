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
import { capture, Marker, vehiclesIn } from './marker.ts';
import { OPTIONS, SHAPES, VEHICLES as DRAWN, type Option } from './marks.ts';

// The page that compares the marks. Every board on it is live, but they are all drawn by 1 renderer and then copied, because
// a browser only allows a few renderers on a page. Any of them opens to play.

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

const shown = { vehicle: 0, view: 0, level: 1, paused: false };
/** Where the list was scrolled to. */
let scrolled = 0;

// --- The list ---------------------------------------------------------------------------------------------------

const titleOf = ({ number, shape, wire }: Option) => `${number}. ${shape.name}${wire ? ' with a wireframe' : ''}`;
find('#options').innerHTML = DRAWN.map(({ id, name }) => `
  <section>
    <h2>${name}</h2>
    <div class="cards">${OPTIONS.filter(({ wire }) => wire === (id === 'wire')).map(option => `
      <article data-id="${option.id}">
        <a href="#${option.id}" aria-label="Play with ${titleOf(option).replace(/^\d+\. /, '').toLowerCase()}"><canvas></canvas></a>
        <div><h3><a href="#${option.id}">${titleOf(option)}</a></h3><p>${option.shape.note}</p></div>
      </article>`).join('')}</div>
  </section>`).join('');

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
find('#pause').addEventListener('click', () => { shown.paused = !shown.paused; refresh(); });

/** Brings the buttons into line with what was chosen. */
function refresh(): void {
  for (const button of all('[data-key]')) button.setAttribute('aria-pressed', String(shown[button.dataset.key as 'level'] === Number(button.dataset.value)));
  find('#pause').setAttribute('aria-pressed', String(shown.paused));
}

// --- 1 option ---------------------------------------------------------------------------------------------------

let frame: HTMLIFrameElement | null = null;

/** Shows whatever the address names: 1 option, or all of them. */
function show(): void {
  const option = OPTIONS.find(({ id }) => `#${id}` === location.hash);
  if (option && !find('#all').hidden) scrolled = scrollY;
  find('#all').hidden = option !== undefined;
  find('#one').hidden = option === undefined;
  if (!option) {
    frame?.remove();
    frame = null;
    scrollTo(0, scrolled);
    return;
  }
  find('#title').textContent = titleOf(option);
  // Each of these links changes 1 half of the option, and keeps the other.
  const links = (choices: readonly { id: string; name: string }[], at: (id: string) => string) => choices.map(({ id, name }) => `<a href="#${at(id)}"${at(id) === option.id ? ' aria-current="true"' : ''}>${name}</a>`).join('');
  find('#shapes').innerHTML = links(SHAPES.map(({ id, short }) => ({ id, name: short })), id => `${id}-${option.wire ? 'wire' : 'solid'}`);
  find('#drawn').innerHTML = links(DRAWN.map(({ id, name }) => ({ id, name: name.replace(' vehicle', '') })), id => `${option.shape.id}-${id}`);
  const address = new URL(`play.html#${option.id}-${shown.level}`, document.baseURI).href;
  if (frame) {
    // The game in the frame only changes the mark, unless the level is different, and this keeps its history out of the page's.
    frame.contentWindow!.location.replace(address);
    return;
  }
  frame = document.createElement('iframe');
  frame.title = 'A level to play';
  frame.src = address;
  find('#stage').append(frame);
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
  const models = vehiclesIn(scene, BOARD);

  const cards = new Map([...all('article')].map(article => {
    const option = OPTIONS.find(({ id }) => id === article.dataset.id)!;
    const marker = new Marker(option, scene);
    marker.show(BOARD, LOOKS);
    const canvas = article.querySelector('canvas')!;
    watcher.observe(canvas);
    return [canvas as HTMLElement, { option, marker, canvas, pen: canvas.getContext('2d')! }];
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
    putOnBoard(models[vehicle], BOARD.vehicles[vehicle], position);
    let casting: number | null = NaN;
    for (const canvas of visible) {
      const board = cards.get(canvas)!;
      // The shadows only have to be drawn again when the vehicle is somewhere else than on the last board, or out of sight.
      const shadow = board.option.wire ? null : position;
      shadowMap.needsUpdate = shadow !== casting;
      casting = shadow;
      board.marker.place(vehicle, position, landing);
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
