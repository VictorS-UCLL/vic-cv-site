import { Vector3 } from 'three';
import { system, type BodySpec } from '../data/system';
import type { ActualState } from '../loop/state';

/** Where the main light stands. It is the sun of this scene: the star is red, and far too weak. */
export const SUN: [number, number, number] = [-21, 16.5, 9.9];
export const SUN_DIRECTION = new Vector3(...SUN).normalize();
export const SUN_DISTANCE = new Vector3(...SUN).length();

/**
 * How high the light of Saturn stands, for every step sideways. The higher, the less often you look at
 * its night side. But from too high, the shadow of the planet no longer reaches the rings.
 */
const HEIGHT = 0.4;

/**
 * From which side a body gets its light. For most planets that is always the same one, so you never
 * look at a dark planet. But the shadow on the rings of Saturn shows exactly where its light comes
 * from. So Saturn and its moons get it from the side of the star, wherever they are.
 */
export function lightFor(spec: BodySpec, bodies: ActualState['bodies'], into: Vector3): Vector3 {
  const planet = spec.moonOf ? system.find(({ id }) => id === spec.moonOf)! : spec;
  if (!planet.rings) return into.copy(SUN_DIRECTION);
  const [x, , z] = bodies[planet.id].position;
  into.set(-x, 0, -z).normalize(); // the star is in the middle
  into.y = HEIGHT;
  return into.normalize();
}

/** Where the light with the shadows comes from right now. It turns when you look at Saturn up close. */
export const lightNow = SUN_DIRECTION.clone();
