// What happens when the star itself goes:
//   1. It swells and trembles, and then falls in on itself.
//   2. It explodes. A shockwave runs outwards, and rips off moons and crust when it passes.
//   3. It leaves a black hole that swallows everything.
//   4. That closes, and there is nothing left. Not even the loop, because it ran on the star.
// This file only causes the damage. The rebuild is the loop's work, once somebody starts it again.

import type { BodySpec } from '../data/system';
import { breakOff } from './debris';
import { RINGS } from './pieces';
import { statusAtRest } from './reconcile';
import { COOLING_SECONDS, hasPieces, isStanding, piecesInPlace, type BlackHole } from './state';
import { add, dot, length, randomDirection, scale, unit, type Vec3 } from './vec';
import type { World } from './world';

const CHARGE_SECONDS = 2.4;
const HOLE_RADIUS = 1.15;
/** How fast the shockwave runs outwards. It passes the last planet after a second and a half. */
export const WAVE_SPEED = 13;
const PULL_AFTER_SECONDS = 1.7; // let the shockwave pass before everything is dragged back
const PLANET_PULL = 52;
const TEAR_DISTANCE = 2.3; // closer than this, pieces are ripped off a planet
const DARK_SECONDS = 0.8;

export function startSupernova(world: World): void {
  if (world.actual.supernova || world.actual.blackHole) return; // it can only go once at a time
  world.actual.supernova = { progress: 0 };
}

export function advanceCollapse(world: World, dt: number): void {
  const { supernova, blackHole } = world.actual;
  if (supernova) {
    supernova.progress += dt / CHARGE_SECONDS;
    if (supernova.progress >= 1) explode(world);
  } else if (blackHole) {
    for (const spec of world.desired) {
      sweep(world, spec, WAVE_SPEED * blackHole.age, WAVE_SPEED * (blackHole.age + dt));
      tearApart(world, spec);
    }
    growOrClose(world, blackHole, dt);
  }
}

/** True from the moment the star starts to go until it is back. */
export function isOutage({ desired, actual, statuses }: World): boolean {
  const star = desired.find((spec) => spec.orbit === null);
  return actual.supernova !== null || actual.blackHole !== null || !actual.isLoopUp || (star !== undefined && statuses[star.id] !== 'Healthy');
}

/**
 * True for a body whose name would float around without anything to belong to: while the world ends,
 * and after that until it is its turn to be rebuilt. The page hides the name for that long. A body
 * that was hit on its own doesn't have to wait for others, so it keeps its name.
 */
export function isLost({ desired, actual, statuses }: World, { id, wave }: BodySpec): boolean {
  if (actual.supernova || actual.blackHole || !actual.isLoopUp) return true;
  if (hasPieces(actual.bodies[id]) || statuses[id] !== 'OutOfSync') return false;
  // A crater doesn't count: that is patched in no time. The top piece is always the last one, so while
  // that is still hot, the body was only just finished.
  const isBack = (spec: BodySpec) => {
    const { placedAt } = actual.bodies[spec.id];
    if (!isStanding({ placedAt })) return false;
    return statuses[spec.id] === statusAtRest(spec) || actual.time - placedAt.at(-1)! > 2 * COOLING_SECONDS;
  };
  return desired.some((spec) => spec.wave < wave && !isBack(spec));
}

function explode(world: World): void {
  const { actual } = world;
  for (const spec of world.desired.filter((candidate) => candidate.orbit === null)) {
    const body = actual.bodies[spec.id];
    breakOff(body, world.shapes[spec.id], piecesInPlace(body), {
      chunkSize: 11,
      velocityOf: (centre) => scale(unit(centre), 4 + Math.random() * 7),
    });
  }
  actual.supernova = null;
  actual.isLoopUp = false;
  actual.blackHole = { age: 0, radius: 0, pull: 0, closing: false, darkFor: 0 };
  actual.shock = { at: actual.time, strength: 0.6 };
  world.hitPause = 0.1;
}

function growOrClose(world: World, hole: BlackHole, dt: number): void {
  const { actual } = world;
  hole.age += dt;
  hole.pull = Math.min(Math.max(hole.age - PULL_AFTER_SECONDS, 0) / 0.8, 1);

  const bodies = Object.values(actual.bodies);
  if (bodies.every((body) => !hasPieces(body) && body.debris.length === 0)) hole.closing = true;

  if (!hole.closing) {
    hole.radius = Math.min(hole.radius + 1.8 * dt, HOLE_RADIUS);
    return;
  }
  hole.radius = Math.max(hole.radius - 2.4 * dt, 0);
  if (hole.radius === 0) hole.darkFor += dt;
  if (hole.darkFor > DARK_SECONDS) actual.blackHole = null; // and now a rebuild could start
}

/** The shockwave went from `before` to `now`, measured from the star. Did it pass this body? */
function sweep(world: World, spec: BodySpec, before: number, now: number): void {
  const body = world.actual.bodies[spec.id];
  const away = length(body.position);
  if (spec.orbit === null || away <= before || away > now || !hasPieces(body)) return;

  const shapes = world.shapes[spec.id];
  const outwards = unit(body.position);
  // A moon is blown to bits. A planet only loses its crust, on the side of the star.
  const isHit = (piece: number) =>
    spec.moonOf !== undefined || (shapes[piece].ring === RINGS - 1 && dot(unit(shapes[piece].centre), outwards) < -0.45);
  breakOff(body, shapes, piecesInPlace(body).filter(isHit), {
    chunkSize: spec.moonOf ? 9 : 4,
    velocityOf: (centre) => add(scale(outwards, 3 + Math.random() * 4), add(scale(unit(centre), 1.5), scale(randomDirection(), 1.2))),
  });
}

/** Drags a planet inwards. The closer it gets, the faster it falls and circles. */
export function fallInwards([x, y, z]: Vec3, pull: number, dt: number): Vec3 {
  const radius = Math.hypot(x, z);
  const closer = Math.max(radius - (PLANET_PULL * pull * dt) / Math.max(radius, 0.5), 0);
  const angle = Math.atan2(z, x) + (60 * pull * dt) / (radius ** 2 + 1);
  return [Math.cos(angle) * closer, y, Math.sin(angle) * closer];
}

/** Rips off the pieces that came too close, so a planet unravels from the side facing the hole. */
function tearApart(world: World, spec: BodySpec): void {
  const body = world.actual.bodies[spec.id];
  const shapes = world.shapes[spec.id];
  const torn = piecesInPlace(body).filter(
    (piece) => length(add(body.position, shapes[piece].centre)) < TEAR_DISTANCE,
  );
  breakOff(body, shapes, torn, {
    chunkSize: 11,
    velocityOf: (centre) => {
      const [x, , z] = unit(add(body.position, centre));
      return [-z * 4, (Math.random() - 0.5) * 2, x * 4]; // sideways, so it joins the swirl
    },
  });
}
