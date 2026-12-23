// What the bodies are made of: matte plastic. The star is the same plastic with a lamp inside.
//
// Three.js does the light, the shadows and the reflections. Two small additions to its shader
// (the program on the graphics card that colours each pixel) do what it can't know about:
// the lines of infill inside a print, and light that shines through a wall.

import { Color, MeshStandardMaterial } from 'three';
import type { BodySpec } from '../data/system';
import type { PieceShape } from '../loop/pieces';
import { length } from '../loop/vec';

/** Warm white, like a real bulb. Not orange: that colour is reserved for printing. */
const LAMP = '#FFF0DA';

/** Lines of filament between the middle of a layer and its outer wall. */
const INFILL_LINES = 13;
/**
 * Layers narrower than this part of the body are at the very top or bottom. A printer makes
 * those solid, to close the print off.
 */
const SOLID_BELOW = 0.7;

export function createFilament(spec: BodySpec): MeshStandardMaterial {
  const isStar = spec.orbit === null;
  // `vertexColors` switches on the dark grooves from wedge.ts.
  const plastic = new MeshStandardMaterial({ color: spec.colour, roughness: 0.55, vertexColors: true });
  if (isStar) {
    plastic.emissive.set(LAMP);
    // Next to its own light, the light that falls on it from outside hardly counts.
    plastic.color.multiplyScalar(0.1);
  }

  // Three.js compiles one shader per key, so the key has to name everything that differs.
  plastic.customProgramCacheKey = () => `${isStar ? 'lamp' : 'plastic'} ${spec.radius}`;
  plastic.onBeforeCompile = (shader) => {
    // Remember where on the piece a pixel is, and how wide its layer is. Seen from above, a
    // piece runs from 0 to 1. Its matrix stretches it to the width of the layer.
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n varying vec3 onPiece; varying float layerWidth;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n onPiece = position; layerWidth = length(instanceMatrix[0].xyz);',
      );

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n varying vec3 onPiece; varying float layerWidth;')
      .replace(
        '#include <color_fragment>',
        // The infill is a set of thin walls with air in between. From above, the air is dark.
        `#include <color_fragment>
         float across = length(onPiece.xz);
         float isOpen = step(0.499, abs(onPiece.y)) * step(across, 0.93)
           * step(${(SOLID_BELOW * spec.radius).toFixed(3)}, layerWidth);
         float wall = smoothstep(0.16, 0.3, abs(fract(across * ${INFILL_LINES}.0) - 0.5));
         diffuseColor.rgb *= mix(1.0, mix(0.3, 1.0, wall), isOpen);`,
      );

    if (!isStar) return;
    // Three.js would make the star glow evenly, like a flat sticker. In a real printed lamp the
    // light has more plastic to get through near the rim and in the grooves, so it is dimmer
    // and warmer there. (The sun is dimmer and redder at its rim as well.)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `float facing = clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);
       totalEmissiveRadiance *= vColor.rgb * mix(vec3(0.2, 0.14, 0.09), vec3(1.0), pow(facing, 1.6));`,
    );
  };
  return plastic;
}

/**
 * How light or dark each piece is. No two layers of a real print come out exactly the same, and
 * less light gets to the infill deep inside than to the skin.
 */
export function shadesOf(shapes: PieceShape[], spec: BodySpec): Color[] {
  const layerShade = new Map<number, number>();
  return shapes.map((shape) => {
    if (!layerShade.has(shape.y)) layerShade.set(shape.y, 0.9 + Math.random() * 0.1);
    const isSkin = length(shape.centre) > 0.72 * spec.radius;
    return new Color().setScalar(isSkin ? layerShade.get(shape.y)! : 0.5);
  });
}
