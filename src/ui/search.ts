import { countMatches, DEFAULT_FILTERS, FILTER_LIMITS, histogram, readFilters, type Bucket, type Filter, type Filters } from '../catalogue/search.ts';
import { announce, find } from './dom.ts';

/** The filters in order, with a word for each end of the ones that do not count anything. */
const LABELS: readonly (readonly [name: Filter, label: string, low?: string, high?: string])[] = [
  ['difficulty', 'Difficulty', 'Lowest', 'Highest'], ['moves', 'Required moves'], ['trucks', 'Trucks'], ['cars', 'Cars'], ['cones', 'Cones'],
];

/** Where the browser keeps the filters. Every site on the same domain shares its storage, so the name says which game this is. */
const STORE = 'box-junction-filters';

/** Loads the filters from the last time that they were changed. Even looking at the storage fails if the browser does not allow it. */
function load(): Filters {
  try {
    return readFilters(localStorage.getItem(STORE));
  } catch {
    return DEFAULT_FILTERS;
  }
}

function save(filters: Filters): void {
  try {
    localStorage.setItem(STORE, JSON.stringify(filters));
  } catch { /* They last for as long as the page is open. */ }
}

const number = (value: number) => value.toLocaleString('en-GB');

/** The filters that narrow down the levels, and the buttons that pick one of those that are left. */
export class SearchPanel {
  readonly #controls = new Map<Filter, FilterControl>();
  /** The button that is always on the page, and the one in the message for a win. */
  readonly #randoms = [find<HTMLButtonElement>('#random'), find<HTMLButtonElement>('#win-random')];
  #buckets: readonly Bucket[] | null = null;
  #filters = load();

  /** `random` is called with the current filters, and only when at least 1 level matches them. */
  constructor(random: (buckets: readonly Bucket[], filters: Filters) => void) {
    for (const [name, label, low = 'Fewest', high = 'Most'] of LABELS) {
      this.#controls.set(name, new FilterControl(name, label, [low, high], range => {
        // A slider reports every value that it passes, so wait until it has settled.
        this.#set({ ...this.#filters, [name]: range }, 700);
      }));
    }
    find('#default').addEventListener('click', () => this.#set(DEFAULT_FILTERS));
    find('#clear').addEventListener('click', () => this.#set(FILTER_LIMITS));
    for (const button of this.#randoms) button.addEventListener('click', () => random(this.#buckets!, this.#filters));
    this.#update();
  }

  /** Fills the filters in once the list of levels has loaded. */
  show(buckets: readonly Bucket[]): void {
    this.#buckets = buckets;
    this.#update();
  }

  /** Changes the filters, and saves them. Announces how many levels match after a delay, in milliseconds. */
  #set(filters: Filters, delay?: number): void {
    this.#filters = filters;
    save(filters);
    this.#update();
    if (this.#buckets) announce(`${find('#count').textContent} levels match`, delay);
  }

  #update(): void {
    const buckets = this.#buckets ?? [];
    for (const [name, control] of this.#controls) control.show(this.#filters[name], histogram(buckets, this.#filters, name));
    const count = countMatches(buckets, this.#filters);
    if (this.#buckets) find('#count').textContent = number(count);
    for (const button of this.#randoms) button.disabled = count === 0;
  }
}

/** A histogram, with a slider beneath it for each end of the range. */
class FilterControl {
  readonly #range: HTMLElement;
  readonly #bars: HTMLElement[];
  readonly #sliders: HTMLElement;
  readonly #low: HTMLInputElement;
  readonly #high: HTMLInputElement;
  readonly #limits: readonly [number, number];

  constructor(name: Filter, label: string, [lowest, highest]: readonly [string, string], changed: (range: [number, number]) => void) {
    const [min, max] = this.#limits = FILTER_LIMITS[name];
    const slider = (end: string, value: number) => `<input type="range" aria-label="${end} ${label.toLowerCase()}" min="${min}" max="${max}" value="${value}">`;
    const field = document.createElement('fieldset');
    field.innerHTML = `
      <legend>${label}<span></span></legend>
      <div class="bars" aria-hidden="true">${'<i></i>'.repeat(max - min + 1)}</div>
      <div class="dual" style="--values: ${max - min + 1}">${slider(lowest, min)}${slider(highest, max)}</div>`;
    find('#filters').append(field);
    this.#range = find('legend span', field);
    this.#bars = [...field.querySelectorAll<HTMLElement>('.bars i')];
    this.#sliders = find('.dual', field);
    const [low, high] = field.querySelectorAll('input');
    [this.#low, this.#high] = [low, high];
    // The ends can meet, but not cross.
    low.addEventListener('input', () => changed([Math.min(low.valueAsNumber, high.valueAsNumber), high.valueAsNumber]));
    high.addEventListener('input', () => changed([low.valueAsNumber, Math.max(low.valueAsNumber, high.valueAsNumber)]));
  }

  show([low, high]: readonly [number, number], bars: readonly number[]): void {
    const [min] = this.#limits;
    this.#range.textContent = low === high ? String(low) : `${low} to ${high}`;
    // Heights follow the square root of the counts, so that rare levels can still be seen beside common ones.
    const tallest = Math.sqrt(Math.max(1, ...bars));
    this.#bars.forEach((bar, i) => {
      bar.style.height = `${Math.sqrt(bars[i]) / tallest * 100}%`;
      bar.classList.toggle('in', i + min >= low && i + min <= high);
    });
    this.#sliders.style.setProperty('--from', String((low - min) / bars.length));
    this.#sliders.style.setProperty('--to', String((high - min + 1) / bars.length));
    this.#low.valueAsNumber = low;
    this.#high.valueAsNumber = high;
  }
}
