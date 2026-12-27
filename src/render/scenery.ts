import {
  BoxGeometry, CanvasTexture, Color, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, PMREMGenerator,
  RepeatWrapping, Scene, Shape, SRGBColorSpace, Vector2, type Texture, type WebGLRenderer,
} from 'three';
import { EXIT_ROW, SIZE } from '../engine/board.ts';

// --- Barriers ---------------------------------------------------------------------------------------------------

/** Half of a barrier's width at the road, which is also how far its middle is from the edge of the board. */
const BARRIER = 0.21;

/** Concrete barriers around the board, with a gap at the end of the cabrio's lane and a short road leading away from it. */
export function barriers(): Group {
  const group = new Group();
  const profile = new Shape([[-0.17, 0], [-0.17, 0.06], [-0.105, 0.16], [-0.06, 0.46], [0.06, 0.46], [0.105, 0.16], [0.17, 0.06], [0.17, 0]].map(([x, y]) => new Vector2(x, y)));
  const concrete = ['#dedbd3', '#d3d0c8', '#e6e3dc'].map(color => new MeshStandardMaterial({ color, roughness: 0.92 }));
  const reflector = new MeshStandardMaterial({ color: '#ffb300', emissive: '#ff9a00', emissiveIntensity: 0.4 });
  let count = 0;

  /** Adds a line of barriers that starts at (x, z), and that runs to the right if it is `across`, or otherwise down. */
  const line = (x: number, z: number, length: number, pieces: number, across: boolean) => {
    const each = length / pieces;
    const body = new ExtrudeGeometry(profile, { depth: each - 0.07, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }).translate(0, 0.012, 0.035 - each / 2);
    const stud = new BoxGeometry(0.06, 0.03, 0.1);
    for (let i = 0; i < pieces; i++) {
      const piece = new Group();
      piece.add(new Mesh(body, concrete[count++ % concrete.length]));
      for (const along of [-0.28, 0.28]) {
        const mesh = new Mesh(stud, reflector);
        mesh.position.set(0, 0.485, along * each);
        piece.add(mesh);
      }
      const middle = (i + 0.5) * each;
      piece.position.set(across ? x + middle : x, 0, across ? z : z + middle);
      if (across) piece.rotation.y = Math.PI / 2;
      group.add(piece);
    }
  };

  const far = SIZE + BARRIER;
  line(-0.38, -BARRIER, SIZE + 0.76, 4, true);
  line(-0.38, far, SIZE + 0.76, 4, true);
  line(-BARRIER, -0.03, SIZE + 0.06, 4, false);
  line(far, -0.03, EXIT_ROW - 0.02, 1, false);
  line(far, EXIT_ROW + 1.05, SIZE - EXIT_ROW - 1.02, 2, false);
  line(SIZE + 0.38, EXIT_ROW - 0.22, 6.4, 4, true);
  line(SIZE + 0.38, EXIT_ROW + 1.22, 6.4, 4, true);
  group.traverse(object => { object.castShadow = object.receiveShadow = true; });
  return group;
}

// --- The road ---------------------------------------------------------------------------------------------------

function drawing(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width, height });
  return canvas.getContext('2d')!;
}

function texture({ canvas }: CanvasRenderingContext2D, repeat = 1): Texture {
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.set(repeat, repeat);
  return map;
}

function ground(width: number, height: number, material: MeshStandardMaterial): Mesh {
  const mesh = new Mesh(new PlaneGeometry(width, height).rotateX(-Math.PI / 2), material);
  mesh.receiveShadow = true;
  return mesh;
}

/** Asphalt that reaches far enough to fill the view when it is tilted. */
export function asphalt(): Mesh {
  // The texture covers 5 cells, and repeats without a visible seam.
  const size = 1000;
  const extent = 60;
  const context = drawing(size, size);
  let seed = 7;
  const random = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
  context.fillStyle = '#4d5158';
  context.fillRect(0, 0, size, size);
  for (let i = 0; i < 6000; i++) {
    context.fillStyle = ['#8d939c', '#2c2f34', '#6b7079'][i % 3];
    context.globalAlpha = 0.1 + random() * 0.3;
    const [speck, x, y] = [2.4 + random() * 5.2, random() * size, random() * size];
    // Specks that cross an edge carry on at the opposite one, which is what hides the seam.
    for (const dx of [0, -size]) for (const dy of [0, -size]) context.fillRect(x + dx, y + dy, speck, speck);
  }
  return ground(extent, extent, new MeshStandardMaterial({ map: texture(context, extent / 5), roughness: 0.95 }));
}

