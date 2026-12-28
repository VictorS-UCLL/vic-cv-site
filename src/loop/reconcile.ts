// THE LOOP. Compares desired with actual and returns what to do next.
//
// It is a pure function: it changes nothing, remembers nothing and knows nothing about
// Three.js or React. It is also never told that a smash happened. It only sees that pieces
// are missing or that a planet is off its orbit, the way Argo CD compares the cluster with Git
// instead of tracking who changed what. That is why a second smash halfway through a repair
// needs no special code.

import type { BodySpec } from '../data/system';
import { RINGS } from './pieces';
import { COOLING_SECONDS, hasPieces, homeOf, type ActualState } from './state';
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
type Status = 'OutOfSync' | 'Progressing' | 'Synced' | 'Healthy';

interface PrintAction {
  type: 'print';
  bodyId: string;
  piece: number;
}

interface MoveAction {
  type: 'move';
  bodyId: string;
  /** Where it should be. */
  to: Vec3;
}

type Action = PrintAction | MoveAction;

/** The status of every body, by id. */
export type Statuses = Record<string, Status>;

/** What a body reports when it has everything it should have. An unfinished planet is never done. */
export const statusAtRest = (spec: BodySpec): Status => (spec.printed ? 'Progressing' : 'Healthy');

export function reconcile(
  desired: BodySpec[],
  actual: ActualState,
): { actions: Action[]; statuses: Statuses } {
  const actions: Action[] = [];
  const statuses: Statuses = {};

  const isHealthy = (spec: BodySpec) =>
    actual.bodies[spec.id].placedAt.every(
      (placedAt) => placedAt !== null && (spec.printed || actual.time - placedAt >= COOLING_SECONDS),
    );
  const unhealthy = desired.filter((spec) => !isHealthy(spec));

  for (const spec of desired) {
    const body = actual.bodies[spec.id];

    // The difference between desired and actual. Pieces are numbered from the bottom up,
    // so this list is already in printing order.
    const missing: number[] = [];
    body.placedAt.forEach((placedAt, piece) => {
      if (placedAt === null) missing.push(piece);
    });

    const home = homeOf(spec, actual);
    const gap = distance(home, body.position);
    // A body without pieces is nowhere, so it can't be in the wrong place either.
    const drift = hasPieces(body) && gap > CLOSE_ENOUGH ? gap : 0;
    // A planet that is still flying can't be caught.
    const canMove = drift > 0 && !body.held && !body.thrown && !actual.blackHole;
    if (canMove) actions.push({ type: 'move', bodyId: spec.id, to: home });

    const mustWait = unhealthy.some((other) => other.wave < spec.wave);
    // In a release, the old pieces have to be out of the way first.
    const isMakingRoom = actual.release?.step === 'replacing' && actual.release.bodyId === spec.id;
    const isClear = drift === 0 && body.debris.length === 0 && !actual.blackHole && !isMakingRoom;
    // Never print into flying debris or next to a black hole. The loop has no timer for this.
    // It looks again on every tick, and starts as soon as the space is clear.
    const canPrint = missing.length > 0 && !mustWait && isClear;

    if (canPrint) {
      for (const piece of missing.slice(0, PIECES_AHEAD)) {
        actions.push({ type: 'print', bodyId: spec.id, piece });
      }
    }

    // An unfinished planet always has work: its top layer, over and over. The piece that was laid the
    // longest ago is next, so the nozzle goes round and round.
    if (spec.printed && missing.length === 0 && isClear) {
      const laid = body.placedAt as number[];
      const top = [...laid.keys()].slice(-spec.wedges * RINGS);
      top.sort((a, b) => (laid[a] === laid[b] ? a - b : laid[a] - laid[b]));
      for (const piece of top.slice(0, PIECES_AHEAD)) actions.push({ type: 'print', bodyId: spec.id, piece });
    }

    if (missing.length > 0 || drift > 0) statuses[spec.id] = canPrint || canMove ? 'Progressing' : 'OutOfSync';
    else statuses[spec.id] = unhealthy.includes(spec) ? 'Synced' : statusAtRest(spec);
  }

  return { actions, statuses };
}
