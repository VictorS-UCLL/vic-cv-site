import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Matrix4, Quaternion, Vector3, type InstancedMesh } from 'three';
import { meteorPosition, meteorSize } from '../loop/impact';
import type { World } from '../loop/world';

/** More than this many in the air at once are still simulated, just not drawn. */
const MAX_DRAWN = 12;

const matrix = new Matrix4();
const position = new Vector3();
const rotation = new Quaternion();
const scale = new Vector3();
const axis = new Vector3(1, 0.6, 0.3).normalize();

/** Draws the meteors that are on their way. */
export function Meteors({ world }: { world: World }) {
  const rocks = useRef<InstancedMesh>(null);

  useFrame(() => {
    if (!rocks.current) return;
    const meteors = world.actual.meteors.slice(0, MAX_DRAWN);
    rocks.current.count = meteors.length;
    meteors.forEach((meteor, i) => {
      position.set(...meteorPosition(world, meteor));
      rotation.setFromAxisAngle(axis, meteor.travelled * 1.3);
      scale.set(1, 0.8, 0.9).multiplyScalar(meteorSize(meteor));
      rocks.current?.setMatrixAt(i, matrix.compose(position, rotation, scale));
    });
    rocks.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={rocks} args={[undefined, undefined, MAX_DRAWN]} frustumCulled={false}>
      <icosahedronGeometry args={[0.26, 0]} />
      <meshStandardMaterial color="#8D8A82" roughness={1} flatShading />
    </instancedMesh>
  );
}
