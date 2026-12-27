/** Writes numbers as bits, with the most significant bit first. */
export class BitWriter {
  readonly #bytes: number[] = [];
  #byte = 0;
  #used = 0;

  /** Writes the lowest `width` bits of a number, which can be up to 32 bits wide. */
  write(value: number, width: number): void {
    for (let bit = width - 1; bit >= 0; bit--) {
      this.#byte = this.#byte << 1 | value >>> bit & 1;
      if (++this.#used < 8) continue;
      this.#bytes.push(this.#byte);
      this.#byte = this.#used = 0;
    }
  }

  /** Returns everything written so far, with zeros filling up the last byte. */
  finish(): Uint8Array<ArrayBuffer> {
    if (this.#used) this.write(0, 8 - this.#used);
    return Uint8Array.from(this.#bytes);
  }
}

/** Reads what `BitWriter` wrote. */
export class BitReader {
  readonly #bytes: Uint8Array;
  #at = 0;

  constructor(bytes: Uint8Array) {
    this.#bytes = bytes;
  }

  /** How many bits are left to read, including any that only fill up the last byte. */
  get left(): number { return this.#bytes.length * 8 - this.#at; }

  read(width: number): number {
    if (width > this.left) throw new RangeError('There is nothing left to read');
    let value = 0;
    for (let i = 0; i < width; i++, this.#at++) value = value << 1 | this.#bytes[this.#at >> 3] >> 7 - (this.#at & 7) & 1;
    return value >>> 0;
  }
}
