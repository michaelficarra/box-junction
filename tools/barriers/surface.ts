import { LENGTH, OUTLINE, TILE, TOP } from '../../src/render/scenery.ts';

/**
 * The concrete of 1 barrier, worked out for every point on its surface in 2 passes: first its relief, and then its colour,
 * which depends on the relief.
 *
 * Every barrier is unfolded into a tile of its own. Distances are in cells, from the middle of its top:
 *
 *            ┌───────────┐
 *            │ side      │   t < 0
 *   ┌────────┼───────────┼────────┐
 *   │ end    │ top       │ end    │   |t| < 0.0703 on the top
 *   └────────┼───────────┼────────┘
 *            │ side      │   t > 0
 *            └───────────┘
 *         -0.765  s   0.765
 */

/** The types of wear that the shaders paint, in the order that they have them. Each has a strength from 0 to 1. */
export const EFFECTS = [
  'mottling', 'pits', 'streaks', 'dirt', 'rust', 'scuffs', 'scrapes', 'chips', 'crazing', 'cracks', 'lime', 'paint', 'patches',
] as const;
export type Effect = (typeof EFFECTS)[number];

/** Writes a number so that GLSL takes it for a fraction. */
const float = (value: number) => value.toFixed(5);
const [foot, ankle, knee, edge] = OUTLINE.middle;
/** How far a point of the outline is from the middle of the top, going over the surface. */
const over = ([x, y]: readonly [number, number]) => float(x + TOP - y);

const SHARED = `
precision highp float;
precision highp int;
in vec2 place;
uniform float seed;
uniform float amount[${EFFECTS.length}];
${EFFECTS.map((effect, i) => `#define ${effect.toUpperCase()} amount[${i}]`).join('\n')}

const float HALF = ${float(LENGTH / 2)};
const float TOP = ${float(TOP)};
const vec2 TILE = vec2(${TILE.map(float).join(', ')});
// How far each bend in a side is from the middle of the top, going over the surface.
const float EDGE = ${over(edge)};
const float KNEE = ${over(knee)};
const float ANKLE = ${over(ankle)};
const float FOOT = ${over(foot)};
// The same bends, as how far out they are and how high.
const vec2 EDGE_AT = vec2(${edge.map(float).join(', ')});
const vec2 KNEE_AT = vec2(${knee.map(float).join(', ')});
const vec2 ANKLE_AT = vec2(${ankle.map(float).join(', ')});

// --- Noise ---

vec3 rand(vec2 cell, float salt) {
  uvec3 v = uvec3(ivec3(int(cell.x), int(cell.y), int(salt * 16.0) + int(seed) * 977)) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3(v) / 4294967295.0;
}
float noise(vec2 p, float salt) {
  vec2 cell = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(rand(cell, salt).x, rand(cell + vec2(1, 0), salt).x, f.x),
    mix(rand(cell + vec2(0, 1), salt).x, rand(cell + vec2(1, 1), salt).x, f.x), f.y);
}
float fbm(vec2 p, float salt, int octaves) {
  float sum = 0.0, size = 0.5, total = 0.0;
  for (int i = 0; i < octaves; i++) {
    sum += size * noise(p, salt + float(i));
    total += size;
    size *= 0.5;
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.7;
  }
  return sum / total;
}

// --- The shape of a barrier ---

/** Whether this is on 1 of the ends. */
bool ending(vec2 p) { return abs(p.x) > HALF; }
/** How far down from the top edge, going along the surface. It is negative on the top. */
float below(vec2 p) { return ending(p) ? abs(p.x) - HALF : abs(p.y) - EDGE; }
/** The height above the road. */
float level(vec2 p) {
  float a = abs(p.y);
  if (ending(p)) return TOP - below(p);
  if (a < EDGE) return TOP;
  if (a < KNEE) return mix(TOP, KNEE_AT.y, (a - EDGE) / (KNEE - EDGE));
  if (a < ANKLE) return mix(KNEE_AT.y, ANKLE_AT.y, (a - KNEE) / (ANKLE - KNEE));
  return mix(ANKLE_AT.y, 0.0, (a - ANKLE) / (FOOT - ANKLE));
}
/** Half of the width of an end at a height. */
float width(float y) {
  if (y > KNEE_AT.y) return mix(KNEE_AT.x, EDGE_AT.x, (y - KNEE_AT.y) / (TOP - KNEE_AT.y));
  if (y > ANKLE_AT.y) return mix(ANKLE_AT.x, KNEE_AT.x, (y - ANKLE_AT.y) / (KNEE_AT.y - ANKLE_AT.y));
  return ANKLE_AT.x;
}
/** How far across a face, and how far down it, for whatever runs down from the top. */
vec2 facing(vec2 p) { return ending(p) ? vec2(p.y + 8.0 * sign(p.x), below(p)) : vec2(p.x + 3.0 * sign(p.y), below(p)); }

