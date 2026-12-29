import { Vector3, Vector4 } from 'three';
import { describe, expect, test } from 'vitest';
import { system, type BodySpec } from '../data/system';
import { homeOf } from '../loop/state';
import { add, scale } from '../loop/vec';
import { createWorld, step, type World } from '../loop/world';
import { ballsBefore, familyOf, lightFor, MOST_OTHERS, needsShadows, SUN_DIRECTION } from './sun';
import { axisOf, RINGS } from './surface';

const planets = system.filter(({ orbit, moonOf }) => orbit && !moonOf);
const star = system.find(({ orbit }) => !orbit)!;

/** A world after the first repairs, with everything where it is after so many seconds. */
function worldAfter(seconds: number) {
  const world = createWorld(system);
  for (let i = 0; i < 20; i++) step(world, 0.05);
  world.actual.time = seconds;
  for (const spec of system) world.actual.bodies[spec.id].position = homeOf(spec, world.actual);
  return world;
}

describe.each(planets)('the light of $name', (planet) => {
  // Eight places on its way round.
  const worlds = Array.from({ length: 8 }, (_, i) => worldAfter((i / 8) * planet.orbit!.periodSeconds));

  test('comes from the side of the star, so shadows fall on the other side', () => {
    for (const { actual } of worlds) {
      const light = lightFor(planet, actual, new Vector3());
      const [x, , z] = actual.bodies[planet.id].position;
      const toStar = new Vector3(-x, 0, -z).normalize();
      expect(new Vector3(light.x, 0, light.z).normalize().dot(toStar)).toBeCloseTo(1);
      expect(light.length()).toBeCloseTo(1);
    }
  });

  test('is the same for its moons', () => {
    for (const { actual } of worlds) {
      const light = lightFor(planet, actual, new Vector3());
      for (const one of familyOf(planet)) expect(lightFor(one, actual, new Vector3()).distanceTo(light)).toBeCloseTo(0);
    }
  });
});

test('the light of Saturn stands low enough for a shadow that reaches the rings', () => {
  const saturn = planets.find(({ rings }) => rings)!;
  for (let i = 0; i < 8; i++) {
    const { actual } = worldAfter((i / 8) * saturn.orbit!.periodSeconds);
    const overTheRings = Math.abs(lightFor(saturn, actual, new Vector3()).dot(axisOf(saturn.surface)));
    expect(1 / overTheRings).toBeGreaterThan(RINGS.from);
  }
});

test('the star has no side of the star, so its light never moves', () => {
  expect(lightFor(star, worldAfter(50).actual, new Vector3()).equals(SUN_DIRECTION)).toBe(true);
});

describe('who throws a shadow on whom', () => {
  const whole = planets.find(({ printed }) => !printed)!;
  const [moon] = familyOf(whole).filter(({ moonOf }) => moonOf);
  const before = (spec: BodySpec, world: World) => {
    const balls = Array.from({ length: MOST_OTHERS }, () => new Vector4());
    const count = ballsBefore(spec, familyOf(spec), lightFor(spec, world.actual, new Vector3()), world, balls);
    return balls.slice(0, count).map(({ w }) => w);
  };
  /** Puts the first moon this far from its planet, straight towards the light or away from it. */
  const withMoonAt = (away: number) => {
    const world = worldAfter(10);
    const light = lightFor(whole, world.actual, new Vector3());
    const { position } = world.actual.bodies[whole.id];
    world.actual.bodies[moon.id].position = add(position, scale(light.toArray(), away));
    return world;
  };

  test('a moon between its planet and the light throws one on the planet', () => {
    expect(before(whole, withMoonAt(2))).toContain(moon.radius);
    expect(before(moon, withMoonAt(2))).not.toContain(whole.radius);
  });

  test('a moon behind its planet is in the shadow of the planet', () => {
    expect(before(moon, withMoonAt(-2))).toContain(whole.radius);
    expect(before(whole, withMoonAt(-2))).not.toContain(moon.radius);
  });

  test('something broken is no ball, so its shadow has to be drawn', () => {
    const world = withMoonAt(-2);
    expect(needsShadows(whole, world)).toBe(false);
    world.statuses = { ...world.statuses, [whole.id]: 'OutOfSync' };
    expect(needsShadows(whole, world)).toBe(true);
    expect(before(moon, world)).not.toContain(whole.radius);
  });

  test('a planet that is still being printed always needs them', () => {
    const unfinished = planets.find(({ printed }) => printed)!;
    expect(needsShadows(unfinished, worldAfter(10))).toBe(true);
  });
});
