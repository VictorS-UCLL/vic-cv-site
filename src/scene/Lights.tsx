import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import {
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PMREMGenerator,
  Scene as Room,
  Vector3,
  type DirectionalLight,
  type PointLight,
} from 'three';
import { moonReach, system } from '../data/system';
import type { Vec3 } from '../loop/vec';
import type { World } from '../loop/world';
import { wantsLessMotion } from './motion';
import { tellProgress } from './pageHooks';
import { Judge, STEPS } from './quality';
import { lightFor, mainLight, needsShadows, SUN, SUN_DISTANCE } from './sun';
import { starHeat } from './supernova';

interface Props {
  world: World;
  /** The body you see up close, or null when you see everything. */
  lookAt: string | null;
  /** The graphics card is done preparing. */
  onReady: () => void;
  /** The picture has to get this sharp from now on, to keep up. */
  onSharpness: (sharpness: number) => void;
}

/** One strong light, as in space, the red star itself, and panels for the metal to reflect. */
export function Lights({ world, lookAt, onReady, onSharpness }: Props) {
  return (
    <>
      <Studio onReady={onReady} />
      <MainLight world={world} lookAt={lookAt} onSharpness={onSharpness} />
      <StarLight world={world} />
    </>
  );
}

/** How far from the star the shadows have to reach to cover all orbits. */
const ALL_ORBITS = 21;
/** Higher moves the shadows to another planet faster. */
const MOVE_SPEED = 4;

/**
 * The main light, and the only one with shadows. For those, the graphics card first takes a picture of
 * the scene from the side of the light: whatever is not on it is in the shadow. That picture has a
 * fixed number of pixels. So when you look at one planet, it only shows that planet and its moons. Then
 * the edges are fine, and a shadow glides instead of going from pixel to pixel.
 *
 * It is only made while something is broken, being printed or hit. The shadow of a whole ball is worked
 * out in surface.ts (`pastOthers`): that is sharper, and costs much less.
 *
 * It also watches how long the frames take, and makes the picture simpler when the computer can't keep
 * up. See quality.ts.
 */
function MainLight({ world, lookAt, onSharpness }: Omit<Props, 'onReady'>) {
  const light = useRef<DirectionalLight>(null);
  const [calm] = useState(wantsLessMotion);
  const [judge] = useState(() => new Judge(devicePixelRatio));
  /** The middle of the part with shadows, and how far it reaches. */
  const area = useRef({ middle: new Vector3(), reach: ALL_ORBITS });

  useFrame((_, elapsed) => {
    if (!light.current) return;
    const { shadow, position, target } = light.current;
    if (judge.watch(elapsed)) onSharpness(STEPS[judge.step].sharpness);
    // When you see everything, they are only for the star.
    const spec = system.find(({ id, orbit }) => (lookAt ? id === lookAt : !orbit))!;
    mainLight.hasShadows = STEPS[judge.step].shadows && needsShadows(spec, world);
    // Switching them off for real would mean preparing every material again.
    shadow.intensity = mainLight.hasShadows ? 1 : 0;
    shadow.autoUpdate = mainLight.hasShadows;

    const now = area.current;
    const part = calm ? 1 : 1 - Math.exp(-MOVE_SPEED * Math.min(elapsed, 0.1)); // with the camera, at once
    goal.set(...(lookAt ? world.actual.bodies[lookAt].position : CENTRE));
    now.middle.lerp(goal, part);
    now.reach += ((lookAt ? 1.3 * moonReach(lookAt) : ALL_ORBITS) - now.reach) * part;
    target.position.copy(now.middle);
    target.updateMatrixWorld();
    mainLight.from.lerp(lightFor(spec, world.actual, goal), part).normalize();
    position.copy(mainLight.from).multiplyScalar(SUN_DISTANCE).add(now.middle);
    const { camera } = shadow;
    [camera.left, camera.right, camera.bottom, camera.top] = [-now.reach, now.reach, -now.reach, now.reach];
    camera.updateProjectionMatrix();
    // Looks for shadows a bit above the ground, or the ground would be in its own shadow.
    shadow.normalBias = 0.0024 * now.reach;
  });

  return (
    <directionalLight
      ref={light}
      position={SUN}
      intensity={3.4}
      color="#FFFAF4"
      castShadow
      shadow-mapSize={[2048, 2048]}
      shadow-camera-near={1}
      shadow-camera-far={56}
      shadow-radius={5}
    />
  );
}

