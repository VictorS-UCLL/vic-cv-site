import { useFrame } from '@react-three/fiber';
import { useRef, type RefObject } from 'react';
import { Vector3 } from 'three';
import { moonReach, system } from '../data/system';
import { isLost } from '../loop/blackHole';
import { hasPieces } from '../loop/state';
import type { World } from '../loop/world';
import type { Region } from './CameraRig';
import type { Faded } from './Focus';
import { namesThatFit, type Disc, type Name } from './names';
import { FIELD_OF_VIEW } from './view';

/** Room to keep between a name and the edge of the picture, in pixels. */
const MARGIN = 10;
/** Height of a name, and of a name with its status under it. */
const LINE_HEIGHT = 20;
const LABEL_HEIGHT = 36;
/** How fast a name slides aside. */
const SLIDE_SPEED = 9;
/** How fast the name of a planet makes room for the moons under it. */
const DROP_SPEED = 2.4;
/** A moon has to look at least this big before it gets a name, and this is the gap between them. */
const MOON_PIXELS = 9;
const MOON_GAP = 7;

const spot = new Vector3();
const seen = new Vector3();
const screenDown = new Vector3();
const screenHalf = Math.tan((FIELD_OF_VIEW / 2) * (Math.PI / 180));

interface Props {
  world: World;
  buttons: RefObject<Record<string, HTMLButtonElement | null>>;
  /** The caption in the picture. Names make room for it. */
  caption: RefObject<HTMLDivElement | null>;
  /** The part of the picture that the names have to stay in. */
  region: RefObject<Region>;
  /** The planet that you see up close. Only its moons have names. */
  lookAt: string | null;
  /** A planet that fades away takes its name with it. */
  faded: RefObject<Faded>;
}

/**
 * Keeps the name of each body under it, and moves or hides it while there is no room for it. The names are
 * real buttons in the page, so the keyboard and screen readers can use them. This only moves
 * them, without going through React.
 *
 * The name of a moon circles along with it, always on the outside: under the moon at the bottom of
 * its orbit, next to it at the sides and above it at the top. So it never covers the planet.
 */
export function Labels({ world, buttons, caption, region, lookAt, faded }: Props) {
  /** How far each name that is shown has moved aside. */
  const asides = useRef(new Map<string, number>());
  /** How far under the middle of its planet each name is. */
  const drops = useRef(new Map<string, number>());

  useFrame(({ camera, size }, elapsed) => {
    const { left, top, width, height } = region.current;
    screenDown.set(0, -1, 0).applyQuaternion(camera.quaternion);
    const onScreen = () => {
      spot.project(camera); // now x and y run from -1 to 1 across the picture
      return { x: ((spot.x + 1) / 2) * size.width, y: ((1 - spot.y) / 2) * size.height, isInFront: spot.z < 1 };
    };

    const discs: Disc[] = [];
    const names: (Name & { away: number })[] = [];
    const places = new Map<string, { x: number; y: number }>();
    const middles = new Map<string, { x: number; y: number }>();
    for (const spec of system) {
      const { id, radius, moonOf } = spec;
      const button = buttons.current[id];
      const body = world.actual.bodies[id];
      if (!button) continue;

      spot.set(...body.position);
      const away = spot.distanceTo(camera.position);
      const depth = -seen.copy(spot).applyMatrix4(camera.matrixWorldInverse).z;
      const middle = onScreen();
      const pixels = height / 2 / (depth * screenHalf); // how large 1 unit looks at that distance
      middles.set(id, middle);
      const isTiny = moonOf !== undefined && (moonOf !== lookAt || radius * pixels < MOON_PIXELS);
      button.toggleAttribute('data-tiny', isTiny);
      const isFaded = (faded.current[id] ?? 0) > 0.3;
      if (middle.isInFront && hasPieces(body) && !isTiny && !isFaded) discs.push({ id, x: middle.x, y: middle.y, radius: radius * pixels });

      let under = middle;
      if (moonOf) {
        const planet = middles.get(moonOf)!; // planets come before their moons
        const far = Math.hypot(middle.x - planet.x, middle.y - planet.y) || 1;
        const right = (middle.x - planet.x) / far;
        const down = (middle.y - planet.y) / far;
        const gap = radius * pixels + MOON_GAP;
        // The text touches the point just outside the moon: with its middle at the top, the bottom
        // and the sides of the orbit, and with its corner in between.
        const x = middle.x + right * gap + (clamp(right * 1.8, -1, 1) * (button.offsetWidth - 18)) / 2;
        const y = middle.y + down * gap + (clamp(down * 1.8, -1, 1) * LINE_HEIGHT) / 2;
        under = { ...middle, x, y: y - LINE_HEIGHT / 2 - 5 };
      } else {
        // Below its moons, and up close also below their names.
        const goal = moonReach(id) * (lookAt === id ? 1.1 : 0.9);
        const before = drops.current.get(id) ?? goal;
        const drop = before + (goal - before) * Math.min(elapsed * DROP_SPEED, 1);
        drops.current.set(id, drop);
        spot.set(...body.position).addScaledVector(screenDown, drop);
        under = onScreen();
      }
      const y = clamp(under.y, top, top + height - LABEL_HEIGHT);
      const lost = isLost(world, spec);
      button.toggleAttribute('data-lost', lost);
      places.set(id, { x: under.x, y });
      if (lost || isTiny || isFaded || !under.isInFront || Math.abs(y - under.y) > LINE_HEIGHT) continue;
      const hasStatus = world.statuses[id] !== 'Healthy';
      // The button is a bit larger than its text, see .name in page.css.
      names.push({ id, x: under.x, y: y + 5, width: button.offsetWidth - 18, height: hasStatus ? LABEL_HEIGHT : LINE_HEIGHT, away });
    }

    names.sort((a, b) => a.away - b.away); // the closest planet keeps its name
    const free = namesThatFit(names, discs, {
      before: (id) => asides.current.get(id) ?? null,
      room: clamp(width * 0.015, 6, 14),
      edges: [left + MARGIN, left + width - MARGIN],
      taken: captionBox(caption.current),
    });
    for (const [id, { x, y }] of places) {
      const button = buttons.current[id]!;
      const goal = free.get(id);
      const now = asides.current.get(id);
      button.toggleAttribute('data-away', goal === undefined);
      if (goal === undefined) {
        // While it fades out, it stays where it was compared to its body.
        asides.current.delete(id);
        button.style.transform = `translate(${(x + Number(button.dataset.aside ?? 0)).toFixed(1)}px, ${y.toFixed(1)}px) translateX(-50%)`;
        continue;
      }
      const aside = now === undefined ? goal : now + (goal - now) * Math.min(elapsed * SLIDE_SPEED, 1);
      asides.current.set(id, aside);
      button.dataset.aside = aside.toFixed(1);
      button.style.transform = `translate(${(x + aside).toFixed(1)}px, ${y.toFixed(1)}px) translateX(-50%)`;
    }
  });
  return null;
}

/** The place of the caption, in the same pixels as the names. Nothing when it isn't there. */
function captionBox(caption: HTMLDivElement | null): Name[] {
  const frame = caption?.offsetParent;
  if (!caption?.dataset.on || !(frame instanceof HTMLElement)) return [];
  const { offsetWidth: width, offsetHeight: height } = caption;
  return [{ id: 'caption', x: frame.offsetLeft + caption.offsetLeft + width / 2, y: frame.offsetTop + caption.offsetTop, width, height }];
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
