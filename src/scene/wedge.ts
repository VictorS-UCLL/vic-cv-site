import { BufferGeometry, Float32BufferAttribute } from 'three';
import { RINGS } from '../loop/pieces';

/** A shape seen from the side: [distance from the axis, height], counter-clockwise. */
type Outline = [out: number, height: number][];

/**
 * A piece of the outer wall bulges like a squeezed line of filament. Where two layers meet,
 * that leaves the groove you see as a layer line. All other sides stay flat, so neighbours
 * close up tightly.
 */
function pieceOutline(ring: number): Outline {
  const inner = ring / RINGS;
  const outer = (ring + 1) / RINGS;
  if (ring < RINGS - 1) {
    return [
      [inner, -0.5],
      [outer, -0.5],
      [outer, 0.5],
      [inner, 0.5],
    ];
  }
  return [
    [inner, -0.5],
    [0.965, -0.5],
    [0.99, -0.35],
    [1, -0.12],
    [1, 0.12],
    [0.99, 0.35],
    [0.965, 0.5],
    [inner, 0.5],
  ];
}

/** The hot line: a thin strip along the outer top edge of a piece. */
const HOT_LINE: Outline = [
  [0.94, 0.3],
  [1.015, 0.3],
  [1.015, 0.75],
  [0.94, 0.75],
];

/** Straight steps used to approximate the curve of one wedge. */
const STEPS = 3;

/**
 * Sweeps an outline part of the way around the vertical axis, like a slice of cake.
 * The result fits a layer of radius 1 and height 1. All pieces in the same ring share one
 * shape, stretched to the size of their layer. That is what makes instancing possible:
 * hundreds of pieces, one draw call.
 */
function sweep(outline: Outline, wedges: number): BufferGeometry {
  const points: number[] = [];

  const corner = (index: number, step: number) => {
    const [out, height] = outline[index % outline.length];
    const angle = (step / STEPS) * ((2 * Math.PI) / wedges);
    return [Math.cos(angle) * out, height, -Math.sin(angle) * out];
  };

  // The skin: two triangles for every edge of the outline, at every step.
  for (let step = 0; step < STEPS; step++) {
    for (let i = 0; i < outline.length; i++) {
      const a = corner(i, step);
      const b = corner(i, step + 1);
      const c = corner(i + 1, step + 1);
      const d = corner(i + 1, step);
      points.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  }

  // The two cut sides: the outline itself, filled in as a fan of triangles.
  for (let i = 1; i < outline.length - 1; i++) {
    points.push(...corner(0, 0), ...corner(i, 0), ...corner(i + 1, 0));
    points.push(...corner(0, STEPS), ...corner(i + 1, STEPS), ...corner(i, STEPS));
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals(); // no shared corners, so every face stays crisp and flat
  return geometry;
}

export const createPiece = (ring: number, wedges: number) => sweep(pieceOutline(ring), wedges);
export const createHotLine = (wedges: number) => sweep(HOT_LINE, wedges);
