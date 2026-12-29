import { countMatches, DEFAULT_FILTERS, FILTER_LIMITS, readFilters, type Bucket, type Filters } from '../catalogue/search.ts';
import { announce, find } from './dom.ts';
import { FilterControls } from './filters.ts';
import { recall, remember } from './memory.ts';

/** The filters that narrow down the levels, and the buttons that pick one of those that are left. */
export class SearchPanel {
  // A slider reports every value that it passes, so wait until it has settled.
  readonly #controls = new FilterControls(find('#filters'), change => this.#set({ ...this.#filters, ...change }, 700));
  /** The button that is always on the page, and the one in the message for a win. */
  readonly #randoms = [find<HTMLButtonElement>('#random'), find<HTMLButtonElement>('#win-random')];
  #buckets: readonly Bucket[] | null = null;
  /** These start as they were when they last changed. */
  #filters = readFilters(recall('filters'));

  /** `random` is called with the current filters, and only when at least 1 level matches them. */
  constructor(random: (buckets: readonly Bucket[], filters: Filters) => void) {
    find('#default').addEventListener('click', () => this.#set(DEFAULT_FILTERS));
    find('#clear').addEventListener('click', () => this.#set(FILTER_LIMITS));
    for (const button of this.#randoms) button.addEventListener('click', () => random(this.#buckets!, this.#filters));
    this.#update();
  }

  get filters(): Filters { return this.#filters; }

  /** Fills the filters in once the list of levels has loaded. */
  show(buckets: readonly Bucket[]): void {
    this.#buckets = buckets;
    this.#update();
  }

  /** Changes the filters, and saves them. Announces how many levels match after a delay, in milliseconds. */
  #set(filters: Filters, delay?: number): void {
    this.#filters = filters;
    remember('filters', JSON.stringify(filters));
    this.#update();
    if (this.#buckets) announce(`${find('#count').textContent} levels match`, delay);
  }

  #update(): void {
    const buckets = this.#buckets ?? [];
    this.#controls.show(buckets, this.#filters);
    const count = countMatches(buckets, this.#filters);
    if (this.#buckets) find('#count').textContent = count.toLocaleString('en-GB');
    for (const button of this.#randoms) button.disabled = count === 0;
  }
}
