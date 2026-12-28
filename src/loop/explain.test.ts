import { describe, expect, test } from 'vitest';
import { incidents } from '../data/incidents';
import { RELEASED, system, type BodySpec } from '../data/system';
import { startSupernova } from './blackHole';
import { startChaos } from './chaos';
import { holdBody, releaseBody } from './drift';
import { explain } from './explain';
import { launchMeteor } from './impact';
import { startRelease } from './release';
import { createWorld, startLoop, step, type World } from './world';

const planet = system.find((spec) => spec.id === 'dotquest')!;
const moon = system.find((spec) => spec.moonOf === planet.id)!;

/** Everything that comes by until all is well again. Runs the script when it is asked to. */
function story(world: World): string[] {
  const seen: string[] = [];
  for (let i = 0; i < 60 * 60; i++) {
    step(world, 1 / 60);
    const now = explain(world);
    if (now && seen.at(-1) !== now.term) seen.push(now.term);
    if (now?.needsScript) startLoop(world);
    if (!now) break;
  }
  expect(explain(world)).toBeNull();
  return seen;
}
function hit(world: World, { id, radius }: BodySpec) {
  launchMeteor(world, id, [0, radius, 0], [0, -1, 0]);
  while (!explain(world)) step(world, 1 / 60);
}

describe('the explanation', () => {
  test('follows the end of the world wave by wave', () => {
    const world = createWorld(system);
    startSupernova(world);
    expect(story(world)).toEqual(['OutOfSync', 'vicLab is down', 'Sync wave 0', 'Sync wave 1', 'Sync wave 2']);
  });

  test('calls it self-heal when one planet is hit, and names it', () => {
    const world = createWorld(system);
    hit(world, planet);
    expect(explain(world)).toMatchObject({ term: 'Self-heal', text: expect.stringContaining('Pieces of DotQuest') });
    for (let i = 0; i < 300; i++) step(world, 1 / 60); // also halfway, when its moons are missing as well
    expect(explain(world)?.text).toContain('Pieces of DotQuest');
    expect(story(world)).toEqual(['Self-heal', 'Sync wave 2']);
  });

  test('calls it self-heal when one moon is hit', () => {
    const world = createWorld(system);
    hit(world, moon);
    expect(explain(world)).toMatchObject({ term: 'Self-heal', text: expect.stringContaining(moon.name) });
    expect(story(world)).toEqual(['Self-heal']);
  });

  test('calls it drift when a planet is out of place', () => {
    const world = createWorld(system);
    holdBody(world, planet.id, [12, 0, 3]);
    step(world, 0.1);
    expect(explain(world)).toMatchObject({ term: 'Drift', text: expect.stringContaining('Let go') });
    releaseBody(world, planet.id);
    step(world, 0.1);
    expect(explain(world)).toMatchObject({ term: 'Drift', text: expect.stringContaining('like Argo CD undoes a manual change') });
    expect(story(world)).toEqual(['Drift']);
  });

  test('says that vicLab is down for real when there is no star, and the rest still repairs itself', () => {
    const world = createWorld(system.filter(({ orbit }) => orbit));
    expect(explain(world)).toMatchObject({ term: 'vicLab is down', isForReal: true });
    launchMeteor(world, planet.id, [0, planet.radius, 0], [0, -1, 0]);
    const seen = new Set<string>();
    for (let i = 0; i < 60 * 40; i++) {
      step(world, 1 / 60);
      seen.add(explain(world)!.term);
    }
    expect(seen).toContain('Self-heal');
    expect(explain(world)?.isForReal).toBe(true);
  });

  test('without a star, chaos mode and a bad version still run to the end', () => {
    const world = createWorld(system.filter(({ orbit }) => orbit));
    const play = () => {
      const seen = new Set<string>();
      for (let i = 0; i < 60 * 180; i++) {
        step(world, 1 / 60);
        const now = explain(world)!;
        seen.add(now.term);
        if (now.isForReal) break;
      }
      expect(explain(world)?.isForReal).toBe(true);
      return [...seen];
    };
    startChaos(world);
    expect(play()).toEqual(expect.arrayContaining(['Chaos mode', ...incidents.map(({ title }) => title), 'Survived']));
    startRelease(world, RELEASED);
    expect(play()).toEqual(['Canary', 'Check failed', 'Rolled back', 'vicLab is down']);
  });
});
