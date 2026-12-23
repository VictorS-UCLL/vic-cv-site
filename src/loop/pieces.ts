// Where each piece of a body belongs. Plain numbers, so the loop and the renderer can share it.

import type { BodySpec } from '../data/system';

export type Vec3 = [x: number, y: number, z: number];

export interface PieceShape {
  /** Height of the middle of the layer, measured from the centre of the body. */
  y: number;
  /** How far this layer reaches from the axis. */
  radius: number;
  height: number;
  /** Rotation of the wedge around the vertical axis, in radians. */
  angle: number;
  /** Middle of the piece, measured from the centre of the body. */
  centre: Vec3;
}

/**
 * All pieces of a body, numbered from the bottom layer up and around each layer.
 * That order matters: "lowest missing number first" is the same as "print from the bottom up".
 */
export function pieceShapes(spec: BodySpec): PieceShape[] {
  const shapes: PieceShape[] = [];
  const height = (2 * spec.radius) / spec.layers;
  const wedgeAngle = (2 * Math.PI) / spec.wedges;

  for (let layer = 0; layer < spec.layers; layer++) {
    const y = -spec.radius + (layer + 0.5) * height;
    // Pythagoras: how wide a sphere is at this height.
    const radius = Math.sqrt(spec.radius ** 2 - y ** 2);

    for (let wedge = 0; wedge < spec.wedges; wedge++) {
      const angle = wedge * wedgeAngle;
      const middle = angle + wedgeAngle / 2;
      // The balance point of a thin wedge lies about two thirds of the way out.
      const out = radius * (2 / 3);
      shapes.push({
        y,
        radius,
        height,
        angle,
        // Minus on z because Three.js turns counter-clockwise when seen from above.
        centre: [Math.cos(middle) * out, y, -Math.sin(middle) * out],
      });
    }
  }
  return shapes;
}

export function layerOf(spec: BodySpec, piece: number): number {
  return Math.floor(piece / spec.wedges);
}
