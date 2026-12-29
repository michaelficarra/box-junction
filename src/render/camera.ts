import { PerspectiveCamera, Plane, Raycaster, Vector2, Vector3, type Object3D, type Ray } from 'three';
import { EXIT_ROW, SIZE } from '../engine/board.ts';
import type { Spot } from './models.ts';

/** The furthest that the view can tilt away from straight down, in radians. Any further, and vehicles hide too much of each other. */
export const MAX_TILT = Math.PI / 4;

/** How far the way out is painted from the edge of the board, up to the tip of its arrow. All of it has to be in view. */
export const WAY_OUT = 1.58;

/** The place on the road that the board turns around. It is nearer to the exit than the middle is, to show more of the way out. */
export const PIVOT = new Vector3(SIZE / 2 + 0.1, 0, SIZE / 2);

/**
 * The circles around the pivot that have to be in view, so that nothing goes out of view as it turns. The one on the road
 * goes just beyond the tip of the arrow, and well around the corners of the board. The other goes around the tops of the
 * vehicles, which do not quite fill their cells.
 */
const CIRCLES = [{ height: 0, radius: Math.hypot(SIZE + WAY_OUT - PIVOT.x, EXIT_ROW + 0.5 - PIVOT.z) + 0.05 }, { height: 1.15, radius: 4.15 }];
/** How far around each circle there is a point to check, in radians. */
const STEP = Math.PI / 12;

/** How many cells of the road are in view from overhead, along the shorter side of the area that the circles have to fit in. */
const ACROSS = 2 * CIRCLES[0].radius;

/** The surface that everything stands on. */
const ROAD = new Plane(new Vector3(0, 1, 0), 0);
/** How far the road inside the barriers goes beyond the edge of the board, at most. Any further out is under a barrier or outside. */
const STRIP = 0.2;
/** How close to the pivot a place can be before it is in no particular direction from it, in cells. */
const HUB = 0.1;
/** The height at which a pointer is taken to touch a vehicle, which is about that of a bonnet. */
const TOUCH_HEIGHT = 0.3;

/** A part of the canvas, in pixels from its top left corner. */
export interface Area { left: number; top: number; width: number; height: number }

/** Works out how many pixels wide a cell is from overhead, when the board fits in an area. */
export const cellSize = ({ width, height }: Area) => Math.min(width, height) / ACROSS;

/** A place on the screen, from -1 to 1 in both directions, with y pointing up. */
type ScreenPoint = Pick<Vector2, 'x' | 'y'>;

/** The camera above the board, and the way back from a place on the screen to what is under it. */
export class BoardCamera {
  readonly camera = new PerspectiveCamera(24, 1, 1, 90);
  readonly #caster = new Raycaster();

  /**
   * Points the camera from an angle of `tilt` away from straight down, at the distance where the board just fits in the
   * clear part of the canvas. More of the road fills the rest, behind whatever the page has there.
   * The board appears to have turned anticlockwise by `turn` quarters, because the camera goes around it the other way. It
   * turns like a turntable, without any change to how far away it is.
   */
  frame(clear: Area, canvas: Pick<Area, 'width' | 'height'>, tilt: number, turn: number): void {
    const { camera } = this;
    const aim = PIVOT.clone();
    // These are the directions along the ground that point up and to the right on the screen.
    const angle = turn * Math.PI / 2;
    const up = new Vector3(Math.sin(angle), 0, -Math.cos(angle));
    const across = new Vector3(Math.cos(angle), 0, Math.sin(angle));
    const away = new Vector3(0, Math.cos(tilt), 0).addScaledVector(up, -Math.sin(tilt));
    // These points go around with the camera, so they look the same however far the board is turned.
    const rims = CIRCLES.flatMap(({ height, radius }) => Array.from({ length: 2 * Math.PI / STEP }, (_, i) => (
      PIVOT.clone().addScaledVector(across, radius * Math.cos(i * STEP)).addScaledVector(up, radius * Math.sin(i * STEP)).setY(height)
    )));
    const project = () => rims.map(point => point.clone().project(camera));
    const place = (distance: number) => {
      camera.position.copy(aim).addScaledVector(away, distance);
      camera.lookAt(aim);
      camera.updateMatrixWorld();
    };
    // Until the end, this is a camera for the clear part alone.
    camera.clearViewOffset();
    camera.aspect = clear.width / clear.height;
    camera.up.copy(up);
    camera.updateProjectionMatrix();

    const fit = () => {
      let [near, far] = [2, 80];
      for (let i = 0; i < 18; i++) {
        const middle = (near + far) / 2;
        place(middle);
        if (project().every(({ x, y }) => Math.abs(x) <= 1 && Math.abs(y) <= 1)) far = middle; else near = middle;
      }
      place(far);
    };

    // Perspective makes whatever is nearest look larger, so aiming at the centre of a tilted board would waste space. Each
    // round aims closer to the middle of what is actually visible.
    fit();
    for (let round = 0; round < 6; round++) {
      const heights = project().map(({ y }) => y);
      aim.addScaledVector(up, (Math.max(...heights) + Math.min(...heights)) / 4 * ACROSS);
      fit();
    }
    camera.setViewOffset(clear.width, clear.height, -clear.left, -clear.top, canvas.width, canvas.height);
  }

