import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useMemo, useRef, useState, type RefObject } from 'react';
import { InstancedBufferAttribute, Matrix4, Quaternion, Vector3, type Group, type InstancedMesh, type Mesh } from 'three';
import type { BodySpec } from '../data/system';
import { holdBody, releaseBody, throwBody } from '../loop/drift';
import { RINGS, type PieceShape } from '../loop/pieces';
import { COOLING_SECONDS, isNewVersion, isStanding, type ActualState, type BodyState } from '../loop/state';
import { add, length, scale as multiply, subtract, unit, type Vec3 } from '../loop/vec';
import type { World } from '../loop/world';
import { wantsLessMotion } from './motion';
import { createPiece } from './piece';
import { starHeat, starSize } from './supernova';
import { ballsBefore, familyOf, isBall, lightFor, mainLight, rodAt, WARM_UP_SECONDS } from './sun';
import { createSurface } from './surface';
import type { Faded } from './Focus';
import type { Textures } from './textures';
import { distanceOutOfSight, Hand, isHard } from './throwing';
import { isShot, whenHeld } from './trigger';

/** How long a new piece takes to rise to its full height. */
const LAYING_SECONDS = 0.1;
/** The inside of a broken planet glows this long before it is cold rock. */
const GLOW_SECONDS = 1.6;
/** Moving the mouse less than this while pressing, in pixels, is a click and not a drag. */
const CLICK_PLAY = 5;
/** A planet that leaves the screen flies at least and at most this fast, so you can see it go. */
const THROW_SPEED = [12, 30];
/** And one that was thrown too softly for that glides at most this fast, so it stays in view. */
const GLIDE_SPEED = 9;

const NOTHING = new Matrix4().makeScale(0, 0, 0);
// Scratch objects, reused for every piece so that drawing a frame allocates nothing.
const home = new Matrix4();
const matrix = new Matrix4();
const part = new Matrix4();
const position = new Vector3();
const rotation = new Quaternion();
const scale = new Vector3();

interface Props {
  world: World;
  spec: BodySpec;
  textures: Textures;
  faded: RefObject<Faded>;
  /** In Explore mode a planet can be dragged off its orbit. */
  canDrag: boolean;
  /** A simple click. */
  onPick: () => void;
  /** A shot: the spot that was hit, measured from the centre, and the direction you look in. */
  onHit: (spot: Vec3, view: Vec3) => void;
}

