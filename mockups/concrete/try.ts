import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import '../../src/style.css';
import './try.css';
import { type Group, Scene, type WebGLRenderer } from 'three';
import page from '../../index.html?raw';
import { LevelClient } from '../../src/levels/client.ts';
import { MAX_TILT } from '../../src/render/camera.ts';
import { loadVehicles } from '../../src/render/models.ts';
import { BoardView } from '../../src/ui/board-view.ts';
import { find } from '../../src/ui/dom.ts';
import { Game } from '../../src/ui/game.ts';
import { Painter } from './painter.ts';
import { deal, describe, NONE, type Settings, STARTS, TYPES, type Wear } from './wear.ts';

// The board of the real game, with a range for each type of wear on its barriers.

const LEVEL = '5qDlCv3';
/** Each way to look at the board: how far it tilts and turns, how much it is enlarged, and how far down it the middle of the view is. */
const VIEWS = [
  { name: 'Overhead', tilt: 0, turn: 0, zoom: 1, down: 0.5 },
  { name: 'Tilted', tilt: MAX_TILT, turn: 0, zoom: 1, down: 0.5 },
  { name: 'Close up', tilt: MAX_TILT, turn: 0.5, zoom: 2.1, down: 0.81 },
];
/** The amounts that a handle can stand at are this far apart. */
const STEP = 5;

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

const KEPT = 'box-junction-barrier-wear';

/** Finds the settings of the last visit, if they are there and whole. */
function kept(): Settings | undefined {
  try {
    const { ranges, spread, shuffle } = JSON.parse(localStorage.getItem(KEPT)!) as Settings;
    const whole = TYPES.flat().every(({ id }) => ranges[id].length === 2 && ranges[id].every(end => end >= 0 && end <= 100) && ranges[id][0] <= ranges[id][1]);
    return whole && ['even', 'low'].includes(spread) && Number.isInteger(shuffle) ? { ranges, spread, shuffle } : undefined;
  } catch {
    return undefined;
  }
}

/** The settings of a start, without its name. */
const begin = (index: number) => ({ ranges: STARTS[index].ranges, spread: STARTS[index].spread });

let settings: Settings = kept() ?? { ...begin(0), shuffle: 1 };
/** Settings to go back to, with the latest at the end. */
const past: Settings[] = [];
/** The type of wear that is shown without the others. */
let alone: Wear | undefined;
let comparing = false;

/** Whether a handle is being dragged. */
let dragging = false;

/** Changes the settings. A drag is many changes, but is undone as 1. */
function change(next: Partial<Settings>): void {
  if (!dragging) past.push(settings);
  settings = { ...settings, ...next };
  comparing = false;
  show();
}

// Browsers only report a change if a handle ends up somewhere new, so letting go of it has to end a drag too.
for (const end of ['change', 'pointerup', 'pointercancel', 'keyup']) {
  addEventListener(end, () => {
    if (!dragging) return;
    dragging = false;
    paint();
  });
}

// --- The panel ---

const controls = TYPES.map(group => {
  const box = document.createElement('div');
  find('#wear-types').append(box);
  return group.map(({ id, name, about }) => {
    const row = document.createElement('section');
    const slider = (end: string) => `<input type="range" min="0" max="100" step="${STEP}" aria-label="${end} ${name.toLowerCase()}">`;
    row.innerHTML = `
      <button aria-pressed="false">${name}</button>
      <div class="dual" style="--values: ${100 / STEP + 1}">${slider('Least')}${slider('Most')}</div>
      <output></output>
      <p hidden>${about}</p>`;
    box.append(row);
    const [low, high] = row.querySelectorAll('input');
    for (const input of [low, high]) {
      input.addEventListener('input', () => {
        // The ends can meet, but not cross.
        const [from, to] = [low.valueAsNumber, high.valueAsNumber];
        change({ ranges: { ...settings.ranges, [id]: input === low ? [Math.min(from, to), to] : [from, Math.max(from, to)] } });
        dragging = true;
      });
    }
    const button = find('button', row);
    button.addEventListener('click', () => {
      alone = alone === id ? undefined : id;
      comparing = false;
      show();
    });
    return { id, row, button, low, high, range: find('.dual', row), amount: find('output', row), about: find('p', row) };
  });
}).flat();

const spreads = (['low', 'even'] as const).map(spread => ({
  spread, input: choice('spreads', { low: 'Mostly low', even: 'Even' }[spread], () => change({ spread })),
}));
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

/** Brings the panel and the barriers up to date with the settings. */
function show(): void {
  for (const { id, row, button, low, high, range, amount, about } of controls) {
    const [from, to] = settings.ranges[id];
    [low.valueAsNumber, high.valueAsNumber] = [from, to];
    const values = 100 / STEP + 1;
    range.style.setProperty('--from', String(from / STEP / values));
    range.style.setProperty('--to', String((to / STEP + 1) / values));
    amount.textContent = from === to ? `${from}%` : `${from}–${to}%`;
    row.classList.toggle('none', to === 0);
    button.ariaPressed = String(alone === id);
    about.hidden = alone !== id;
  }
  const same = STARTS.findIndex(({ ranges, spread }) => spread === settings.spread && TYPES.flat().every(({ id }) => ranges[id].join() === settings.ranges[id].join()));
  start.selectedIndex = same < 0 ? STARTS.length : same;
  for (const { spread, input } of spreads) input.checked = settings.spread === spread;
  find<HTMLButtonElement>('#wear-back').disabled = !past.length;
  find('#wear-compare').ariaPressed = String(comparing);
  find('#wear-copied').textContent = '';
  find('#wear-text').hidden = true;
  try { localStorage.setItem(KEPT, JSON.stringify(settings)); } catch { /* The settings then only last as long as the page. */ }
  paint();
}

let painter: Painter | undefined;
/** This has half the detail, so it is fast enough to keep up with a drag. */
let sketcher: Painter | undefined;
let waiting = false;
/** Paints the barriers, once for each frame at most. */
function paint(): void {
  if (waiting) return;
  waiting = true;
  requestAnimationFrame(() => {
    waiting = false;
    if (!painter || !sketcher) return;
    // A type that is shown alone still needs concrete to be on, so the shade stays as it is.
    const { ranges } = settings;
    const seen = alone ? { ...NONE, shade: ranges.shade, [alone]: ranges[alone] } : ranges;
    (dragging ? sketcher : painter).paint(comparing ? null : deal({ ...settings, ranges: seen }, painter.count));
    view.look(view.tilt, view.turn);
  });
}
show();
arrange();
view.look(looking.tilt, 0);

const models = loadVehicles(async path => new Uint8Array(await (await fetch(new URL(`${import.meta.env.BASE_URL}${path}`, document.baseURI))).arrayBuffer()));
const [opened] = await Promise.all([new LevelClient().open(LEVEL), models, document.fonts.load('800 122px "Barlow Condensed"')]);
if (typeof opened !== 'string') game.open(opened);
const barriers = scene!.children.find(({ children }) => children[0]?.children.some(({ name }) => name === 'steel')) as Group;
// A phone shows the board so small that more detail than this would only slow it down.
const detail = Math.min(innerWidth, innerHeight) < 600 ? 200 : 320;
[painter, sketcher] = [detail, detail / 2].map(each => new Painter(renderer!, barriers, each));
// These are for the script that checks this page.
Object.assign(window, { view, painter, deal, STARTS });
paint();
requestAnimationFrame(() => { document.body.dataset.ready = ''; });
