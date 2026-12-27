import type { Vehicle } from '../engine/board.ts';
import { Play, shownPosition, shownPositions } from '../game/play.ts';
import { describeChoice, describeMove, movesText } from '../game/words.ts';
import type { Level } from '../levels/library.ts';
import { dress, type Look } from '../render/appearance.ts';
import { listenToBoard, type Controls } from './board-input.ts';
import type { BoardView } from './board-view.ts';
import { announce, find } from './dom.ts';
import { Player } from './player.ts';
import { WinMessage } from './win.ts';

/** How long a vehicle takes to settle into its cells, in milliseconds. */
const SETTLE = 160;
/** How long the cabrio takes to drive out, in milliseconds. */
const DRIVE_OUT = 450;
/** How far the view has to tilt before the hint about it has done its job, in radians. */
const TILTED = 0.1;

/** The board and everything beneath it. */
export class Game implements Controls {
  readonly #view: BoardView;
  readonly #player: Player;
  readonly #abandonDrag: () => void;
  readonly #win: WinMessage;
  readonly #undo = find<HTMLButtonElement>('#undo');
  readonly #reset = find<HTMLButtonElement>('#reset');
  readonly #solve = find<HTMLButtonElement>('#solve');
  #level: Level | null = null;
  #play: Play | null = null;
  #looks: readonly Look[] = [];

  constructor(view: BoardView) {
    this.#view = view;
    this.#player = new Player(view, () => this.#closeSolution());
    this.#undo.addEventListener('click', () => { this.#play!.undo(); this.#settle(); announce(`Took back a move. ${movesText(this.#play!.moves)} so far.`); });
    const reset = () => { this.#play!.reset(); this.#settle(); announce('Back to the start.'); };
    this.#reset.addEventListener('click', reset);
    this.#win = new WinMessage(view.canvas, reset);
    this.#solve.addEventListener('click', () => this.#showSolution());
    this.#abandonDrag = listenToBoard(view, this);
    // Only a drag or a key can change the view, so those are the only times to check whether the hint is still needed.
    for (const type of ['pointermove', 'keydown']) view.canvas.addEventListener(type, () => { if (view.tilt > TILTED || view.turn) find('#hint').style.visibility = 'hidden'; });
  }

  get level(): Level | null { return this.#level; }

  /** Starts a level from the beginning. */
  open(level: Level): void {
    this.#abandonDrag();
    this.#player.finish();
    this.#level = level;
    this.#play = new Play(level.start);
    // The end of the ID varies the most from level to level.
    this.#looks = dress(level.start, level.id.charCodeAt(level.id.length - 1));
    this.#view.show(level.start, this.#looks);
    find('#best').textContent = `Best possible: ${level.solution.length}`;
    this.#update();
    announce(`New level. The best possible is ${movesText(level.solution.length)}.`);
  }

  // --- Controls for the board -----------------------------------------------------------------------------------

  get vehicles(): readonly Vehicle[] { return this.#level?.start.vehicles ?? []; }
  get playable(): boolean { return this.#play !== null && !this.#player.open; }
  get positions(): readonly number[] { return shownPositions(this.#play!.board); }

  range(vehicle: number): [low: number, high: number] {
    const [low, high] = this.#play!.range(vehicle);
    return [low, shownPosition(vehicle, high)];
  }

  landing(vehicle: number, at: number): number {
    // Nothing can stop the cabrio once it reaches the exit, so it drives the rest of the way out by itself.
    return shownPosition(vehicle, this.#play!.landing(vehicle, at));
  }

  slide(vehicle: number, at: number): void {
    const play = this.#play!;
    const from = play.board.positions[vehicle];
    play.slide(vehicle, play.landing(vehicle, at));
    const reached = play.board.positions[vehicle];
    this.#settle();
    if (reached === from) return;
    announce(describeMove(this.#looks[vehicle].name, this.vehicles[vehicle], from, reached, this.#view.quarters) + (play.solved ? ` Solved in ${movesText(play.moves)}.` : ''));
  }

  choose(vehicle: number): void {
    const play = this.#play!;
    announce(describeChoice(this.#looks[vehicle].name, this.vehicles[vehicle], play.board.positions[vehicle], play.range(vehicle), this.#view.quarters));
  }

  // --- The page -------------------------------------------------------------------------------------------------

  /** Moves the vehicles to where they belong, and then celebrates if that solved the level. */
  #settle(): void {
    this.#update();
    void this.#view.glide(this.positions, this.#play!.solved ? DRIVE_OUT : SETTLE).then(arrived => { if (arrived) this.#celebrate(); });
  }

  #celebrate(): void {
    if (this.#won) this.#win.show(this.#play!.moves, this.#level!.solution.length);
  }

  /** Whether the player's own game is in view, and is solved. */
  get #won(): boolean { return this.#play!.solved && !this.#player.open; }

  #showSolution(): void {
    this.#view.chosen = null;
    find('#actions').hidden = true;
    this.#player.start(this.#level!, this.#looks);
    this.#update();
  }

  /** Puts the player's own game back. */
  #closeSolution(): void {
    this.#player.finish();
    this.#view.place(this.positions);
    this.#update();
    this.#solve.focus();
    this.#celebrate();
  }

  #update(): void {
    const { moves, solved } = this.#play!;
    find('#moves').textContent = this.#player.open ? 'Solution' : solved ? `Solved in ${movesText(moves)}` : movesText(moves);
    find('#actions').hidden = this.#player.open;
    if (!this.#won) this.#win.hide();
    this.#undo.disabled = this.#reset.disabled = moves === 0;
    this.#solve.disabled = find<HTMLButtonElement>('#copy').disabled = false;
  }
}
