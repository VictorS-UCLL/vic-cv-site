import { Vector3 } from 'three';

/** Where the main light stands. It is the sun of this scene: the star is red, and far too weak. */
export const SUN: [number, number, number] = [-21, 16.5, 9.9];
export const SUN_DIRECTION = new Vector3(...SUN).normalize();
