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
  surface: 'moon',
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
  const { actions, statuses } = reconcile([star, planet], actual);
  return { actions, star: statuses.star, planet: statuses.planet };
};

describe('one body', () => {
  test('does nothing when actual matches desired', () => {
    const result = run(damaged({}));
    expect(result.actions).toEqual([]);
    expect(result.planet).toBe('Healthy');
  });

  test('prints the lowest missing layer first', () => {
    const result = run(damaged({ planet: [200, 100, 60] }));
    expect(result.actions[0]).toMatchObject({ type: 'print', piece: 60 });
    expect(result.planet).toBe('Progressing');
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
    expect(run(actual).planet).toBe('OutOfSync');

    actual.bodies.planet.debris = [];
    expect(run(actual).actions).toMatchObject([{ piece: 5 }, { piece: 6 }]);
  });

  test('is Synced while the last pieces are hot, then Healthy', () => {
    const actual = damaged({});
    actual.bodies.planet.placedAt[239] = actual.time - 0.1;
    expect(run(actual).planet).toBe('Synced');
    actual.time += 1;
    actual.bodies.planet.position = orbitPosition(planet, actual.time);
    expect(run(actual).planet).toBe('Healthy');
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
    expect(result.planet).toBe('Progressing');
  });

  test('is only reported while somebody holds it', () => {
    const actual = dragged();
    actual.bodies.planet.held = true;
    expect(run(actual).actions).toEqual([]);
    expect(run(actual).planet).toBe('OutOfSync');
  });

  test('is moved back first and printed after that', () => {
    expect(run(dragged([5])).actions.map((action) => action.type)).toEqual(['move']);
  });
});

describe('rebuild order', () => {
  test('a planet waits while the star is missing pieces', () => {
    const result = run(damaged({ star: [7], planet: [5] }));
    expect(result.actions).toEqual([{ type: 'print', bodyId: 'star', piece: 7 }]);
    expect(result.planet).toBe('OutOfSync');
  });

  test('the star never waits for a planet', () => {
    const result = run(damaged({ planet: [5] }));
    expect(result.star).toBe('Healthy');
    expect(result.planet).toBe('Progressing');
  });

  test('nothing is printed while there is a black hole', () => {
    const actual = damaged({ star: [7], planet: [5] });
    actual.blackHole = { age: 1, radius: 1, pull: 1, closing: false, darkFor: 0 };
    const result = run(actual);
    expect(result.actions).toEqual([]);
    expect(result.star).toBe('OutOfSync');
  });
});

describe('an unfinished planet', () => {
  const unfinished: BodySpec = { ...planet, printed: 0.5 };
  const topLayer = Array.from({ length: 24 }, (_, i) => 96 + i); // the last 24 of its 120 pieces
  function quiet() {
    const actual = createActualState([star, unfinished]);
    actual.time = 100;
    actual.bodies.planet.position = orbitPosition(unfinished, actual.time);
    return actual;
  }
  const ask = (actual: ReturnType<typeof quiet>) => reconcile([star, unfinished], actual);

  test('has only half of its layers, and is never done', () => {
    const actual = quiet();
    expect(actual.bodies.planet.placedAt.length).toBe(120);
    const { actions, statuses } = ask(actual);
    expect(statuses.planet).toBe('Progressing');
    expect(actions.map((action) => action.type === 'print' && action.piece)).toEqual(topLayer);
  });

  test('goes on with the piece that was laid the longest ago', () => {
    const actual = quiet();
    for (const piece of [96, 97, 98]) actual.bodies.planet.placedAt[piece] = 99;
    expect(ask(actual).actions[0]).toMatchObject({ piece: 99 });
    expect(ask(actual).actions.at(-1)).toMatchObject({ piece: 98 });
  });

  test('is repaired first when something is missing', () => {
    const actual = quiet();
    actual.bodies.planet.placedAt[7] = null;
    expect(ask(actual).actions).toEqual([{ type: 'print', bodyId: 'planet', piece: 7 }]);
  });

  test('does not keep others waiting', () => {
    const later: BodySpec = { ...planet, id: 'later', wave: 2 };
    const actual = createActualState([star, unfinished, later]);
    actual.time = 100;
    for (const spec of [unfinished, later]) actual.bodies[spec.id].position = orbitPosition(spec, actual.time);
    actual.bodies.planet.placedAt[100] = actual.time; // the printer was just here
    actual.bodies.later.placedAt[3] = null;
    expect(reconcile([star, unfinished, later], actual).actions).toContainEqual({ type: 'print', bodyId: 'later', piece: 3 });
  });
});
