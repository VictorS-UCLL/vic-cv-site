import { useFrame } from '@react-three/fiber';
import { useRef, useState, type RefObject } from 'react';
import { PerspectiveCamera, type Camera } from 'three';
import { system } from '../data/system';
import { distance } from '../loop/vec';
import type { World } from '../loop/world';
import { wantsLessMotion } from './motion';
import { closeUp, frontRow, flightTo, fly, overview, viewOf, type Flight } from './view';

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
  /** The world is ending, and that is best seen from the front row. */
  isOutage: boolean;
  /** The camera itself, for the buttons outside the canvas. */
  viewer: RefObject<Camera | null>;
}

/** Turns the camera to the project you are reading about, and shakes it on impact. */
export function CameraRig({ world, frame, region, lookAt, isOutage, viewer }: Props) {
  const [calm] = useState(wantsLessMotion);
  /** Where the camera is, and a point ahead of it that it follows. */
  const flight = useRef<{ now: Flight; ahead: Flight }>(null);

  useFrame(({ camera, size }, elapsed) => {
    if (!frame.current || !(camera instanceof PerspectiveCamera)) return;
    const seconds = calm ? Infinity : Math.min(elapsed, 0.1); // for less motion it is there at once
    const part = 1 - Math.exp(-GROW_SPEED * seconds);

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
    const all = isOutage && !calm ? frontRow(wideness) : overview(wideness);
    const goal = flightTo(spec ? closeUp(spec, world.actual.bodies[spec.id].position, wideness) : all);

    // Goes a part of the way that is left on every frame. It follows a moving planet and copes with a
    // change of plan halfway, without any timeline. That alone would start with a jerk. So a point
    // ahead does that, and the camera follows the point in the same way: then it also starts slowly.
    const { now: here, ahead } = flight.current ?? { now: goal, ahead: goal };
    // For less motion there is no way in between: it cuts to the planet, like a film.
    const next = calm ? goal : fly(ahead, goal, seconds);
    flight.current = { ahead: next, now: calm ? goal : fly(here, next, seconds) };
    const { from, at } = viewOf(flight.current.now);

    camera.position.set(...from);
    camera.lookAt(...at);

    const { chaos, shock, supernova, time } = world.actual;
    const age = time - shock.at;
    // It rumbles more and more before the star goes, and shakes after every blow.
    let strength = supernova ? 0.05 * supernova.progress ** 2 : 0;
    if (chaos && chaos.left > 0) strength = 0.0005 * distance(from, at); // the same on the screen, near or far
    if (age < 1) strength += shock.strength * (distance(from, at) / 13) * Math.exp(-age * 8);
    if (!calm && strength > 0) {
      camera.position.x += Math.sin(time * 70) * strength;
      camera.position.y += Math.cos(time * 55) * strength;
    }
    camera.updateMatrixWorld(); // the labels need the new position in this same frame
    viewer.current = camera;
  });
  return null;
}
