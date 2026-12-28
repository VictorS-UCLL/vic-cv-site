// DESIRED STATE. This file plays the role Git plays for Argo CD: it says what should exist.
// Nothing in the running scene may change it. To add a body, add an entry.

import { moonsOf, type MoonName } from './moons';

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
    /** Below zero it goes round the other way. */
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

/** The planet that gets a bad version, when somebody asks for it. See release.ts. */
export const RELEASED = 'cloud-ops';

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
    orbit: { radius: 5.95, periodSeconds: 90, startAngle: 0.35 },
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
    orbit: { radius: 8.53, periodSeconds: 122, startAngle: 1.5 },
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
    orbit: { radius: 11.12, periodSeconds: 160, startAngle: 3.9 },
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
    orbit: { radius: 14.43, periodSeconds: 200, startAngle: 5.6 },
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
    orbit: { radius: 17.42, periodSeconds: 245, startAngle: 2.15 },
    printed: 0.55,
  },
  {
    id: 'junior-workplace',
    name: 'Junior Workplace',
    wave: 1,
    radius: 0.45,
    layers: 15,
    wedges: 15,
    surface: 'pluto', // the farthest one. It has five moons, and this project has five skills
    colour: '#6E5548',
    orbit: { radius: 19.38, periodSeconds: 290, startAngle: 0.5 },
  },
];

// Only planets have moons. Whatever circles the star is a planet.
export const system: BodySpec[] = [...starAndPlanets, ...starAndPlanets.filter(({ orbit }) => orbit).flatMap(moonsOf)];

/** How far from the middle of a body its outermost moon gets. The star has none, so there it is the glow. */
export function moonReach(bodyId: string): number {
  const moons = system.filter(({ moonOf }) => moonOf === bodyId);
  if (moons.length === 0) return 1.6 * system.find(({ id }) => id === bodyId)!.radius;
  return Math.max(...moons.map((moon) => moon.orbit!.radius + moon.radius));
}
