import { describe, expect, test } from 'vitest';
import { system } from '../data/system';
import { orbitPosition } from '../loop/state';
import { add, cross, distance, dot, length, scale, subtract, unit, type Vec3 } from '../loop/vec';
import { closeUp, FIELD_OF_VIEW, FLY_SPEED, flightTo, fly, overview, viewOf, type View } from './view';

const star = system.find((spec) => spec.orbit === null)!;
const planets = system.filter((spec) => spec.orbit !== null && !spec.moonOf);
const halfHeight = Math.tan((FIELD_OF_VIEW / 2) * (Math.PI / 180));

/** How far a ball reaches towards the edge of the picture. Above 1 it is cut off. */
function reach({ from, at }: View, wideness: number, centre: Vec3, radius: number) {
  const forward = unit(subtract(at, from));
  const right = unit(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);
  const toBall = subtract(centre, from);
  const seen = dot(toBall, forward) * halfHeight;
  return Math.max(
    (Math.abs(dot(toBall, right)) + radius) / (seen * wideness),
    (Math.abs(dot(toBall, up)) + radius) / seen,
  );
}
/** Positions all the way round an orbit. */
const allRound = (spec: (typeof system)[number]) =>
  Array.from({ length: 60 }, (_, i) => orbitPosition(spec, (i / 60) * spec.orbit!.periodSeconds));

// Width divided by height of the scene: a tall window, a phone, a laptop, and Explore mode.
describe.each([0.6, 0.9, 1.2, 1.5, 2.2])('in a scene that is %s times as wide as it is high', (wideness) => {
  test('the overview shows every planet, all the way round', () => {
    for (const spec of planets) {
      for (const position of allRound(spec)) {
        expect(reach(overview(wideness), wideness, position, spec.radius)).toBeLessThan(1);
      }
    }
  });

  test('a close-up shows the whole planet, with nothing in front of it that belongs to the star', () => {
    for (const spec of planets) {
      for (const position of allRound(spec)) {
        const view = closeUp(spec, position, wideness);
        expect(reach(view, wideness, position, spec.radius)).toBeLessThan(0.8);
        // And its moons, with some room around them for their names.
        for (const moon of system.filter((other) => other.moonOf === spec.id)) {
          for (const onRing of allRound(moon).filter((_, i) => i % 10 === 0)) {
            expect(reach(view, wideness, add(position, onRing), moon.radius)).toBeLessThan(0.9);
          }
        }
        // The point on the line from the camera to the planet that is closest to the star.
        const direction = unit(subtract(position, view.from));
        const along = Math.min(Math.max(dot(scale(view.from, -1), direction), 0), distance(view.from, position));
        expect(distance(add(view.from, scale(direction, along)), [0, 0, 0])).toBeGreaterThan(star.radius);
      }
    }
  });
});

describe('the way from one planet to the next', () => {
  const stops = [star, ...planets];
  // At a few different moments, because the planets can be anywhere around the star.
  const trips = stops.slice(1).flatMap((spec, i) => [0, 17, 31, 48, 77].map((time) => ({ from: stops[i], to: spec, time })));

  test.each(trips)('$from.name to $to.name at $time s goes outwards, around the star', ({ from, to, time }) => {
    const wideness = 1.2;
    const goal = flightTo(closeUp(to, orbitPosition(to, time), wideness));
    let now = flightTo(closeUp(from, orbitPosition(from, time), wideness));
    let ahead = now;
    let furthest = 0;
    const steps: number[] = [];
    for (let frame = 0; frame < 6 * 60; frame++) {
      const part = 1 - Math.exp(-FLY_SPEED / 60);
      ahead = fly(ahead, goal, part);
      const next = fly(now, ahead, part);
      steps.push(distance(viewOf(next).from, viewOf(now).from));
      now = next;
      expect(now.distance).toBeGreaterThanOrEqual(furthest - 1e-6); // never back inwards
      furthest = now.distance;
      expect(length(viewOf(now).from)).toBeGreaterThan(star.radius + 1);
    }
    const fastest = Math.max(...steps);
    expect(fastest).toBeLessThan(0.75); // it never jumps
    expect(steps[0]).toBeLessThan(0.25 * fastest); // and it starts slowly
    const end = viewOf(now);
    expect(distance(end.at, orbitPosition(to, time))).toBeLessThan(0.02);
    expect(distance(end.from, closeUp(to, orbitPosition(to, time), wideness).from)).toBeLessThan(0.05);
  });
});
