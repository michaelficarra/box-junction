/**
 * The road, worked out in 2 layers. The stones are a small tile with a lot of detail, which repeats. The wear is a large sheet
 * with less detail, centred on the board, which repeats further away than anyone can see. Both are painted in 2 passes: first
 * the relief, and then the colour, with the light of the sun on the relief painted in. Distances are in cells.
 */

/** The side of the tile of stones. */
export const STONES = 3;
/** The side of the sheet of wear, and where its corner is on the board. */
export const SHEET = 14;
export const CORNER = -4;

/** The types of wear in the sheet, in the order that the shaders have them. Each has a strength from 0 to 1. */
export const EFFECTS = [
  'blotches', 'strips', 'ravel', 'tracks', 'skids', 'oil', 'scratches', 'cracks', 'net', 'sealed', 'patches', 'holes', 'damp', 'puddles', 'tide', 'sand', 'leaves', 'moss',
  'gum', 'ghosts',
] as const;
export type Effect = (typeof EFFECTS)[number];

/** Random numbers and noise that repeat after `span` cells, so that the edges of a picture meet without a seam. */
const noise = (span: number) => `
precision highp float;
precision highp int;
in vec2 place;
uniform float seed;
const float SPAN = ${span.toFixed(1)};
const vec3 SUN = normalize(vec3(-5.0, 10.0, -5.5));

vec3 rand(vec2 cell, float salt) {
  uvec3 v = uvec3(ivec3(int(cell.x), int(cell.y), int(salt * 16.0) + int(seed) * 977)) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3(v) / 4294967295.0;
}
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
float light(vec3 towards) { return max(0.9, 1.8 + 1.6 * towards.y) + 2.35 * max(0.0, dot(towards, SUN)); }
/** How much brighter a slope is than the flat road. The slope is how much the road rises to the right and to the front. */
float relit(vec2 slope) { return light(normalize(vec3(-slope.x, 1.0, -slope.y))) / light(vec3(0, 1, 0)); }
`;

// --- The stones ---

const STONE = `${noise(STONES)}
/** How many of the larger stones there are along a cell. */
uniform float fineness;
/** How much of the road is larger stones, how rounded they are, how many are missing, and how much relief they have. */
uniform float density, round_, voids, depth;
/** How many have lost their bitumen, how pale those are, how coarse the sand between them is, and how clear the marks of a brush. */
uniform float bare, pale, sand, brushed;
`;

export const STONE_RELIEF = `${STONE}
out vec4 relief;
void main() {
  // The outlines of crushed stones are not quite straight.
  vec2 p = place + (vec2(noise(place, fineness * 1.7, 1.0), noise(place, fineness * 1.7, 2.0)) - 0.5) * 0.35 / fineness;
  vec4 large = shapes(p, fineness, 0.86, 3.0), small = shapes(p, fineness * 2.3, 0.9, 4.0);
  float grit = noise(place, fineness * 4.6, 5.0);
  // Each layer of stones only shows where there is no larger stone in the way.
  float edge = mix(0.05, 0.17, round_) / fineness;
  float top = step(large.z, density) * smoothstep(0.03 / fineness, 0.03 / fineness + edge, large.x);
  float mid = step(small.z, 0.4 + 0.5 * density) * smoothstep(0.02 / fineness, 0.02 / fineness + edge * 0.5, small.x) * (1.0 - top);
  float lift = 0.65 + 0.35 * large.w;
  float h = top * lift + mid * (0.3 + 0.28 * small.w) + (1.0 - max(top, mid)) * grit * 0.25 * sand;
  // Where a stone is missing, there is a hole.
  float hole = step(1.0 - voids, large.z) * smoothstep(0.0, edge, large.x);
  h = mix(h, 0.05 * grit, hole);
  h += (grit - 0.5) * 0.12 + brushed * 0.5 * (noise(place, vec2(3.0, fineness * 0.7), 6.0) - 0.5);
  // The last number tells the stones apart, and which layer they are in.
  relief = vec4(h, top, mid, top > 0.0 ? large.w : small.w);
}`;

