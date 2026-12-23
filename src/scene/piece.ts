import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { RINGS } from '../loop/pieces';

/** Straight steps used for the curve of one wedge. Layers are turned by 2/5 of a wedge (see
    pieces.ts), so with 5 steps the corners of two layers meet and no gaps show between them. */
const STEPS = 5;
/** Straight steps used for the curve of the outside, from the bottom of a layer to the top. */
const ROWS = 3;

/** A corner of a piece: how far out (0 to 1), how high in its layer (-0.5 to 0.5), how far round. */
type Corner = [out: number, height: number, angle: number];

/**
 * The shape shared by all pieces of one ring. It is still straight and has no real size: the
 * graphics card bends it to its own layer (see `bend` in surface.ts), so that all pieces
 * together make a perfect ball. That is what makes instancing possible: hundreds of pieces that
 * all have a different shape, in one draw call.
 */
export function createPiece(ring: number, wedges: number): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = []; // as outwards, up and along the circle
  const skin: number[] = []; // 1 on the outside of the planet, 0 where it was broken open

  const inner = ring / RINGS;
  const outer = (ring + 1) / RINGS;
  const wedge = (2 * Math.PI) / wedges;
  const isOutside = ring === RINGS - 1;

  function triangle(corners: [Corner, Corner, Corner], normal: Vector3, isSkin: boolean) {
    const [a, b, c] = corners.map(roughly);
    const facing = b.clone().sub(a).cross(c.clone().sub(a));
    if (facing.length() < 1e-9) return; // flat, for example at the axis
    // The graphics card only draws triangles that go counter-clockwise.
    const angle = (corners[0][2] + corners[1][2] + corners[2][2]) / 3;
    const [x, z] = [Math.cos(angle), -Math.sin(angle)];
    const outwards = new Vector3(x * normal.x + z * normal.z, normal.y, z * normal.x - x * normal.z);
    const ordered = facing.dot(outwards) > 0 ? corners : [corners[0], corners[2], corners[1]];
    for (const corner of ordered) {
      positions.push(...corner);
      normals.push(normal.x, normal.y, normal.z);
      skin.push(isSkin ? 1 : 0);
    }
  }
  function square(a: Corner, b: Corner, c: Corner, d: Corner, normal: Vector3, isSkin = false) {
    triangle([a, b, c], normal, isSkin);
    triangle([a, c, d], normal, isSkin);
  }

  const heights = Array.from({ length: ROWS + 1 }, (_, row) => row / ROWS - 0.5);
  for (let step = 0; step < STEPS; step++) {
    const from = (step / STEPS) * wedge;
    const to = ((step + 1) / STEPS) * wedge;
    square([inner, 0.5, from], [outer, 0.5, from], [outer, 0.5, to], [inner, 0.5, to], UP);
    square([inner, -0.5, from], [outer, -0.5, from], [outer, -0.5, to], [inner, -0.5, to], DOWN);
    for (let row = 0; row < ROWS; row++) {
      const [low, high] = [heights[row], heights[row + 1]];
      square([outer, low, from], [outer, low, to], [outer, high, to], [outer, high, from], OUT, isOutside);
      square([inner, low, from], [inner, low, to], [inner, high, to], [inner, high, from], IN);
    }
  }
  for (let row = 0; row < ROWS; row++) {
    const [low, high] = [heights[row], heights[row + 1]];
    square([inner, low, 0], [outer, low, 0], [outer, high, 0], [inner, high, 0], BACK);
    square([inner, low, wedge], [outer, low, wedge], [outer, high, wedge], [inner, high, wedge], ON);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('skin', new Float32BufferAttribute(skin, 1));
  return geometry;
}

const UP = new Vector3(0, 1, 0);
const DOWN = new Vector3(0, -1, 0);
const OUT = new Vector3(1, 0, 0);
const IN = new Vector3(-1, 0, 0);
const ON = new Vector3(0, 0, 1);
const BACK = new Vector3(0, 0, -1);

/** Where a corner ends up, close enough to see which way a triangle faces. */
const roughly = ([out, height, angle]: Corner) => new Vector3(Math.cos(angle) * out, height, -Math.sin(angle) * out);
