/** Finds an element that `index.html` promises to have. */
export function find<Type extends Element = HTMLElement>(selector: string, root: ParentNode = document): Type {
  const element = root.querySelector<Type>(selector);
  if (!element) throw new Error(`The page has no ${selector}`);
  return element;
}

/** Whether the person has asked for less movement, which can change while the page is open. */
const still = matchMedia('(prefers-reduced-motion: reduce)');
export const reducedMotion = () => still.matches;

let pending: number | undefined;

/** Tells a screen reader something. When there are several things in quick succession, only the last is said. */
export function announce(text: string, delay = 60): void {
  const region = find('#announce');
  // Emptying the region first means that saying the same thing twice still counts as a change.
  region.textContent = '';
  clearTimeout(pending);
  pending = window.setTimeout(() => { region.textContent = text; }, delay);
}

/** Adds to what a screen reader was last told, which it may not have got to yet. */
export function announceMore(text: string): void {
  // This waits as long as `announce` does, so it still comes second if both are called at once.
  setTimeout(() => { find('#announce').append(` ${text}`); }, 60);
}
