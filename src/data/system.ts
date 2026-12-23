// DESIRED STATE. This file plays the role Git plays for Argo CD: it says what should exist.
// Nothing in the running scene may change it. To add a body, add an entry.

import { skillGroups, type Skill } from './skills';

/** Real moons of the Earth, Mars, Jupiter and Saturn. */
export type MoonName = 'moon' | 'phobos' | 'io' | 'europa' | 'ganymede' | 'mimas' | 'tethys' | 'dione' | 'iapetus';
/** What a body looks like from the outside. See src/scene/surface.ts. */
export type SurfaceName = 'star' | 'mercury' | 'earth' | 'mars' | 'jupiter' | 'saturn' | 'neptune' | 'pluto' | MoonName;

export interface BodySpec {
  id: string;
  name: string;
  /**
   * Rebuild order, after Argo CD's sync waves: a body is only printed once every body in a
   * lower wave is healthy. The star is wave 0, because nothing can orbit a missing star.
   */
  wave: number;
  radius: number;
  /** A body is a stack of layers, and each layer is cut into wedges like a cake. */
  layers: number;
  wedges: number;
  surface: SurfaceName;
  /** Colour of the rock inside, and of the filament it is printed with. */
  colour: string;
  /** null means the body sits at the centre: it is the star. */
  orbit: {
    radius: number;
    periodSeconds: number;
    startAngle: number;
    /** How far the orbit leans over, and towards which side. The planets all move in one flat plane. */
    tilt?: { angle: number; towards: number };
  } | null;
  /** Only a moon has this: the body it circles. A planet circles the star. */
  moonOf?: string;
  /**
   * For a project that is still being built: how much of its planet there should be, from 0 to 1. The
   * printer keeps working on it. Leave it out when the project is done.
   */
  printed?: number;
  /** How far its rings reach, in times its own radius. */
  rings?: number;
}

// From the star outwards. The projects in cv.ts are in the same order.
const starAndPlanets: BodySpec[] = [
  {
    id: 'viclab',
    name: 'vicLab',
    wave: 0,
    radius: 1.2,
    layers: 28,
    wedges: 30,
    surface: 'star',
    colour: '#4A1410',
    orbit: null,
  },
  {
    id: 'cloud-ops',
    name: 'Cloud Ops',
    wave: 1,
    radius: 0.55,
    layers: 18,
    wedges: 18,
    surface: 'mercury', // the closest one to vicLab, in space and in what it is about
    colour: '#6E6258',
    orbit: { radius: 3.4, periodSeconds: 60, startAngle: 2.2 },
    printed: 0.75,
  },
  {
    id: 'leuven-airlines',
    name: 'Leuven Airlines',
    wave: 1,
    radius: 0.85,
    layers: 24,
    wedges: 26,
    surface: 'earth', // the project is about GPS tracking
    colour: '#6B6259',
    orbit: { radius: 6, periodSeconds: 90, startAngle: 0.35 },
  },
  {
    id: 'dotquest',
    name: 'DotQuest',
    wave: 1,
    radius: 0.6,
    layers: 18,
    wedges: 18,
    surface: 'mars',
    colour: '#7D3B2E',
    orbit: { radius: 8.62, periodSeconds: 122, startAngle: 1.5 },
  },
  {
    id: 'ai-applications',
    name: 'AI Applications',
    wave: 1,
    radius: 1,
    layers: 26,
    wedges: 27,
    surface: 'jupiter', // all you ever see of it is clouds, like this project behind its NDA
    colour: '#7D6B58',
    orbit: { radius: 11.26, periodSeconds: 160, startAngle: 3.9 },
  },
  {
    id: 'nasa-space-apps',
    name: 'NASA Space Apps',
    wave: 1,
    radius: 0.72,
    layers: 21,
    wedges: 21,
    surface: 'saturn', // its rings and moons were photographed by NASA
    colour: '#85775F',
    orbit: { radius: 14.42, periodSeconds: 200, startAngle: 5.6 },
    rings: 2.3,
  },
  {
    id: 'ticketing',
    name: 'Ticketing',
    wave: 1,
    radius: 0.68,
    layers: 20,
    wedges: 20,
    surface: 'neptune',
    colour: '#41506E',
    orbit: { radius: 17.26, periodSeconds: 245, startAngle: 2.15 },
    printed: 0.55,
  },
  {
    id: 'junior-workplace',
    name: 'Junior Workplace',
    wave: 1,
    radius: 0.45,
    layers: 15,
    wedges: 15,
    surface: 'pluto', // the farthest one. It has five moons, like this project has five skills
    colour: '#6E5548',
    orbit: { radius: 19.24, periodSeconds: 290, startAngle: 0.5 },
  },
];

/**
 * How big the moons are compared to each other. The order is real, the differences are not: the
 * real Ganymede is more than 200 times as wide as Phobos, and you would never see that one.
 */
const MOON_SIZES: Record<MoonName, number> = {
  ganymede: 1.3,
  io: 1.12,
  moon: 1.06,
  europa: 0.96,
  iapetus: 0.82,
  dione: 0.74,
  tethys: 0.68,
  mimas: 0.58,
  phobos: 0.5,
};

/**
 * The skills I used in a project are the moons of its planet. They go around in pairs, on opposite
 * sides of the planet, and every pair has its own distance. So no two moons ever meet.
 */
function moonsOf(planet: BodySpec): BodySpec[] {
  const skills = skillGroups.flatMap((group) => group.skills).filter(({ usedIn }) => usedIn.includes(planet.id));
  const sizeOf = ({ moon }: Skill) => (0.084 + 0.072 * planet.radius) * MOON_SIZES[moon];
  const moons: BodySpec[] = [];
  let taken = Math.max(1.2, planet.rings ?? 0) * planet.radius; // everything closer than this is in use

  for (let i = 0; i < skills.length; i += 2) {
    const pair = skills.slice(i, i + 2);
    const widest = Math.max(...pair.map(sizeOf));
    const distance = taken + widest;
    taken = distance + widest + 0.02;
    pair.forEach((skill, side) =>
      moons.push({
        id: `${planet.id}/${skill.name}`,
        name: skill.name,
        moonOf: planet.id,
        wave: planet.wave + 1,
        radius: sizeOf(skill),
        layers: 7,
        wedges: 8,
        surface: skill.moon,
        colour: planet.colour,
        orbit: {
          radius: distance,
          // Kepler's third law: further out is slower.
          periodSeconds: 26 * (distance / planet.radius) ** 1.5,
          startAngle: i + side * Math.PI,
          // They all lean a different way, but always a bit towards you, so you see all the way round.
          tilt: { angle: 0.16 + 0.08 * ((i + 3 * side) % 5), towards: 0.22 * (((2 * i + 3 * side) % 7) - 3) },
        },
      }),
    );
  }
  return moons;
}

export const system: BodySpec[] = [...starAndPlanets, ...starAndPlanets.flatMap(moonsOf)];

/** How far from the middle of a body its outermost moon gets. */
export const moonReach = (bodyId: string) =>
  Math.max(...system.filter(({ moonOf }) => moonOf === bodyId).map((moon) => moon.orbit!.radius + moon.radius));
