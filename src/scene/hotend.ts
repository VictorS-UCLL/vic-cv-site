// The parts of the nozzle, made the way the real ones are: turned on a lathe, or cut out of a
// plate. Nozzle.tsx puts them together. All four nozzles share these shapes and materials.
//
// Sizes follow a common hotend (the hot part of a 3D printer). Everything is measured from the
// tip, upwards. One unit here is about 70 mm there.

import {
  CatmullRomCurve3,
  ClampToEdgeWrapping,
  Color,
  DataTexture,
  ExtrudeGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshStandardMaterial,
  Path,
  RepeatWrapping,
  Shape,
  TubeGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
} from 'three';
import { HOT } from './surface';

/* ---------- Ways to make a part ---------- */

/** The outline of a round part, from the bottom to the top: how far out, and how high. */
type Outline = [out: number, up: number][];

/** Spins an outline around the axis, like a part on a lathe. */
function turned(outline: Outline, steps = 72): LatheGeometry {
  const points: Vector2[] = [];
  outline.forEach(([out, up], i) => {
    points.push(new Vector2(out, up));
    if (i === 0 || i === outline.length - 1) return;
    const into = Math.atan2(up - outline[i - 1][1], out - outline[i - 1][0]);
    const onward = Math.atan2(outline[i + 1][1] - up, outline[i + 1][0] - out);
    const bend = Math.abs(Math.atan2(Math.sin(onward - into), Math.cos(onward - into)));
    // Three.js rounds every corner off. A point that is there twice makes a sharp one.
    if (bend > 0.6) points.push(new Vector2(out, up));
  });
  return new LatheGeometry(points, steps);
}

/** Cuts a shape out of a plate of a certain thickness. The edges are slightly bevelled. */
function cut(shape: Shape, thickness: number, bevel: number): ExtrudeGeometry {
  const part = new ExtrudeGeometry(shape, {
    depth: thickness - 2 * bevel,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 3,
    curveSegments: 32,
  });
  return part.translate(0, 0, bevel);
}

/** The same, lying down: the plate is seen from above. */
const cutFlat = (shape: Shape, thickness: number, bevel: number) =>
  cut(shape, thickness, bevel).rotateX(-Math.PI / 2);

function rounded(width: number, height: number, corner: number): Shape {
  const [x, y] = [width / 2, height / 2];
  const shape = new Shape();
  shape.moveTo(-x + corner, -y).lineTo(x - corner, -y).quadraticCurveTo(x, -y, x, -y + corner);
  shape.lineTo(x, y - corner).quadraticCurveTo(x, y, x - corner, y);
  shape.lineTo(-x + corner, y).quadraticCurveTo(-x, y, -x, y - corner);
  shape.lineTo(-x, -y + corner).quadraticCurveTo(-x, -y, -x + corner, -y);
  return shape;
}

function hexagon(radius: number): Shape {
  const corner = (i: number) => [Math.cos((i * Math.PI) / 3) * radius, Math.sin((i * Math.PI) / 3) * radius] as const;
  const shape = new Shape().moveTo(...corner(0));
  for (let i = 1; i <= 6; i++) shape.lineTo(...corner(i));
  return shape;
}

/** A cable or tube that runs smoothly through these points. */
function cable(points: [number, number, number][], thickness: number): TubeGeometry {
  return new TubeGeometry(new CatmullRomCurve3(points.map((point) => new Vector3(...point))), 72, thickness, 14);
}

/* ---------- Materials ---------- */

/** A picture made of numbers: how bright each pixel is, from 0 to 1. */
function picture(width: number, height: number, brightness: (x: number, y: number) => number): DataTexture {
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data.fill(255 * brightness(i % width, Math.floor(i / width)), i * 4, i * 4 + 4);
  }
  const texture = new DataTexture(data, width, height);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/**
 * The fine lines a tool leaves in metal. They run around a turned part and along a milled one.
 * In a polished spot the reflection is sharp, in a scratch it is dull. Metal without any of this
 * is what makes computer images look like computer images.
 */
const lines = Array.from({ length: 256 }, () => Math.random());
const toolMarks = picture(64, 256, (x, y) => 0.5 + 0.3 * lines[y] + 0.2 * lines[(y >> 3) + 7] * (0.7 + 0.3 * Math.sin(x / 10)));
const milledMarks = toolMarks.clone();
milledMarks.repeat.set(3, 5); // plates are measured in units instead of from 0 to 1

/** Goes from solid to nothing along a cable, so it leaves the picture without a sawn-off end. */
const fadeOut = picture(64, 1, (x) => Math.min(1, Math.max(0, (60 - x) / 26)));
fadeOut.wrapS = fadeOut.wrapT = ClampToEdgeWrapping; // the start must not mix with the end
fadeOut.generateMipmaps = false;
fadeOut.minFilter = LinearFilter;