/** Draws one body from the actual state. It decides nothing. */
export function Body({ world, spec, textures, faded, canDrag, onPick, onHit }: Props) {
  const group = useRef<Group>(null);
  const whole = useRef<Mesh>(null);
  // One mesh per ring, because the pieces of a ring share a shape.
  const meshes = useRef<InstancedMesh[]>([]);
  const outsides = useRef<InstancedMesh[]>([]);
  const [calm] = useState(wantsLessMotion);
  // A moon starts with the middle of its map towards its planet.
  const days = useRef(spec.moonOf ? -spec.orbit!.startAngle / (2 * Math.PI) - 0.25 : 0);
  /** While the mouse is down: where it went down, and from there to the middle of the body. */
  const grip = useRef<{ x: number; y: number; toCentre: Vec3; hand: Hand }>(null);
  /** True when a finger was held down. The browser may still call that a click afterwards. */
  const wasHeld = useRef(false);
  const { camera, size } = useThree();

  const shapes = world.shapes[spec.id];
  const perRing = shapes.length / RINGS;
  const family = useMemo(() => familyOf(spec), [spec]);
  const surface = useMemo(() => createSurface(spec, textures), [spec, textures]);
  const geometries = useMemo(
    () => Array.from({ length: RINGS }, (_, ring) => createPieces(shapes.filter((shape) => shape.ring === ring), ring, spec.wedges)),
    [shapes, spec.wedges],
  );

  useFrame((_, elapsed) => {
    const { actual } = world;
    const body = actual.bodies[spec.id];
    const { uniforms } = surface;
    if (!group.current || !whole.current) return;

    group.current.position.set(...body.position);
    group.current.scale.setScalar(spec.orbit || !actual.supernova ? 1 : starSize(actual.supernova.progress));

    // A body that is whole and cold is drawn as one smooth ball. That looks the same as all its
    // pieces together, and it saves the graphics card a lot of work.
    // Going through all pieces of all bodies on every frame would be a waste: the loop knows it.
    const isWhole = isBall(spec, world);
    const showPieces = !isWhole || actual.time < WARM_UP_SECONDS;
    const fading = faded.current[spec.id] ?? 0;
    surface.fade(fading);
    group.current.visible = fading < 1;
    whole.current.visible = isWhole;
    // The drawn shadows only fit when they are made by light from the same side as its own.
    const isLitAlike = lightFor(spec, actual, uniforms.sun.value).dot(mainLight.from) > 0.99;
    uniforms.othersCount.value = ballsBefore(spec, family, uniforms.sun.value, world, uniforms.others.value);
    const hasShadows = mainLight.hasShadows && isLitAlike && fading < 0.5;
    whole.current.castShadow = whole.current.receiveShadow = hasShadows;
    const rod = hasShadows ? undefined : rodAt(spec);
    uniforms.rodThick.value = rod?.thick ?? 0;
    if (rod) {
      uniforms.rodFrom.value.copy(rod.from);
      uniforms.rodTo.value.copy(rod.to);
    }
    for (const mesh of meshes.current) {
      mesh.visible = showPieces && fading < 1;
      mesh.castShadow = mesh.receiveShadow = hasShadows;
    }
    outsides.current.forEach((mesh, ring) => {
      mesh.visible = showPieces && fading > 0 && fading < 1;
      mesh.instanceMatrix = meshes.current[ring].instanceMatrix; // the same pieces in the same places
    });

    // The planet turns around its axis. While it is in pieces it doesn't: every piece has to
    // keep its own part of the map.
    if (isWhole && !calm) days.current += elapsed / surface.day;
    surface.turnTo(days.current);
    uniforms.time.value = calm ? 0 : actual.time;
    const hasCrater = !isWhole && body.placedAt.includes(null) && isStanding(body);
    uniforms.ragged.value = hasCrater || body.debris.length > 0 ? 1 : 0;
    uniforms.scorched.value = hasCrater ? 1 : 0;
    uniforms.molten.value = Math.exp(-(body.debris[0]?.age ?? Infinity) / GLOW_SECONDS);
    if (!spec.orbit) {
      // The star lights up slowly once its last piece is in, and flares before it explodes.
      const goal = isWhole ? 1 : 0.3;
      uniforms.burning.value += (goal - uniforms.burning.value) * Math.min(elapsed * 2, 1);
      if (actual.supernova) uniforms.burning.value = starHeat(actual.supernova.progress);
    }

    if (showPieces) drawPieces(meshes.current, shapes, body, group.current, actual, spec.id);
  });

  /** Three.js also finds things that are invisible, so a faded planet has to let clicks through. */
  const isThere = () => (faded.current[spec.id] ?? 0) < 0.5;

  function clicked(event: ThreeEvent<MouseEvent>) {
    if (!isThere()) return;
    event.stopPropagation();
    if (event.delta > CLICK_PLAY || wasHeld.current) return; // that was a drag, or a shot already
    if (isShot(event.nativeEvent)) shoot(event);
    else onPick();
  }

  function shoot(event: ThreeEvent<MouseEvent>) {
    const spot = subtract(event.point.toArray(), world.actual.bodies[spec.id].position);
    // The planet may have moved on while a finger was held down, so put the spot back on it.
    onHit(multiply(unit(spot), spec.radius), event.ray.direction.toArray());
  }

  function pressed(event: ThreeEvent<PointerEvent>) {
    if (!isThere()) return;
    event.stopPropagation();
    wasHeld.current = false;
    if (event.nativeEvent.pointerType === 'touch') {
      whenHeld(event.nativeEvent, () => {
        wasHeld.current = true;
        grip.current = null; // it can't be dragged any more
        shoot(event);
      });
    }
    if (!canDrag || !spec.orbit || spec.moonOf) return;
    // From now on this body gets all the mouse moves, even when the mouse is faster than it.
    (event.target as Element).setPointerCapture(event.pointerId);
    const from = world.actual.bodies[spec.id].position;
    const hand = new Hand();
    hand.moved(event.clientX, event.clientY, from, event.nativeEvent.timeStamp);
    grip.current = { x: event.clientX, y: event.clientY, toCentre: subtract(from, pointedAt(event)), hand };
  }

  function dragged(event: ThreeEvent<PointerEvent>) {
    if (!grip.current) return;
    const { x, y, toCentre, hand } = grip.current;
    const isHeld = world.actual.bodies[spec.id].held;
    if (!isHeld && Math.hypot(event.clientX - x, event.clientY - y) < CLICK_PLAY) return;
    const to = add(pointedAt(event), toCentre);
    holdBody(world, spec.id, to);
    hand.moved(event.clientX, event.clientY, to, event.nativeEvent.timeStamp);
  }

  function letGo(event: ThreeEvent<PointerEvent>) {
    if (!grip.current) return;
    const speed = grip.current.hand.speed(event.nativeEvent.timeStamp);
    grip.current = null;
    const { held, position: from } = world.actual.bodies[spec.id];
    if (!held || !speed) return releaseBody(world, spec.id);

    const way = unit(speed.velocity);
    const fast = length(speed.velocity);
    if (!isHard(speed.pixels, size)) {
      return throwBody(world, spec.id, multiply(way, Math.min(fast, GLIDE_SPEED)), null);
    }
    const visible = Math.min(Math.max(fast, THROW_SPEED[0]), THROW_SPEED[1]);
    throwBody(world, spec.id, multiply(way, visible), distanceOutOfSight(from, way, spec.radius, camera));
  }

  return (
    <>
      <group ref={group}>
        <mesh ref={whole} material={surface.whole} customDepthMaterial={surface.shadow} castShadow receiveShadow>
          <sphereGeometry args={spec.moonOf ? [spec.radius, 48, 32] : [spec.radius, 128, 96]} />
        </mesh>
        {/* An invisible ball catches the clicks. It is exactly as big as the body, so the meteor
            goes in where you clicked, and it still works when half of the body is gone. Around a
            moon it is bigger, or you would hardly hit one. */}
        <mesh
          visible={false}
          onClick={clicked}
          onPointerDown={pressed}
          onPointerMove={dragged}
          onPointerUp={letGo}
          onLostPointerCapture={letGo}
          onPointerOver={() => isThere() && (document.body.style.cursor = 'pointer')}
          onPointerOut={() => (document.body.style.cursor = '')}
        >
          <sphereGeometry args={[spec.radius * (spec.moonOf ? 1.6 : 1), 48, 32]} />
        </mesh>
      </group>
      {/* Outside the group: once a piece breaks off, it no longer travels with the planet.
          Culling is off because Three.js measures an instanced mesh once and then trusts it. */}
      {/* First only how far away it is, for when it fades. See surface.ts. */}
      {!spec.moonOf &&
        geometries.map((geometry, ring) => (
          <instancedMesh
            key={ring}
            ref={(mesh) => void (mesh && (outsides.current[ring] = mesh))}
            args={[geometry, surface.outside, perRing]}
            frustumCulled={false}
            visible={false}
          />
        ))}
      {geometries.map((geometry, ring) => (
        <instancedMesh
          key={ring}
          ref={(mesh) => void (mesh && (meshes.current[ring] = mesh))}
          args={[geometry, surface.material, perRing]}
          customDepthMaterial={surface.shadow}
          frustumCulled={false}
          castShadow
          receiveShadow
          visible={false}
        />
      ))}
    </>
  );
}