/** How far it is to the nearest upright corner. */
float corner(vec2 p) { return ending(p) ? width(level(p)) - abs(p.y) : HALF - abs(p.x); }
/** How far it is to the nearest edge that sticks out, where a knock does the most damage. */
float edge(vec2 p) {
  float top = ending(p) ? below(p) : abs(abs(p.y) - EDGE);
  float knee = ending(p) ? 1.0 : abs(abs(p.y) - ANKLE) + 0.012;
  return min(min(top, corner(p)), min(knee, level(p) + 0.01));
}

// --- What has happened to it ---

/** Holes that air bubbles left behind. A few are large, and most are tiny. */
float pits(vec2 p, float scale, float density, float salt) {
  vec2 q = p * scale, cell = floor(q);
  float deepest = 0.0;
  for (int i = 0; i < 9; i++) {
    vec2 near = cell + vec2(i % 3 - 1, i / 3 - 1);
    vec3 r = rand(near, salt);
    float exists = step(rand(near, salt + 0.5).x, density);
    float size = mix(0.07, 0.4, pow(r.z, 7.0));
    vec2 away = (q - near - 0.2 - 0.6 * r.xy) * vec2(1.0, 0.8 + 0.4 * r.x);
    deepest = max(deepest, exists * smoothstep(size, size * 0.45, length(away) + (noise(q * 7.0, salt) - 0.5) * size * 0.7));
  }
  return deepest;
}

/** Stones, as how high each is, how far this is from its middle, and 2 random numbers of its own. */
vec4 stones(vec2 p, float scale, float salt) {
  vec2 q = p * scale + (noise(p * scale * 1.7, salt) - 0.5) * 0.5, cell = floor(q);
  float first = 9.0, second = 9.0;
  vec3 found = vec3(0.0);
  for (int i = 0; i < 9; i++) {
    vec2 near = cell + vec2(i % 3 - 1, i / 3 - 1);
    vec3 r = rand(near, salt);
    float far = length(q - near - r.xy) / (0.6 + 0.6 * r.z);
    if (far < first) { second = first; first = far; found = rand(near, salt + 0.5); }
    else second = min(second, far);
  }
  return vec4(smoothstep(0.02, 0.3, second - first) * sqrt(max(0.0, 1.0 - first * 0.8)), first, found.xy);
}

/** How far it is to the nearest crack in a net of them. */
float net(vec2 p, float scale, float salt) {
  vec2 q = p * scale;
  q += (vec2(fbm(q * 0.9, salt, 4), fbm(q * 0.9 + 31.0, salt, 4)) - 0.5) * 1.1;
  vec2 cell = floor(q), nearest = vec2(0.0), closest = vec2(0.0);
  float best = 9.0;
  for (int i = 0; i < 9; i++) {
    vec2 near = cell + vec2(i % 3 - 1, i / 3 - 1), away = near + 0.1 + 0.8 * rand(near, salt).xy - q;
    if (dot(away, away) < best) { best = dot(away, away); nearest = away; closest = near; }
  }
  float gap = 9.0;
  for (int i = 0; i < 25; i++) {
    vec2 near = closest + vec2(i % 5 - 2, i / 5 - 2), away = near + 0.1 + 0.8 * rand(near, salt).xy - q;
    if (dot(away - nearest, away - nearest) > 0.0001) gap = min(gap, dot(0.5 * (nearest + away), normalize(away - nearest)));
  }
  return gap / scale;
}

