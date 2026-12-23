import { describe, expect, test } from 'vitest';
import { system, type BodySpec } from '../data/system';
import { isLost } from './blackHole';
import { fracture } from './debris';
import { launchMeteor } from './impact';
import { pieceShapes } from './pieces';
import { distance, length, scale, type Vec3 } from './vec';
import { createWorld, step, type World } from './world';

const star = system.find((spec) => spec.orbit === null)!;
const planets = system.filter((spec) => spec.orbit !== null);
const planet = planets[0];

const missing = (world: World, id = planet.id) =>
  world.actual.bodies[id].placedAt.filter((placedAt) => placedAt === null).length;
const allMissing = (world: World) => system.reduce((sum, spec) => sum + missing(world, spec.id), 0);

function run(world: World, seconds: number, fps = 60) {
  for (let i = 0; i < seconds * fps; i++) step(world, 1 / fps);
}
/** Runs until the condition holds and returns how many seconds that took. */
function runUntil(world: World, done: () => boolean, fps = 60, limit = 60) {
  let frames = 0;
  while (!done()) {
    if (frames++ > limit * fps) throw new Error(`Still not done after ${limit} seconds`);
    step(world, 1 / fps);
  }
  return frames / fps;
}
/** Launches a meteor straight down on top of a body. */
function launch(world: World, id = planet.id) {
  const { radius } = world.desired.find((spec) => spec.id === id)!;
  launchMeteor(world, id, [0, radius, 0], [0.2, -1, 0]);
}
/** The same, and waits until the body is completely gone. */
function destroy(world: World, id = planet.id, fps = 60) {
  launch(world, id);
  runUntil(world, () => missing(world, id) === world.shapes[id].length, fps);
}

describe('smash and rebuild', () => {
  test('a meteor destroys the whole planet and the loop rebuilds it', () => {
    const world = createWorld(system);
    const seen = [world.statuses[planet.id]];
    destroy(world);
    runUntil(world, () => {
      const now = world.statuses[planet.id];
      if (now !== seen.at(-1)) seen.push(now);
      return now === 'Healthy';
    });
    expect(missing(world)).toBe(0);
    expect(seen).toEqual(['Healthy', 'OutOfSync', 'Progressing', 'Synced', 'Healthy']);
  });

  test('a rebuild takes 10 to 14 seconds, counted from the burst', () => {
    const world = createWorld(system);
    destroy(world);
    const seconds = runUntil(world, () => missing(world) === 0);
    expect(seconds).toBeGreaterThan(10);
    expect(seconds).toBeLessThan(14);
  });

  test('a second smash during a rebuild is repaired too', () => {
    const world = createWorld(system);
    destroy(world);
    runUntil(world, () => missing(world) < world.shapes[planet.id].length / 2);
    destroy(world);
    runUntil(world, () => missing(world) === 0);
  });

  test('a rebuild takes the same time on a slow and a fast screen', () => {
    const times = [30, 144].map((fps) => {
      const world = createWorld(system);
      destroy(world, planet.id, fps);
      return runUntil(world, () => missing(world) === 0, fps);
    });
    expect(Math.abs(times[0] - times[1]) / times[0]).toBeLessThan(0.05);
  });

  test('debris is cleaned up, also after a lot of clicking', () => {
    const world = createWorld(system);
    for (let i = 0; i < 20; i++) launch(world);
    run(world, 6);
    expect(world.actual.bodies[planet.id].debris).toEqual([]);
    expect(world.actual.meteors).toEqual([]);
  });

  test('a new entry in the data file is all a new body needs', () => {
    const extra: BodySpec = { ...planet, id: 'extra', name: 'Extra', layers: 12, wedges: 10 };
    const world = createWorld([...system, extra]);
    destroy(world, 'extra');
    expect(missing(world)).toBe(0);
    runUntil(world, () => missing(world, 'extra') === 0);
  });
});

