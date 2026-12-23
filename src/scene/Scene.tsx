import { Canvas, useFrame } from '@react-three/fiber';
import { useRef, useState, type KeyboardEvent } from 'react';
import { NeutralToneMapping } from 'three';
import { system, type BodySpec } from '../data/system';
import { holdBody, releaseBody } from '../loop/drift';
import { launchMeteor } from '../loop/impact';
import type { LogLine } from '../loop/syncLog';
import { add, subtract, type Vec3 } from '../loop/vec';
import { createWorld, step, type World } from '../loop/world';
import { aimMeteor, randomSpot } from './aim';
import { Backdrop } from './Backdrop';
import { BlackHole } from './BlackHole';
import { Body } from './Body';
import { CameraRig } from './CameraRig';
import { Crumbs } from './Crumbs';
import { Labels } from './Labels';
import { Lights } from './Lights';
import { Meteors } from './Meteors';
import { wantsLessMotion } from './motion';
import { Nozzle } from './Nozzle';
import { useExploreMode, useOnScreen, useProjectInView } from './pageHooks';
import { FIELD_OF_VIEW } from './view';

/** The demo starts this long after the scene does. */
const DEMO_AFTER_SECONDS = 4;

/** What the arrow keys do in Explore mode: which way each one pushes a planet. */
const PUSHES: Record<string, Vec3> = {
  ArrowLeft: [-0.25, 0, 0],
  ArrowRight: [0.25, 0, 0],
  ArrowUp: [0, 0, -0.25],
  ArrowDown: [0, 0, 0.25],
};

export default function Scene() {
  const [calm] = useState(wantsLessMotion);
  // The world lives outside React's state on purpose. It changes on every frame, and React
  // should not re-render for that. Only the log is React state, because it is text on the page.
  const [world] = useState(() => createWorld(calm ? system.map(standStill) : system));
  const [log, setLog] = useState(world.log);

  const stage = useRef<HTMLDivElement>(null);
  const names = useRef<Record<string, HTMLButtonElement | null>>({});
  const viewer = useRef<Vec3>([0, 0, 0]);
  const onScreen = useOnScreen(stage);
  const project = useProjectInView();
  const [exploring, setExploring] = useExploreMode();

  /** What a name does: hit a random spot on the side that faces the camera. */
  function hitSomewhere(spec: BodySpec) {
    const view = subtract(world.actual.bodies[spec.id].position, viewer.current);
    const spot = randomSpot(view, spec.radius);
    launchMeteor(world, spec.id, spot, aimMeteor(view, spot, spec.radius));
  }

  /** Dragging without a mouse. Outside Explore mode the arrow keys keep scrolling the page. */
  function push(event: KeyboardEvent, spec: BodySpec) {
    const by = PUSHES[event.key];
    if (!exploring || !by) return;
    event.preventDefault();
    holdBody(world, spec.id, add(world.actual.bodies[spec.id].position, by));
  }

  return (
    <div className="stage" ref={stage}>
      <div className="view">
        {/* Nothing is drawn while the scene is scrolled out of view. A browser already stops
            drawing in a hidden tab by itself. */}
        <Canvas
          frameloop={onScreen ? 'always' : 'never'}
          shadows="percentage"
          dpr={[1, 2]}
          camera={{ fov: FIELD_OF_VIEW }}
          // Rolls off bright spots like a camera does, and leaves the filament colours alone.
          gl={{ toneMapping: NeutralToneMapping }}
          resize={{ scroll: false, debounce: 0 }}
          aria-hidden
        >
          <Simulation world={world} onLog={setLog} />
          <CameraRig world={world} lookAt={exploring ? null : project} viewer={viewer} />
          <Lights world={world} />
          <Backdrop />
          {system.map((spec) => (
            <Body
              key={spec.id}
              world={world}
              spec={spec}
              canDrag={exploring}
              onHit={(spot, view) => launchMeteor(world, spec.id, spot, aimMeteor(view, spot, spec.radius))}
            />
          ))}
          {system.map((spec) => (
            <Nozzle key={spec.id} world={world} spec={spec} />
          ))}
          <Crumbs world={world} />
          <BlackHole world={world} />
          <Meteors world={world} />
          <Labels world={world} buttons={names} />
        </Canvas>

        {system.map((spec) => (
          <button
            key={spec.id}
            ref={(button) => void (names.current[spec.id] = button)}
            className="name"
            type="button"
            aria-label={spec.orbit ? `Smash ${spec.name}` : `Take down ${spec.name}`}
            onClick={() => hitSomewhere(spec)}
            onKeyDown={(event) => push(event, spec)}
            onKeyUp={() => releaseBody(world, spec.id)}
            onBlur={() => releaseBody(world, spec.id)}
          >
            {spec.name}
          </button>
        ))}
      </div>

      <div className="panel">
        <div className="controls">
          <p>
            {exploring
              ? 'Pick a planet to smash it, or drag it off its orbit. By keyboard: Tab to its name, then the arrow keys.'
              : 'Pick a planet to smash it, or the star to take everything down.'}
          </p>
          <button className="explore" type="button" onClick={() => setExploring(!exploring)}>
            {exploring ? 'Back to CV' : 'Explore'}
          </button>
        </div>
        <ol className="log" aria-label="Sync log">
          {log.map((line) => (
            <li key={line.id}>
              <span className="time">{line.time.toFixed(1)}</span>
              <span>{line.status}</span>
              <span className="where">{line.bodyId}</span>
              <span>{line.text}</span>
            </li>
          ))}
        </ol>
        <p className="honest">
          A real reconcile loop, running in your browser. It isn't connected to my cluster.
        </p>
      </div>
    </div>
  );
}

/** For reduced motion: an orbit that takes forever is a planet that stands still. */
const standStill = (spec: BodySpec): BodySpec =>
  spec.orbit ? { ...spec, orbit: { ...spec.orbit, periodSeconds: Infinity } } : spec;

/** Moves the world forward once per frame, and plays the demo once. */
function Simulation({ world, onLog }: { world: World; onLog: (log: LogLine[]) => void }) {
  const [calm] = useState(wantsLessMotion);
  const demoIsOver = useRef(calm); // no demo with reduced motion

  useFrame((_, elapsed) => {
    step(world, elapsed);
    onLog(world.log); // the same array when nothing changed, and then React does nothing

    const { time, meteors, shock } = world.actual;
    if (meteors.length > 0 || shock.at > 0) demoIsOver.current = true; // you were faster
    if (!demoIsOver.current && time > DEMO_AFTER_SECONDS) {
      const planet = system.find((spec) => spec.orbit !== null)!;
      const spot: Vec3 = [0.35 * planet.radius, 0.6 * planet.radius, 0.72 * planet.radius];
      launchMeteor(world, planet.id, spot, [-0.5, -0.5, -0.8]);
    }
  }, -1); // -1 runs this before the components that draw
  return null;
}
