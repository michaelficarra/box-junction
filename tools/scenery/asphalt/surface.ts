import { ROAD, SUN } from '../../../src/render/scenery.ts';
import { ENCODED, LIGHT, RANDOM } from '../easel.ts';

/**
 * The road, worked out in 2 layers. The stones are a small tile with a lot of detail, which repeats. The wear is a large sheet
 * with less detail, centred on the board, which repeats further away than anyone can see. Both are painted in 2 passes: first
 * the relief, and then the colour, with the light of the sun on the relief painted in. Distances are in cells.
 */

/** What the stones are like. This is old asphalt, which sun and traffic have worn. Everything but the first is from 0 to 1. */
const STONES = {
  /** How many of the larger stones there are along a cell. */
  FINENESS: 138.35,
  /** How much of the road is larger stones. The rest is smaller ones, in bitumen. */
  DENSITY: 0.62,
  ROUNDNESS: 0.5,
  /** How many of the larger stones are missing. */
  GAPS: 0.05,
  /** How many have lost their bitumen, and how pale those are. */
  BARE: 0.85,
  PALENESS: 0.7,
  /** How coarse the sand between them is. */
  COARSENESS: 0.6,
  /** How much they stand out from each other. */
  CONTRAST: 0.6,
};

/** How much there is of each type of wear, from 0 to 1. */
const WEAR = {
  /** Cloudy light and dark areas. */
  BLOTCHES: 0.2,
  /** Areas where stones have come out, and loose ones that have rolled away. */
  LOOSE: 0.1,
  /** Tyre marks. */
  SKIDS: 0.3,
  OIL: 0.4,
  SCRATCHES: 0.1,
  /** Long cracks that wander. */
  CRACKS: 0.25,
  /** Areas with a net of fine cracks. */
  NET: 0.7,
  /** Older cracks, with tar poured over them. */
  SEALED: 0.1,
  /** Patches and trenches with newer asphalt. */
  REPAIRS: 0.3,
  /** Areas that have not dried yet. */
  DAMP: 0.35,
  /** The pale rings that puddles leave behind. */
  RINGS: 0.1,
  SAND: 0.1,
};
/** How much of the wear there is inside the barriers. Less of it keeps the vehicles easy to see. */
const BOARD = 0.7;

/** Writes numbers so that GLSL takes them for fractions. */
const float = (value: number) => value.toFixed(5);
const vector = (values: readonly number[]) => `vec${values.length}(${values.map(float).join(', ')})`;
/** How bright each part of a colour looks. */
const LUMINANCE = vector([0.2126, 0.7152, 0.0722]);

