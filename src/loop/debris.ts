// Breaking pieces off a body, and moving them once they are loose.

import type { PieceShape } from './pieces';
import type { ActualState, BodyState } from './state';
import { add, distance, length, randomDirection, scale, type Vec3 } from './vec';

const DRAG = 0.35; // space has no air, this little bit only keeps the debris in view
const DEBRIS_SECONDS = 2.6;
/** Debris shrinks away at the end of its life instead of popping out of view. */
const SHRINK_SECONDS = 0.8;

const HOLE_PULL = 18;
const HOLE_DRAG = 2.2; // a lot, or debris would circle the black hole forever
/** Share of the pull that goes sideways. It makes debris spiral in instead of dropping straight. */
const HOLE_SWIRL = 0.35;

interface Break {
  /** Average number of pieces per chunk. */
  chunkSize: number;
  /** How far a point is from the damage. Leave it out when a body breaks evenly. */
  damageDistance?: (centre: Vec3) => number;
  /** How fast a chunk leaves, given its centre and its number of pieces. */
  velocityOf: (centre: Vec3, pieces: number) => Vec3;
}

/**
 * Divides broken pieces into irregular chunks. Pick a few pieces as seeds, then let every other
 * piece stick to the seed it is closest to (a Voronoi pattern, which is how brittle things tend
 * to crack). There are more seeds close to the damage, so you get crumbs there and big lumps
 * further away.
 */
export function fracture(
  shapes: PieceShape[],
  broken: number[],
  { chunkSize, damageDistance }: Pick<Break, 'chunkSize' | 'damageDistance'>,
): number[][] {
  const pick = () => shapes[broken[Math.floor(Math.random() * broken.length)]].centre;
  const seeds: Vec3[] = [];
  for (let i = 0; i < Math.max(1, broken.length / chunkSize); i++) {
    let seed = pick();
    // Best of three: draw again and keep whichever is closest to the damage.
    for (let again = 0; damageDistance && again < 2; again++) {
      const other = pick();
      if (damageDistance(other) < damageDistance(seed)) seed = other;
    }
    seeds.push(seed);
  }

  const chunks: number[][] = seeds.map(() => []);
  for (const piece of broken) {
    let nearest = 0;
    for (let i = 1; i < seeds.length; i++) {
      if (distance(shapes[piece].centre, seeds[i]) < distance(shapes[piece].centre, seeds[nearest])) nearest = i;
    }
    chunks[nearest].push(piece);
  }
  return chunks.filter((chunk) => chunk.length > 0); // two seeds can be the same piece
}

/** Breaks pieces off a body and sends them flying in chunks. */
export function breakOff(body: BodyState, shapes: PieceShape[], broken: number[], how: Break): void {
  if (broken.length === 0) return;
  for (const piece of broken) body.placedAt[piece] = null;

  for (const pieces of fracture(shapes, broken, how)) {
    const sum = pieces.reduce<Vec3>((total, piece) => add(total, shapes[piece].centre), [0, 0, 0]);
    const centre = scale(sum, 1 / pieces.length);
    body.debris.push({
      pieces,
      centre,
      position: add(body.position, centre),
      velocity: how.velocityOf(centre, pieces.length),
      spinAxis: randomDirection(),
      spinSpeed: (3 + Math.random() * 6) / Math.sqrt(pieces.length), // big lumps turn slowly
      angle: 0,
      age: 0,
      size: 1,
    });
  }

  // Rapid clicking should not pile up debris forever. The oldest chunks go first.
  let loose = body.debris.reduce((total, chunk) => total + chunk.pieces.length, 0);
  while (loose > shapes.length) loose -= body.debris.shift()!.pieces.length;
}

export function moveDebris(actual: ActualState, dt: number): void {
  const hole = actual.blackHole;
  const pull = hole?.pull ?? 0;
  // The same slow-down over a second at any frame rate.
  const keep = Math.exp(-(pull > 0 ? HOLE_DRAG : DRAG) * dt);

  for (const body of Object.values(actual.bodies)) {
    for (const chunk of body.debris) {
      if (hole && pull > 0) {
        // The same pull at every distance. Not real physics, but nothing can escape it, so
        // the black hole always finishes its meal.
        const [x, y, z] = scale(chunk.position, (HOLE_PULL * pull * dt) / length(chunk.position));
        chunk.velocity = add(chunk.velocity, [-x - z * HOLE_SWIRL, -y, -z + x * HOLE_SWIRL]);
        const gap = length(chunk.position) - hole.radius;
        chunk.size = Math.min(chunk.size, Math.max(gap / 0.8, 0));
      } else {
        chunk.age += dt;
        chunk.size = Math.min((DEBRIS_SECONDS - chunk.age) / SHRINK_SECONDS, 1);
      }
      chunk.velocity = scale(chunk.velocity, keep);
      chunk.position = add(chunk.position, scale(chunk.velocity, dt));
      chunk.spinSpeed *= keep;
      chunk.angle += chunk.spinSpeed * dt;
    }
    body.debris = body.debris.filter((chunk) => chunk.size > 0);
  }
}
