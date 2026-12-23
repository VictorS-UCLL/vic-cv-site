// THE WORLD. Owns the actual state and moves it forward: things fly, break and get printed.
// Only this file and the ones it calls (impact, debris, blackHole, printer) change that state.
//
// The state is changed in place instead of copied. It is updated on every frame, and copying
// thousands of pieces 60 times a second would only create garbage to clean up.

import type { BodySpec } from '../data/system';
import { advanceCollapse, fallInwards } from './blackHole';
import { moveDebris } from './debris';
import { moveMeteors } from './impact';
import { pieceShapes, type PieceShape } from './pieces';
import { runPrinter } from './printer';
import { reconcile, TICK_SECONDS } from './reconcile';
import { createActualState, hasPieces, orbitPosition, type ActualState } from './state';
import { updateLog, type LogLine } from './syncLog';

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
