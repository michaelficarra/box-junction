import { SIZE, type Board, type Vehicle } from '../engine/board.ts';

// Small maps of levels, for printing. Everything on them is a shape, because browsers leave out backgrounds when they print.
// A map is measured in cells, from the top left corner of the board.

const BLACK = '#000';
const WHITE = '#fff';
const GREY = '#999';
/** How wide the outlines are. */
const LINE = 0.07;
/** How far the outline of a vehicle is inside its cells. */
const INSET = 0.09 + LINE / 2;
/** How far apart the lines of the hatching are, along the edge of a truck. */
const HATCH = 0.311;

const cells = Array.from({ length: SIZE }, (_, i) => i + 0.5);
/** The empty board, whose edge opens towards the exit, and a dot in each cell that shows wherever nothing covers it. */
const ROAD = cells.flatMap(y => cells.map(x => `<circle cx="${x}" cy="${y}" r=".07" fill="${GREY}"/>`)).join('')
  + `<path d="M6.75 2H6V0H0v6h6V3h.75" fill="none" stroke="${BLACK}" stroke-width="${LINE}"/>`;

const round = (value: number) => Number(value.toFixed(3));

/** Draws a board, or an empty one while the level is still on its way. The name is for screen readers. */
export function drawMap(board: Board | null, name: string): string {
  const vehicles = board?.vehicles.map((vehicle, i) => drawVehicle(vehicle, board.positions[i])) ?? [];
  const cones = board?.cones.map(cell => drawCone(cell % SIZE + 0.5, Math.floor(cell / SIZE) + 0.5)) ?? [];
  // The way out sticks out on the right, but the board is still nearly in the middle.
  return `<svg viewBox="-.2 -.2 6.95 6.4" role="img" aria-label="${name}">${ROAD}${vehicles.join('')}${cones.join('')}</svg>`;
}

function drawVehicle({ kind, vertical, line, length }: Vehicle, position: number): string {
  const [x, y, width, height] = vertical ? [line, position, 1, length] : [position, line, length, 1];
  const body = `<rect x="${round(x + INSET)}" y="${round(y + INSET)}" width="${round(width - 2 * INSET)}" height="${round(height - 2 * INSET)}" rx=".2" fill="${kind === 'cabrio' ? BLACK : WHITE}" stroke="${BLACK}" stroke-width="${LINE}"/>`;
  if (kind === 'cabrio') return `${body}<path class="star" transform="translate(${x + 1} ${y + 0.5}) scale(.3)" d="M0-1 .29-.4.95-.31.48.15.59.81 0 .5-.59.81-.48.15-.95-.31-.29-.4z" fill="${WHITE}"/>`;
  return kind === 'truck' ? body + hatch(x, y, width, height) : body;
}

/** Fills a truck with diagonal lines. Lines of its own print more sharply than a pattern, which some browsers turn into a picture. */
function hatch(x: number, y: number, width: number, height: number): string {
  // The ends of the lines are under the outline, but not so far that they show beyond its round corners.
  const inset = INSET + 0.04;
  const [across, down] = [width - 2 * inset, height - 2 * inset];
  // Each line has the same sum of its distances from the left and from the top. The first and the last are equally far from their corners.
  const count = Math.floor((across + down) / HATCH) - 1;
  const first = (across + down - count * HATCH) / 2;
  const lines = Array.from({ length: count + 1 }, (_, i) => {
    const sum = first + i * HATCH;
    const [right, bottom] = [Math.min(sum, across), Math.min(sum, down)];
    return `M${round(x + inset + right)} ${round(y + inset + sum - right)}L${round(x + inset + sum - bottom)} ${round(y + inset + bottom)}`;
  });
  return `<path class="hatch" d="${lines.join('')}" stroke="${BLACK}" stroke-width=".075"/>`;
}

function drawCone(x: number, y: number): string {
  return `<path class="cone" d="M${x} ${round(y - 0.3)}l.33.58h-.66zM${round(x - 0.13)} ${round(y + 0.06)}h.26" fill="${WHITE}" stroke="${BLACK}" stroke-width=".08" stroke-linejoin="round"/>`;
}
