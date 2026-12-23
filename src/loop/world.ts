// THE WORLD. Owns the actual state and is the only code that changes it.
// It moves things, breaks things, and carries out what the loop asks for.
//
// The state is changed in place instead of copied. It is updated on every frame, and copying
// hundreds of pieces 60 times a second would only create garbage to clean up.

import type { BodySpec } from '../data/system';
import { pieceShapes, type Vec3 } from './pieces';
import { reconcile, TICK_SECONDS } from './reconcile';
import { createActualState, orbitPosition, type ActualState } from './state';
import { updateLog, type LogLine } from './syncLog';

// How the smash feels. These are the numbers to play with.
const METEOR_SECONDS = 0.55;
const HIT_PAUSE_SECONDS = 0.07; // everything freezes for a moment on impact, which sells the weight
const BLAST_REACH = 1.45; // in body radii, measured from the point of impact
const BLAST_SPEED = 17; // speed of a piece right at the impact
const DAMPING = 2.2; // higher means debris slows down sooner
export const DEBRIS_SECONDS = 1.9;

export interface World {
  desired: BodySpec[];
  actual: ActualState;
  log: LogLine[];
  hitPause: number;
  sinceLastTick: number;
}

export function createWorld(desired: BodySpec[]): World {
  const actual = createActualState(desired);
  const log = updateLog([], reconcile(desired, actual).reports, 0);
  return { desired, actual, log, hitPause: 0, sinceLastTick: 0 };
}

/** Advances the world. Called once per frame with the seconds since the previous frame. */
export function step(world: World, elapsed: number): void {
  // After a pause (a hidden tab, for example) the first frame can report many seconds.
  const dt = Math.min(elapsed, 0.1);

  if (world.hitPause > 0) {
    world.hitPause -= dt;
    return;
  }

  world.actual.time += dt;
  moveBodies(world);
  moveDebris(world, dt);
  moveMeteors(world, dt);

  // Frames come at any rate, the loop does not. Save up time and spend it in whole ticks.
  world.sinceLastTick += dt;
  while (world.sinceLastTick >= TICK_SECONDS) {
    world.sinceLastTick -= TICK_SECONDS;
    tick(world);
  }
}

/** One turn of the loop: compare, act, report. */
function tick(world: World): void {
  const { actions, reports } = reconcile(world.desired, world.actual);
  for (const action of actions) {
    world.actual.bodies[action.bodyId].placedAt[action.piece] = world.actual.time;
  }
  world.log = updateLog(world.log, reports, world.actual.time);
}

/** `direction` points from the centre of the body to the spot that should be hit. */
export function launchMeteor(world: World, bodyId: string, direction: Vec3): void {
  const length = Math.hypot(...direction);
  const unit = direction.map((n) => n / length) as Vec3;
  const [x, y, z] = world.actual.bodies[bodyId].position;
  world.actual.meteors.push({
    bodyId,
    direction: unit,
    // It starts far out on the side it will hit, and higher up, so you see it come in.
    start: [x + unit[0] * 8, y + unit[1] * 8 + 3, z + unit[2] * 8],
    progress: 0,
  });
}

/** Where a meteor is now. The target is read fresh each time because the body keeps moving. */
export function meteorPosition(world: World, meteor: World['actual']['meteors'][number]): Vec3 {
  const spec = findSpec(world, meteor.bodyId);
  const centre = world.actual.bodies[meteor.bodyId].position;
  // Squaring makes it speed up on the way in.
  const t = meteor.progress ** 2;
  return meteor.start.map((from, i) => {
    const target = centre[i] + meteor.direction[i] * spec.radius;
    return from + (target - from) * t;
  }) as Vec3;
}

function moveBodies(world: World): void {
  for (const spec of world.desired) {
    world.actual.bodies[spec.id].position = orbitPosition(spec, world.actual.time);
  }
}

function moveMeteors(world: World, dt: number): void {
  for (const meteor of world.actual.meteors) {
    meteor.progress += dt / METEOR_SECONDS;
    if (meteor.progress >= 1) smash(world, meteor.bodyId, meteor.direction);
  }
  world.actual.meteors = world.actual.meteors.filter((meteor) => meteor.progress < 1);
}

/** Knocks off every piece within reach of the impact. The closer the piece, the faster it goes. */
export function smash(world: World, bodyId: string, direction: Vec3): void {
  const spec = findSpec(world, bodyId);
  const body = world.actual.bodies[bodyId];
  const impact = direction.map((n) => n * spec.radius) as Vec3;
  // The push comes from just under the surface, so pieces burst out instead of being pressed in.
  const push = direction.map((n) => n * spec.radius * 0.35) as Vec3;

  pieceShapes(spec).forEach((shape, piece) => {
    if (body.placedAt[piece] === null) return;

    const distance = Math.hypot(...shape.centre.map((n, i) => n - impact[i]));
    const force = 1 - distance / (BLAST_REACH * spec.radius);
    if (force <= 0) return; // too far away, this piece stays put

    const away = shape.centre.map((n, i) => n - push[i] + (Math.random() - 0.5) * 0.5) as Vec3;
    const length = Math.hypot(...away);
    body.placedAt[piece] = null;
    body.damagedAt = world.actual.time;
    body.debris.push({
      piece,
      position: shape.centre.map((n, i) => n + body.position[i]) as Vec3,
      // Squared, so the nearest pieces shoot off while the furthest only drift loose.
      velocity: away.map((n) => (n / length) * force ** 2 * BLAST_SPEED) as Vec3,
      spinAxis: randomDirection(),
      spinSpeed: 2 + force * 14,
      angle: 0,
      age: 0,
    });
  });

  // Rapid clicking should not pile up debris forever. The oldest pieces go first.
  body.debris = body.debris.slice(-spec.layers * spec.wedges);
  world.actual.lastImpactAt = world.actual.time;
  world.hitPause = HIT_PAUSE_SECONDS;
}

function moveDebris(world: World, dt: number): void {
  // The same slow-down over a second at any frame rate.
  const keep = Math.exp(-DAMPING * dt);
  for (const body of Object.values(world.actual.bodies)) {
    for (const debris of body.debris) {
      for (let i = 0; i < 3; i++) {
        debris.velocity[i] *= keep;
        debris.position[i] += debris.velocity[i] * dt;
      }
      debris.spinSpeed *= keep;
      debris.angle += debris.spinSpeed * dt;
      debris.age += dt;
    }
    body.debris = body.debris.filter((debris) => debris.age < DEBRIS_SECONDS);
  }
}

function randomDirection(): Vec3 {
  const v: Vec3 = [Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5];
  const length = Math.hypot(...v) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}

function findSpec(world: World, bodyId: string): BodySpec {
  const spec = world.desired.find((candidate) => candidate.id === bodyId);
  if (!spec) throw new Error(`No body called "${bodyId}" in src/data/system.ts`);
  return spec;
}
