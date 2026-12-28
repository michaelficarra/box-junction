import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import '../../src/style.css';
import './try.css';
import { type Group, Mesh, Scene, type WebGLRenderer } from 'three';
import page from '../../index.html?raw';
import { LevelClient } from '../../src/levels/client.ts';
import { MAX_TILT } from '../../src/render/camera.ts';
import concrete from '../../src/render/concrete.webp';
import { loadVehicles } from '../../src/render/models.ts';
import { loadConcrete } from '../../src/render/scenery.ts';
import { BoardView } from '../../src/ui/board-view.ts';
import { find } from '../../src/ui/dom.ts';
import { Game } from '../../src/ui/game.ts';
import { Painter } from './painter.ts';
import { ALL, BASES, describe, type Dial, DIALS, type Levels, type Settings, STARTS, STEADY } from './wear.ts';

// The board of the real game, with a choice of asphalt and a slider for each type of wear on it.

const LEVEL = '5qDlCv3';
/** Each way to look at the board: how far it tilts and turns, how much it is enlarged, and how far down it the middle of the view is. */
const VIEWS = [
  { name: 'Overhead', tilt: 0, turn: 0, zoom: 1, down: 0.5 },
  { name: 'Tilted', tilt: MAX_TILT, turn: 0, zoom: 1, down: 0.5 },
  { name: 'Close up', tilt: MAX_TILT, turn: 0, zoom: 2.3, down: 0.66 },
];
const STEP = 5;
/** How much there is of a type of wear that is shown alone before it has been given an amount. */
const SAMPLE = 60;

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
let looking = VIEWS[1];

/** Puts the board in the part of the window that the choices leave free, enlarged around the middle of that part. */
function arrange(): void {
  const { zoom, down } = looking;
  const panel = find('aside').getBoundingClientRect();
  const above = innerWidth / innerHeight <= 6 / 5;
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
  find(`#wear-${group}`).append(label);
  return input;
}
const views = VIEWS.map(each => choice('views', each.name, () => {
  looking = each;
  arrange();
  view.look(each.tilt, each.turn);
}));
views[1].checked = true;

// --- The settings, which are kept for the next visit ---

const KEPT = 'box-junction-asphalt';

/** Finds the settings of the last visit, if they are there and whole. */
function kept(): Settings | undefined {
  try {
    const { base, levels, shuffle } = JSON.parse(localStorage.getItem(KEPT)!) as Settings;
    const whole = ALL.every(id => levels[id] >= 0 && levels[id] <= 100) && BASES.some(({ id }) => id === base) && Number.isInteger(shuffle);
    return whole ? { base, levels, shuffle } : undefined;
  } catch {
    return undefined;
  }
}

/** The settings of a start, without its name. */
const begin = (index: number) => ({ base: STARTS[index].base, levels: STARTS[index].levels });

let settings: Settings = kept() ?? { ...begin(0), shuffle: 1 };
/** Settings to go back to, with the latest at the end. */
const past: Settings[] = [];
/** The type of wear that is shown without the others. */
let alone: Dial | undefined;
let comparing = false;
let empty = false;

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
for (const end of ['change', 'pointerup', 'pointercancel', 'keyup']) {
  addEventListener(end, () => {
    if (!dragging) return;
    dragging = false;
    paint();
  });
}

// --- The panel ---

const bases = BASES.map(({ id, name }) => ({ id, input: choice('bases', name, () => change({ base: id })) }));
const controls = DIALS.flatMap(({ title, dials }) => {
  const box = document.createElement('div');
  box.innerHTML = `<h2>${title}</h2>`;
  find('#wear-types').append(box);
  return dials.map(({ id, name, about }) => {
    const row = document.createElement('section');
    // Only wear can be shown alone. The rest is always there.
    const steady = STEADY.includes(id);
    row.innerHTML = `
      ${steady ? `<b title="${about}">${name}</b>` : `<button aria-pressed="false" title="${about}">${name}</button>`}
      <input type="range" min="0" max="100" step="${STEP}" aria-label="${name}">
      <output></output>
      <p hidden>${about}</p>`;
    box.append(row);
    const input = find<HTMLInputElement>('input', row);
    input.addEventListener('input', () => {
      change({ levels: { ...settings.levels, [id]: input.valueAsNumber } });
      dragging = true;
    });
    const button = row.querySelector('button');
    button?.addEventListener('click', () => {
      alone = alone === id ? undefined : id;
      comparing = false;
      show();
    });
    return { id, row, button, input, amount: find('output', row), about: find('p', row) };
  });
});
const start = find<HTMLSelectElement>('#wear-start');
start.append(...STARTS.map(({ name }) => new Option(name)), new Option('Your own', undefined, false, false));
start.options[STARTS.length].disabled = true;
start.addEventListener('change', () => change(begin(start.selectedIndex)));
find('#wear-shuffle').addEventListener('click', () => change({ shuffle: settings.shuffle + 1 }));
find('#wear-back').addEventListener('click', () => {
  settings = past.pop() ?? settings;
  comparing = false;
  show();
});
find('#wear-compare').addEventListener('click', () => {
  comparing = !comparing;
  show();
});
find('#wear-empty').addEventListener('click', () => {
  empty = !empty;
  show();
});
find('#wear-share').addEventListener('click', async () => {
  const text = describe(settings);
  const box = find<HTMLTextAreaElement>('#wear-text');
  box.value = text;
  try {
    await navigator.clipboard.writeText(text);
    box.hidden = true;
    find('#wear-copied').textContent = 'Copied. Paste it into your chat with Claude.';
  } catch {
    // Some browsers refuse, and then the text can still be copied by hand.
    box.hidden = false;
    box.focus();
    box.select();
    find('#wear-copied').textContent = 'Your browser would not copy this, so copy it from here:';
  }
});

