import { Canvas, useFrame } from '@react-three/fiber';
import { use, useRef, useState, type KeyboardEvent } from 'react';
import { NeutralToneMapping, type Camera } from 'three';
import { system, type BodySpec } from '../data/system';
import { holdBody, releaseBody, throwBody } from '../loop/drift';
import { launchMeteor } from '../loop/impact';
import type { Statuses } from '../loop/reconcile';
import { add, scale, subtract, unit, type Vec3 } from '../loop/vec';
import { createWorld, step, type World } from '../loop/world';
import { aimMeteor, randomSpot } from './aim';
import { Air, Corona } from './Air';
import { BlackHole } from './BlackHole';
import { Body } from './Body';
import { CameraRig, type Region } from './CameraRig';
import { Crumbs } from './Crumbs';
import { Labels } from './Labels';
import { Lights } from './Lights';
import { Meteors } from './Meteors';
import { wantsLessMotion } from './motion';
import { Nozzle } from './Nozzle';
import { goToProject, useExploreMode, useOnScreen, useProjectInView } from './pageHooks';
import { Sky } from './Sky';
import { loadTextures } from './textures';
import { distanceOutOfSight } from './throwing';
import { isShot, MODIFIER, whenHeld } from './trigger';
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
/** How fast Shift and an arrow key throw a planet. */
const KEY_THROW_SPEED = 18;

