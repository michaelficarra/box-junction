import type { Board } from '../engine/board.ts';
import { HARDEST } from '../engine/difficulty.ts';
import { boardId } from '../engine/id.ts';
import type { Part } from '../game/draft.ts';
import { difficultyText, movesText } from '../game/words.ts';
import type { LevelClient } from '../levels/client.ts';
import type { Verdict } from '../levels/library.ts';
import type { BoardInput } from './board-input.ts';
import { focusBoard, type BoardView } from './board-view.ts';
import { announce, announceMore, find } from './dom.ts';
import { DraftBoard } from './draft-board.ts';

/** The parts of the page that are only for playing, and those that are only for editing. */
const PLAYING = ['#about-open', '.status', '#playing'];
const EDITING = ['#editing', '#verdict', '#tools'];

/** How long the answer to a change can take before the page says that it is waiting for it, in milliseconds. */
const SLOW = 250;
/** How long a message stays, in milliseconds. On a phone, it is in front of the board. */
const PASSING = 6000;

/** What the page does for the editor. */
interface Page {
  /** Called with the ID of the board after each change. A `separate` change gets its own place in the browser's history. */
  changed(id: string, separate: boolean): void;
  /** Shows a message, which is empty once there is nothing left to say. */
  say(text: string): void;
  /** Opens the level that is on the board in the game. */
  play(id: string): void;
  /** Copies a link to the level that is on the board. */
  copy(id: string): void;
}

/** The level editor, which takes the place of the game on the page. */
export class Editor {
  readonly #view: BoardView;
  readonly #input: BoardInput;
  readonly #levels: LevelClient;
  readonly #page: Page;
  readonly #draft: DraftBoard;
  readonly #suggest = find<HTMLButtonElement>('#suggest');
  readonly #harder = find<HTMLButtonElement>('#harder');
  readonly #clear = find<HTMLButtonElement>('#clear-board');
  readonly #copy = find<HTMLButtonElement>('#edit-copy');
  readonly #play = find<HTMLButtonElement>('#edit-play');
  #id: string | null = null;
  #verdict: Verdict | null = null;
  /** Settles once the board has been checked as it is now. */
  #judged = Promise.resolve();
  #slow: number | undefined;
  #quiet: number | undefined;

