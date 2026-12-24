// CHAOS MODE. A shower of meteors on random planets and moons, to see whether the loop keeps up. It only
// causes damage, like a visitor who can't stop clicking. The loop doesn't know that it is on.

import type { BodySpec } from '../data/system';
import { findBroken } from './explain';
import { launchMeteor } from './impact';
import { hasPieces } from './state';
import { randomDirection, add, scale, unit, type Vec3 } from './vec';
import type { World } from './world';

const SHOWER_SECONDS = 16;
/** Time to fly to where you can see everything. */
const FIRST_AFTER = 1.2;
const SECONDS_BETWEEN = 0.45;
/** One in so many is for a planet, the others are for moons. With more, there would be nothing left to hit. */
const PLANET_EVERY = 5;
/** How long it stays on after everything is back, to tell that it survived. */
const APPLAUSE_SECONDS = 5;

export function startChaos({ actual }: World): void {
  if (actual.chaos || actual.supernova || !actual.isLoopUp) return;
  actual.chaos = { left: SHOWER_SECONDS, next: FIRST_AFTER, meteors: 0, healthyFor: 0 };
}

/** No more meteors. The loop still has to clean up. */
export function stopChaos({ actual }: World): void {
  if (actual.chaos) actual.chaos.left = 0;
}

export function advanceChaos(world: World, dt: number): void {
  const { actual } = world;
  const { chaos } = actual;
  if (!chaos) return;
  if (actual.supernova || !actual.isLoopUp) return void (actual.chaos = null); // somebody hit the star

  if (chaos.left > 0) {
    chaos.left -= dt;
    chaos.next -= dt;
    if (chaos.next > 0) return;
    chaos.next += SECONDS_BETWEEN;
    const target = pick(world, chaos.meteors % PLANET_EVERY === 0);
    if (!target) return;
    chaos.meteors += 1;
    launchFromAbove(world, target);
    return;
  }
  const isAllWell = actual.meteors.length === 0 && findBroken(world).length === 0;
  chaos.healthyFor = isAllWell ? chaos.healthyFor + dt : 0;
  if (chaos.healthyFor > APPLAUSE_SECONDS) actual.chaos = null;
}

/** Any planet or any moon that is still there. Never the star, because the loop runs on it. */
function pick({ desired, actual }: World, isForPlanet: boolean): BodySpec | undefined {
  const targets = desired.filter((spec) => spec.orbit && !spec.moonOf === isForPlanet && hasPieces(actual.bodies[spec.id]));
  return targets[Math.floor(Math.random() * targets.length)];
}

/** From the side of the camera, so you see it come. */
function launchFromAbove(world: World, { id, radius }: BodySpec): void {
  const aside = scale(randomDirection(), 0.6);
  const spot: Vec3 = scale(unit(add([0, 1, 0.5], aside)), radius);
  launchMeteor(world, id, spot, add(scale(unit(spot), -1), scale(randomDirection(), 0.3)));
}
