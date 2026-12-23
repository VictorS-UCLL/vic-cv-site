import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, type RefObject } from 'react';
import {
  AdditiveBlending,
  BackSide,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Matrix3,
  Matrix4,
  ShaderMaterial,
  Vector3,
  type Mesh,
  type Texture,
} from 'three';
import { system, type BodySpec } from '../data/system';
import { isOutage } from '../loop/blackHole';
import type { World } from '../loop/world';
import type { Faded } from './Focus';

// How the photo of the sky is held up behind the planets. The camera always looks down at them,
// so the bright middle of the Milky Way hangs below the horizon, and leans over.
const MIDDLE = direction(16, -30);
const LEAN = (-32 * Math.PI) / 180;
const RIGHT = new Vector3().crossVectors(MIDDLE, new Vector3(0, 1, 0)).normalize().applyAxisAngle(MIDDLE, LEAN);
const UP = new Vector3().crossVectors(RIGHT, MIDDLE);

/** A direction in the scene: degrees to the right of straight ahead, and degrees up. */
function direction(right: number, up: number): Vector3 {
  const [a, b] = [(right * Math.PI) / 180, (up * Math.PI) / 180];
  return new Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b));
}

/** GLSL that finds the colour of the sky in any direction. The black hole uses it as well. */
export const SKY_AT = /* glsl */ `
  uniform sampler2D skyMap;
  uniform mat3 skyFrame; // right, up, and towards the middle of the Milky Way
  vec3 skyAt(vec3 direction) {
    vec3 d = normalize(direction) * skyFrame;
    // The photo covers half of the sky: 180 degrees across and 180 degrees up.
    vec2 where = vec2(atan(d.x, d.z), -asin(clamp(d.y, -1.0, 1.0))) / 3.1415927 + 0.5;
    return texture2D(skyMap, where).rgb * 0.8;
  }
`;
export const skyUniforms = (sky: Texture) => ({
  skyMap: { value: sky },
  skyFrame: { value: new Matrix3().setFromMatrix4(basis()) },
});
const basis = () => new Matrix4().makeBasis(RIGHT, UP, MIDDLE);

const SKY = {
  vertexShader: /* glsl */ `
    varying vec3 towards;
    void main() {
      towards = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    ${SKY_AT}
    varying vec3 towards;
    void main() {
      gl_FragColor = vec4(skyAt(towards), 1.0);
      #include <colorspace_fragment>
    }
  `,
};

/** The stars that are drawn sharp, on top of the photo. */
const SHARP_STARS = 2600;

const STARS = {
  vertexShader: /* glsl */ `
    attribute float size;
    attribute vec3 colour;
    uniform float pixelRatio;
    varying vec3 light;
    void main() {
      light = colour;
      gl_PointSize = size * pixelRatio;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    varying vec3 light;
    void main() {
      float out_ = length(gl_PointCoord - 0.5) * 2.0;
      gl_FragColor = vec4(light * (exp(-out_ * out_ * 7.0) - 0.0009), 1.0);
      #include <colorspace_fragment>
    }
  `,
};

/** Everything that is far away: the Milky Way, stars, and the orbits as thin lines. */
export function Sky({ world, sky, faded }: { world: World; sky: Texture; faded: RefObject<Faded> }) {
  const dome = useRef<Mesh>(null);
  const milkyWay = useMemo(
    () => new ShaderMaterial({ ...SKY, uniforms: skyUniforms(sky), side: BackSide, depthWrite: false, depthTest: false }),
    [sky],
  );
  const stars = useMemo(createStars, []);
  const starlight = useMemo(
    () => new ShaderMaterial({ ...STARS, uniforms: { pixelRatio: { value: 1 } }, blending: AdditiveBlending, depthWrite: false, depthTest: false }),
    [],
  );
  const circle = useMemo(createCircle, []);

  // The sky travels with the camera, so it is always equally far away.
  useFrame(({ camera, gl }) => {
    dome.current?.position.copy(camera.position);
    starlight.uniforms.pixelRatio.value = gl.getPixelRatio();
  });

  return (
    <>
      <mesh ref={dome} material={milkyWay} frustumCulled={false} renderOrder={-10}>
        <sphereGeometry args={[50, 32, 24]} />
        <points geometry={stars} material={starlight} frustumCulled={false} renderOrder={-9} />
      </mesh>
      {system.map(
        (spec) =>
          spec.orbit &&
          !spec.moonOf && (
            <Orbit key={spec.id} world={world} spec={spec} radius={spec.orbit.radius} circle={circle} faded={faded} />
          ),
      )}
    </>
  );
}

