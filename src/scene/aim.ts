// Decides how a meteor comes in. Kept apart from the drawing code so it can be tested.

import { add, cross, dot, length, scale, subtract, unit, type Vec3 } from '../loop/vec';

/**
 * The direction of a meteor that goes in at `spot`.
 *
 * It flies away from the viewer, the way you look, but never exactly: then you would only see a
 * dot. A click near the middle brings it in from the upper right. The closer the click is to an
 * edge, the more it comes in from that side, so it cuts through the edge instead of the middle.
 * `view` is the direction from the camera to the body, `spot` is measured from its centre.
 */
export function aimMeteor(view: Vec3, spot: Vec3, radius: number): Vec3 {
  const forward = unit(view);
  const right = unit(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);

  const sideways = subtract(spot, scale(forward, dot(spot, forward))); // the spot as you see it
  const fromCentre = Math.min(length(sideways) / radius, 1);
  const upperRight = scale(add(scale(right, 0.28), scale(up, 0.3)), 1 - fromCentre);
  const from = add(scale(sideways, 0.45 / radius), upperRight);
  return unit(subtract(forward, from));
}

/** For the buttons, which have no clicked spot: a random one on the side you can see. */
export function randomSpot(view: Vec3, radius: number): Vec3 {
  const forward = unit(view);
  const right = unit(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);

  const angle = Math.random() * 2 * Math.PI;
  const out = Math.sqrt(Math.random()) * 0.8; // the square root spreads the spots evenly
  const sideways = add(scale(right, Math.cos(angle) * out), scale(up, Math.sin(angle) * out));
  return scale(subtract(sideways, scale(forward, Math.sqrt(1 - out ** 2))), radius);
}
