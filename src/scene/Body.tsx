import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Matrix4, Quaternion, Vector3, type Group, type InstancedMesh } from 'three';
import type { BodySpec } from '../data/system';
import { pieceShapes, type PieceShape, type Vec3 } from '../loop/pieces';
import { COOLING_SECONDS, type BodyState } from '../loop/state';
import { DEBRIS_SECONDS, type World } from '../loop/world';
import { createHotLine, createPiece } from './wedge';

/** Reserved: this orange means "being printed right now" and nothing else. */
const HOT = '#FF6A2B';
/** How long a new piece takes to rise to its full height. */
const LAYING_SECONDS = 0.1;
/** Debris shrinks away at the end of its life instead of popping out of view. */
const SHRINK_SECONDS = 0.6;

const UP = new Vector3(0, 1, 0);
// Scratch objects, reused for every piece so that drawing a frame allocates nothing.
const matrix = new Matrix4();
const part = new Matrix4();
const position = new Vector3();
const rotation = new Quaternion();
const scale = new Vector3();

interface Props {
  world: World;
  spec: BodySpec;
  /** Called with the direction from the centre of the body to the clicked spot. */
  onHit?: (direction: Vec3) => void;
}

/** Draws one body from the actual state. It decides nothing. */
export function Body({ world, spec, onHit }: Props) {
  const group = useRef<Group>(null);
  const pieces = useRef<InstancedMesh>(null);
  const hotLine = useRef<InstancedMesh>(null);
  const debris = useRef<InstancedMesh>(null);
  const shapes = useMemo(() => pieceShapes(spec), [spec]);
  const piece = useMemo(() => createPiece(spec.wedges), [spec.wedges]);
  const line = useMemo(() => createHotLine(spec.wedges), [spec.wedges]);
  const isStar = spec.orbit === null;

  useFrame(() => {
    const body = world.actual.bodies[spec.id];
    group.current?.position.set(...body.position);
    if (pieces.current) drawPieces(pieces.current, shapes, body, world.actual.time);
    if (hotLine.current) drawHotLine(hotLine.current, shapes, body, world.actual.time);
    if (debris.current) drawDebris(debris.current, shapes, body);
  });

  function hit(event: ThreeEvent<MouseEvent>) {
    event.stopPropagation();
    const [x, y, z] = world.actual.bodies[spec.id].position;
    onHit?.([event.point.x - x, event.point.y - y, event.point.z - z]);
  }

  return (
    <>
      <group ref={group}>
        {/* Culling is off because Three.js measures an instanced mesh once and then trusts it. */}
        <instancedMesh ref={pieces} args={[piece, undefined, shapes.length]} frustumCulled={false}>
          <meshStandardMaterial
            roughness={0.85}
            color={spec.colour}
            emissive={isStar ? spec.colour : '#000000'}
            emissiveIntensity={isStar ? 0.3 : 0}
          />
        </instancedMesh>
        {/* A basic material ignores the lights, so the orange is exact on the dark side too. */}
        <instancedMesh ref={hotLine} args={[line, undefined, shapes.length]} frustumCulled={false}>
          <meshBasicMaterial color={HOT} />
        </instancedMesh>
        {onHit && (
          // An invisible ball catches the clicks. It is easier to hit than small wedges, and
          // it still works when half of the planet is gone.
          <mesh
            visible={false}
            onClick={hit}
            onPointerOver={() => (document.body.style.cursor = 'pointer')}
            onPointerOut={() => (document.body.style.cursor = '')}
          >
            <sphereGeometry args={[spec.radius * 1.05, 24, 16]} />
          </mesh>
        )}
      </group>
      {/* Outside the group: once a piece breaks off, it no longer travels with the planet. */}
      <instancedMesh ref={debris} args={[piece, undefined, shapes.length]} frustumCulled={false}>
        <meshStandardMaterial roughness={0.85} color={spec.colour} />
      </instancedMesh>
    </>
  );
}

function drawPieces(mesh: InstancedMesh, shapes: PieceShape[], body: BodyState, time: number) {
  shapes.forEach((shape, i) => {
    const placedAt = body.placedAt[i];
    if (placedAt === null) {
      mesh.setMatrixAt(i, matrix.makeScale(0, 0, 0)); // missing: draw it with no size
      return;
    }
    const laid = Math.min((time - placedAt) / LAYING_SECONDS, 1);
    position.set(0, shape.y - (shape.height / 2) * (1 - laid), 0); // grows up from its base
    rotation.setFromAxisAngle(UP, shape.angle);
    scale.set(shape.radius, shape.height * laid, shape.radius);
    mesh.setMatrixAt(i, matrix.compose(position, rotation, scale));
  });
  mesh.instanceMatrix.needsUpdate = true;
}

/** Marks the pieces that were just printed. The line gets thinner as they cool down. */
function drawHotLine(mesh: InstancedMesh, shapes: PieceShape[], body: BodyState, time: number) {
  let count = 0;
  shapes.forEach((shape, i) => {
    const placedAt = body.placedAt[i];
    if (placedAt === null) return;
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

function drawDebris(mesh: InstancedMesh, shapes: PieceShape[], body: BodyState) {
  mesh.count = body.debris.length;
  body.debris.forEach((piece, i) => {
    const shape = shapes[piece.piece];
    const size = Math.min((DEBRIS_SECONDS - piece.age) / SHRINK_SECONDS, 1);

    // Read from the bottom up: shape the piece, move its middle to the origin so that it
    // tumbles around itself, then turn it, shrink it and put it where it has flown to.
    position.set(...piece.position);
    rotation.setFromAxisAngle(scale.set(...piece.spinAxis), piece.angle);
    matrix.compose(position, rotation, scale.setScalar(size));
    matrix.multiply(part.makeTranslation(-shape.centre[0], -shape.centre[1], -shape.centre[2]));
    position.set(0, shape.y, 0);
    rotation.setFromAxisAngle(UP, shape.angle);
    scale.set(shape.radius, shape.height, shape.radius);
    matrix.multiply(part.compose(position, rotation, scale));

    mesh.setMatrixAt(i, matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
}
