// Says in one sentence what the loop is doing right now, with the word that Argo CD has for it. Like the
// loop itself, this only looks at what is there now, not at what happened.

import type { BodySpec } from '../data/system';
import { statusAtRest } from './reconcile';
import type { World } from './world';

/** With more planets broken than this, it is no accident any more but a rebuild of everything. */
const A_FEW = 2;

export function explain({ desired, actual, statuses }: World): string {
  const star = desired.find((spec) => spec.orbit === null);
  if (actual.supernova || actual.blackHole || (star && statuses[star.id] === 'OutOfSync')) {
    return 'OutOfSync: nothing matches my code any more. When the black hole is gone, the loop starts over, like Argo CD would from Git.';
  }
  if (star && statuses[star.id] !== 'Healthy') {
    return 'Sync wave 0: first the star, because everything depends on it. Argo CD has waves like this to do things in the right order.';
  }

  const held = desired.find(({ id }) => actual.bodies[id].held);
  if (held) return `Drift: ${held.name} is not where my code says it should be. Let go, and the loop pulls it back.`;
  const moved = desired.find(({ id }) => actual.bodies[id].sentTo !== null);
  if (moved) return `Drift: ${moved.name} is not where my code says it should be. The loop pulls it back, like Argo CD undoes a manual change.`;

  const broken = desired.filter((spec) => statuses[spec.id] !== statusAtRest(spec) || actual.bodies[spec.id].placedAt.includes(null));
  if (broken.length === 0) {
    return 'My code says what should exist, and a loop keeps checking if it does. Argo CD does the same for my homelab, with Git.';
  }
  const planets = broken.filter((spec) => !spec.moonOf);
  // A moon that is missing while its own planet is fine has to wait for other planets.
  const isWaiting = (spec: BodySpec) => spec.moonOf !== undefined && !planets.some(({ id }) => id === spec.moonOf);
  if (planets.length > A_FEW || (planets.length > 0 && broken.filter(isWaiting).length > A_FEW)) {
    return 'Sync wave 1: the star is healthy, so now all planets at the same time.';
  }
  if (planets.length === 0 && broken.length > 1) {
    return 'Sync wave 2: the moons had to wait until every planet was healthy.';
  }
  return `Self-heal: pieces of ${broken[0].name} are missing, so the loop prints them again. Nobody has to ask for it.`;
}
