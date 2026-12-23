import { describe, expect, test } from 'vitest';
import { system, type BodySpec } from '../data/system';
import { pieceShapes, type Vec3 } from './pieces';
import { createWorld, launchMeteor, smash, step, type World } from './world';

const planet = system.find((spec) => spec.orbit)!;
const UP: Vec3 = [0, 1, 0];

function run(world: World, seconds: number, fps = 60) {
  for (let i = 0; i < seconds * fps; i++) step(world, 1 / fps);
}
const missing = (world: World, id = planet.id) =>
  world.actual.bodies[id].placedAt.filter((placedAt) => placedAt === null).length;

/** Seconds from the smash until nothing is missing. */
function repairTime(world: World, fps = 60) {
  let frames = 0;
  while (missing(world) > 0 && frames < 60 * fps) {
    step(world, 1 / fps);
    frames++;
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
    run(world, 8);
    expect(missing(world)).toBe(0);
    expect(world.log.map((line) => line.status).slice(-4)).toEqual([
      'OutOfSync',
      'Progressing',
      'Synced',
      'Healthy',
    ]);
  });

  test.each<[string, Vec3]>([
    ['top', [0, 1, 0]],
    ['side', [1, 0, 0]],
    ['bottom', [0, -1, 0]],
  ])('repairing a hit on the %s takes about 4 seconds', (_side, direction) => {
    const world = createWorld(system);
    smash(world, planet.id, direction);
    const seconds = repairTime(world);
    expect(seconds).toBeGreaterThan(3);
    expect(seconds).toBeLessThan(5);
  });

  test('pieces near the impact are the fastest', () => {
    const world = createWorld(system);
    smash(world, planet.id, UP);
    const shapes = pieceShapes(planet);
    const byDistance = world.actual.bodies[planet.id].debris
      .map((debris) => ({
        distance: Math.hypot(...shapes[debris.piece].centre.map((n, i) => n - UP[i] * planet.radius)),
        speed: Math.hypot(...debris.velocity),
      }))
      .sort((a, b) => a.distance - b.distance);
    expect(byDistance[0].speed).toBeGreaterThan(byDistance.at(-1)!.speed * 3);
  });

  test('a second smash during a repair is repaired too', () => {
    const world = createWorld(system);
    smash(world, planet.id, UP);
    run(world, 2);
    const halfway = missing(world);
    expect(halfway).toBeGreaterThan(0);
    smash(world, planet.id, [0, -1, 0]);
    expect(missing(world)).toBeGreaterThan(halfway);
    run(world, 8);
    expect(missing(world)).toBe(0);
  });

  test('repairs take the same time on a slow and a fast screen', () => {
    const times = [30, 144].map((fps) => {
      const world = createWorld(system);
      smash(world, planet.id, UP);
      return repairTime(world, fps);
    });
    expect(Math.abs(times[0] - times[1])).toBeLessThan(0.2);
  });

  test('debris is cleaned up', () => {
    const world = createWorld(system);
    for (let i = 0; i < 20; i++) smash(world, planet.id, UP);
    run(world, 5);
    expect(world.actual.bodies[planet.id].debris).toEqual([]);
  });

  test('a new entry in the data file is all a new body needs', () => {
    const extra: BodySpec = { ...planet, id: 'extra', name: 'Extra', layers: 12, wedges: 10 };
    const world = createWorld([...system, extra]);
    smash(world, 'extra', UP);
    expect(missing(world, 'extra')).toBeGreaterThan(0);
    expect(missing(world)).toBe(0);
    run(world, 8);
    expect(missing(world, 'extra')).toBe(0);
  });
});
