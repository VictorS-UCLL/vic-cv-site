import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { DoubleSide, ShaderMaterial, type Group, type Mesh } from 'three';
import type { World } from '../loop/world';

const SHOCKWAVE_SECONDS = 1.1;

// Small programs for the graphics card. The first one says where a point is, the second one
// what colour it gets. The colours are pale, because orange would mean "printing".

const WHERE = /* glsl */ `
  varying vec3 point;
  varying vec3 facing;
  varying vec3 toViewer;
  void main() {
    point = position;
    vec4 seen = modelViewMatrix * vec4(position, 1.0);
    facing = normalize(normalMatrix * normal);
    toViewer = normalize(-seen.xyz);
    gl_Position = projectionMatrix * seen;
  }
`;

/** Glowing gas. The hole itself has radius 1. */
const GAS = /* glsl */ `
  uniform float age;
  uniform float isHalo;
  varying vec3 point;

  float random(vec2 cell) { return fract(sin(dot(cell, vec2(12.99, 78.23))) * 43758.5); }
  float noise(vec2 at) {
    vec2 cell = floor(at), part = smoothstep(0.0, 1.0, fract(at));
    return mix(mix(random(cell), random(cell + vec2(1, 0)), part.x),
               mix(random(cell + vec2(0, 1)), random(cell + vec2(1, 1)), part.x), part.y);
  }

  void main() {
    float reach = length(point.xy);
    // Gas close to the hole goes round faster, which draws it out into streaks.
    float turned = atan(point.y, point.x) + age * 5.0 / pow(reach, 1.5);
    vec2 swirl = vec2(cos(turned), sin(turned));
    float streaks = 0.35 + 0.9 * noise(vec2(reach * 9.0, 0.0) + swirl * 1.7) * noise(vec2(reach * 23.0, 7.0) + swirl * 3.0);

    // The disc lies flat and fades outwards. The halo is light from the far side of the disc,
    // bent over the top of the hole by its gravity.
    float disc = smoothstep(1.25, 1.5, reach) * smoothstep(3.1, 1.5, reach);
    float halo = smoothstep(1.0, 1.05, reach) * (0.9 * smoothstep(1.13, 1.05, reach) + 0.55 * smoothstep(1.75, 1.1, reach));
    // The side that comes towards you looks brighter than the side that moves away.
    float approaching = 1.0 - 0.6 * point.x / reach;

    float light = mix(disc, halo, isHalo) * streaks * approaching * 1.5;
    vec3 colour = mix(vec3(0.62, 0.55, 0.47), vec3(1.0, 0.98, 0.94), clamp(light, 0.0, 1.0));
    gl_FragColor = vec4(colour, clamp(light, 0.0, 1.0));
  }
`;

/** The shockwave: a thin shell of gas. You look through more of it near the rim. */
const SHELL = /* glsl */ `
  uniform float strength;
  varying vec3 facing;
  varying vec3 toViewer;
  void main() {
    float rim = pow(1.0 - abs(dot(normalize(facing), normalize(toViewer))), 4.0);
    gl_FragColor = vec4(0.93, 0.9, 0.84, rim * strength);
  }
`;

const seeThrough = (fragmentShader: string, uniforms: ShaderMaterial['uniforms']) =>
  new ShaderMaterial({ vertexShader: WHERE, fragmentShader, uniforms, transparent: true, depthWrite: false, side: DoubleSide });

/** Draws the shockwave of the explosion and the black hole it leaves behind. */
export function BlackHole({ world }: { world: World }) {
  const hole = useRef<Group>(null);
  const halo = useRef<Mesh>(null);
  const shell = useRef<Mesh>(null);
  const discGas = useMemo(() => seeThrough(GAS, { age: { value: 0 }, isHalo: { value: 0 } }), []);
  const haloGas = useMemo(() => seeThrough(GAS, { age: { value: 0 }, isHalo: { value: 1 } }), []);
  const shellGas = useMemo(() => seeThrough(SHELL, { strength: { value: 0 } }), []);

  useFrame(({ camera }) => {
    const state = world.actual.blackHole;
    if (!hole.current || !halo.current || !shell.current) return;
    hole.current.visible = state !== null;
    shell.current.visible = state !== null && state.age < SHOCKWAVE_SECONDS;
    if (!state) return;

    hole.current.scale.setScalar(Math.max(state.radius, 0.001));
    halo.current.quaternion.copy(camera.quaternion); // light bends around it the same from everywhere
    discGas.uniforms.age.value = haloGas.uniforms.age.value = state.age;

    const spread = state.age / SHOCKWAVE_SECONDS;
    shell.current.scale.setScalar(1 + spread * 9);
    shellGas.uniforms.strength.value = 0.8 * (1 - spread) ** 2;
  });

  return (
    <>
      <group ref={hole} visible={false}>
        <mesh>
          <sphereGeometry args={[1, 48, 32]} />
          <meshBasicMaterial color="#000000" />
        </mesh>
        <mesh ref={halo} material={haloGas}>
          <ringGeometry args={[1, 1.8, 96, 1]} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} material={discGas}>
          <ringGeometry args={[1.2, 3.2, 96, 1]} />
        </mesh>
      </group>
      <mesh ref={shell} material={shellGas} visible={false}>
        <sphereGeometry args={[1, 64, 48]} />
      </mesh>
    </>
  );
}
