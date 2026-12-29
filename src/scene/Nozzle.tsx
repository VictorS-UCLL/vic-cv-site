import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, useState, type RefObject } from 'react';
import { Quaternion, Vector3, type Group, type Mesh, type Object3D } from 'three';
import type { BodySpec } from '../data/system';
import type { World } from '../loop/world';
import type { Faded } from './Focus';
import { filament, materials, parts } from './hotend';
import { wantsLessMotion } from './motion';
import { rods } from './sun';

/** How far above the work a full-size nozzle appears and disappears. */
const LIFT = 1.1;
/** Planets smaller than this get a smaller nozzle, or it would hide what it is printing. */
const FULL_SIZE_FROM = 0.7;
/** Turned a little, so you see both the fan and the cooler behind it. */
const TURN = 0.62;
const BLADES = [0, 1, 2, 3, 4, 5, 6];
/** In radians per second. Much faster, and on a screen the blades seem to turn backwards. */
const FAN_SPEED = 13;
/** How fast it leans over from one hole to the next. */
const LEAN_SPEED = 10;
const UP = new Vector3(0, 1, 0);
const away = new Vector3();
const goal = new Quaternion();

/** From further away than this you can't see the screws and the wires, so they are not drawn. Two
    planets are being printed all the time, and most parts of a nozzle are that small. */
const DETAILS_WITHIN = 16;
/** The parts that this is about have this name. */
const SMALL = 'small';

/** The brass sticks out this far under the block. The parts above it are measured without it. */
const BRASS = 0.05;
/** From the heater block to the end of the cooler: the thick part, for its shadow. */
const BLOCK = 0.25;
const COOLER = 0.95;

/**
 * The hot end of a 3D printer. The filament comes in through the tube at the top, melts in the
 * block, and leaves through the brass tip. Its position comes from the actual state, so the
 * pieces really are laid where you see the tip.
 */