  constructor(view: BoardView, input: BoardInput, levels: LevelClient, page: Page) {
    this.#view = view;
    this.#input = input;
    this.#levels = levels;
    this.#page = page;
    this.#draft = new DraftBoard(view, { changed: () => this.#update(), refused: reason => this.#say(reason) });
    find('#verdict .scale').replaceChildren(...Array.from({ length: HARDEST }, (_, i) => {
      const bar = document.createElement('i');
      bar.style.setProperty('--step', String(i));
      return bar;
    }));
    this.#on(this.#suggest, () => void this.#addSuggestion());
    this.#on(this.#harder, () => {
      this.#change(() => this.#draft.rearrange(this.#verdict!.harder!));
      announce('This is the hardest start for these vehicles.');
    });
    this.#on(this.#clear, () => {
      this.#change(() => this.#draft.clear());
      announce('Cleared.');
      this.#say('To get everything back, go back in your browser.');
    });
    this.#on(this.#copy, () => page.copy(this.#id!));
    this.#on(this.#play, () => page.play(this.#id!));
  }

  /** Sets what a button does. If the last change is still being checked, that decides first whether the button is on. */
  #on(button: HTMLButtonElement, act: () => void): void {
    button.addEventListener('click', () => void this.#judged.then(() => { if (this.#id && !button.disabled) act(); }));
  }

  /** The ID of the board that is being edited, or `null` while the editor is closed. */
  get id(): string | null { return this.#id; }

  /** Opens the editor, or carries on with another board if it is open already. A `fresh` board looks as it does in the game. */
  open(start: Board, id: string, fresh: boolean): void {
    this.#show(true);
    this.#input.give(this.#draft);
    this.#draft.open(start, id, fresh);
    this.#id = id;
    announce('Level editor.');
    this.#judged = this.#judge(start);
  }

  close(): void {
    this.#input.give(null);
    clearTimeout(this.#slow);
    this.#show(false);
    this.#draft.close();
    this.#say('');
    this.#id = null;
  }

  #show(editing: boolean): void {
    for (const part of PLAYING) find(part).hidden = editing;
    for (const part of EDITING) find(part).hidden = !editing;
    find('main').classList.toggle('editing', editing);
    this.#view.canvas.setAttribute('aria-describedby', editing ? 'edit-keys' : 'keys');
  }

  #say(text: string): void {
    this.#page.say(text);
    clearTimeout(this.#quiet);
    if (text) this.#quiet = window.setTimeout(() => { this.#page.say(''); }, PASSING);
  }

  // --- The board ------------------------------------------------------------------------------------------------

  /** Changes the board from outside it. That gets its own place in the browser's history, so that going back undoes it. */
  #change(change: () => void): void {
    change();
    this.#update(true);
  }

  /** Follows a change to the board. */
  #update(separate = false): void {
    const { board } = this.#draft;
    this.#id = boardId(board);
    this.#draft.remember(this.#id);
    this.#page.changed(this.#id, separate);
    this.#say('');
    this.#judged = this.#judge(board);
  }

  /** Finds out whether the level can be solved, and shows that. The last answer stays until then, unless it takes a while. */
  async #judge(board: Board): Promise<void> {
    const id = this.#id;
    this.#allow(this.#clear, !this.#draft.empty);
    clearTimeout(this.#slow);
    this.#slow = window.setTimeout(() => this.#showVerdict('checking'), SLOW);
    // This only settles if nothing newer has been asked for.
    const verdict = await this.#levels.judge(board).catch(() => 'unknown' as const);
    if (this.#id !== id) return;
    clearTimeout(this.#slow);
    this.#showVerdict(verdict);
    announceMore([find('#verdict b'), find('#verdict span:last-child')].map(({ textContent }) => `${textContent}.`).join(' '));
  }

  #showVerdict(answer: Verdict | 'checking' | 'unknown'): void {
    const verdict = this.#verdict = typeof answer === 'string' ? null : answer;
    const solvable = Boolean(verdict?.moves);
    const [title, detail] = !verdict ? answer === 'checking' ? ['Checking…', ''] : ['Not checked', 'Reload the page to try again']
      : verdict.moves === null ? ['No way out', 'The cabrio can never reach the exit']
        : verdict.moves === 0 ? ['Already out', 'The cabrio has to start further back']
          : [movesText(verdict.moves), `Difficulty: ${difficultyText(verdict.difficulty!)}`];
    find('#verdict b').textContent = title;
    find('#verdict span:last-child').textContent = detail;
    find('#verdict').classList.toggle('bad', verdict !== null && !solvable);
    find('#verdict .scale').hidden = !solvable;
    [...find('#verdict .scale').children].forEach((bar, i) => { bar.classList.toggle('on', i < (verdict?.difficulty ?? 0)); });
    // Nothing that is added can open a way out, so a suggestion needs there to be one already.
    for (const button of [this.#copy, this.#play, this.#suggest]) this.#allow(button, solvable);
    this.#allow(this.#harder, Boolean(verdict?.harder));
  }

  /** Turns a button on or off. One that is off cannot keep the focus, which then goes to the board. */
  #allow(button: HTMLButtonElement, allowed: boolean): void {
    const [focused, byKey] = [button.matches(':focus'), button.matches(':focus-visible')];
    button.disabled = !allowed;
    if (focused && !allowed) focusBoard(byKey);
  }

  async #addSuggestion(): Promise<void> {
    const id = this.#id;
    let part: Part | null;
    try {
      part = await this.#levels.suggest(this.#draft.board);
    } catch {
      this.#say('Something went wrong, so there is no suggestion.');
      return;
    }
    // Any change since then makes this out of date.
    if (this.#id !== id) return;
    if (part) this.#change(() => this.#draft.add(part));
    else this.#say('Nothing that fits would make this level any harder.');
  }
}
