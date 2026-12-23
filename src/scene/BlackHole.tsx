import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { DoubleSide, type Group, type Mesh, type MeshBasicMaterial } from 'three';
import type { World } from '../loop/world';

/** Pale, like the star it came from. Orange would mean "printing", so it is not used here. */
const PALE = '#E3DBC8';
const SHOCKWAVE_SECONDS = 1.1;
/** Thin open rings around the hole: distance, thickness, brightness, turns per second. */
const DISC: [radius: number, width: number, opacity: number, speed: number][] = [
  [1.35, 0.05, 0.9, 0.9],
  [1.6, 0.03, 0.6, 0.6],
  [1.95, 0.02, 0.4, 0.4],
  [2.4, 0.015, 0.25, 0.25],
];

/** Draws the shockwave of the explosion and the black hole it leaves behind. */
export function BlackHole({ world }: { world: World }) {
  const hole = useRef<Group>(null);
  const edge = useRef<Mesh>(null);
  const disc = useRef<Group>(null);
  const shockwave = useRef<Mesh>(null);

  useFrame(({ camera }) => {
    const state = world.actual.blackHole;
    if (!hole.current || !edge.current || !disc.current || !shockwave.current) return;
    hole.current.visible = shockwave.current.visible = state !== null;
    if (!state) return;

    hole.current.scale.setScalar(Math.max(state.radius, 0.001));
    edge.current.quaternion.copy(camera.quaternion); // always seen face on, as a clean circle
    disc.current.children.forEach((ring, i) => {
      ring.rotation.z = -state.age * DISC[i][3] * 2 * Math.PI;
    });

    const spread = Math.min(state.age / SHOCKWAVE_SECONDS, 1);
    shockwave.current.scale.setScalar(1 + spread * 10);
    (shockwave.current.material as MeshBasicMaterial).opacity = (1 - spread) ** 2;
  });

  return (
    <>
      <group ref={hole} visible={false}>
        <mesh>
          <sphereGeometry args={[1, 48, 32]} />
          <meshBasicMaterial color="#000000" />
        </mesh>
        <mesh ref={edge}>
          <ringGeometry args={[1.03, 1.08, 96]} />
          <meshBasicMaterial color={PALE} />
        </mesh>
        <group ref={disc} rotation={[-Math.PI / 2, 0, 0]}>
          {DISC.map(([radius, width, opacity]) => (
            <mesh key={radius}>
              <ringGeometry args={[radius, radius + width, 96, 1, 0, 5.2]} />
              <meshBasicMaterial color={PALE} transparent opacity={opacity} side={DoubleSide} />
            </mesh>
          ))}
        </group>
      </group>
      <mesh ref={shockwave} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.96, 1, 128]} />
        <meshBasicMaterial color={PALE} transparent side={DoubleSide} />
      </mesh>
    </>
  );
}
