import { describe, expect, test } from 'vitest';
import { parseBoard } from '../../src/engine/board.ts';
import { dress } from '../../src/render/appearance.ts';
import { COLOURS, shades } from '../../src/render/colours.ts';

const crowded = parseBoard('IKBBCCIKDDooAAMNooJLMNEEJLFFOPGGHHOP');

describe('dressing a level', () => {
  test('gives every vehicle a different colour, in reading order, and leaves the cabrio out', () => {
    const looks = dress(crowded, 0);
    expect(looks[0].colour).toBeNull();
    expect(looks.slice(1).map(look => look.colour)).toEqual(COLOURS.slice(0, looks.length - 1).map((_, i) => i));
  });

  test('works through the variants of each kind in turn, so that none repeats before the others have been used', () => {
    const cars = dress(crowded, 0).filter((_, i) => crowded.vehicles[i].kind === 'car');
    expect(cars.slice(0, 5).map(look => look.variant)).toEqual([0, 1, 2, 3, 0]);
  });

  test('starts from a different variant for a different level, and is always the same for the same one', () => {
    expect(dress(crowded, 1)[1].variant).toBe(1);
    expect(dress(crowded, 1)).toEqual(dress(crowded, 1));
  });

  test('names each vehicle by its colour and variant', () => {
    const [cabrio, first, second] = dress(crowded, 0).map(look => look.name);
    expect([cabrio, first, second]).toEqual(['Gold cabrio', 'Lagoon saloon', 'Lemon estate']);
  });

  test('always faces the cabrio towards the exit', () => {
    expect(dress(crowded, 0)[0].reversed).toBe(false);
  });
});

describe('colours', () => {
  test('there are enough for the most crowded level, which has 15 vehicles besides the cabrio', () => {
    expect(COLOURS).toHaveLength(15);
    expect(new Set(COLOURS.map(([, hex]) => hex)).size).toBe(15);
  });

  test('each has a lighter and a darker shade', () => {
    const brightness = (hex: string) => [1, 3, 5].reduce((sum, i) => sum + parseInt(hex.slice(i, i + 2), 16), 0);
    COLOURS.forEach((_, i) => {
      const { light, base, dark } = shades(i);
      expect(brightness(light)).toBeGreaterThan(brightness(base));
      expect(brightness(dark)).toBeLessThan(brightness(base));
    });
  });
});
