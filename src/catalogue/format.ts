import { BitReader, BitWriter } from './bits.ts';
import { FILTER_LIMITS, type Bucket } from './search.ts';

/**
 * The catalogue is an index, along with 1 group file for each pair of a number of cones and a number of moves. A level
 * is stored as only a number: that of its cluster's lowest arrangement, among all the pushed-in boards with the same
 * parts (see `Numbering`). Everything else follows from where the number is, or from exploring its cluster.
 */
export const INDEX_PATH = 'index.bin';
/** Where the catalogue is, within the site. Its version goes up whenever the format changes, so that no page mixes old files with new ones. */
export const CATALOGUE_PATH = 'data/v2';
/** The fewest and the most moves that any level needs, both included. */
const MOVES = [1, 60] as const;
export const groupPath = (cones: number, moves: number) => `${cones}-${String(moves).padStart(2, '0')}.bin`;

/** Thrown when a file is damaged, incomplete, or not part of the catalogue at all. */
export class CatalogueError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'CatalogueError';
  }
}

// --- Groups -----------------------------------------------------------------------------------------------------

/** The width of the field that says how many low bits of each gap are written as they are. */
const SHIFT_BITS = 5;
/** A gap can be split anywhere from bit 0 to bit 31, the most that the field can hold. */
const SHIFTS = Array.from({ length: 1 << SHIFT_BITS }, (_, shift) => shift);

/**
 * Writes the sorted level numbers of each bucket in a group. Only the gaps between numbers are stored, as Rice codes,
 * which suit numbers that are spread out at random. Each bucket uses whichever shift makes it smallest.
 *
 * ```text
 * 1 bucket. Fields follow each other with no alignment, most significant bit first, and so do the buckets. Zeros fill
 * up the last byte of the group. The index says how many buckets there are, and how many gaps each one has.
 *
 * ┌───────────┬───────┬───────┬───┬──────────┐
 * │ shift: u5 │ gap 0 │ gap 1 │ … │ last gap │
 * └───────────┴───────┴───────┴───┴──────────┘
 *
 * 1 gap, which is how many numbers were skipped since the one before. 0 marks the end of the quotient.
 *
 * 0                      quotient     quotient + 1         quotient + 1 + shift
 * ┌──────────────────────┬────────────┬────────────────────┐
 * │ 1, `quotient` times  │ 0          │ gap mod 2^shift    │
 * └──────────────────────┴────────────┴────────────────────┘
 * where quotient = floor(gap / 2^shift)
 * ```
 */
export function encodeGroup(buckets: readonly (readonly number[])[]): Uint8Array<ArrayBuffer> {
  const bits = new BitWriter();
  for (const numbers of buckets) {
    const gaps = numbers.map((number, i) => number - (i ? numbers[i - 1] + 1 : 0));
    if (gaps.some(gap => gap < 0)) throw new RangeError('Level numbers must be in order, without repeats');
    const size = (shift: number) => gaps.reduce((sum, gap) => sum + Math.floor(gap / 2 ** shift) + 1 + shift, 0);
    const sizes = SHIFTS.map(size);
    const shift = sizes.indexOf(Math.min(...sizes));
    bits.write(shift, SHIFT_BITS);
    for (const gap of gaps) {
      for (let quotient = Math.floor(gap / 2 ** shift); quotient > 0; quotient--) bits.write(1, 1);
      bits.write(0, 1);
      bits.write(gap, shift);
    }
  }
  return bits.finish();
}

/** Reads the level numbers of each bucket in a group, given how many levels each one has. */
export function decodeGroup(bytes: Uint8Array, counts: readonly number[]): Float64Array[] {
  const bits = new BitReader(bytes);
  try {
    const buckets = counts.map(count => {
      const shift = bits.read(SHIFT_BITS);
      let next = 0;
      return Float64Array.from({ length: count }, () => {
        let quotient = 0;
        while (bits.read(1)) quotient++;
        const number = next + quotient * 2 ** shift + bits.read(shift);
        next = number + 1;
        return number;
      });
    });
    if (bits.left < 8) return buckets;
  } catch (error) {
    throw new CatalogueError('A group of levels ends too early', { cause: error });
  }
  throw new CatalogueError('A group of levels does not match the index');
}

// --- The index --------------------------------------------------------------------------------------------------

