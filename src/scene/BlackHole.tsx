import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, useState } from 'react';
import { AdditiveBlending, DoubleSide, ShaderMaterial, Vector3, type Group, type Mesh, type Texture } from 'three';
import { WAVE_SPEED } from '../loop/blackHole';
import type { World } from '../loop/world';
import { wantsLessMotion } from './motion';
import { NOISE, noiseUniforms } from './noise';
import { SKY_AT, skyUniforms } from './Sky';

/** How long you see the shell of gas, and the wave that runs over the orbits. */
const SHELL_SECONDS = 1;
const WAVE_SECONDS = 2.2;

// Small programs for the graphics card. The first one says where a point is, the second one
// what colour it gets. The gas is white-hot inside and red outside. Not orange: that means
// "printing".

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
    vec3 colour = mix(vec3(0.5, 0.03, 0.02), vec3(1.0, 0.94, 0.9), smoothstep(0.1, 0.85, light));
    gl_FragColor = vec4(colour, clamp(light, 0.0, 1.0));
  }
`;

/**
 * Gravity bends light, so the sky around a black hole looks pulled out of shape. For every pixel
 * this works out where its light really came from, and shows that piece of the sky.
 */
const LENS = {
  vertexShader: /* glsl */ `
    varying vec3 inWorld;
    void main() {
      vec4 world = modelMatrix * vec4(position, 1.0);
      inWorld = world.xyz;
      gl_Position = projectionMatrix * viewMatrix * world;
    }
  `,
  fragmentShader: /* glsl */ `
    ${SKY_AT}
    uniform vec3 centre;
    uniform float radius;
    varying vec3 inWorld;
    void main() {
      vec3 ray = normalize(inWorld - cameraPosition);
      vec3 aside = inWorld - centre;
      float miss = length(aside) / radius; // how far the light passes from the hole
      if (miss > 6.0) discard;
      // The closer it passes, the more it bends. Fades to nothing at the edge of this sheet.
      float bend = 0.95 / (miss * miss) * smoothstep(6.0, 3.0, miss);
      gl_FragColor = vec4(skyAt(ray - normalize(aside) * bend), 1.0);
      #include <colorspace_fragment>
    }
  `,
};

/** The shockwave: a thin shell of torn gas. You look through more of it near the rim. */
const SHELL = /* glsl */ `
  ${NOISE}
  uniform float strength;
  varying vec3 point;
  varying vec3 facing;
  varying vec3 toViewer;
  void main() {
    float rim = pow(1.0 - abs(dot(normalize(facing), normalize(toViewer))), 3.0);
    rim *= smoothstep(0.0, 0.12, abs(dot(normalize(facing), normalize(toViewer)))); // no hard edge
    float torn = pow(1.0 - abs(2.0 * cloudy(point * 3.5) - 1.0), 4.0) + 0.25 * cloudy(point * 9.0);
    float light = rim * torn * strength;
    gl_FragColor = vec4(mix(vec3(0.8, 0.05, 0.03), vec3(1.0, 0.85, 0.78), smoothstep(0.2, 0.9, light)) * light * 2.0, 1.0);
  }
`;

/** The same shockwave where it runs over the plane of the planets: a thin bright front, and torn gas
    behind it. Its edge is at 1. */
const WAVE = /* glsl */ `
  ${NOISE}
  uniform float strength;
  uniform float age;
  varying vec3 point;
  void main() {
    float reach = length(point.xy);
    vec2 way = point.xy / reach;
    float torn = cloudy(vec3(way * 5.0, reach * 3.0 - age * 2.0));
    float front = smoothstep(1.0, 0.985, reach) * smoothstep(0.9, 0.985, reach);
    float trail = smoothstep(0.45, 0.98, reach) * smoothstep(1.0, 0.98, reach) * pow(torn, 2.0) * 1.3;
    float light = (front * (0.45 + torn) + trail) * strength;
    gl_FragColor = vec4(mix(vec3(0.75, 0.05, 0.03), vec3(1.0, 0.86, 0.8), smoothstep(0.25, 1.0, light)) * light, 1.0);
  }
`;

/** Light that blinds you: a white middle and a red glow that fills the whole picture. */
const GLARE = /* glsl */ `
  uniform float strength;
  varying vec3 point;
  void main() {
    float reach = length(point.xy);
    vec3 light = vec3(1.0, 0.93, 0.9) * exp(-reach * 13.0) * 1.6 + vec3(1.0, 0.3, 0.22) * exp(-reach * 4.0) * 0.55;
    gl_FragColor = vec4(light * strength * smoothstep(1.0, 0.6, reach), 1.0);
  }
