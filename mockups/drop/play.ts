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
import type { Controls } from '../../src/ui/board-input.ts';
import { BoardView } from '../../src/ui/board-view.ts';
import { find } from '../../src/ui/dom.ts';
import { Game } from '../../src/ui/game.ts';
import { capture, jump, Marker } from './marker.ts';
import { GROUPS, NOW } from './marks.ts';

// The board of the real game, and nothing else, with another way to show where a vehicle would land. The address names the
// option and the level, as in `#ghost-2`.

const LEVELS = ['5qDlCv3', 'VVmw6QW', 'W8YcMcC'];
const [, id, level] = /^#(.*)-(\d+)$/.exec(location.hash) ?? ['', '', '0'];
const option = GROUPS.flatMap(({ options }) => options).find(option => option.id === id) ?? NOW;
addEventListener('hashchange', () => location.reload());

/** The game's board, with the option's mark in place of its own. */
class MockView extends BoardView {
  #marker: Marker | null = null;
  #controls: Controls | null = null;
  #drag: { vehicle: number; position: number; landing: number; shown: number; before: number } | null = null;

  use(marker: Marker, controls: Controls): void {
    [this.#marker, this.#controls] = [marker, controls];
  }

  override show(board: Board, looks: readonly Look[]): void {
    this.#marker!.show(board, looks);
    super.show(board, looks);
  }

  override place(positions: readonly number[]): void {
    this.#drag = null;
    this.#marker?.hide();
    super.place(positions);
  }

  override drag(vehicle: number, position: number, landing: number): void {
    if (this.#drag) Object.assign(this.#drag, { position, landing });
    else {
      this.#drag = { vehicle, position, landing, shown: landing, before: performance.now() };
      this.#follow(this.#drag.before);
    }
  }

  /** Draws the drag for as long as it lasts, because some of the marks move by themselves. */
  #follow(now: number): void {
    const drag = this.#drag;
    if (!drag) return;
    const { vehicle, position, landing } = drag;
    drag.shown = jump(drag.shown, landing, Math.max(0, now - drag.before) / 1000);
    drag.before = now;
    this.#marker!.place(vehicle, position, landing, this.#controls!.range(vehicle), now / 1000);
    super.place(this.#controls!.positions.with(vehicle, option.shows === 'landing' ? drag.shown : position));
    requestAnimationFrame(now => { this.#follow(now); });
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
view.use(new Marker(option, scene), game);
const models = loadVehicles(async path => new Uint8Array(await (await fetch(new URL(`${import.meta.env.BASE_URL}${path}`, document.baseURI))).arrayBuffer()));
const opened = await new LevelClient().open(LEVELS[Number(level) % LEVELS.length]);
await models;
if (typeof opened !== 'string') game.open(opened);
document.body.dataset.ready = '';