/** The settings with only 1 type of wear, if that is what is shown. */
function seen(): Settings {
  if (!alone) return settings;
  const { levels } = settings;
  const others = Object.fromEntries(ALL.map(id => [id, STEADY.includes(id) ? levels[id] : id === alone ? levels[id] || SAMPLE : 0]));
  return { ...settings, levels: others as unknown as Levels };
}

/** Brings the panel and the road up to date with the settings. */
function show(): void {
  for (const { id, row, button, input, amount, about } of controls) {
    const level = input.valueAsNumber = settings.levels[id];
    amount.textContent = `${level}%`;
    row.classList.toggle('none', level === 0);
    if (button) button.ariaPressed = String(alone === id);
    about.hidden = alone !== id;
    if (alone === id) about.textContent = DIALS.flatMap(({ dials }) => dials).find(dial => dial.id === id)!.about + (level ? '' : ` There is none yet, so this shows it at ${SAMPLE}%.`);
  }
  for (const { id, input } of bases) input.checked = settings.base === id;
  find('#wear-base').textContent = BASES.find(({ id }) => id === settings.base)!.about;
  const same = STARTS.findIndex(({ base, levels }) => base === settings.base && ALL.every(id => levels[id] === settings.levels[id]));
  start.selectedIndex = same < 0 ? STARTS.length : same;
  find<HTMLButtonElement>('#wear-back').disabled = !past.length;
  find('#wear-compare').ariaPressed = String(comparing);
  find('#wear-empty').ariaPressed = String(empty);
  find('#wear-copied').textContent = '';
  find('#wear-text').hidden = true;
  try { localStorage.setItem(KEPT, JSON.stringify(settings)); } catch { /* The settings then only last as long as the page. */ }
  paint();
}

let painter: Painter | undefined;
/** This has less detail, so it is fast enough to keep up with a drag. */
let sketcher: Painter | undefined;
let waiting = false;
let models: Group | undefined;
/** Paints the road, once for each frame at most. */
function paint(): void {
  if (waiting) return;
  waiting = true;
  requestAnimationFrame(() => {
    waiting = false;
    if (!painter || !sketcher || !models) return;
    models.visible = !empty;
    (dragging ? sketcher : painter).paint(comparing ? null : seen());
    view.look(view.tilt, view.turn);
  });
}
show();
arrange();
view.look(looking.tilt, 0);

const download = async (path: string) => (await fetch(new URL(path, document.baseURI))).blob();
const parked = loadVehicles(async path => new Uint8Array(await (await download(`${import.meta.env.BASE_URL}${path}`)).arrayBuffer()));
const [opened] = await Promise.all([new LevelClient().open(LEVEL), parked, loadConcrete(() => download(concrete))]);
if (typeof opened !== 'string') game.open(opened);
const { children } = scene!;
// The road and the paint on it are the only parts of the scene itself that a shadow can fall on.
const road = children.filter((child): child is Mesh => child instanceof Mesh && child.receiveShadow);
models = children.filter((child): child is Group => (child as Group).isGroup)[1];
// A phone shows the board so small that more detail than this would only slow it down.
const small = Math.min(innerWidth, innerHeight) < 600;
painter = new Painter(renderer!, road, small ? { stones: 1024, sheet: 2048 } : { stones: 2048, sheet: 3072 });
sketcher = new Painter(renderer!, road, small ? { stones: 1024, sheet: 1024 } : { stones: 2048, sheet: 1536 });
// These are for the script that checks this page.
Object.assign(window, { view, painter, STARTS, BASES, DIALS });
paint();
requestAnimationFrame(() => { document.body.dataset.ready = ''; });
