// What happens when the star itself goes: it explodes, leaves a black hole, and the black hole
// swallows every planet. This file only causes the damage. The rebuild is the loop's work.

import type { BodySpec } from '../data/system';
import { breakOff } from './debris';
import { hasPieces, isStanding, piecesInPlace, type BlackHole } from './state';
import { add, length, scale, unit, type Vec3 } from './vec';
import type { World } from './world';

const CHARGE_SECONDS = 1.3; // the star swells and trembles before it goes
const HOLE_RADIUS = 0.75;
const PULL_AFTER_SECONDS = 0.9; // let the explosion spread before everything is dragged back
const PLANET_PULL = 23.5;
const TEAR_DISTANCE = 1.7; // closer than this, pieces are ripped off a planet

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
    for (const spec of world.desired) tearApart(world, spec);
    growOrClose(world, blackHole, dt);
  }
}

/**
 * True for a body that is gone together with the one it circles, until the loop starts to rebuild
 * it. The page hides its name for that long. A body that was hit on its own keeps its name.
 */
export function isLost(world: World, { id, moonOf }: BodySpec): boolean {
  const middle = world.desired.find((spec) => (moonOf ? spec.id === moonOf : spec.orbit === null));
  const middleIsDown =
    middle !== undefined && world.statuses[middle.id] !== 'Healthy' && !isStanding(world.actual.bodies[middle.id]);
  return middleIsDown && world.statuses[id] === 'OutOfSync' && !hasPieces(world.actual.bodies[id]);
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
  actual.blackHole = { age: 0, radius: 0, pull: 0, closing: false };
  actual.shock = { at: actual.time, strength: 0.45 };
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
  hole.radius -= 1.5 * dt;
  if (hole.radius <= 0) actual.blackHole = null; // and now the loop can start to rebuild
}

/** Drags a planet inwards. The closer it gets, the faster it falls and circles. */
export function fallInwards([x, y, z]: Vec3, pull: number, dt: number): Vec3 {
  const radius = Math.hypot(x, z);
  const closer = Math.max(radius - (PLANET_PULL * pull * dt) / Math.max(radius, 0.5), 0);
  const angle = Math.atan2(z, x) + (35 * pull * dt) / (radius ** 2 + 1);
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