/** Up to 3 cracks that go down from the top, as how far it is to the nearest, and how wide it is there. */
vec2 splits(vec2 p) {
  vec2 found = vec2(1.0, 0.0);
  if (ending(p)) return found;
  for (int i = 0; i < 3; i++) {
    vec3 r = rand(vec2(i, 5), 40.0);
    if (r.z > CRACKS * 1.1) continue;
    float path = (r.x - 0.5) * 1.2 + (fbm(vec2(p.y * 6.0, float(i) * 9.0), 41.0, 5) - 0.5) * 0.17;
    float reach = mix(0.2, 0.75, r.y), to = r.x > 0.5 ? p.y + EDGE : EDGE - p.y;
    float wide = 0.0034 * smoothstep(reach, reach * 0.3, to) * step(0.0, to) * (0.35 + noise(vec2(p.y * 40.0, i), 42.0));
    float gap = abs(p.x - path) * 0.8;
    if (wide > 0.0 && gap < found.x) found = vec2(gap, wide);
  }
  return found;
}

/** Where a corner or an edge has been knocked off, from 0 to 1. */
float chipped(vec2 p) {
  float ragged = (fbm(p * 24.0, 50.0, 4) - 0.5) * 0.045 + (noise(p * 9.0, 51.0) - 0.5) * 0.02;
  // Along an edge, the damage comes in separate knocks. The corners suffer more.
  float knocks = max(0.0, noise(vec2(p.x * 7.0, sign(p.y) * 3.0), 52.0) - 0.62) * 0.2;
  float worn = max(0.0, noise(vec2(p.x * 31.0, sign(p.y) * 5.0), 53.0) - 0.55) * 0.045;
  float corners = smoothstep(0.17, 0.0, HALF - min(abs(p.x), HALF)) * (0.012 + 0.07 * pow(rand(vec2(sign(p.x), sign(p.y)), 54.0).x, 2.0));
  float size = (knocks + worn + corners) * CHIPS;
  return smoothstep(0.0, 0.009, size - edge(p) + ragged * smoothstep(0.0, 0.02, size));
}

/** Repairs with newer cement: how far inside 1 this is, and a random number of its own. */
vec2 patched(vec2 p) {
  vec2 found = vec2(-1.0, 0.0);
  if (ending(p)) return found;
  for (int i = 0; i < 3; i++) {
    vec3 r = rand(vec2(i, 9), 80.0), size = rand(vec2(i, 10), 80.0);
    if (r.z > PATCHES) continue;
    vec2 middle = vec2((r.x - 0.5) * 1.2, (r.y < 0.5 ? -1.0 : 1.0) * mix(0.0, 0.36, size.x));
    vec2 away = abs(p - middle) - vec2(mix(0.05, 0.19, size.y), mix(0.05, 0.12, size.z));
    float inside = -(length(max(away, 0.0)) + min(max(away.x, away.y), 0.0)) + 0.02 + (fbm(p * 14.0, 81.0, 4) - 0.5) * 0.05;
    if (inside > found.x) found = vec2(inside, r.z * 7.0 + 0.1);
  }
  return found;
}

/** Old paint, from 0 where it has flaked off to 1. It goes from the edges first. */
float painted(vec2 p) {
  if (PAINT <= 0.0) return 0.0;
  float wear = fbm(p * 5.0, 90.0, 5) * 0.8 + fbm(p * 40.0, 91.0, 3) * 0.34 + smoothstep(0.05, 0.0, edge(p)) * 0.2 + smoothstep(0.2, 0.0, level(p)) * 0.25;
  return smoothstep(0.02, 0.0, wear - mix(0.1, 0.8, PAINT));
}

