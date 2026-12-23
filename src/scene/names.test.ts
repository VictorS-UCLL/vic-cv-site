import { describe, expect, test } from 'vitest';
import { namesThatFit, type Disc, type Name } from './names';

const mercury: Name = { id: 'mercury', x: 100, y: 50, width: 120, height: 20 }; // from 40 to 160
const mars: Name = { id: 'mars', x: 400, y: 50, width: 60, height: 20 }; // from 370 to 430
const disc = (id: string, x: number, y = 60, radius = 30): Disc => ({ id, x, y, radius });
const fit = (names: Name[], discs: Disc[], before: number | null = 0, edges: [number, number] = [-1000, 1000]) =>
  Object.fromEntries(namesThatFit(names, discs, { before: () => before, room: 12, edges }));

describe('names', () => {
  test('stay in the middle when there is room, and a body never pushes its own name away', () => {
    expect(fit([mercury, mars], [disc('mercury', 100, 20), disc('mars', 400, 20)])).toEqual({ mercury: 0, mars: 0 });
  });

  test('move aside before another body touches any part of them, not only the middle', () => {
    expect(fit([mercury], [disc('star', 205)])).toEqual({ mercury: 0 }); // 15 pixels between them
    expect(fit([mercury], [disc('star', 200)])).toEqual({ mercury: -4 }); // 10 pixels is too close
    expect(fit([mercury], [disc('star', 0)])).toEqual({ mercury: 4 });
  });

  test('disappear when they would have to leave their own body to be free', () => {
    expect(fit([mercury], [disc('star', 150)])).toEqual({ mercury: -54 }); // as far as it can go
    expect(fit([mercury], [disc('star', 148)])).toEqual({});
    expect(fit([mercury], [disc('star', 100, 105)])).toEqual({}); // right under it
  });

  test('of two that come close, the first one stays and the second one moves', () => {
    const next = { ...mars, x: 200 }; // starts 10 pixels after the end of the other
    expect(fit([mercury, next], [])).toEqual({ mercury: 0, mars: 2 });
    expect(fit([mercury, { ...next, x: 100 }], [])).toEqual({ mercury: 0 });
    expect(fit([mercury, { ...next, x: 100, y: 80 }], [])).toEqual({ mercury: 0, mars: 0 }); // on the next line
  });

  test('that are hidden themselves do not push others away', () => {
    expect(fit([mercury, { ...mars, x: 200 }], [disc('star', 100, 105)])).toEqual({ mars: 0 });
  });

  test('stay inside the picture', () => {
    expect(fit([mercury], [], 0, [60, 500])).toEqual({ mercury: 20 });
    expect(fit([mercury], [], 0, [120, 500])).toEqual({}); // its body is nearly gone
  });

  test('need more room to come back than to stay, so they never flicker', () => {
    const wedged = [disc('left', -6), disc('right', 206)]; // 16 pixels on both sides
    expect(fit([mercury], wedged, 0)).toEqual({ mercury: 0 });
    expect(fit([mercury], wedged, null)).toEqual({});
  });
});
