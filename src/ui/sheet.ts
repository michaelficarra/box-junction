import { countMatches, DEFAULT_FILTERS, matches, shuffleLevels, type Bucket, type Filters, type Place } from '../catalogue/search.ts';
import { partsOf } from '../engine/numbering.ts';
import { movesText } from '../game/words.ts';
import type { Level } from '../levels/library.ts';
import { find } from './dom.ts';
import { FilterControls } from './filters.ts';
import { drawMap } from './map.ts';
import { recall, remember } from './memory.ts';

/** The width and height of each size of paper, in millimetres. */
const PAPERS: Readonly<Record<string, readonly [width: number, height: number]>> = { A4: [210, 297], Letter: [215.9, 279.4], A5: [148, 210], A3: [297, 420] };
/** The regions that print on Letter, according to Unicode's CLDR. */
const LETTER_REGIONS = 'BZ CA CL CO CR GT MX NI PA PH PR SV US VE'.split(' ');
/** The margin that style.css leaves on each side of a page, in millimetres. */
const MARGIN = 12;
const MOST_PAGES = 10;
/** How long the filters have to stay the same before the sheet follows them, in milliseconds. */
const SETTLED = 300;
/** How many levels to ask for at once. It is no more than the number of files that the catalogue keeps open. */
const AT_ONCE = 6;
/** The typeface of the maps. It tells 0 from O and 1 from l, which matters for IDs. It is from https://github.com/IBM/plex. */
const TYPEFACE = '500 12px "IBM Plex Mono"';

const number = (value: number) => value.toLocaleString('en-GB');
const levelsText = (count: number) => `${number(count)} ${count === 1 ? 'level' : 'levels'}`;
const say = (text: string) => { find('#sheet-status').textContent = text; };

/** A level's place on the sheet. Its map and its ID can arrive later than the rest. */
class Card {
  readonly element = document.createElement('li');
  /** Where to get the level from, unless it is the one on the board. */
  readonly place: Place | null;
  readonly moves: number;
  /** This is `null` until it is known. */
  difficulty: number | null;
  level: Level | null;

  constructor(place: Place | null, moves: number, difficulty: number | null, level: Level | null = null) {
    [this.place, this.moves, this.difficulty, this.level] = [place, moves, difficulty, level];
    this.draw();
  }

  /** Draws everything that is known so far, with something else in place of a difficulty that is not. */
  draw(unrated = '…'): void {
    const { id, start } = this.level ?? { id: '', start: null };
    this.element.innerHTML = `<p><i></i><b>${id}</b></p>${drawMap(start, id ? `Map of level ${id}` : 'Empty map')}<p>${movesText(this.moves)}</p><p>Difficulty ${this.difficulty ?? unrated}</p>`;
  }
}

/** Finds out how many maps fit on a page, by laying out 2 rows of them as they would be printed. */
function countOnPage(paper: string, parent: HTMLElement): number {
  const [width, height] = PAPERS[paper];
  const trial = document.createElement('ul');
  trial.className = 'maps paper trial';
  trial.style.width = `${width - 2 * MARGIN}mm`;
  const cards = [1, 2].map(() => new Card(null, 0, null).element);
  for (const card of cards) card.style.gridColumn = '1';
  trial.append(...cards);
  parent.append(trial);
  const columns = getComputedStyle(trial).gridTemplateColumns.split(' ').length;
  const [first, second] = cards.map(card => card.getBoundingClientRect().top);
  const perMillimetre = trial.getBoundingClientRect().width / (width - 2 * MARGIN);
  trial.remove();
  // The last millimetre is for the lines at the edges, and for browsers that round sizes in other ways when they print.
  return columns * Math.floor((height - 2 * MARGIN - 1) * perMillimetre / (second - first));
}

