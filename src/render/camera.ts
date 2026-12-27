import { PerspectiveCamera, Plane, Raycaster, Vector2, Vector3, type Object3D, type Ray } from 'three';
import { SIZE, type Board } from '../engine/board.ts';

/** The furthest that the view can tilt away from straight down, in radians. */
export const MAX_TILT = 0.6;

/** The part of the ground that is always in view: the board, its barriers, and the start of the way out. */
export const VISIBLE = { left: -0.5, right: SIZE + 1.55, top: -0.5, bottom: SIZE + 0.5 };

/** The height at which a pointer is taken to touch a vehicle, which is about that of a bonnet. */
const TOUCH_HEIGHT = 0.3;

/** A place on the screen, from -1 to 1 in both directions, with y pointing up. */
type ScreenPoint = Pick<Vector2, 'x' | 'y'>;

/** The camera above the board, and the way back from a place on the screen to what is under it. */
export class BoardCamera {
  readonly camera = new PerspectiveCamera(24, 1, 1, 90);
  readonly #caster = new Raycaster();

  /** Points the camera from an angle of `tilt` away from straight down, at the distance where the visible area just fits. */
  frame(ratio: number, tilt: number): void {
    const { camera } = this;
    const { left, right, top, bottom } = VISIBLE;
    const aim = new Vector3((left + right) / 2, 0, (top + bottom) / 2);
    const away = new Vector3(0, Math.cos(tilt), Math.sin(tilt));
    const corners = [left, right].flatMap(x => [top, bottom].map(z => new Vector3(x, 0, z)));
    const project = () => corners.map(corner => corner.clone().project(camera));
    const place = (distance: number) => {
      camera.position.copy(aim).addScaledVector(away, distance);
      camera.lookAt(aim);
      camera.updateMatrixWorld();
    };
    camera.aspect = ratio;
    camera.up.set(0, 0, -1);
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

    // Perspective makes a tilted board look larger at the bottom, so aiming at its centre would waste space. Each round
    // aims closer to the middle of what is actually visible.
    fit();
    for (let round = 0; round < 6; round++) {
      const heights = project().map(({ y }) => y);
      aim.z -= (Math.max(...heights) + Math.min(...heights)) / 4 * (bottom - top);
      fit();
    }
  }

  /**
   * Finds the vehicle under a place on the screen, given the model of each one. Where only the road is in view, the vehicle
   * whose cells it is in counts as well, because a finger can easily miss by a little.
   */
  vehicleAt(point: ScreenPoint, models: readonly Object3D[], { vehicles, positions }: Pick<Board, 'vehicles' | 'positions'>): number | null {
    const ray = this.#ray(point);
    let found: number | null = null;
    let nearest = Infinity;
    models.forEach((model, i) => {
      const distance = this.#caster.intersectObject(model)[0]?.distance ?? Infinity;
      if (distance < nearest) [found, nearest] = [i, distance];
    });
    if (found !== null) return found;

    const road = ray.intersectPlane(new Plane(new Vector3(0, 1, 0), 0), new Vector3());
    if (!road) return null;
    const beside = vehicles.findIndex(({ vertical, line, length }, i) => {
      const [along, across] = vertical ? [road.z, road.x] : [road.x, road.z];
      return Math.floor(across) === line && along >= positions[i] && along < positions[i] + length;
    });
    return beside < 0 ? null : beside;
  }

  /** Finds the place on the board under a place on the screen, at the height where a pointer touches a vehicle. */
  placeAt(point: ScreenPoint): Vector3 | null {
    return this.#ray(point).intersectPlane(new Plane(new Vector3(0, 1, 0), -TOUCH_HEIGHT), new Vector3());
  }

  #ray({ x, y }: ScreenPoint): Ray {
    this.#caster.setFromCamera(new Vector2(x, y), this.camera);
    return this.#caster.ray;
  }
}