const CENTRE: Vec3 = [0, 0, 0];
const goal = new Vector3(); // made once, so there is nothing to clean up on every frame

/** Light panels of the studio: position, width, height, brightness. They all face the middle. */
const PANELS: [position: [number, number, number], width: number, height: number, brightness: number][] = [
  [[-6, 7, 5], 7, 5, 5], // a big soft one, on the same side as the main light
  [[8, 2, 1], 2, 9, 3.5], // a tall narrow one, for an edge of light on the dark side
  [[0, -8, 2], 12, 12, 0.35], // a little light bouncing back from below
  [[0, 3, -9], 14, 5, 0.6],
  [[-6, -2, 7], 1.2, 7, 7], // two narrow ones, low in front: the bright lines along the brass
  [[5, -3, 7], 0.7, 6, 9],
];

/**
 * Something for the metal of the nozzle to reflect. Three.js looks around once from the middle of a
 * small room with light panels, and uses what it saw as the surroundings of every body.
 * This replaces the photo of a studio that is normally used for this.
 *
 * It calls `onReady` once the graphics card can draw everything.
 */
function Studio({ onReady }: { onReady: () => void }) {
  const { gl, scene, camera } = useThree();

  useEffect(() => {
    const room = new Room();
    for (const [position, width, height, brightness] of PANELS) {
      const colour = new Color('#F4F6F7').multiplyScalar(brightness);
      const panel = new Mesh(
        new PlaneGeometry(width, height),
        new MeshBasicMaterial({ color: colour, side: DoubleSide }),
      );
      panel.position.set(...position);
      panel.lookAt(0, 0, 0);
      room.add(panel);
    }
    const photographer = new PMREMGenerator(gl);
    const surroundings = photographer.fromScene(room, 0.03);
    photographer.dispose();
    scene.environment = surroundings.texture;
    scene.environmentIntensity = 1.7;
    // Prepares every material now, also of things that are still hidden, like the nozzle and the
    // black hole. Otherwise the picture stutters the first time one of them appears.
    gl.compile(scene, camera);
    // That takes a few seconds the first time. The graphics card does it in the background, but only
    // as long as nothing is drawn: then the whole page would stand still until it is done.
    let timer: ReturnType<typeof setTimeout>;
    const programs = gl.info.programs as unknown as { isReady(): boolean }[]; // the types don't know it
    const look = () => {
      const ready = programs.filter((program) => program.isReady()).length;
      tellProgress('programs', ready / programs.length);
      if (ready === programs.length) onReady();
      else timer = setTimeout(look, 50);
    };
    look();
    return () => {
      clearTimeout(timer);
      surroundings.dispose();
    };
  }, [gl, scene, camera, onReady]);

  return null;
}

/** Light from the star. It is as bright as the star is complete, so an outage goes dark. */
function StarLight({ world }: { world: World }) {
  const light = useRef<PointLight>(null);
  const [calm] = useState(wantsLessMotion);

  useFrame(() => {
    if (!light.current) return;
    const { bodies, supernova, blackHole } = world.actual;
    const star = world.desired.find((spec) => spec.orbit === null);
    const pieces = star ? bodies[star.id].placedAt : [null]; // no star at all when vicLab is down for real
    const complete = pieces.includes(null) ? pieces.filter((placedAt) => placedAt !== null).length / pieces.length : 1;

    // One flash that lights the planets from the inside out. Skipped with reduced motion.
    const flash = calm || !blackHole ? 0 : 500 * Math.exp(-blackHole.age * 3.5);
    light.current.intensity = 26 * complete * (supernova ? starHeat(supernova.progress) ** 0.5 : 1) + flash;
  });
  // It gets weaker with distance. Real light has a decay of 2, but then the outer planets get nothing.
  return <pointLight ref={light} color="#FF8468" decay={1.5} />;
}
