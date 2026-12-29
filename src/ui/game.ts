import type { Vehicle } from '../engine/board.ts';
import { writeLink } from '../game/link.ts';
import { Play, shownPosition, shownPositions } from '../game/play.ts';
import { describeChoice, describeMove, difficultyText, movesText } from '../game/words.ts';
import type { Level } from '../levels/library.ts';
import { dressLevel, type Look } from '../render/appearance.ts';
import type { BoardInput, Hands } from './board-input.ts';
import type { BoardView } from './board-view.ts';
import { announce, announceMore, find } from './dom.ts';
import { Player } from './player.ts';
import { slideHands, type Controls } from './slide-hands.ts';
import { showBest, showDifficulty, showMoves } from './status.ts';
import { WinMessage } from './win.ts';

/** How long a vehicle takes to settle into its cells, in milliseconds. */
const SETTLE = 160;
/** How long the cabrio takes to drive out, in milliseconds. */
const DRIVE_OUT = 450;

/** The board, and the controls for the level that is on it. */
export class Game implements Controls {
  readonly #view: BoardView;
  readonly #player: Player;
  readonly #input: BoardInput;
  readonly #hands: Hands;
  readonly #win: WinMessage;
  readonly #undo = find<HTMLButtonElement>('#undo');
  readonly #reset = find<HTMLButtonElement>('#reset');
  readonly #solve = find<HTMLButtonElement>('#solve');
  #level: Level | null = null;
  #play: Play | null = null;
  #looks: readonly Look[] = [];
  /** Whether something else has the board for now. */
  #paused = false;
  readonly #changed: () => void;

  /** Calls `changed` whenever the link to the game could be a different one. */
  constructor(view: BoardView, input: BoardInput, changed: () => void) {
    this.#view = view;
    this.#input = input;
    this.#hands = slideHands(view, this);
    this.#changed = changed;
    this.#player = new Player(view, () => this.#closeSolution());
    const undo = () => { this.#play!.undo(); this.#settle(); announce(`Took back a move. ${movesText(this.#play!.moves)} so far.`); };
    const reset = () => { this.#play!.reset(); this.#settle(); announce('Back to the start.'); };
    this.#undo.addEventListener('click', undo);
    this.#reset.addEventListener('click', reset);
    this.#win = new WinMessage(view.canvas, undo, reset);
    this.#solve.addEventListener('click', () => this.#showSolution());
  }

  get level(): Level | null { return this.#level; }

  /** The end of the link to the game as it is now. */
  get link(): string { return writeLink(this.#level!.id, this.#play!); }

  /** Opens a level, either from its start or with some moves already made in it. */
  open(level: Level, play = new Play(level.start)): void {
    this.#player.finish();
    this.#level = level;
    this.#play = play;
    this.#looks = dressLevel(level.start, level.id);
    showBest(level.solution.length);
    this.resume();
    const progress = play.solved ? ` Solved in ${movesText(play.moves)}.` : play.moves ? ` ${movesText(play.moves)} so far.` : '';
    announce(`New level. The best possible is ${movesText(level.solution.length)}.${progress}`);
    if (level.difficulty === null) showDifficulty('…'); else this.rate(level.difficulty);
  }

  /** Lets something else use the board. This closes the solution, if it was open. */
  pause(): void {
    this.#paused = true;
    this.#player.finish();
    this.#win.hide();
  }

  /** Puts the game on the board, as it was left. */
  resume(): void {
    this.#paused = false;
    this.#input.give(this.#hands);
    this.#view.show(this.#level!.start, this.#looks);
    this.#view.place(this.positions);
    this.#update();
    this.#celebrate();
  }

  /** Shows how difficult the level is, or that nobody knows. */
  rate(difficulty: number | null): void {
    showDifficulty(difficulty ?? 'unknown');
    if (difficulty !== null && !this.#paused) announceMore(`Difficulty ${difficultyText(difficulty)}.`);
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
    const { moves } = this.#play!;
    // An open solution counts its own moves.
    if (!this.#player.open) showMoves(moves);
    find('#actions').hidden = this.#player.open;
    if (!this.#won) this.#win.hide();
    this.#undo.disabled = this.#reset.disabled = moves === 0;
    this.#solve.disabled = find<HTMLButtonElement>('#copy').disabled = false;
    this.#changed();
  }
}
