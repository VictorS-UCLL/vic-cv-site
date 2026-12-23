import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Matrix4, Quaternion, SphereGeometry, Vector3, type InstancedMesh, type Texture } from 'three';
import { meteorPosition, meteorSize } from '../loop/impact';
import { distance, dot, randomDirection, unit, type Vec3 } from '../loop/vec';
import type { World } from '../loop/world';

/** More than this many in the air at once are still simulated, just not drawn. */
const MAX_DRAWN = 12;

const matrix = new Matrix4();
const position = new Vector3();
const rotation = new Quaternion();
const scale = new Vector3();
const axis = new Vector3(1, 0.6, 0.3).normalize();

/** Draws the meteors that are on their way. */
export function Meteors({ world, rock: ground }: { world: World; rock: Texture }) {
  const rocks = useRef<InstancedMesh>(null);
  const rock = useMemo(createRock, []);

  useFrame(() => {
    if (!rocks.current) return;
    const meteors = world.actual.meteors.slice(0, MAX_DRAWN);
    rocks.current.count = meteors.length;
    meteors.forEach((meteor, i) => {
      position.set(...meteorPosition(world, meteor));
      rotation.setFromAxisAngle(axis, meteor.travelled * 1.3);
      scale.set(1, 0.78, 0.88).multiplyScalar(meteorSize(meteor));
      rocks.current?.setMatrixAt(i, matrix.compose(position, rotation, scale));
    });
    rocks.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={rocks} args={[rock, undefined, MAX_DRAWN]} frustumCulled={false} castShadow receiveShadow>
      <meshStandardMaterial map={ground} color="#8A827C" roughness={1} />
    </instancedMesh>
  );
}

/** A ball with lumps on it and craters knocked out of it, a bit different on every visit. */
function createRock(): SphereGeometry {
  const lumps = Array.from({ length: 9 }, randomDirection);
  const craters = Array.from({ length: 22 }, () => ({ at: randomDirection(), size: 0.18 + Math.random() * 0.4 }));

  const rock = new SphereGeometry(0.27, 40, 28);
  const points = rock.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const point: Vec3 = [points.getX(i), points.getY(i), points.getZ(i)];
    const direction = unit(point);
    let size = 1;
    for (const lump of lumps) size += 0.16 * Math.max(dot(direction, lump), 0) ** 6;
    for (const crater of craters) {
      const inside = 1 - distance(direction, crater.at) / crater.size;
      if (inside > 0) size -= 0.3 * crater.size * Math.min(inside * 2, 1);
    }
    points.setXYZ(i, point[0] * size, point[1] * size, point[2] * size);
  }
  rock.computeVertexNormals();
  return rock;
}