/** Random numbers and noise that repeat after `span` cells, so that the edges of a picture meet without a seam. */
const noise = (span: number) => `
precision highp float;
precision highp int;
in vec2 place;
uniform sampler2D relief;
uniform float texel;
const int seed = 1;
const float SPAN = ${float(span)};
const vec3 sun = ${vector(SUN.from.clone().sub(SUN.at).normalize().toArray())};
${RANDOM}
${LIGHT}
/** The nearest number of squares to \`f\` for each cell that fits the span exactly. */
vec2 whole(vec2 f) { return max(vec2(1.0), floor(f * SPAN + 0.5)); }
float noise(vec2 p, vec2 f, float salt) {
  vec2 n = whole(f), q = p * n / SPAN, cell = floor(q), g = q - cell;
  g = g * g * g * (g * (g * 6.0 - 15.0) + 10.0);
  return mix(
    mix(rand(mod(cell, n), salt).x, rand(mod(cell + vec2(1, 0), n), salt).x, g.x),
    mix(rand(mod(cell + vec2(0, 1), n), salt).x, rand(mod(cell + vec2(1, 1), n), salt).x, g.x), g.y);
}
float noise(vec2 p, float f, float salt) { return noise(p, vec2(f), salt); }
float fbm(vec2 p, vec2 f, float salt, int octaves) {
  float sum = 0.0, size = 0.5, total = 0.0;
  for (int i = 0; i < octaves; i++) {
    sum += size * noise(p + float(i) * 1.37, f, salt + float(i));
    total += size;
    size *= 0.5;
    // This is not quite 2, so that the squares of 1 octave do not line up with those of the next.
    f *= 1.93;
  }
  return sum / total;
}
float fbm(vec2 p, float f, float salt, int octaves) { return fbm(p, vec2(f), salt, octaves); }

/** Noise that is made of slopes in random directions. It costs more, but large areas do not show the squares that it is made of. */
float slopes(vec2 p, vec2 f, float salt) {
  vec2 n = whole(f), q = p * n / SPAN, cell = floor(q), g = q - cell;
  vec4 corner;
  for (int i = 0; i < 4; i++) {
    vec2 at = vec2(i % 2, i / 2);
    float angle = rand(mod(cell + at, n), salt).x * 6.28319;
    corner[i] = dot(vec2(cos(angle), sin(angle)), g - at);
  }
  g = g * g * g * (g * (g * 6.0 - 15.0) + 10.0);
  return 0.5 + 0.8 * mix(mix(corner.x, corner.y, g.x), mix(corner.z, corner.w, g.x), g.y);
}
float cloudy(vec2 p, vec2 f, float salt, int octaves) {
  p += (vec2(slopes(p, f * 1.6, salt + 0.25), slopes(p, f * 1.6, salt + 0.75)) - 0.5) * 0.7 / f;
  float sum = 0.0, size = 0.5, total = 0.0;
  for (int i = 0; i < octaves; i++) {
    sum += size * slopes(p + float(i) * 1.37, f, salt + float(i));
    total += size;
    size *= 0.5;
    f *= 1.93;
  }
  return sum / total;
}
float cloudy(vec2 p, float f, float salt, int octaves) { return cloudy(p, vec2(f), salt, octaves); }

/** The irregular shape around the nearest of many scattered points: how far it is to its border, how far to the point, and 2 random numbers of its own. */
vec4 shapes(vec2 p, float f, float jitter, float salt) {
  vec2 n = whole(vec2(f)), q = p * n / SPAN, cell = floor(q), g = q - cell, nearest = vec2(0), to = vec2(0);
  float best = 9.0;
  vec3 own = vec3(0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 r = rand(mod(cell + vec2(x, y), n), salt);
    vec2 away = vec2(x, y) + 0.5 + (r.xy - 0.5) * jitter - g;
    if (dot(away, away) < best) { best = dot(away, away); to = away; nearest = vec2(x, y); own = r; }
  }
  float border = 9.0;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    if (x == 0 && y == 0) continue;
    vec2 beside = nearest + vec2(x, y), away = beside + 0.5 + (rand(mod(cell + beside, n), salt).xy - 0.5) * jitter - g;
    border = min(border, dot(0.5 * (to + away), normalize(away - to)));
  }
  return vec4(border * SPAN / n.x, sqrt(best), own.z, fract(own.x * 7.31 + own.y * 3.17));
}
/** How much the relief rises to the right and to the front at a point of the picture, over 1 cell. */
vec2 slope(vec2 uv) {
  vec2 right = vec2(texel, 0), front = vec2(0, texel);
  return vec2(texture(relief, uv + right).x - texture(relief, uv - right).x, texture(relief, uv + front).x - texture(relief, uv - front).x) / (2.0 * texel * SPAN);
}
/** How much brighter a slope is than the flat road. */
float relit(vec2 slope) { return light(normalize(vec3(-slope.x, 1.0, -slope.y))) / light(vec3(0, 1, 0)); }
`;

// --- The stones ---