export default function Scene() {
  // Waits here until the photos are in. Until then the page shows nothing where the scene goes.
  const textures = use(loadTextures());
  const [calm] = useState(wantsLessMotion);
  // The world lives outside React's state on purpose. It changes on every frame, and React
  // should not re-render for that. Only the statuses are React state, because they are text on the page.
  const [world] = useState(() => createWorld(calm ? system.map(standStill) : system));
  const [statuses, setStatuses] = useState(world.statuses);

  const stage = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const region = useRef<Region>({ left: 0, top: 0, width: 1, height: 1 });
  const names = useRef<Record<string, HTMLButtonElement | null>>({});
  const viewer = useRef<Camera>(null);
  const onScreen = useOnScreen(stage);
  const project = useProjectInView();
  const [exploring, setExploring] = useExploreMode();
  /** True when a name was held down by a finger. That can still end in a click. */
  const wasHeld = useRef(false);

  /** A click on a planet or its name takes you to its project. */
  function pick({ id }: BodySpec) {
    if (!exploring) return goToProject(id);
    setExploring(false);
    requestAnimationFrame(() => goToProject(id)); // once the CV is back
  }

  /** Shooting at a name hits a random spot on the side that faces the camera. */
  function hitSomewhere(spec: BodySpec) {
    if (!viewer.current) return;
    const view = subtract(world.actual.bodies[spec.id].position, viewer.current.position.toArray());
    const spot = randomSpot(view, spec.radius);
    launchMeteor(world, spec.id, spot, aimMeteor(view, spot, spec.radius));
  }

  /**
   * Shooting, dragging and throwing without a mouse. Enter alone is already a click. Outside
   * Explore mode the arrow keys keep scrolling the page.
   */
  function pressed(event: KeyboardEvent, spec: BodySpec) {
    if (event.key === 'Enter' && isShot(event)) {
      event.preventDefault();
      return hitSomewhere(spec);
    }
    const by = PUSHES[event.key];
    if (!exploring || !by || !viewer.current) return;
    event.preventDefault();
    const { position } = world.actual.bodies[spec.id];
    if (!event.shiftKey) return holdBody(world, spec.id, add(position, by));
    const way = unit(by);
    throwBody(world, spec.id, scale(way, KEY_THROW_SPEED), distanceOutOfSight(position, way, spec.radius, viewer.current));
  }

  return (
    // Holding a finger down would open a menu on some phones.
    <div
      className="stage"
      ref={stage}
      onContextMenu={(event) => (event.nativeEvent as PointerEvent).pointerType === 'touch' && event.preventDefault()}
    >
      <div className="space">
        {/* Nothing is drawn while the scene is scrolled out of view. A browser already stops
            drawing in a hidden tab by itself. */}
        <Canvas
          frameloop={onScreen ? 'always' : 'never'}
          shadows="percentage"
          dpr={[1, 2]}
          // `manual`: CameraRig decides which part of the picture the planets go in.
          camera={{ fov: FIELD_OF_VIEW, manual: true }}
          // Rolls off bright spots like a camera does, and leaves the other colours alone.
          gl={{ toneMapping: NeutralToneMapping }}
          resize={{ scroll: false, debounce: 0 }}
          aria-hidden
        >
          <Simulation world={world} onChange={setStatuses} />
          <CameraRig world={world} frame={frame} region={region} lookAt={exploring ? null : project} viewer={viewer} />
          <Lights world={world} />
          <Sky world={world} sky={textures.sky} />
          <Corona world={world} calm={calm} />
          {system.map((spec) => (
            <Body
              key={spec.id}
              world={world}
              spec={spec}
              textures={textures}
              canDrag={exploring}
              onPick={() => pick(spec)}
              onHit={(spot, view) => launchMeteor(world, spec.id, spot, aimMeteor(view, spot, spec.radius))}
            />
          ))}
          {system.map((spec) => (
            <Air key={spec.id} world={world} spec={spec} />
          ))}
          {system.map((spec) => (
            <Nozzle key={spec.id} world={world} spec={spec} />
          ))}
          <Crumbs world={world} />
          <BlackHole world={world} sky={textures.sky} />
          <Meteors world={world} rock={textures.moon} />
          <Labels world={world} buttons={names} region={region} />
        </Canvas>
      </div>

      <div className="frame" ref={frame} />
      <div className="names">
        {system.map((spec) => (
          <button
            key={spec.id}
            ref={(button) => void (names.current[spec.id] = button)}
            className="name"
            type="button"
            aria-label={`${spec.name}, now ${statuses[spec.id]}. Go to this project`}
            onPointerDown={(event) => {
              wasHeld.current = false;
              if (event.pointerType !== 'touch') return;
              whenHeld(event, () => {
                wasHeld.current = true;
                hitSomewhere(spec);
              });
            }}
            onClick={(event) => {
              if (wasHeld.current) return;
              if (isShot(event)) hitSomewhere(spec);
              else pick(spec);
            }}
            onKeyDown={(event) => pressed(event, spec)}
            onKeyUp={() => releaseBody(world, spec.id)}
            onBlur={() => releaseBody(world, spec.id)}
          >
            {spec.name}
            <span className="status" data-status={statuses[spec.id]}>
              {statuses[spec.id]}
            </span>
          </button>
        ))}
      </div>

      <div className="controls">
        <div>
          <p>
            {/* page.css shows the first one with a mouse, and the second one on a touch screen. */}
            <span className="with-mouse">
              Click a planet to read about it. {MODIFIER}+click shoots a meteor, and vicLab takes everything down with it.
            </span>
            <span className="with-finger">
              Tap a planet to read about it. Hold it to shoot a meteor, and vicLab takes everything down with it.
            </span>
            {exploring && ' Drag a planet off its orbit, or throw it out of the picture.'}
            {exploring && (
              <span className="with-mouse"> By keyboard: Tab to its name, then the arrow keys, with Shift to throw.</span>
            )}
          </p>
          <p className="honest">
            A real reconcile loop, running in your browser. It isn't connected to my cluster.
          </p>
        </div>
        <button className="explore" type="button" onClick={() => setExploring(!exploring)}>
          {exploring ? 'Back to CV' : 'Explore'}
        </button>
      </div>
    </div>
  );
}

/** For reduced motion: an orbit that takes forever is a planet that stands still. */
const standStill = (spec: BodySpec): BodySpec =>
  spec.orbit ? { ...spec, orbit: { ...spec.orbit, periodSeconds: Infinity } } : spec;

/** Moves the world forward once per frame, and plays the demo once. */
function Simulation({ world, onChange }: { world: World; onChange: (statuses: Statuses) => void }) {
  const [calm] = useState(wantsLessMotion);
  const demoIsOver = useRef(calm); // no demo with reduced motion

  useFrame((_, elapsed) => {
    step(world, elapsed);
    onChange(world.statuses); // the same object when nothing changed, and then React does nothing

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
