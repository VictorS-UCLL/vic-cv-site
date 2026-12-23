// ACTUAL STATE. What really exists right now, which may differ from src/data/system.ts.
// The renderer draws this and nothing else.

import type { BodySpec } from '../data/system';
import type { Vec3 } from './pieces';

/** A freshly printed piece is hot for this long. */
export const COOLING_SECONDS = 0.35;

export interface Debris {
  /** Which piece of the body this was, so it can be drawn in the right shape. */
  piece: number;
  position: Vec3;
  velocity: Vec3;
  spinAxis: Vec3;
  spinSpeed: number;
  angle: number;
  age: number;
}

export interface BodyState {
  position: Vec3;
  /** One entry per piece: the time it was put in place, or null when it is missing. */
  placedAt: (number | null)[];
  /** Last time pieces were knocked off. */
  damagedAt: number;
  debris: Debris[];
}

export interface Meteor {
  bodyId: string;
  /** Points from the centre of the body to where the meteor will hit. Length 1. */
  direction: Vec3;
  start: Vec3;
  /** 0 at launch, 1 at impact. */
  progress: number;
}

export interface ActualState {
  /** Seconds since the scene started. It stands still when the scene is paused. */
  time: number;
  bodies: Record<string, BodyState>;
  meteors: Meteor[];
  lastImpactAt: number;
}

export function orbitPosition(spec: BodySpec, time: number): Vec3 {
  if (!spec.orbit) return [0, 0, 0];
  const angle = spec.orbit.startAngle + (time / spec.orbit.periodSeconds) * 2 * Math.PI;
  return [Math.cos(angle) * spec.orbit.radius, 0, Math.sin(angle) * spec.orbit.radius];
}

/** The scene starts complete, with every piece placed long ago and therefore cold. */
export function createActualState(desired: BodySpec[]): ActualState {
  const bodies: Record<string, BodyState> = {};
  for (const spec of desired) {
    bodies[spec.id] = {
      position: orbitPosition(spec, 0),
      placedAt: new Array(spec.layers * spec.wedges).fill(-Infinity),
      damagedAt: -Infinity,
      debris: [],
    };
  }
  return { time: 0, bodies, meteors: [], lastImpactAt: -Infinity };
}