/** The holes that held the 2 sides of the mould together. */
float ties(vec2 p, float size) {
  if (ending(p)) return 0.0;
  vec2 away = vec2(abs(abs(p.x) - 0.24), abs(p.y) - 0.2);
  return smoothstep(size, size * 0.6, length(away) + (noise(p * 200.0, 95.0) - 0.5) * size * 0.5);
}
`;

/** Works out the relief: how high the surface is, whether it is chipped, how far it is to a crack, and how deep a hole is. */
export const RELIEF = `${SHARED}
layout(location = 0) out vec4 relief;
void main() {
  vec2 p = place;
  float chip = chipped(p), mend = smoothstep(0.0, 0.006, patched(p).x), paint = painted(p) * (1.0 - chip);

  // More bubbles are trapped at the ends, and under the slope.
  float trapped = ending(p) ? 0.5 : abs(p.y) > KNEE ? 0.34 : below(p) < 0.0 ? 0.1 : 0.2;
  float hole = max(pits(p, 24.0, PITS * trapped, 1.0), 0.8 * pits(p, 58.0, PITS * trapped * 1.5, 2.0)) * (1.0 - 0.75 * mend) * (1.0 - 0.6 * paint);
  hole = max(hole, ties(p, 0.0085));

  float h = 0.0;
  h += (fbm(p * 9.0, 3.0, 4) - 0.5) * 0.006;
  h += (noise(p * 130.0, 4.0) - 0.5) * 0.00085 + (noise(p * 250.0, 5.0) - 0.5) * 0.0006;
  // The top was smoothed along its length by hand.
  if (below(p) < 0.0) h += (noise(vec2(p.x * 7.0, p.y * 150.0), 6.0) - 0.5) * 0.0011;
  h -= hole * 0.0065;

  // Inside a chip, the stones stand out from the cement.
  vec4 large = stones(p, 58.0, 8.0);
  h += smoothstep(0.0, 1.0, chip) * (large.x * 0.006 + (fbm(p * 60.0, 9.0, 3) - 0.5) * 0.004 - 0.0125);
  h += mend * 0.0022;
  h += paint * 0.0011;

  float crack = 1.0;
  if (CRAZING > 0.0) {
    float spread = smoothstep(0.75, 0.35, fbm(p * 2.6, 20.0, 4) + 0.35 - CRAZING * 0.46);
    float wide = net(p, 8.5, 21.0) - 0.0021 * spread * (0.4 + 1.2 * noise(p * 13.0, 22.0)) + (1.0 - spread) * 0.02;
    float fine = net(p, 19.0, 23.0) - 0.0011 * spread * noise(p * 10.0, 24.0) + (1.0 - spread * spread) * 0.02 + 0.0006;
    crack = min(wide, fine);
  }
  vec2 split = splits(p);
  crack = min(crack, split.x - split.y);
  h -= smoothstep(0.0022, -0.0004, crack) * 0.006 * (1.0 - chip);

  relief = vec4(h, chip, crack, hole);
}`;

/** Works out the colour from the relief. The sun always shines from the same side, so its light on the relief is painted in as well. */
export const COLOUR = `${SHARED}
uniform sampler2D relief;
uniform vec2 texel;
uniform vec3 tone;
/** The direction of the sun from the barrier. */
uniform vec3 sun;
out vec4 colour;

/** How much light a surface gets from the sky and the sun, by the way that it faces. This was measured from the game's own lights. */
float light(vec3 towards) { return max(0.9, 1.8 + 1.6 * towards.y) + 2.35 * max(0.0, dot(towards, sun)); }

/** How much brighter a point is than if the face that it is on were flat, given which way it faces there. */
float relit(vec2 p, vec3 face) {
  // The directions of the tile's 2 sides on this face, and of the face itself.
  vec3 along = vec3(0, 0, 1), across = vec3(1, 0, 0), upright = vec3(0, 1, 0);
  if (ending(p)) {
    along = vec3(0, -sign(p.x), 0);
    upright = vec3(0, 0, sign(p.x));
  } else if (below(p) > 0.0) {
    float a = abs(p.y), side = sign(p.y);
    vec2 down = normalize(a < KNEE ? KNEE_AT - EDGE_AT : a < ANKLE ? ANKLE_AT - KNEE_AT : vec2(0, -1));
    across = side * vec3(side * down.x, down.y, 0);
    upright = vec3(-side * down.y, down.x, 0);
  }
  return light(normalize(mat3(along, across, upright) * face)) / light(upright);
}