const STONE = `${noise(ROAD.stones.side)}
${Object.entries(STONES).map(([name, value]) => `#define ${name} ${float(value)}`).join('\n')}
`;

/** Works out how high the stones are, whether each point is on a larger or a smaller one, and a number that tells them apart. */
export const STONE_RELIEF = `${STONE}
out vec4 height;
void main() {
  // The outlines of crushed stones are not quite straight.
  vec2 p = place + (vec2(noise(place, FINENESS * 1.7, 1.0), noise(place, FINENESS * 1.7, 2.0)) - 0.5) * 0.35 / FINENESS;
  vec4 large = shapes(p, FINENESS, 0.86, 3.0), small = shapes(p, FINENESS * 2.3, 0.9, 4.0);
  float grit = noise(place, FINENESS * 4.6, 5.0);
  // Each layer of stones only shows where there is no larger stone in the way.
  float edge = mix(0.05, 0.17, ROUNDNESS) / FINENESS;
  float top = step(large.z, DENSITY) * smoothstep(0.03 / FINENESS, 0.03 / FINENESS + edge, large.x);
  float mid = step(small.z, 0.4 + 0.5 * DENSITY) * smoothstep(0.02 / FINENESS, 0.02 / FINENESS + edge * 0.5, small.x) * (1.0 - top);
  float lift = 0.65 + 0.35 * large.w;
  float h = top * lift + mid * (0.3 + 0.28 * small.w) + (1.0 - max(top, mid)) * grit * 0.25 * COARSENESS;
  // Where a stone is missing, there is a hole.
  float hole = step(1.0 - GAPS, large.z) * smoothstep(0.0, edge, large.x);
  h = mix(h, 0.05 * grit, hole);
  h += (grit - 0.5) * 0.12;
  height = vec4(h, top, mid, top > 0.0 ? large.w : small.w);
}`;

/** Works out the colour of the stones, in linear light. */
export const STONE_COLOUR = `${STONE}
out vec4 colour;

/** The colours of crushed rock: mostly grey, with some that is brown, pale, reddish, or nearly black. */
vec3 rock(float r) {
  return r < 0.36 ? vec3(0.21, 0.215, 0.22) : r < 0.6 ? vec3(0.3, 0.3, 0.295) : r < 0.75 ? vec3(0.29, 0.245, 0.19)
    : r < 0.87 ? vec3(0.5, 0.49, 0.46) : r < 0.93 ? vec3(0.27, 0.19, 0.16) : vec3(0.1, 0.1, 0.105);
}
void main() {
  vec2 uv = place / SPAN;
  vec4 here = texture(relief, uv);
  float r = here.w, grit = noise(place, FINENESS * 5.3, 7.0), stone = max(here.y, here.z);
  vec3 bitumen = vec3(0.062, 0.063, 0.066) * (0.75 + 0.5 * grit);
  // Traffic wears the bitumen off some stones, and the rest keep a thin film of it.
  float worn = smoothstep(0.0, 0.25, BARE + 0.12 * (grit - 0.5) - fract(r * 5.7)) * (here.y > 0.0 ? 1.0 : 0.7);
  vec3 own = mix(vec3(0.24), rock(fract(r * 13.3)), 0.35 + 0.65 * PALENESS) * mix(0.55, 1.25, PALENESS) * (0.85 + 0.3 * grit);
  vec3 c = mix(bitumen, mix(bitumen * (1.2 + 0.5 * r), own, worn), stone);
  // Light does not reach the bottom of the gaps.
  c *= mix(1.0, smoothstep(-0.25, 0.75, here.x) * 1.1 + 0.15, 0.85);
  colour = vec4(c * clamp(relit(slope(uv) * 0.42 / FINENESS), 0.45, 1.75), 1.0);
}`;

/** Turns the colour of the stones into what the colour of the road is multiplied by, which is 1 on average. */
export const STONE_PICTURE = `
precision highp float;
in vec2 place;
uniform sampler2D stones;
out vec4 colour;
${ENCODED}
void main() {
  // The smallest copy of a texture is its average.
  vec3 mean = textureLod(stones, vec2(0.5), 20.0).rgb;
  vec3 c = mean + (texture(stones, place / ${float(ROAD.stones.side)}).rgb - mean) * ${float(STONES.CONTRAST)};
  colour = vec4(encoded(c / dot(mean, ${LUMINANCE}) / ${float(ROAD.stones.brightest)}), 1.0);
}`;

// --- The wear ---

const WORN = `${noise(ROAD.wear.side)}
/** How much of the wear there is at the current point, which main() works out first. */
float keep = 1.0;
${Object.entries(WEAR).map(([name, value]) => `#define ${name} (${float(value)} * keep)`).join('\n')}

/** Whether a point is on the board or the way out, up to the middle of the barriers around them. */
bool within(vec2 p) {
  return (abs(p.x - 3.0) < 3.31 && abs(p.y - 3.0) < 3.31) || (p.x > 3.0 && p.x < 9.6 && abs(p.y - 2.5) < 0.81);
}
/** How far a point is from the line that the barriers stand on. */
float barrier(vec2 p) {
  vec2 away = abs(p - 3.0) - 3.31;
  float ring = abs(length(max(away, 0.0)) + min(max(away.x, away.y), 0.0));
  float side = max(max(6.31 - p.x, p.x - 9.6), 0.0);
  float rows = length(vec2(side, abs(abs(p.y - 2.5) - 0.81)));
  return p.x > 6.0 && abs(p.y - 2.5) < 0.7 ? rows : min(ring, rows);
}
vec2 turned(vec2 v, float angle) { float c = cos(angle), s = sin(angle); return vec2(c * v.x + s * v.y, c * v.y - s * v.x); }

