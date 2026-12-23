// How the star looks in the seconds before it explodes. `progress` goes from 0, when it starts, to 1,
// when it goes.

/** Up to here it swells. After that it falls in on itself. */
const TURNS_AT = 0.72;

const swelling = (progress: number) => Math.min(progress / TURNS_AT, 1);
const falling = (progress: number) => Math.max((progress - TURNS_AT) / (1 - TURNS_AT), 0);

/** Its size, in times the normal one. It trembles faster and faster while it swells. */
export function starSize(progress: number): number {
  const up = swelling(progress);
  const tremble = 0.03 * up * Math.sin(45 * up * up);
  return 1 + 0.3 * up ** 2 + tremble - 1.18 * falling(progress) ** 3;
}

/** How bright it burns, in times the normal one. Squeezed together it gets white-hot. */
export const starHeat = (progress: number) => 1 + 3 * swelling(progress) ** 2 + 14 * falling(progress) ** 2;
