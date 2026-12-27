import { find } from './dom.ts';

/** Lets the About button open its dialog, and a click outside the dialog close it. */
export function openAbout(): void {
  const dialog = find<HTMLDialogElement>('#about');
  find('#about-open').addEventListener('click', () => dialog.showModal());

  // Browsers with `closedby` do the rest by themselves.
  if ('closedBy' in HTMLDialogElement.prototype) return;
  const isOutside = ({ clientX, clientY }: PointerEvent) => {
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    return clientX < left || clientX > right || clientY < top || clientY > bottom;
  };
  // Both ends of the click have to be outside, so that selecting text and letting go beyond the edge does not count.
  let pressed = false;
  dialog.addEventListener('pointerdown', event => { pressed = isOutside(event); });
  dialog.addEventListener('pointerup', event => { if (pressed && isOutside(event)) dialog.close(); });
}