/** Goes through the squares around a point, each of which can have 1 mark in it. \`away\` is from the middle of the mark. */
#define NEARBY(f, salt) vec2 n = whole(vec2(f)); vec2 q = p * n / SPAN, cell = floor(q); \\
  for (int i = 0; i < 9; i++) { \\
    vec2 square = cell + vec2(i % 3 - 1, i / 3 - 1); \\
    vec3 r = rand(mod(square, n), salt), t = rand(mod(square, n), salt + 0.5); \\
    vec2 away = (q - square - 0.5 - (r.xy - 0.5) * 0.8) * SPAN / n;

/** Finds how far it is to the nearest of a few long, wandering cracks, less half of its width. They fade out where \`some\` is low. */
float wander(vec2 p, float f, float some, float wide, float salt) {
  vec2 bent = p + (vec2(fbm(p, 1.1, salt, 5), fbm(p, 1.1, salt + 9.0, 5)) - 0.5) * 0.9;
  float there = smoothstep(0.62, 0.42, noise(p, f * 1.3, salt + 20.0) + 0.5 - some * 0.75);
  float d = shapes(bent, f, 1.0, salt + 30.0).x;
  return d - wide * (0.35 + 1.1 * noise(p, 7.0, salt + 40.0)) * there + (1.0 - there) * 0.06;
}
/** Finds the repair that a point is in: how far it is inside, and a random number of its own. */
vec2 repaired(vec2 p) {
  vec2 found = vec2(-1.0, 0.0);
  NEARBY(0.36, 50.0)
    if (r.z > REPAIRS * 0.85) continue;
    // Some are trenches, for a pipe or a cable.
    vec2 size = t.x < 0.35 ? vec2(1.7, 0.17) : mix(vec2(0.3, 0.25), vec2(0.85, 0.6), t.yz);
    if (t.z > 0.5) size = size.yx;
    vec2 beyond = abs(turned(away, (t.y - 0.5) * 0.14)) - size;
    float inside = -(length(max(beyond, 0.0)) + min(max(beyond.x, beyond.y), 0.0)) + (fbm(p, 5.0, 51.0, 4) - 0.5) * 0.035;
    if (inside > found.x) found = vec2(inside, fract(r.z * 37.0) + 0.001);
  }
  return found;
}
/** The lie of the land: how low the road is, which is where water gathers. */
float low(vec2 p) { return cloudy(p, 0.6, 70.0, 4); }
`;

/** Works out the height of the road in cells, how far it is to a crack, and how far inside a repair each point is. */
export const WEAR_RELIEF = `${WORN}
out vec4 height;
void main() {
  vec2 p = place;
  keep = within(p) ? ${float(BOARD)} : 1.0;
  float mend = repaired(p).x, crack = wander(p, 0.5, CRACKS, 0.0085, 100.0);
  {
    float spread = smoothstep(0.72, 0.5, cloudy(p, 0.75, 200.0, 4) + 0.62 - NET * 0.62);
    vec2 bent = p + (vec2(noise(p, 9.0, 201.0), noise(p, 9.0, 202.0)) - 0.5) * 0.06;
    float wide = shapes(bent, 4.3, 0.95, 203.0).x - 0.0062 * spread * (0.4 + noise(p, 6.0, 204.0));
    float thin = shapes(bent, 9.0, 0.95, 205.0).x - 0.0036 * spread * spread * (0.3 + noise(p, 8.0, 206.0));
    crack = min(crack, min(wide, thin) + (1.0 - spread) * 0.05);
  }
  // A repair covers the cracks that were there before it.
  crack = mix(crack, 1.0, smoothstep(0.0, 0.01, mend));

  float h = smoothstep(0.004, -0.004, crack) * -0.008;
  h += smoothstep(-0.004, 0.008, mend) * 0.005 - smoothstep(0.012, 0.0, abs(mend)) * 0.004 * step(-0.5, mend);
  height = vec4(h, crack, mend, 1.0);
}`;

/** A shader that works out the wear at each point, and then makes the colour of a picture out of it. */
const worn = (picture: string) => `${WORN}
out vec4 colour;
${ENCODED}