export function Nozzle({ world, spec, faded }: { world: World; spec: BodySpec; faded: RefObject<Faded> }) {
  const group = useRef<Group>(null);
  const fan = useRef<Group>(null);
  const bead = useRef<Mesh>(null);
  const details = useRef<Object3D[]>(null);
  const strand = useMemo(() => filament(spec.colour), [spec.colour]);
  const wasUp = useRef(true);
  const [calm] = useState(wantsLessMotion);

  useFrame(({ camera }, elapsed) => {
    if (!group.current || !fan.current || !bead.current) return;
    const { position, printer } = world.actual.bodies[spec.id];
    const [x, y, z] = printer.tip;
    // Slow at both ends, so it settles on the print instead of bumping into it.
    // When its planet fades away, it pulls up and out of sight.
    const down = printer.lowered ** 2 * (3 - 2 * printer.lowered) * (1 - (faded.current[spec.id] ?? 0));
    group.current.visible = down > 0;
    if (down === 0) {
      delete rods[spec.id];
      return void (wasUp.current = true);
    }
    // It prints from straight above. But over a hole in a planet there is more planet, so for a
    // repair it comes from the side, square to the ground.
    away.copy(UP);
    if (printer.patching) away.set(x, y, z).normalize();
    goal.setFromUnitVectors(UP, away);
    if (wasUp.current) group.current.quaternion.copy(goal);
    else group.current.quaternion.slerp(goal, Math.min(elapsed * LEAN_SPEED, 1));
    wasUp.current = false;
    away.copy(UP).applyQuaternion(group.current.quaternion);

    const size = Math.min(spec.radius / FULL_SIZE_FROM, 1);
    group.current.position.set(position[0] + x, position[1] + y, position[2] + z).addScaledVector(away, (1 - down) * LIFT * size);
    group.current.scale.setScalar(Math.max(down, 0.001) * size);
    const rod = (rods[spec.id] ??= { from: new Vector3(), to: new Vector3(), thick: 0 });
    rod.from.copy(group.current.position).addScaledVector(away, BLOCK * size);
    rod.to.copy(group.current.position).addScaledVector(away, COOLER * size);
    rod.thick = 0.17 * size;
    details.current ??= group.current.getObjectsByProperty('name', SMALL);
    const isNear = camera.position.distanceTo(group.current.position) < DETAILS_WITHIN;
    for (const part of details.current) part.visible = isNear;
    if (!calm) fan.current.rotation.z += elapsed * FAN_SPEED;
    bead.current.visible = down === 1 && printer.queue.length > 0;
  });

  // Everything is built upwards from the tip, which sits at the origin of the group.
  return (
    <group ref={group} visible={false}>
      <mesh ref={bead} geometry={parts.bead} material={materials.molten} />
      <group rotation={[0, TURN, 0]}>
        <mesh castShadow receiveShadow geometry={parts.tip} material={materials.brass} />
        <mesh castShadow receiveShadow geometry={parts.hex} material={materials.brass} />
        <mesh name={SMALL} geometry={parts.thread} material={materials.steel} />
        <group position={[0, BRASS, 0]}>
          <HeaterBlock />
          <mesh receiveShadow geometry={parts.heatBreak} material={materials.steel} />
          <mesh castShadow receiveShadow geometry={parts.heatsink} material={materials.aluminium} />
          <mesh receiveShadow geometry={parts.collar} material={materials.black} />
          <mesh castShadow geometry={parts.filament} material={strand} />
          <mesh geometry={parts.tube} material={materials.tube} renderOrder={1} />

          {/* The clip: a plate above and one below the fins, with the fan in front of them. */}
          <mesh castShadow receiveShadow geometry={parts.clipPlate} material={materials.black} position={[0, 0.476, 0]} />
          <mesh castShadow receiveShadow geometry={parts.clipPlate} material={materials.black} position={[0, 0.8, 0]} />
          <group position={[-0.21, 0.645, 0]} rotation={[0, -Math.PI / 2, 0]}>
            <mesh castShadow receiveShadow geometry={parts.frame} material={materials.black} />
            {[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => (
              <Screw key={`${x}${y}`} position={[x * 0.145, y * 0.145, 0.086]} rotation={[Math.PI / 2, 0, 0]} scale={0.8} />
            ))}
            <group ref={fan} position={[0, 0, 0.022]}>
              <mesh receiveShadow geometry={parts.hub} material={materials.blade} />
              <mesh name={SMALL} position={[0, 0, 0.059]} material={materials.label}>
                <circleGeometry args={[0.046, 40]} />
              </mesh>
              <mesh name={SMALL} position={[0.026, 0, 0.0595]} material={materials.red}>
                <circleGeometry args={[0.0095, 20]} />
              </mesh>
              {BLADES.map((blade) => (
                <group key={blade} name={SMALL} rotation={[0, 0, (blade / BLADES.length) * 2 * Math.PI]}>
                  <mesh receiveShadow position={[0.106, 0, 0.028]} rotation={[0.72, 0, 0.14]} material={materials.blade}>
                    <boxGeometry args={[0.088, 0.074, 0.004]} />
                  </mesh>
                </group>
              ))}
            </group>
          </group>
          <mesh name={SMALL} geometry={parts.fanWires} material={materials.sleeve} />
          <mesh name={SMALL} geometry={parts.tie} material={materials.black} position={[0.052, 1.36, 0.018]} rotation={[0, 0, -0.12]} scale={[0.86, 1, 0.52]} />
        </group>
      </group>
    </group>
  );
}

/** Where the filament melts: a heating rod through a block of metal, and a sensor that measures it. */
function HeaterBlock() {
  return (
    <>
      <mesh castShadow receiveShadow geometry={parts.block} material={materials.milled} />
      {/* The slit that lets the block clamp the rod, and the two screws that pull it closed. */}
      <mesh name={SMALL} position={[0.2355, 0.285, 0]} material={materials.hole}>
        <boxGeometry args={[0.002, 0.009, 0.236]} />
      </mesh>
      <Screw position={[0.205, 0.368, 0.075]} />
      <Screw position={[0.205, 0.368, -0.075]} />
      <mesh name={SMALL} castShadow geometry={parts.cartridge} material={materials.steel} position={[0.17, 0.285, -0.163]} rotation={[Math.PI / 2, 0, 0]} />
      <Screw position={[-0.055, 0.267, 0.124]} rotation={[Math.PI / 2, 0, 0]} />
      {parts.heaterWires.map((wire, i) => (
        <mesh key={i} name={SMALL} castShadow geometry={wire} material={materials.redCable} />
      ))}
      {parts.sensorWires.map((wire, i) => (
        <mesh key={i} name={SMALL} geometry={wire} material={materials.greyCable} />
      ))}
    </>
  );
}

function Screw(props: { position: [number, number, number]; rotation?: [number, number, number]; scale?: number }) {
  return (
    <group name={SMALL} {...props}>
      <mesh receiveShadow geometry={parts.screw} material={materials.darkSteel} />
      <mesh position={[0, 0.0285, 0]} geometry={parts.socket} material={materials.hole} />
    </group>
  );
}
