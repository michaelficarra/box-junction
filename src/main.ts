import { DEFAULT_FILTERS, pickLevel, type Bucket, type Filters, type Place } from './catalogue/search.ts';
import type { Board } from './engine/board.ts';
import { readBoardId } from './engine/id.ts';
import { readDraftLink, readLink, replay, writeDraftLink } from './game/link.ts';
import { LevelClient } from './levels/client.ts';
import type { Level, LinkProblem } from './levels/library.ts';
import finishSmall from './render/asphalt-finish-small.webp';
import finish from './render/asphalt-finish.webp';
import stonesSmall from './render/asphalt-stones-small.webp';
import stones from './render/asphalt-stones.webp';
import wearSmall from './render/asphalt-wear-small.webp';
import wear from './render/asphalt-wear.webp';
import concreteSmall from './render/concrete-small.webp';
import concrete from './render/concrete.webp';
import { loadVehicles } from './render/models.ts';
import { loadPicture, type Picture } from './render/scenery.ts';
import { openAbout } from './ui/about.ts';
import { BoardInput } from './ui/board-input.ts';
import { BoardView, focusBoard } from './ui/board-view.ts';
import { announce, find } from './ui/dom.ts';
import { Editor } from './ui/editor.ts';
import { Game } from './ui/game.ts';
import { SearchPanel } from './ui/search.ts';
import { Sheet } from './ui/sheet.ts';

/** What the game opens with when there is no link: a random level that is easy enough to be a first one. */
const FIRST_LEVEL: Filters = { ...DEFAULT_FILTERS, difficulty: [1, 3] };
/** How long a level can take before the page says that it is loading, in milliseconds. */
const SLOW = 400;

const PROBLEMS: Record<LinkProblem, string> = {
  unknown: 'That link does not lead to a level.',
  unsolvable: 'The level in that link cannot be solved.',
};
const IMPOSSIBLE = 'The moves in that link are not possible, so the level starts from the beginning.';
const NOT_LOADED = 'That level could not be loaded. Check your connection, and then try again.';

/** Shows a message. A `passing` one is about something that is under way, so it soon goes again. */
function say(text: string, passing = false): void {
  find('#message').textContent = text;
  find('.notice').classList.toggle('passing', passing);
}
/** The end of the link in the address, which is empty if there is none. */
const address = () => location.hash.slice(1);

const levels = new LevelClient();
let game: Game | null = null;
let editor: Editor | null = null;
/** Counts the levels that were asked for, so that only the last one is shown if several are on their way. */
let requests = 0;
/** The difficulty of the current level, which is `null` if it cannot be worked out. */
let rating: Promise<number | null> = Promise.resolve(null);

async function download(path: string): Promise<Response> {
  const response = await fetch(new URL(path, document.baseURI));
  if (!response.ok) throw new Error(`${path} could not be fetched: ${response.status}`);
  return response;
}

/** Loads the vehicles' models, unless that has already been done. */
const vehicles = () => loadVehicles(async path => new Uint8Array(await (await download(`${import.meta.env.BASE_URL}${path}`)).arrayBuffer()));
/** The pictures of the scenery. The small ones are for screens that are too small, or not sharp enough, to show all of the detail in the others. */
const PICTURES: Record<Picture, string> = Math.min(screen.width, screen.height) * Math.min(devicePixelRatio, 2) < 1000
  ? { concrete: concreteSmall, stones: stonesSmall, wear: wearSmall, finish: finishSmall } : { concrete, stones, wear, finish };
/** Loads the pictures of the scenery, unless that has already been done. The game can do without any of them. */
const scenery = () => Promise.all((Object.entries(PICTURES) as [Picture, string][]).map(([name, path]) => (
  loadPicture(name, async () => (await download(path)).blob()).catch((error: unknown) => { console.warn(error); })
)));

/** Keeps the address up to date with the game, or with the board that is being edited. */
function updateAddress(link: string): void {
  if (address() === link) return;
  try {
    history.replaceState(history.state, '', `#${link}`);
  } catch {
    // Safari refuses to do this more than 100 times in 10 seconds. The next change after that puts it right, because a link holds everything.
  }
}

/**
 * Waits for something to open, and for everything that it takes to draw a board. Nothing opens if something else has been
 * asked for by then. Returns whatever is wrong with the link that led to it, or `null` if nothing is.
 */
