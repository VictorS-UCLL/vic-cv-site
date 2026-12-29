import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, type RefObject } from 'react';
import { DoubleSide, Quaternion, ShaderMaterial, Vector3, type Mesh, type Texture } from 'three';
import type { BodySpec } from '../data/system';
import { isStanding } from '../loop/state';
import type { World } from '../loop/world';
import type { Faded } from './Focus';
import { lightFor } from './sun';
import { axisOf, RINGS } from './surface';

/** Higher is faster. */
const COME_AND_GO = 3;

const VERTEX = /* glsl */ `
  varying vec3 fromPlanet;
  void main() {
    fromPlanet = mat3(modelMatrix) * position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const FRAGMENT = /* glsl */ `
  uniform sampler2D strip; // the rings from the inside to the outside
  uniform vec3 sun;
  uniform float radius;
  uniform float strength;
  varying vec3 fromPlanet;
  void main() {
    float across = (length(fromPlanet) / radius - float(${RINGS.from})) / float(${RINGS.to - RINGS.from});
    vec4 ice = texture2D(strip, vec2(across, 0.5));
    // Behind the planet it is dark: the way to the light goes through it there.
    float ahead = dot(fromPlanet, sun);
    float aside = length(fromPlanet - sun * ahead);
    float light = ahead < 0.0 ? smoothstep(0.98, 1.02, aside / radius) : 1.0;
    gl_FragColor = vec4(ice.rgb * mix(0.03, 1.25, light), ice.a * strength);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** The rings of a planet. Like its air, they go when the planet breaks and return with it. */
export function Rings({ world, spec, strip, faded }: { world: World; spec: BodySpec; strip: Texture; faded: RefObject<Faded> }) {
  const disc = useRef<Mesh>(null);
  const shown = useRef(1);
  const flat = useMemo(() => new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), axisOf(spec.surface)), [spec]);
  const material = useMemo(() => {
    const uniforms = { strip: { value: strip }, sun: { value: new Vector3() }, radius: { value: spec.radius }, strength: { value: 1 } };
    return new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, transparent: true, depthWrite: false, side: DoubleSide });
  }, [spec, strip]);

  useFrame((_, elapsed) => {
    if (!disc.current) return;
    const body = world.actual.bodies[spec.id];
    const goal = isStanding(body) ? 1 : 0;
    shown.current += (goal - shown.current) * Math.min(elapsed * COME_AND_GO, 1);
    material.uniforms.strength.value = shown.current * (1 - (faded.current[spec.id] ?? 0));
    disc.current.position.set(...body.position);
    lightFor(spec, world.actual.bodies, material.uniforms.sun.value);
    disc.current.visible = material.uniforms.strength.value > 0.01;
  });

  return (
    <mesh ref={disc} material={material} quaternion={flat}>
      <ringGeometry args={[RINGS.from * spec.radius, RINGS.to * spec.radius, 160]} />
    </mesh>
  );
}
