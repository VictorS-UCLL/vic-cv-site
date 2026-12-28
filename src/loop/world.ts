// THE WORLD. Owns the actual state and moves it forward: things fly, break and get printed.
// Only this file and the ones it calls (drift, impact, debris, blackHole, chaos, release, printer) change it.
//
// The state is changed in place instead of copied. It is updated on every frame, and copying
// thousands of pieces 60 times a second would only create garbage to clean up.

import type { BodySpec } from '../data/system';
import { advanceCollapse } from './blackHole';
import { bounceDebris } from './bounce';
import { advanceChaos } from './chaos';
import { moveDebris } from './debris';
import { moveBodies } from './drift';
import { loseMoons, moveMeteors } from './impact';
import { pieceShapes, type PieceShape } from './pieces';
import { runPrinter } from './printer';
import { reconcile, TICK_SECONDS, type Statuses } from './reconcile';
import { advanceRelease } from './release';
import { createActualState, type ActualState } from './state';

export interface World {
  desired: BodySpec[];
  actual: ActualState;
  /** The pieces of each body. Worked out once, because they never change. */
  shapes: Record<string, PieceShape[]>;
  /** What the loop said about each body on its last tick. */
  statuses: Statuses;
  hitPause: number;
  sinceLastTick: number;
}

export function createWorld(desired: BodySpec[]): World {
  const actual = createActualState(desired);
  const shapes = Object.fromEntries(desired.map((spec) => [spec.id, pieceShapes(spec)]));
  const { statuses } = reconcile(desired, actual);
  return { desired, actual, shapes, statuses, hitPause: 0, sinceLastTick: 0 };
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
  advanceChaos(world, dt);
  moveMeteors(world, dt);
  advanceCollapse(world, dt);
  loseMoons(world);
  advanceRelease(world, dt);
  moveDebris(world.actual, dt);
  bounceDebris(world);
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

/** Without a loop there is no work, and nothing can be trusted to be fine. */
function nobodyLooks(desired: BodySpec[]): ReturnType<typeof reconcile> {
  return { actions: [], statuses: Object.fromEntries(desired.map(({ id }) => [id, 'OutOfSync'])) };
}

/** What the bootstrap script does for vicLab: it installs the loop again, and the loop does the rest. */
export function startLoop(world: World): void {
  const { actual } = world;
  if (actual.isLoopUp || actual.supernova || actual.blackHole) return;
  actual.isLoopUp = true;
  tick(world);
}

/** One turn of the loop: compare, hand out the work, report. */
function tick(world: World): void {
  const { actions, statuses } = world.actual.isLoopUp ? reconcile(world.desired, world.actual) : nobodyLooks(world.desired);
  for (const body of Object.values(world.actual.bodies)) {
    body.printer.queue = [];
    body.sentTo = null;
  }
  for (const action of actions) {
    const body = world.actual.bodies[action.bodyId];
    if (action.type === 'print') body.printer.queue.push(action.piece);
    else body.sentTo = action.to;
  }
  // Stays the same object when nothing changed, so React can skip the re-render.
  if (world.desired.some(({ id }) => statuses[id] !== world.statuses[id])) world.statuses = statuses;
}
