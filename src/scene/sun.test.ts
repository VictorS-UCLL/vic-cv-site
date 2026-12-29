import { Vector3 } from 'three';
import { describe, expect, test } from 'vitest';
import { system } from '../data/system';
import { createActualState, orbitPosition } from '../loop/state';
import { lightFor, SUN_DIRECTION } from './sun';
import { axisOf, RINGS } from './surface';

const saturn = system.find(({ rings }) => rings)!;
const { bodies } = createActualState(system);

describe.each([0, 1, 2, 3, 4, 5, 6, 7])('with Saturn %s eighths of the way round', (eighths) => {
  const at = orbitPosition(saturn, (eighths / 8) * saturn.orbit!.periodSeconds);
  const there = { ...bodies, [saturn.id]: { ...bodies[saturn.id], position: at } };
  const light = lightFor(saturn, there, new Vector3());

  test('its light comes from the side of the star, so the shadow falls on the other side', () => {
    const toStar = new Vector3(-at[0], 0, -at[2]).normalize();
    const sideways = new Vector3(light.x, 0, light.z).normalize();
    expect(sideways.dot(toStar)).toBeCloseTo(1);
    expect(light.y).toBeGreaterThan(0);
  });

  test('the shadow is long enough to reach the rings', () => {
    const overTheRings = Math.abs(light.dot(axisOf(saturn.surface))); // the sine of how high the light stands
    expect(1 / overTheRings).toBeGreaterThan(RINGS.from);
  });

  test('its moons are lit from the same side', () => {
    for (const moon of system.filter(({ moonOf }) => moonOf === saturn.id)) {
      expect(lightFor(moon, there, new Vector3()).distanceTo(light)).toBeCloseTo(0);
    }
  });
});

test('all other bodies keep the light that never moves', () => {
  for (const spec of system.filter(({ id, moonOf }) => id !== saturn.id && moonOf !== saturn.id)) {
    expect(lightFor(spec, bodies, new Vector3()).equals(SUN_DIRECTION)).toBe(true);
  }
});
