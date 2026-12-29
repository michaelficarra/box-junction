import { FILTER_LIMITS, histogram, type Bucket, type Filter, type Filters } from '../catalogue/search.ts';
import { find } from './dom.ts';

/** The filters in order, with a word for each end of the ones that do not count anything. */
const LABELS: readonly (readonly [name: Filter, label: string, low?: string, high?: string])[] = [
  ['difficulty', 'Difficulty', 'Lowest', 'Highest'], ['trucks', 'Trucks'], ['cars', 'Cars'], ['cones', 'Cones'],
];

/** A control for each of the filters. */
export class FilterControls {
  readonly #controls = new Map<Filter, FilterControl>();

  /** Adds the controls to an element. `changed` is called with 1 filter and its new range, for every value that a slider passes. */
  constructor(root: HTMLElement, changed: (change: Partial<Filters>) => void) {
    for (const [name, label, low = 'Fewest', high = 'Most'] of LABELS) {
      this.#controls.set(name, new FilterControl(name, label, [low, high], root, range => changed({ [name]: range })));
    }
  }

  show(buckets: readonly Bucket[], filters: Filters): void {
    for (const [name, control] of this.#controls) control.show(filters[name], histogram(buckets, filters, name));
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

  constructor(name: Filter, label: string, [lowest, highest]: readonly [string, string], root: HTMLElement, changed: (range: readonly [number, number]) => void) {
    const [min, max] = this.#limits = FILTER_LIMITS[name];
    const slider = (end: string, value: number) => `<input type="range" aria-label="${end} ${label.toLowerCase()}" min="${min}" max="${max}" value="${value}">`;
    const field = document.createElement('fieldset');
    field.innerHTML = `
      <legend>${label}<span></span></legend>
      <div class="bars" aria-hidden="true">${'<i></i>'.repeat(max - min + 1)}</div>
      <div class="dual" style="--values: ${max - min + 1}">${slider(lowest, min)}${slider(highest, max)}</div>`;
    root.append(field);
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
