// The little vector maths the loop needs, so that it does not have to import Three.js.

export type Vec3 = [x: number, y: number, z: number];

export const length = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
export const distance = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale = (a: Vec3, by: number): Vec3 => [a[0] * by, a[1] * by, a[2] * by];

/** Same direction, length 1. */
export const unit = (a: Vec3): Vec3 => scale(a, 1 / (length(a) || 1));

export const randomDirection = (): Vec3 =>
  unit([Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5]);
