import type { Vehicle } from '../engine/board.ts';
import { Playback } from '../game/playback.ts';
import { shownPositions } from '../game/play.ts';
import { describeMove } from '../game/words.ts';
import type { Level } from '../levels/library.ts';
import type { Look } from '../render/appearance.ts';
import type { BoardView } from './board-view.ts';
import { announce, find, reducedMotion } from './dom.ts';
import { showMoves } from './status.ts';

/** How long a move takes, and how long to wait before the next one, in milliseconds at normal speed. */
const SLIDE = 360;
const PAUSE = 260;
const SPEEDS = [1, 2, 0.5];

const wait = (duration: number) => new Promise<void>(resolve => { setTimeout(resolve, duration); });

/** The controls that play back a solution. */
export class Player {
  readonly #view: BoardView;
  readonly #root = find('#player');
  readonly #scrubber = find<HTMLInputElement>('#scrubber');
  readonly #back = find<HTMLButtonElement>('#back');
  readonly #toggle = find<HTMLButtonElement>('#toggle');
  readonly #forward = find<HTMLButtonElement>('#forward');
  readonly #speed = find<HTMLButtonElement>('#speed');
  #playback: Playback | null = null;
  #vehicles: readonly Vehicle[] = [];
  #looks: readonly Look[] = [];
  #playing = false;
  /** Counts the times that playing began or stopped, so that an earlier run can tell that it is over. */
  #runs = 0;

  constructor(view: BoardView, close: () => void) {
    this.#view = view;
    this.#scrubber.addEventListener('input', () => this.#go(this.#scrubber.valueAsNumber));
    this.#back.addEventListener('click', () => this.#go(this.#playback!.step - 1));
    this.#forward.addEventListener('click', () => this.#go(this.#playback!.step + 1));
    this.#toggle.addEventListener('click', () => { if (this.#playing) this.#stop(); else void this.#play(); });
    this.#speed.addEventListener('click', () => {
      SPEEDS.push(SPEEDS.shift()!);
      this.#update();
    });
    find('#close').addEventListener('click', close);
  }

  get open(): boolean { return this.#playback !== null; }

  /** Starts playing a level's solution from its first move. */
  start({ start, solution }: Level, looks: readonly Look[]): void {
    this.#playback = new Playback(start, solution);
    this.#vehicles = start.vehicles;
    this.#looks = looks;
    this.#scrubber.max = String(solution.length);
    this.#root.hidden = false;
    this.#toggle.focus();
    void this.#play();
  }

  finish(): void {
    this.#stop();
    this.#playback = null;
    this.#root.hidden = true;
  }

  async #play(): Promise<void> {
    const playback = this.#playback!;
    const run = ++this.#runs;
    this.#playing = true;
    if (playback.finished || playback.step === 0) {
      playback.seek(0);
      this.#view.place(shownPositions(playback.board));
      this.#update();
      // Show where everything starts before anything moves.
      await wait(PAUSE / SPEEDS[0]);
      if (run !== this.#runs) return;
    }
    while (!playback.finished) {
      playback.seek(playback.step + 1);
      this.#update();
      const arrived = await this.#view.glide(shownPositions(playback.board), SLIDE / SPEEDS[0]);
      if (!arrived || run !== this.#runs) return;
      // Without any sliding, each move needs all of its time as a pause.
      if (!playback.finished) await wait((reducedMotion() ? SLIDE + PAUSE : PAUSE) / SPEEDS[0]);
      if (run !== this.#runs) return;
    }
    this.#stop();
    announce('The solution has finished.');
  }

  /** Stops playing. A move that is under way still finishes. */
  #stop(): void {
    this.#runs++;
    this.#playing = false;
    this.#update();
  }

  /** Goes to a step that the person chose. */
  #go(step: number): void {
    const playback = this.#playback!;
    const before = playback.board.positions;
    playback.seek(step);
    this.#stop();
    void this.#view.glide(shownPositions(playback.board), SLIDE / 2);
    const { positions } = playback.board;
    const moved = positions.flatMap((position, i) => (position === before[i] ? [] : [describeMove(this.#looks[i].name, this.#vehicles[i], before[i], position, this.#view.quarters)]));
    // Scrubbing can pass over many moves at once, and then only the step is worth saying.
    announce([`Move ${playback.step} of ${playback.length}.`, ...moved.length === 1 ? moved : []].join(' '));
  }

  #update(): void {
    if (!this.#playback) return;
    const { step, length, finished } = this.#playback;
    this.#toggle.textContent = this.#playing ? 'Pause' : finished ? 'Replay' : 'Play';
    this.#scrubber.valueAsNumber = step;
    this.#scrubber.setAttribute('aria-valuetext', `Move ${step} of ${length}`);
    this.#back.disabled = step === 0;
    this.#forward.disabled = finished;
    this.#speed.textContent = `${SPEEDS[0]}×`;
    this.#speed.setAttribute('aria-label', `Speed: ${SPEEDS[0]}×`);
    find('#step').textContent = `${step} of ${length}`;
    showMoves(step);
  }
}
