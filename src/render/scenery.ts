import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, DataTexture, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry,
  PMREMGenerator, RepeatWrapping, Scene, SRGBColorSpace, Texture, Vector2, Vector3, type WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EXIT_ROW, SIZE } from '../engine/board.ts';
import { WAY_OUT } from './camera.ts';
import { hoop, loft } from './shapes.ts';

/** Returns a source of numbers from 0 to 1 that look random, but that are the same every time. */
export function dice(seed: number): () => number {
  return () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
}

/** Where the sun shines from, and what it shines at. */
export const SUN = { from: new Vector3(-1.5, 10, -2.5), at: new Vector3(3.5, 0, 3) } as const;

// --- Barriers ---------------------------------------------------------------------------------------------------

/** How far the middle of a barrier is from the edge of the board, which leaves a strip of road between them. */
const BARRIER = 0.31;
/** How long every barrier is. */
export const LENGTH = 1.53;
/** How far apart the barriers in a row are, which is close enough for the loops at their ends to meet. */
const GAP = 0.08;
/** 1 side of a barrier's outline, from the road up, as how far out it is and how high. The ends are slightly smaller, to round them off. */
export const OUTLINE = {
  middle: [[0.182, 0], [0.182, 0.0756], [0.1165, 0.1764], [0.0703, 0.484]],
  end: [[0.17, 0.012], [0.17, 0.072], [0.105, 0.172], [0.06, 0.472]],
} as const;
/** The slots through the bottom of a barrier, for the forks of a forklift: how far each is from the middle, and its size. */
const SLOT = { from: 0.3, width: 0.2, height: 0.065 };
/** Half of the thickness of the steel bar in a barrier's loops. */
const BAR = 0.013;
/** How high a barrier is. */
export const TOP = 0.484;
/** The size of the tile that a barrier unfolds into, in cells: along it, and then over it. */
export const TILE = [2.5, 1.35] as const;
/** How the tiles are laid out in the picture of the concrete, which `tools/scenery/barriers/` paints. Each barrier has a tile of its own. */
export const SHEET = { columns: 5, rows: 4 } as const;

/**
 * Concrete barriers around the board, with a gap at the end of the cabrio's lane and a short road leading away from it.
 * Each stands very slightly out of line, but always clear of the road.
 */
export function barriers(textures: Readonly<Record<'steel' | 'sheeting', Texture>>): Group {
  const group = new Group();
  const random = dice(11);
  const cast = castBarrier();
  // The loops at each end lie flat, at heights that let them interlock with the next barrier's, so that a pin could hold
  // them together. The loop on top is for lifting.
  const joints = mergeGeometries([[1, 0.21], [1, 0.33], [-1, 0.27], [-1, 0.39]].map(([end, height]) => (
    hoop(0.09, 0.045, BAR).rotateX(end * Math.PI / 2).translate(0, height, end * LENGTH / 2)
  )));
  const handle = hoop(0.17, 0.08, BAR).rotateY(Math.PI / 2);
  const plates = reflectors();
  const rust = new MeshStandardMaterial({ map: textures.steel, bumpMap: textures.steel, color: '#8c5839', roughness: 0.7, metalness: 0.2 });
  const reflective = new MeshStandardMaterial({ map: textures.sheeting, color: '#ff9d00', emissive: '#ff8a00', emissiveIntensity: 0.4, roughness: 0.3 });

  /**
   * Adds a row of barriers, the first of which begins at `from`. The row runs to the right at z = `at` if it is `across`, or
   * otherwise down at x = `at`. `outward` is the direction away from the road.
   */
  const row = (across: boolean, at: number, outward: number, count: number, from: number) => {
    for (let i = 0; i < count; i++) {
      const along = from + LENGTH / 2 + i * (LENGTH + GAP);
      const piece = new Group();
      piece.add(new Mesh(unfold(cast.clone(), group.children.length), concrete));
      const [joint, lift] = [new Mesh(joints, rust), new Mesh(handle, rust)];
      joint.name = lift.name = 'steel';
      lift.position.y = TOP;
      // Lifting bends the loop over to 1 side.
      lift.rotation.z = random() - 0.5;
      piece.add(joint, lift, new Mesh(plates, reflective));
      const nudge = random() * 0.02 * outward;
      piece.position.set(across ? along : at + nudge, 0, across ? at + nudge : along);
      piece.rotation.y = (across ? Math.PI / 2 : 0) + (random() - 0.5) * 0.04;
      group.add(piece);
    }
  };

  const [near, far] = [-BARRIER, SIZE + BARRIER];
  // Going clockwise, each side starts just clear of the side before it, and reaches the corner at its other end.
  const start = near + 0.23;
  const end = start + 4 * LENGTH + 3 * GAP;
  row(true, near, -1, 4, start);
  row(true, far, 1, 4, SIZE - end);
  row(false, near, -1, 4, SIZE - end);
  // The exit splits the last side. There is only room for 1 barrier above it, and the way out begins right at the edge of the
  // board there, so that it covers the end of that barrier.
  const [above, below] = [EXIT_ROW - 0.01 - BARRIER, EXIT_ROW + 1.01 + BARRIER];
  row(false, far, 1, 1, start);
  row(false, far, 1, 2, below - 0.1);
  row(true, above, -1, 2, far - 0.13);
  row(true, below, 1, 2, far + 0.22);
  group.traverse(object => { object.castShadow = object.receiveShadow = true; });
  return group;
}

