// A BAD VERSION. Plays a canary release that goes wrong, as Argo Rollouts does it for Cloud Ops:
//   1. One in five gets the new version. So the top of the planet makes room, and is printed again.
//   2. Its requests fail. Crumbs fall off, until the check has seen enough.
//   3. The new version breaks off, and the old one comes back.
// This file only takes pieces away. All the printing is the loop's work, like after a meteor: it sees
// that pieces are missing.

import { breakOff } from './debris';
import { RINGS } from './pieces';
import { hasPieces, orbitVelocity, type Release } from './state';
import { add, randomDirection, scale, unit, type Vec3 } from './vec';
import type { World } from './world';

/** The canary gets 1 of the 5 copies of the app. */
const SHARE = 1 / 5;
/** Taking away the old pieces at the top. */
const REPLACE_SECONDS = 0.6;
/** Each step takes at least this long, or nobody could read the caption. */
const CANARY_SECONDS = 4;
const FAILING_SECONDS = 3.8;
const CRUMB_EVERY = 0.22;
/** How long the result stays on the screen after everything is back. */
const RESULT_SECONDS = 7;

/** Only a planet that is all there and at rest can get a new version. */
export function canRelease({ desired, actual }: World, bodyId: string): boolean {
  const body = actual.bodies[bodyId];
  const isBusy = actual.release || actual.chaos || actual.supernova || actual.blackHole || !actual.isLoopUp;
  const hasMoved = body.held || body.thrown || body.sentTo;
  return !isBusy && !hasMoved && !body.placedAt.includes(null) && desired.some(({ id }) => id === bodyId);
}

export function startRelease(world: World, bodyId: string): void {
  if (!canRelease(world, bodyId)) return;
  const { wedges } = world.desired.find(({ id }) => id === bodyId)!;
  const perLayer = wedges * RINGS;
  const layers = world.shapes[bodyId].length / perLayer;
  const from = (layers - Math.round(layers * SHARE)) * perLayer;
  world.actual.release = { bodyId, from, startedAt: world.actual.time, step: 'replacing', seconds: 0, crumbs: 0 };
}

export function advanceRelease(world: World, dt: number): void {
  const { release } = world.actual;
  if (!release) return;
  const { placedAt, debris } = world.actual.bodies[release.bodyId];
  // Somebody hit the planet or the star. Then there is nothing left to release.
  if (!hasPieces(world.actual.bodies[release.bodyId]) || world.actual.supernova || !world.actual.isLoopUp) {
    world.actual.release = null;
    return;
  }

  release.seconds += dt;
  const isComplete = !placedAt.includes(null);
  if (release.step === 'replacing') {
    // From the top down, the other way round than it was printed.
    const left = 1 - release.seconds / REPLACE_SECONDS;
    placedAt.fill(null, Math.round(release.from + Math.max(left, 0) * (placedAt.length - release.from)));
    if (left <= 0) release.step = 'canary';
  } else if (release.step === 'canary') {
    if (isComplete && release.seconds > CANARY_SECONDS) next(release, 'failing');
  } else if (release.step === 'failing') {
    if (release.seconds > release.crumbs * CRUMB_EVERY) {
      release.crumbs += 1;
      const fromNew = newPieces(release, placedAt).slice(0, -1); // without its top piece it isn't standing
      breakAway(world, release, [fromNew[Math.floor(Math.random() * fromNew.length)]], 1);
    }
    if (release.seconds < FAILING_SECONDS) return;
    breakAway(world, release, newPieces(release, placedAt), 12);
    next(release, 'back');
  } else {
    if (!isComplete || debris.length > 0) release.seconds = 0;
    if (release.seconds > RESULT_SECONDS) world.actual.release = null;
  }
}

function next(release: Release, step: Release['step']): void {
  release.step = step;
  release.seconds = 0;
}

const newPieces = ({ from }: Release, placedAt: (number | null)[]) =>
  [...placedAt.keys()].filter((piece) => piece >= from && placedAt[piece] !== null);

/** Up and to the side, because the rest of the planet is under it. */
function breakAway(world: World, { bodyId }: Release, pieces: number[], chunkSize: number): void {
  const spec = world.desired.find(({ id }) => id === bodyId)!;
  const moving = orbitVelocity(world.desired, spec, world.actual.time);
  breakOff(world.actual.bodies[bodyId], world.shapes[bodyId], pieces, {
    chunkSize,
    velocityOf: ([x, , z], size) => {
      const aside = add(unit([x, 0, z]), scale(randomDirection(), 0.5));
      const away: Vec3 = add(aside, [0, 0.7, 0]);
      const speed = chunkSize === 1 ? 0.6 : (1.4 + Math.random()) / Math.cbrt(size); // a crumb just falls off
      return add(moving, scale(away, speed));
    },
  });
}
