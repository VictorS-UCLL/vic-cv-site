import { describe, expect, test } from 'vitest';
import { system } from '../data/system';
import { startSupernova } from './blackHole';
import { holdBody, releaseBody } from './drift';
import { explain } from './explain';
import { launchMeteor } from './impact';
import { createWorld, step, type World } from './world';

const planet = system.find((spec) => spec.id === 'dotquest')!;
const moon = system.find((spec) => spec.moonOf === planet.id)!;

/** Every sentence that comes by until all is well again, by its first words. */
function story(world: World): string[] {
  const seen: string[] = [];
  for (let i = 0; i < 60 * 60; i++) {
    step(world, 1 / 60);
    const [term] = explain(world).split(':');
    if (seen.at(-1) !== term) seen.push(term);
    if (seen.length > 1 && term.startsWith('My code')) break;
  }
  return seen.map((term) => (term.startsWith('My code') ? 'all is well' : term));
}

describe('the explanation', () => {
  test('follows the end of the world wave by wave', () => {
    const world = createWorld(system);
    startSupernova(world);
    expect(story(world)).toEqual(['OutOfSync', 'Sync wave 0', 'Sync wave 1', 'Sync wave 2', 'all is well']);
  });

  test('calls it self-heal when one planet is hit, and names it', () => {
    const world = createWorld(system);
    launchMeteor(world, planet.id, [0, planet.radius, 0], [0, -1, 0]);
    while (explain(world).startsWith('My code')) step(world, 1 / 60);
    expect(explain(world)).toContain('Self-heal: pieces of DotQuest are missing');
    expect(story(world)).toEqual(['Self-heal', 'Sync wave 2', 'all is well']);
  });

  test('calls it self-heal when one moon is hit', () => {
    const world = createWorld(system);
    launchMeteor(world, moon.id, [0, moon.radius, 0], [0, -1, 0]);
    while (explain(world).startsWith('My code')) step(world, 1 / 60);
    expect(explain(world)).toContain('Self-heal');
  });

  test('calls it drift when a planet is out of place', () => {
    const world = createWorld(system);
    holdBody(world, planet.id, [12, 0, 3]);
    step(world, 0.1);
    expect(explain(world)).toContain('Drift: DotQuest is not where my code says it should be. Let go');
    releaseBody(world, planet.id);
    step(world, 0.1);
    expect(explain(world)).toContain('like Argo CD undoes a manual change');
    expect(story(world).at(-1)).toBe('all is well');
  });
});