export const STONE_COLOUR = `${STONE}
uniform sampler2D relief;
uniform float texel;
/** The colour is linear, and its opacity is the height of the stones. */
out vec4 colour;

/** The colours of crushed rock: mostly grey, with some that is brown, pale, reddish, or nearly black. */
vec3 rock(float r) {
  return r < 0.36 ? vec3(0.21, 0.215, 0.22) : r < 0.6 ? vec3(0.3, 0.3, 0.295) : r < 0.75 ? vec3(0.29, 0.245, 0.19)
    : r < 0.87 ? vec3(0.5, 0.49, 0.46) : r < 0.93 ? vec3(0.27, 0.19, 0.16) : vec3(0.1, 0.1, 0.105);
}
void main() {
  vec2 uv = place / SPAN;
  vec4 here = texture(relief, uv);
  float step2 = 2.0 * texel * SPAN;
  vec2 slope = vec2(texture(relief, uv + vec2(texel, 0)).x - texture(relief, uv - vec2(texel, 0)).x, texture(relief, uv + vec2(0, texel)).x - texture(relief, uv - vec2(0, texel)).x);
  slope *= depth * 0.42 / fineness / step2;

  float r = here.w, grit = noise(place, fineness * 5.3, 7.0), stone = max(here.y, here.z);
  vec3 bitumen = vec3(0.062, 0.063, 0.066) * (0.75 + 0.5 * grit);
  // Traffic wears the bitumen off some stones, and the rest keep a thin film of it.
  float worn = smoothstep(0.0, 0.25, bare + 0.12 * (grit - 0.5) - fract(r * 5.7)) * (here.y > 0.0 ? 1.0 : 0.7);
  vec3 own = mix(vec3(0.24), rock(fract(r * 13.3)), 0.35 + 0.65 * pale) * mix(0.55, 1.25, pale) * (0.85 + 0.3 * grit);
  vec3 c = mix(bitumen, mix(bitumen * (1.2 + 0.5 * r), own, worn), stone);
  // Light does not reach the bottom of the gaps.
  c *= mix(1.0, smoothstep(-0.25, 0.75, here.x) * 1.1 + 0.15, min(1.0, 0.35 + depth * 0.5));
  colour = vec4(c * clamp(relit(slope), 0.45, 1.75), clamp(here.x, 0.0, 1.0));
}`;

// --- The wear ---

