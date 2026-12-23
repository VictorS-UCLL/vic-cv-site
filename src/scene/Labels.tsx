import { useFrame } from '@react-three/fiber';
import { useRef, type RefObject } from 'react';
import { Vector3 } from 'three';
import { system } from '../data/system';
import { isLost } from '../loop/blackHole';
import { hasPieces } from '../loop/state';
import type { World } from '../loop/world';
import type { Region } from './CameraRig';
import { namesThatFit, type Disc, type Name } from './names';
import { FIELD_OF_VIEW } from './view';

/** Room to keep between a name and the edge of the picture, in pixels. */
const MARGIN = 10;
/** Height of a name, and of a name with its status under it. */
const LINE_HEIGHT = 20;
const LABEL_HEIGHT = 36;
/** How fast a name slides aside. */
const SLIDE_SPEED = 9;

const spot = new Vector3();
const seen = new Vector3();
const screenDown = new Vector3();
const screenHalf = Math.tan((FIELD_OF_VIEW / 2) * (Math.PI / 180));

interface Props {
  world: World;
  buttons: RefObject<Record<string, HTMLButtonElement | null>>;
  /** The part of the picture that the names have to stay in. */
  region: RefObject<Region>;
}

/**
 * Keeps the name of each body under it, and moves or hides it while there is no room for it. The names are
 * real buttons in the page, so the keyboard and screen readers can use them. This only moves
 * them, without going through React.
 */
export function Labels({ world, buttons, region }: Props) {
  /** How far each name that is shown has moved aside. */
  const asides = useRef(new Map<string, number>());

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
    for (const { id, radius } of system) {
      const button = buttons.current[id];
      const body = world.actual.bodies[id];
      if (!button) continue;

      spot.set(...body.position);
      const away = spot.distanceTo(camera.position);
      const depth = -seen.copy(spot).applyMatrix4(camera.matrixWorldInverse).z;
      const middle = onScreen();
      const pixels = height / 2 / (depth * screenHalf); // how large 1 unit looks at that distance
      if (middle.isInFront && hasPieces(body)) discs.push({ id, x: middle.x, y: middle.y, radius: radius * pixels });

      spot.set(...body.position).addScaledVector(screenDown, radius * 1.12);
      const under = onScreen();
      const y = clamp(under.y, top, top + height - LABEL_HEIGHT);
      const lost = isLost(world, id);
      button.toggleAttribute('data-lost', lost);
      places.set(id, { x: under.x, y });
      if (lost || !under.isInFront || Math.abs(y - under.y) > LINE_HEIGHT) continue;
      const hasStatus = world.statuses[id] !== 'Healthy';
      // The button is a bit larger than its text, see .name in page.css.
      names.push({ id, x: under.x, y: y + 5, width: button.offsetWidth - 18, height: hasStatus ? LABEL_HEIGHT : LINE_HEIGHT, away });
    }

    names.sort((a, b) => a.away - b.away); // the closest planet keeps its name
    const free = namesThatFit(names, discs, {
      before: (id) => asides.current.get(id) ?? null,
      room: clamp(width * 0.015, 6, 14),
      edges: [left + MARGIN, left + width - MARGIN],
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

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
