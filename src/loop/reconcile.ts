// THE LOOP. Compares desired with actual and returns what to do next.
//
// It is a pure function: it changes nothing, remembers nothing and knows nothing about
// Three.js or React. It is also never told that a smash happened. It only sees that pieces
// are missing or that a planet is off its orbit, the way Argo CD compares the cluster with Git instead of tracking who changed
// what. That is why a second smash halfway through a repair needs no special code.

import type { BodySpec } from '../data/system';
import { layerOf } from './pieces';
import { COOLING_SECONDS, hasPieces, orbitPosition, type ActualState } from './state';
import { distance, type Vec3 } from './vec';

/** The loop runs on this fixed tick, whatever the frame rate of the screen is. */
export const TICK_SECONDS = 0.05;

/**
 * How many pieces to ask for at once. Only a few: whatever is not printed by the next tick is
 * still missing then, so the loop asks for it again. It just has to be more than the printer
 * can lay in one tick, or the printer would run out of work.
 */
const PIECES_AHEAD = 40;

/** Closer to its orbit than this counts as being on it. */
const CLOSE_ENOUGH = 0.01;

// Argo CD's words, in the order a repair goes through them:
//   OutOfSync    pieces are missing or it is off its orbit, and the repair has not started
//   Progressing  pieces are being printed, or it is on its way back
//   Synced       every piece is in place, the last ones are still hot
//   Healthy      every piece is in place and cold
export type Status = 'OutOfSync' | 'Progressing' | 'Synced' | 'Healthy';

export interface PrintAction {
  type: 'print';
  bodyId: string;
  piece: number;
}

export interface MoveAction {
  type: 'move';
  bodyId: string;
  /** Where it should be. */
  to: Vec3;
}

export type Action = PrintAction | MoveAction;

export interface BodyReport {
  bodyId: string;
  status: Status;
  inPlace: number;
  total: number;
  /** The layer being printed, counted from 1, or null when nothing is missing. */
  layer: number | null;
  layers: number;
  /** Distance to where it should be. 0 when it is on its orbit. */
  drift: number;
  /** The body in a lower wave that has to be healthy first, if there is one. */
  waitingFor: string | null;
}

export function reconcile(
  desired: BodySpec[],
  actual: ActualState,
): { actions: Action[]; reports: BodyReport[] } {
  const actions: Action[] = [];
  const reports: BodyReport[] = [];

  const isHealthy = (spec: BodySpec) =>
    actual.bodies[spec.id].placedAt.every(
      (placedAt) => placedAt !== null && actual.time - placedAt >= COOLING_SECONDS,
    );
  const unhealthy = desired.filter((spec) => !isHealthy(spec));

  for (const spec of desired) {
    const body = actual.bodies[spec.id];
    const total = body.placedAt.length;

    // The difference between desired and actual. Pieces are numbered from the bottom up,
    // so this list is already in printing order.
    const missing: number[] = [];
    body.placedAt.forEach((placedAt, piece) => {
      if (placedAt === null) missing.push(piece);
    });

    const home = orbitPosition(spec, actual.time);
    const gap = distance(home, body.position);
    // A body without pieces is nowhere, so it can't be in the wrong place either.
    const drift = hasPieces(body) && gap > CLOSE_ENOUGH ? gap : 0;
    const canMove = drift > 0 && !body.held && !actual.blackHole;
    if (canMove) actions.push({ type: 'move', bodyId: spec.id, to: home });

    const waitingFor = unhealthy.find((other) => other.wave < spec.wave) ?? null;
    // Never print into flying debris or next to a black hole. The loop has no timer for this.
    // It looks again on every tick, and starts as soon as the space is clear.
    const canPrint =
      missing.length > 0 && drift === 0 && !waitingFor && body.debris.length === 0 && !actual.blackHole;

    if (canPrint) {
      for (const piece of missing.slice(0, PIECES_AHEAD)) {
        actions.push({ type: 'print', bodyId: spec.id, piece });
      }
    }

    let status: Status;
    if (missing.length > 0 || drift > 0) status = canPrint || canMove ? 'Progressing' : 'OutOfSync';
    else status = unhealthy.includes(spec) ? 'Synced' : 'Healthy';

    reports.push({
      bodyId: spec.id,
      status,
      inPlace: total - missing.length,
      total,
      layer: missing.length > 0 ? layerOf(spec, missing[0]) + 1 : null,
      layers: spec.layers,
      drift,
      waitingFor: waitingFor?.id ?? null,
    });
  }

  return { actions, reports };
}
