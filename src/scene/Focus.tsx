import { useFrame } from '@react-three/fiber';
import { useRef, type RefObject } from 'react';
import { Vector3 } from 'three';
import { moonReach, system } from '../data/system';
import type { World } from '../loop/world';
import { inTheWay, type Circle } from './inTheWay';

/** How much each body has faded away: 0 is all there, 1 is gone. */
export type Faded = Record<string, number>;

/** Higher fades faster. */
const FADE_SPEED = 6;
const spot = new Vector3();
const edge = new Vector3();

/**
 * While you look at one planet, others come by. A planet that gets between its moons fades away,
 * with its own moons, and comes back when there is room again. The star always stays, but not every
 * moon of it.
 */
export function Focus({ world, lookAt, faded }: { world: World; lookAt: string | null; faded: RefObject<Faded> }) {
  const gone = useRef(new Set<string>());

  useFrame(({ camera, size }, elapsed) => {
    const circle = (id: string, radius: number): Circle => {
      spot.set(...world.actual.bodies[id].position);
      edge.set(0, radius, 0).applyQuaternion(camera.quaternion).add(spot).project(camera);
      spot.project(camera); // now x and y run from -1 to 1 across the picture
      const y = ((1 - spot.y) / 2) * size.height;
      return { id, x: ((spot.x + 1) / 2) * size.width, y, radius: Math.abs(y - ((1 - edge.y) / 2) * size.height) };
    };

    const star = system.find((spec) => spec.orbit === null)!;
    // During an outage everything falls into the black hole, and that is worth seeing.
    if (lookAt && !world.actual.blackHole) {
      const planets = system.filter((spec) => spec.orbit && !spec.moonOf && spec.id !== lookAt);
      const moonsOfStar = system.filter((spec) => spec.moonOf === star.id && lookAt !== star.id);
      const others = [
        ...planets.map((spec) => circle(spec.id, moonReach(spec.id))),
        ...moonsOfStar.map((spec) => circle(spec.id, spec.radius)),
      ];
      gone.current = inTheWay(circle(lookAt, moonReach(lookAt)), others, gone.current);
    } else {
      gone.current.clear();
    }

    const part = 1 - Math.exp(-FADE_SPEED * Math.min(elapsed, 0.1));
    for (const { id, moonOf } of system) {
      const goal = gone.current.has(id) || (moonOf && gone.current.has(moonOf)) ? 1 : 0;
      const now = faded.current[id] ?? 0;
      faded.current[id] = Math.abs(goal - now) < 0.01 ? goal : now + (goal - now) * part;
    }
  });
  return null;
}
