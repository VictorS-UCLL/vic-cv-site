import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, Matrix4, Quaternion, Vector3, type InstancedMesh } from 'three';
import { system } from '../data/system';
import { impactScale } from '../loop/impact';
import { randomDirection, scale } from '../loop/vec';
import type { World } from '../loop/world';

const CRUMBS_PER_CHUNK = 14;
/** More than this many are not drawn. Only a very busy scene gets there. */
const MAX_CRUMBS = 5000;

const matrix = new Matrix4();
const position = new Vector3();
const rotation = new Quaternion();
const size = new Vector3();
const colour = new Color();

/**
 * The grit that comes off when rock breaks: a small cloud of stones around every flying chunk,
 * spreading as the chunk gets older. They follow from the chunks, so they need no state.
 */
export function Crumbs({ world }: { world: World }) {
  const stones = useRef<InstancedMesh>(null);
  const colours = useMemo(() => Object.fromEntries(system.map((spec) => [spec.id, new Color(spec.colour)])), []);
  /** Where each stone drifts to, and how big it is. Most stay close to their chunk, a few get far. */
  const kinds = useMemo(
    () =>
      Array.from({ length: 997 }, () => ({
        way: scale(randomDirection(), 0.15 + Math.random() ** 2),
        axis: new Vector3(...randomDirection()),
        size: 0.005 + 0.024 * Math.random() ** 4,
      })),
    [],
  );

  // Setting a colour now makes the graphics card prepare for colours at the start, instead of
  // stuttering at the first impact.
  useLayoutEffect(() => void stones.current?.setColorAt(0, colour), []);

  useFrame(() => {
    const mesh = stones.current;
    if (!mesh) return;
    let count = 0;
    for (const spec of world.desired) {
      const small = impactScale(spec); // a moon leaves finer grit than a planet
      for (const chunk of world.actual.bodies[spec.id].debris) {
        const spread = small * (0.12 + 0.75 * Math.sqrt(chunk.age));
        for (let i = 0; i < CRUMBS_PER_CHUNK && count < MAX_CRUMBS; i++) {
          // Chosen by the number of the first piece, so a stone keeps its direction.
          const { way, axis, size: big } = kinds[(chunk.pieces[0] * CRUMBS_PER_CHUNK + i) % kinds.length];
          position.set(...chunk.position).addScaledVector(size.set(...way), spread);
          rotation.setFromAxisAngle(axis, chunk.age * 3 + i);
          size.set(1, 0.7, 0.85).multiplyScalar(small * big * chunk.size);
          mesh.setMatrixAt(count, matrix.compose(position, rotation, size));
          mesh.setColorAt(count++, colour.copy(colours[spec.id]).multiplyScalar(0.7 + (i % 5) * 0.2));
        }
      }
    }
    mesh.count = count;
    mesh.visible = count > 0;
    if (count === 0) return;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  return (
    <instancedMesh ref={stones} args={[undefined, undefined, MAX_CRUMBS]} frustumCulled={false} visible={false}>
      <icosahedronGeometry args={[1, 0]} />
      <meshStandardMaterial roughness={1} flatShading envMapIntensity={0.2} />
    </instancedMesh>
  );
}
