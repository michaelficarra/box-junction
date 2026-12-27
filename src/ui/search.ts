import { countMatches, DEFAULT_FILTERS, FILTER_LIMITS, histogram, type Bucket, type Filter, type Filters } from '../catalogue/search.ts';
import { announce, find } from './dom.ts';

const LABELS: readonly (readonly [name: Filter, label: string])[] = [['moves', 'Required moves'], ['trucks', 'Trucks'], ['cars', 'Cars'], ['cones', 'Cones']];
/** The width of a slider's thumb in the stylesheet, which its middle can only come within half of from either end. */
const THUMB = 24;

const number = (value: number) => value.toLocaleString('en-GB');

/** The panel that narrows down the levels. */
export class SearchPanel {
  readonly #controls = new Map<Filter, FilterControl>();
  /** The panel's own button, and the one in the message for a win. */
  readonly #randoms = [find<HTMLButtonElement>('#random'), find<HTMLButtonElement>('#win-random')];
  #buckets: readonly Bucket[] | null = null;
  #filters = DEFAULT_FILTERS;

  /** `random` is called with the current filters, and only when at least 1 level matches them. */
  constructor(random: (buckets: readonly Bucket[], filters: Filters) => void) {
    for (const [name, label] of LABELS) {
      this.#controls.set(name, new FilterControl(name, label, range => {
        this.#filters = { ...this.#filters, [name]: range };
        this.#update();
        // A slider reports every value that it passes, so wait until it has settled.
        if (this.#buckets) announce(`${find('#count').textContent} levels match`, 700);
      }));
    }
    find('#default').addEventListener('click', () => this.#set(DEFAULT_FILTERS));
    find('#clear').addEventListener('click', () => this.#set(FILTER_LIMITS));
    for (const button of this.#randoms) button.addEventListener('click', () => random(this.#buckets!, this.#filters));
    this.#update();
  }

  /** Fills the panel in once the list of levels has loaded. */
  show(buckets: readonly Bucket[]): void {
    this.#buckets = buckets;
    this.#update();
  }

  #set(filters: Filters): void {
    this.#filters = filters;
    this.#update();
    if (this.#buckets) announce(`${find('#count').textContent} levels match`);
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

  constructor(name: Filter, label: string, changed: (range: [number, number]) => void) {
    const [min, max] = this.#limits = FILTER_LIMITS[name];
    const slider = (end: string, value: number) => `<input type="range" aria-label="${end} ${label.toLowerCase()}" min="${min}" max="${max}" value="${value}">`;
    const field = document.createElement('fieldset');
    field.innerHTML = `
      <legend>${label}<span></span></legend>
      <div class="bars" aria-hidden="true">${'<i></i>'.repeat(max - min + 1)}</div>
      <div class="dual">${slider('Fewest', min)}${slider('Most', max)}</div>`;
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
    const [min, max] = this.#limits;
    this.#range.textContent = low === high ? String(low) : `${low} to ${high}`;
    // Heights follow the square root of the counts, so that rare levels can still be seen beside common ones.
    const tallest = Math.sqrt(Math.max(1, ...bars));
    this.#bars.forEach((bar, i) => {
      bar.style.height = `${Math.sqrt(bars[i]) / tallest * 100}%`;
      bar.classList.toggle('in', i + min >= low && i + min <= high);
    });
    const place = (value: number) => `calc(${THUMB / 2}px + (100% - ${THUMB}px) * ${(value - min) / (max - min)})`;
    this.#sliders.style.setProperty('--from', place(low));
    this.#sliders.style.setProperty('--to', place(high));
    this.#low.valueAsNumber = low;
    this.#high.valueAsNumber = high;
    // Where both ends meet at the top, the lower one has to be in front, because it is the only one that can move away.
    this.#low.style.zIndex = low === max ? '1' : '0';
  }
}
