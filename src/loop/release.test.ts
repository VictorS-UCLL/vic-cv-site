import { describe, expect, test } from 'vitest';
import { RELEASED, system } from '../data/system';
import { startSupernova } from './blackHole';
import { startChaos } from './chaos';
import { explain } from './explain';
import { launchMeteor } from './impact';
import { canRelease, startRelease } from './release';
import { isNewVersion } from './state';
import { createWorld, step, type World } from './world';

const body = (world: World) => world.actual.bodies[RELEASED];
const newOnes = (world: World) =>
  body(world).placedAt.filter((placedAt, piece) => placedAt !== null && isNewVersion(world.actual, RELEASED, piece)).length;

function run(world: World, seconds: number, each: () => void = () => {}) {
  for (let i = 0; i < seconds * 60; i++) {
    step(world, 1 / 60);
    each();
  }
}

describe('a bad version', () => {
  test('gets one in five, breaks off, and the loop brings the old one back', () => {
    const world = createWorld(system);
    startRelease(world, RELEASED);
    const seen: string[] = [];
    let most = 0;
    let lowest = Infinity;
    let seconds = 0;
    run(world, 40, () => {
      most = Math.max(most, newOnes(world));
      lowest = Math.min(lowest, body(world).placedAt.indexOf(null) === -1 ? Infinity : body(world).placedAt.indexOf(null));
      if (world.actual.release) seconds += 1 / 60;
      const term = explain(world)?.term ?? 'nothing';
      if (seen.at(-1) !== term) seen.push(term);
    });
    expect(seen).toEqual(['Canary', 'Check failed', 'Rolled back', 'nothing']);
    const all = body(world).placedAt.length;
    expect(most / all).toBeCloseTo(1 / 5, 1);
    expect(lowest).toBe(all - most); // the rest of the planet was never touched
    expect(newOnes(world)).toBe(0);
    expect(body(world).placedAt).not.toContain(null);
    expect(seconds).toBeLessThan(22); // 10 to 15 for the release, and some time to read the result
    expect(canRelease(world, RELEASED)).toBe(true);
  });

  test('only ships to a planet that is fine, and one at a time', () => {
    const world = createWorld(system);
    startRelease(world, RELEASED);
    const { release } = world.actual;
    run(world, 1);
    startRelease(world, RELEASED);
    expect(world.actual.release).toBe(release);

    const broken = createWorld(system);
    launchMeteor(broken, RELEASED, [0, 0.55, 0], [0, -1, 0]);
    run(broken, 2);
    startRelease(broken, RELEASED);
    expect(broken.actual.release).toBeNull();
  });

  test.each([
    ['a meteor', (world: World) => launchMeteor(world, RELEASED, [0, 0.55, 0], [0, -1, 0])],
    ['the end of the star', startSupernova],
    ['chaos mode', startChaos],
  ])('is over after %s', (_, disturb) => {
    const world = createWorld(system);
    startRelease(world, RELEASED);
    run(world, 3);
    disturb(world);
    run(world, 2);
    expect(world.actual.release).toBeNull();
  });
});
