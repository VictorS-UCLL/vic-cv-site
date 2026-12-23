// The photographs on the planets and the sky. scripts/textures.mjs made them.

import { MirroredRepeatWrapping, NoColorSpace, RepeatWrapping, SRGBColorSpace, Texture } from 'three';

const names = ['sky', 'earth', 'earth-extra', 'mars', 'mars-slopes', 'moon', 'moon-slopes', 'mercury', 'venus'] as const;
export type TextureName = (typeof names)[number];
export type Textures = Record<TextureName, Texture>;

/** These hold measurements instead of colours, so the numbers have to stay as they are. */
const isData = (name: TextureName) => name.includes('-');

const files = import.meta.glob<string>('../textures/*.avif', { query: '?url', import: 'default', eager: true });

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

/** Loads everything once. A small screen gets small pictures: about 1 MB instead of 6. */
export function loadTextures(): Promise<Textures> {
  const size = matchMedia('(max-width: 60rem)').matches ? '-small' : '';
  loading ??= Promise.all(names.map(async (name) => [name, await load(name, size)] as const)).then(
    (list) => Object.fromEntries(list) as Textures,
  );
  return loading;
}
