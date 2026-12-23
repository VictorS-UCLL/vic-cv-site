import { describe, expect, test } from 'vitest';
import { system } from './system';

/** The moons around the planet that looks like this, from the inside out. */
const around = (surface: string) => {
  const planet = system.find((spec) => spec.surface === surface && !spec.moonOf)!;
  return system.filter((spec) => spec.moonOf === planet.id).map((moon) => ({ ...moon, comparedToPlanet: moon.radius / planet.radius }));
};
const names = (surface: string) => around(surface).map((moon) => moon.surface);

describe('the real moons', () => {
  test('go around their own planet, in the real order', () => {
    expect(names('earth').at(-1)).toBe('moon');
    expect(names('mars').slice(0, 2)).toEqual(['phobos', 'deimos']);
    expect(names('jupiter')).toEqual(['io', 'europa', 'ganymede', 'callisto']);
    expect(names('saturn')).toEqual(['rhea', 'titan', 'iapetus']);
    expect(names('neptune')).toEqual(['proteus', 'triton']);
    expect(names('pluto')).toEqual(['charon', 'styx', 'nix', 'kerberos', 'hydra']);
  });

  test('have the real order of size', () => {
    const size = Object.fromEntries(system.filter((spec) => spec.moonOf).map((moon) => [moon.surface, moon.radius]));
    const real = ['ganymede', 'titan', 'callisto', 'io', 'europa', 'triton', 'proteus', 'hydra', 'nix', 'phobos', 'deimos', 'styx'];
    expect(real.toSorted((a, b) => size[b] - size[a])).toEqual(real);
  });

  test('that are big enough have their real size next to their planet', () => {
    expect(around('earth').at(-1)!.comparedToPlanet).toBeCloseTo(0.273, 2);
    expect(around('pluto')[0].comparedToPlanet).toBeCloseTo(0.51, 2);
  });

  test('all go the same way, except Triton', () => {
    const backwards = system.filter((spec) => spec.orbit && spec.orbit.periodSeconds < 0);
    expect(backwards.map((spec) => spec.surface)).toEqual(['triton']);
  });
});

test('no random moon looks like one that belongs to another planet in the scene', () => {
  const notRandom = ['moon', 'phobos', 'deimos', 'io', 'europa', 'ganymede', 'callisto', 'titan', 'triton', 'charon'];
  for (const surface of notRandom) expect(system.filter((spec) => spec.surface === surface)).toHaveLength(1);
});
