import { MAX_TILT } from '../render/camera.ts';
import type { BoardView } from './board-view.ts';
import { reducedMotion } from './dom.ts';

/** How far someone has to scroll to tilt the view all the way, in pixels. */
const WHOLE_WAY = 600;
/** How many pixels there are to each unit that a browser can measure scrolling in, which are pixels, lines, and pages. */
const UNITS = [1, 16, 400];
/** How long the view takes to cover about two thirds of what is left of the way, in milliseconds. */
const EASE = 50;
/** How close to the end of the way counts as being there, in radians. */
const CLOSE = 0.001;

/**
 * Tilts the view when someone scrolls up, and returns it to overhead when they scroll down. It glides, because each click of a
 * wheel is a large step. Calls `tilted` whenever the view has moved. Returns a function that stops it where it is.
 */
export function listenToScroll(view: BoardView, tilted: () => void): () => void {
  let target: number | null = null;
  let gliding = false;

  const glide = async () => {
    gliding = true;
    for (let last = performance.now(); ;) {
      const now = await new Promise(requestAnimationFrame);
      if (target === null) break;
      const left = reducedMotion() ? 0 : (target - view.tilt) * Math.exp(-Math.max(0, now - last) / EASE);
      last = now;
      const there = Math.abs(left) < CLOSE;
      view.look(there ? target : target - left, view.turn);
      if (there) target = null;
      tilted();
    }
    gliding = false;
  };

  view.canvas.addEventListener('wheel', event => {
    // A pinch on a trackpad arrives as scrolling with Ctrl held, and is for the browser to zoom the page with.
    if (event.ctrlKey || !event.deltaY) return;
    event.preventDefault();
    const pixels = event.deltaY * UNITS[event.deltaMode];
    target = Math.max(0, Math.min(MAX_TILT, (target ?? view.tilt) - pixels / WHOLE_WAY * MAX_TILT));
    if (!gliding) void glide();
  }, { passive: false });

  return () => { target = null; };
}
