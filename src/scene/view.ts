// Where the camera stands and what it looks at. Kept apart from the drawing code so it can be tested.

import type { BodySpec } from '../data/system';
import { add, scale, unit, type Vec3 } from '../loop/vec';

export interface View {
  from: Vec3;
  at: Vec3;
}

/** How much the camera sees from top to bottom, in degrees. */
export const FIELD_OF_VIEW = 40;

/** Where the camera stands to see everything, and the point it looks at: a bit in front of the
    star, because the near side of the orbits takes up the most room. */
const OVERVIEW: View = { from: [0, 8.8, 12.4], at: [0, 0, 1.3] };
/** Below this width-to-height ratio the orbits no longer fit, so the camera steps back. */
const ORBITS_FIT_FROM = 1.32;

export function overview(wideness: number): View {
  const back = Math.max(1, ORBITS_FIT_FROM / wideness);
  return { from: scale(OVERVIEW.from, back), at: OVERVIEW.at };
}

export function closeUp(spec: BodySpec, position: Vec3, wideness: number): View {
  // From the same side as the overview, but more from the outside of the orbit. That way the
  // star is never between you and the planet.
  const outwards: Vec3 = spec.orbit ? scale(unit(position), 0.55) : [0, 0, 0];
  const side = unit(add(unit(OVERVIEW.from), outwards));
  const away = 5.6 * spec.radius * Math.max(1, 1.15 / wideness);
  return { from: add(position, scale(side, away)), at: position };
}
