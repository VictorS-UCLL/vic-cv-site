// THE IMPACT. A meteor flies in a straight line, goes in where you clicked, punches a tunnel
// through the planet and comes out on the other side. A moment later the planet bursts.
//
// There is no physics engine. Four rules make it look right:
//   1. Chunks are pushed away from the tunnel, hardest near the point of impact.
//   2. The same push moves a small chunk faster than a big one.
//   3. The meteor's momentum goes into the planet, so the whole cloud drifts along its path.
//   4. A hit off the centre also makes the cloud spin, like pushing a door far from its hinge.

import type { BodySpec } from '../data/system';
import { startSupernova } from './blackHole';
import { dent, planetAt } from './bounce';
import { breakOff } from './debris';
import { hasPieces, orbitVelocity, piecesInPlace, type Meteor } from './state';
import { add, cross, distance, dot, randomDirection, scale, subtract, unit, type Vec3 } from './vec';
import type { World } from './world';

// How a smash feels. These are the numbers to play with, together with those in debris.ts.
const FLIGHT_DISTANCE = 7;
const FLIGHT_SPEED = 14;
const PIERCE_SPEED = 5.5; // it loses most of its speed on the way in
const TUNNEL_RADIUS = 0.3;
const BURST_AFTER = 1.4; // how far out the other side it is when the planet lets go
const GONE_AFTER = 4; // and how far when it has shrunk away
const METEOR_RADIUS = 0.27;
const BLAST_SPEED = 8;
const PUSH_SPEED = 0.9; // what the momentum of the meteor adds to every chunk
/** Everything smaller than this gets a smaller impact. That is only the moons. */
const FULL_SIZE_FROM = 0.5;

/** How big an impact on this body is: 1 for a planet, less for a moon. */
export const impactScale = (spec: BodySpec) => Math.min(spec.radius / FULL_SIZE_FROM, 1);

/**
 * `spot` is the point on the surface that was clicked, measured from the centre of the body.
 * `heading` is the direction the meteor flies in.
 */
export function launchMeteor(world: World, bodyId: string, spot: Vec3, heading: Vec3): void {
  if (!hasPieces(world.actual.bodies[bodyId])) return; // nothing there to hit
  const direction = unit(heading);
  world.actual.meteors.push({
    bodyId,
    spot,
    heading: direction,
    travelled: -FLIGHT_DISTANCE,
    // Where a straight line leaves a sphere again. Short for a hit near the edge.
    exit: Math.max(-2 * dot(spot, direction), 0),
    scale: impactScale(findSpec(world, bodyId)),
  });
}

/** Read from the body each time, because the body keeps moving while the meteor is on its way. */
export function meteorPosition(world: World, meteor: Meteor): Vec3 {
  return add(world.actual.bodies[meteor.bodyId].position, pointOnPath(meteor, meteor.travelled));
}

/** Full size until it has come out the other side, then down to 0. */
export function meteorSize({ exit, travelled, scale }: Meteor): number {
  const beyond = (travelled - exit) / scale;
  return scale * Math.min(1, (GONE_AFTER - beyond) / (GONE_AFTER - BURST_AFTER));
}

export function moveMeteors(world: World, dt: number): void {
  for (const meteor of world.actual.meteors) {
    const before = meteor.travelled;
    meteor.travelled += (before < 0 ? FLIGHT_SPEED : PIERCE_SPEED) * dt;
    if (meteor.travelled < 0) continue; // still on its way

    const spec = findSpec(world, meteor.bodyId);
    const isThere = hasPieces(world.actual.bodies[spec.id]);
    if (spec.orbit === null) {
      if (isThere) startSupernova(world);
      continue;
    }
    if (before < 0 && isThere) shake(world, 0.1 * meteor.scale);
    pierce(world, spec, meteor);
    // Behind a moon there is often a planet, and that is where the meteor ends.
    const at = meteorPosition(world, meteor);
    const ground = meteor.travelled > meteor.exit ? planetAt(world, at, spec) : undefined;
    const burstAt = meteor.exit + BURST_AFTER * meteor.scale;
    if (before < burstAt && (meteor.travelled >= burstAt || ground)) burst(world, spec, meteor);
    if (ground) {
      const spot = scale(unit(subtract(at, world.actual.bodies[ground.id].position)), ground.radius);
      dent(world, ground, spot, METEOR_RADIUS * meteor.scale);
      meteor.travelled = Infinity;
    }
  }

  world.actual.meteors = world.actual.meteors.filter((meteor) => {
    const swallowedByStar = meteor.travelled >= 0 && findSpec(world, meteor.bodyId).orbit === null;
    return !swallowedByStar && meteorSize(meteor) > 0;
  });
}

