// Where the camera stands and what it looks at. Kept apart from the drawing code so it can be tested.

import { moonReach, type BodySpec } from '../data/system';
import { add, distance, scale, subtract, unit, type Vec3 } from '../loop/vec';

export interface View {
  from: Vec3;
  at: Vec3;
}

/** How much the camera sees from top to bottom, in degrees. */
export const FIELD_OF_VIEW = 40;

/** Where the camera stands to see everything, and the point it looks at: a bit in front of the
    star, because the near side of the orbits takes up the most room. It looks down steeply, so
    planets behind each other stay apart on the screen. */
const OVERVIEW: View = { from: [0, 34.9, 29.3], at: [0, 0, 4.85] };
/** Below this width-to-height ratio the orbits no longer fit, so the camera steps back. */
const ORBITS_FIT_FROM = 1.26;
/** Higher moves the camera faster. */
const FLY_SPEED = 3.4;
/** When it still has this far to go, it only flies half as fast. Otherwise a long trip is a blur. */
const FAR = 30;
/** How much the camera rises on its way, for every unit that it still has to go. */
const LIFT = 0.45;
/** The side a close-up is taken from. Lower than the overview, so you look at a planet's face. */
const CLOSE_UP_FROM: Vec3 = unit([0, 8.8, 12.4]);

/**
 * The camera on its way from one view to the next. The point it looks at is kept as a distance from
 * the star and a direction. So it never moves in a straight line, through the star, but around it: the
 * way from one planet to the next is a piece of a spiral.
 */
export interface Flight {
  distance: number;
  angle: number;
  /** From the point it looks at to the camera. */
  offset: Vec3;
  /** How much higher it is than that, to see where it is going. */
  lift: number;
}

export function flightTo({ from, at }: View): Flight {
  return { distance: Math.hypot(at[0], at[2]), angle: Math.atan2(at[2], at[0]), offset: subtract(from, at), lift: 0 };
}

export function viewOf({ distance, angle, offset, lift }: Flight): View {
  const at: Vec3 = [Math.cos(angle) * distance, 0, Math.sin(angle) * distance];
  return { from: add(add(at, offset), [0, lift, 0]), at };
}

/** Goes a part of the way that is left. The shorter that is, the shorter the next step. */
export function fly(now: Flight, goal: Flight, seconds: number): Flight {
  const turn = goal.distance < 0.01 ? 0 : goal.angle - now.angle; // the star is in every direction
  const around = Math.atan2(Math.sin(turn), Math.cos(turn)); // the short way round
  const left = distance(viewOf(now).at, viewOf(goal).at);
  const part = 1 - Math.exp((-FLY_SPEED * seconds) / (1 + left / FAR));
  return {
    distance: now.distance + (goal.distance - now.distance) * part,
    angle: now.angle + around * part,
    offset: add(now.offset, scale(subtract(goal.offset, now.offset), part)),
    lift: now.lift + (LIFT * left + goal.lift - now.lift) * part,
  };
}

export function overview(wideness: number): View {
  const back = Math.max(1, ORBITS_FIT_FROM / wideness);
  const offset = scale(subtract(OVERVIEW.from, OVERVIEW.at), back);
  return { from: add(OVERVIEW.at, offset), at: OVERVIEW.at };
}

/** The front row for the end of the world: lower than the overview, and much closer to the star. */
export function frontRow(wideness: number): View {
  return { from: scale([0, 9.2, 16.5], Math.max(1, 1.15 / wideness)), at: [0, 0, 0] };
}

export function closeUp(spec: BodySpec, position: Vec3, wideness: number): View {
  // From the same side as the overview, but more from the outside of the orbit. That way the
  // star is never between you and the planet.
  const outwards: Vec3 = spec.orbit ? scale(unit(position), 0.55) : [0, 0, 0];
  const side = unit(add(CLOSE_UP_FROM, outwards));
  // Far enough to see all of its moons, with their names around them.
  const away = 3.6 * moonReach(spec.id) * Math.max(1, 1.15 / wideness);
  return { from: add(position, scale(side, away)), at: position };
}
