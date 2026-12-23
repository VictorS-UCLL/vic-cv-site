import { expect, test } from 'vitest';
import { cv } from './cv';
import { system } from './system';

test('the projects on the page go outwards from the star, like the planets', () => {
  const bodies = system.filter((spec) => !spec.moonOf);
  const distances = bodies.map((spec) => spec.orbit?.radius ?? 0);
  expect(distances).toEqual(distances.toSorted((a, b) => a - b));
  expect(cv.projects.map((project) => project.bodyId)).toEqual(bodies.map((spec) => spec.id));
});