/** Whether a point on the tile is on the barrier, or close enough for its colour to be blended with a point that is. */
bool covered(vec2 p) {
  const float MARGIN = 0.025;
  return ending(p) ? abs(p.y) < width(level(p)) + MARGIN && below(p) < TOP + MARGIN : abs(p.y) < FOOT + MARGIN;
}

/** A run down a face from a place on it, which wanders, widens, and fades. */
float run(vec2 at, vec2 from, float wide, float reach, float salt) {
  float down = at.y - from.y;
  if (down < -0.03) return 0.0;
  float drift = (noise(vec2(at.y * 7.0, salt), salt) - 0.5) * 0.035 * smoothstep(0.0, 0.2, down);
  float across = (at.x - from.x - drift) / (wide * (1.0 + 2.2 * max(down, 0.0)));
  float threads = 0.55 + 0.75 * noise(vec2(at.x * 110.0, at.y * 5.0), salt + 1.0);
  return exp(-across * across) * exp(-max(down, 0.0) / reach) * smoothstep(-0.03, 0.004, down) * threads;
}

/** Runs down the whole length of a face, where rain comes over the edge. */
float curtain(vec2 at, float scale, float reach, float salt) {
  float x = at.x + (noise(vec2(at.x * 11.0, at.y * 6.0), salt) - 0.5) * 0.014;
  float columns = noise(vec2(x * scale, 0.5), salt + 1.0) * 0.62 + noise(vec2(x * scale * 3.3, at.y * 1.5), salt + 2.0) * 0.38;
  float far = reach * (0.25 + 1.6 * noise(vec2(x * scale * 0.7, 2.5), salt + 3.0));
  return smoothstep(0.4, 0.8, columns) * exp(-max(at.y, 0.0) / far) * smoothstep(-0.004, 0.012, at.y);
}

/** Encodes a colour the way that pictures have it. */
vec3 encoded(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }

void main() {
  vec2 p = place, uv = p / TILE + 0.5;
  // The corners of the tile are left plain, because detail that is never seen would only make the picture larger.
  if (!covered(p)) {
    colour = vec4(encoded(tone), 1.0);
    return;
  }
  vec4 here = texture(relief, uv);
  float h = here.x, chip = here.y, crack = here.z, hole = here.w;
  float right = texture(relief, uv + vec2(texel.x, 0)).x, left = texture(relief, uv - vec2(texel.x, 0)).x;
  float up = texture(relief, uv + vec2(0, texel.y)).x, down = texture(relief, uv - vec2(0, texel.y)).x;
  vec2 step2 = 2.0 * texel * TILE;
  vec3 face = normalize(vec3(-(right - left) / step2.x, -(up - down) / step2.y, 1.0));
  // How far this is below what surrounds it, which is where dirt settles and light does not reach.
  float sunk = clamp((textureLod(relief, uv, 3.5).x - h) / 0.004, -1.0, 1.0);

  bool end = ending(p), top = below(p) < 0.0;
  vec2 at = facing(p);
  float y = level(p);
  float grit = noise(p * 250.0, 5.0), sand = noise(p * 130.0, 4.0);

  // --- The concrete itself ---
  vec3 c = tone;
  float cloud = fbm(p * vec2(3.2, 2.4), 100.0, 5) - 0.5, blot = fbm(p * 13.0, 101.0, 4) - 0.5;
  c *= 1.0 + MOTTLING * (cloud * 0.75 + blot * 0.36);
  c *= mix(vec3(1.0), vec3(1.04, 1.0, 0.92), clamp(0.5 + 2.4 * MOTTLING * (fbm(p * 2.1, 102.0, 3) - 0.5), 0.0, 1.0));
  // The mould leaves faint upright bands on the sides, and the trowel leaves lines along the top.
  if (top) c *= 1.0 + 0.13 * (noise(vec2(p.x * 7.0, p.y * 150.0), 6.0) - 0.5);
  else c *= 1.0 + 0.09 * (noise(vec2(at.x * 26.0, at.y * 1.2), 103.0) - 0.5) + 0.07 * (noise(vec2(at.x * 90.0, at.y * 4.0), 104.0) - 0.5);
  c *= 1.0 + 0.2 * (grit - 0.5) + 0.12 * (sand - 0.5);
  // Grains of sand, dark and light.
  vec3 grain = rand(floor(p * 210.0), 105.0);
  c *= grain.x > 0.965 ? 0.66 + 0.3 * grain.y : grain.x < 0.03 ? 1.17 : 1.0;

  // --- Repairs, paint, and wear ---
  vec2 repair = patched(p);
  float mend = smoothstep(0.0, 0.006, repair.x);
  vec3 newer = tone * mix(vec3(0.7, 0.72, 0.75), vec3(1.16, 1.15, 1.12), step(0.5, fract(repair.y))) * (0.93 + 0.14 * fbm(p * vec2(16.0, 60.0), 82.0, 3));
  c = mix(c, newer, mend * 0.85);
  c *= 1.0 - 0.25 * mend * smoothstep(0.009, 0.0, repair.x);

  float paint = painted(p) * (1.0 - chip) * (1.0 - 0.8 * hole);
  c = mix(c, vec3(0.74, 0.735, 0.7) * (0.94 + 0.1 * blot + 0.05 * grit), paint * 0.93);
  vec4 large = stones(p, 58.0, 8.0);
  // Gravel is a mixture of grey, brown, and pale stones.
  #define GRAVEL(r) (r < 0.45 ? vec3(0.3, 0.3, 0.29) : r < 0.68 ? vec3(0.36, 0.285, 0.2) : r < 0.86 ? vec3(0.53, 0.5, 0.44) : vec3(0.15, 0.15, 0.155))
  // Inside a chip the concrete is cleaner, with larger stones.
  vec3 broken = mix(tone * vec3(0.7, 0.7, 0.71), GRAVEL(large.w) * 1.12, smoothstep(0.25, 0.6, large.x) * step(large.z, 0.7)) * (0.8 + 0.45 * grit);
  c = mix(c, broken, chip);
  c *= 1.0 - 0.72 * hole * (1.0 - paint * 0.4);

  // --- Cracks, with the stain around them, and the lime that water brings out ---
  float line = smoothstep(0.0024, -0.0006, crack) * (1.0 - chip);
  float stain = smoothstep(0.02, 0.0, crack) * smoothstep(0.25, 0.7, fbm(p * 9.0, 110.0, 3)) * (1.0 - chip);
  c = mix(c, c * vec3(0.72, 0.56, 0.38), stain * 0.7);
  c = mix(c, c * vec3(0.2, 0.17, 0.14), line * 0.85);
  if (LIME > 0.0) {
    float seep = 0.0;
    for (int i = 1; i <= 7; i++) {
      // Look for a crack further up, because lime runs down from it.
      float d = float(i) * 0.016;
      vec2 above = end ? vec2(p.x - sign(p.x) * d, p.y) : vec2(p.x, p.y - sign(p.y) * d);
      seep = max(seep, smoothstep(0.004, 0.0, textureLod(relief, above / TILE + 0.5, 0.0).z) * (1.0 - float(i) / 8.0));
    }
    float crust = seep * smoothstep(0.35, 0.7, noise(vec2(at.x * 60.0, at.y * 7.0), 111.0) + 0.3 * (fbm(p * 12.0, 112.0, 3) - 0.4));
    // Some comes over the top edge as well, in more places the more of it there is.
    float spring = mix(0.7, 0.35, LIME);
    crust = max(crust, 1.4 * curtain(at, 15.0, 0.16, 113.0) * smoothstep(spring, spring + 0.12, noise(vec2(at.x * 5.0, 1.0), 114.0)));
    c = mix(c, vec3(0.8, 0.79, 0.75), min(1.0, crust * LIME * 1.3) * 0.72 * (1.0 - chip));
  }

  // --- Water and dirt ---
  if (top) {
    float pool = smoothstep(0.36, 0.66, fbm(p * vec2(4.0, 10.0), 120.0, 5)) * (0.72 + 0.5 * noise(p * vec2(30.0, 45.0), 119.0));
    c = mix(c, c * vec3(0.42, 0.4, 0.365), min(1.0, STREAKS * 0.85 * pool));
  } else {
    float soot = max(curtain(at, 12.0, 0.27, 121.0), 0.8 * curtain(at, 31.0, 0.13, 125.0));
    c = mix(c, c * vec3(0.24, 0.228, 0.21), min(0.94, soot * STREAKS * 1.05));
    // Between the dark runs, rain keeps the concrete clean.
    c *= 1.0 + 0.16 * STREAKS * curtain(at, 9.0, 0.3, 129.0) * (1.0 - soot);
    // Each hole from the mould drips a little.
    vec2 tie = vec2(sign(p.x) * 0.24 + 3.0 * sign(p.y), 0.2 - EDGE);
    if (!end) c = mix(c, c * vec3(0.5, 0.46, 0.4), min(1.0, run(at, tie, 0.006, 0.07, 133.0) * (0.25 + STREAKS)));
  }
  float splash = smoothstep(0.2, 0.0, y + (fbm(vec2(at.x * 9.0, at.y * 5.0), 140.0, 4) - 0.5) * 0.17);
  float specks = smoothstep(0.7, 0.8, noise(p * 85.0, 141.0)) * smoothstep(0.34, 0.03, y);
  c = mix(c, c * vec3(0.4, 0.37, 0.33), min(1.0, DIRT * (splash * 0.85 + specks * 0.4)));
  c = mix(c, c * vec3(0.55, 0.52, 0.47), max(0.0, sunk) * (0.25 + 0.5 * DIRT));
  c *= 1.0 + 0.1 * max(0.0, -sunk);

  // --- Rust ---
  if (RUST > 0.0) {
    float rust = 0.0;
    if (end) {
      // The loops go in at 2 heights, which are different at each end.
      for (int i = 0; i < 4; i++) {
        float height = (p.x > 0.0 ? 0.21 : 0.27) + 0.12 * float(i / 2);
        rust = max(rust, run(vec2(p.y, below(p)), vec2(i % 2 == 0 ? -0.045 : 0.045, TOP - height), 0.015, 0.13, 150.0 + float(i) * 3.0));
      }
    } else {
      for (int i = 0; i < 2; i++) {
        // Water leaves the lifting loop by 1 side more than the other.
        float leg = i == 0 ? -0.085 : 0.085, lean = rand(vec2(i, 1), 151.0).x > 0.5 ? 1.0 : -1.0;
        float halo = length(vec2(p.x - leg, p.y * 0.72));
        rust = max(rust, smoothstep(0.052, 0.012, halo + (fbm(p * 34.0, 152.0, 3) - 0.5) * 0.035));
        float over = sign(p.y) == lean ? 1.0 : 0.3;
        if (top) rust = max(rust, over * smoothstep(0.024, 0.004, abs(p.x - leg) + (noise(vec2(p.x * 30.0, p.y * 40.0), 153.0) - 0.5) * 0.02) * 0.75);
        else rust = max(rust, over * run(vec2(p.x, at.y), vec2(leg, 0.0), 0.017, 0.19, 154.0 + float(i) * 3.0));
      }
      // Steel bars that are too close to the surface bleed through it.
      for (int i = 0; i < 4; i++) {
        vec3 r = rand(vec2(i, 2), 155.0);
        if (r.z > RUST * 0.9 || top || sign(p.y) != (r.y > 0.5 ? 1.0 : -1.0)) continue;
        vec2 from = vec2((r.x - 0.5) * 1.35, 0.03 + 0.24 * fract(r.y * 7.0));
        float spot = smoothstep(0.021, 0.004, length((vec2(p.x, at.y) - from) * vec2(0.8, 1.0)) + (fbm(p * 45.0, 156.0, 3) - 0.5) * 0.03);
        rust = max(rust, max(spot, run(vec2(p.x, at.y), from + vec2(0.0, 0.008), 0.0105, 0.13, 157.0 + float(i) * 3.0)));
      }
    }
    rust = min(1.0, rust * min(1.3, RUST * 1.25)) * (0.72 + 0.5 * fbm(p * 26.0, 160.0, 3)) * (1.0 - 0.6 * chip);
    c = mix(c, c * vec3(0.9, 0.55, 0.27), smoothstep(0.0, 0.5, rust));
    c = mix(c, vec3(0.17, 0.062, 0.022) * (0.7 + 0.6 * grit), smoothstep(0.45, 1.05, rust) * 0.8);
  }

  // --- Knocks from traffic ---
  if (!end && !top) {
    float a = abs(p.y);
    // Wheels that brush along the slope leave a haze of rubber, in long, thin lines.
    float haze = smoothstep(0.33, 0.45, a) * smoothstep(0.62, 0.55, a) * smoothstep(0.38, 0.7, fbm(vec2(p.x * 2.4, a * 16.0), 168.0, 3));
    haze *= 0.35 + 0.95 * noise(vec2(p.x * 5.0, a * 170.0), 169.0);
    c = mix(c, vec3(0.045, 0.044, 0.044), min(0.8, haze * SCUFFS * 0.75) * (0.75 + 0.5 * grit) * (1.0 - 0.6 * max(0.0, sunk)));
    for (int i = 0; i < 14; i++) {
      vec3 r = rand(vec2(i, 3), 170.0), q = rand(vec2(i, 4), 170.0);
      if (r.z > SCUFFS || sign(p.y) != (r.y > 0.5 ? 1.0 : -1.0)) continue;
      float extent = mix(0.1, 0.46, q.x), wide = mix(0.007, 0.04, q.y * q.y);
      float along = (p.x - (r.x - 0.5) * 1.5) / extent;
      if (abs(along) > 1.0) continue;
      float across = (a - mix(0.33, 0.61, fract(r.y * 13.0)) - (q.z - 0.5) * 0.09 * along + 0.03 * along * along) / wide;
      // Rubber only rubs off on the high points, in lines along the way that the tyre went.
      float tread = 0.45 + 0.75 * noise(vec2(p.x * 5.0, across * 4.5 + float(i) * 7.0), 171.0);
      float rub = smoothstep(0.24, 0.66, noise(vec2(p.x * 75.0, p.y * 210.0), 172.0) + 0.24 * (1.0 - abs(along)) - 0.2 * max(0.0, sunk));
      float mark = smoothstep(1.0, 0.55, abs(across)) * smoothstep(1.0, 0.35, abs(along)) * tread * rub * mix(0.45, 1.0, fract(r.x * 11.0));
      c = mix(c, vec3(0.022, 0.022, 0.024), min(0.88, mark));
    }
    for (int i = 0; i < 10; i++) {
      vec3 r = rand(vec2(i, 6), 180.0), q = rand(vec2(i, 7), 180.0);
      if (r.z > SCRAPES || sign(p.y) != (r.y > 0.5 ? 1.0 : -1.0)) continue;
      float along = (p.x - (r.x - 0.5) * 1.5) / mix(0.05, 0.3, q.x);
      if (abs(along) > 1.0) continue;
      float across = (a - mix(0.13, 0.6, fract(r.y * 13.0)) - (q.z - 0.5) * 0.06 * along) / mix(0.003, 0.014, q.y * q.y);
      float mark = smoothstep(1.0, 0.4, abs(across)) * smoothstep(1.0, 0.5, abs(along)) * smoothstep(0.3, 0.62, noise(vec2(p.x * 40.0, p.y * 260.0), 181.0));
      // Most scrapes show fresh concrete, and the rest leave some of the paint of a car.
      float kind = fract(q.z * 17.0);
      c = mix(c, kind < 0.6 ? vec3(0.82, 0.81, 0.77) : kind < 0.74 ? vec3(0.42, 0.035, 0.03) : kind < 0.88 ? vec3(0.04, 0.09, 0.26) : vec3(0.75), mark * 0.78);
    }
  }

  // The road hides the sky from the foot of a barrier.
  c *= mix(0.72, 1.0, smoothstep(0.0, 0.09, y));
  c *= 1.0 + 0.09 * smoothstep(0.012, 0.0, edge(p)) * (1.0 - chip);

  colour = vec4(encoded(max(c * clamp(relit(p, face), 0.4, 1.8), vec3(0.004))), 1.0);
}`;
