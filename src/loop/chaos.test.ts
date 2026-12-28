import { describe, expect, test } from 'vitest';
import { system } from '../data/system';
import { incidents } from '../data/incidents';
import { startSupernova } from './blackHole';
import { startChaos, stopChaos } from './chaos';
import { explain, findBroken } from './explain';
import { createWorld, step, type World } from './world';

function run(world: World, seconds: number, each: () => void = () => {}) {
  for (let i = 0; i < seconds * 60; i++) {
    step(world, 1 / 60);
    each();
  }
}

describe('chaos mode', () => {
  test('never happens by itself', () => {
    const world = createWorld(system);
    run(world, 30, () => expect(world.actual.meteors).toEqual([]));
  });

  // The meteors are random, so try it a few times.
  test.each([1, 2, 3])('breaks a lot, never the star, and everything survives (%s)', () => {
    const world = createWorld(system);
    startChaos(world);
    let worst = 0;
    const hit = new Set<string>();
    const seen: string[] = [];
    run(world, 60, () => {
      expect(world.statuses.viclab).toBe('Healthy');
      worst = Math.max(worst, findBroken(world).filter((spec) => !spec.moonOf).length);
      for (const { bodyId } of world.actual.meteors) hit.add(bodyId);
      const term = explain(world)?.term ?? 'nothing';
      if (seen.at(-1) !== term) seen.push(term);
    });
    expect(worst).toBeGreaterThanOrEqual(2); // sometimes it is all of them
    expect(seen).toEqual(['Chaos mode', ...incidents.map(({ title }) => title), 'Self-heal', 'Survived', 'nothing']);
    expect(findBroken(world)).toEqual([]);
    for (const { bodyId } of incidents) expect(hit).toContain(bodyId); // every story has its meteor
  });

  test('tells nothing about the project under NDA', () => {
    for (const { bodyId } of incidents) expect(bodyId).not.toContain('ai-applications');
  });

  test('can be stopped', () => {
    const world = createWorld(system);
    startChaos(world);
    run(world, 4);
    stopChaos(world);
    const { meteors } = world.actual.chaos!;
    run(world, 5);
    expect(world.actual.chaos!.meteors).toBe(meteors);
  });

  test('is over when the star goes, and can not start without a loop', () => {
    const world = createWorld(system);
    startChaos(world);
    run(world, 2);
    startSupernova(world);
    run(world, 12);
    expect(world.actual.chaos).toBeNull();
    startChaos(world);
    expect(world.actual.chaos).toBeNull();
    expect(explain(world)?.needsScript).toBe(true);
  });
});
