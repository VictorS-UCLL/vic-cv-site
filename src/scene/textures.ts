// The photographs on the planets and the sky. scripts/textures.mjs made them.

import { tellProgress } from './pageHooks';
import { MirroredRepeatWrapping, NoColorSpace, RepeatWrapping, SRGBColorSpace, Texture } from 'three';

const planets = ['mercury', 'earth', 'earth-extra', 'mars', 'mars-slopes', 'jupiter', 'saturn', 'saturn-rings', 'neptune', 'pluto'] as const;
const moons = [
  ...['moon', 'moon-slopes', 'phobos', 'deimos', 'io', 'europa', 'ganymede', 'callisto'],
  ...['mimas', 'enceladus', 'tethys', 'dione', 'rhea', 'iapetus', 'triton', 'charon'],
] as const;
const names = ['sky', ...planets, ...moons] as const;
export type TextureName = (typeof names)[number];
export type Textures = Record<TextureName, Texture>;

/** These hold measurements instead of colours, so the numbers have to stay as they are. */
const isData = (name: TextureName) => name.endsWith('-extra') || name.endsWith('-slopes');

// `no-inline` because small pictures would otherwise end up inside the code.
const files = import.meta.glob<string>('../textures/*.avif', { query: '?url&no-inline', import: 'default', eager: true });

async function load(name: TextureName, size: string): Promise<Texture> {
  const response = await fetch(files[`../textures/${name}${size}.avif`]);
  // The browser unpacks it in the background, so the page keeps scrolling smoothly.
  const image = await createImageBitmap(await response.blob(), {
    colorSpaceConversion: 'none',
    premultiplyAlpha: 'none',
  });
  const texture = new Texture(image);
  texture.flipY = false;
  texture.colorSpace = isData(name) ? NoColorSpace : SRGBColorSpace;
  texture.wrapS = name === 'sky' ? MirroredRepeatWrapping : RepeatWrapping;
  texture.anisotropy = 8; // stays sharp where the surface curves away from you
  texture.needsUpdate = true;
  return texture;
}

let loading: Promise<Textures> | undefined;

/** Loads everything once. A small screen gets small pictures: about 0.6 MB instead of 3.3. */
export function loadTextures(): Promise<Textures> {
  if (loading) return loading;
  const size = matchMedia('(max-width: 60rem)').matches ? '-small' : '';
  let done = 0;
  tellProgress('photos', 0);
  const one = async (name: TextureName) => {
    const texture = await load(name, size);
    tellProgress('photos', ++done / names.length);
    return [name, texture] as const;
  };
  loading = Promise.all(names.map(one)).then((list) => Object.fromEntries(list) as Textures);
  return loading;
}
