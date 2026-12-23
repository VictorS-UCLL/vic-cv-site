import { useMemo } from 'react';
import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { system } from '../data/system';
import { randomDirection, scale } from '../loop/vec';

const STARS = 420;

/** What does not move: a few faint stars far away, and the orbits as thin lines. */
export function Backdrop() {
  const stars = useMemo(createStars, []);
  const circle = useMemo(createCircle, []);

  return (
    <>
      <points geometry={stars}>
        <pointsMaterial size={1.6} sizeAttenuation={false} vertexColors transparent toneMapped={false} />
      </points>
      {system.map(
        (spec) =>
          spec.orbit && (
            <lineLoop key={spec.id} geometry={circle} scale={spec.orbit.radius}>
              <lineBasicMaterial color="#3A464C" toneMapped={false} />
            </lineLoop>
          ),
      )}
    </>
  );
}

function createStars(): BufferGeometry {
  const positions: number[] = [];
  const colours: number[] = [];
  const colour = new Color();
  for (let i = 0; i < STARS; i++) {
    positions.push(...scale(randomDirection(), 90));
    // Many faint stars and a few bright ones, as in a real sky. Some a bit warmer, some cooler.
    const brightness = 0.12 + 0.6 * Math.random() ** 5;
    colour.set(Math.random() < 0.5 ? '#FFF1E0' : '#E4ECFF').multiplyScalar(brightness);
    colours.push(colour.r, colour.g, colour.b);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  return geometry;
}

/** A circle of radius 1. Every orbit is this one, made bigger. */
function createCircle(): BufferGeometry {
  const points = Array.from({ length: 160 }, (_, i) => {
    const angle = (i / 160) * 2 * Math.PI;
    return [Math.cos(angle), 0, Math.sin(angle)];
  });
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points.flat(), 3));
}