describe('the printer', () => {
  test('nothing is printed while the debris is still flying', () => {
    const world = createWorld(system);
    destroy(world);
    const body = world.actual.bodies[planet.id];
    const total = missing(world);
    while (body.debris.length > 0) {
      expect(missing(world)).toBe(total);
      expect(body.printer.lowered).toBe(0);
      step(world, 1 / 60);
    }
    runUntil(world, () => missing(world) < total);
    expect(body.printer.lowered).toBe(1); // the nozzle came down first
  });

  test('every piece is laid right under the nozzle', () => {
    const world = createWorld(system);
    destroy(world);
    const body = world.actual.bodies[planet.id];
    const shapes = world.shapes[planet.id];
    const wedgeWidth = (2 * Math.PI * planet.radius) / planet.wedges;
    let checked = 0;
    while (missing(world) > 0) {
      const before = [...body.placedAt];
      step(world, 1 / 240); // small steps, so the nozzle has hardly moved on when we look
      const laid = shapes.filter((shape, i) => before[i] === null && body.placedAt[i] !== null && shape.ring === 2);
      for (const shape of laid) {
        // The nozzle follows the outer wall, so compare with the part of the wall next to the piece.
        const [x, y, z] = shape.centre;
        const outwards = shape.radius / Math.hypot(x, z);
        expect(distance([x * outwards, y, z * outwards], body.printer.tip)).toBeLessThan(wedgeWidth);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(100);
  });

  test('the nozzle never jumps, not even across a gap', () => {
    const world = createWorld(system);
    const { printer, placedAt } = world.actual.bodies[planet.id];
    // Take away one half by hand, so there is a gap to cross on every layer.
    world.shapes[planet.id].forEach((shape, i) => {
      if (shape.centre[0] > 0) placedAt[i] = null;
    });
    runUntil(world, () => printer.lowered === 1);
    let last = printer.tip;
    while (missing(world) > 0) {
      step(world, 1 / 60);
      expect(distance(printer.tip, last)).toBeLessThan(0.5); // at most one frame of travel
      last = printer.tip;
    }
  });

  test('the nozzle leaves when the work is done', () => {
    const world = createWorld(system);
    destroy(world);
    runUntil(world, () => missing(world) === 0);
    run(world, 1);
    expect(world.actual.bodies[planet.id].printer.lowered).toBe(0);
  });
});

describe('fracture', () => {
  const shapes = pieceShapes(planet);
  const all = [...shapes.keys()];
  const damageDistance = (centre: Vec3) => distance(centre, [0, planet.radius, 0]);
  const chunks = fracture(shapes, all, { chunkSize: 7, damageDistance });

  test('every broken piece ends up in exactly one chunk', () => {
    expect(chunks.flat().sort((a, b) => a - b)).toEqual(all);
  });

  test('chunks are smaller near the damage', () => {
    const gap = (chunk: number[]) => damageDistance(shapes[chunk[0]].centre);
    const sorted = chunks.toSorted((a, b) => gap(a) - gap(b));
    const half = Math.floor(sorted.length / 2);
    const average = (group: number[][]) => group.flat().length / group.length;
    expect(average(sorted.slice(0, half))).toBeLessThan(average(sorted.slice(half)));
  });
});

describe('when the star goes down', () => {
  test('it takes every planet with it, and the star is rebuilt before any planet', () => {
    const world = createWorld(system);
    destroy(world, star.id);

    const outage = runUntil(world, () => world.actual.blackHole === null);
    expect(outage).toBeLessThan(9);
    for (const spec of system) {
      expect(missing(world, spec.id)).toBe(world.shapes[spec.id].length);
      expect(world.actual.bodies[spec.id].debris).toEqual([]);
    }

    runUntil(world, () => missing(world, star.id) === 0);
    for (const spec of planets) expect(missing(world, spec.id)).toBe(world.shapes[spec.id].length);

    runUntil(world, () => allMissing(world) === 0);
    run(world, 1);
    for (const spec of system) expect(world.statuses[spec.id]).toBe('Healthy');
  });

  test('a body is lost from its destruction until its own rebuild starts', () => {
    const world = createWorld(system);
    const lost = () => system.filter((spec) => isLost(world, spec.id)).map((spec) => spec.id);
    expect(lost()).toEqual([]);
    destroy(world, star.id);
    runUntil(world, () => world.actual.blackHole!.closing); // it has swallowed everything
    expect(lost()).toEqual(system.map((spec) => spec.id));

    runUntil(world, () => world.statuses[star.id] === 'Progressing');
    expect(lost()).toEqual(planets.map((spec) => spec.id)); // the star is first, the planets still wait

    runUntil(world, () => world.statuses[planet.id] === 'Progressing');
    expect(lost()).toEqual([]);
  });

  test('a planet that is hit on its own is never lost', () => {
    const world = createWorld(system);
    destroy(world);
    runUntil(world, () => {
      expect(isLost(world, planet.id)).toBe(false);
      return missing(world) === 0;
    });
  });

  test('rebuilt planets are back on their orbits', () => {
    const world = createWorld(system);
    destroy(world, star.id);
    runUntil(world, () => world.actual.blackHole === null);
    runUntil(world, () => allMissing(world) === 0);
    for (const spec of planets) {
      expect(length(world.actual.bodies[spec.id].position)).toBeCloseTo(spec.orbit!.radius);
    }
  });

  test('it survives hits on everything at every stage', () => {
    const world = createWorld(system);
    for (let second = 0; second < 25; second++) {
      for (const spec of system) launch(world, spec.id);
      run(world, 1);
    }
    runUntil(world, () => allMissing(world) === 0 && !world.actual.blackHole && !world.actual.supernova);
    const positions = Object.values(world.actual.bodies).map((body) => scale(body.position, 1));
    expect(positions.flat().every(Number.isFinite)).toBe(true);
  });
});

describe('the statuses', () => {
  test('are only replaced when one changes, so the page is not redrawn for nothing', () => {
    const world = createWorld(system);
    destroy(world);
    run(world, 16);
    const before = world.statuses;
    run(world, 3);
    expect(world.statuses).toBe(before);
  });
});
