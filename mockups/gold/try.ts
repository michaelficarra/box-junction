import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import '../../src/style.css';
import './try.css';
import { type Group, Mesh, type PerspectiveCamera, Scene, Vector3, type WebGLRenderer } from 'three';
import page from '../../index.html?raw';
import { parseBoard } from '../../src/engine/board.ts';
import { boardId } from '../../src/engine/id.ts';
import { LevelClient } from '../../src/levels/client.ts';
import finish from '../../src/render/asphalt-finish.webp';
import stones from '../../src/render/asphalt-stones.webp';
import wear from '../../src/render/asphalt-wear.webp';
import { MAX_TILT } from '../../src/render/camera.ts';
import { COLOURS } from '../../src/render/colours.ts';
import concrete from '../../src/render/concrete.webp';
import { buildVehicle, loadVehicles, VEHICLES } from '../../src/render/models.ts';
import { loadPicture, type Picture } from '../../src/render/scenery.ts';
import { BoardView } from '../../src/ui/board-view.ts';
import { find } from '../../src/ui/dom.ts';
import { Game } from '../../src/ui/game.ts';
import { Gold } from './gold.ts';
import { ALL, describe, type Dial, DIALS, type Levels, STARTS } from './levels.ts';

// The board of the real game, with a cabrio whose gold can be adjusted, beside today's cabrio and an ordinary car.

/** Each place to see the gold: a board, and which part of it is worth a closer look. */
const PLACES = [
  { name: 'Side by side', id: boardId(parseBoard('ooBBooooooooooAAooooooooooCCoooooooo')), zoom: [1.55, 1.85, 2.8], down: [0.445, 0.44, 0.375] },
  { name: 'In a level', id: '5qDlCv3', zoom: [1, 1, 2.4], down: [0.5, 0.5, 0.46] },
];
const VIEWS = [{ name: 'Overhead', tilt: 0 }, { name: 'Tilted', tilt: MAX_TILT }, { name: 'Close up', tilt: MAX_TILT }];
const STEP = 1;

// The game expects the rest of its page to be there, so that is kept out of sight.
const parts = document.createElement('div');
parts.hidden = true;
parts.append(...new DOMParser().parseFromString(page, 'text/html').body.children);
parts.querySelector('script')!.remove();
document.body.append(parts);
const clear = find('.board');
document.body.prepend(find('#board'), clear);
// Whoever wins a game here should still hear of it.
const win = clear.querySelector<HTMLElement>('dialog, #win');
if (win) document.body.append(win);

// The scene and what draws it belong to the game, so they are caught on their way past. The sky has a scene too, but that is made first.
let scene: Scene | undefined;
const { add } = Scene.prototype;
Scene.prototype.add = function (...things) {
  scene = this;
  return add.apply(this, things);
};
const view = new BoardView(find<HTMLCanvasElement>('#board'), clear);
delete (Scene.prototype as Partial<Scene>).add;
let renderer: WebGLRenderer | undefined;
scene!.onBeforeRender = by => { renderer ??= by; };

const game = new Game(view, () => {});
let place = 0;
let look = 1;

/** Puts the board in the part of the window that the choices leave free, enlarged around the part that matters. */
function arrange(): void {
  const panel = find('aside').getBoundingClientRect();
  const above = innerWidth / innerHeight <= 6 / 5;
  const down = PLACES[place].down[look];
  // Below the panel there is less height for the 3 cars.
  const zoom = PLACES[place].zoom[look] * (above && place === 0 ? 0.86 : 1);
  const [left, top] = above ? [0, panel.bottom] : [panel.right, 0];
  const [width, height] = [innerWidth - left, innerHeight - top];
  Object.assign(clear.style, {
    left: `${left + width * (1 - zoom) / 2}px`, top: `${top + height / 2 - height * zoom * down}px`, width: `${width * zoom}px`, height: `${height * zoom}px`,
  });
}
addEventListener('resize', arrange);
new ResizeObserver(arrange).observe(find('aside'));