/** The painted markings: a dashed line on each side of the cabrio's lane, a cross at each cell corner, and EXIT. */
export function markings(): Mesh {
  const [width, height, margin, detail] = [SIZE + 7, SIZE + 0.8, 0.4, 200];
  const context = drawing(width * detail, height * detail);
  context.scale(detail, detail);
  context.translate(margin, margin);

  // Each dash is centred on a cell, so that the gaps line up with the crosses.
  context.strokeStyle = context.fillStyle = '#ffc91f';
  context.lineWidth = 0.085;
  context.setLineDash([0.56, 0.44]);
  context.beginPath();
  for (const z of [EXIT_ROW, EXIT_ROW + 1]) {
    context.moveTo(0.22, z);
    context.lineTo(SIZE + 6.5, z);
  }
  context.stroke();

  context.strokeStyle = 'rgb(255 255 255 / 42%)';
  context.lineWidth = 0.035;
  context.setLineDash([]);
  context.beginPath();
  for (let x = 0; x <= SIZE; x++) {
    for (let z = 0; z <= SIZE; z++) {
      context.moveTo(x - 0.09, z);
      context.lineTo(x + 0.09, z);
      context.moveTo(x, z - 0.09);
      context.lineTo(x, z + 0.09);
    }
  }
  context.stroke();

  context.font = '800 0.7px "Barlow Condensed", "Arial Narrow", sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.translate(SIZE + 0.95, EXIT_ROW + 0.54);
  context.scale(0.82, 1.05);
  context.fillText('EXIT', 0, 0);

  const mesh = ground(width, height, new MeshStandardMaterial({ map: texture(context), roughness: 0.95, transparent: true, depthWrite: false }));
  mesh.position.set(width / 2 - margin, 0.002, height / 2 - margin);
  return mesh;
}

// --- Reflections ------------------------------------------------------------------------------------------------

/** A glowing box for shiny surfaces to reflect. `turn` is in radians, around the vertical. */
type Panel = readonly [x: number, y: number, z: number, width: number, height: number, depth: number, brightness: number, turn?: number];

/** Builds surroundings out of panels. `blur` is in radians. */
function surroundings(renderer: WebGLRenderer, background: string, panels: readonly Panel[], blur: number): Texture {
  const scene = new Scene();
  scene.background = new Color(background);
  for (const [x, y, z, width, height, depth, brightness, turn = 0] of panels) {
    const mesh = new Mesh(new BoxGeometry(width, height, depth), new MeshBasicMaterial({ color: new Color(brightness, brightness, brightness * 0.95) }));
    mesh.position.set(x, y, z);
    mesh.rotation.y = turn;
    scene.add(mesh);
  }
  const generator = new PMREMGenerator(renderer);
  const { texture: map } = generator.fromScene(scene, blur);
  generator.dispose();
  return map;
}

/** What paint, glass, and chrome reflect: a bright sky, with panels around the horizon for when the view is tilted. */
export const sky = (renderer: WebGLRenderer) => surroundings(renderer, '#7f8ea0', [
  [0, 9, 0, 1.3, 0.2, 14, 1.5], [-1.9, 9, 0, 0.8, 0.2, 14, 9], [2.3, 9, 0, 0.9, 0.2, 14, 7],
  [-5.5, 7, -3, 1.6, 0.2, 7, 8], [7, 8, 2, 1.6, 0.2, 8, 5], [0, 7, 7, 8, 0.2, 1.2, 5], [0, 7, -8, 9, 0.2, 1.4, 4],
  [0, 2.5, 11, 16, 3, 0.2, 2.4], [0, 2.5, -11, 16, 3, 0.2, 2.4], [12, 2.5, 0, 0.2, 3, 16, 2.4], [-12, 2.5, 0, 0.2, 3, 16, 2.4],
  [0, -4, 0, 20, 0.2, 20, 0.25],
], 0.01);

/**
 * What the cabrio's gold reflects: a warm, dim studio, with 1 broad and 1 narrow light slanting overhead. A smooth panel
 * gathers in a wide sweep of its surroundings, so more lights than this would look like wood grain. Reflections depend
 * on where the cabrio is, so the highlights slide across it as it drives.
 */
export const studio = (renderer: WebGLRenderer) => surroundings(renderer, '#a5997f', [
  [0, 9.4, 0, 12, 0.2, 14, 0.62], [-2.3, 9, 0, 1.7, 0.2, 18, 2.6, 0.6], [2.6, 9, 0, 0.6, 0.2, 18, 4.5, 0.6],
  [0, 3.2, 11, 18, 1.8, 0.2, 5], [0, 3.2, -11, 18, 1.8, 0.2, 5], [12, 3, 0, 0.2, 1.6, 16, 4], [-12, 3, 0, 0.2, 1.6, 16, 4],
], 0.05);
