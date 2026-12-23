// THE WORLD. Owns the actual state. Together with debris.ts, blackHole.ts and printer.ts, which
// it calls, it is the only code that changes it: things move, break and get printed.
//
// The state is changed in place instead of copied. It is updated on every frame, and copying
// thousands of pieces 60 times a second would only create garbage to clean up.

import type { BodySpec } from '../data/system';
import { advanceCollapse, fallInwards, startSupernova } from './blackHole';
import { breakOff, moveDebris } from './debris';
import { pieceShapes, type PieceShape } from './pieces';
import { runPrinter } from './printer';
import { reconcile, TICK_SECONDS } from './reconcile';
import { createActualState, hasPieces, orbitPosition, type ActualState, type Meteor } from './state';
import { updateLog, type LogLine } from './syncLog';
import { add, distance, randomDirection, scale, unit, type Vec3 } from './vec';

// How a smash feels. These are the numbers to play with, together with those in debris.ts.
const METEOR_SECONDS = 0.55;
const HIT_PAUSE_SECONDS = 0.07; // everything freezes for a moment on impact, which sells the weight
const BLAST_REACH = 1.45; // in body radii, measured from the point of impact
const BLAST_SPEED = 17; // speed of a chunk right at the impact

export interface World {
  desired: BodySpec[];
  actual: ActualState;
  /** The pieces of each body. Worked out once, because they never change. */
  shapes: Record<string, PieceShape[]>;
  log: LogLine[];
  hitPause: number;
  sinceLastTick: number;
}

export function createWorld(desired: BodySpec[]): World {
  const actual = createActualState(desired);
  const shapes = Object.fromEntries(desired.map((spec) => [spec.id, pieceShapes(spec)]));
  const log = updateLog([], reconcile(desired, actual).reports, 0);
  return { desired, actual, shapes, log, hitPause: 0, sinceLastTick: 0 };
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
  moveBodies(world, dt);
  moveMeteors(world, dt);
  advanceCollapse(world, dt);
  moveDebris(world.actual, dt);
  for (const spec of world.desired) {
    runPrinter(world.actual.bodies[spec.id], spec, world.shapes[spec.id], world.actual.time, dt);
  }

  // Frames come at any rate, the loop does not. Save up time and spend it in whole ticks.
  world.sinceLastTick += dt;
  while (world.sinceLastTick >= TICK_SECONDS) {
    world.sinceLastTick -= TICK_SECONDS;
    tick(world);
  }
}

/** One turn of the loop: compare, hand out the work, report. */
function tick(world: World): void {
  const { actions, reports } = reconcile(world.desired, world.actual);
  for (const body of Object.values(world.actual.bodies)) body.printer.queue = [];
  for (const action of actions) world.actual.bodies[action.bodyId].printer.queue.push(action.piece);
  world.log = updateLog(world.log, reports, world.actual.time);
}

function moveBodies(world: World, dt: number): void {
  const pull = world.actual.blackHole?.pull ?? 0;
  for (const spec of world.desired) {
    const body = world.actual.bodies[spec.id];
    // A planet that is completely gone goes back to its orbit, ready to be printed there.
    if (pull > 0 && hasPieces(body)) body.position = fallInwards(body.position, pull, dt);
    else body.position = orbitPosition(spec, world.actual.time);
  }
}

/** `direction` points from the centre of the body to the spot that should be hit. */
export function launchMeteor(world: World, bodyId: string, direction: Vec3): void {
  const body = world.actual.bodies[bodyId];
  if (!hasPieces(body)) return; // nothing there to hit
  const towards = unit(direction);
  world.actual.meteors.push({
    bodyId,
    direction: towards,
    // It starts far out on the side it will hit, and higher up, so you see it come in.
    start: add(add(body.position, scale(towards, 8)), [0, 3, 0]),
    progress: 0,
  });
}

/** Where a meteor is now. The target is read fresh each time because the body keeps moving. */
export function meteorPosition(world: World, meteor: Meteor): Vec3 {
  const spec = findSpec(world, meteor.bodyId);
  const target = add(world.actual.bodies[meteor.bodyId].position, scale(meteor.direction, spec.radius));
  const t = meteor.progress ** 2; // squared, so it speeds up on the way in
  return add(scale(meteor.start, 1 - t), scale(target, t));
}

function moveMeteors(world: World, dt: number): void {
  for (const meteor of world.actual.meteors) {
    meteor.progress += dt / METEOR_SECONDS;
    if (meteor.progress >= 1) hit(world, meteor.bodyId, meteor.direction);
  }
  world.actual.meteors = world.actual.meteors.filter((meteor) => meteor.progress < 1);
}

/** A planet breaks. The star does not survive a hit at all. */
export function hit(world: World, bodyId: string, direction: Vec3): void {
  const spec = findSpec(world, bodyId);
  if (!hasPieces(world.actual.bodies[bodyId])) return; // it went down while the meteor was on its way
  if (spec.orbit === null) startSupernova(world);
  else smash(world, spec, direction);
}

/** Knocks off every piece within reach of the impact. The closer the chunk, the faster it goes. */
function smash(world: World, spec: BodySpec, direction: Vec3): void {
  const { actual } = world;
  const body = actual.bodies[spec.id];
  const shapes = world.shapes[spec.id];
  const impact = scale(direction, spec.radius);
  const reach = BLAST_REACH * spec.radius;

  const broken = [...shapes.keys()].filter(
    (piece) => body.placedAt[piece] !== null && distance(shapes[piece].centre, impact) < reach,
  );
  if (broken.length === 0) return;

  breakOff(body, shapes, broken, impact, (centre) => {
    const force = 1 - distance(centre, impact) / reach;
    // The push comes from just under the surface, so chunks burst out instead of being pressed in.
    const away = unit(add(centre, scale(impact, -0.35)));
    // Squared, so the nearest chunks shoot off while the furthest only drift loose.
    const speed = 0.4 + force ** 2 * BLAST_SPEED;
    return scale(unit(add(away, scale(randomDirection(), 0.35))), speed);
  });
  actual.shock = { at: actual.time, strength: 0.16 };
  world.hitPause = HIT_PAUSE_SECONDS;
}

function findSpec(world: World, bodyId: string): BodySpec {
  const spec = world.desired.find((candidate) => candidate.id === bodyId);
  if (!spec) throw new Error(`No body called "${bodyId}" in src/data/system.ts`);
  return spec;
}
