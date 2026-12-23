// Where each piece of a body belongs. Plain numbers, so the loop and the renderer can share it.

import type { BodySpec } from '../data/system';
import type { Vec3 } from './vec';

/** Every wedge is also cut into rings, from the core to the outer wall. */
export const RINGS = 3;

export interface PieceShape {
  /** 0 is the core, RINGS - 1 is the outer wall. */
  ring: number;
  /** Height of the middle of the layer, measured from the centre of the body. */
  y: number;
  /** How far the whole layer reaches from the axis. */
  radius: number;
  height: number;
  /** Rotation of the wedge around the vertical axis, in radians. */
  angle: number;
  /** Middle of the piece, measured from the centre of the body. */
  centre: Vec3;
}

/** How many layers there should be. An unfinished planet has no top. */
const printedLayers = ({ layers, printed = 1 }: BodySpec) => Math.round(layers * printed);
export const pieceCount = (spec: BodySpec) => printedLayers(spec) * spec.wedges * RINGS;

/**
 * All pieces of a body, numbered from the bottom layer up and around each layer.
 * That order matters: "lowest missing number first" is the same as "print from the bottom up".
 */
export function pieceShapes(spec: BodySpec): PieceShape[] {
  const shapes: PieceShape[] = [];
  const height = (2 * spec.radius) / spec.layers;
  const wedgeAngle = (2 * Math.PI) / spec.wedges;

  for (let layer = 0; layer < printedLayers(spec); layer++) {
    const y = -spec.radius + (layer + 0.5) * height;
    // Pythagoras: how wide a sphere is at this height.
    const radius = Math.sqrt(spec.radius ** 2 - y ** 2);
    // Start every layer a bit further than the last. The cuts then don't line up, so a break
    // has a jagged edge instead of a straight one, like bricks in a wall. It is a small step,
    // so the nozzle can go on to the next layer almost where it finished this one.
    const turn = layer * wedgeAngle * 0.4;

    for (let wedge = 0; wedge < spec.wedges; wedge++) {
      const angle = turn + wedge * wedgeAngle;
      const middle = angle + wedgeAngle / 2;
      for (let ring = 0; ring < RINGS; ring++) {
        const out = (radius * (ring + 0.5)) / RINGS;
        shapes.push({
          ring,
          y,
          radius,
          height,
          angle,
          // Minus on z because Three.js turns counter-clockwise when seen from above.
          centre: [Math.cos(middle) * out, y, -Math.sin(middle) * out],
        });
      }
    }
  }
  return shapes;
}