  /**
   * Finds which vehicle or cone is under a place on the screen, given the model of each one and the cells that it takes up.
   * Where only the road is in view, the one whose cells it is in counts as well, because a finger can easily miss by a little.
   */
  partAt(point: ScreenPoint, models: readonly Object3D[], spots: readonly Spot[]): number | null {
    this.#ray(point);
    let found: number | null = null;
    let nearest = Infinity;
    models.forEach((model, i) => {
      const distance = this.#caster.intersectObject(model)[0]?.distance ?? Infinity;
      if (distance < nearest) [found, nearest] = [i, distance];
    });
    if (found !== null) return found;

    const road = this.roadAt(point);
    if (!road) return null;
    const beside = spots.findIndex(({ vertical, line, length, position }) => {
      const [along, across] = vertical ? [road.z, road.x] : [road.x, road.z];
      return Math.floor(across) === line && along >= position && along < position + length;
    });
    return beside < 0 ? null : beside;
  }

  /** Finds the place on the road under a place on the screen. */
  roadAt(point: ScreenPoint): Vector3 | null {
    return this.#ray(point).intersectPlane(ROAD, new Vector3());
  }

  /** Finds the place on the board under a place on the screen, at the height where a pointer touches a vehicle. */
  placeAt(point: ScreenPoint): Vector3 | null {
    return this.#ray(point).intersectPlane(new Plane(new Vector3(0, 1, 0), -TOUCH_HEIGHT), new Vector3());
  }

  /** Whether a place on the screen is outside the board, given the barriers around it, which are outside as well. */
  isOutside(point: ScreenPoint, barriers: Object3D): boolean {
    const road = this.roadAt(point);
    if (!road || Math.min(road.x, road.z) < -STRIP || Math.max(road.x, road.z) > SIZE + STRIP) return true;
    // When the view is tilted, a barrier can be in front of the road inside.
    return this.#caster.intersectObject(barriers).length > 0;
  }

  /**
   * Finds how far around the pivot the road under a place on the screen is, in quarter turns anticlockwise from the direction
   * of the exit. Returns `null` at the pivot itself.
   */
  angleAt(point: ScreenPoint): number | null {
    const road = this.roadAt(point);
    if (!road) return null;
    const [right, up] = [road.x - PIVOT.x, PIVOT.z - road.z];
    return Math.hypot(right, up) < HUB ? null : Math.atan2(up, right) / (Math.PI / 2);
  }

  /** Finds where a place on the road is on the screen. */
  onScreen(x: number, z: number): ScreenPoint {
    return new Vector3(x, 0, z).project(this.camera);
  }

  #ray({ x, y }: ScreenPoint): Ray {
    this.#caster.setFromCamera(new Vector2(x, y), this.camera);
    return this.#caster.ray;
  }
}
