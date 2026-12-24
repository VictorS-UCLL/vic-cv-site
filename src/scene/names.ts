// Decides which names there is room for, and where. Kept apart from the drawing code so it can be
// tested. Everything is in pixels on the screen.

export interface Name {
  id: string;
  /** The middle of the body it belongs to, and the top of the text. */
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A body as you see it: a round disc. */
export interface Disc {
  id: string;
  x: number;
  y: number;
  radius: number;
}

interface Rules {
  /** How far each name was moved aside until now, or null when it was hidden. */
  before: (id: string) => number | null;
  /** How much space a name wants around it. */
  room: number;
  /** The left and right edge of the picture. */
  edges: [left: number, right: number];
  /** Other text that is there already. */
  taken?: Name[];
}

/** Names look for a free spot in steps of this many pixels. */
const STEP = 2;

/**
 * Returns how far each name has to move aside to be free, for the names that can be shown.
 *
 * A name goes away before another body or another name touches it. First it tries to slide
 * sideways, as long as it still is under its own body. To come back it needs more room than to
 * stay. Otherwise a name that is just on the edge would flicker.
 *
 * `names` come in order of importance: the first of two that are too close may stay.
 */
export function namesThatFit(names: Name[], discs: Disc[], { before, room, edges, taken: others = [] }: Rules): Map<string, number> {
  const taken = [...others];
  const asides = new Map<string, number>();

  for (const name of names) {
    const was = before(name.id);
    const space = was === null ? room * 1.8 : room;
    const isFree = (aside: number) => {
      const moved = { ...name, x: name.x + aside };
      return (
        moved.x - name.width / 2 >= edges[0] &&
        moved.x + name.width / 2 <= edges[1] &&
        discs.every((disc) => disc.id === name.id || gapToDisc(moved, disc) > space) &&
        taken.every((other) => !areClose(moved, other, space))
      );
    };
    const aside = tries(name.width / 2 - 6, (was ?? 0) < 0 ? -1 : 1).find(isFree);
    if (aside === undefined) continue;
    asides.set(name.id, aside);
    taken.push({ ...name, x: name.x + aside });
  }
  return asides;
}

/** 0, then further and further to both sides, starting with the side it is on already. */
function tries(furthest: number, side: number): number[] {
  const list = [0];
  for (let aside = STEP; aside <= furthest; aside += STEP) list.push(side * aside, -side * aside);
  return list;
}

/** From the nearest point of the text to the edge of the disc. Below 0 they overlap. */
function gapToDisc({ x, y, width, height }: Name, disc: Disc): number {
  const aside = Math.max(Math.abs(disc.x - x) - width / 2, 0);
  const above = Math.max(y - disc.y, disc.y - (y + height), 0);
  return Math.hypot(aside, above) - disc.radius;
}

function areClose(a: Name, b: Name, space: number): boolean {
  const aside = Math.abs(a.x - b.x) - (a.width + b.width) / 2;
  const above = Math.max(a.y - (b.y + b.height), b.y - (a.y + a.height));
  // Lines of text can be closer above each other than next to each other.
  return aside < space && above < space / 3;
}