/** Visits every bucket that there could be, in the order that the index and the groups store them. */
function* everyBucket(): Generator<Omit<Bucket, 'count'>> {
  const span = ([low, high]: readonly [number, number]) => Array.from({ length: high - low + 1 }, (_, i) => low + i);
  const [allDifficulties, allTrucks, allCars] = [span(FILTER_LIMITS.difficulty), span(FILTER_LIMITS.trucks), span(FILTER_LIMITS.cars)];
  for (const cones of span(FILTER_LIMITS.cones)) for (const moves of span(MOVES)) {
    for (const difficulty of allDifficulties) for (const trucks of allTrucks) for (const cars of allCars) yield { cones, moves, difficulty, trucks, cars };
  }
}
const bucketKey = ({ cones, moves, difficulty, trucks, cars }: Omit<Bucket, 'count'>) => [cones, moves, difficulty, trucks, cars].join();

/**
 * Writes how many levels each bucket has. Buckets are in order of cones, then moves, difficulty, trucks, and cars. Those
 * without any levels are included as zeros, which compress to almost nothing.
 *
 * ```text
 * 1 count, as a little-endian base-128 number. Every byte but the last has its highest bit set.
 *
 * bit  7   6           0   7   6            0
 *      ┌───┬───────────┐   ┌───┬────────────┐
 *      │ 1 │ low 7 bits│ … │ 0 │ high 7 bits│
 *      └───┴───────────┘   └───┴────────────┘
 * ```
 */
export function encodeIndex(buckets: readonly Bucket[]): Uint8Array<ArrayBuffer> {
  const counts = new Map(buckets.map(bucket => [bucketKey(bucket), bucket.count]));
  const bytes: number[] = [];
  for (const bucket of everyBucket()) {
    let count = counts.get(bucketKey(bucket)) ?? 0;
    for (; count > 127; count = Math.floor(count / 128)) bytes.push(count % 128 | 128);
    bytes.push(count);
  }
  return Uint8Array.from(bytes);
}

/** Reads the index, leaving out the buckets that have no levels. */
export function decodeIndex(bytes: Uint8Array): Bucket[] {
  const buckets: Bucket[] = [];
  let at = 0;
  for (const bucket of everyBucket()) {
    let count = 0;
    for (let scale = 1; ; scale *= 128) {
      if (at === bytes.length) throw new CatalogueError('The index ends too early');
      const byte = bytes[at++];
      count += (byte & 127) * scale;
      if (byte < 128) break;
    }
    if (count) buckets.push({ ...bucket, count });
  }
  if (at !== bytes.length) throw new CatalogueError('The index has more in it than it should');
  return buckets;
}

// --- Files ------------------------------------------------------------------------------------------------------

/** The size of the checksum at the end of each file's contents. */
const CHECKSUM_BYTES = 4;

/**
 * Turns contents into a file, which is compressed with `deflate-raw`. The checksum is what tells a damaged file apart,
 * because the compressed form has no check of its own.
 *
 * ```text
 * Byte offsets before compression; n is the length of the contents. The checksum is little-endian.
 *
 * 0          n               n + 4
 * ┌──────────┬───────────────┐
 * │ contents │ CRC-32: u32   │
 * └──────────┴───────────────┘
 * ```
 */
export async function seal(contents: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
  const bytes = new Uint8Array(contents.length + CHECKSUM_BYTES);
  bytes.set(contents);
  new DataView(bytes.buffer).setUint32(contents.length, crc32(contents), true);
  return pipe(bytes, new CompressionStream('deflate-raw'));
}

/** Returns the contents of a file, after checking that it is complete and undamaged. */
export async function unseal(file: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  let bytes;
  try {
    bytes = await pipe(file, new DecompressionStream('deflate-raw'));
  } catch (error) {
    throw new CatalogueError('A file is damaged', { cause: error });
  }
  const length = bytes.length - CHECKSUM_BYTES;
  if (length < 0 || new DataView(bytes.buffer).getUint32(length, true) !== crc32(bytes.subarray(0, length))) throw new CatalogueError('A file is damaged');
  return bytes.slice(0, length);
}

async function pipe(bytes: Uint8Array<ArrayBuffer>, through: CompressionStream | DecompressionStream): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(through)).arrayBuffer());
}

/** The CRC-32 that gzip, zip, and PNG files use. */
function crc32(bytes: Uint8Array): number {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = crc >>> 1 ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}