/** Breaks what is in the way, from the point of impact to where the meteor is now. */
function pierce(world: World, spec: BodySpec, meteor: Meteor): void {
  const body = world.actual.bodies[spec.id];
  const shapes = world.shapes[spec.id];
  const inTheWay = piecesInPlace(body).filter((piece) => {
    const { centre } = shapes[piece];
    const depth = dot(subtract(centre, meteor.spot), meteor.heading);
    return depth < meteor.travelled && distance(centre, pointOnPath(meteor, depth)) < TUNNEL_RADIUS * meteor.scale;
  });

  breakOff(body, shapes, inTheWay, {
    chunkSize: 3, // right in its path everything is crushed to crumbs
    velocityOf: (centre) => {
      const depth = dot(subtract(centre, meteor.spot), meteor.heading);
      const outwards = unit(subtract(centre, pointOnPath(meteor, depth)));
      const aside = add(scale(outwards, Math.random()), scale(randomDirection(), 0.5));
      const power = Math.sqrt(meteor.scale);
      // At the entrance it splashes back out, faster than anything else. Further in, it is
      // carried along with the meteor and out the exit.
      if (depth < 0.3) return scale(add(scale(meteor.heading, -5 - Math.random() * 6), scale(aside, 6)), power);
      return scale(add(scale(meteor.heading, PIERCE_SPEED * (0.7 + Math.random() * 0.5)), scale(aside, 1.8)), power);
    },
  });
}

/** Everything that is still in place comes apart. */
function burst(world: World, spec: BodySpec, meteor: Meteor): void {
  const { actual } = world;
  const body = actual.bodies[spec.id];
  const remaining = piecesInPlace(body);
  if (remaining.length === 0) return;

  const nearestInTunnel = (centre: Vec3) => {
    const depth = dot(subtract(centre, meteor.spot), meteor.heading);
    return pointOnPath(meteor, Math.min(Math.max(depth, 0), meteor.exit));
  };
  // Rule 4. The spin of a solid ball that gets a push at `spot`: 5/2 × (spot × push) / radius².
  const spin = scale(cross(meteor.spot, meteor.heading), (2.5 * PUSH_SPEED) / spec.radius ** 2);
  const power = Math.sqrt(meteor.scale); // the pieces of a moon don't fly as far
  // It was moving along its orbit, and its chunks keep that speed.
  const drift = add(scale(meteor.heading, PUSH_SPEED), orbitVelocity(world.desired, spec, actual.time)); // rule 3

  breakOff(body, world.shapes[spec.id], remaining, {
    chunkSize: 14,
    damageDistance: (centre) => distance(centre, nearestInTunnel(centre)),
    velocityOf: (centre, pieces) => {
      const away = subtract(centre, nearestInTunnel(centre));
      const direction = unit(add(away, scale(randomDirection(), 0.2 * spec.radius)));
      const force = 1 - 0.7 * (distance(centre, meteor.spot) / (2 * spec.radius)); // rule 1
      const speed = (BLAST_SPEED * power * force) / Math.cbrt(pieces); // rule 2
      return add(add(scale(direction, speed), drift), cross(spin, centre));
    },
  });
  shake(world, 0.2 * meteor.scale);
}

/**
 * A moon can't do without its planet: when that is gone, the moon breaks up too. This looks at what
 * is there and not at what happened, so it covers every way to lose a planet: a meteor, a
 * collision, a hard throw and the black hole.
 */
export function loseMoons(world: World): void {
  const { bodies } = world.actual;
  for (const spec of world.desired) {
    if (!spec.moonOf || !hasPieces(bodies[spec.id]) || hasPieces(bodies[spec.moonOf])) continue;
    const away = unit(subtract(bodies[spec.id].position, bodies[spec.moonOf].position));
    crush(world, spec, scale(away, -1), scale(away, BLAST_SPEED * 0.3)); // hit by the blast
  }
}

/** A planet that was thrown hits another body. Planets break. The star is far too heavy for that. */
export function collide(world: World, spec: BodySpec, other: BodySpec, velocity: Vec3): void {
  const { bodies } = world.actual;
  const towards = unit(subtract(bodies[other.id].position, bodies[spec.id].position));
  // Two planets push each other along. Against the star, the pieces bounce back.
  crush(world, spec, towards, scale(velocity, other.orbit ? 0.12 : -0.08));
  if (other.orbit) crush(world, other, scale(towards, -1), scale(velocity, 0.2));
  shake(world, 0.25);
}

/** Breaks a whole planet, hardest on the side where it was hit. The rules are those of a burst. */
function crush(world: World, spec: BodySpec, side: Vec3, push: Vec3): void {
  const body = world.actual.bodies[spec.id];
  const spot = scale(side, spec.radius);
  breakOff(body, world.shapes[spec.id], piecesInPlace(body), {
    chunkSize: 14,
    damageDistance: (centre) => distance(centre, spot),
    velocityOf: (centre, pieces) => {
      const direction = unit(add(subtract(centre, spot), scale(randomDirection(), 0.3 * spec.radius)));
      const force = 1 - 0.7 * (distance(centre, spot) / (2 * spec.radius));
      return add(scale(direction, (BLAST_SPEED * force) / Math.cbrt(pieces)), push);
    },
  });
}

/** Shakes the camera, and freezes everything for a moment, which sells the weight. */
function shake(world: World, strength: number): void {
  world.actual.shock = { at: world.actual.time, strength };
  world.hitPause = 0.06;
}

const pointOnPath = ({ spot, heading }: Meteor, at: number): Vec3 => add(spot, scale(heading, at));

function findSpec(world: World, bodyId: string): BodySpec {
  const spec = world.desired.find((candidate) => candidate.id === bodyId);
  if (!spec) throw new Error(`No body called "${bodyId}" in src/data/system.ts`);
  return spec;
}
