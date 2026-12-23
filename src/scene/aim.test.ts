import { expect, test } from 'vitest';
import { distance, dot, length, scale, unit, type Vec3 } from '../loop/vec';
import { aimMeteor, randomSpot } from './aim';

const view: Vec3 = [0.3, -0.5, -1];

test('a meteor always flies into the body, wherever you click', () => {
  for (let i = 0; i < 500; i++) {
    const spot = randomSpot(view, 2);
    expect(length(spot)).toBeCloseTo(2);
    expect(dot(spot, unit(view))).toBeLessThan(0); // on the side you can see
    expect(dot(unit(spot), aimMeteor(view, spot, 2))).toBeLessThan(-0.2);
  }
});

test('a click near the edge gives a shorter way through than a click in the middle', () => {
  const wayThrough = (spot: Vec3) => -2 * dot(spot, aimMeteor([0, 0, -1], spot, 1));
  expect(wayThrough([0, 0, 1])).toBeGreaterThan(1.7);
  expect(wayThrough([0.98, 0, 0.199])).toBeLessThan(1.3);
});

test('a meteor never flies exactly along your line of sight', () => {
  const heading = aimMeteor([0, 0, -1], [0, 0, 1], 1);
  expect(distance(heading, scale([0, 0, -1], 1))).toBeGreaterThan(0.2);
});