/** The shape of every barrier, which runs along z and stands at y = 0. */
function castBarrier(): BufferGeometry {
  /**
   * Returns the outline at a place along the barrier, anticlockwise from the bottom right as seen from +z. `rounding` goes
   * from 0 to 1 at the very end. Anything below `floor` is cut away, by moving it up to where the side is at that height.
   */
  const section = (z: number, rounding: number, floor = 0): Vector3[] => {
    const side = OUTLINE.middle.map(([x, y], i) => {
      const [endX, endY] = OUTLINE.end[i];
      return new Vector2(x + (endX - x) * rounding, y + (endY - y) * rounding);
    });
    const above = side.findIndex(({ y }) => y > floor);
    const cut = above > 0 ? side[above - 1].clone().lerp(side[above], (floor - side[above - 1].y) / (side[above].y - side[above - 1].y)) : side[0];
    const right = side.map((point, i) => (i < above ? cut : point));
    return [...right.map(({ x, y }) => new Vector3(x, y, z)), ...right.toReversed().map(({ x, y }) => new Vector3(-x, y, z))];
  };

  // Going along the barrier, a slot begins and ends with 2 outlines at the same place, which its walls are between.
  const slot = (middle: number) => [-1, 1].flatMap(end => {
    const z = middle + end * SLOT.width / 2;
    const [whole, cut] = [section(z, 0), section(z, 0, SLOT.height)];
    return end < 0 ? [whole, cut] : [cut, whole];
  });
  const half = LENGTH / 2;
  const sections = [
    section(-half, 1), section(0.0035 - half, 0.29), section(0.012 - half, 0),
    ...slot(-SLOT.from), ...slot(SLOT.from),
    section(half - 0.012, 0), section(half - 0.0035, 0.29), section(half, 1),
  ];

  const points: Vector3[] = [];
  const count = sections[0].length;
  for (let i = 1; i < sections.length; i++) {
    const [near, far] = [sections[i - 1], sections[i]];
    for (let j = 0; j < count; j++) {
      const next = (j + 1) % count;
      points.push(near[j], near[next], far[next], near[j], far[next], far[j]);
    }
  }
  // Close the 2 ends with strips from side to side, because the outline is hollow in places.
  const [first, last] = [sections[0], sections.at(-1)!];
  for (let i = 0; i + 1 < count / 2; i++) {
    const [right, rightAbove, leftAbove, left] = [i, i + 1, count - 2 - i, count - 1 - i];
    points.push(last[right], last[rightAbove], last[leftAbove], last[right], last[leftAbove], last[left]);
    points.push(first[right], first[leftAbove], first[rightAbove], first[right], first[left], first[leftAbove]);
  }

  const body = new BufferGeometry().setFromPoints(points);
  body.computeVertexNormals();
  body.setAttribute('uv', new Float32BufferAttribute(points.length * 2, 2));
  return body;
}