/** Adds 1 of a group of choices, and returns its button. */
function choice(group: string, name: string, act: () => void): HTMLInputElement {
  const [label, input] = [document.createElement('label'), document.createElement('input')];
  Object.assign(input, { type: 'radio', name: group });
  input.addEventListener('change', act);
  label.append(input, name);
  find(`#gold-${group}`).append(label);
  return input;
}
const views = VIEWS.map(({ name, tilt }, i) => choice('views', name, () => {
  look = i;
  arrange();
  view.look(tilt, 0);
}));
views[look].checked = true;
const places = PLACES.map(({ name }, i) => choice('places', name, () => {
  place = i;
  arrange();
  open();
}));
places[place].checked = true;

// --- The settings, which are kept for the next visit ---

const KEPT = 'box-junction-gold';
interface Settings { levels: Levels; start: string; car: number; colour: number }

/** Finds the settings of the last visit, if they are there and whole. */
function kept(): Settings | undefined {
  try {
    const { levels, start, car, colour } = JSON.parse(localStorage.getItem(KEPT)!) as Settings;
    const whole = ALL.every(id => levels[id] >= 0 && levels[id] <= 100) && STARTS.some(({ name }) => name === start) && VEHICLES.car[car] && COLOURS[colour];
    return whole ? { levels, start, car, colour } : undefined;
  } catch {
    return undefined;
  }
}
let settings: Settings = kept() ?? { levels: STARTS[0].levels, start: STARTS[0].name, car: 0, colour: 0 };
/** Settings to go back to, with the latest at the end. */
const past: Settings[] = [];
let comparing = false;
/** Whether a slider is being dragged. */
let dragging = false;

/** Changes the settings. A drag is many changes, but is undone as 1. */
function change(next: Partial<Settings>): void {
  if (!dragging) past.push(settings);
  settings = { ...settings, ...next };
  comparing = false;
  show();
}
// Browsers only report a change if a slider ends up somewhere new, so letting go of it has to end a drag too.
for (const end of ['change', 'pointerup', 'pointercancel', 'keyup']) addEventListener(end, () => { dragging = false; });

// --- The panel ---

const starts = STARTS.map(({ name, levels }) => ({ name, input: choice('starts', name, () => change({ levels, start: name })) }));
const controls = DIALS.flatMap(({ title, dials }) => {
  const box = document.createElement('div');
  box.innerHTML = `<h2>${title}</h2>`;
  find('#gold-levels').append(box);
  return dials.map(({ id, name, about }) => {
    const row = document.createElement('section');
    row.innerHTML = `
      <button aria-expanded="false" title="${about}">${name}</button>
      <input type="range" min="0" max="100" step="${STEP}" aria-label="${name}">
      <output></output>
      <p hidden>${about}</p>`;
    box.append(row);
    const [button, input, explained] = [find('button', row), find<HTMLInputElement>('input', row), find('p', row)];
    input.addEventListener('input', () => {
      change({ levels: { ...settings.levels, [id as Dial]: input.valueAsNumber } });
      dragging = true;
    });
    button.addEventListener('click', () => {
      explained.hidden = !explained.hidden;
      button.ariaExpanded = String(!explained.hidden);
    });
    return { id, input, amount: find('output', row) };
  });
});
const [car, colour] = [find<HTMLSelectElement>('#gold-car'), find<HTMLSelectElement>('#gold-colour')];
car.append(...VEHICLES.car.map(({ name }) => new Option(name[0].toUpperCase() + name.slice(1))));
colour.append(...COLOURS.map(([name]) => new Option(name)));
car.addEventListener('change', () => { change({ car: car.selectedIndex }); dress(); });
colour.addEventListener('change', () => { change({ colour: colour.selectedIndex }); dress(); });
find('#gold-back').addEventListener('click', () => {
  settings = past.pop() ?? settings;
  comparing = false;
  dress();
  show();
});
find('#gold-compare').addEventListener('click', () => {
  comparing = !comparing;
  show();
});
find('#gold-share').addEventListener('click', async () => {
  const same = STARTS.some(({ name, levels }) => name === settings.start && ALL.every(id => levels[id] === settings.levels[id]));
  const text = describe(settings.levels, `${same ? '' : 'adjusted from '}${settings.start}`);
  const box = find<HTMLTextAreaElement>('#gold-text');
  box.value = text;
  try {
    await navigator.clipboard.writeText(text);
    box.hidden = true;
    find('#gold-copied').textContent = 'Copied. Paste it into your chat with Claude.';
  } catch {
    // Some browsers refuse, and then the text can still be copied by hand.
    box.hidden = false;
    box.focus();
    box.select();
    find('#gold-copied').textContent = 'Your browser would not copy this, so copy it from here:';
  }
});

