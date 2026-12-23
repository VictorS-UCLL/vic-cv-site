// WHERE THE BODIES ARE. Left alone, a planet coasts along its orbit. In Explore mode you can drag
// it away. The loop then sees that it is not where it should be and asks for it to be moved back,
// the way Argo CD undoes a change that somebody made by hand.
//
// Throw a planet hard enough and it is gone for good. Nobody tells the loop. It sees a planet
// without pieces, and prints a new one.

import type { BodySpec } from '../data/system';
import { fallInwards } from './blackHole';
import { collide } from './impact';
import { hasPieces, homeOf, orbitPosition, type BodyState, type Throw } from './state';
import { add, distance, length, scale, subtract, unit, type Vec3 } from './vec';
import type { World } from './world';

/** Fast while it is far away and slow at the end, so it settles instead of stopping dead. */
const RETURN_SPEED = 1.6;
const SLOWEST_RETURN = 0.25;
/** Closer than this it simply coasts along, and there is nothing to do. */
const ON_ORBIT = 1e-6;
/** You can drag a planet this far from the star. Further out it would leave the picture. */
const FURTHEST = 17.5;
/** A planet that was thrown softly loses this much of its speed. Higher stops it sooner. */
const BRAKES = 4;

export function moveBodies(world: World, dt: number): void {
  const { actual, desired } = world;
  const pull = actual.blackHole?.pull ?? 0;

  for (const spec of desired) {
    const body = actual.bodies[spec.id];
    const orbit = homeOf(spec, actual);

    if (!hasPieces(body)) {
      // Completely gone, so there is nothing to move. It will be printed where it belongs.
      body.position = orbit;
      body.held = false;
      body.thrown = null;
    } else if (spec.moonOf) {
      body.position = orbit; // it goes where its planet goes, also into a black hole
    } else if (pull > 0) {
      body.thrown = null;
      body.position = fallInwards(body.position, pull, dt);
    } else if (body.held) {
      body.position = pushClear(world, spec, body.position); // another planet may come by
    } else if (body.thrown) {
      fly(world, spec, body, body.thrown, dt);
    } else {
      const coasting = subtract(orbit, orbitPosition(spec, actual.time - dt));
      body.position = add(body.position, coasting);
      if (distance(body.position, orbit) < ON_ORBIT) continue;
      // The loop looks 20 times a second, frames come more often. So its target coasts along, and
      // right after you let go of a planet there is no target yet.
      if (body.sentTo) {
        body.sentTo = add(body.sentTo, coasting);
        body.position = stepBack(body.position, body.sentTo, dt);
      }
      body.position = pushClear(world, spec, body.position);
    }
  }
}

/** One frame of a planet that was thrown. */
function fly(world: World, spec: BodySpec, body: BodyState, thrown: Throw, dt: number): void {
  const speed = length(thrown.velocity);
  const next = add(body.position, scale(thrown.velocity, dt));

  if (thrown.outOfSight === null) {
    body.position = pushClear(world, spec, keepNear(next));
    thrown.velocity = scale(thrown.velocity, Math.exp(-BRAKES * dt));
    if (speed < 1) body.thrown = null; // nearly stopped, so the loop can fetch it
    return;
  }

  const inTheWay = world.desired.find((other) => {
    const there = world.actual.bodies[other.id];
    const isBig = other.id !== spec.id && !other.moonOf;
    return isBig && hasPieces(there) && distance(next, there.position) < spec.radius + other.radius;
  });
  if (inTheWay) return collide(world, spec, inTheWay, thrown.velocity);

  body.position = next;
  thrown.outOfSight -= speed * dt;
  if (thrown.outOfSight <= 0) body.placedAt.fill(null); // gone, with every piece of it
}

/**
 * One frame of the way back. It does not fly straight home, because the star could be in the way.
 * Like a spacecraft it first moves out or in to its own orbit, and then follows that orbit.
 */
function stepBack([x, , z]: Vec3, to: Vec3, dt: number): Vec3 {
  const radius = Math.hypot(x, z);
  const angle = Math.atan2(z, x);
  const outwards = length(to) - radius;
  const turn = Math.atan2(to[2], to[0]) - angle;
  const around = Math.atan2(Math.sin(turn), Math.cos(turn)); // the short way round

  const left = Math.abs(outwards) + Math.abs(around) * length(to);
  const reach = Math.max(left * RETURN_SPEED, SLOWEST_RETURN) * dt;
  if (reach >= left) return to;

  // The closer it is to its orbit, the more of its speed goes into following it.
  const onOrbit = Math.max(1 - Math.abs(outwards) / 0.6, 0);
  const nextRadius = radius + Math.sign(outwards) * Math.min(reach, Math.abs(outwards));
  const nextAngle = angle + Math.sign(around) * Math.min((reach * onOrbit) / radius, Math.abs(around));
  return [Math.cos(nextAngle) * nextRadius, 0, Math.sin(nextAngle) * nextRadius];
}

/** Puts a planet somewhere by hand and keeps it there until `releaseBody`. */
export function holdBody(world: World, bodyId: string, to: Vec3): void {
  const spec = world.desired.find((candidate) => candidate.id === bodyId);
  const body = world.actual.bodies[bodyId];
  if (!spec?.orbit || spec.moonOf || !hasPieces(body) || world.actual.blackHole) return;

  body.held = true;
  body.thrown = null; // caught
  body.position = pushClear(world, spec, keepNear(to));
}

export function releaseBody(world: World, bodyId: string): void {
  world.actual.bodies[bodyId].held = false; // the loop takes it from here
}

/** Lets go of a planet that is still moving. See `Throw` for `outOfSight`. */
export function throwBody(world: World, bodyId: string, velocity: Vec3, outOfSight: number | null): void {
  const spec = world.desired.find((candidate) => candidate.id === bodyId);
  const body = world.actual.bodies[bodyId];
  if (!spec?.orbit || spec.moonOf || !hasPieces(body) || body.thrown || world.actual.blackHole) return;
  body.held = false;
  body.thrown = { velocity: [velocity[0], 0, velocity[2]], outOfSight };
}

/** Everything moves in one plane, like the orbits, and not too far from the star. */
function keepNear([x, , z]: Vec3): Vec3 {
  const flat: Vec3 = [x, 0, z];
  return length(flat) > FURTHEST ? scale(unit(flat), FURTHEST) : flat;
}

/**
 * Two planets are never in the same place. One that would overlap another is pushed out of it, a
 * bit off-centre, so that it slides around instead of getting stuck. Moons are too small to matter.
 */
function pushClear(world: World, spec: BodySpec, position: Vec3): Vec3 {
  let clear = position;
  // Being pushed out of one body can mean being pushed into the next, so go round a few times.
  for (let round = 0; round < 8; round++) {
    const before = clear;
    for (const other of world.desired) {
      if (other.moonOf) continue;
      const body = world.actual.bodies[other.id];
      const apart = spec.radius + other.radius + 0.02;
      if (other.id === spec.id || !hasPieces(body) || distance(clear, body.position) >= apart) continue;
      const [x, , z] = unit(subtract(clear, body.position));
      clear = add(body.position, scale(unit([x - 0.1 * z, 0, z + 0.1 * x]), apart));
    }
    if (clear === before) break;
  }
  return clear;
}