const metal = (color: string, roughness: number, marks = toolMarks, depth = 0.12) =>
  new MeshStandardMaterial({ color, metalness: 1, roughness, roughnessMap: marks, bumpMap: marks, bumpScale: depth });
const plastic = (color: string, roughness: number) => new MeshStandardMaterial({ color, roughness, metalness: 0 });
const fading = (color: string, roughness: number, opacity = 1) =>
  new MeshStandardMaterial({ color, roughness, alphaMap: fadeOut, transparent: true, opacity });

const brass = metal('#FFC663', 0.27, toolMarks, 0.05);
brass.vertexColors = true; // darker near the tip, see `burnt`

export const materials = {
  brass,
  aluminium: metal('#DFE2E4', 0.36),
  milled: metal('#C6CACC', 0.5, milledMarks),
  steel: metal('#A9ABAE', 0.34),
  darkSteel: metal('#4A4B4E', 0.45),
  hole: new MeshStandardMaterial({ color: '#020202', roughness: 1 }),
  black: plastic('#131315', 0.48),
  blade: plastic('#1D1D20', 0.36),
  label: plastic('#A9A9A6', 0.7),
  red: plastic('#A3130D', 0.42),
  redCable: fading('#A3130D', 0.42),
  greyCable: fading('#8E8E90', 0.55),
  sleeve: fading('#101012', 0.8),
  /** The tube is slightly see-through. The filament shows inside it. */
  tube: fading('#E9E6DF', 0.35, 0.5),
  /** What comes out: the same orange as the line it leaves behind. */
  molten: new MeshStandardMaterial({ color: '#000', emissive: HOT, emissiveIntensity: 1.7 }),
};
export const filament = (colour: string) => fading(new Color(colour).multiplyScalar(1.5).getStyle(), 0.4);

/* ---------- The parts ---------- */

/** Brass turns brown from the heat, and black where bits of old plastic burnt onto it. */
function burnt<Part extends BufferGeometry>(part: Part): Part {
  const { position } = part.attributes;
  const colours: number[] = [];
  for (let i = 0; i < position.count; i++) {
    const up = position.getY(i);
    const clean = Math.min(1, Math.max(0, (up - 0.018) / 0.1));
    colours.push(0.13 + 0.87 * clean, 0.08 + 0.92 * clean, 0.06 + 0.94 * clean ** 1.3);
  }
  part.setAttribute('color', new Float32BufferAttribute(colours, 3));
  return part;
}

/** Thin discs on a core: they lose the heat before it reaches the filament higher up. */
function fins(count: number, from: number, step: number): Outline {
  const outline: Outline = [[0, from - 0.012], [0.074, from - 0.012]];
  for (let i = 0; i < count; i++) {
    const low = from + i * step;
    const [core, edge, high] = [0.074 - i * 0.0016, 0.16, low + 0.0165];
    outline.push([core, low], [edge - 0.003, low], [edge, low + 0.003], [edge, high - 0.003], [edge - 0.003, high], [core, high]);
  }
  return outline;
}

const heatsinkTop = 0.46 + 10 * 0.041;

/** The clip that holds the fan: a plate with room for the round fins, seen from above. */
function clip(): Shape {
  const shape = new Shape();
  shape.moveTo(-0.215, -0.172).lineTo(-0.03, -0.172).lineTo(0.05, -0.163);
  shape.absarc(0, 0, 0.1615, -1.25, 1.25, true); // around the back of the fins, from below
  shape.lineTo(0.05, 0.163).lineTo(-0.03, 0.172).lineTo(-0.215, 0.172).closePath();
  return shape;
}

function fanFrame(): Shape {
  const shape = rounded(0.36, 0.36, 0.03);
  shape.holes.push(new Path().absarc(0, 0, 0.158, 0, 2 * Math.PI, true));
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    shape.holes.push(new Path().absarc(x * 0.145, y * 0.145, 0.014, 0, 2 * Math.PI, true));
  }
  return shape;
}

