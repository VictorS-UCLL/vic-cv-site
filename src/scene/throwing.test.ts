import { PerspectiveCamera } from 'three';
import { describe, expect, test } from 'vitest';
import type { Vec3 } from '../loop/vec';
import { distanceOutOfSight, Hand, isHard } from './throwing';
import { FIELD_OF_VIEW, overview } from './view';

describe('how hard a throw is', () => {
  const swipe = (pixels: number, wait = 0) => {
    const hand = new Hand();
    for (let i = 0; i <= 10; i++) hand.moved((pixels / 10) * i, 0, [i, 0, 0], i * 8);
    return hand.speed(80 + wait);
  };
  const screen = { width: 1600, height: 900 };

  test('a quick swipe is hard, a slow drag is not', () => {
    expect(isHard(swipe(160)!.pixels, screen)).toBe(true); // 160 pixels in 0.08 seconds
    expect(isHard(swipe(20)!.pixels, screen)).toBe(false);
  });

  test('it is not a throw when you wait before letting go', () => {
    expect(swipe(160, 200)).toBeNull();
  });

  test('on a small screen a shorter swipe is enough', () => {
    const { pixels } = swipe(50)!;
    expect(isHard(pixels, screen)).toBe(false);
    expect(isHard(pixels, { width: 390, height: 844 })).toBe(true);
  });
});

test('a planet is only out of sight once all of it has left the screen, whichever way it flies', () => {
  for (const wideness of [0.5, 1, 1.8]) {
    const camera = new PerspectiveCamera(FIELD_OF_VIEW, wideness);
    const { from, at } = overview(wideness);
    camera.position.set(...from);
    camera.lookAt(...at);
    camera.updateMatrixWorld();
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * 2 * Math.PI;
      const way: Vec3 = [Math.cos(angle), 0, Math.sin(angle)];
      const far = distanceOutOfSight([2, 0, 1], way, 0.7, camera);
      expect(far).toBeGreaterThan(5);
      expect(far).toBeLessThan(82);
      // Every point on the edge of the planet is off the screen, or behind the camera.
      for (let side = 0; side < 8; side++) {
        const [a, b] = [Math.cos((side / 4) * Math.PI) * 0.7, Math.sin((side / 4) * Math.PI) * 0.7];
        const edge = camera.position.clone().set(2 + way[0] * far + a, b, 1 + way[2] * far);
        const behind = edge.clone().applyMatrix4(camera.matrixWorldInverse).z > 0;
        edge.project(camera);
        expect(behind || Math.abs(edge.x) > 1 || Math.abs(edge.y) > 1).toBe(true);
      }
    }
  }
});
