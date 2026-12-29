import { Vector3, type Vector4 } from 'three';
import { system, type BodySpec } from '../data/system';
import type { World } from '../loop/world';

/** Where the main light stands for the star, and for everything that isn't a planet or a moon. */
export const SUN: [number, number, number] = [-21, 16.5, 9.9];
export const SUN_DIRECTION = new Vector3(...SUN).normalize();
export const SUN_DISTANCE = new Vector3(...SUN).length();

/**
 * How high the light of a planet stands, for every step sideways. The higher, the less you see of its
 * night side. But from too high, the shadow of Saturn no longer reaches its rings, and that of a moon
 * never falls on its planet.
 */
const HEIGHT = 0.4;

const planetOf = (spec: BodySpec) => (spec.moonOf ? system.find(({ id }) => id === spec.moonOf)! : spec);
/** A planet and its moons. */
export const familyOf = (spec: BodySpec) => system.filter((other) => planetOf(other) === planetOf(spec));
/** The most bodies that can throw a shadow on one other body. */
export const MOST_OTHERS = Math.max(...system.map((spec) => familyOf(spec).length)) - 1;

/**
 * From which side a body gets its light: from the side of the star, wherever it is. The light of the
 * star itself is red, and far too weak. A moon gets the same light as its planet.
 */
export function lightFor(spec: BodySpec, { bodies }: World['actual'], into: Vector3): Vector3 {
  const planet = planetOf(spec);
  if (!planet.orbit) return into.copy(SUN_DIRECTION);
  const [x, , z] = bodies[planet.id].position;
  into.set(-x, 0, -z).normalize(); // the star is in the middle
  into.y = HEIGHT;
  return into.normalize();
}

/** Whole and cold: a smooth ball. */
export const isBall = (spec: BodySpec, { actual, statuses }: World) =>
  !spec.printed && actual.bodies[spec.id].debris.length === 0 && statuses[spec.id] === 'Healthy';

/** A lumpy moon is longer than its radius, and a shadow has a soft edge. */
const LONGEST = 1.7;
const way = new Vector3();

/**
 * Finds the balls that throw a shadow on this body right now: its planet or other moons, if they stand
 * between it and the light. The first three numbers are the place, the last one is the size. Mostly
 * there are none, and then the graphics card has nothing to work out. Returns how many there are.
 */
export function ballsBefore(spec: BodySpec, family: BodySpec[], light: Vector3, world: World, into: Vector4[]): number {
  const [x, y, z] = world.actual.bodies[spec.id].position;
  let count = 0;
  for (const other of family) {
    if (other === spec || !isBall(other, world)) continue; // the shadow of what isn't a ball is drawn
    const at = world.actual.bodies[other.id].position;
    way.set(at[0] - x, at[1] - y, at[2] - z);
    const ahead = way.dot(light);
    if (ahead <= 0 || way.addScaledVector(light, -ahead).length() > LONGEST * spec.radius + other.radius) continue;
    into[count++].set(...at, other.radius);
  }
  return count;
}

/** The pieces and their shadows are drawn for this long at the start, exactly where the whole planet is.
    You can't see that, but it prepares the graphics card, so the first impact doesn't stutter. */
export const WARM_UP_SECONDS = 0.4;

/** True when there is something around this body that isn't a ball, so its shadow has to be drawn. */
export function needsShadows(spec: BodySpec, world: World): boolean {
  const { time, meteors } = world.actual;
  if (time < WARM_UP_SECONDS || (spec.orbit && meteors.length > 0)) return true;
  return familyOf(spec).some((other) => world.actual.bodies[other.id] && !isBall(other, world));
}

/**
 * The part of a nozzle that throws a shadow, as a simple rod: where it starts, where it ends and how
 * thick it is. For when you see everything, because then the real shape is only a few pixels.
 */
export interface Rod {
  from: Vector3;
  to: Vector3;
  thick: number;
}
/** The nozzle of every planet that has one at work, by its id. */
export const rods: Record<string, Rod> = {};
export const rodAt = (spec: BodySpec): Rod | undefined => rods[planetOf(spec).id];

/** The light that draws the shadows of everything that isn't a ball. See MainLight in Lights.tsx. */
export const mainLight = {
  /** The side it comes from right now. It turns when you look at another planet. */
  from: SUN_DIRECTION.clone(),
  hasShadows: true,
};
