import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, type RefObject } from 'react';
import { AdditiveBlending, Color, ShaderMaterial, Vector3, type Mesh } from 'three';
import { system, type BodySpec, type SurfaceName } from '../data/system';
import { isStanding } from '../loop/state';
import type { World } from '../loop/world';
import type { Faded } from './Focus';
import { lightFor } from './sun';
import { NOISE, noiseUniforms } from './noise';
import { starHeat, starSize } from './supernova';

/** What has air around it: its colour, and how thick it looks. The Moon has none. */
const AIR: Partial<Record<SurfaceName, { colour: string; strength: number }>> = {
  earth: { colour: '#7FB2FF', strength: 0.75 },
  jupiter: { colour: '#D9C7B0', strength: 0.12 },
  saturn: { colour: '#E3D2AE', strength: 0.1 },
  mars: { colour: '#D9A08E', strength: 0.1 },
  pluto: { colour: '#9CC3EE', strength: 0.16 }, // a thin blue haze, seen by New Horizons
  titan: { colour: '#A9A4D6', strength: 0.4 }, // the only moon with thick air
};

const WHERE = /* glsl */ `
  varying vec3 inWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    inWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const GLOW = /* glsl */ `
  uniform vec3 centre;
  uniform vec3 colour;
  uniform vec3 sun;
  uniform float radius;
  uniform float strength;
  varying vec3 inWorld;
  void main() {
    // How close does this line of sight come to the middle of the planet? 1 just touches the ground.
    vec3 ray = normalize(inWorld - cameraPosition);
    vec3 nearest = cameraPosition + ray * dot(centre - cameraPosition, ray) - centre;
    float miss = length(nearest) / radius;
    // Near the edge you look through a lot of air. Beyond it, the air quickly gets thinner.
    float air = miss < 1.0 ? 0.05 + 0.95 * pow(miss, 9.0) : exp((1.0 - miss) / 0.022);

    // Only air in the light is visible, so the glow follows the day side.
    vec3 ground = miss < 1.0 ? nearest - ray * sqrt(1.0 - miss * miss) * radius : nearest;
    vec3 up = normalize(ground);
    float day = 0.75 * smoothstep(-0.25, 0.7, dot(up, sun)) + 0.6 * smoothstep(-0.2, 0.7, dot(up, normalize(-centre)));
    gl_FragColor = vec4(colour * air * day * strength, 1.0);
    #include <colorspace_fragment>
  }
`;

/** A thin glowing layer of air around a planet. It is gone as soon as the planet breaks, but it
    stays when there is only a crater in the ground. */
export function Air({ world, spec, faded }: { world: World; spec: BodySpec; faded: RefObject<Faded> }) {
  const shell = useRef<Mesh>(null);
  const shown = useRef(0);
  const air = AIR[spec.surface];
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: WHERE,
        fragmentShader: GLOW,
        uniforms: {
          centre: { value: new Vector3() },
          colour: { value: new Color(air?.colour) },
          sun: { value: new Vector3() },
          radius: { value: spec.radius },
          strength: { value: 0 },
        },
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    [air, spec.radius],
  );

  useFrame((_, elapsed) => {
    if (!shell.current || !air) return;
    const body = world.actual.bodies[spec.id];
    shell.current.position.set(...body.position);
    material.uniforms.centre.value.copy(shell.current.position);
    lightFor(spec, world.actual.bodies, material.uniforms.sun.value);
    shown.current = follow(shown.current, isStanding(body) && !world.actual.blackHole ? air.strength : 0, elapsed); // the shockwave blows it away
    material.uniforms.strength.value = shown.current * (1 - (faded.current[spec.id] ?? 0));
    shell.current.visible = material.uniforms.strength.value > 0;
  });

  if (!air) return null;
  return (
    <mesh ref={shell} material={material}>
      <sphereGeometry args={[spec.radius * 1.14, 64, 48]} />
    </mesh>
  );
}

const CORONA = /* glsl */ `
  ${NOISE}
  uniform float strength;
  uniform float time;
  varying vec2 at;
  void main() {
    float reach = length(at); // the edge of the star is at 1
    vec2 way = at / max(reach, 0.001);
    float out_ = max(reach - 1.0, 0.0);
    // Streams of gas that blow outwards. They get longer and softer further away.
    float streams = cloudy(vec3(way * 2.4, reach * 0.55 - time * 0.06));
    streams = 0.35 + 1.5 * smoothstep(0.25, 0.8, streams);
    float light = 0.5 * exp(-out_ * 13.0) + 0.24 * exp(-out_ * 3.4) * streams + 0.025 * exp(-out_ * 1.1);
    light *= smoothstep(4.2, 2.2, reach);
    vec3 colour = mix(vec3(0.62, 0.02, 0.015), vec3(1.0, 0.3, 0.2), exp(-out_ * 7.0));
    gl_FragColor = vec4(colour * light * strength, 1.0);
    #include <colorspace_fragment>
  }
`;

/** The corona: hot gas around the star. It is as bright as the star is complete. */
export function Corona({ world, calm }: { world: World; calm: boolean }) {
  const sheet = useRef<Mesh>(null);
  const star = system.find((spec) => spec.orbit === null)!;
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: 'varying vec2 at; void main() { at = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: CORONA,
        uniforms: { ...noiseUniforms, strength: { value: 0 }, time: { value: 0 } },
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    [],
  );

  useFrame(({ camera }, elapsed) => {
    if (!sheet.current) return;
    sheet.current.quaternion.copy(camera.quaternion); // always faces you
    const { bodies, supernova, time } = world.actual;
    const progress = supernova?.progress ?? 0;
    sheet.current.scale.setScalar(star.radius * starSize(progress));
    const goal = isComplete(bodies[star.id].placedAt) ? starHeat(progress) ** 0.6 : 0;
    material.uniforms.strength.value = follow(material.uniforms.strength.value, goal, elapsed);
    material.uniforms.time.value = calm ? 0 : time;
  });

  return (
    <mesh ref={sheet} material={material} scale={star.radius}>
      <planeGeometry args={[8.6, 8.6]} />
    </mesh>
  );
}

const isComplete = (placedAt: (number | null)[]) => !placedAt.includes(null);

/** Goes quickly when something breaks, and slowly when it comes back. */
const follow = (value: number, goal: number, elapsed: number) =>
  value + (goal - value) * Math.min(elapsed * (goal > value ? 1.6 : 9), 1);
