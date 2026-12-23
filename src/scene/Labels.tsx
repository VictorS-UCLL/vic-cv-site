import { useFrame } from '@react-three/fiber';
import type { RefObject } from 'react';
import { Ray, Vector3, type Camera } from 'three';
import { system, type BodySpec } from '../data/system';
import type { World } from '../loop/world';

/** Room to keep between a name and the edge, in pixels. */
const MARGIN = 70;
/** Height of a name with its status under it, in pixels. */
const LABEL_HEIGHT = 46;

const point = new Vector3();
const below = new Vector3();
const other = new Vector3();
const sight = new Ray();

interface Props {
  world: World;
  buttons: RefObject<Record<string, HTMLButtonElement | null>>;
}

/**
 * Keeps the name of each body under it. The names are real buttons in the page, so the keyboard
 * and screen readers can use them. This only moves them, without going through React.
 */
export function Labels({ world, buttons }: Props) {
  useFrame(({ camera, size }) => {
    below.set(0, -1, 0).applyQuaternion(camera.quaternion); // what is down on the screen
    for (const spec of system) {
      const button = buttons.current[spec.id];
      if (!button) continue;
      point.set(...world.actual.bodies[spec.id].position).addScaledVector(below, spec.radius * 1.12);
      const isCovered = isBehindAnother(world, spec, camera);
      point.project(camera); // now x and y run from -1 to 1 across the picture
      const isOutside = Math.abs(point.x) > 1 || Math.abs(point.y) > 1 || point.z > 1;
      button.toggleAttribute('data-away', isCovered || isOutside);

      const x = clamp(((point.x + 1) / 2) * size.width, MARGIN, size.width - MARGIN);
      const y = clamp(((1 - point.y) / 2) * size.height, 0, size.height - LABEL_HEIGHT);
      button.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translateX(-50%)`;
    }
  });
  return null;
}

/** Is there another body between the camera and the name? Then the name would seem to belong to it. */
function isBehindAnother(world: World, spec: BodySpec, camera: Camera): boolean {
  sight.origin.copy(camera.position);
  sight.lookAt(point);
  return system.some(({ id, radius }) => {
    if (id === spec.id) return false;
    other.set(...world.actual.bodies[id].position);
    return (
      sight.distanceToPoint(other) < radius &&
      camera.position.distanceTo(other) < camera.position.distanceTo(point)
    );
  });
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