async function load<Result>(request: Promise<Result>, open: (result: Result) => string | null): Promise<string | null> {
  const number = ++requests;
  say('');
  const slow = setTimeout(() => { if (number === requests) say('Loading a level…', true); }, SLOW);
  let problem: string | null;
  try {
    const [result] = await Promise.all([request, vehicles(), scenery()]);
    if (number !== requests) return null;
    problem = open(result);
  } catch {
    if (number !== requests) return null;
    problem = NOT_LOADED;
  } finally {
    clearTimeout(slow);
  }
  // Without a level, the status is still saying that 1 is on its way.
  if (!game!.level) find('#moves').textContent = '';
  say(problem ?? '');
  return problem;
}

/** Gives up on anything that is still on its way. */
function stopLoading(): void {
  requests++;
  say('');
}

/** Makes room for a board that has just been drawn for the first time. */
function appear(): void {
  // This starts the first board's fade, so it has to come after the first drawing, which is slow enough to use up most of it.
  find('main').classList.remove('empty');
  find('#reopen').hidden = true;
}

/** Shows a level, with any moves that have been made in it. A `separate` one gets its own place in the browser's history. */
const show = (request: Promise<Level | LinkProblem>, { moves = '', separate = false } = {}) => load(request, level => {
  if (typeof level === 'string') return PROBLEMS[level];
  if (separate) history.pushState(null, '', `#${level.id}`);
  const play = replay(level.start, moves);
  if (editor!.id) editor!.close();
  game!.open(level, play ?? undefined);
  find<HTMLButtonElement>('#edit').disabled = false;
  rating = level.difficulty === null ? rate(level) : Promise.resolve(level.difficulty);
  appear();
  return play ? null : IMPOSSIBLE;
});

/** Works out how difficult a level is once it is open, so that nothing has to wait for that. */
async function rate(level: Level): Promise<number | null> {
  const difficulty = await levels.rate(level.id).catch(() => null);
  if (game!.level === level) game!.rate(difficulty);
  return difficulty;
}

/** Shows the game or the editor that the address leads to. */
function follow(): Promise<string | null> {
  const draft = readDraftLink(address());
  if (draft !== null) return edit(draft);
  const { id, moves } = readLink(address());
  return show(levels.open(id), { moves });
}

/** How many places in the browser's history the editor has had since the game, or nothing if it did not come from there. */
const editorSteps = () => (history.state as { steps?: number } | null)?.steps;

/** Whether the page is on its way from the editor to the game, which takes a moment. */
let leaving = false;

/** Opens the editor with a board. A `fresh` one looks as it does in the game. */
function openEditor(start: Board, id: string, { fresh = false } = {}): void {
  leaving = false;
  find('#find').hidePopover();
  game!.pause();
  editor!.open(start, id, fresh);
  // The game could have changed the address while the editor was on its way.
  updateAddress(writeDraftLink(id));
}

/** Opens the editor from a link. */
const edit = (id: string) => load(Promise.resolve(readBoardId(id)), start => {
  if (!start) return PROBLEMS.unknown;
  openEditor(start, id);
  appear();
  return null;
});

/** Opens the editor with the level that is being played. */
function editLevel(): void {
  const { start, id } = game!.level!;
  const byKey = find('#edit').matches(':focus-visible');
  stopLoading();
  history.pushState({ steps: 1 }, '', `#${writeDraftLink(id)}`);
  openEditor(start, id, { fresh: true });
  focusBoard(byKey);
}

/** Follows a change in the editor. */
function updateDraft(id: string, separate: boolean): void {
  const steps = editorSteps();
  if (separate) history.pushState({ steps: steps && steps + 1 }, '', `#${writeDraftLink(id)}`);
  else updateAddress(writeDraftLink(id));
}

/** Opens the level that is being edited in the game. Going back from there leads to the editor again. */
function playDraft(id: string): void {
  const byKey = find('#edit-play').matches(':focus-visible');
  void show(levels.open(id), { separate: true }).then(() => { if (!editor!.id) focusBoard(byKey); });
}

/** Goes from the editor to the game that the address leads to, which is still there. */
function resume(): void {
  stopLoading();
  const focused = find('#editing').contains(document.activeElement);
  editor!.close();
  game!.resume();
  if (focused) find('#edit').focus({ preventScroll: true });
  announce('Back to the game.');
}

let last: Place | null = null;

/** Picks a random level, and a different one from the last time unless there is only 1. */
function pick(buckets: readonly Bucket[], filters: Filters): Promise<Level> {
  let choice = pickLevel(buckets, filters, Math.random)!;
  for (let tries = 0; tries < 20 && choice.bucket === last?.bucket && choice.offset === last.offset; tries++) choice = pickLevel(buckets, filters, Math.random)!;
  last = choice;
  return levels.pick(choice.bucket, choice.offset);
}

