import { Canvas, useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import type { PointLight } from 'three';
import { system, type BodySpec } from '../data/system';
import { launchMeteor } from '../loop/impact';
import type { LogLine } from '../loop/syncLog';
import { subtract, type Vec3 } from '../loop/vec';
import { createWorld, step, type World } from '../loop/world';
import { aimMeteor, randomSpot } from './aim';
import { BlackHole } from './BlackHole';
import { Body } from './Body';
import { Meteors } from './Meteors';
import { Nozzle } from './Nozzle';

const CAMERA: Vec3 = [0, 6.2, 11];
/** Below this width-to-height ratio the orbits no longer fit, so the camera steps back. */
const ORBITS_FIT_FROM = 1.6;

const wantsLessMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function Scene() {
  // The world lives outside React's state on purpose. It changes on every frame, and React
  // should not re-render for that. Only the log is React state, because it is text on the page.
  const [world] = useState(() => createWorld(system));
  const [log, setLog] = useState(world.log);

  return (
    <>
      <div className="scene">
        {/* `flat` turns off film-style colour grading, so the filament colours stay as written. */}
        <Canvas flat dpr={[1, 2]} camera={{ position: CAMERA, fov: 40 }}>
          <ambientLight intensity={0.45} />
          <directionalLight position={[-5, 7, 6]} intensity={2.6} />
          <Simulation world={world} onLog={setLog} />
          <CameraRig world={world} />
          <StarLight world={world} />
          {system.map((spec) => (
            <Body
              key={spec.id}
              world={world}
              spec={spec}
              onHit={(spot, view) => launchMeteor(world, spec.id, spot, aimMeteor(view, spot, spec.radius))}
            />
          ))}
          {system.map((spec) => (
            <Nozzle key={spec.id} world={world} spec={spec} />
          ))}
          <BlackHole world={world} />
          <Meteors world={world} />
        </Canvas>
      </div>

      {system.map((spec) => (
        <button key={spec.id} type="button" onClick={() => hitSomewhere(world, spec)}>
          {spec.orbit ? 'Smash' : 'Take down'} {spec.name}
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

/** Light from the star. It is as bright as the star is complete, so an outage goes dark. */
function StarLight({ world }: { world: World }) {
  const light = useRef<PointLight>(null);
  const [calm] = useState(wantsLessMotion);

  useFrame(() => {
    if (!light.current) return;
    const { bodies, supernova, blackHole } = world.actual;
    const star = system.find((spec) => spec.orbit === null);
    const pieces = star ? bodies[star.id].placedAt : [];
    const complete = pieces.filter((placedAt) => placedAt !== null).length / pieces.length;

    // One flash that lights the planets from the inside out. Skipped with reduced motion.
    const flash = calm || !blackHole ? 0 : 14 * Math.exp(-blackHole.age * 5);
    light.current.intensity = 1.2 * complete + 2 * (supernova?.progress ?? 0) ** 2 + flash;
  });
  return <pointLight ref={light} decay={0} />;
}

/** Keeps all orbits in view and gives the camera a short shake on impact. */
function CameraRig({ world }: { world: World }) {
  const [calm] = useState(wantsLessMotion);

  useFrame(({ camera, size }) => {
    const back = Math.max(1, ORBITS_FIT_FROM / (size.width / size.height));
    camera.position.set(...CAMERA).multiplyScalar(back);

    const { shock, time } = world.actual;
    const age = time - shock.at;
    if (calm || age > 1) return;
    const strength = shock.strength * back * Math.exp(-age * 8);
    camera.position.x += Math.sin(age * 70) * strength;
    camera.position.y += Math.cos(age * 55) * strength;
  });
  return null;
}

/** What a button does: hit a random spot on the side that faces the camera. */
function hitSomewhere(world: World, spec: BodySpec) {
  const view = subtract(world.actual.bodies[spec.id].position, CAMERA);
  const spot = randomSpot(view, spec.radius);
  launchMeteor(world, spec.id, spot, aimMeteor(view, spot, spec.radius));
}
