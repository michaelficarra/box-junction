import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import '../../src/style.css';
import './play.css';
import page from '../../index.html?raw';
import type { Board } from '../../src/engine/board.ts';
import { LevelClient } from '../../src/levels/client.ts';
import type { Look } from '../../src/render/appearance.ts';
import { loadVehicles } from '../../src/render/models.ts';
import { BoardView } from '../../src/ui/board-view.ts';
import { find } from '../../src/ui/dom.ts';
import { Game } from '../../src/ui/game.ts';
import { capture, Marker } from './marker.ts';
import { OPTIONS } from './marks.ts';

// The board of the real game, and nothing else, with another way to show where a vehicle would land. The address names the
// option and the level, as in `#rim-wire-2`. A different option takes over at once, without starting the level again.

const LEVELS = ['5qDlCv3', 'VVmw6QW', 'W8YcMcC'];
const asked = () => {
  const [, id, level] = /^#(.*)-(\d+)$/.exec(location.hash) ?? ['', '', '0'];
  return { option: OPTIONS.find(option => option.id === id) ?? OPTIONS[0], level: Number(level) % LEVELS.length };
};
const { level } = asked();

/** The game's board, with an option's mark in place of its own. */
class MockView extends BoardView {
  #marker: Marker | null = null;
  #level: [Board, readonly Look[]] | null = null;

  use(marker: Marker): void {
    this.#marker?.hide();
    this.#marker = marker;
    if (this.#level) marker.show(...this.#level);
  }

  override show(board: Board, looks: readonly Look[]): void {
    this.#level = [board, looks];
    this.#marker!.show(board, looks);
    super.show(board, looks);
  }

  override place(positions: readonly number[], landing: { vehicle: number; position: number } | null = null): void {
    if (landing) this.#marker!.place(landing.vehicle, positions[landing.vehicle], landing.position);
    else this.#marker?.hide();
    super.place(positions);
  }
}

// The game expects the rest of its page to be there, so that is kept out of sight.
const parts = document.createElement('div');
parts.hidden = true;
parts.append(...new DOMParser().parseFromString(page, 'text/html').body.children);
parts.querySelector('script')!.remove();
document.body.prepend(parts);
document.body.append(find('#board'), find('.board'));

const { made: view, scene } = capture(() => new MockView(find<HTMLCanvasElement>('#board'), find('.board')));
const game = new Game(view);
view.use(new Marker(asked().option, scene));
addEventListener('hashchange', () => {
  if (asked().level === level) view.use(new Marker(asked().option, scene));
  else location.reload();
});
const models = loadVehicles(async path => new Uint8Array(await (await fetch(new URL(`${import.meta.env.BASE_URL}${path}`, document.baseURI))).arrayBuffer()));
const opened = await new LevelClient().open(LEVELS[level]);
await models;
if (typeof opened !== 'string') game.open(opened);
document.body.dataset.ready = '';
