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
import { FINISHES } from './finishes.ts';
import { Painter } from './painter.ts';

// The board of the real game, with a choice of finishes for its barriers. The address names the finish, as in `#rust`.

const LEVEL = '5qDlCv3';
/** Each way to look at the board: how far it tilts and turns, how much it is enlarged, and how far down it the middle of the view is. */
const VIEWS = [
  { name: 'Overhead', tilt: 0, turn: 0, zoom: 1, down: 0.5 },
  { name: 'Tilted', tilt: MAX_TILT, turn: 0, zoom: 1, down: 0.5 },
  { name: 'Close up', tilt: MAX_TILT, turn: 0.5, zoom: 2.1, down: 0.81 },
];
const NOW = { id: 'now', name: 'As it is now', about: 'The barriers in the game today, to compare the others with.' };
const CHOICES = [NOW, ...FINISHES];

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

/** Adds a choice to a group, and returns its button. */
function choice(group: string, label: (string | HTMLElement)[], act: () => void): HTMLInputElement {
  const [outer, input] = [document.createElement('label'), document.createElement('input')];
  Object.assign(input, { type: 'radio', name: group });
  input.addEventListener('change', act);
  outer.append(input, ...label);
  find(`#${group}`).append(outer);
  return input;
}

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
const views = VIEWS.map(each => choice('views', [each.name], () => {
  looking = each;
  arrange();
  view.look(each.tilt, each.turn);
}));
views[1].checked = true;

const strength = find<HTMLInputElement>('#strength');
let painter: Painter | undefined;
let waiting = false;
/** Paints the chosen finish, once for each frame at most. */
function paint(): void {
  const found = CHOICES.findIndex(({ id }) => id === location.hash.slice(1));
  const index = found < 0 ? CHOICES.length - 1 : found;
  const { name, about } = CHOICES[index];
  buttons[index].checked = true;
  find('#name').textContent = `${index}. ${name}`;
  find('#how').textContent = about;
  find('#percent').textContent = `${strength.value}%`;
  strength.disabled = index === 0;
  if (waiting) return;
  waiting = true;
  requestAnimationFrame(() => {
    waiting = false;
    painter?.paint(FINISHES[index - 1] ?? null, Number(strength.value) / 100);
    view.look(view.tilt, view.turn);
  });
}
const buttons = CHOICES.map(({ id, name }, i) => {
  const [number, label] = [document.createElement('b'), document.createElement('span')];
  [number.textContent, label.textContent] = [`${i}`, name];
  return choice('finishes', [number, label], () => { location.hash = id; });
});
addEventListener('hashchange', paint);
strength.addEventListener('input', paint);
paint();
arrange();
view.look(looking.tilt, 0);

const models = loadVehicles(async path => new Uint8Array(await (await fetch(new URL(`${import.meta.env.BASE_URL}${path}`, document.baseURI))).arrayBuffer()));
const [opened] = await Promise.all([new LevelClient().open(LEVEL), models, document.fonts.load('800 122px "Barlow Condensed"')]);
if (typeof opened !== 'string') game.open(opened);
const barriers = scene!.children.find(({ children }) => children[0]?.children.some(({ name }) => name === 'steel')) as Group;
// A phone shows the board so small that more detail than this would only slow it down.
painter = new Painter(renderer!, barriers, Math.min(innerWidth, innerHeight) < 600 ? 200 : 320);
// This lets a script take the same picture of every finish.
Object.assign(window, { view, painter, FINISHES });
paint();
requestAnimationFrame(() => { document.body.dataset.ready = ''; });
