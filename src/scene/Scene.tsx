import { Canvas, useFrame } from '@react-three/fiber';
import { use, useCallback, useEffect, useRef, useState, type Dispatch, type KeyboardEvent, type SetStateAction } from 'react';
import { NeutralToneMapping, Vector3, type Camera } from 'three';
import { RELEASED, system, type BodySpec } from '../data/system';
import { isOutage, startSupernova } from '../loop/blackHole';
import { startChaos, stopChaos } from '../loop/chaos';
import { holdBody, releaseBody, throwBody } from '../loop/drift';
import { explain, type Story } from '../loop/explain';
import { launchMeteor } from '../loop/impact';
import type { Statuses } from '../loop/reconcile';
import { canRelease, startRelease } from '../loop/release';
import { add, scale, subtract, unit, type Vec3 } from '../loop/vec';
import { createWorld, startLoop, step, type World } from '../loop/world';
import { aimMeteor, randomSpot } from './aim';
import { Air, Corona } from './Air';
import { BlackHole } from './BlackHole';
import { Body } from './Body';
import { Caption } from './Caption';
import { CameraRig, type Region } from './CameraRig';
import { Crumbs } from './Crumbs';
import { Focus, type Faded } from './Focus';
import { Help, Intro, ShortHelp } from './Help';
import { HowItWorks } from './HowItWorks';
import { Labels } from './Labels';
import { Lights } from './Lights';
import { Meteors } from './Meteors';
import { wantsLessMotion } from './motion';
import { Nozzle } from './Nozzle';
import {
  goToProject,
  isBackup,
  tellOpened,
  useExploreMode,
  useOnScreen,
  useProjectInView,
} from './pageHooks';
import { STEPS } from './quality';
import { Rings } from './Rings';
import { Sky } from './Sky';
import { loadTextures } from './textures';
import { distanceOutOfSight } from './throwing';
import { isShot, whenHeld } from './trigger';
import { FIELD_OF_VIEW } from './view';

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
  const [world] = useState(() => {
    // On the backup copy vicLab is down for real. Then the star isn't in the list, so the loop doesn't print it either.
    const bodies = isBackup() ? system.filter(({ orbit }) => orbit) : system;
    return createWorld(calm ? bodies.map(standStill) : bodies);
  });
  const bodies = world.desired;
  const hasStar = bodies.some(({ orbit }) => orbit === null);
  const [statuses, setStatuses] = useState(world.statuses);
  const [outage, setOutage] = useState(false);
  const [story, setStory] = useState<Story | null>(null);
  const [canShip, setCanShip] = useState(false);
  const caption = useRef<HTMLDivElement>(null);

  const stage = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const region = useRef<Region>({ left: 0, top: 0, width: 1, height: 1 });
  const names = useRef<Record<string, HTMLButtonElement | null>>({});
  const viewer = useRef<Camera>(null);
  const faded = useRef<Faded>({});
  const onScreen = useOnScreen(stage);
  const [ready, setReady] = useState(false);
  const isReady = useCallback(() => setReady(true), []);
  const project = useProjectInView();
  const [exploring, setExploring] = useExploreMode();
  const [sharpness, setSharpness] = useState(STEPS[0].sharpness);
  /** True when a name was held down by a finger. That can still end in a click. */
  const wasHeld = useRef(false);

  // The body to see up close, or null to see everything. With reduced motion the camera never flies.
  // When the world ends or meteors rain on it, you see that, wherever you were. Afterwards you go back.
  // Something that happens at one planet is worth a closer look, also in Explore mode.
  const at = story?.at ?? (exploring || story?.chaos ? null : project);
  const lookAt = calm || outage || !bodies.some(({ id }) => id === at) ? null : at;

  function ship() {
    startRelease(world, RELEASED);
    // On a small screen the planets are far above the button. Explore brings them here, and leaving it
    // puts you back at the button.
    if (getComputedStyle(stage.current!).position !== 'fixed') setExploring(true);
  }

  // Outside Explore there is no button to stop it.
  useEffect(() => {
    if (!exploring) stopChaos(world);
  }, [world, exploring]);

  /** A click on a body or its name takes you to its project. A moon belongs to that of its planet. */
  function pick(spec: BodySpec) {
    const id = spec.moonOf ?? spec.id;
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
      className={ready ? 'stage ready' : 'stage'}
      ref={stage}
      onContextMenu={(event) => (event.nativeEvent as PointerEvent).pointerType === 'touch' && event.preventDefault()}
    >
      <div className="space">
        {/* Nothing is drawn while the scene is scrolled out of view. A browser already stops
            drawing in a hidden tab by itself. */}
        <Canvas
          frameloop={onScreen && ready ? 'always' : 'never'}
          shadows="percentage"
          // Pixels drawn for every pixel of the page: what the screen has, but at most `sharpness`.
          dpr={[Math.min(sharpness, 1), sharpness]}
          // `manual`: CameraRig decides which part of the picture the planets go in.
          camera={{ fov: FIELD_OF_VIEW, manual: true }}
          // Rolls off bright spots like a camera does, and leaves the other colours alone.
          gl={{ toneMapping: NeutralToneMapping }}
          resize={{ scroll: false, debounce: 0 }}
          aria-hidden
        >
          <Simulation world={world} onChange={setStatuses} onOutage={setOutage} onStory={setStory} onCanShip={setCanShip} />
          <CameraRig world={world} frame={frame} region={region} lookAt={lookAt} isOutage={outage} viewer={viewer} />
          <Focus world={world} lookAt={lookAt} faded={faded} />
          <Lights world={world} lookAt={lookAt} onReady={isReady} onSharpness={setSharpness} />
          <Sky world={world} sky={textures.sky} faded={faded} />
          {hasStar && <Corona world={world} calm={calm} />}
          {bodies.map((spec) => (
            <Body
              key={spec.id}
              world={world}
              spec={spec}
              textures={textures}
              faded={faded}
              canDrag={exploring}
              onPick={() => pick(spec)}
              onHit={(spot, view) => launchMeteor(world, spec.id, spot, aimMeteor(view, spot, spec.radius))}
            />
          ))}
          {bodies.map((spec) => (
            <Air key={spec.id} world={world} spec={spec} faded={faded} />
          ))}
          {bodies
            .filter(({ rings }) => rings)
            .map((spec) => (
              <Rings key={spec.id} world={world} spec={spec} strip={textures['saturn-rings']} faded={faded} />
            ))}
          {/* Only the star and the planets have a nozzle. A moon is printed too, but without one. */}
          {bodies
            .filter(({ moonOf }) => !moonOf)
            .map((spec) => (
              <Nozzle key={spec.id} world={world} spec={spec} faded={faded} />
            ))}
          <Crumbs world={world} />
          <BlackHole world={world} sky={textures.sky} />
          <Meteors world={world} rock={textures.moon} />
          <Labels world={world} buttons={names} caption={caption} region={region} lookAt={lookAt} faded={faded} />
          <Opening />
        </Canvas>
      </div>

      <div className="frame" ref={frame}>
        <Caption story={story?.isForReal && lookAt ? null : story} onScript={() => startLoop(world)} box={caption} />
      </div>
      <div className="names">
        {bodies.map((spec) => (
          <button
            key={spec.id}
            ref={(button) => void (names.current[spec.id] = button)}
            className={spec.moonOf ? 'name moon' : 'name'}
            type="button"
            aria-label={`${spec.name}${spec.moonOf ? ', a skill' : ''}, now ${statuses[spec.id]}. Go to ${spec.moonOf ? 'its' : 'this'} project`}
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
        <Intro story={story} exploring={exploring} />
        {exploring ? <Help hasStar={hasStar} isOutage={outage} onEnd={() => startSupernova(world)} /> : <ShortHelp />}
        {!exploring && project === RELEASED && (
          // Out of sight the world stands still. Then a click goes on with a release that was busy already.
          <button className="ship" type="button" aria-disabled={onScreen && !canShip} onClick={ship}>
            Ship a bad version
          </button>
        )}
        <p className="honest">A real reconcile loop, running in your browser. It isn't connected to my cluster.</p>
        {exploring && (
          <button
            className="chaos"
            type="button"
            aria-disabled={outage || story?.chaos === 'after'}
            onClick={() => (story?.chaos === 'on' ? stopChaos(world) : startChaos(world))}
          >
            {story?.chaos === 'on' ? 'Stop it' : 'Chaos mode'}
          </button>
        )}
        <HowItWorks />
        <button className="explore" type="button" onClick={() => setExploring(!exploring)}>
          {exploring ? 'Back to CV' : 'Explore'}
        </button>
      </div>
    </div>
  );
}

/** Tells the page about the first picture, and where the star is in it. */
function Opening() {
  const told = useRef(false);
  useFrame(({ camera, gl, size }) => {
    if (told.current) return;
    told.current = true;
    const { left, top } = gl.domElement.getBoundingClientRect();
    const at = (point: Vector3) => {
      point.project(camera); // now x and y run from -1 to 1 across the picture
      return { x: left + ((point.x + 1) / 2) * size.width, y: top + ((1 - point.y) / 2) * size.height };
    };
    const middle = at(new Vector3());
    const edge = at(new Vector3(0, system[0].radius, 0).applyQuaternion(camera.quaternion));
    tellOpened({ ...middle, radius: middle.y - edge.y });
  });
  return null;
}

/** For reduced motion: an orbit that takes forever is a planet that stands still. */
const standStill = (spec: BodySpec): BodySpec =>
  spec.orbit ? { ...spec, orbit: { ...spec.orbit, periodSeconds: Infinity } } : spec;

interface SimulationProps {
  world: World;
  onChange: (statuses: Statuses) => void;
  onOutage: (isOutage: boolean) => void;
  onStory: Dispatch<SetStateAction<Story | null>>;
  onCanShip: (canShip: boolean) => void;
}

/** Moves the world forward once per frame. */
function Simulation({ world, onChange, onOutage, onStory, onCanShip }: SimulationProps) {
  useFrame((_, elapsed) => {
    step(world, elapsed);
    // Mostly the same as last time, and then React does nothing.
    onChange(world.statuses);
    onOutage(isOutage(world));
    onCanShip(canRelease(world, RELEASED));
    const now = explain(world);
    onStory((before) => (before?.text === now?.text ? before : now));
  }, -1); // -1 runs this before the components that draw
  return null;
}