/** What the colour of the road is multiplied by. */
vec3 mark = vec3(1);
/** The colour of what lies on the road, and how much of the road that hides. */
vec3 over = vec3(0);
float hidden = 0.0;
/** How wet or shiny the road is. */
float gloss = 0.0;
void lay(vec3 c, float much) {
  much = clamp(much, 0.0, 1.0);
  hidden = much + hidden * (1.0 - much);
  if (hidden > 0.0) over = mix(over, c, much / hidden);
}
/**
 * How shiny the road is, and then how much of the difference between its stones is left, from 0 to 1. This needs the brightness
 * of the road, and of what lies on it.
 */
vec3 finish(float road, float lying) {
  float all = mix(road, lying, hidden);
  // This is how much the colour changes with the brightness of the stones, and then with their height. Brighter stones tend to
  // be higher, with a correlation of 0.69, so the 2 partly cancel out.
  float bright = (road * (1.0 - hidden) + 0.17 * lying * hidden) / all, high = 1.88 * hidden * (1.0 - hidden) * (lying - road) / all;
  float left = sqrt(bright * bright - 2.0 * 0.69 * bright * high + high * high);
  return clamp(vec3(gloss * (1.0 - 0.7 * hidden), left, left), 0.0, 1.0);
}

void main() {
  vec2 p = place, uv = (p - ${float(ROAD.wear.corner)}) / SPAN;
  keep = within(p) ? ${float(BOARD)} : 1.0;
  vec4 here = texture(relief, uv);
  float crack = here.y, inside = here.z;
  float fence = barrier(p), grit = noise(p, 42.0, 1.0), land = low(p);

  // --- How it was laid ---
  float cloud = cloudy(p, 0.6, 10.0, 5) - 0.5, blot = cloudy(p, 2.6, 15.0, 4) - 0.5;
  mark *= 1.0 + BLOTCHES * (cloud * 1.15 + blot * 0.85 + 0.3 * (noise(p, 9.0, 19.0) - 0.5));
  mark *= mix(vec3(1), vec3(1.06, 1.0, 0.91), clamp(BLOTCHES * 2.0 * (cloudy(p, 0.8, 20.0, 3) - 0.42), 0.0, 1.0));
  float mend = smoothstep(-0.002, 0.006, inside);
  if (inside > -0.5) {
    float own = repaired(p).y;
    // Newer asphalt is darker, unless the sun has been at it for longer than the rest.
    vec3 newer = mix(vec3(0.55, 0.555, 0.57), vec3(1.32, 1.3, 1.24), step(0.76, own)) * (0.92 + 0.16 * fract(own * 5.0)) * (1.0 + 0.35 * (fbm(p, 3.0, 52.0, 4) - 0.5));
    mark = mix(mark, newer, mend * 0.9);
    // Some were sealed along the edge.
    float rim = smoothstep(0.024, 0.016, abs(inside + 0.004) + (noise(p, 11.0, 53.0) - 0.5) * 0.016);
    if (fract(own * 11.0) > 0.45) { lay(vec3(0.014, 0.014, 0.015), rim * 0.95); gloss = max(gloss, rim * 0.3); }
    else mark *= 1.0 - 0.5 * smoothstep(0.012, 0.002, abs(inside));
  }

  // --- Traffic ---
  {
    float rubber = 0.0;
    NEARBY(0.43, 90.0)
      if (r.z > SKIDS * 0.8) continue;
      // Each pair of tyres follows a wide or a tight curve. Most run along the road.
      float reach = mix(0.5, 1.25, t.x), bend = (t.y - 0.5) * (t.z > 0.75 ? 2.2 : 0.5), heading = t.z > 0.3 ? (t.z - 0.65) * 0.9 : t.z * 21.0;
      vec2 v = turned(away, heading);
      v.y -= bend * v.x * v.x * 0.5;
      float along = v.x / reach;
      if (abs(along) > 1.0) continue;
      float tyre = abs(abs(v.y) - 0.27) / 0.05, lines = 0.5 + 0.7 * noise(vec2(v.x, v.y), vec2(1.6, 90.0), 91.0);
      // A tyre grips a little later on 1 side than on the other.
      float grip = smoothstep(-1.0, -0.15 + (v.y > 0.0 ? 0.3 : 0.0), along) * smoothstep(1.0, 0.8, along);
      rubber = max(rubber, smoothstep(1.05, 0.7, tyre) * lines * grip * mix(0.5, 1.0, fract(r.z * 23.0)));
    }
    mark *= 1.0 - min(0.82, rubber * (0.45 + 0.5 * SKIDS)) * (0.7 + 0.5 * grit);
    gloss = max(gloss, rubber * 0.1);
  }
  {
    float pool = 0.0, ring = 0.0;
    {
      // Engines drip in the middle of a parking space, over and over.
      float ragged = (fbm(p, 7.0, 95.0, 4) - 0.5);
      NEARBY(0.93, 96.0)
        if (r.z > OIL * 0.72) continue;
        float size = mix(0.07, 0.24, t.x), d = length(away * vec2(1.0, 1.0 + 0.5 * t.y)) + ragged * size * 1.3;
        float own = mix(0.6, 1.0, t.z);
        pool = max(pool, own * smoothstep(size, size * 0.45, d));
        ring = max(ring, own * smoothstep(size * 2.1, size * 0.8, d));
      }
    }
    {
      // Single drops land around it.
      float near = ring;
      NEARBY(9.0, 97.0)
        if (r.z > 0.02 * OIL + 0.75 * near) continue;
        pool = max(pool, smoothstep(1.0, 0.6, length(away) / mix(0.009, 0.032, t.x * t.x)) * mix(0.55, 1.0, t.y));
      }
    }
    mark *= mix(vec3(1), vec3(0.66, 0.62, 0.56), ring * 0.85);
    mark *= mix(vec3(1), vec3(0.16, 0.152, 0.145), pool * (0.65 + 0.35 * OIL));
    gloss = max(gloss, pool * 0.34);
  }
  {
    NEARBY(0.9, 120.0)
      if (r.z > SCRATCHES) continue;
      vec2 v = turned(away, (t.z - 0.5) * (t.x > 0.7 ? 6.0 : 0.8));
      float reach = mix(0.12, 0.85, t.x * t.x), along = v.x / reach;
      if (abs(along) > 1.0) continue;
      v.y += (t.y - 0.5) * 0.25 * v.x * v.x;
      // Something heavy that is dragged leaves a few lines side by side.
      float lines = smoothstep(0.42, 0.7, noise(vec2(t.x, v.y), vec2(1.0, 95.0), 121.0 + t.z)), wide = mix(0.006, 0.035, t.y * t.y * t.y);
      float cut = smoothstep(1.0, 0.7, abs(v.y) / wide) * smoothstep(1.0, 0.6, abs(along)) * (wide > 0.012 ? lines : 1.0) * smoothstep(0.22, 0.5, noise(p, vec2(22.0), 122.0));
      lay(vec3(0.37, 0.365, 0.35), cut * 0.62);
    }
  }

  // --- Damage ---
  {
    // Frost and traffic pull out stones, and some of them stay where they rolled.
    float bad = smoothstep(0.68, 0.44, cloudy(p, 0.9, 130.0, 5) + 0.42 - LOOSE * 0.42) * (1.0 - mend);
    vec4 gap = shapes(p + (vec2(noise(p, 30.0, 133.0), noise(p, 30.0, 134.0)) - 0.5) * 0.03, 26.0, 0.95, 131.0);
    float pock = smoothstep(0.001, 0.007, gap.x) * step(gap.z, 0.42 * bad) * (0.6 + 0.4 * gap.w);
    mark *= 1.0 - 0.58 * pock;
    mark *= 1.0 + 0.16 * bad * (1.0 - pock);
    NEARBY(15.0, 132.0)
      if (r.z > 0.4 * bad + 0.05 * LOOSE) continue;
      vec2 v = turned(away, t.x * 6.3) * vec2(1.0, 1.0 + 0.6 * t.y);
      float size = mix(0.007, 0.017, t.z * t.z), d = max(abs(v.x) * 0.87 + abs(v.y) * 0.5, abs(v.y)) / size;
      mark *= 1.0 - 0.5 * smoothstep(1.7, 0.8, length(away - vec2(0.45, 0.5) * size) / size);
      lay(mix(vec3(0.13, 0.13, 0.135), vec3(0.42, 0.4, 0.36), t.y) * (1.0 + 0.35 * dot(normalize(away + 1e-5), vec2(-0.7, -0.7))), smoothstep(1.0, 0.75, d));
    }
  }
  float line = smoothstep(0.0025, -0.0025, crack);
  if (crack < 0.5) {
    // Dirt gathers along a crack, and its edges crumble.
    mark *= mix(vec3(1), vec3(0.84, 0.8, 0.74), smoothstep(0.045, 0.0, crack) * 0.8 * smoothstep(0.3, 0.6, fbm(p, 6.0, 140.0, 3)));
    mark *= 1.0 - 0.84 * line;
  }
  {
    float tar = wander(p, 0.42, SEALED * 0.95, 0.03, 300.0) + (fbm(p, 8.0, 301.0, 3) - 0.5) * 0.02;
    float band = smoothstep(0.003, -0.003, tar);
    lay(vec3(0.0135, 0.0135, 0.0145) * (0.8 + 0.5 * noise(p, 3.0, 302.0)), band * 0.97);
    gloss = max(gloss, band * mix(0.2, 0.42, noise(p, 2.0, 303.0)));
  }
  float shaped = clamp(relit(slope(uv)), 0.4, 1.7);

  // --- Weather, and what it leaves behind ---
  {
    // A puddle that dries leaves a pale edge each time that it shrinks.
    float rings = 0.0, wobble = (fbm(p, 5.0, 160.0, 3) - 0.5) * 0.03;
    for (int i = 0; i < 3; i++) {
      float at = 0.73 - RINGS * 0.14 + float(i) * (0.017 + 0.02 * noise(p, 0.7, 163.0)) + 0.008 * rand(vec2(i, 1), 161.0).x;
      rings = max(rings, smoothstep(0.0055, 0.0, abs(land + wobble - at)) * (1.0 - 0.17 * float(i)));
    }
    float dry = smoothstep(0.0, 0.03, land + wobble - (0.73 - RINGS * 0.14));
    lay(vec3(0.42, 0.4, 0.36), (rings * 0.4 * smoothstep(0.25, 0.6, noise(p, 1.6, 164.0)) + dry * 0.1) * smoothstep(0.0, 0.3, RINGS) * (0.6 + 0.6 * noise(p, 18.0, 162.0)));
  }
  {
    // The wind blows it against the barriers, and into the hollows.
    float drift = smoothstep(0.55, 0.12, fence + (fbm(p, 1.7, 170.0, 4) - 0.5) * 0.7) + 0.9 * smoothstep(0.5, 0.78, cloudy(p, vec2(0.8, 1.2), 175.0, 5));
    drift += 0.6 * smoothstep(0.03, 0.0, crack) + 0.16;
    lay(vec3(0.33, 0.275, 0.2) * (0.8 + 0.4 * noise(p, 60.0, 176.0)), drift * SAND * (0.6 + 0.5 * noise(p, 11.0, 177.0)));
  }
  {
    float wet = smoothstep(0.0, 0.05, land * 0.75 + 0.25 * cloudy(p, 3.2, 190.0, 4) - 0.71 + DAMP * 0.3);
    mark *= mix(vec3(1), vec3(0.5, 0.505, 0.52), wet * 0.9);
    over *= 1.0 - 0.4 * wet;
    gloss = max(gloss, wet * 0.2);
  }
  vec3 road = ${vector(ROAD.tone)} * mark * shaped, lying = over * mix(1.0, shaped, 0.7);
  colour = vec4(encoded(${picture}), 1.0);
}`;

/** The colour of the road with its wear, but without its stones. */
export const WEAR_COLOUR = worn(`mix(road, lying, hidden) / ${float(ROAD.wear.brightest)}`);

/**
 * How shiny the road is, and how much its stones stand out. Whatever lies on the road settles between the stones first. If it
 * is paler than they are, as sand is, it evens them out.
 */
export const WEAR_FINISH = worn(`finish(dot(road, ${LUMINANCE}), dot(lying, ${LUMINANCE}))`);
