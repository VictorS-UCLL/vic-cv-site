// DESIRED STATE. This file plays the role Git plays for Argo CD: it says what should exist.
// Nothing in the running scene may change it. To add a body, add an entry.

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
  /** Filament colour. */
  colour: string;
  /** null means the body sits at the centre: it is the star. */
  orbit: { radius: number; periodSeconds: number; startAngle: number } | null;
}

export const system: BodySpec[] = [
  {
    id: 'viclab',
    name: 'vicLab',
    wave: 0,
    radius: 1.2,
    layers: 40,
    wedges: 18,
    colour: '#E3DBC8',
    orbit: null,
  },
  {
    id: 'leuven-airlines',
    name: 'Leuven Airlines',
    wave: 1,
    radius: 0.95,
    layers: 34,
    wedges: 16,
    colour: '#5F7A94',
    orbit: { radius: 2.8, periodSeconds: 80, startAngle: 0.9 },
  },
  {
    id: 'dotquest',
    name: 'DotQuest',
    wave: 1,
    radius: 0.6,
    layers: 22,
    wedges: 12,
    colour: '#94564A',
    orbit: { radius: 4.4, periodSeconds: 120, startAngle: 2.7 },
  },
  {
    id: 'nasa-space-apps',
    name: 'NASA Space Apps',
    wave: 1,
    radius: 0.7,
    layers: 26,
    wedges: 12,
    colour: '#7F8A70',
    orbit: { radius: 5.8, periodSeconds: 170, startAngle: 5.6 },
  },
];
