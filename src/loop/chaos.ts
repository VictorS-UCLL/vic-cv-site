// CHAOS MODE. A shower of meteors on random moons, to see whether the loop keeps up. In between come the
// ones with a story: something that really happened, and it hits the project where it did. All of it is
// only damage, like a visitor who can't stop clicking. The loop doesn't know that it is on.

import { incidents } from '../data/incidents';
import type { BodySpec } from '../data/system';
import { findBroken } from './explain';
import { launchMeteor } from './impact';
import { hasPieces, type Chaos } from './state';
import { randomDirection, add, scale, unit, type Vec3 } from './vec';
import type { World } from './world';

/** Before the first story: time to fly to where you can see everything, and to read what this is. */
const INTRO_SECONDS = 4;
/** Time for one story, and how much of that the camera gets to fly there before the meteor comes. */
const STORY_SECONDS = 6;
const AIM_SECONDS = 1.1;
const SHOWER_SECONDS = INTRO_SECONDS + incidents.length * STORY_SECONDS;
const FIRST_AFTER = 1.2;
const SECONDS_BETWEEN = 0.6;
/** How long it stays on after everything is back, to tell that it survived. */
const APPLAUSE_SECONDS = 5;

export function startChaos({ actual }: World): void {
  if (actual.chaos || actual.supernova || !actual.isLoopUp) return;
  actual.release = null; // whatever that broke, the loop repairs
  actual.chaos = { left: SHOWER_SECONDS, next: FIRST_AFTER, meteors: 0, told: 0, healthyFor: 0 };
}

/** No more meteors. The loop still has to clean up. */
export function stopChaos({ actual }: World): void {
  if (actual.chaos) actual.chaos.left = 0;
}

/** The story of this moment, and how long it has been going on. Nothing during the intro. */
export function storyNow({ left }: Chaos) {
  const seconds = SHOWER_SECONDS - INTRO_SECONDS - left;
  const number = Math.floor(seconds / STORY_SECONDS);
  const incident = incidents[number];
  return left > 0 && incident ? { number, incident, seconds: seconds - number * STORY_SECONDS } : null;
}

export function advanceChaos(world: World, dt: number): void {
  const { actual } = world;
  const { chaos } = actual;
  if (!chaos) return;
  if (actual.supernova || !actual.isLoopUp) return void (actual.chaos = null); // somebody hit the star

  if (chaos.left > 0) {
    chaos.left -= dt;
    chaos.next -= dt;
    const story = storyNow(chaos);
    if (story && story.number === chaos.told && story.seconds > AIM_SECONDS) {
      chaos.told += 1;
      launchFromAbove(world, world.desired.find(({ id }) => id === story.incident.bodyId));
    }
    if (chaos.next > 0) return;
    chaos.next += SECONDS_BETWEEN;
    launchFromAbove(world, anyMoon(world));
    return;
  }
  const isAllWell = actual.meteors.length === 0 && findBroken(world).length === 0;
  chaos.healthyFor = isAllWell ? chaos.healthyFor + dt : 0;
  if (chaos.healthyFor > APPLAUSE_SECONDS) actual.chaos = null;
}

/** Any moon that is still there, apart from the ones with a story. Those have to wait for it. */
function anyMoon({ desired, actual }: World): BodySpec | undefined {
  const hasStory = (id: string) => incidents.some(({ bodyId }) => bodyId === id);
  const targets = desired.filter(({ id, moonOf }) => moonOf && !hasStory(id) && hasPieces(actual.bodies[id]));
  return targets[Math.floor(Math.random() * targets.length)];
}

/** From the side of the camera, so you see it come. */
function launchFromAbove(world: World, target: BodySpec | undefined): void {
  if (!target || !hasPieces(world.actual.bodies[target.id])) return;
  world.actual.chaos!.meteors += 1;
  const { id, radius } = target;
  const aside = scale(randomDirection(), 0.6);
  const spot: Vec3 = scale(unit(add([0, 1, 0.5], aside)), radius);
  launchMeteor(world, id, spot, add(scale(unit(spot), -1), scale(randomDirection(), 0.3)));
}
