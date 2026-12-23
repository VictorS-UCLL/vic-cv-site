import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, Matrix4, MeshStandardMaterial, Quaternion, Vector3, type Group, type InstancedMesh } from 'three';
import type { BodySpec } from '../data/system';
import { RINGS, type PieceShape } from '../loop/pieces';
import { COOLING_SECONDS, type ActualState, type BodyState } from '../loop/state';
import { length, type Vec3 } from '../loop/vec';
import type { World } from '../loop/world';
import { createHotLine, createPiece } from './wedge';

/** Reserved: this orange means "being printed right now" and nothing else. */
const HOT = '#FF6A2B';
/** How long a new piece takes to rise to its full height. */
const LAYING_SECONDS = 0.1;
/** The star shines a little by itself, so its shaded side never goes dark. */
const STAR_GLOW = 0.3;

/** Like a real print: a smooth skin on the outside, darker infill on the inside. */
const SKIN = new Color(1, 1, 1);
const INFILL = new Color(0.42, 0.42, 0.42);

const UP = new Vector3(0, 1, 0);
const NOTHING = new Matrix4().makeScale(0, 0, 0);
// Scratch objects, reused for every piece so that drawing a frame allocates nothing.
const matrix = new Matrix4();
const part = new Matrix4();
const position = new Vector3();
const rotation = new Quaternion();
const scale = new Vector3();

interface Props {
  world: World;
  spec: BodySpec;
  /** Called with the clicked spot, measured from the centre, and the direction you look in. */
  onHit: (spot: Vec3, view: Vec3) => void;
}

/** Draws one body from the actual state. It decides nothing. */
export function Body({ world, spec, onHit }: Props) {
  const group = useRef<Group>(null);
  // One mesh per ring, because the pieces of a ring share a shape.
  const pieces = useRef<InstancedMesh[]>([]);
  const chunks = useRef<InstancedMesh[]>([]);
  const hotLine = useRef<InstancedMesh>(null);

  const shapes = world.shapes[spec.id];
  const perRing = shapes.length / RINGS;
  const inPlace = useMemo(() => shapes.map((shape) => placeOf(shape, 1)), [shapes]);
  const geometries = useMemo(
    () => Array.from({ length: RINGS }, (_, ring) => createPiece(ring, spec.wedges)),
    [spec.wedges],
  );
  const line = useMemo(() => createHotLine(spec.wedges), [spec.wedges]);
  // These multiply the filament colour. A piece deeper than about a quarter in is infill.
  const shades = useMemo(
    () => shapes.map((shape) => (length(shape.centre) > 0.72 * spec.radius ? SKIN : INFILL)),
    [shapes, spec.radius],
  );
  const plastic = useMemo(
    () => new MeshStandardMaterial({ color: spec.colour, emissive: spec.colour, emissiveIntensity: 0, roughness: 0.85 }),
    [spec.colour],
  );

  useLayoutEffect(() => {
    shapes.forEach((shape, i) => {
      const slot = Math.floor(i / RINGS);
      pieces.current[shape.ring].setColorAt(slot, shades[i]);
      // Loose chunks get their colours while flying. Setting one now makes the graphics card
      // prepare for colours at the start, instead of stuttering at the first impact.
      chunks.current[shape.ring].setColorAt(slot, shades[i]);
    });
  }, [shapes, shades]);

  useFrame(() => {
    const { actual } = world;
    const body = actual.bodies[spec.id];
    if (!group.current || !hotLine.current) return;

    group.current.position.set(...body.position);
    if (spec.orbit === null) {
      group.current.scale.setScalar(swell(actual));
      plastic.emissiveIntensity = STAR_GLOW + (actual.supernova?.progress ?? 0) ** 2;
    }
    drawPieces(pieces.current, shapes, inPlace, body, actual.time);
    drawHotLine(hotLine.current, shapes, body, actual.time);
    drawChunks(chunks.current, shapes, shades, inPlace, body);
  });

  function clicked(event: ThreeEvent<MouseEvent>) {
    event.stopPropagation();
    const [x, y, z] = world.actual.bodies[spec.id].position;
    onHit([event.point.x - x, event.point.y - y, event.point.z - z], event.ray.direction.toArray());
  }

  // Culling is off because Three.js measures an instanced mesh once and then trusts it.
  return (
    <>
      <group ref={group}>
        {geometries.map((geometry, ring) => (
          <instancedMesh
            key={ring}
            ref={(mesh) => void (mesh && (pieces.current[ring] = mesh))}
            args={[geometry, plastic, perRing]}
            frustumCulled={false}
          />
        ))}
        {/* A basic material ignores the lights, so the orange is exact on the dark side too. */}
        <instancedMesh ref={hotLine} args={[line, undefined, perRing]} frustumCulled={false}>
          <meshBasicMaterial color={HOT} />
        </instancedMesh>
        {/* An invisible ball catches the clicks. It is exactly as big as the body, so the meteor
            goes in where you clicked, and it still works when half of the body is gone. */}
        <mesh
          visible={false}
          onClick={clicked}
          onPointerOver={() => (document.body.style.cursor = 'pointer')}
          onPointerOut={() => (document.body.style.cursor = '')}
        >
          <sphereGeometry args={[spec.radius, 48, 32]} />
        </mesh>
      </group>
      {/* Outside the group: once a chunk breaks off, it no longer travels with the planet.
          There is room for every piece, because loose chunks can all come from one ring. */}
      {geometries.map((geometry, ring) => (
        <instancedMesh
          key={ring}
          ref={(mesh) => void (mesh && (chunks.current[ring] = mesh))}
          args={[geometry, plastic, shapes.length]}
          frustumCulled={false}
        />
      ))}
    </>
  );
}

