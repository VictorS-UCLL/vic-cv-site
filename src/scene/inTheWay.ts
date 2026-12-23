// Which bodies get in the way of the planet you look at. Kept apart from the drawing code so it can
// be tested. Everything is in pixels on the screen.

/** A body, or a planet with all of its moons around it. */
export interface Circle {
  id: string;
  x: number;
  y: number;
  radius: number;
}

/** It has to be this much further away before it comes back. Otherwise it could flicker. */
const COME_BACK = 1.12;

/** Returns the ids of all circles that touch the one you look at. `gone` are those that did before. */
export function inTheWay(focus: Circle, others: Circle[], gone: Set<string>): Set<string> {
  const touching = others.filter(({ id, x, y, radius }) => {
    const apart = Math.hypot(x - focus.x, y - focus.y);
    return apart < (focus.radius + radius) * (gone.has(id) ? COME_BACK : 1);
  });
  return new Set(touching.map(({ id }) => id));
}
