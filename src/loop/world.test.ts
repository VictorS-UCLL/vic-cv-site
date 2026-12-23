import { describe, expect, test } from 'vitest';
import { system, type BodySpec } from '../data/system';
import { fracture } from './debris';
import { pieceShapes } from './pieces';
import { distance, length, type Vec3 } from './vec';
import { createWorld, hit, launchMeteor, step, type World } from './world';

const star = system.find((spec) => spec.orbit === null)!;
const planets = system.filter((spec) => spec.orbit !== null);
const planet = planets[0];
const UP: Vec3 = [0, 1, 0];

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

describe('smash and repair', () => {
  test('a meteor breaks the planet and the loop repairs it', () => {
    const world = createWorld(system);
    launchMeteor(world, planet.id, UP);
    expect(missing(world)).toBe(0);
    run(world, 1);
    expect(missing(world)).toBeGreaterThan(0);
    run(world, 14);
    expect(missing(world)).toBe(0);
    const statuses = world.log.filter((line) => line.bodyId === planet.id).map((line) => line.status);
    expect(statuses.slice(-4)).toEqual(['OutOfSync', 'Progressing', 'Synced', 'Healthy']);
  });

  test.each<[string, Vec3]>([
    ['top', [0, 1, 0]],
    ['side', [1, 0, 0]],
    ['bottom', [0, -1, 0]],
  ])('a hit on the %s is repaired within 6 to 11 seconds', (_side, direction) => {
    const world = createWorld(system);
    hit(world, planet.id, direction);
    const seconds = runUntil(world, () => missing(world) === 0);
    expect(seconds).toBeGreaterThan(6);
    expect(seconds).toBeLessThan(11);
  });

  test('chunks near the impact are the fastest', () => {
    const world = createWorld(system);
    hit(world, planet.id, UP);
    const impact: Vec3 = [0, planet.radius, 0];
    const chunks = world.actual.bodies[planet.id].debris.toSorted(
      (a, b) => distance(a.centre, impact) - distance(b.centre, impact),
    );
    expect(length(chunks[0].velocity)).toBeGreaterThan(length(chunks.at(-1)!.velocity) * 3);
  });

  test('a second smash during a repair is repaired too', () => {
    const world = createWorld(system);
    hit(world, planet.id, UP);
    const broken = missing(world);
    runUntil(world, () => missing(world) < broken / 2);
    const halfway = missing(world);
    hit(world, planet.id, [0, -1, 0]);
    expect(missing(world)).toBeGreaterThan(halfway);
    run(world, 14);
    expect(missing(world)).toBe(0);
  });

  test('repairs take the same time on a slow and a fast screen', () => {
    const times = [30, 144].map((fps) => {
      const world = createWorld(system);
      hit(world, planet.id, UP);
      return runUntil(world, () => missing(world) === 0, fps);
    });
    expect(Math.abs(times[0] - times[1]) / times[0]).toBeLessThan(0.1);
  });

  test('debris is cleaned up', () => {
    const world = createWorld(system);
    for (let i = 0; i < 20; i++) hit(world, planet.id, UP);
    run(world, 5);
    expect(world.actual.bodies[planet.id].debris).toEqual([]);
  });

  test('a new entry in the data file is all a new body needs', () => {
    const extra: BodySpec = { ...planet, id: 'extra', name: 'Extra', layers: 12, wedges: 10 };
    const world = createWorld([...system, extra]);
    hit(world, 'extra', UP);
    expect(missing(world, 'extra')).toBeGreaterThan(0);
    expect(missing(world)).toBe(0);
    run(world, 14);
    expect(missing(world, 'extra')).toBe(0);
  });
});