/** The shape of a ring, with a list of where each of its pieces belongs. */
function createPieces(shapes: PieceShape[], ring: number, wedges: number) {
  const geometry = createPiece(ring, wedges);
  const rest = shapes.flatMap(({ y, height, angle }) => [y, height, angle]);
  geometry.setAttribute('rest', new InstancedBufferAttribute(new Float32Array(rest), 3));
  geometry.setAttribute('hot', new InstancedBufferAttribute(new Float32Array(shapes.length), 1));
  geometry.setAttribute('fresh', new InstancedBufferAttribute(new Float32Array(shapes.length), 1));
  return geometry;
}

/** Where the mouse points at in the flat plane that all orbits lie in. */
function pointedAt({ ray }: ThreeEvent<PointerEvent>): Vec3 {
  const origin = ray.origin.toArray();
  const direction = ray.direction.toArray();
  return add(origin, multiply(direction, -origin[1] / direction[1]));
}

/**
 * Gives every piece its place: in the planet, in a chunk that flies around, or nowhere. A piece
 * is only in one of them, because the loop prints nothing while its debris is still flying.
 */
function drawPieces(meshes: InstancedMesh[], shapes: PieceShape[], body: BodyState, planet: Group, actual: ActualState, bodyId: string) {
  const { time } = actual;
  // Pieces are numbered ring by ring within a wedge, so every third one is in the same ring.
  const place = (piece: number, at: Matrix4, heat = 0) => {
    const mesh = meshes[shapes[piece].ring];
    const slot = Math.floor(piece / RINGS);
    mesh.setMatrixAt(slot, at);
    mesh.geometry.attributes.hot.setX(slot, heat);
    mesh.geometry.attributes.fresh.setX(slot, isNewVersion(actual, bodyId, piece) ? 1 : 0);
  };

  home.compose(planet.position, planet.quaternion, planet.scale);
  shapes.forEach((shape, piece) => {
    const placedAt = body.placedAt[piece];
    if (placedAt === null) return place(piece, NOTHING); // missing: draw it with no size
    const age = time - placedAt;
    // Never quite flat: a piece without height would flicker against the layer below it.
    const laid = Math.min(Math.max(age / LAYING_SECONDS, 0.25), 1);
    const bottom = shape.y - shape.height / 2;
    matrix.makeTranslation(0, bottom * (1 - laid), 0).multiply(part.makeScale(1, laid, 1));
    place(piece, laid < 1 ? matrix.premultiply(home) : home, Math.max(1 - age / COOLING_SECONDS, 0));
  });

  for (const chunk of body.debris) {
    // Read from the bottom up: move the middle of the chunk to the origin so that it tumbles
    // around itself, then turn it, shrink it and put it where it has flown to.
    position.set(...chunk.position);
    rotation.setFromAxisAngle(scale.set(...chunk.spinAxis), chunk.angle);
    matrix.compose(position, rotation, scale.setScalar(chunk.size));
    matrix.multiply(part.makeTranslation(-chunk.centre[0], -chunk.centre[1], -chunk.centre[2]));
    // The pieces of a chunk keep their place next to each other, so they move as one lump.
    for (const piece of chunk.pieces) place(piece, matrix);
  }

  for (const mesh of meshes) {
    mesh.instanceMatrix.needsUpdate = true;
    mesh.geometry.attributes.hot.needsUpdate = true;
    mesh.geometry.attributes.fresh.needsUpdate = true;
  }
}
