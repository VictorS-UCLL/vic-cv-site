// Says what the loop is doing right now, with the word that Argo CD has for it. Like the loop itself,
// this only looks at what is there now, not at what happened.

import type { BodySpec } from '../data/system';
import { statusAtRest } from './reconcile';
import { isStanding } from './state';
import type { World } from './world';

export interface Story {
  /** The word Argo CD uses for it. */
  term: string;
  text: string;
  /** In a rebuild of everything: which wave it is. */
  wave?: 0 | 1 | 2;
  /** The loop is down, and only a script can start it again. */
  needsScript?: boolean;
  /** Chaos mode: the meteors are coming, or they stopped and the loop is still busy. */
  chaos?: 'on' | 'after';
  /** Not part of the game: the real vicLab is down. */
  isForReal?: boolean;
  /** After this there is nothing more to tell. */
  isLast?: boolean;
}

const COLLAPSE: Story = { term: 'OutOfSync', text: 'Nothing matches my code any more. And the loop that repairs things ran on that star.' };
const DOWN: Story = {
  term: 'vicLab is down',
  text: 'The loop went down with it, so nothing repairs itself now. In real life I reinstall Talos and run one script. Then Argo CD rebuilds the rest.',
  needsScript: true,
};
const DOWN_FOR_REAL: Story = {
  term: 'vicLab is down',
  text: 'For real. This page comes from the backup copy, until my laptop is back.',
  isForReal: true,
  isLast: true,
};
const WAVES: Story[] = [
  { term: 'Sync wave 0', text: 'First the star, because everything depends on it.', wave: 0 },
  { term: 'Sync wave 1', text: 'The star is healthy, so now all planets at the same time.', wave: 1 },
  { term: 'Sync wave 2', text: 'The moons had to wait until every planet was healthy.', wave: 2 },
];

const CHAOS: Story = {
  term: 'Chaos mode',
  text: 'Random meteors, on purpose. Netflix is known for testing its own servers like this.',
  chaos: 'on',
};
const AFTER_CHAOS: Story = { term: 'Self-heal', text: 'No more meteors. The loop goes on until everything is back, without any help.', chaos: 'after' };

/** With more bodies broken than this, it is no accident any more but a rebuild of everything. */
const A_FEW = 2;

/** Everything that is not as it should be. */
export const findBroken = ({ desired, actual, statuses }: World): BodySpec[] =>
  desired.filter((spec) => statuses[spec.id] !== statusAtRest(spec) || actual.bodies[spec.id].placedAt.includes(null));

/** Returns null when all is well. Without a star in the desired state, vicLab is down for real. */
export function explain(world: World): Story | null {
  const { desired, actual, statuses } = world;
  if (actual.supernova || actual.blackHole) return COLLAPSE;
  if (!actual.isLoopUp) return DOWN;
  const star = desired.find((spec) => spec.orbit === null);
  if (star && statuses[star.id] !== 'Healthy') return WAVES[0];

  if (actual.chaos) {
    const { left, healthyFor, meteors } = actual.chaos;
    if (left > 0) return CHAOS;
    if (healthyFor === 0) return AFTER_CHAOS;
    return { term: 'Survived', text: `${meteors} meteors, and everything matches my code again.`, isLast: true };
  }

  const held = desired.find(({ id }) => actual.bodies[id].held);
  if (held) return { term: 'Drift', text: `${held.name} is not where my code says it should be. Let go, and the loop pulls it back.` };
  const moved = desired.find(({ id }) => actual.bodies[id].sentTo !== null);
  if (moved) return { term: 'Drift', text: `${moved.name} is not where my code says it should be. The loop pulls it back, like Argo CD undoes a manual change.` };

  const broken = findBroken(world);
  if (broken.length === 0) return star ? null : DOWN_FOR_REAL;
  const planets = broken.filter((spec) => !spec.moonOf);
  // A moon that is missing while its own planet is fine has to wait for other planets.
  const isWaiting = (spec: BodySpec) => spec.moonOf !== undefined && !planets.some(({ id }) => id === spec.moonOf);
  if (planets.length > A_FEW || (planets.length > 0 && broken.filter(isWaiting).length > A_FEW)) return WAVES[1];
  if (planets.length === 0 && broken.length > 1) return WAVES[2];
  // A planet that is gone took its moons with it, so it is about the planet. But a piece of a moon can also
  // make a crater in a planet that is fine otherwise, and then it is about the moon.
  const main = planets.find(({ id }) => !isStanding(actual.bodies[id])) ?? broken.find(({ moonOf }) => moonOf) ?? broken[0];
  return { term: 'Self-heal', text: `Pieces of ${main.name} are missing, so the loop prints them again. Nobody has to ask for it.` };
}