/** The reflectors on a barrier: 2 thin plates on each side, which lie flat against the steep part above the slope. */
function reflectors(): BufferGeometry {
  const [bottom, top] = OUTLINE.middle.slice(2).map(([x, y]) => new Vector2(x, y));
  const lean = Math.atan2(bottom.x - top.x, top.y - bottom.y);
  const middle = bottom.lerp(top, 0.6);
  // Each plate begins flat on its back, with its height along x.
  const plate = { rear: -0.045, front: 0.045, half: 0.0675, radius: 0.014 };
  return mergeGeometries([-0.42, 0.42].flatMap(along => [0, Math.PI].map(side => {
    const body = loft([{ y: -0.005, ...plate }, { y: 0.01, ...plate }, { y: 0.014, ...plate, rear: -0.041, front: 0.041, half: 0.0635 }]);
    // The diamonds are as large as those on the cones.
    const { position } = body.attributes;
    body.setAttribute('uv', new Float32BufferAttribute(Array.from({ length: position.count }, (_, i) => [position.getZ(i) / 0.09, position.getX(i) / 0.075]).flat(), 2));
    return body.rotateZ(lean - Math.PI / 2).translate(middle.x, middle.y, along).rotateY(side);
  })));
}

/** Finds where each point of a barrier is in the picture of the concrete, for the barrier that has a tile of its own at `index`. */
function unfold(body: BufferGeometry, index: number): BufferGeometry {
  const [position, normal, uv] = [body.getAttribute('position'), body.getAttribute('normal'), body.getAttribute('uv')];
  const [column, row] = [index % SHEET.columns, Math.floor(index / SHEET.columns)];
  for (let i = 0; i < position.count; i++) {
    const [x, y, z, facing] = [position.getX(i), position.getY(i), position.getZ(i), normal.getZ(i)];
    const down = TOP - y;
    let [along, over] = [z, Math.sign(x) * (Math.abs(x) + down)];
    if (Math.abs(facing) > 0.7) {
      // The ends fold out from the top. The walls of the slots face the same way, but have no place of their own on the tile,
      // so they are slanted across the sides, where the concrete would otherwise be smeared.
      const end = Math.abs(z) > LENGTH / 2 - 0.05;
      [along, over] = end ? [Math.sign(z) * (LENGTH / 2 + down), x] : [z + x * 0.2, over];
    }
    uv.setXY(i, (column + 0.5 + along / TILE[0]) / SHEET.columns, (row + 0.5 + over / TILE[1]) / SHEET.rows);
  }
  return body;
}

/** What the barriers are made of, which is plain until its picture has been loaded. */
const concrete = new MeshStandardMaterial({ color: '#aaa598', roughness: 0.9 });

/** The surface of a steel reinforcing bar, unrolled: slanting ribs across it, and a straight one along each side. The gaps are dark. */
export function ribs(): Texture {
  const size = 128;
  const context = drawing(size, size);
  context.fillStyle = '#c6c6c6';
  context.fillRect(0, 0, size, size);
  context.strokeStyle = '#ffffff';
  context.lineWidth = 15;
  context.beginPath();
  // Going around the bar takes each rib to where the next one begins, which hides the seam.
  const apart = size / 3;
  for (let along = -apart; along <= size; along += apart) {
    context.moveTo(along, 0);
    context.lineTo(along + apart, size);
  }
  for (const around of [size / 4, size * 3 / 4]) {
    context.moveTo(0, around);
    context.lineTo(size, around);
  }
  context.stroke();
  return texture(context);
}

/** The reflective sheeting on the cones and barriers, which is made up of small diamonds. */
export function sheeting(): Texture {
  // Each tile holds 2 x 2 diamonds, in 2 slightly different tones, and the seams between them.
  const size = 128;
  const context = drawing(size, size);
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, size, size);
  const half = size / 4;
  for (let row = 0; row <= 4; row++) {
    for (let column = row % 2; column <= 4; column += 2) {
      const [x, y] = [column * half, row * half];
      context.beginPath();
      for (const [across, down] of [[0, -half], [half, 0], [0, half], [-half, 0]]) context.lineTo(x + across, y + down);
      context.closePath();
      context.fillStyle = row % 2 ? '#e3e8ea' : '#fbfbf8';
      context.fill();
      context.strokeStyle = '#a9b2b7';
      context.lineWidth = 5;
      context.stroke();
    }
  }
  return texture(context);
}

