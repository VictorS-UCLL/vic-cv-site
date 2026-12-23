import { describe, expect, test } from 'vitest';
import { system } from '../data/system';
import { holdBody, releaseBody, throwBody } from './drift';
import { launchMeteor } from './impact';
import { statusAtRest } from './reconcile';
import { orbitPosition } from './state';
import { distance, length, scale, subtract, unit, type Vec3 } from './vec';
import { createWorld, step, type World } from './world';

const planets = system.filter((spec) => spec.orbit !== null && !spec.moonOf);
const planet = planets.find((spec) => spec.id === 'leuven-airlines')!;

const offOrbit = (world: World, spec = planet) =>
  distance(world.actual.bodies[spec.id].position, orbitPosition(spec, world.actual.time));

function run(world: World, seconds: number, each = () => {}) {
  for (let i = 0; i < seconds * 60; i++) {
    step(world, 1 / 60);
    each();
  }
}
/** Fails when two bodies are in the same place. Moons are too small to matter. */
function expectNoOverlap(world: World) {
  const big = system.filter((spec) => !spec.moonOf);
  for (const a of big) {
    for (const b of big) {
      if (a.id >= b.id) continue;
      const gap = distance(world.actual.bodies[a.id].position, world.actual.bodies[b.id].position);
      expect(gap).toBeGreaterThan(a.radius + b.radius);
    }
  }
}

describe('dragging a planet', () => {
  test('it stays where you hold it, and the loop only reports it', () => {
    const world = createWorld(system);
    holdBody(world, planet.id, [6, 0, 3]);
    run(world, 2);
    expect(world.actual.bodies[planet.id].position).toEqual([6, 0, 3]);
    expect(world.statuses[planet.id]).toBe('OutOfSync');
  });

  test('when you let go, the loop brings it back to its orbit', () => {
    const world = createWorld(system);
    const seen = new Set<string>();
    const watch = () => seen.add(world.statuses[planet.id]);
    holdBody(world, planet.id, [6, 0, 3]);
    run(world, 0.5, watch);
    releaseBody(world, planet.id);
    run(world, 6, watch);
    expect(offOrbit(world)).toBeLessThan(0.01);
    expect([...seen]).toEqual(['Healthy', 'OutOfSync', 'Progressing']);
    expect(world.statuses[planet.id]).toBe('Healthy');
  });

  test.each(planets.map((spec) => [spec.name, spec] as const))(
    '%s finds its way back from anywhere without going through another body',
    (_name, spec) => {
      for (let i = 0; i < 24; i++) {
        const world = createWorld(system);
        const angle = (i / 24) * 2 * Math.PI;
        const out = 2.5 + (i % 3) * 2.5;
        const spot: Vec3 = [Math.cos(angle) * out, 0, Math.sin(angle) * out];
        holdBody(world, spec.id, spot);
        expectNoOverlap(world);
        releaseBody(world, spec.id);
        run(world, 12, () => expectNoOverlap(world));
        expect(offOrbit(world, spec)).toBeLessThan(0.01);
      }
    },
  );

  test('it cannot be dragged into the star or out of the picture', () => {
    const world = createWorld(system);
    holdBody(world, planet.id, [0.1, 0, 0]);
    expectNoOverlap(world);
    holdBody(world, planet.id, [50, 0, 50]);
    expect(length(world.actual.bodies[planet.id].position)).toBeLessThan(22.6);
  });

  test('a planet that comes by pushes the one you hold aside', () => {
    const world = createWorld(system);
    const ahead = orbitPosition(planets[1], 8); // where the next planet will be in 8 seconds
    holdBody(world, planet.id, ahead);
    run(world, 16, () => expectNoOverlap(world));
  });

  test('the star stays where it is', () => {
    const world = createWorld(system);
    const star = system.find((spec) => spec.orbit === null)!;
    holdBody(world, star.id, [3, 0, 3]);
    expect(world.actual.bodies[star.id].position).toEqual([0, 0, 0]);
  });

  test('a planet that is smashed while you hold it is rebuilt on its orbit', () => {
    const world = createWorld(system);
    holdBody(world, planet.id, [6, 0, 3]);
    launchMeteor(world, planet.id, scale([0, 1, 0], planet.radius), [0, -1, 0]);
    run(world, 16);
    expect(world.actual.bodies[planet.id].placedAt).not.toContain(null);
    expect(world.actual.bodies[planet.id].held).toBe(false);
    expect(offOrbit(world)).toBeLessThan(0.01);
  });
});

describe('throwing a planet', () => {
  const moon = planets.find((spec) => spec.id === 'nasa-space-apps')!;
  const isGone = (world: World, id: string) => world.actual.bodies[id].placedAt.every((placedAt) => placedAt === null);

  test('thrown hard, it flies out of sight, is gone, and a new one is printed on its orbit', () => {
    const world = createWorld(system);
    const [x, , z] = world.actual.bodies[moon.id].position;
    holdBody(world, moon.id, [x, 0, z]);
    throwBody(world, moon.id, scale(unit([x, 0, z]), 20), 15); // away from everything

    run(world, 0.7);
    expect(isGone(world, moon.id)).toBe(false);
    expect(world.statuses[moon.id]).toBe('OutOfSync'); // the loop can't catch it
    expect(length(world.actual.bodies[moon.id].position)).toBeGreaterThan(20);

    run(world, 0.1);
    expect(isGone(world, moon.id)).toBe(true);
    expect(world.actual.bodies[moon.id].debris).toEqual([]); // it did not explode, it left
    run(world, 0.2);
    expect(world.statuses[moon.id]).toBe('Progressing');
    run(world, 12);
    expect(world.statuses[moon.id]).toBe('Healthy');
    expect(offOrbit(world, moon)).toBeLessThan(0.01);
  });

  test('thrown softly, it slows down and the loop brings the same one back', () => {
    const world = createWorld(system);
    throwBody(world, moon.id, [6, 0, 6], null);
    run(world, 0.2);
    expect(offOrbit(world, moon)).toBeGreaterThan(0.5);
    run(world, 8, () => {
      expect(isGone(world, moon.id)).toBe(false);
      expectNoOverlap(world);
    });
    expect(offOrbit(world, moon)).toBeLessThan(0.01);
  });

  test('two planets that collide both break, and both are rebuilt', () => {
    const world = createWorld(system);
    const [from, to] = [world.actual.bodies[moon.id].position, world.actual.bodies[planet.id].position];
    throwBody(world, moon.id, scale(unit(subtract(to, from)), 20), 40);
    run(world, 1);
    expect(isGone(world, moon.id)).toBe(true);
    expect(isGone(world, planet.id)).toBe(true);
    expect(world.actual.bodies[planet.id].debris.length).toBeGreaterThan(10);
    run(world, 22);
    for (const spec of system) expect(world.statuses[spec.id]).toBe(statusAtRest(spec));
  });

  test('the star survives a planet that is thrown at it', () => {
    const world = createWorld(system);
    throwBody(world, moon.id, scale(unit(world.actual.bodies[moon.id].position), -20), 40);
    run(world, 1);
    expect(isGone(world, moon.id)).toBe(true);
    expect(world.statuses.viclab).toBe('Healthy');
    expect(world.actual.supernova).toBeNull();
  });

  test('you can catch it again', () => {
    const world = createWorld(system);
    throwBody(world, moon.id, [20, 0, 0], 40);
    run(world, 0.1);
    holdBody(world, moon.id, [6, 0, 6]);
    run(world, 1);
    expect(world.actual.bodies[moon.id].position).toEqual([6, 0, 6]);
  });
});
