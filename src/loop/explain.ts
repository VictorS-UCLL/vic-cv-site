// Says what the loop is doing right now, with the word that Argo CD has for it. Like the loop itself,
// this only looks at what is there now, not at what happened.

import type { BodySpec } from '../data/system';
import { storyNow } from './chaos';
import { statusAtRest } from './reconcile';
import { isStanding } from './state';
import type { World } from './world';

export interface Story {
  /** The word Argo CD uses for it. */
  term: string;
  text: string;
  /** When it goes in steps: all of them, and which one it is now. */
  steps?: { all: string[]; now: number };
  /** The planet where it happens, if there is one to look at. */
  at?: string;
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
/** The order in which everything is rebuilt. */
const ORDER = ['Star', 'Planets', 'Moons'];
const WAVES: Story[] = [
  { term: 'Sync wave 0', text: 'First the star, because everything depends on it.', steps: { all: ORDER, now: 0 } },
  { term: 'Sync wave 1', text: 'The star is healthy, so now all planets at the same time.', steps: { all: ORDER, now: 1 } },
  { term: 'Sync wave 2', text: 'The moons had to wait until every planet was healthy.', steps: { all: ORDER, now: 2 } },
];

const CHAOS: Story = {
  term: 'Chaos mode',
  text: 'Random meteors, on purpose. The ones with a story really happened in my projects.',
  chaos: 'on',
};
const AFTER_CHAOS: Story = { term: 'Self-heal', text: 'No more meteors. The loop goes on until everything is back, without any help.', chaos: 'after' };

// The numbers come from my own test for Cloud Ops: 5 copies of the app, about 5 requests per second.
const RELEASE = ['Canary', 'Check', 'Rollback'];
const CANARY: Story = {
  term: 'Canary',
  text: 'The new version starts small: only 1 of the 5 copies of the app gets it.',
  steps: { all: RELEASE, now: 0 },
};
const FAILING: Story = {
  term: 'Check failed',
  text: '20% of its requests go wrong. Argo Rollouts asks Prometheus every 30 seconds, and two bad answers are enough.',
  steps: { all: RELEASE, now: 1 },
};
const ROLLED_BACK: Story = {
  term: 'Rolled back',
  text: 'The old version is back by itself. In my real test that took 97 seconds, and 4% of all requests failed.',
  steps: { all: RELEASE, now: 2 },
  isLast: true,
};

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
    const incident = storyNow(actual.chaos)?.incident;
    if (incident) {
      const { moonOf } = desired.find(({ id }) => id === incident.bodyId)!;
      return { term: incident.title, text: incident.text, chaos: 'on', at: moonOf ?? incident.bodyId };
    }
    if (left > 0) return CHAOS;
    if (healthyFor === 0) return AFTER_CHAOS;
    return { term: 'Survived', text: `${meteors} meteors, and everything matches my code again.`, isLast: true };
  }

  if (actual.release) {
    const { step, bodyId } = actual.release;
    const story = step === 'back' ? ROLLED_BACK : step === 'failing' ? FAILING : CANARY;
    return { ...story, at: bodyId };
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