describe('the printer', () => {
  test('nothing is printed while the debris is still flying', () => {
    const world = createWorld(system);
    hit(world, planet.id, UP);
    const body = world.actual.bodies[planet.id];
    const broken = missing(world);
    while (body.debris.length > 0) {
      expect(missing(world)).toBe(broken);
      expect(body.printer.lowered).toBe(0);
      step(world, 1 / 60);
    }
    runUntil(world, () => missing(world) < broken);
    expect(body.printer.lowered).toBe(1); // the nozzle came down first
  });

  test('every piece is laid right under the nozzle', () => {
    const world = createWorld(system);
    hit(world, planet.id, UP);
    const body = world.actual.bodies[planet.id];
    const shapes = world.shapes[planet.id];
    const wedgeWidth = (2 * Math.PI * planet.radius) / planet.wedges;
    let checked = 0;
    while (missing(world) > 0) {
      const before = [...body.placedAt];
      step(world, 1 / 240); // small steps, so the nozzle has hardly moved on when we look
      const laid = shapes.filter((shape, i) => before[i] === null && body.placedAt[i] !== null && shape.ring === 2);
      for (const shape of laid) {
        expect(distance(shape.centre, body.printer.tip)).toBeLessThan(wedgeWidth);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(100);
  });

  test('the nozzle never jumps, not even across a gap', () => {
    const world = createWorld(system);
    // A hit on the side leaves half circles, so there is a gap to cross on every layer.
    hit(world, planet.id, [1, 0, 0]);
    const { printer } = world.actual.bodies[planet.id];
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
    hit(world, planet.id, UP);
    runUntil(world, () => missing(world) === 0);
    run(world, 1);
    expect(world.actual.bodies[planet.id].printer.lowered).toBe(0);
  });
});

describe('fracture', () => {
  const shapes = pieceShapes(planet);
  const all = [...shapes.keys()];
  const impact: Vec3 = [0, planet.radius, 0];
  const chunks = fracture(shapes, all, impact);

  test('every broken piece ends up in exactly one chunk', () => {
    expect(chunks.flat().sort((a, b) => a - b)).toEqual(all);
  });

  test('chunks are smaller near the impact', () => {
    const gap = (chunk: number[]) => distance(shapes[chunk[0]].centre, impact);
    const sorted = chunks.toSorted((a, b) => gap(a) - gap(b));
    const half = Math.floor(sorted.length / 2);
    const average = (group: number[][]) => group.flat().length / group.length;
    expect(average(sorted.slice(0, half))).toBeLessThan(average(sorted.slice(half)));
  });
});

describe('when the star goes down', () => {
  test('it takes every planet with it, and the star is rebuilt before any planet', () => {
    const world = createWorld(system);
    hit(world, star.id, UP);

    runUntil(world, () => world.actual.blackHole !== null);
    expect(missing(world, star.id)).toBe(world.shapes[star.id].length);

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
    for (const spec of system) {
      const last = world.log.findLast((line) => line.bodyId === spec.id);
      expect(last?.status).toBe('Healthy');
    }
  });

  test('rebuilt planets are back on their orbits', () => {
    const world = createWorld(system);
    hit(world, star.id, UP);
    run(world, 1.5);
    runUntil(world, () => allMissing(world) === 0);
    for (const spec of planets) {
      expect(length(world.actual.bodies[spec.id].position)).toBeCloseTo(spec.orbit!.radius);
    }
  });

  test('it survives hits on everything at every stage', () => {
    const world = createWorld(system);
    for (let second = 0; second < 25; second++) {
      for (const spec of system) launchMeteor(world, spec.id, UP);
      run(world, 1);
    }
    runUntil(world, () => allMissing(world) === 0 && !world.actual.blackHole && !world.actual.supernova);
    expect(Object.values(world.actual.bodies).flatMap((body) => body.position).every(Number.isFinite)).toBe(true);
  });
});

describe('the log', () => {
  test('stays quiet when nothing happens, even after old lines have scrolled away', () => {
    const world = createWorld(system);
    for (let i = 0; i < 4; i++) {
      hit(world, planet.id, UP);
      run(world, 14);
    }
    const before = world.log;
    run(world, 3);
    expect(world.log).toBe(before);
  });
});