const LINE = {
  vertexShader: /* glsl */ `
    varying vec3 inWorld;
    void main() {
      vec4 world = modelMatrix * vec4(position, 1.0);
      inWorld = world.xyz;
      gl_Position = projectionMatrix * viewMatrix * world;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 planet;
    uniform float radius;
    uniform float strength;
    varying vec3 inWorld;
    void main() {
      // Stops short of the planet, so the line never runs over its surface.
      float gap = smoothstep(1.3, 2.6, distance(inWorld, planet) / radius);
      gl_FragColor = vec4(vec3(0.75), 0.42 * gap * strength);
    }
  `,
};

interface OrbitProps {
  world: World;
  spec: BodySpec;
  radius: number;
  circle: BufferGeometry;
  faded: RefObject<Faded>;
}

/** Higher is faster. */
const COME_AND_GO = 2.5;

/** The path of a planet: a thin circle with a gap where the planet is. */
function Orbit({ world, spec, radius, circle, faded }: OrbitProps) {
  const line = useMemo(() => {
    const uniforms = { planet: { value: new Vector3() }, radius: { value: spec.radius }, strength: { value: 1 } };
    return new ShaderMaterial({ ...LINE, uniforms, transparent: true, depthWrite: false });
  }, [spec.radius]);
  useFrame((_, elapsed) => {
    // Without a star there is nothing to circle around.
    const goal = isOutage(world) && !world.actual.supernova ? 0 : 1;
    const { strength } = line.uniforms;
    strength.value += (goal - strength.value) * Math.min(elapsed * COME_AND_GO, 1);
    line.uniforms.planet.value.set(...world.actual.bodies[spec.id].position);
    // No planet, no gap in the line.
    line.uniforms.radius.value = spec.radius * Math.max(1 - (faded.current[spec.id] ?? 0), 0.001);
  });
  return <lineLoop geometry={circle} material={line} scale={radius} />;
}

function createStars(): BufferGeometry {
  const positions: number[] = [];
  const colours: number[] = [];
  const sizes: number[] = [];
  const colour = new Color();
  const at = new Vector3();
  for (let i = 0; i < SHARP_STARS; i++) {
    // More of them close to the plane of the Milky Way, like the real ones.
    const across = (Math.random() - 0.5) * Math.PI;
    const up = Math.random() < 0.5 ? (Math.random() - 0.5) * 0.5 : Math.asin(2 * Math.random() - 1);
    at.set(0, 0, 0)
      .addScaledVector(RIGHT, Math.sin(across) * Math.cos(up))
      .addScaledVector(UP, Math.sin(up))
      .addScaledVector(MIDDLE, Math.cos(across) * Math.cos(up));
    positions.push(at.x * 40, at.y * 40, at.z * 40);
    // For every bright star there are many faint ones. Cool stars are red, hot ones blue.
    const brightness = Math.random() ** 9;
    sizes.push(2.2 + 7 * brightness);
    colour.set(['#FFD2B0', '#FFF0E2', '#FFFFFF', '#D5E2FF'][Math.floor(Math.random() * 4)]);
    colour.multiplyScalar(0.12 + 1.3 * brightness);
    colours.push(colour.r, colour.g, colour.b);
  }
  return new BufferGeometry()
    .setAttribute('position', new Float32BufferAttribute(positions, 3))
    .setAttribute('colour', new Float32BufferAttribute(colours, 3))
    .setAttribute('size', new Float32BufferAttribute(sizes, 1));
}

/** A circle of radius 1. Every orbit is this one, made bigger. */
function createCircle(): BufferGeometry {
  const points = Array.from({ length: 240 }, (_, i) => {
    const angle = (i / 240) * 2 * Math.PI;
    return [Math.cos(angle), 0, Math.sin(angle)];
  });
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points.flat(), 3));
}
