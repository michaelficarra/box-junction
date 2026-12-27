import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import './style.css';
import { DEFAULT_FILTERS, pickLevel, type Bucket, type Filters } from './catalogue/search.ts';
import { LevelClient } from './levels/client.ts';
import type { Level, LinkProblem } from './levels/library.ts';
import { loadVehicles } from './render/models.ts';
import { openAbout } from './ui/about.ts';
import { BoardView } from './ui/board-view.ts';
import { announce, find } from './ui/dom.ts';
import { Game } from './ui/game.ts';
import { SearchPanel } from './ui/search.ts';

/** What the game opens with when there is no link: a random level that is easy enough to be a first one. */
const FIRST_LEVEL: Filters = { ...DEFAULT_FILTERS, moves: [6, 12] };
/** How long a level can take before the page says that it is loading, in milliseconds. */
const SLOW = 400;

const PROBLEMS: Record<LinkProblem, string> = {
  unknown: 'That link does not lead to a level.',
  unsolvable: 'The level in that link cannot be solved.',
};
const NOT_LOADED = 'That level could not be loaded. Check your connection, and then try again.';

/** Shows a message. A `passing` one is about something that is under way, so it soon goes again. */
function say(text: string, passing = false): void {
  find('#message').textContent = text;
  find('.notice').classList.toggle('passing', passing);
}
const linkedId = () => location.hash.slice(1);

const levels = new LevelClient();
let game: Game | null = null;
/** Counts the levels that were asked for, so that only the last one is shown if several are on their way. */
let requests = 0;

/** Loads the vehicles' models, unless that has already been done. */
const vehicles = () => loadVehicles(async path => {
  const response = await fetch(new URL(`${import.meta.env.BASE_URL}${path}`, document.baseURI));
  if (!response.ok) throw new Error(`${path} could not be fetched: ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
});

/** Waits for a level and shows it. Returns whatever is wrong with it instead, or `null` if nothing is. */
async function show(request: Promise<Level | LinkProblem>, address: 'push' | 'replace' | 'keep'): Promise<string | null> {
  const number = ++requests;
  say('');
  const slow = setTimeout(() => { if (number === requests) say('Loading a level…', true); }, SLOW);
  let problem: string | null = null;
  try {
    const [level] = await Promise.all([request, vehicles()]);
    if (number !== requests) return null;
    if (typeof level === 'string') problem = PROBLEMS[level];
    else {
      if (address === 'push') history.pushState(null, '', `#${level.id}`);
      if (address === 'replace') history.replaceState(null, '', `#${level.id}`);
      find('main').classList.remove('empty');
      game!.open(level);
      find('#reopen').hidden = true;
    }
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

let last: ReturnType<typeof pickLevel> = null;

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
  const problem = linkedId() ? await show(levels.open(linkedId()), 'keep') : null;
  // A level that only needs another try is worth waiting for.
  if (!game!.level && problem !== NOT_LOADED) {
    await show(buckets.then(list => pick(list, FIRST_LEVEL)), 'replace');
    if (problem && game!.level) say(problem);
  }
  // If the list of levels is missing too, then there is already a button that tries everything again.
  const listed = await buckets.then(() => true, () => false);
  find('#reopen').hidden = !listed || game!.level !== null;
}

const search = new SearchPanel((buckets, filters) => void show(pick(buckets, filters), 'push'));

/** Loads the list of levels into the filters. */
async function loadBuckets(): Promise<readonly Bucket[]> {
  find('#unlisted').hidden = true;
  find('#matches').hidden = false;
  try {
    const buckets = await levels.buckets();
    search.show(buckets);
    return buckets;
  } catch (error) {
    find('#unlisted').hidden = false;
    find('#matches').hidden = true;
    throw error;
  }
}

async function start(): Promise<void> {
  openAbout();
  let buckets = loadBuckets();
  // The page already says when this fails, and so does anything that waits for it.
  buckets.catch(() => null);
  try {
    game = new Game(new BoardView(find<HTMLCanvasElement>('#board'), find('.board')));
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
    if (!game!.level) void openFirst(buckets);
  });
  find('#reopen').addEventListener('click', () => void openFirst(buckets));
  find('#copy').addEventListener('click', () => void copyLink());
  addEventListener('hashchange', () => {
    if (linkedId() && linkedId() !== game!.level?.id) void show(levels.open(linkedId()), 'keep');
  });
  await openFirst(buckets);
}

let copied: number | undefined;

async function copyLink(): Promise<void> {
  const label = find('#copy span');
  const url = new URL(`#${game!.level!.id}`, location.href).href;
  let text = 'Link copied';
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    text = 'Copy failed';
    say('The link could not be copied, but it is also in the address bar.');
  }
  label.textContent = text;
  announce(text);
  clearTimeout(copied);
  copied = window.setTimeout(() => { label.textContent = 'Copy link'; }, 2000);
}

void start();
