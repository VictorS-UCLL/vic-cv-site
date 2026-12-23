import { BufferGeometry, Float32BufferAttribute } from 'three';
import { RINGS } from '../loop/pieces';

/**
 * One point of a shape seen from the side. The outline runs counter-clockwise.
 * `shade` darkens a point: little light reaches the bottom of a groove.
 */
interface Point {
  out: number;
  height: number;
  shade: number;
  /** Which way the surface faces here, in degrees above the horizon. Only for round parts. */
  tilt?: number;
}

/** About how flat a layer is. Needed because shapes are stretched to the size of their layer. */
const LAYER_HEIGHT = 0.05;

/** The outer wall: a line of filament, squeezed round by the nozzle, with a groove on each side. */
const BEAD: Point[] = [
  { out: 0.968, height: -0.5, shade: 0.3, tilt: -72 },
  { out: 0.99, height: -0.36, shade: 0.72, tilt: -42 },
  { out: 1, height: 0, shade: 1, tilt: 0 },
  { out: 0.99, height: 0.36, shade: 0.85, tilt: 42 },
  { out: 0.968, height: 0.5, shade: 0.45, tilt: 72 },
];

function pieceOutline(ring: number): Point[] {
  const inner = ring / RINGS;
  const outer = (ring + 1) / RINGS;
  const wall = ring === RINGS - 1 ? BEAD : [flat(outer, -0.5), flat(outer, 0.5)];
  return [flat(inner, -0.5), ...wall, flat(inner, 0.5)];
}

const flat = (out: number, height: number): Point => ({ out, height, shade: 1 });

/** The hot line: a thin strip along the outer top edge of a piece. */
const HOT_LINE = [flat(0.94, 0.3), flat(1.012, 0.3), flat(1.012, 0.75), flat(0.94, 0.75)];

/** Straight steps used to approximate the curve of one wedge. */
const STEPS = 3;

/**
 * Sweeps an outline part of the way around the vertical axis, like a slice of cake.
 * The result fits a layer of radius 1 and height 1. All pieces in the same ring share one
 * shape, stretched to the size of their layer. That is what makes instancing possible:
 * hundreds of pieces, one draw call.
 */
function sweep(outline: Point[], wedges: number): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = []; // which way the surface faces, for the light
  const colours: number[] = [];
  const wedgeAngle = (2 * Math.PI) / wedges;

  function vertex({ out, height, shade }: Point, angle: number, [nx, ny, nz]: number[]) {
    positions.push(Math.cos(angle) * out, height, -Math.sin(angle) * out);
    normals.push(nx, ny, nz);
    colours.push(shade, shade, shade);
  }

  // The skin: two triangles for every edge of the outline, at every step. Neighbours agree on
  // which way they face, so the wall looks round although it is made of flat triangles.
  outline.forEach((from, i) => {
    const to = outline[(i + 1) % outline.length];
    const isRound = from.tilt !== undefined && to.tilt !== undefined;
    const corner = (point: Point, step: number) => {
      const angle = (step / STEPS) * wedgeAngle;
      const tilt = ((point.tilt ?? 0) * Math.PI) / 180;
      const [sideways, up] = isRound
        ? [Math.cos(tilt), Math.sin(tilt) * LAYER_HEIGHT]
        : [to.height - from.height, from.out - to.out];
      vertex(point, angle, [Math.cos(angle) * sideways, up, -Math.sin(angle) * sideways]);
    };
    for (let step = 0; step < STEPS; step++) {
      corner(from, step);
      corner(from, step + 1);
      corner(to, step + 1);
      corner(from, step);
      corner(to, step + 1);
      corner(to, step);
    }
  });

  // The two cut sides: the outline itself, filled in as a fan of triangles.
  const endFacing = [-Math.sin(wedgeAngle), 0, -Math.cos(wedgeAngle)];
  for (let i = 1; i < outline.length - 1; i++) {
    for (const point of [outline[0], outline[i], outline[i + 1]]) vertex(point, 0, [0, 0, 1]);
    for (const point of [outline[0], outline[i + 1], outline[i]]) vertex(point, wedgeAngle, endFacing);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  return geometry;
}

export const createPiece = (ring: number, wedges: number) => sweep(pieceOutline(ring), wedges);
export const createHotLine = (wedges: number) => sweep(HOT_LINE, wedges);
