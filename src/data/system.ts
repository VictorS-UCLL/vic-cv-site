// DESIRED STATE. This file plays the role Git plays for Argo CD: it says what should exist.
// Nothing in the running scene may change it. To add a body, add an entry.

import { skillGroups } from './skills';

/** What a body looks like from the outside. See src/scene/surface.ts. */
export type SurfaceName = 'star' | 'earth' | 'mars' | 'moon' | 'mercury' | 'venus';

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
  orbit: { radius: number; periodSeconds: number; startAngle: number } | null;
  /** Only a moon has this: the body it circles. A planet circles the star. */
  moonOf?: string;
}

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
    id: 'leuven-airlines',
    name: 'Leuven Airlines',
    wave: 1,
    radius: 0.95,
    layers: 24,
    wedges: 26,
    surface: 'earth', // the project is about GPS tracking
    colour: '#6B6259',
    orbit: { radius: 4.9, periodSeconds: 95, startAngle: 0.35 },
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
    orbit: { radius: 7.4, periodSeconds: 140, startAngle: 2.7 },
  },
  {
    id: 'nasa-space-apps',
    name: 'NASA Space Apps',
    wave: 1,
    radius: 0.7,
    layers: 20,
    wedges: 20,
    surface: 'moon', // the project is about fire safety on a Moon base
    colour: '#77757A',
    orbit: { radius: 9.65, periodSeconds: 190, startAngle: 5.6 },
  },
  {
    id: 'ai-applications',
    name: 'AI Applications',
    wave: 1,
    radius: 0.75,
    layers: 21,
    wedges: 21,
    surface: 'venus', // always hidden behind clouds, like this project behind its NDA
    colour: '#7D6B52',
    orbit: { radius: 11.9, periodSeconds: 240, startAngle: 3.9 },
  },
  {
    id: 'junior-workplace',
    name: 'Junior Workplace',
    wave: 1,
    radius: 0.5,
    layers: 16,
    wedges: 16,
    surface: 'mercury', // the first planet, for my first real project
    colour: '#6E6258',
    orbit: { radius: 2.55, periodSeconds: 60, startAngle: 2.6 },
  },
];

/** How far from a body its moons are. */
export const moonDistance = (planet: BodySpec) => 0.25 + 1.3 * planet.radius;

/**
 * The skills I used in a project are the moons of its planet. They follow each other around in one
 * ring, evenly spread, so they never meet and there is room for their names.
 */
function moonsOf(planet: BodySpec): BodySpec[] {
  const skills = skillGroups.flatMap((group) => group.skills).filter(({ usedIn }) => usedIn.includes(planet.id));
  return skills.map(({ name }, i) => ({
    id: `${planet.id}/${name}`,
    name,
    moonOf: planet.id,
    wave: planet.wave + 1,
    radius: 0.08 + 0.07 * planet.radius,
    layers: 7,
    wedges: 8,
    surface: 'moon',
    colour: planet.colour,
    orbit: {
      radius: moonDistance(planet),
      periodSeconds: 40 + 20 * planet.radius,
      startAngle: (i / skills.length) * 2 * Math.PI,
    },
  }));
}

export const system: BodySpec[] = [...starAndPlanets, ...starAndPlanets.flatMap(moonsOf)];