/** Where a piece sits in its body. `laid` runs from 0 to 1 while it rises from its base. */
function placeOf(shape: PieceShape, laid: number, target = new Matrix4()): Matrix4 {
  position.set(0, shape.y - (shape.height / 2) * (1 - laid), 0);
  rotation.setFromAxisAngle(UP, shape.angle);
  scale.set(shape.radius, shape.height * laid, shape.radius);
  return target.compose(position, rotation, scale);
}

/** Before it blows, the star swells and then falls in on itself for a moment. */
function swell({ supernova }: ActualState): number {
  if (!supernova) return 1;
  const t = supernova.progress;
  return t < 0.85 ? 1 + 0.25 * (t / 0.85) ** 2 : 1.25 - 0.75 * ((t - 0.85) / 0.15);
}

function drawPieces(meshes: InstancedMesh[], shapes: PieceShape[], inPlace: Matrix4[], body: BodyState, time: number) {
  shapes.forEach((shape, i) => {
    const placedAt = body.placedAt[i];
    let place = NOTHING; // missing: draw it with no size
    if (placedAt !== null) {
      // Never quite flat: a piece without height would flicker against the layer below it.
      const laid = Math.max((time - placedAt) / LAYING_SECONDS, 0.25);
      place = laid >= 1 ? inPlace[i] : placeOf(shape, laid, matrix);
    }
    // Pieces are numbered ring by ring within a wedge, so every third one is in the same ring.
    meshes[shape.ring].setMatrixAt(Math.floor(i / RINGS), place);
  });
  for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
}

/** Marks the wall where it was just printed. The line gets thinner as it cools down. */
function drawHotLine(mesh: InstancedMesh, shapes: PieceShape[], body: BodyState, time: number) {
  let count = 0;
  shapes.forEach((shape, i) => {
    const placedAt = body.placedAt[i];
    if (placedAt === null || shape.ring !== RINGS - 1) return;
    const heat = 1 - (time - placedAt) / COOLING_SECONDS;
    if (heat <= 0) return;

    position.set(0, shape.y, 0);
    rotation.setFromAxisAngle(UP, shape.angle);
    scale.set(shape.radius, shape.height * heat, shape.radius);
    mesh.setMatrixAt(count++, matrix.compose(position, rotation, scale));
  });
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true;
}

function drawChunks(
  meshes: InstancedMesh[],
  shapes: PieceShape[],
  shades: Color[],
  inPlace: Matrix4[],
  body: BodyState,
) {
  for (const mesh of meshes) mesh.count = 0;
  for (const chunk of body.debris) {
    // Read from the bottom up: move the middle of the chunk to the origin so that it tumbles
    // around itself, then turn it, shrink it and put it where it has flown to.
    position.set(...chunk.position);
    rotation.setFromAxisAngle(scale.set(...chunk.spinAxis), chunk.angle);
    matrix.compose(position, rotation, scale.setScalar(chunk.size));
    matrix.multiply(part.makeTranslation(-chunk.centre[0], -chunk.centre[1], -chunk.centre[2]));

    // The pieces of a chunk keep their place next to each other, so they move as one lump.
    for (const piece of chunk.pieces) {
      const mesh = meshes[shapes[piece].ring];
      mesh.setColorAt(mesh.count, shades[piece]);
      mesh.setMatrixAt(mesh.count++, part.multiplyMatrices(matrix, inPlace[piece]));
    }
  }
  for (const mesh of meshes) {
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
}
