import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group } from 'three';
import type { BodySpec } from '../data/system';
import type { World } from '../loop/world';

/** How far above the work the nozzle appears and disappears. */
const LIFT = 1.1;
const BRASS = '#E0BC74';
const ALUMINIUM = '#C4C8CB';

/**
 * The hot end of a 3D printer: brass nozzle, heater block, cooling fins, and a strand of
 * filament in the colour of the planet going in at the top. Its position comes from the
 * actual state, so the pieces really are laid where you see the tip.
 */
export function Nozzle({ world, spec }: { world: World; spec: BodySpec }) {
  const group = useRef<Group>(null);

  useFrame(() => {
    if (!group.current) return;
    const { position, printer } = world.actual.bodies[spec.id];
    const [x, y, z] = printer.tip;
    // Slow at both ends, so it settles on the print instead of bumping into it.
    const down = printer.lowered ** 2 * (3 - 2 * printer.lowered);
    group.current.visible = down > 0;
    group.current.position.set(position[0] + x, position[1] + y + (1 - down) * LIFT, position[2] + z);
    group.current.scale.setScalar(Math.max(down, 0.001));
  });

  // Everything is built upwards from the tip, which sits at the origin of the group.
  return (
    <group ref={group} visible={false}>
      <mesh castShadow position={[0, 0.11, 0]}>
        <cylinderGeometry args={[0.13, 0.03, 0.22, 24]} />
        <meshStandardMaterial color={BRASS} metalness={0.75} roughness={0.32} />
      </mesh>
      <mesh castShadow position={[0, 0.265, 0]}>
        <cylinderGeometry args={[0.15, 0.15, 0.09, 6]} />
        <meshStandardMaterial color={BRASS} metalness={0.75} roughness={0.32} />
      </mesh>
      <mesh castShadow position={[0.04, 0.4, 0]}>
        <boxGeometry args={[0.4, 0.18, 0.28]} />
        <meshStandardMaterial color="#B4B9BC" metalness={0.6} roughness={0.45} />
      </mesh>
      <mesh castShadow position={[0, 0.53, 0]}>
        <cylinderGeometry args={[0.05, 0.05, 0.1, 12]} />
        <meshStandardMaterial color={ALUMINIUM} metalness={0.7} roughness={0.35} />
      </mesh>
      {[0, 1, 2, 3, 4].map((fin) => (
        <mesh castShadow key={fin} position={[0, 0.6 + fin * 0.07, 0]}>
          <cylinderGeometry args={[0.16, 0.16, 0.035, 24]} />
          <meshStandardMaterial color={ALUMINIUM} metalness={0.7} roughness={0.35} />
        </mesh>
      ))}
      <mesh castShadow position={[0, 1.2, 0]}>
        <cylinderGeometry args={[0.035, 0.035, 0.75, 10]} />
        <meshStandardMaterial color={spec.colour} roughness={0.62} />
      </mesh>
    </group>
  );
}
