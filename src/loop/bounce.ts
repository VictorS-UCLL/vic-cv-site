// WHEN DEBRIS HITS SOMETHING. It bounces off planets and moons, and a big piece also knocks a hole
// in the ground of a planet.
//
// Nothing here repairs that hole. The loop sees a planet with a few pieces missing, and that is all
// it needs to know.

import type { BodySpec } from '../data/system';
import { breakOff } from './debris';
import { RINGS } from './pieces';
import { isStanding, orbitVelocity, piecesInPlace } from './state';
import { add, distance, dot, length, randomDirection, scale, subtract, unit, type Vec3 } from './vec';
import type { World } from './world';

/** How much of its speed a piece keeps, straight up and along the ground. 1 would be a rubber ball. */
const BOUNCE = 0.45;
const SLIDE = 0.8;
/** It takes a piece of this radius and this speed to leave a crater. The smallest moons have none. */
const BIG_ENOUGH = 0.05;
const FAST_ENOUGH = 0.7;

export function bounceDebris(world: World): void {
  const { bodies, blackHole, time } = world.actual;
  if (blackHole) return; // it drags everything in, and nothing stops that
  if (world.desired.every(({ id }) => bodies[id].debris.length === 0)) return;
  const grounds = world.desired.filter((spec) => isStanding(bodies[spec.id]));

  for (const spec of world.desired) {
    for (const chunk of bodies[spec.id].debris) {
      const size = spec.radius * Math.cbrt(chunk.pieces.length / world.shapes[spec.id].length) * chunk.size;
      for (const ground of grounds) {
        if (ground === spec) continue; // the splash of its own crater
        const from = subtract(chunk.position, bodies[ground.id].position);
        const touching = ground.radius + 0.6 * size;
        if (length(from) >= touching) continue;

        const up = unit(from);
        chunk.position = add(bodies[ground.id].position, scale(up, touching));
        // The ground moves as well, so what counts is how fast they move towards each other.
        const moving = orbitVelocity(world.desired, ground, time);
        const speed = subtract(chunk.velocity, moving);
        const down = -dot(speed, up);
        if (down <= 0) continue; // it is on its way up already
        const along = add(speed, scale(up, down));
        chunk.velocity = add(moving, add(scale(along, SLIDE), scale(up, down * BOUNCE)));
        chunk.spinAxis = randomDirection();
        chunk.spinSpeed += 2 * down;
        if (down > FAST_ENOUGH) dent(world, ground, scale(up, ground.radius), size);
      }
    }
  }
}

/** The planet that a point is inside of, if there is one. `except` is one that doesn't count. */
export function planetAt(world: World, point: Vec3, except: BodySpec): BodySpec | undefined {
  const { bodies } = world.actual;
  return world.desired.find(
    (spec) =>
      spec !== except && !spec.moonOf && distance(point, bodies[spec.id].position) < spec.radius && isStanding(bodies[spec.id]),
  );
}

/** Breaks the crust around `spot`, which is measured from the centre of the planet. */
export function dent(world: World, planet: BodySpec, spot: Vec3, size: number): void {
  // A star doesn't even notice, and a moon is so small that it would be a hole with a moon around it.
  if (size < BIG_ENOUGH || planet.orbit === null || planet.moonOf) return;
  const body = world.actual.bodies[planet.id];
  const shapes = world.shapes[planet.id];
  const wide = 0.08 + 1.4 * size;
  const crust = piecesInPlace(body).filter((piece) => {
    const { ring, centre } = shapes[piece];
    const outwards = RINGS / (RINGS - 0.5); // from the middle of an outer piece to the surface
    if (piece === shapes.length - 1) return false; // see isStanding
    return ring === RINGS - 1 && distance([centre[0] * outwards, centre[1], centre[2] * outwards], spot) < wide;
  });

  const moving = orbitVelocity(world.desired, planet, world.actual.time);
  breakOff(body, shapes, crust, {
    chunkSize: 1,
    velocityOf: () => add(moving, scale(add(unit(spot), scale(randomDirection(), 0.6)), 0.8 + Math.random() * 1.2)),
  });
}
