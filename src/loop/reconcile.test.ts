import { describe, expect, test } from 'vitest';
import type { BodySpec } from '../data/system';
import { reconcile } from './reconcile';
import { createActualState, orbitPosition, type Chunk } from './state';

// 10 layers of 8 wedges and 3 rings: 24 pieces per layer, 240 in total.
const planet: BodySpec = {
  id: 'planet',
  name: 'Planet',
  wave: 1,
  radius: 1,
  layers: 10,
  wedges: 8,
  colour: '#fff',
  orbit: { radius: 3, periodSeconds: 60, startAngle: 0 },
};
const star: BodySpec = { ...planet, id: 'star', name: 'Star', wave: 0, orbit: null };

/** A system with the given pieces missing, and no debris left in the air. */
function damaged(missing: { planet?: number[]; star?: number[] }) {
  const actual = createActualState([star, planet]);
  actual.time = 100;
  actual.bodies.planet.position = orbitPosition(planet, actual.time);
  for (const [id, pieces] of Object.entries(missing)) {
    for (const piece of pieces) actual.bodies[id].placedAt[piece] = null;
  }
  return actual;
}
const run = (actual: ReturnType<typeof damaged>) => {
  const { actions, reports } = reconcile([star, planet], actual);
  return { actions, star: reports[0], planet: reports[1] };
};

describe('one body', () => {
  test('does nothing when actual matches desired', () => {
    const result = run(damaged({}));
    expect(result.actions).toEqual([]);
    expect(result.planet).toMatchObject({ status: 'Healthy', inPlace: 240, total: 240, layer: null });
  });

  test('prints the lowest missing layer first', () => {
    const result = run(damaged({ planet: [200, 100, 60] }));
    expect(result.actions[0]).toMatchObject({ type: 'print', piece: 60 });
    expect(result.planet).toMatchObject({ status: 'Progressing', layer: 3 });
  });

  test('only ever asks for pieces that are missing', () => {
    expect(run(damaged({ planet: [5] })).actions).toEqual([{ type: 'print', bodyId: 'planet', piece: 5 }]);
  });

  test('waits until the debris is gone before repairing', () => {
    const actual = damaged({ planet: [5, 6] });
    const chunk: Chunk = {
      pieces: [5, 6],
      centre: [0, 0, 0],
      position: [0, 0, 0],
      velocity: [0, 0, 0],
      spinAxis: [0, 1, 0],
      spinSpeed: 0,
      angle: 0,
      age: 0,
      size: 1,
    };
    actual.bodies.planet.debris = [chunk];
    expect(run(actual).actions).toEqual([]);
    expect(run(actual).planet).toMatchObject({ status: 'OutOfSync', inPlace: 238 });

    actual.bodies.planet.debris = [];
    expect(run(actual).actions).toMatchObject([{ piece: 5 }, { piece: 6 }]);
  });

  test('is Synced while the last pieces are hot, then Healthy', () => {
    const actual = damaged({});
    actual.bodies.planet.placedAt[239] = actual.time - 0.1;
    expect(run(actual).planet.status).toBe('Synced');
    actual.time += 1;
    actual.bodies.planet.position = orbitPosition(planet, actual.time);
    expect(run(actual).planet.status).toBe('Healthy');
  });

  test('does not change the state it is given', () => {
    const actual = damaged({ planet: [1, 2, 3] });
    const before = structuredClone(actual);
    run(actual);
    expect(actual).toEqual(before);
  });
});

describe('a planet that is off its orbit', () => {
  /** Moves the planet 2 to the right of where it should be. */
  function dragged(missing: number[] = []) {
    const actual = damaged({ planet: missing });
    const [x, y, z] = orbitPosition(planet, actual.time);
    actual.bodies.planet.position = [x + 2, y, z];
    return actual;
  }

  test('is sent to where it should be', () => {
    const actual = dragged();
    const result = run(actual);
    expect(result.actions).toEqual([{ type: 'move', bodyId: 'planet', to: orbitPosition(planet, actual.time) }]);
    expect(result.planet.status).toBe('Progressing');
    expect(result.planet.drift).toBeCloseTo(2);
  });

  test('is only reported while somebody holds it', () => {
    const actual = dragged();
    actual.bodies.planet.held = true;
    expect(run(actual).actions).toEqual([]);
    expect(run(actual).planet.status).toBe('OutOfSync');
  });

  test('is moved back first and printed after that', () => {
    expect(run(dragged([5])).actions.map((action) => action.type)).toEqual(['move']);
  });
});

describe('rebuild order', () => {
  test('a planet waits while the star is missing pieces', () => {
    const result = run(damaged({ star: [7], planet: [5] }));
    expect(result.actions).toEqual([{ type: 'print', bodyId: 'star', piece: 7 }]);
    expect(result.planet).toMatchObject({ status: 'OutOfSync', waitingFor: 'star' });
  });

  test('the star never waits for a planet', () => {
    expect(run(damaged({ planet: [5] })).star).toMatchObject({ status: 'Healthy', waitingFor: null });
  });

  test('nothing is printed while there is a black hole', () => {
    const actual = damaged({ star: [7], planet: [5] });
    actual.blackHole = { age: 1, radius: 1, pull: 1, closing: false };
    const result = run(actual);
    expect(result.actions).toEqual([]);
    expect(result.star.status).toBe('OutOfSync');
  });
});
