// How a throw looks from your side of the screen. What happens next is up to src/loop/drift.ts.

import { Vector3, type Camera } from 'three';
import { add, scale, type Vec3 } from '../loop/vec';

const point = new Vector3();

/** Fast enough to cross the whole screen within a second is hard enough to lose a planet. */
export const isHard = (pixelsPerSecond: number, screen: { width: number; height: number }) =>
  pixelsPerSecond > Math.min(screen.width, screen.height);

/** How far a planet has to fly in a direction before you can no longer see any of it. */
export function distanceOutOfSight(from: Vec3, way: Vec3, radius: number, camera: Camera): number {
  let far = 0;
  const isVisible = () => {
    point.set(...add(from, scale(way, far))).project(camera); // the screen runs from -1 to 1
    return Math.abs(point.x) < 1 && Math.abs(point.y) < 1 && point.z < 1;
  };
  while (isVisible() && far < 110) far += 0.5;
  // Its middle is off the screen now. A bit further, and so is the rest.
  return far + 3 * radius;
}

/**
 * Remembers where the hand was in the last moments, to know how fast it moves when it lets go.
 * The times are those of the events themselves: a busy page gets to them a bit late.
 */
export class Hand {
  private trail: { time: number; x: number; y: number; at: Vec3 }[] = [];

  moved(x: number, y: number, at: Vec3, time: number): void {
    this.trail.push({ time, x, y, at });
    this.trail = this.trail.filter((spot) => time - spot.time < 100);
  }

  /** Speed on the screen in pixels per second, and in the scene. Null when it stood still. */
  speed(time: number): { pixels: number; velocity: Vec3 } | null {
    const recent = this.trail.filter((spot) => time - spot.time < 100);
    if (recent.length < 2) return null;
    const [first, last] = [recent[0], recent[recent.length - 1]];
    // Counted until now and not until the last move, so waiting before you let go makes it slower.
    const seconds = Math.max(time - first.time, 1) / 1000;
    return {
      pixels: Math.hypot(last.x - first.x, last.y - first.y) / seconds,
      velocity: scale([last.at[0] - first.at[0], 0, last.at[2] - first.at[2]], 1 / seconds),
    };
  }
}
