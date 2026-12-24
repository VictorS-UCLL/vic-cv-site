import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { AdditiveBlending, BufferGeometry, DoubleSide, Float32BufferAttribute, ShaderMaterial, type Mesh } from 'three';
import type { World } from '../loop/world';

const STREAKS = 120;
/** Higher comes and goes faster. */
const COME_AND_GO = 2.5;

// Every streak is a thin strip of four corners. The graphics card moves them all by itself: each one falls
// along the same slanted line, and starts again at the top when it is through.
const FALL = /* glsl */ `
  attribute vec4 streak; // where it falls (x and z), its speed, and where it starts
  attribute vec2 corner; // 0 is the tail and 1 the head, and -1 or 1 is the side
  uniform float time;
  varying float along;
  varying float side;
  void main() {
    along = corner.x;
    side = corner.y;
    vec3 way = normalize(vec3(0.55, -0.8, 0.3));
    float fallen = fract(time * streak.z + streak.w) * 60.0 - 30.0;
    float size = 3.0 + 4.0 * fract(streak.w * 7.3);
    vec3 at = vec3(streak.x, 0.0, streak.y) + way * (fallen + (corner.x - 1.0) * size);
    vec4 seen = modelViewMatrix * vec4(at, 1.0);
    // Always turn the broad side to the camera.
    vec3 across = normalize(cross(normalize(seen.xyz), mat3(modelViewMatrix) * way));
    seen.xyz += across * corner.y * 0.08;
    gl_Position = projectionMatrix * seen;
  }
`;
const GLOW = /* glsl */ `
  uniform float strength;
  varying float along;
  varying float side;
  void main() {
    float light = 1.3 * pow(along, 2.0) * (1.0 - side * side) * strength;
    gl_FragColor = vec4(mix(vec3(0.9, 0.08, 0.05), vec3(1.0, 0.93, 0.9), pow(along, 5.0)) * light, 1.0);
  }
`;

/** Meteors that miss: streaks through the whole scene while chaos mode is on. Only something to look at. */
export function Shower({ world }: { world: World }) {
  const mesh = useRef<Mesh>(null);
  const strips = useMemo(createStrips, []);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: FALL,
        fragmentShader: GLOW,
        uniforms: { time: { value: 0 }, strength: { value: 0 } },
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
      }),
    [],
  );

  useFrame((_, elapsed) => {
    if (!mesh.current) return;
    const { chaos, time } = world.actual;
    const { strength } = material.uniforms;
    strength.value += ((chaos && chaos.left > 0 ? 1 : 0) - strength.value) * Math.min(elapsed * COME_AND_GO, 1);
    material.uniforms.time.value = time;
    mesh.current.visible = strength.value > 0.01;
  });
  return <mesh ref={mesh} geometry={strips} material={material} frustumCulled={false} visible={false} />;
}

function createStrips(): BufferGeometry {
  const streaks: number[] = [];
  const corners: number[] = [];
  const order: number[] = [];
  for (let i = 0; i < STREAKS; i++) {
    const streak = [(Math.random() - 0.5) * 60, (Math.random() - 0.5) * 50, 0.35 + 0.3 * Math.random(), Math.random()];
    for (const corner of [[0, -1], [0, 1], [1, -1], [1, 1]]) {
      streaks.push(...streak);
      corners.push(...corner);
    }
    order.push(...[0, 1, 2, 2, 1, 3].map((at) => 4 * i + at));
  }
  return new BufferGeometry()
    .setAttribute('position', new Float32BufferAttribute(new Array(STREAKS * 12).fill(0), 3)) // Three.js wants one
    .setAttribute('streak', new Float32BufferAttribute(streaks, 4))
    .setAttribute('corner', new Float32BufferAttribute(corners, 2))
    .setIndex(order);
}
