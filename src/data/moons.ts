// The skills I used in a project are the moons of its planet. First it gets the moons it really has.
// When a project has more skills than its planet has moons, the others are random ones.

import { skillGroups } from './skills';
import type { BodySpec, SurfaceName } from './system';

export type MoonName =
  | 'moon'
  | 'phobos' | 'deimos'
  | 'io' | 'europa' | 'ganymede' | 'callisto'
  | 'titan' | 'rhea' | 'iapetus' | SpareName
  | 'triton' | 'proteus'
  | 'charon' | 'styx' | 'nix' | 'kerberos' | 'hydra';
type SpareName = 'mimas' | 'enceladus' | 'tethys' | 'dione' | 'boulder' | 'rubble';

interface Moon {
  surface: MoonName;
  /** How big it is in the scene. */
  radius: number;
  /** How far away it really is, in times the radius of its planet. Only the order is used. */
  distance: number;
  /** Goes round the wrong way. */
  backwards?: boolean;
}

/**
 * The planets that have moons, and what is real about them: every radius is in kilometres. The first
 * skill of a project becomes the first moon of its list.
 */
const REAL: Partial<Record<SurfaceName, { radius: number; moons: Moon[] }>> = {
  earth: { radius: 6371, moons: [{ surface: 'moon', radius: 1737, distance: 60 }] },
  mars: {
    radius: 3390,
    moons: [
      { surface: 'phobos', radius: 11, distance: 2.8 },
      { surface: 'deimos', radius: 6, distance: 6.9 },
    ],
  },
  jupiter: {
    radius: 69911,
    moons: [
      { surface: 'io', radius: 1822, distance: 5.9 },
      { surface: 'ganymede', radius: 2634, distance: 15 },
      { surface: 'callisto', radius: 2410, distance: 26.3 },
      { surface: 'europa', radius: 1561, distance: 9.4 },
    ],
  },
  saturn: {
    radius: 58232, // it has many more moons, these are the three biggest
    moons: [
      { surface: 'titan', radius: 2575, distance: 20.3 },
      { surface: 'rhea', radius: 764, distance: 8.7 },
      { surface: 'iapetus', radius: 735, distance: 59 },
    ],
  },
  neptune: {
    radius: 24622,
    moons: [
      { surface: 'triton', radius: 1353, distance: 14.3, backwards: true },
      { surface: 'proteus', radius: 210, distance: 4.8 },
    ],
  },
  pluto: {
    radius: 1188, // all five that it has
    moons: [
      { surface: 'charon', radius: 606, distance: 16.5 },
      { surface: 'nix', radius: 18.6, distance: 41 },
      { surface: 'hydra', radius: 19.2, distance: 54.5 },
      { surface: 'kerberos', radius: 6, distance: 48.6 },
      { surface: 'styx', radius: 5.2, distance: 35.9 },
    ],
  },
};

/** What the random ones look like: icy moons of Saturn, because grey with craters fits everywhere, and
    two rocks. */
const SPARE: MoonName[] = ['mimas', 'enceladus', 'tethys', 'dione', 'rhea', 'iapetus', 'boulder', 'rubble'];

/** The smallest moon you can still see and click. */
const SMALLEST = 0.055;
/** How much bigger a moon gets for every kilometre of its real radius. */
const PER_KILOMETRE = 0.000059;

/** Looks random, but it is the same number from 0 to 1 for the same text on every visit. */
function luck(text: string): number {
  let sum = 0;
  for (const letter of text) sum = (sum * 137 + letter.charCodeAt(0)) % 9973;
  return ((sum * 7919) % 9973) / 9973;
}

/**
 * The Moon and Charon are so big that they fit next to their planet at their real size. Next to a
 * giant like Jupiter you would never see one, so there they are only the right size compared to each
 * other, apart from the smallest ones.
 */
function realMoons({ surface, radius }: BodySpec): Moon[] {
  const { radius: kilometres, moons } = REAL[surface] ?? { radius: 1, moons: [] };
  return moons.map((moon) => ({
    ...moon,
    radius: Math.max((moon.radius / kilometres) * radius, SMALLEST + moon.radius * PER_KILOMETRE),
  }));
}

function randomMoons(planet: BodySpec): Moon[] {
  const looks = SPARE.toSorted((a, b) => luck(planet.id + a) - luck(planet.id + b));
  return looks.map((surface) => ({
    surface,
    radius: (0.06 + 0.05 * planet.radius) * (0.75 + 0.6 * luck(`size of ${surface} at ${planet.id}`)),
    distance: 8 + 50 * luck(`distance of ${surface} at ${planet.id}`),
  }));
}

export function moonsOf(planet: BodySpec): BodySpec[] {
  const skills = skillGroups.flatMap((group) => group.skills).filter(({ usedIn }) => usedIn.includes(planet.id));
  const moons = [...realMoons(planet), ...randomMoons(planet)];
  const fromInside = skills.map(({ name }, i) => ({ name, ...moons[i] })).sort((a, b) => a.distance - b.distance);

  // They go around in pairs, on opposite sides of the planet, and every pair has its own distance. So
  // no two moons ever meet. One that goes backwards would, so it gets an orbit for itself.
  const orbits: (typeof fromInside)[] = [];
  for (const moon of fromInside) {
    const last = orbits.at(-1);
    if (last?.length === 1 && !last[0].backwards && !moon.backwards) last.push(moon);
    else orbits.push([moon]);
  }

  let taken = Math.max(1.2, planet.rings ?? 0) * planet.radius; // everything closer than this is in use
  return orbits.flatMap((pair, i) => {
    const widest = Math.max(...pair.map(({ radius }) => radius));
    const distance = taken + widest;
    taken = distance + widest + 0.02;
    return pair.map(({ name, surface, radius, backwards }, side) => ({
      id: `${planet.id}/${name}`,
      name,
      moonOf: planet.id,
      wave: planet.wave + 1,
      radius,
      layers: 7,
      wedges: 8,
      surface,
      colour: planet.colour,
      orbit: {
        radius: distance,
        // Kepler's third law: further out is slower.
        periodSeconds: 26 * (distance / planet.radius) ** 1.5 * (backwards ? -1 : 1),
        startAngle: 2 * i + side * Math.PI,
        // They all lean a different way, but always a bit towards you, so you see all the way round.
        tilt: { angle: 0.16 + 0.08 * ((2 * i + 3 * side) % 5), towards: 0.22 * (((4 * i + 3 * side) % 7) - 3) },
      },
    }));
  });
}
