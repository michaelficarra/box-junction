import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import '../../src/style.css';
import './play.css';
import page from '../../index.html?raw';
import { LevelClient } from '../../src/levels/client.ts';
import { COLOURS } from '../../src/render/colours.ts';
import { loadVehicles } from '../../src/render/models.ts';
import { BoardView } from '../../src/ui/board-view.ts';
import { find } from '../../src/ui/dom.ts';
import { Game } from '../../src/ui/game.ts';
import { sequence } from './palette.ts';
import { LEVELS, SCHEMES } from './schemes.ts';

// The board of the real game, and nothing else, with its vehicles in the colours of another scheme. The address names the
// scheme and the level, as in `#nord-2`. Without a scheme that it knows, the vehicles keep the colours that they have today.

const [, id, level] = /^#(.*)-(\d+)$/.exec(location.hash) ?? ['', '', '0'];
const scheme = SCHEMES.find(scheme => scheme.id === id);
if (scheme) (COLOURS as [name: string, hex: string][]).splice(0, COLOURS.length, ...sequence(scheme).map(({ hex }, i): [string, string] => [`Colour ${i + 1}`, hex]));
addEventListener('hashchange', () => location.reload());

// The game expects the rest of its page to be there, so that is kept out of sight.
const parts = document.createElement('div');
parts.hidden = true;
parts.append(...new DOMParser().parseFromString(page, 'text/html').body.children);
parts.querySelector('script')!.remove();
document.body.prepend(parts);
document.body.append(find('#board').closest('.board')!);

const game = new Game(new BoardView(find<HTMLCanvasElement>('#board')));
const models = loadVehicles(async path => new Uint8Array(await (await fetch(new URL(`${import.meta.env.BASE_URL}${path}`, document.baseURI))).arrayBuffer()));
const opened = await new LevelClient().open(LEVELS[Number(level) % LEVELS.length].id);
await models;
if (typeof opened !== 'string') game.open(opened);
document.body.dataset.ready = '';
