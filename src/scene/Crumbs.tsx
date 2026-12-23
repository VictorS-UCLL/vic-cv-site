import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { BufferAttribute, BufferGeometry, Color, type Points } from 'three';
import { system } from '../data/system';
import { randomDirection, scale } from '../loop/vec';
import type { World } from '../loop/world';

const CRUMBS_PER_CHUNK = 14;
/** More than this many are not drawn. Only a very busy scene gets there. */
const MAX_CRUMBS = 6000;

/**
 * The fine crumbs that come off when plastic breaks: a small cloud around every flying chunk,
 * spreading as the chunk gets older. They follow from the chunks, so they need no state.
 */
export function Crumbs({ world }: { world: World }) {
  const points = useRef<Points>(null);
  const colours = useMemo(() => Object.fromEntries(system.map((spec) => [spec.id, new Color(spec.colour)])), []);
  /** Where each crumb drifts to. Most stay close to their chunk, a few get far. */
  const directions = useMemo(
    () => Array.from({ length: 997 }, () => scale(randomDirection(), 0.15 + Math.random() ** 2)),
    [],
  );
  const geometry = useMemo(() => {
    const empty = () => new BufferAttribute(new Float32Array(MAX_CRUMBS * 3), 3);
    return new BufferGeometry().setAttribute('position', empty()).setAttribute('color', empty());
  }, []);

  useFrame(() => {
    if (!points.current) return;
    const { position, color } = geometry.attributes;
    let count = 0;
    for (const spec of system) {
      const { r, g, b } = colours[spec.id];
      for (const chunk of world.actual.bodies[spec.id].debris) {
        const spread = 0.12 + 0.75 * Math.sqrt(chunk.age);
        for (let i = 0; i < CRUMBS_PER_CHUNK && count < MAX_CRUMBS; i++) {
          // Chosen by the number of the first piece, so a crumb keeps its direction.
          const [x, y, z] = directions[(chunk.pieces[0] * CRUMBS_PER_CHUNK + i) % directions.length];
          const [cx, cy, cz] = chunk.position;
          position.setXYZ(count, cx + x * spread, cy + y * spread, cz + z * spread);
          const fade = chunk.size * (0.6 + (i % 5) * 0.15);
          color.setXYZ(count++, r * fade, g * fade, b * fade);
        }
      }
    }
    geometry.setDrawRange(0, count);
    points.current.visible = count > 0;
    if (count === 0) return;
    position.needsUpdate = color.needsUpdate = true;
  });

  return (
    <points ref={points} geometry={geometry} frustumCulled={false} visible={false}>
      <pointsMaterial size={0.045} vertexColors />
    </points>
  );
}