/** Brings the panel and the gold up to date with the settings. */
function show(): void {
  for (const { id, input, amount } of controls) amount.textContent = `${input.valueAsNumber = settings.levels[id]}%`;
  const start = STARTS.find(({ name }) => name === settings.start)!;
  const same = ALL.every(id => start.levels[id] === settings.levels[id]);
  for (const { name, input } of starts) input.checked = same && name === settings.start;
  find('#gold-about').textContent = same ? start.about : `Your own, which began as ${settings.start}.`;
  [car.selectedIndex, colour.selectedIndex] = [settings.car, settings.colour];
  find('#gold-beside').hidden = place !== 0;
  find('#gold-drive').hidden = place !== 0;
  find<HTMLButtonElement>('#gold-back').disabled = !past.length;
  find('#gold-compare').ariaPressed = String(comparing);
  find('#gold-copied').textContent = '';
  find('#gold-text').hidden = true;
  try { localStorage.setItem(KEPT, JSON.stringify(settings)); } catch { /* The settings then only last as long as the page. */ }
  stale = true;
  paint();
}

// --- The board ---

let gold: Gold | undefined;
let models: Group | undefined;
/** The cabrio with the adjustable gold, and its painted part, with today's gold on it as well. */
let mine: { cabrio: Group; paint: Mesh; today: Mesh['material'] } | undefined;
/** The vehicles that have a name on the road beside them. */
let named: { vehicle: Group; label: HTMLElement }[] = [];
/** Whether the settings have changed since the reflections were worked out, and where every vehicle was at the time. */
let stale = true;
let stood = '';

let waiting = false;
/** Draws the board, once for each frame at most. */
function paint(): void {
  if (waiting) return;
  waiting = true;
  requestAnimationFrame(() => {
    waiting = false;
    view.look(view.tilt, view.turn);
  });
}

/** Gives the vehicles of the board that is open the looks that they have here, rather than those of a level. */
function dress(): void {
  if (!models || !gold || !game.level) return;
  const { vehicles } = game.level.start;
  const groups = models.children.slice(-vehicles.length) as Group[];
  named = [];
  find('#gold-names').replaceChildren();
  if (place === 0) {
    const looks = [
      { row: 2, model: buildVehicle('cabrio', 0, null), name: 'Yours' }, { row: 0, model: buildVehicle('cabrio', 0, null), name: 'Today' },
      { row: 4, model: buildVehicle('car', settings.car, settings.colour), name: `${COLOURS[settings.colour][0]} ${VEHICLES.car[settings.car].name}` },
    ];
    for (const { row, model, name } of looks) {
      const vehicle = groups[vehicles.findIndex(({ line }) => line === row)];
      vehicle.clear().add(...model.children);
      // They all face the same way, so that the light falls on them alike.
      vehicle.rotation.y = 0;
      const label = document.createElement('span');
      label.textContent = name;
      find('#gold-names').append(label);
      named.push({ vehicle, label });
    }
  }
  const cabrio = groups[vehicles.findIndex(({ kind }) => kind === 'cabrio')];
  const paintwork = cabrio.children.find((part): part is Mesh => part instanceof Mesh && part.name === 'paint')!;
  mine = { cabrio, paint: paintwork, today: paintwork.material };
  [stale, stood] = [true, ''];
  paint();
}

