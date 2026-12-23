import { Canvas, useFrame } from '@react-three/fiber';
import { useState } from 'react';
import { system } from '../data/system';
import type { Vec3 } from '../loop/pieces';
import type { LogLine } from '../loop/syncLog';
import { createWorld, launchMeteor, step, type World } from '../loop/world';
import { Body } from './Body';
import { Meteors } from './Meteors';

const CAMERA: Vec3 = [0, 4, 8.5];
/** Below this width-to-height ratio the orbit no longer fits, so the camera steps back. */
const ORBIT_FITS_FROM = 1.4;

export default function Scene() {
  // The world lives outside React's state on purpose. It changes on every frame, and React
  // should not re-render for that. Only the log is React state, because it is text on the page.
  const [world] = useState(() => createWorld(system));
  const [log, setLog] = useState(world.log);
  const planets = system.filter((spec) => spec.orbit);

  return (
    <>
      <div className="scene">
        {/* `flat` turns off film-style colour grading, so the filament colours stay as written. */}
        <Canvas flat dpr={[1, 2]} camera={{ position: CAMERA, fov: 40 }}>
          <ambientLight intensity={0.45} />
          <directionalLight position={[-5, 7, 6]} intensity={2.6} />
          <pointLight position={[0, 0, 0]} intensity={1.2} decay={0} />
          <Simulation world={world} onLog={setLog} />
          <CameraRig world={world} />
          {system.map((spec) => (
            <Body
              key={spec.id}
              world={world}
              spec={spec}
              onHit={spec.orbit ? (direction) => launchMeteor(world, spec.id, direction) : undefined}
            />
          ))}
          <Meteors world={world} />
        </Canvas>
      </div>

      {planets.map((spec) => (
        <button key={spec.id} type="button" onClick={() => launchMeteor(world, spec.id, towardsViewer(world, spec.id))}>
          Smash {spec.name}
        </button>
      ))}

      <ol className="log">
        {log.map((line) => (
          <li key={line.id}>
            {line.time.toFixed(1).padStart(6)}s {line.status.padEnd(11)} {line.bodyId}: {line.text}
          </li>
        ))}
      </ol>
      <p>A real reconcile loop, running in your browser. It isn't connected to my cluster.</p>
    </>
  );
}

/** Moves the world forward once per frame. */
function Simulation({ world, onLog }: { world: World; onLog: (log: LogLine[]) => void }) {
  useFrame((_, elapsed) => {
    step(world, elapsed);
    onLog(world.log); // the same array when nothing changed, and then React does nothing
  }, -1); // -1 runs this before the components that draw
  return null;
}

/** Keeps the whole orbit in view and gives the camera a short shake on impact. */
function CameraRig({ world }: { world: World }) {
  // No shake for people who asked their system for less motion.
  const [calm] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);

  useFrame(({ camera, size }) => {
    const back = Math.max(1, ORBIT_FITS_FROM / (size.width / size.height));
    camera.position.set(...CAMERA).multiplyScalar(back);

    const age = world.actual.time - world.actual.lastImpactAt;
    if (calm || age > 1) return;
    const strength = 0.16 * back * Math.exp(-age * 8);
    camera.position.x += Math.sin(age * 70) * strength;
    camera.position.y += Math.cos(age * 55) * strength;
  });
  return null;
}

/** For the button, which has no clicked spot: the side facing the camera, never twice the same. */
function towardsViewer(world: World, bodyId: string): Vec3 {
  const body = world.actual.bodies[bodyId].position;
  return CAMERA.map((n, i) => n - body[i] + (Math.random() - 0.5) * 7) as Vec3;
}
