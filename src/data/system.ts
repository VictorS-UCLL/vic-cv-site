// DESIRED STATE. This file plays the role Git plays for Argo CD: it says what should exist.
// Nothing in the running scene may change it. To add a body, add an entry.

export interface BodySpec {
  id: string;
  name: string;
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
    radius: 1.1,
    layers: 26,
    wedges: 16,
    colour: '#E3DBC8',
    orbit: null,
  },
  {
    id: 'leuven-airlines',
    name: 'Leuven Airlines',
    radius: 1,
    layers: 24,
    wedges: 16,
    colour: '#5F7A94',
    orbit: { radius: 3.4, periodSeconds: 90, startAngle: 0.9 },
  },
];
