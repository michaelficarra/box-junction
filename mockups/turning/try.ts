import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import '../../src/style.css';
import './try.css';
import page from '../../index.html?raw';
import { LevelClient } from '../../src/levels/client.ts';
import { loadVehicles } from '../../src/render/models.ts';
import { BoardView } from '../../src/ui/board-view.ts';
import { find } from '../../src/ui/dom.ts';
import { Game } from '../../src/ui/game.ts';
import { takeOver } from './drags.ts';
import { SCHEMES } from './schemes.ts';

// The board of the real game, with a choice of what dragging the road does. The address names the scheme, as in `#wheel`.

const LEVEL = '5qDlCv3';

// The game expects the rest of its page to be there, so that is kept out of sight.
const parts = document.createElement('div');
parts.hidden = true;
parts.append(...new DOMParser().parseFromString(page, 'text/html').body.children);
parts.querySelector('script')!.remove();
document.body.append(parts);
document.body.prepend(find('#board'), find('.board'));

const chosen = () => SCHEMES.find(({ id }) => id === location.hash.slice(1)) ?? SCHEMES.at(-1)!;
const buttons = SCHEMES.map(({ id, name }, i) => {
  const button = document.createElement('button');
  button.type = 'button';
  const [number, label] = [document.createElement('b'), document.createElement('span')];
  [number.textContent, label.textContent] = [`${i + 1}`, name];
  button.append(number, label);
  button.addEventListener('click', () => { location.hash = id; });
  return button;
});
find('#schemes').append(...buttons);
function describe(): void {
  const scheme = chosen();
  SCHEMES.forEach((each, i) => buttons[i].setAttribute('aria-pressed', `${each === scheme}`));
  find('#name').textContent = `${SCHEMES.indexOf(scheme) + 1}. ${scheme.name}`;
  find('#how').textContent = scheme.how;
}
describe();
addEventListener('hashchange', describe);
addEventListener('keydown', event => {
  if (!event.ctrlKey && !event.metaKey && !event.altKey && SCHEMES[Number(event.key) - 1]) location.hash = SCHEMES[Number(event.key) - 1].id;
});

const view = new BoardView(find<HTMLCanvasElement>('#board'), find('.board'));
const game = new Game(view, () => {});
find('#overhead').addEventListener('click', takeOver(view, game, chosen));
// This lets a script check where each drag leaves the view.
Object.assign(window, { view });

const models = loadVehicles(async path => new Uint8Array(await (await fetch(new URL(`${import.meta.env.BASE_URL}${path}`, document.baseURI))).arrayBuffer()));
const opened = await new LevelClient().open(LEVEL);
await models;
if (typeof opened !== 'string') game.open(opened);
document.body.dataset.ready = '';