/** The dialog that fills pages with maps of levels, and prints them. */
export class Sheet {
  readonly #dialog = find<HTMLDialogElement>('#sheet');
  readonly #maps = find('#sheet .maps');
  readonly #print = find<HTMLButtonElement>('#print');
  readonly #paper = find<HTMLSelectElement>('#paper');
  readonly #fewer = find<HTMLButtonElement>('#fewer');
  readonly #more = find<HTMLButtonElement>('#more');
  readonly #controls = new FilterControls(find('#sheet-filters'), change => this.#limit(change));
  readonly #load: (place: Place) => Promise<Level>;
  #buckets: readonly Bucket[] = [];
  #filters = DEFAULT_FILTERS;
  #pages = 1;
  /** The card of the level that is on the board, for as long as it is on the sheet. */
  #own: Card | null = null;
  /** Everything that has been picked. The pages can have room for fewer of them, if there used to be more pages. */
  #cards: Card[] = [];
  /** Settles once the difficulty of the level on the board is on its card. */
  #rated: Promise<void> = Promise.resolve();
  /** The levels to pick next. */
  #rest: Iterator<Place, undefined> = [].values();
  /** Counts the times that the sheet was filled, so that an earlier one stops as soon as another begins. */
  #fills = 0;
  #settling: number | undefined;

  /** `load` fetches a level from the catalogue. */
  constructor(load: (place: Place) => Promise<Level>) {
    this.#load = load;
    const region = new Intl.Locale(navigator.language).region ?? '';
    const paper = recall('paper') ?? '';
    this.#paper.value = paper in PAPERS ? paper : LETTER_REGIONS.includes(region) ? 'Letter' : 'A4';
    this.#paper.addEventListener('change', () => {
      remember('paper', this.#paper.value);
      void this.#fill();
    });
    this.#fewer.addEventListener('click', () => this.#setPages(this.#pages - 1));
    this.#more.addEventListener('click', () => this.#setPages(this.#pages + 1));
    find('#others').addEventListener('click', () => {
      this.#own = null;
      this.#pick();
    });
    this.#print.addEventListener('click', () => print());
    this.#dialog.addEventListener('close', () => {
      this.#stop();
      for (const maps of [this.#maps, find('#printed')]) maps.replaceChildren();
    });
    // What is printed is a copy outside the dialog, because browsers cannot split a dialog between pages.
    addEventListener('beforeprint', () => {
      if (!this.#dialog.open) return;
      const copy = this.#maps.cloneNode(true) as HTMLElement;
      copy.classList.add('paper');
      find('#printed').replaceChildren(copy);
    });
  }

  /** Gives the sheet the list of levels, which it cannot do without. */
  offer(buckets: readonly Bucket[]): void {
    this.#buckets = buckets;
    find<HTMLButtonElement>('#sheet-open').disabled = false;
  }

