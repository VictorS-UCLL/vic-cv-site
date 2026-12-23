// THE PRINTER. The loop decides which pieces are needed, the printer puts them there.
// It is a nozzle that comes down, moves to a piece, lays it, and goes on to the next.
//
// The loop hands it a fresh list on every tick. If the list changes halfway, because of
// another smash, the nozzle simply goes to whatever is first on the new list.

import type { BodySpec } from '../data/system';
import { RINGS, type PieceShape } from './pieces';
import type { BodyState } from './state';
import { add, distance, scale, type Vec3 } from './vec';

/** Time to print a whole body, not counting the moves between gaps. */
const FULL_PRINT_SECONDS = 9;
const MOON_PRINT_SECONDS = 2.4;
/** Time for one round over the top layer of an unfinished planet. It has no reason to hurry. */
const AGAIN_SECONDS = 2.6;
/** Time for one piece of a hole in the ground. A lot longer, or the repair would be over in a blink. */
const PATCH_SECONDS = 0.2;
/** Coming down before a print, and going up after it. */
const LOWER_SECONDS = 0.45;
/** Speed of the nozzle when it moves without printing. Faster than printing, as on a real one. */
const TRAVEL_SPEED = 28;

export function runPrinter(body: BodyState, spec: BodySpec, shapes: PieceShape[], time: number, dt: number): void {
  const { printer } = body;
  const { queue } = printer;

  if (queue.length === 0) {
    printer.lowered = Math.max(printer.lowered - dt / LOWER_SECONDS, 0);
    printer.laid = 0;
    return;
  }

  // It prints from the bottom up. So when the very last piece is there already, this is only a hole.
  // In the top layer that makes no difference, because there is nothing above it.
  const topLayer = shapes.length - spec.wedges * RINGS;
  printer.patching = body.placedAt.at(-1) !== null && queue[0] < topLayer;

  // Fully up means it can start anywhere, so it comes down right where the work is.
  if (printer.lowered === 0) printer.tip = tipOver(shapes[queue[0]], spec, 0);
  printer.lowered = Math.min(printer.lowered + dt / LOWER_SECONDS, 1);
  if (printer.lowered < 1) return;

  // Spend this frame's time piece by piece: first on getting there, then on printing.
  const all = spec.moonOf ? MOON_PRINT_SECONDS : FULL_PRINT_SECONDS;
  const isAgain = body.placedAt[queue[0]] !== null;
  let secondsPerPiece = all / shapes.length;
  if (printer.patching) secondsPerPiece = PATCH_SECONDS;
  else if (isAgain) secondsPerPiece = AGAIN_SECONDS / (spec.wedges * RINGS);
  let seconds = dt;
  while (queue.length > 0) {
    const shape = shapes[queue[0]];
    const start = tipOver(shape, spec, printer.laid);
    const travel = distance(printer.tip, start) / TRAVEL_SPEED;
    if (travel > seconds) {
      const part = seconds / travel;
      printer.tip = add(scale(printer.tip, 1 - part), scale(start, part));
      return;
    }
    seconds -= travel;

    const toFinish = (1 - printer.laid) * secondsPerPiece;
    if (toFinish > seconds) {
      printer.laid += seconds / secondsPerPiece;
      printer.tip = tipOver(shape, spec, printer.laid);
      return;
    }
    seconds -= toFinish;

    printer.tip = tipOver(shape, spec, 1);
    printer.laid = 0;
    body.placedAt[queue.shift()!] = time;
  }
}

/** Position of the tip when part of a piece is done: on the outer wall, just above the layer. */
function tipOver(shape: PieceShape, spec: BodySpec, laid: number): Vec3 {
  // The pieces of one wedge are laid while the nozzle passes over it. The end of one piece is
  // the start of the next, so the nozzle circles smoothly instead of hopping.
  const passed = (shape.ring + laid) / RINGS;
  const angle = shape.angle + passed * ((2 * Math.PI) / spec.wedges);
  return [Math.cos(angle) * shape.radius, shape.y + shape.height * 0.6, -Math.sin(angle) * shape.radius];
}
