import { useFrame } from '@react-three/fiber';
import { useRef, useState, type RefObject } from 'react';
import { PerspectiveCamera, type Camera } from 'three';
import { system } from '../data/system';
import { distance } from '../loop/vec';
import type { World } from '../loop/world';
import { wantsLessMotion } from './motion';
import { closeUp, FLY_SPEED, flightTo, fly, overview, viewOf, type Flight } from './view';

/** How fast it fills the window when Explore mode opens, and lets go of it again. */
const GROW_SPEED = 2.4;

/** A part of the canvas, in pixels. */
export interface Region {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface Props {
  world: World;
  /** The empty element on the page that the planets have to fit in. The sky goes beyond it. */
  frame: RefObject<HTMLElement | null>;
  /** Kept up to date with where that is, while it grows to fill the window and back. */
  region: RefObject<Region>;
  /** The body to look at, or null to see everything. */
  lookAt: string | null;
  /** The camera itself, for the buttons outside the canvas. */
  viewer: RefObject<Camera | null>;
}

/** Turns the camera to the project you are reading about, and shakes it on impact. */
export function CameraRig({ world, frame, region, lookAt, viewer }: Props) {
  const [calm] = useState(wantsLessMotion);
  /** Where the camera is, and a point ahead of it that it follows. */
  const flight = useRef<{ now: Flight; ahead: Flight }>(null);

  useFrame(({ camera, size }, elapsed) => {
    if (!frame.current || !(camera instanceof PerspectiveCamera)) return;
    const partOf = (speed: number) => (calm ? 1 : 1 - Math.exp(-speed * Math.min(elapsed, 0.1)));
    const part = partOf(GROW_SPEED);

    const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = frame.current;
    const isFirst = flight.current === null;
    const now = region.current;
    now.left += (offsetLeft - now.left) * (isFirst ? 1 : part);
    now.top += (offsetTop - now.top) * (isFirst ? 1 : part);
    now.width += (offsetWidth - now.width) * (isFirst ? 1 : part);
    now.height += (offsetHeight - now.height) * (isFirst ? 1 : part);
    // The camera photographs the region. The canvas shows what is around it as well.
    const wideness = now.width / now.height;
    camera.aspect = wideness;
    camera.setViewOffset(now.width, now.height, -now.left, -now.top, size.width, size.height);

    const spec = system.find(({ id }) => id === lookAt);
    const goal = flightTo(spec ? closeUp(spec, world.actual.bodies[spec.id].position, wideness) : overview(wideness));

    // Goes a part of the way that is left on every frame. It follows a moving planet and copes with a
    // change of plan halfway, without any timeline. That alone would start with a jerk. So a point
    // ahead does that, and the camera follows the point in the same way: then it also starts slowly.
    const { now: here, ahead } = flight.current ?? { now: goal, ahead: goal };
    const next = fly(ahead, goal, partOf(FLY_SPEED));
    flight.current = { ahead: next, now: fly(here, next, partOf(FLY_SPEED)) };
    const { from, at } = viewOf(flight.current.now);

    camera.position.set(...from);
    camera.lookAt(...at);

    const { shock, time } = world.actual;
    const age = time - shock.at;
    if (!calm && age < 1) {
      const strength = shock.strength * (distance(from, at) / 13) * Math.exp(-age * 8);
      camera.position.x += Math.sin(age * 70) * strength;
      camera.position.y += Math.cos(age * 55) * strength;
    }
    camera.updateMatrixWorld(); // the labels need the new position in this same frame
    viewer.current = camera;
  });
  return null;
}
