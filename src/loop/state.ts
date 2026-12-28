// ACTUAL STATE. What really exists right now, which may differ from src/data/system.ts.
// The renderer draws this and nothing else.

import type { BodySpec } from '../data/system';
import { pieceCount } from './pieces';
import { add, scale, subtract, type Vec3 } from './vec';

/** A freshly printed piece is hot for this long. */
export const COOLING_SECONDS = 0.35;

/** A lump of pieces that broke off together. */
export interface Chunk {
  pieces: number[];
  /** Middle of the lump while it was still part of the body. */
  centre: Vec3;
  position: Vec3;
  velocity: Vec3;
  spinAxis: Vec3;
  spinSpeed: number;
  angle: number;
  age: number;
  /** 1 is full size. It is removed at 0. */
  size: number;
}

interface Printer {
  /** What the loop asked for, in printing order. Replaced on every tick. */
  queue: number[];
  /** How much of the first piece in the queue is done, from 0 to 1. */
  laid: number;
  /** Tip of the nozzle, measured from the centre of the body. */
  tip: Vec3;
  /** 0 is up and out of sight, 1 is down and ready to print. */
  lowered: number;
  /** True when it fills a hole in a planet that is still there, instead of printing a new one. */
  patching: boolean;
}

/** A planet that somebody let go of while it was still moving. */
export interface Throw {
  velocity: Vec3;
  /**
   * How far it still has to fly before it is out of sight, and gone. Null when it was thrown too
   * softly for that: then it slows down and stops.
   */
  outOfSight: number | null;
}

export interface BodyState {
  position: Vec3;
  /** True while somebody is dragging it. */
  held: boolean;
  thrown: Throw | null;
  /** Where the loop wants it to go, or null when it is fine where it is. Replaced on every tick. */
  sentTo: Vec3 | null;
  /** One entry per piece: the time it was put in place, or null when it is missing. */
  placedAt: (number | null)[];
  /** Pieces that broke off and are still flying around. */
  debris: Chunk[];
  printer: Printer;
}

export interface Meteor {
  bodyId: string;
  /** Where it goes in, measured from the centre of the body. */
  spot: Vec3;
  /** The direction it flies in. Length 1. */
  heading: Vec3;
  /** Distance along its path: negative on the way, 0 at the spot, positive inside and beyond. */
  travelled: number;
  /** The distance at which it comes out on the other side. */
  exit: number;
  /** 1 for a planet. A moon gets a smaller one. */
  scale: number;
}

export interface BlackHole {
  age: number;
  radius: number;
  /** 0 while the explosion is still spreading, then up to 1. */
  pull: number;
  /** True once there is nothing left to swallow. */
  closing: boolean;
  /** How long ago it closed. */
  darkFor: number;
}

/** A new version of a planet that turns out to be bad. See release.ts. */
export interface Release {
  bodyId: string;
  /** Its new version starts at this piece, and goes on to the top. */
  from: number;
  startedAt: number;
  step: 'replacing' | 'canary' | 'failing' | 'back';
  /** How long this step has been going on. */
  seconds: number;
  crumbs: number;
}

/** A shower of meteors. See chaos.ts. */
export interface Chaos {
  /** How many seconds the meteors keep coming, and how long until the next one. */
  left: number;
  next: number;
  /** How many there were. */
  meteors: number;
  /** How many of them had a story. */
  told: number;
  /** How long everything has been fine again since they stopped. */
  healthyFor: number;
}

export interface ActualState {
  /** Seconds since the scene started. It stands still when the scene is paused. */
  time: number;
  bodies: Record<string, BodyState>;
  meteors: Meteor[];
  /** The star is about to blow: 0 when it was hit, 1 when it goes. */
  supernova: { progress: number } | null;
  /** Sits where the star belongs. */
  blackHole: BlackHole | null;
  /** The loop runs on the star, like Argo CD runs in the cluster that it looks after. No star, no loop. */
  isLoopUp: boolean;
  chaos: Chaos | null;
  release: Release | null;
  /** The last thing that shook the camera. */
  shock: { at: number; strength: number };
}

/** The place on its orbit, measured from the body in the middle of that orbit. */
export function orbitPosition(spec: BodySpec, time: number): Vec3 {
  if (!spec.orbit) return [0, 0, 0];
  const { radius, periodSeconds, startAngle, tilt = { angle: 0, towards: 0 } } = spec.orbit;
  const turned = startAngle + (time / periodSeconds) * 2 * Math.PI;
  // First a flat circle, then lean it over around the x axis, then turn that around the y axis.
  const x = Math.cos(turned) * radius;
  const z = Math.sin(turned) * radius * Math.cos(tilt.angle);
  const y = -Math.sin(turned) * radius * Math.sin(tilt.angle);
  const [cos, sin] = [Math.cos(tilt.towards), Math.sin(tilt.towards)];
  return [x * cos - z * sin, y, x * sin + z * cos];
}

/** Where a body belongs right now. For a moon that is next to its planet, wherever the planet is. */
export function homeOf(spec: BodySpec, { bodies, time }: Pick<ActualState, 'bodies' | 'time'>): Vec3 {
  const onOrbit = orbitPosition(spec, time);
  return spec.moonOf ? add(bodies[spec.moonOf].position, onOrbit) : onOrbit;
}

/** How fast a body moves as long as nothing disturbs it. A moon also has the speed of its planet. */
export function orbitVelocity(desired: BodySpec[], spec: BodySpec, time: number): Vec3 {
  const own = scale(subtract(orbitPosition(spec, time + 0.1), orbitPosition(spec, time)), 10);
  const planet = desired.find(({ id }) => id === spec.moonOf);
  return planet ? add(own, orbitVelocity(desired, planet, time)) : own;
}

/** True for a piece of a new version, also after it broke off. */
export function isNewVersion({ release, bodies }: ActualState, bodyId: string, piece: number): boolean {
  if (release?.bodyId !== bodyId || piece < release.from) return false;
  const placedAt = bodies[bodyId].placedAt[piece];
  return placedAt === null || (release.step !== 'back' && placedAt >= release.startedAt);
}

export const hasPieces = (body: BodyState) => body.placedAt.some((placedAt) => placedAt !== null);

/**
 * True for a body that is all there, apart from a hole or two. It is printed from the bottom up, so
 * without its very last piece it isn't standing yet.
 */
export function isStanding({ placedAt }: Pick<BodyState, 'placedAt'>): boolean {
  if (!placedAt.includes(null)) return true; // nearly always, and quick to find out
  return placedAt.at(-1) !== null && placedAt.filter((time) => time === null).length < 0.1 * placedAt.length;
}

/** Numbers of the pieces that are still in place. */
export const piecesInPlace = ({ placedAt }: BodyState) =>
  [...placedAt.keys()].filter((piece) => placedAt[piece] !== null);

/** The scene starts complete, with every piece placed long ago and therefore cold. */
export function createActualState(desired: BodySpec[]): ActualState {
  const bodies: Record<string, BodyState> = {};
  for (const spec of desired) {
    bodies[spec.id] = {
      position: homeOf(spec, { bodies, time: 0 }), // a moon comes after its planet in the list
      held: false,
      thrown: null,
      sentTo: null,
      placedAt: new Array(pieceCount(spec)).fill(-Infinity),
      debris: [],
      printer: { queue: [], laid: 0, tip: [0, 0, 0], lowered: 0, patching: false },
    };
  }
  return {
    time: 0,
    bodies,
    meteors: [],
    supernova: null,
    blackHole: null,
    isLoopUp: true,
    chaos: null,
    release: null,
    shock: { at: -Infinity, strength: 0 },
  };
}
