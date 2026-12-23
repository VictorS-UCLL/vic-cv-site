/**
 * Smooth randomness for the graphics card, in GLSL. `noise` changes gently from place to place.
 * `cloudy` adds up finer and finer noise, which gives the look of rock, gas and fire.
 */
export const NOISE = /* glsl */ `
  uniform int octaves; // see noiseUniforms
  float randomAt(vec3 cell) {
    cell = fract(cell * 0.3183099 + 0.1) * 17.0;
    return fract(cell.x * cell.y * cell.z * (cell.x + cell.y + cell.z));
  }
  float noise(vec3 at) {
    vec3 cell = floor(at), part = fract(at);
    part = part * part * (3.0 - 2.0 * part);
    return mix(
      mix(mix(randomAt(cell), randomAt(cell + vec3(1, 0, 0)), part.x),
          mix(randomAt(cell + vec3(0, 1, 0)), randomAt(cell + vec3(1, 1, 0)), part.x), part.y),
      mix(mix(randomAt(cell + vec3(0, 0, 1)), randomAt(cell + vec3(1, 0, 1)), part.x),
          mix(randomAt(cell + vec3(0, 1, 1)), randomAt(cell + vec3(1, 1, 1)), part.x), part.y),
      part.z);
  }
  float cloudy(vec3 at) {
    float sum = 0.0, weight = 0.5;
    for (int i = 0; i < octaves; i++) {
      sum += weight * noise(at);
      at = at.zxy * 2.03 + 17.1; // turned, so the grid of the noise never shows
      weight *= 0.5;
    }
    return sum;
  }
`;

/**
 * Everything that uses NOISE needs these. The number never changes. But if the graphics card knew
 * that, it would write out all five rounds in full, wherever the noise is used, and take seconds
 * longer to get ready.
 */
export const noiseUniforms = { octaves: { value: 5 } };
