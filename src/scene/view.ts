// Where the camera stands and what it looks at. Kept apart from the drawing code so it can be tested.

import { moonDistance, type BodySpec } from '../data/system';
import { add, scale, subtract, unit, type Vec3 } from '../loop/vec';

export interface View {
  from: Vec3;
  at: Vec3;
}

/** How much the camera sees from top to bottom, in degrees. */
export const FIELD_OF_VIEW = 40;

/** Where the camera stands to see everything, and the point it looks at: a bit in front of the
    star, because the near side of the orbits takes up the most room. It looks down steeply, so
    planets behind each other stay apart on the screen. */
const OVERVIEW: View = { from: [0, 16.6, 20.8], at: [0, 0, 4.2] };
/** Below this width-to-height ratio the orbits no longer fit, so the camera steps back. */
const ORBITS_FIT_FROM = 1.46;
/** The side a close-up is taken from. Lower than the overview, so you look at a planet's face. */
const CLOSE_UP_FROM: Vec3 = unit([0, 8.8, 12.4]);

export function overview(wideness: number): View {
  const back = Math.max(1, ORBITS_FIT_FROM / wideness);
  const distance = scale(subtract(OVERVIEW.from, OVERVIEW.at), back);
  return { from: add(OVERVIEW.at, distance), at: OVERVIEW.at };
}

export function closeUp(spec: BodySpec, position: Vec3, wideness: number): View {
  // From the same side as the overview, but more from the outside of the orbit. That way the
  // star is never between you and the planet.
  const outwards: Vec3 = spec.orbit ? scale(unit(position), 0.55) : [0, 0, 0];
  const side = unit(add(CLOSE_UP_FROM, outwards));
  // Far enough to see all of its moons, with their names around them.
  const away = 4.2 * moonDistance(spec) * Math.max(1, 1.15 / wideness);
  return { from: add(position, scale(side, away)), at: position };
}