/** Opens the level in the address, or a first level if there is none or it is no good. Offers to try again if some of the files are missing. */
async function openFirst(buckets: Promise<readonly Bucket[]>): Promise<void> {
  find('#reopen').hidden = true;
  const problem = address() ? await follow() : null;
  const opened = () => Boolean(game!.level ?? editor!.id);
  // A level that only needs another try is worth waiting for.
  if (!opened() && problem !== NOT_LOADED) {
    await show(buckets.then(list => pick(list, FIRST_LEVEL)));
    if (problem && opened()) say(problem);
  }
  // If the list of levels is missing too, then there is already a button that tries everything again.
  const listed = await buckets.then(() => true, () => false);
  find('#reopen').hidden = !listed || opened();
}

const search = new SearchPanel((buckets, filters) => void show(pick(buckets, filters), { separate: true }));
const sheet = new Sheet(({ bucket, offset }) => levels.pick(bucket, offset));

/** Loads the list of levels into the filters. */
async function loadBuckets(): Promise<readonly Bucket[]> {
  find('#unlisted').hidden = true;
  find('#matches').hidden = false;
  try {
    const buckets = await levels.buckets();
    search.show(buckets);
    sheet.offer(buckets);
    return buckets;
  } catch (error) {
    find('#unlisted').hidden = false;
    find('#matches').hidden = true;
    throw error;
  }
}

/** Waits until the page has been drawn, unless it is in the background, where nothing is. */
const drawn = () => new Promise<void>(resolve => {
  if (document.hidden) resolve();
  else requestAnimationFrame(() => { setTimeout(resolve); });
});

async function start(): Promise<void> {
  openAbout();
  let buckets = loadBuckets();
  // The page already says when this fails, and so does anything that waits for it.
  buckets.catch(() => null);
  // Setting up the board keeps the browser too busy to draw anything, which can take a second or more.
  await drawn();
  try {
    const view = new BoardView(find<HTMLCanvasElement>('#board'), find('.board'));
    const input = new BoardInput(view);
    game = new Game(view, input, () => updateAddress(game!.link));
    editor = new Editor(view, input, levels, {
      changed: updateDraft,
      say: text => say(text, true),
      play: playDraft,
      copy: id => void copyLink('#edit-copy', id, 'it will be in the address bar once you play the level'),
    });
  } catch (error) {
    console.warn(error);
    // Everything else on the page needs a board, so leave only the explanation.
    for (const part of ['#board', '.board', '.status', '.dock']) find(part).hidden = true;
    say('The board needs WebGL, which this browser has turned off or does not support.');
    return;
  }
  find('#retry').addEventListener('click', () => {
    buckets = loadBuckets();
    buckets.catch(() => null);
    if (!game!.level && !editor!.id) void openFirst(buckets);
  });
  find('#reopen').addEventListener('click', () => void openFirst(buckets));
  find('#copy').addEventListener('click', () => void copyLink('#copy', game!.link, 'it is also in the address bar'));
  find('#sheet-open').addEventListener('click', () => void sheet.open(search.filters, game!.level, rating));
  find('#edit').addEventListener('click', editLevel);
  find('#leave').addEventListener('click', () => {
    if (leaving) return;
    leaving = true;
    const steps = editorSteps();
    if (steps) {
      history.go(-steps);
      return;
    }
    // The game did not come before an editor that was opened from its own link, so it comes after it.
    history.pushState(null, '', game!.level ? `#${game!.link}` : location.pathname + location.search);
    if (game!.level) {
      resume();
    } else {
      editor!.close();
      void openFirst(buckets);
    }
  });
  addEventListener('hashchange', () => {
    if (!address()) return;
    if (game!.level && address() === game!.link) {
      if (editor!.id) resume();
      return;
    }
    if (editor!.id && address() === writeDraftLink(editor!.id)) {
      stopLoading();
      return;
    }
    sheet.close();
    void follow();
  });
  await openFirst(buckets);
}

/** When the words on each button for copying a link go back to what they were. */
const copied = new Map<string, number>();

/** Copies the link to a game, and says so on the button for that. If that is not allowed, `otherwise` says where the link is. */
async function copyLink(button: string, link: string, otherwise: string): Promise<void> {
  const label = find(`${button} span`);
  const url = new URL(`#${link}`, location.href).href;
  let text = 'Link copied';
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    text = 'Copy failed';
    say(`The link could not be copied, but ${otherwise}.`);
  }
  label.textContent = text;
  announce(text);
  clearTimeout(copied.get(button));
  copied.set(button, window.setTimeout(() => { label.textContent = 'Copy link'; }, 2000));
}

void start();