// --- Pictures that are loaded -----------------------------------------------------------------------------------

/** What each picture is for. Everything has a plain colour until its picture has been loaded. */
const PICTURES = {
  concrete(picture: Texture) {
    concrete.map = picture;
    concrete.color.set('#ffffff');
    concrete.needsUpdate = true;
  },
  stones(picture: Texture) { road.stones.value = picture; },
  wear(picture: Texture) { road.wear.value = picture; },
  finish(picture: Texture) { road.finish.value = picture; },
};
export type Picture = keyof typeof PICTURES;
const requests = new Map<Picture, Promise<void>>();

/** Loads a picture of the scenery. Asking for the same one again only does something after a failure, when it tries again. */
export function loadPicture(name: Picture, read: () => Promise<Blob>): Promise<void> {
  const load = async () => {
    const picture = new Texture(await createImageBitmap(await read()));
    picture.colorSpace = SRGBColorSpace;
    picture.anisotropy = 8;
    picture.wrapS = picture.wrapT = RepeatWrapping;
    picture.flipY = false;
    picture.needsUpdate = true;
    PICTURES[name](picture);
  };
  const request = requests.get(name) ?? load().catch((error: unknown) => {
    requests.delete(name);
    throw error;
  });
  requests.set(name, request);
  return request;
}

// --- The road ---------------------------------------------------------------------------------------------------

/**
 * The road is made up of 3 pictures, which `tools/scenery/asphalt/` paints. Each repeats after `side` cells, from `corner` on
 * the board. White in a picture stands for `brightest`, in linear light.
 */
export const ROAD = {
  /** The colour of the road before any wear, in linear light. */
  tone: [0.0466, 0.0442, 0.0407],
  /** The stones, which the colour of the road is multiplied by. They are 1 on average. */
  stones: { corner: 0, side: 3, brightest: 3 },
  /** The colour of the road without its stones, with all of the wear. */
  wear: { corner: -4, side: 14, brightest: 0.4 },
  /** How shiny the road is, in red, and how much of the difference between the stones is left, in green. */
  finish: { corner: -4, side: 14, brightest: 1 },
} as const;

/** The pictures of the road, for every shader that uses them. */
const road = {
  stones: { value: plain([1, 1, 1], ROAD.stones.brightest) },
  wear: { value: plain(ROAD.tone, ROAD.wear.brightest) },
  finish: { value: plain([0, 1, 1], ROAD.finish.brightest) },
};

/** Stands in for a picture that has not been loaded, with the same colour everywhere. */
function plain(colour: readonly [number, number, number], brightest: number): Texture {
  const { r, g, b } = new Color(...colour).multiplyScalar(1 / brightest).convertLinearToSRGB();
  const picture = new DataTexture(new Uint8Array([r, g, b, 1].map(part => Math.round(part * 255))), 1, 1);
  picture.colorSpace = SRGBColorSpace;
  picture.needsUpdate = true;
  return picture;
}

