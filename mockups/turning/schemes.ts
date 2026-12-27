/** Everything about a drag that a scheme can go by. Distances are in cells, and turns are in quarters, anticlockwise. */
export interface Motion {
  right: number;
  up: number;
  /** How far the pointer has gone around the middle of the board, as if turning a wheel. */
  around: number;
  /** Whether the drag began nearer to the bottom of the screen than the middle. */
  low: boolean;
  /** Whether the drag began beyond the edge of the board. */
  outside: boolean;
  /** Whether the drag set off more to the left or right than up or down. */
  sideways: boolean;
  /** Whether the drag set off more around the middle of the board than towards or away from it. */
  circling: boolean;
  /** Whether 2 fingers are down, or the Shift key is. */
  second: false | 'finger' | 'key';
}

/** A way for drags to move the view. */
export interface Scheme {
  id: string;
  name: string;
  how: string;
  /** Returns how many quarters the board turns, before any notches, and how many cells of dragging up the tilt is worth. */
  move(motion: Motion): { turn: number; tilt: number };
  /** Whether the board always comes to rest where it is straight. */
  settles?: boolean;
  /** Whether the grabbed point stays exactly between the middle and the pointer, which leaves tilting to the scroll wheel. */
  grips?: boolean;
}

/** How many cells a drag to the side has to cover to turn the board by a quarter. */
const QUARTER = 4;

export const SCHEMES: readonly Scheme[] = [
  {
    id: 'now', name: 'As it is now',
    how: 'The road goes with the pointer. Drag right above the middle, and the board turns clockwise. Drag right below it, and the board turns anticlockwise.',
    move: ({ right, up, low }) => ({ turn: right / QUARTER * (low ? 1 : -1), tilt: up }),
  },
  {
    id: 'near-side', name: 'Near side follows',
    how: 'Drag right anywhere, and the near side of the board goes right. Most 3D viewers work like this.',
    move: ({ right, up }) => ({ turn: right / QUARTER, tilt: up }),
  },
  {
    id: 'far-side', name: 'Far side follows',
    how: 'Drag right anywhere, and the far side of the board goes right. This is number 2 in reverse.',
    move: ({ right, up }) => ({ turn: -right / QUARTER, tilt: up }),
  },
  {
    id: 'one-at-a-time', name: 'One thing at a time',
    how: 'Like number 2, but each drag only turns or only tilts. The way that it sets off decides which.',
    move: ({ right, up, sideways }) => (sideways ? { turn: right / QUARTER, tilt: 0 } : { turn: 0, tilt: up }),
  },
  {
    id: 'wheel', name: 'Steering wheel',
    how: 'The spot you grab goes around the middle with the pointer, from any side. To tilt, begin above or below the middle, and drag straight up or down.',
    move: ({ around, up, circling, sideways }) => (circling || sideways ? { turn: around, tilt: 0 } : { turn: 0, tilt: up }),
  },
  {
    id: 'rim', name: 'Rim turns, road tilts',
    how: 'Begin outside the barriers, and drag around the board to turn it like a wheel. Begin inside them, and drag up or down to tilt.',
    move: ({ around, up, outside }) => (outside ? { turn: around, tilt: 0 } : { turn: 0, tilt: up }),
  },
  {
    id: 'quarters', name: 'Quarter turns',
    how: 'Like number 4, but the board always comes to rest straight. A short flick to the side turns it by a quarter.',
    move: ({ right, up, sideways }) => (sideways ? { turn: right / QUARTER, tilt: 0 } : { turn: 0, tilt: up }),
    settles: true,
  },
  {
    id: 'twist', name: '2-finger twist',
    how: 'On a touch screen, twist with 2 fingers to turn, or drag up or down with 1 to tilt. With a mouse, hold Shift and drag sideways to turn.',
    move: ({ right, up, around, second }) => {
      if (second === 'finger') return { turn: around, tilt: 0 };
      return second === 'key' ? { turn: right / QUARTER, tilt: 0 } : { turn: 0, tilt: up };
    },
  },
  {
    id: 'grabbed-point', name: 'Grabbed point follows',
    how: 'The point you grab stays between the pointer and the middle of the board. To tilt, use the scroll wheel, or move 2 fingers up or down.',
    move: ({ around }) => ({ turn: around, tilt: 0 }),
    grips: true,
  },
];