export const parts = {
  tip: burnt(turned([[0, 0.005], [0.011, 0.005], [0.013, 0], [0.025, 0], [0.028, 0.002], [0.033, 0.01], [0.05, 0.045], [0.066, 0.08], [0.086, 0.124], [0.092, 0.13], [0.092, 0.148], [0, 0.148]])),
  hex: burnt(cutFlat(hexagon(0.117), 0.085, 0.009).translate(0, 0.146, 0)),
  thread: turned([[0.066, 0.226], [0.073, 0.23], [0.066, 0.234], [0.073, 0.238], [0.066, 0.242], [0.073, 0.246], [0.066, 0.252]]),
  block: cutFlat(rounded(0.38, 0.25, 0.014), 0.17, 0.008).translate(0.045, 0.2, 0),
  heatBreak: turned([[0.046, 0.365], [0.046, 0.385], [0.03, 0.39], [0.03, 0.43], [0.046, 0.436], [0.046, 0.455]]),
  heatsink: turned([
    ...fins(10, 0.46, 0.041),
    // The neck that the rest of the printer holds on to.
    [0.082, heatsinkTop + 0.008], [0.082, heatsinkTop + 0.03], [0.116, heatsinkTop + 0.032], [0.119, heatsinkTop + 0.036],
    [0.119, heatsinkTop + 0.06], [0.116, heatsinkTop + 0.064], [0.086, heatsinkTop + 0.066], [0.086, heatsinkTop + 0.11],
    [0.116, heatsinkTop + 0.112], [0.119, heatsinkTop + 0.116], [0.119, heatsinkTop + 0.14], [0.114, heatsinkTop + 0.146],
    [0.046, heatsinkTop + 0.146], [0.046, heatsinkTop + 0.13], [0, heatsinkTop + 0.13],
  ]),
  /** Holds the cables together, like on every printer. */
  tie: turned([[0.078, -0.011], [0.084, -0.009], [0.084, 0.009], [0.078, 0.011]], 40),
  collar: turned([[0, 1.0], [0.054, 1.0], [0.054, 1.03], [0.05, 1.034], [0.04, 1.036], [0.04, 1.052], [0.058, 1.056], [0.061, 1.06], [0.061, 1.07], [0.056, 1.076], [0.03, 1.076]]),
  screw: turned([[0, 0], [0.026, 0], [0.026, 0.026], [0.023, 0.03], [0, 0.03]], 28),
  socket: cutFlat(hexagon(0.0135), 0.003, 0.0005),
  cartridge: turned([[0, 0], [0.036, 0], [0.039, 0.003], [0.039, 0.325], [0.036, 0.328], [0, 0.328]], 40),
  clipPlate: cutFlat(clip(), 0.014, 0.003),
  frame: cut(fanFrame(), 0.095, 0.004),
  hub: turned([[0, 0], [0.062, 0], [0.066, 0.006], [0.066, 0.052], [0.062, 0.058], [0, 0.058]], 48).rotateX(Math.PI / 2),
  bead: turned([[0, -0.012], [0.012, -0.011], [0.021, -0.004], [0.022, 0.002], [0.016, 0.008], [0, 0.01]], 24),

  // Cables bend forwards out of the block, then up along the cooler, and leave together.
  tube: cable([[0, 1.05, 0], [0.005, 1.25, -0.005], [0.05, 1.55, -0.04], [0.16, 1.88, -0.1], [0.32, 2.2, -0.16]], 0.027),
  filament: cable([[0, 1.0, 0], [0.005, 1.25, -0.005], [0.05, 1.55, -0.04], [0.16, 1.88, -0.1], [0.32, 2.2, -0.16]], 0.016),
  heaterWires: [
    cable([[0.158, 0.285, 0.15], [0.166, 0.29, 0.2], [0.2, 0.36, 0.225], [0.215, 0.55, 0.13], [0.19, 0.85, 0.05], [0.1, 1.12, 0.045], [0.075, 1.4, 0.02], [0.15, 1.75, -0.03], [0.3, 2.1, -0.1]], 0.0125),
    cable([[0.182, 0.285, 0.15], [0.192, 0.285, 0.195], [0.226, 0.35, 0.2], [0.236, 0.55, 0.1], [0.212, 0.85, 0.02], [0.118, 1.12, 0.022], [0.092, 1.4, 0], [0.167, 1.75, -0.05], [0.317, 2.1, -0.12]], 0.0125),
  ],
  sensorWires: [
    cable([[-0.06, 0.27, 0.13], [-0.055, 0.275, 0.165], [-0.01, 0.33, 0.2], [0.1, 0.42, 0.21], [0.19, 0.6, 0.13], [0.17, 0.88, 0.065], [0.085, 1.14, 0.06], [0.06, 1.4, 0.035], [0.135, 1.75, -0.015], [0.285, 2.1, -0.085]], 0.0062),
    cable([[-0.05, 0.262, 0.13], [-0.042, 0.265, 0.168], [0.004, 0.315, 0.206], [0.112, 0.41, 0.216], [0.2, 0.6, 0.142], [0.18, 0.88, 0.077], [0.095, 1.14, 0.072], [0.068, 1.4, 0.046], [0.143, 1.75, -0.004], [0.293, 2.1, -0.074]], 0.0062),
  ],
  fanWires: cable([[-0.24, 0.85, 0.1], [-0.2, 0.93, 0.12], [-0.08, 1.02, 0.12], [0.04, 1.12, 0.07], [0.055, 1.4, 0.04], [0.13, 1.75, -0.005], [0.28, 2.1, -0.075]], 0.0085),
};