/** Makes a material as shiny as the road is, and changes its colour with GLSL that can use the `stones` and the `wear` at each point. */
function onRoad(material: MeshStandardMaterial, colour: string): MeshStandardMaterial {
  const find = (['stones', 'wear', 'finish'] as const).map(name => {
    const { corner, side, brightest } = ROAD[name];
    return `vec3 ${name} = texture2D(${name}Picture, (onRoad - ${corner.toFixed(1)}) / ${side.toFixed(1)}).rgb * ${brightest.toFixed(1)};`;
  }).join('\n');
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { stonesPicture: road.stones, wearPicture: road.wear, finishPicture: road.finish });
    shader.vertexShader = `varying vec2 onRoad;\n${shader.vertexShader}`
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nonRoad = (modelMatrix * vec4(position, 1.0)).xz;');
    shader.fragmentShader = `varying vec2 onRoad;\nuniform sampler2D stonesPicture, wearPicture, finishPicture;\n${shader.fragmentShader}`
      .replace('#include <map_fragment>', `#include <map_fragment>\n${find}\nstones = mix(vec3(1.0), stones, finish.g);\n${colour}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.22, finish.r);');
  };
  // Materials that have the same key share a shader.
  material.customProgramCacheKey = () => colour;
  return material;
}

function drawing(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width, height });
  return canvas.getContext('2d')!;
}

function texture({ canvas }: CanvasRenderingContext2D): Texture {
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  map.wrapS = map.wrapT = RepeatWrapping;
  return map;
}

function ground(width: number, height: number, material: MeshStandardMaterial): Mesh {
  const mesh = new Mesh(new PlaneGeometry(width, height).rotateX(-Math.PI / 2), material);
  mesh.receiveShadow = true;
  return mesh;
}

/** Asphalt that reaches far enough to fill the view when it is tilted. */
export function asphalt(): Mesh {
  return ground(60, 60, onRoad(new MeshStandardMaterial({ roughness: 0.95 }), 'diffuseColor.rgb = stones * wear;'));
}

/**
 * The painted markings: a dashed line on each side of the cabrio's lane, a cross wherever 4 cells meet, a short line where 2
 * cells meet at the edge of the board, and EXIT with an arrow.
 */
export function markings(): Mesh {
  const [width, height, margin, detail] = [SIZE + 2.1, SIZE + 0.8, 0.4, 200];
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
    context.lineTo(SIZE, z);
  }
  context.stroke();
  context.setLineDash([]);

  // The cabrio's driver reads the word on the way out, so it runs across the lane, with its top furthest from the board.
  // It begins in the gap between the barriers, and takes up most of the width between those beside the way out.
  const word = { x: SIZE + 0.12, z: EXIT_ROW + 0.01, width: 0.74, height: 0.98 };
  context.save();
  context.translate(word.x + word.width, word.z);
  context.rotate(Math.PI / 2);
  context.scale(word.height, word.height);
  stencilExit(context, word.width / word.height);
  context.restore();
  // An arrow above the word points the way that the cabrio leaves.
  const arrow = { x: SIZE + WAY_OUT - 0.64, z: EXIT_ROW + 0.29, width: 0.64, height: 0.42 };
  stencilArrow(context, arrow);

  // Only the yellow paint has been driven over enough to wear, so this comes before the crosses.
  const random = dice(3);
  for (const z of [EXIT_ROW, EXIT_ROW + 1]) wear(context, random, 0, z - 0.06, SIZE, 0.12);
  for (const { x, z, width, height } of [word, arrow]) wear(context, random, x, z, width, height);

  context.strokeStyle = 'rgb(255 255 255 / 30%)';
  context.lineWidth = 0.035;
  context.beginPath();
  for (let x = 1; x < SIZE; x++) {
    for (let z = 1; z < SIZE; z++) {
      context.moveTo(x - 0.09, z);
      context.lineTo(x + 0.09, z);
      context.moveTo(x, z - 0.09);
      context.lineTo(x, z + 0.09);
    }
  }
  for (let line = 1; line < SIZE; line++) {
    for (const [edge, inward] of [[0, 0.13], [SIZE, -0.13]]) {
      context.moveTo(line, edge);
      context.lineTo(line, edge + inward);
      context.moveTo(edge, line);
      context.lineTo(edge + inward, line);
    }
  }
  context.stroke();

  const paint = new MeshStandardMaterial({ map: texture(context), roughness: 0.95, transparent: true, depthWrite: false });
  // The paint gets the same stains as the road, and some of its grain.
  const mesh = ground(width, height, onRoad(paint, `diffuseColor.rgb *= min(vec3(1.15), wear / vec3(${ROAD.tone.join(', ')})) * (0.86 + 0.14 * stones);`));
  mesh.position.set(width / 2 - margin, 0.002, height / 2 - margin);
  return mesh;
}

/** Paints an arrow that points to the right, and fills an area. A stencil's bridge separates its head from its shaft. */
function stencilArrow(context: CanvasRenderingContext2D, { x, z, width, height }: { x: number; z: number; width: number; height: number }): void {
  const [thick, bridge, head] = [0.15, 0.03, 0.28];
  const [tip, middle] = [x + width, z + height / 2];
  context.fillRect(x, middle - thick / 2, width - head - bridge, thick);
  context.beginPath();
  context.moveTo(tip - head, z);
  context.lineTo(tip, middle);
  context.lineTo(tip - head, z + height);
  context.fill();
}

/**
 * Paints EXIT from the top left corner of the word, which is 1 unit wide. It follows the stencils that are sold for car parks,
 * with letters that are taller than they are wide. The narrow bridges that hold a stencil together leave gaps in the letters.
 */
function stencilExit(context: CanvasRenderingContext2D, tall: number): void {
  // The strokes that go across are thicker, because a driver sees them from a low angle.
  const [upright, across, bridge] = [0.072, 0.115, 0.025];
  const area = (...points: [x: number, y: number][]) => {
    context.beginPath();
    for (const [x, y] of points) context.lineTo(x, y);
    context.fill();
  };

  // E: a bridge separates the arms from the upright.
  context.fillRect(0, 0, upright, tall);
  for (const [y, length] of [[0, 0.155], [(tall - across) / 2, 0.115], [tall - across, 0.155]]) context.fillRect(upright + bridge, y, length, across);

  // X: the stroke that goes down to the right is whole, and a bridge on each side of it interrupts the other.
  const [left, right, slant] = [0.302, 0.568, 0.09];
  area([right - slant, 0], [right, 0], [left + slant, tall], [left, tall]);
  context.globalCompositeOperation = 'destination-out';
  area([left - bridge, 0], [left + slant + bridge, 0], [right + bridge, tall], [right - slant - bridge, tall]);
  context.globalCompositeOperation = 'source-over';
  area([left, 0], [left + slant, 0], [right, tall], [right - slant, tall]);

  // I has nothing inside it to hold in place, so it needs no bridge.
  context.fillRect(0.618, 0, upright, tall);

  // T: a bridge separates the bar from the upright.
  context.fillRect(0.74, 0, 0.26, across);
  context.fillRect(0.87 - upright / 2, across + bridge, upright, tall - across - bridge);
}

/** Makes any paint within an area look as if traffic has worn it down, so that the asphalt starts to show through. */
function wear(context: CanvasRenderingContext2D, random: () => number, left: number, top: number, width: number, height: number): void {
  /** Repeats something at random places, as many times as `density` for each cell of the area. */
  const scatter = (density: number, mark: (x: number, y: number) => void) => {
    for (let i = 0; i < density * width * height; i++) mark(left + random() * width, top + random() * height);
  };
  context.save();

  // Patches where the paint has faded or picked up dirt. These only tint what is already painted.
  context.globalCompositeOperation = 'source-atop';
  scatter(60, (x, y) => {
    const [radius, colour] = [0.04 + random() * 0.09, random() < 0.6 ? '92 66 10' : '255 240 190'];
    const patch = context.createRadialGradient(x, y, 0, x, y, radius);
    patch.addColorStop(0, `rgb(${colour} / 34%)`);
    patch.addColorStop(1, `rgb(${colour} / 0%)`);
    context.fillStyle = patch;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  });

  // Everything else takes paint away.
  context.globalCompositeOperation = 'destination-out';
  context.fillStyle = context.strokeStyle = '#000';
  scatter(1500, (x, y) => {
    context.globalAlpha = 0.12 + random() * 0.4;
    const size = 0.005 + random() * 0.01;
    context.fillRect(x, y, size, size);
  });
  // Chips.
  scatter(70, (x, y) => {
    context.globalAlpha = 0.4 + random() * 0.4;
    context.beginPath();
    context.ellipse(x, y, 0.006 + random() * 0.014, 0.005 + random() * 0.007, random() * Math.PI, 0, Math.PI * 2);
    context.fill();
  });
  // Scratches, which mostly follow the traffic.
  scatter(45, (x, y) => {
    context.globalAlpha = 0.2 + random() * 0.3;
    context.lineWidth = 0.004 + random() * 0.005;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + 0.06 + random() * 0.2, y + (random() - 0.5) * 0.03);
    context.stroke();
  });
  context.restore();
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