`;

const seeThrough = (fragmentShader: string, uniforms: ShaderMaterial['uniforms']) =>
  new ShaderMaterial({ vertexShader: WHERE, fragmentShader, uniforms, transparent: true, depthWrite: false, side: DoubleSide });

/** Draws the shockwave of the explosion and the black hole it leaves behind. */
export function BlackHole({ world, sky }: { world: World; sky: Texture }) {
  const hole = useRef<Group>(null);
  const halo = useRef<Mesh>(null);
  const shell = useRef<Mesh>(null);
  const wave = useRef<Mesh>(null);
  const glare = useRef<Mesh>(null);
  const [calm] = useState(wantsLessMotion);
  const lens = useRef<Mesh>(null);
  const bentSky = useMemo(() => {
    const uniforms = { ...skyUniforms(sky), centre: { value: new Vector3() }, radius: { value: 1 } };
    return new ShaderMaterial({ ...LENS, uniforms, depthTest: false, depthWrite: false });
  }, [sky]);
  const discGas = useMemo(() => seeThrough(GAS, { age: { value: 0 }, isHalo: { value: 0 } }), []);
  const haloGas = useMemo(() => seeThrough(GAS, { age: { value: 0 }, isHalo: { value: 1 } }), []);
  const shellGas = useMemo(() => {
    const gas = seeThrough(SHELL, { ...noiseUniforms, strength: { value: 0 } });
    gas.blending = AdditiveBlending;
    return gas;
  }, []);

  const waveGas = useMemo(() => {
    const gas = seeThrough(WAVE, { ...noiseUniforms, strength: { value: 0 }, age: { value: 0 } });
    gas.blending = AdditiveBlending;
    return gas;
  }, []);
  const glareLight = useMemo(() => {
    const light = seeThrough(GLARE, { strength: { value: 0 } });
    light.blending = AdditiveBlending;
    light.depthTest = false;
    return light;
  }, []);

  useFrame(({ camera }) => {
    const { blackHole: state, supernova } = world.actual;
    if (!hole.current || !halo.current || !shell.current || !lens.current || !wave.current || !glare.current) return;
    hole.current.visible = lens.current.visible = state !== null && state.radius > 0;
    shell.current.visible = state !== null && state.age < SHELL_SECONDS;
    wave.current.visible = state !== null && state.age < WAVE_SECONDS;

    // One flash when it explodes, and a small one when the hole closes. None for reduced motion.
    let light = 0;
    if (supernova) light = 0.5 * Math.max(supernova.progress - 0.75, 0) * 4;
    else if (state?.darkFor) light = 0.7 * Math.exp(-state.darkFor * 7);
    else if (state) light = 2.6 * Math.exp(-state.age * 3.4);
    glareLight.uniforms.strength.value = light;
    glare.current.visible = !calm && light > 0.01;
    glare.current.quaternion.copy(camera.quaternion);
    if (!state) return;

    hole.current.scale.setScalar(Math.max(state.radius, 0.001));
    lens.current.quaternion.copy(camera.quaternion);
    lens.current.scale.setScalar(Math.max(state.radius, 0.001));
    bentSky.uniforms.radius.value = Math.max(state.radius, 0.001);
    halo.current.quaternion.copy(camera.quaternion); // light bends around it the same from everywhere
    discGas.uniforms.age.value = haloGas.uniforms.age.value = state.age;

    const front = WAVE_SPEED * state.age;
    shell.current.scale.setScalar(front + 0.2);
    shellGas.uniforms.strength.value = 1.6 * Math.max(1 - state.age / SHELL_SECONDS, 0) ** 1.5;
    wave.current.scale.setScalar(front + 0.2);
    waveGas.uniforms.age.value = state.age;
    waveGas.uniforms.strength.value = 1.5 * Math.max(1 - state.age / WAVE_SECONDS, 0) ** 1.2;
  });

  return (
    <>
      {/* Drawn right after the sky and before everything else, because it is a part of the sky. */}
      <mesh ref={lens} material={bentSky} visible={false} renderOrder={-5}>
        <planeGeometry args={[12, 12]} />
      </mesh>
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
      <mesh ref={wave} rotation={[-Math.PI / 2, 0, 0]} material={waveGas} visible={false}>
        <ringGeometry args={[0.4, 1, 160, 1]} />
      </mesh>
      <mesh ref={glare} material={glareLight} visible={false} renderOrder={5} scale={26}>
        <planeGeometry args={[2, 2]} />
      </mesh>
    </>
  );
}