  /** Opens a sheet with the level that is on the board, if there is one, and others that match the filters. The level's difficulty can come later. */
  async open(filters: Filters, level: Level | null, difficulty: Promise<number | null>): Promise<void> {
    this.#filters = filters;
    const own = level && new Card(null, level.solution.length, null, level);
    this.#own = own;
    this.#rated = difficulty.then(value => {
      if (!own) return;
      own.difficulty = value;
      own.draw('unknown');
    });
    this.#dialog.showModal();
    this.#showFilters();
    // The size of the lettering decides how many maps fit on a page. Without its typeface, the next best one has to do.
    await document.fonts.load(TYPEFACE).catch(() => null);
    if (this.#dialog.open) this.#pick();
  }

  close(): void { this.#dialog.close(); }

  // --- The choices ----------------------------------------------------------------------------------------------

  #setPages(pages: number): void {
    this.#pages = pages;
    find('#pages').textContent = String(pages);
    // A button that is turned off loses the focus, so hand it to the other one.
    const [ended, other] = pages === 1 ? [this.#fewer, this.#more] : [this.#more, this.#fewer];
    const focused = document.activeElement === ended;
    this.#fewer.disabled = pages === 1;
    this.#more.disabled = pages === MOST_PAGES;
    if (focused && ended.disabled) other.focus();
    void this.#fill();
  }

  /** Changes some of the filters. The levels follow once the filters have settled. */
  #limit(change: Partial<Filters>): void {
    this.#filters = { ...this.#filters, ...change };
    this.#showFilters();
    this.#stop();
    this.#settling = window.setTimeout(() => {
      // Nothing is within the filters while its difficulty is not known.
      if (this.#own && !matches({ ...partsOf(this.#own.level!.start), difficulty: this.#own.difficulty ?? NaN }, this.#filters)) this.#own = null;
      this.#pick();
    }, SETTLED);
  }

  #showFilters(): void {
    this.#controls.show(this.#buckets, this.#filters);
    find('#sheet-count').textContent = number(countMatches(this.#buckets, this.#filters));
  }

  // --- The levels -----------------------------------------------------------------------------------------------

  /** Picks new levels at random, but keeps the one on the board if it is still on the sheet. */
  #pick(): void {
    this.#cards = this.#own ? [this.#own] : [];
    this.#rest = shuffleLevels(this.#buckets, this.#filters, Math.random);
    void this.#fill();
  }

  /** Gives up on whatever the sheet is still waiting for. */
  #stop(): void {
    this.#fills++;
    clearTimeout(this.#settling);
    this.#print.disabled = true;
  }

  /** Puts as many levels on the sheet as its pages have room for, and then waits for whatever is not known about them yet. */
  async #fill(): Promise<void> {
    this.#stop();
    const fill = this.#fills;
    const onPage = countOnPage(this.#paper.value, this.#dialog);
    const room = this.#pages * onPage;
    while (this.#cards.length < room) {
      const place = this.#rest.next().value;
      if (!place) break;
      this.#cards.push(new Card(place, place.bucket.moves, place.bucket.difficulty));
    }
    const shown = this.#cards.slice(0, room);
    this.#arrange(shown);
    if (!shown.length) {
      say('No levels match these filters.');
      return;
    }
    say(`Finding ${levelsText(shown.length)}…`);
    try {
      await Promise.all([this.#own && this.#rated, this.#loadAll(shown.filter(card => !card.level), () => fill === this.#fills)]);
    } catch {
      if (fill !== this.#fills) return;
      this.#stop();
      say('Some of the levels could not be loaded. Check your connection, and then pick others.');
      return;
    }
    if (fill !== this.#fills) return;
    const own = this.#own;
    if (own && shown.some(card => card !== own && card.level!.id === own.level!.id)) {
      // The level on the board was also picked at random. Until now there was no telling, because its place in the catalogue is not known.
      this.#own = null;
      this.#cards = this.#cards.filter(card => card !== own);
      await this.#fill();
      return;
    }
    // The difficulty of the level on the board can have arrived since the last time.
    this.#arrange(shown);
    const pages = Math.ceil(shown.length / onPage);
    say(`${levelsText(shown.length)} on ${pages} ${pages === 1 ? 'page' : 'pages'}`);
    this.#print.disabled = false;
  }

  /** Loads the levels of some cards, for as long as they are wanted. */
  async #loadAll(cards: readonly Card[], wanted: () => boolean): Promise<void> {
    // Levels that share a file come one after another, so that the file is only opened once.
    const waiting = cards.toSorted(({ place: a }, { place: b }) => a!.bucket.cones - b!.bucket.cones || a!.bucket.moves - b!.bucket.moves);
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
      while (wanted()) {
        const card = waiting.shift();
        if (!card) return;
        card.level = await this.#load(card.place!);
        card.draw();
      }
    }));
  }

  /** Puts cards on the sheet, with the easiest levels first. */
  #arrange(cards: readonly Card[]): void {
    this.#maps.replaceChildren(...cards.toSorted((a, b) => (a.difficulty ?? 0) - (b.difficulty ?? 0) || a.moves - b.moves).map(({ element }) => element));
  }
}