const WEAR = `${noise(SHEET)}
uniform float amount[${EFFECTS.length}];
/** How much of the wear there is inside the barriers. */
uniform float board;
/** How much there is at the current point, which main() works out first. */
float keep = 1.0;
${EFFECTS.map((effect, i) => `#define ${effect.toUpperCase()} (amount[${i}] * keep)`).join('\n')}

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
  if (PATCHES <= 0.0) return found;
  NEARBY(0.36, 50.0)
    if (r.z > PATCHES * 0.85) continue;
    // Some are trenches, for a pipe or a cable.
    vec2 size = t.x < 0.35 ? vec2(1.7, 0.17) : mix(vec2(0.3, 0.25), vec2(0.85, 0.6), t.yz);
    if (t.z > 0.5) size = size.yx;
    vec2 beyond = abs(turned(away, (t.y - 0.5) * 0.14)) - size;
    float inside = -(length(max(beyond, 0.0)) + min(max(beyond.x, beyond.y), 0.0)) + (fbm(p, 5.0, 51.0, 4) - 0.5) * 0.035;
    if (inside > found.x) found = vec2(inside, fract(r.z * 37.0) + 0.001);
  }
  return found;
}
/** How deep a pothole is here, from 0 to 1. */
float hollow(vec2 p) {
  float deep = 0.0;
  if (HOLES <= 0.0) return deep;
  float ragged = (fbm(p, 4.0, 60.0, 5) - 0.5) * 0.24;
  NEARBY(0.62, 61.0)
    if (r.z > HOLES * 0.6) continue;
    float size = mix(0.07, 0.3, t.x * t.x) * (0.6 + 0.5 * HOLES);
    deep = max(deep, smoothstep(0.0, 0.05, size - length(turned(away, t.y * 6.3) * vec2(1.0, 1.0 + t.z * 0.8)) + ragged * min(1.0, size * 5.0)));
  }
  return deep;
}
/** The lie of the land: how low the road is, which is where water gathers. */
float low(vec2 p) { return cloudy(p, 0.6, 70.0, 4); }
`;

export const WEAR_RELIEF = `${WEAR}
/** The height of the road in cells, how far it is to a crack, how deep a pothole is, and how far inside a repair this is. */
out vec4 relief;
void main() {
  vec2 p = place;
  keep = within(p) ? board : 1.0;
  float deep = hollow(p), mend = repaired(p).x;
  float crack = 1.0;
  if (CRACKS > 0.0) crack = min(crack, wander(p, 0.5, CRACKS, 0.0085, 100.0));
  if (NET > 0.0) {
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
  if (deep > 0.0) {
    vec4 rubble = shapes(p, 30.0, 0.9, 62.0);
    h += deep * (-0.045 + 0.014 * smoothstep(0.0, 0.012, rubble.x) * rubble.w);
  }
  relief = vec4(h, crack, deep, mend);
}`;

export const WEAR_COLOUR = `${WEAR}
uniform sampler2D relief;
uniform float texel;
/** Half of what the colour of the road is multiplied by, and how wet or shiny it is. */
layout(location = 0) out vec4 stain;
/** What lies on the road, and how much of it there is. It settles between the stones first. */
layout(location = 1) out vec4 cover;

vec3 mark = vec3(1);
vec3 over = vec3(0);
float hidden = 0.0, gloss = 0.0;
void lay(vec3 c, float much) {
  much = clamp(much, 0.0, 1.0);
  float before = hidden;
  hidden = much + hidden * (1.0 - much);
  if (hidden > 0.0) over = mix(over, c, much / hidden);
}

void main() {
  vec2 p = place, uv = (p - ${CORNER.toFixed(1)}) / SPAN;
  bool inside = within(p);
  keep = inside ? board : 1.0;
  vec4 here = texture(relief, uv);
  float step2 = 2.0 * texel * SPAN, crack = here.y, deep = here.z;
  vec2 slope = vec2(texture(relief, uv + vec2(texel, 0)).x - texture(relief, uv - vec2(texel, 0)).x, texture(relief, uv + vec2(0, texel)).x - texture(relief, uv - vec2(0, texel)).x) / step2;
  float fence = barrier(p), grit = noise(p, 42.0, 1.0), land = low(p);

  // --- How it was laid ---
  float cloud = cloudy(p, 0.6, 10.0, 5) - 0.5, blot = cloudy(p, 2.6, 15.0, 4) - 0.5;
  mark *= 1.0 + BLOTCHES * (cloud * 1.15 + blot * 0.85 + 0.3 * (noise(p, 9.0, 19.0) - 0.5));
  mark *= mix(vec3(1), vec3(1.06, 1.0, 0.91), clamp(BLOTCHES * 2.0 * (cloudy(p, 0.8, 20.0, 3) - 0.42), 0.0, 1.0));
  if (STRIPS > 0.0) {
    // A machine lays the road in long strips, and a roller goes over them.
    float across = (p.y + (noise(p, vec2(0.9, 0.2), 25.0) - 0.5) * 0.03) * 6.0 / SPAN + 0.18, strip = floor(across), to = abs(fract(across + 0.5) - 0.5) * SPAN / 6.0;
    mark *= 1.0 + STRIPS * 0.55 * (rand(vec2(mod(strip, 6.0), 3.0), 26.0).x - 0.5);
    mark *= 1.0 + STRIPS * 0.22 * (noise(p, vec2(0.25, 15.0), 27.0) - 0.5);
    float seam = smoothstep(0.014, 0.004, to + (fbm(p, 9.0, 28.0, 3) - 0.5) * 0.014);
    mark *= 1.0 - STRIPS * 0.62 * seam * (0.55 + 0.45 * noise(p, 3.0, 29.0));
  }
  float mend = smoothstep(-0.002, 0.006, here.w);
  if (here.w > -0.5) {
    float own = repaired(p).y;
    // Newer asphalt is darker, unless the sun has been at it for longer than the rest.
    vec3 newer = mix(vec3(0.55, 0.555, 0.57), vec3(1.32, 1.3, 1.24), step(0.76, own)) * (0.92 + 0.16 * fract(own * 5.0)) * (1.0 + 0.35 * (fbm(p, 3.0, 52.0, 4) - 0.5));
    mark = mix(mark, newer, mend * 0.9);
    // Some were sealed along the edge.
    float rim = smoothstep(0.024, 0.016, abs(here.w + 0.004) + (noise(p, 11.0, 53.0) - 0.5) * 0.016);
    if (fract(own * 11.0) > 0.45) { lay(vec3(0.014, 0.014, 0.015), rim * 0.95); gloss = max(gloss, rim * 0.3); }
    else mark *= 1.0 - 0.5 * smoothstep(0.012, 0.002, abs(here.w));
  }

  // --- Traffic ---
  if (TRACKS > 0.0) {
    // Wheels polish the lane out of the board, and the road that goes past it on each side.
    float worn = 0.0;
    for (int i = 0; i < 3; i++) {
      float middle = i == 0 ? 2.5 : i == 1 ? -2.1 : 8.2, wavy = (noise(p, vec2(0.4, 0.1), 80.0 + float(i)) - 0.5) * 0.14;
      float ends = i == 0 ? smoothstep(-0.2, 1.6, p.x) * smoothstep(9.9, 8.4, p.x) : 1.0;
      worn = max(worn, ends * smoothstep(0.19, 0.05, abs(abs(p.y - middle + wavy) - 0.27)));
    }
    worn *= 0.65 + 0.7 * noise(p, vec2(1.2, 14.0), 84.0);
    mark *= 1.0 - TRACKS * 0.62 * worn;
    gloss = max(gloss, TRACKS * 0.16 * worn);
  }
  if (SKIDS > 0.0) {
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
  if (OIL > 0.0) {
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
  if (GUM > 0.0) {
    NEARBY(3.6, 110.0)
      // People stand where they get out, and not in the way of the traffic.
      if (r.z > GUM * 0.62 * smoothstep(0.3, 0.6, noise(p, 0.8, 111.0))) continue;
      float d = length(away * vec2(1.0, 1.0 + 0.4 * t.y)) / mix(0.015, 0.027, t.x) + (noise(p, 40.0, 112.0) - 0.5) * 0.5;
      lay(mix(vec3(0.028), vec3(0.3, 0.28, 0.27), t.z * t.z), smoothstep(1.0, 0.72, d) * 0.92);
    }
  }
  if (SCRATCHES > 0.0) {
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
  if (RAVEL > 0.0) {
    // Frost and traffic pull out stones, and some of them stay where they rolled.
    float bad = smoothstep(0.68, 0.44, cloudy(p, 0.9, 130.0, 5) + 0.42 - RAVEL * 0.42) * (1.0 - mend);
    vec4 gap = shapes(p + (vec2(noise(p, 30.0, 133.0), noise(p, 30.0, 134.0)) - 0.5) * 0.03, 26.0, 0.95, 131.0);
    float pock = smoothstep(0.001, 0.007, gap.x) * step(gap.z, 0.42 * bad) * (0.6 + 0.4 * gap.w);
    mark *= 1.0 - 0.58 * pock;
    mark *= 1.0 + 0.16 * bad * (1.0 - pock);
    NEARBY(15.0, 132.0)
      if (r.z > 0.4 * bad + 0.05 * RAVEL) continue;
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
  if (SEALED > 0.0) {
    float tar = wander(p, 0.42, SEALED * 0.95, 0.03, 300.0) + (fbm(p, 8.0, 301.0, 3) - 0.5) * 0.02;
    float band = smoothstep(0.003, -0.003, tar);
    lay(vec3(0.0135, 0.0135, 0.0145) * (0.8 + 0.5 * noise(p, 3.0, 302.0)), band * 0.97);
    gloss = max(gloss, band * mix(0.2, 0.42, noise(p, 2.0, 303.0)));
  }
  if (deep > 0.0) {
    // Under the asphalt is a layer of broken stone.
    vec4 rubble = shapes(p, 30.0, 0.9, 62.0);
    vec3 below = mix(vec3(0.03, 0.027, 0.024), mix(vec3(0.075, 0.07, 0.063), vec3(0.17, 0.158, 0.14), rubble.z * rubble.z), smoothstep(0.002, 0.011, rubble.x)) * (0.7 + 0.5 * grit);
    // The edge that is nearest to the sun throws a shadow into the hole.
    float dark = max(deep - texture(relief, uv + vec2(-0.028, -0.031) / SPAN).z, 0.5 * (deep - texture(relief, uv + vec2(-0.05, -0.055) / SPAN).z));
    lay(below * (1.0 - 0.72 * clamp(dark, 0.0, 1.0)), smoothstep(0.2, 0.6, deep));
    mark *= 1.0 - 0.5 * smoothstep(0.0, 0.3, deep);
  }
  float shaped = clamp(relit(slope), 0.4, 1.7);

  // --- Old paint ---
  if (GHOSTS > 0.0) {
    // The car park was laid out differently once.
    float bays = abs(fract((p.x + 0.55) * 11.0 / SPAN) - 0.5) * SPAN / 11.0, row = min(abs(p.y - 1.15), min(abs(p.y - 5.6), min(abs(p.y + 2.9), abs(p.y - 9.0))));
    float reach = min(abs(p.y - 0.1), min(abs(p.y - 5.0), abs(p.y - 9.4))) - 1.05;
    float paint = max(smoothstep(0.034, 0.028, bays) * smoothstep(0.01, 0.0, reach), smoothstep(0.034, 0.028, row));
    float left = smoothstep(0.75, 0.35, fbm(p, 2.2, 150.0, 4) * 0.6 + noise(p, 26.0, 151.0) * 0.55 - GHOSTS * 0.22);
    lay(vec3(0.47, 0.465, 0.44), paint * left * GHOSTS * 0.62 * (1.0 - line) * (1.0 - mend) * (1.0 - deep));
  }

  // --- Weather, and what it leaves behind ---
  if (TIDE > 0.0) {
    // A puddle that dries leaves a pale edge each time that it shrinks.
    float rings = 0.0, wobble = (fbm(p, 5.0, 160.0, 3) - 0.5) * 0.03;
    for (int i = 0; i < 3; i++) {
      float at = 0.73 - TIDE * 0.14 + float(i) * (0.017 + 0.02 * noise(p, 0.7, 163.0)) + 0.008 * rand(vec2(i, 1), 161.0).x;
      rings = max(rings, smoothstep(0.0055, 0.0, abs(land + wobble - at)) * (1.0 - 0.17 * float(i)));
    }
    float dry = smoothstep(0.0, 0.03, land + wobble - (0.73 - TIDE * 0.14));
    lay(vec3(0.42, 0.4, 0.36), (rings * 0.4 * smoothstep(0.25, 0.6, noise(p, 1.6, 164.0)) + dry * 0.1) * smoothstep(0.0, 0.3, TIDE) * (0.6 + 0.6 * noise(p, 18.0, 162.0)));
  }
  if (SAND > 0.0) {
    // The wind blows it against the barriers, and into the hollows.
    float drift = smoothstep(0.55, 0.12, fence + (fbm(p, 1.7, 170.0, 4) - 0.5) * 0.7) + 0.9 * smoothstep(0.5, 0.78, cloudy(p, vec2(0.8, 1.2), 175.0, 5));
    drift += 0.6 * smoothstep(0.03, 0.0, crack) + 0.5 * deep + 0.16;
    lay(vec3(0.33, 0.275, 0.2) * (0.8 + 0.4 * noise(p, 60.0, 176.0)), drift * SAND * (0.6 + 0.5 * noise(p, 11.0, 177.0)));
  }
  if (MOSS > 0.0) {
    float shade = smoothstep(0.42, 0.18, fence + (fbm(p, 4.0, 180.0, 4) - 0.5) * 0.3) + 1.2 * smoothstep(0.022, 0.002, crack) + 0.5 * smoothstep(0.55, 0.75, land);
    float tufts = smoothstep(1.02 - MOSS * 0.62, 1.2 - MOSS * 0.55, shade * 0.55 + fbm(p, 8.0, 185.0, 4) * 0.75);
    lay(mix(vec3(0.03, 0.043, 0.015), vec3(0.092, 0.112, 0.036), noise(p, 34.0, 186.0)) * (0.7 + 0.6 * noise(p, 90.0, 187.0)), tufts * 0.96);
  }
  if (DAMP > 0.0) {
    float wet = smoothstep(0.0, 0.05, land * 0.75 + 0.25 * cloudy(p, 3.2, 190.0, 4) - 0.71 + DAMP * 0.3);
    mark *= mix(vec3(1), vec3(0.5, 0.505, 0.52), wet * 0.9);
    over *= 1.0 - 0.4 * wet;
    gloss = max(gloss, wet * 0.2);
  }
  if (PUDDLES > 0.0) {
    float level = land + 0.02 * (fbm(p, 6.0, 195.0, 3) - 0.5) + deep * 0.3 - 0.77 + PUDDLES * 0.2, water = smoothstep(0.0, 0.008, level), soaked = smoothstep(-0.045, 0.0, level);
    mark *= mix(vec3(1), vec3(0.47, 0.475, 0.49), soaked);
    over *= 1.0 - 0.45 * soaked;
    hidden *= 1.0 - 0.6 * water;
    shaped = mix(shaped, 1.0, water);
    gloss = max(gloss * (1.0 - water), max(soaked * 0.25, water));
  }
  if (LEAVES > 0.0) {
    for (int size = 0; size < 2; size++) {
      NEARBY(size == 0 ? 3.1 : 4.7, 210.0 + float(size) * 5.0)
        // The wind gathers them along the barriers.
        float gather = LEAVES * (0.12 + 0.55 * smoothstep(0.75, 0.2, barrier(p - away)) + 0.4 * smoothstep(0.55, 0.75, noise(p - away, 0.7, 220.0)));
        if (r.z > gather) continue;
        float reach = mix(0.03, 0.06, t.x);
        for (int part = 0; part < 2; part++) {
          vec2 v = turned(part == 0 ? away - vec2(0.012, 0.013) : away, t.y * 6.3) / reach;
          // A curved edge that comes to a point at both ends, with a stalk.
          v.y += 0.14 * (t.z - 0.5) * v.x;
          float wide = 0.52 * (1.0 - v.x * v.x) * (1.0 + 0.45 * v.x) * (1.0 + 0.16 * sin(v.x * 19.0 + t.x * 9.0));
          float leaf = max(smoothstep(-0.03, 0.06, wide - abs(v.y)) * step(abs(v.x), 1.0), smoothstep(0.05, 0.02, abs(v.y)) * step(-1.5, v.x) * step(v.x, -0.8));
          if (part == 0) { mark *= 1.0 - 0.5 * leaf; over *= 1.0 - 0.5 * leaf; continue; }
          float kind = fract(r.z * 91.0 + t.z);
          vec3 c = kind < 0.3 ? vec3(0.42, 0.2, 0.03) : kind < 0.55 ? vec3(0.5, 0.33, 0.05) : kind < 0.75 ? vec3(0.3, 0.075, 0.025) : kind < 0.9 ? vec3(0.17, 0.095, 0.045) : vec3(0.21, 0.24, 0.05);
          float veins = smoothstep(0.05, 0.0, abs(v.y)) + 0.5 * smoothstep(0.2, 0.0, abs(fract(v.x * 3.5 - abs(v.y) * 2.2) - 0.5));
          lay(c * (0.85 + 0.3 * v.y) * (1.0 - 0.35 * min(1.0, veins)), leaf);
          gloss *= 1.0 - leaf;
        }
      }
    }
  }

  stain = vec4(clamp(mark * shaped * 0.5, 0.0, 1.0), clamp(gloss, 0.0, 1.0));
  cover = vec4(clamp(over * mix(1.0, shaped, 0.7), 0.0, 1.0), hidden);
}`;
