import { useFrame } from '@react-three/fiber';
import { useRef, useState, type RefObject } from 'react';
import { Vector3 } from 'three';
import { system } from '../data/system';
import type { Vec3 } from '../loop/vec';
import type { World } from '../loop/world';
import { wantsLessMotion } from './motion';
import { closeUp, overview } from './view';

/** Higher turns the camera faster. */
const TURN_SPEED = 2.4;

interface Props {
  world: World;
  /** The body to look at, or null to see everything. */
  lookAt: string | null;
  /** Kept up to date with the position of the camera, for the buttons outside the canvas. */
  viewer: RefObject<Vec3>;
}

/** Turns the camera to the project you are reading about, and shakes it on impact. */
export function CameraRig({ world, lookAt, viewer }: Props) {
  const [calm] = useState(wantsLessMotion);
  const eased = useRef<{ from: Vector3; at: Vector3 }>(null);
  const goal = useRef({ from: new Vector3(), at: new Vector3() }).current;

  useFrame(({ camera, size }, elapsed) => {
    const wideness = size.width / size.height;
    // With reduced motion the camera never flies. It keeps showing everything.
    const spec = calm ? undefined : system.find(({ id }) => id === lookAt);
    const view = spec ? closeUp(spec, world.actual.bodies[spec.id].position, wideness) : overview(wideness);
    goal.from.set(...view.from);
    goal.at.set(...view.at);

    // Goes a part of the way that is left on every frame: quick at first, then settling down.
    // It follows a moving planet and copes with a change of plan halfway, without any timeline.
    eased.current ??= { from: goal.from.clone(), at: goal.at.clone() };
    const part = calm ? 1 : 1 - Math.exp(-TURN_SPEED * Math.min(elapsed, 0.1));
    const { from, at } = eased.current;
    from.lerp(goal.from, part);
    at.lerp(goal.at, part);

    camera.position.copy(from);
    camera.lookAt(at);

    const { shock, time } = world.actual;
    const age = time - shock.at;
    if (!calm && age < 1) {
      const strength = shock.strength * (from.distanceTo(at) / 13) * Math.exp(-age * 8);
      camera.position.x += Math.sin(age * 70) * strength;
      camera.position.y += Math.cos(age * 55) * strength;
    }
    camera.updateMatrixWorld(); // the labels need the new position in this same frame
    viewer.current = [camera.position.x, camera.position.y, camera.position.z];
  });
  return null;
}