/** Moves the names to the ends of their vehicles that are the furthest to the left, or to the top. */
function putNames(camera: PerspectiveCamera): void {
  const canvas = view.canvas.getBoundingClientRect();
  const onScreen = (x: number, z: number) => {
    const { x: across, y: up } = new Vector3(x, 0, z).project(camera);
    return { x: (across + 1) / 2 * canvas.width, y: (1 - up) / 2 * canvas.height };
  };
  for (const { vehicle: { position: { x, z } }, label } of named) {
    const ends = [onScreen(x - 1, z), onScreen(x + 1, z)];
    const [near, far] = ends[0].x + ends[0].y * 0.2 <= ends[1].x + ends[1].y * 0.2 ? ends : ends.toReversed();
    const [dx, dy] = [near.x - far.x, near.y - far.y];
    const length = Math.hypot(dx, dy);
    label.style.transform = `translate(${near.x}px, ${near.y}px) translate(${(dx / length - 1) * 50}%, ${(dy / length - 1) * 50}%)`;
  }
}

let looking = false;
scene!.onBeforeRender = (by, _scene, camera) => {
  renderer ??= by;
  // Looking at the surroundings draws the scene too.
  if (looking || !gold || !mine) return;
  mine.paint.material = comparing ? mine.today : gold.material;
  putNames(camera as PerspectiveCamera);
  if (comparing) {
    for (const star of gold.stars) star.visible = false;
    return;
  }
  const stands = models!.children.map(({ position: { x, z } }) => `${x.toFixed(3)} ${z.toFixed(3)}`).join();
  const moved = stands !== stood && settings.levels.around > 0;
  if (stale) gold.set(settings.levels);
  if (stale || moved) {
    if (settings.levels.around) {
      looking = true;
      gold.look(scene!, mine.cabrio, gold.stars);
      looking = false;
    }
    gold.reflect();
  }
  // What it saw had the shadows of the frame before, so it looks once more when everything has come to rest.
  [stale, stood] = [moved && !driving, stands];
  if (stale) paint();
  gold.twinkle(mine.paint, camera as PerspectiveCamera);
};

// Driving shows how the highlights slide over each vehicle.
let driving = 0;
function drive(on: boolean): void {
  cancelAnimationFrame(driving);
  driving = 0;
  find('#gold-drive').ariaPressed = String(on);
  if (!on) {
    if (game.level) void view.glide(game.positions, 200);
    return;
  }
  const began = performance.now();
  const step = (now: number) => {
    driving = requestAnimationFrame(step);
    view.place(game.positions.map(position => position - Math.sin((now - began) / 1400) * (look === 2 ? 0.8 : 1.3)));
  };
  driving = requestAnimationFrame(step);
}
find('#gold-drive').addEventListener('click', () => drive(!driving));
view.canvas.addEventListener('pointerdown', () => { if (driving) drive(false); }, { capture: true });

const levels = new LevelClient();
/** Opens the board of the place that was chosen. */
async function open(): Promise<void> {
  drive(false);
  const wanted = place;
  const level = await levels.open(PLACES[wanted].id);
  if (wanted !== place || typeof level === 'string') return;
  game.open(level);
  dress();
  show();
}

show();
arrange();
view.look(VIEWS[look].tilt, 0);

const download = async (path: string) => (await fetch(new URL(path, document.baseURI))).blob();
const pictures: Record<Picture, string> = { concrete, stones, wear, finish };
await Promise.all([
  loadVehicles(async path => new Uint8Array(await (await download(`${import.meta.env.BASE_URL}${path}`)).arrayBuffer())),
  ...(Object.entries(pictures) as [Picture, string][]).map(([name, path]) => loadPicture(name, () => download(path))),
]);
await open();
// The road and the cones are drawn by now, so the renderer is known.
models = scene!.children.filter((child): child is Group => (child as Group).isGroup)[1];
gold = new Gold(renderer!);
scene!.add(...gold.stars);
dress();
// These are for the script that checks this page.
Object.assign(window, { view, gold, STARTS, DIALS, game, use: (levels: Partial<Levels>) => { settings = { ...settings, levels: { ...settings.levels, ...levels } }; show(); } });
requestAnimationFrame(() => requestAnimationFrame(() => { document.body.dataset.ready = ''; }));
