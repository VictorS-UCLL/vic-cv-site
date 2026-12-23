import { useFrame } from '@react-three/fiber';
import type { RefObject } from 'react';
import { Ray, Vector3, type Camera } from 'three';
import { system, type BodySpec } from '../data/system';
import { isLost } from '../loop/blackHole';
import { hasPieces } from '../loop/state';
import type { World } from '../loop/world';
import type { Region } from './CameraRig';

/** Room to keep between a name and the edge, in pixels. */
const MARGIN = 70;
/** Height of a name with its status under it, in pixels. */
const LABEL_HEIGHT = 46;
/** Height of the name alone. */
const LINE_HEIGHT = 20;

const point = new Vector3();
const below = new Vector3();
const other = new Vector3();
const sight = new Ray();

interface Props {
  world: World;
  buttons: RefObject<Record<string, HTMLButtonElement | null>>;
  /** The part of the picture that the names have to stay in. */
  region: RefObject<Region>;
}

/**
 * Keeps the name of each body under it. The names are real buttons in the page, so the keyboard
 * and screen readers can use them. This only moves them, without going through React.
 */
export function Labels({ world, buttons, region }: Props) {
  useFrame(({ camera, size }) => {
    const { left, top, width, height } = region.current;
    below.set(0, -1, 0).applyQuaternion(camera.quaternion); // what is down on the screen
    // The closest ones first. Where two names would run into each other, the other one makes way.
    const toCamera = ({ id }: BodySpec) => camera.position.distanceTo(other.set(...world.actual.bodies[id].position));
    const shown: { x: number; y: number; width: number }[] = [];
    for (const spec of [...system].sort((a, b) => toCamera(a) - toCamera(b))) {
      const button = buttons.current[spec.id];
      if (!button) continue;
      point.set(...world.actual.bodies[spec.id].position).addScaledVector(below, spec.radius * 1.12);
      const isCovered = isBehindAnother(world, spec, camera);
      point.project(camera); // now x and y run from -1 to 1 across the picture
      const spotX = ((point.x + 1) / 2) * size.width;
      const spotY = ((1 - point.y) / 2) * size.height;
      const x = clamp(spotX, left + MARGIN, left + width - MARGIN);
      const y = clamp(spotY, top, top + height - LABEL_HEIGHT);
      // Too far from its body, a name would seem to belong to something else.
      const isOutside = Math.hypot(x - spotX, y - spotY) > MARGIN / 2 || point.z > 1;
      const isTaken = shown.some(
        (name) => Math.abs(name.y - y) < LINE_HEIGHT && Math.abs(name.x - x) < (name.width + button.offsetWidth) / 2 - 12,
      );
      const lost = isLost(world, spec.id);
      const isAway = isCovered || isOutside || isTaken;
      button.toggleAttribute('data-away', isAway);
      button.toggleAttribute('data-lost', lost);
      if (!isAway && !lost) shown.push({ x, y, width: button.offsetWidth });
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
    if (id === spec.id || !hasPieces(world.actual.bodies[id])) return false;
    other.set(...world.actual.bodies[id].position);
    return (
      sight.distanceToPoint(other) < radius &&
      camera.position.distanceTo(other) < camera.position.distanceTo(point)
    );
  });
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
