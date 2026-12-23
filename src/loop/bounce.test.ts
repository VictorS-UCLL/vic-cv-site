import { describe, expect, test } from 'vitest';
import { system, type BodySpec } from '../data/system';
import { isLost } from './blackHole';
import { dent } from './bounce';
import { launchMeteor } from './impact';
import { distance, scale, subtract, unit } from './vec';
import { createWorld, step, type World } from './world';

const star = system.find((spec) => spec.orbit === null)!;
const bySize = system.filter((spec) => spec.moonOf && spec.moonOf !== star.id).sort((a, b) => a.radius - b.radius);
const smallest = bySize[0];
const biggest = bySize.at(-1)!;
const planetOf = (moon: BodySpec) => system.find((spec) => spec.id === moon.moonOf)!;

const missing = (world: World, id: string) => world.actual.bodies[id].placedAt.filter((time) => time === null).length;

/** Shoots a moon from outside, so everything flies towards its planet. */
function shootAtPlanet(moon: BodySpec, each: (world: World) => void = () => {}) {
  const world = createWorld(system);
  const { bodies } = world.actual;
  const inwards = unit(subtract(bodies[planetOf(moon).id].position, bodies[moon.id].position));
  launchMeteor(world, moon.id, scale(inwards, -moon.radius), inwards);
  for (let i = 0; i < 4 * 60; i++) {
    step(world, 1 / 60);
    each(world);
  }
  return world;
}

describe('debris', () => {
  test.each(system.filter((spec) => spec.moonOf))('of $id never goes through a planet or another moon', (moon) => {
    shootAtPlanet(moon, ({ actual }) => {
      for (const chunk of actual.bodies[moon.id].debris) {
        for (const ground of system.filter((spec) => spec !== moon)) {
          expect(distance(chunk.position, actual.bodies[ground.id].position)).toBeGreaterThan(ground.radius * 0.999);
        }
      }
    });
  });

  test('bounces back, away from the planet', () => {
    const planet = planetOf(biggest);
    let closest = Infinity;
    let end = 0;
    shootAtPlanet(biggest, ({ actual }) => {
      const gaps = actual.bodies[biggest.id].debris.map((chunk) => distance(chunk.position, actual.bodies[planet.id].position) - planet.radius);
      if (gaps.length === 0) return;
      closest = Math.min(closest, ...gaps);
      end = Math.min(...gaps);
    });
    expect(closest).toBeLessThan(0.1); // some of it did hit the ground
    expect(end).toBeGreaterThan(closest);
  });
});

describe('a crater', () => {
  test('is made by a big moon, and stays small', () => {
    const planet = planetOf(biggest);
    let hole = 0;
    shootAtPlanet(biggest, (world) => (hole = Math.max(hole, missing(world, planet.id))));
    expect(hole).toBeGreaterThan(0);
    expect(hole).toBeLessThan(0.05 * createWorld(system).shapes[planet.id].length);
  });

  test('is not made by a tiny moon', () => {
    shootAtPlanet(smallest, (world) => expect(missing(world, planetOf(smallest).id)).toBe(0));
  });

  test.each([star, biggest])('is never made in $name', (spec) => {
    const world = createWorld(system);
    dent(world, spec, [0, spec.radius, 0], 1);
    expect(missing(world, spec.id)).toBe(0);
  });

  test('does not hide the names of the moons', () => {
    const world = createWorld(system);
    const planet = planetOf(biggest);
    launchMeteor(world, biggest.id, [0, biggest.radius, 0], [0, -1, 0]);
    dent(world, planet, [0, planet.radius, 0], 0.1); // on top, where the very last piece is
    for (let i = 0; i < 5 * 60; i++) {
      step(world, 1 / 60);
      expect(isLost(world, biggest)).toBe(false);
    }
  });

  test('is patched by the loop, with the nozzle pointing at the ground', () => {
    const world = createWorld(system);
    const planet = planetOf(biggest);
    const { printer } = world.actual.bodies[planet.id];
    dent(world, planet, [planet.radius, 0, 0], 0.1);
    expect(missing(world, planet.id)).toBeGreaterThan(0);
    let seconds = 0;
    for (; missing(world, planet.id) > 0; seconds += 1 / 60) {
      step(world, 1 / 60);
      if (printer.lowered > 0) expect(printer.patching).toBe(true);
    }
    expect(seconds).toBeLessThan(6);
  });
});
