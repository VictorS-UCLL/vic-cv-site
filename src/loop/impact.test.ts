import { describe, expect, test } from 'vitest';
import { system } from '../data/system';
import { launchMeteor, meteorPosition } from './impact';
import type { Chunk } from './state';
import { add, cross, distance, dot, length, scale, subtract, unit, type Vec3 } from './vec';
import { createWorld, step, type World } from './world';

const planet = system.find((spec) => spec.id === 'leuven-airlines')!;
const R = planet.radius;

/** Launches a meteor and runs until `done`. */
function fly(spot: Vec3, heading: Vec3, done: (world: World) => boolean) {
  const world = createWorld(system);
  launchMeteor(world, planet.id, spot, heading);
  const meteor = world.actual.meteors[0];
  for (let i = 0; !done(world); i++) {
    if (i > 5000) throw new Error('never happened');
    step(world, 1 / 240);
  }
  return { world, meteor, body: world.actual.bodies[planet.id], shapes: world.shapes[planet.id] };
}
const isGone = (world: World) => world.actual.bodies[planet.id].placedAt.every((placedAt) => placedAt === null);
/** The average velocity of all debris, where a big chunk counts for more. */
function averageVelocity(debris: Chunk[]): Vec3 {
  const pieces = debris.reduce((sum, chunk) => sum + chunk.pieces.length, 0);
  return scale(debris.reduce<Vec3>((sum, chunk) => add(sum, scale(chunk.velocity, chunk.pieces.length)), [0, 0, 0]), 1 / pieces);
}

test('the meteor goes in exactly where you clicked', () => {
  const spot = scale(unit([0.4, 0.7, 0.6]), R);
  const { world, meteor, body } = fly(spot, [-0.2, -0.5, -1], ({ actual }) => actual.meteors[0].travelled >= 0);
  // It can be at most one small step past the spot.
  expect(distance(meteorPosition(world, meteor), add(body.position, spot))).toBeLessThan(0.08);
});

describe('the tunnel', () => {
  // Stop when the meteor comes out, just before the planet bursts.
  const throughTheMiddle = fly([0, R, 0], [0.3, -1, 0], ({ actual }) => actual.meteors[0].travelled > actual.meteors[0].exit);
  const nearTheEdge = fly([R, 0, 0], [-0.35, -1, 0], ({ actual }) => actual.meteors[0].travelled > actual.meteors[0].exit);
  const holeOf = ({ body, shapes }: typeof nearTheEdge) => shapes.filter((_, i) => body.placedAt[i] === null);

  test.each([
    ['through the middle', throughTheMiddle],
    ['near the edge', nearTheEdge],
  ])('follows the path of the meteor: %s', (_name, shot) => {
    const { spot, heading } = shot.meteor;
    const hole = holeOf(shot);
    expect(hole.length).toBeGreaterThan(10);
    expect(hole.length).toBeLessThan(0.4 * shot.shapes.length); // the rest is still standing
    for (const { centre } of hole) {
      const depth = dot(subtract(centre, spot), heading);
      expect(distance(centre, add(spot, scale(heading, depth)))).toBeLessThan(0.31);
    }
  });

  test('is longer through the middle than near the edge', () => {
    expect(throughTheMiddle.meteor.exit).toBeGreaterThan(nearTheEdge.meteor.exit * 2);
    expect(holeOf(throughTheMiddle).length).toBeGreaterThan(holeOf(nearTheEdge).length);
  });
});

describe('the burst', () => {
  test.each<[string, Vec3, Vec3]>([
    ['the top', [0, R, 0], [0.2, -1, 0.1]],
    ['the edge', [R, 0, 0], [-0.35, -1, 0]],
    ['below', [0, -R, 0], [0, 1, 0]],
  ])('leaves nothing standing after a hit on %s', (_name, spot, heading) => {
    const { body, shapes } = fly(spot, heading, isGone);
    const loose = body.debris.flatMap((chunk) => chunk.pieces);
    expect(new Set(loose).size).toBe(loose.length); // no piece is in two chunks
    expect(loose.length).toBeGreaterThan(shapes.length * 0.95);
  });

  test('pushes the whole cloud along the path of the meteor', () => {
    const { body, meteor } = fly([0, 0, R], [0, 0, -1], isGone);
    expect(dot(averageVelocity(body.debris), meteor.heading)).toBeGreaterThan(0.4);
  });

  test('makes the cloud spin after a hit off the centre, but not after one through it', () => {
    const spin = ({ body }: ReturnType<typeof fly>, axis: Vec3) => {
      const drift = averageVelocity(body.debris);
      return body.debris.reduce(
        (sum, chunk) => sum + chunk.pieces.length * dot(cross(chunk.centre, subtract(chunk.velocity, drift)), axis),
        0,
      );
    };
    const edge = fly([R, 0, 0], [-0.35, -1, 0], isGone);
    const axis = unit(cross(edge.meteor.spot, edge.meteor.heading));
    const middle = fly([0, R, 0], [0, -1, 0], isGone);
    expect(spin(edge, axis)).toBeGreaterThan(100);
    expect(spin(edge, axis)).toBeGreaterThan(Math.abs(spin(middle, axis)) * 3);
  });

  test('sends chunks near the impact and small chunks away fastest', () => {
    const spot: Vec3 = [0, R, 0];
    const { body } = fly(spot, [0, -1, 0], isGone);
    const average = (chunks: Chunk[]) => chunks.reduce((sum, chunk) => sum + length(chunk.velocity), 0) / chunks.length;

    // What splashed out of the entrance is the fastest of all.
    const splash = body.debris.filter((chunk) => distance(chunk.centre, spot) < 0.3 && chunk.age > 0.1);
    expect(splash.length).toBeGreaterThan(0);
    expect(average(splash)).toBeGreaterThan(average(body.debris));

    // The rest came loose just now, in the burst.
    const loose = body.debris.filter((chunk) => chunk.age < 0.01);
    const half = Math.floor(loose.length / 2);
    const near = loose.toSorted((a, b) => distance(a.centre, spot) - distance(b.centre, spot));
    expect(average(near.slice(0, half))).toBeGreaterThan(average(near.slice(half)));
    const small = loose.toSorted((a, b) => a.pieces.length - b.pieces.length);
    expect(average(small.slice(0, half))).toBeGreaterThan(average(small.slice(half)));
  });
});
