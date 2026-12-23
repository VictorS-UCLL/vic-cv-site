// Turns the original space images into the files in src/textures. Only needed again when one of
// them has to change: node scripts/textures.mjs <folder with the originals> [only these, by name]
// Where the originals come from is in src/textures/CREDITS.md. sharp comes along with Astro.

import { mkdirSync, readFileSync, statSync } from 'node:fs';
import sharp from 'sharp';

const from = process.argv[2];
const to = 'src/textures';
mkdirSync(to, { recursive: true });

/** Enough for the biggest planet up close on a very sharp screen. More would only be slower to load. */
const WIDTH = 2560;
const HEIGHT = WIDTH / 2;
const clamp = (value, max = 255) => Math.min(Math.max(value, 0), max);

/** All pixels of an image, as plain numbers. */
const pixels = (file, channels, width = WIDTH, height = HEIGHT) => {
  const image = sharp(`${from}/${file}`).resize(width, height, { fit: 'fill' });
  return (channels === 1 ? image.toColourspace('b-w') : image.toColourspace('srgb')).removeAlpha().raw().toBuffer();
};

/** Writes a big version, and a small one for phones. */
async function save(name, data, width, height, quality) {
  // 4:4:4 keeps the three channels at full detail. That matters when they aren't colours.
  const image = () => sharp(data, { raw: { width, height, channels: 3 } });
  const settings = { quality, chromaSubsampling: '4:4:4', effort: 5 };
  await image().avif(settings).toFile(`${to}/${name}.avif`);
  await image().resize(Math.round(width / 2.5)).avif(settings).toFile(`${to}/${name}-small.avif`);
  const size = (file) => `${(statSync(`${to}/${file}.avif`).size / 1024).toFixed(0)} KB`;
  console.log(name, size(name), 'small', size(`${name}-small`));
}

/** Changes every pixel of a picture. */
function repaint(data, paint) {
  for (let i = 0; i < data.length; i += 3) {
    const colour = paint(data[i], data[i + 1], data[i + 2]);
    for (let c = 0; c < 3; c++) data[i + c] = clamp(colour[c]);
  }
  return data;
}

/**
 * Which way the ground faces, worked out from how high it is. Red is the slope to the east and
 * green the slope to the north. The light in the scene uses it, so craters get real shadows.
 */
function slopes(heights, metresPerStep, planetRadius, exaggerate) {
  const metresPerPixel = (2 * Math.PI * planetRadius) / WIDTH;
  const strength = (exaggerate * metresPerStep) / (2 * metresPerPixel);
  const at = (x, y) => heights[clamp(y, HEIGHT - 1) * WIDTH + ((x + WIDTH) % WIDTH)];
  const data = Buffer.alloc(WIDTH * HEIGHT * 3, 128);
  for (let y = 0; y < HEIGHT; y++) {
    // Towards the poles the map is stretched sideways, so a pixel is fewer metres wide there.
    const squeeze = Math.max(Math.sin((Math.PI * (y + 0.5)) / HEIGHT), 0.08);
    for (let x = 0; x < WIDTH; x++) {
      const east = ((at(x + 1, y) - at(x - 1, y)) * strength) / squeeze;
      const north = (at(x, y - 1) - at(x, y + 1)) * strength;
      const steep = Math.hypot(east, north, 1);
      const i = (y * WIDTH + x) * 3;
      data[i] = clamp(Math.round(128 + (127 * east) / steep));
      data[i + 1] = clamp(Math.round(128 + (127 * north) / steep));
    }
  }
  return data;
}

/** Makes a list of 16-bit heights as big as the other maps. */
async function resizeHeights(input, options) {
  const data = await sharp(input, options)
    .resize(WIDTH, HEIGHT, { fit: 'fill' })
    .toColourspace('grey16')
    .raw({ depth: 'ushort' })
    .toBuffer();
  return new Uint16Array(data.buffer, data.byteOffset, data.length / 2);
}

async function sky() {
  // Half of the sky around the middle of the Milky Way. The camera never looks at the other half.
  const size = 3000;
  const photo = () => sharp(`${from}/sky/eso0932a.jpg`).extract({ left: 1500, top: 0, width: size, height: size });
  const data = await photo().raw().toBuffer();
  // A median filter wipes out small dots and keeps the clouds, so this is the sky without stars.
  // The thousands of faint stars are blurry when you see the photo this large, so they are
  // turned down. The scene draws sharp ones on top.
  const clouds = await photo().median(7).blur(1.2).raw().toBuffer();
  for (let i = 0; i < data.length; i++) data[i] = clouds[i] + Math.max(data[i] - clouds[i], 0) * 0.4;
  // The photo has a grey haze. Taking it off gives the black of the page.
  const haze = 11;
  repaint(data, (r, g, b) => {
    const grey = (r + g + b) / 3;
    return [r, g, b].map((c) => (c + (grey - c) * 0.18 - haze) * 1.12);
  });
  await save('sky', data, size, size, 58);
}

async function earth() {
  const land = await pixels('earth/earth.jpg', 3);
  const [clouds, night] = await Promise.all([pixels('clouds/clouds.jpg', 1), pixels('night/night.jpg', 3)]);
  // Three black and white pictures in one file: clouds, city lights, and where the water is.
  const extra = Buffer.alloc(land.length);
  for (let i = 0; i < land.length; i += 3) {
    const [r, g, b] = [land[i], land[i + 1], land[i + 2]];
    extra[i] = clouds[i / 3];
    // City lights are yellow. The land around them is dark blue, so blue is what tells them apart.
    extra[i + 1] = clamp((Math.min(night[i], night[i + 1]) - 0.75 * night[i + 2] - 12) * 2.2);
    extra[i + 2] = clamp((b - 1.15 * Math.max(r, g * 0.95)) * 12);
  }
  await save('earth-extra', extra, WIDTH, HEIGHT, 60);
  repaint(land, (r, g, b) => {
    const grey = 0.3 * r + 0.59 * g + 0.11 * b;
    return [r, g, b].map((c) => (c + (grey - c) * 0.22) * 1.08);
  });
  await save('earth', land, WIDTH, HEIGHT, 62);
}

async function mars() {
  // Darker and less orange than the original: orange is reserved for the printer.
  const ground = repaint(await pixels('mars/mars.jpg', 3), (r, g, b) => {
    const grey = 0.3 * r + 0.59 * g + 0.11 * b;
    return [r * 0.5 + grey * 0.16, g * 0.34 + grey * 0.15, b * 0.46 + grey * 0.16];
  });
  await save('mars', ground, WIDTH, HEIGHT, 62);

  // Heights in metres, as signed 16-bit numbers, from 0 to 360 degrees. The picture starts at
  // 180, so the two halves change places.
  const raw = readFileSync(`${from}/marsheight/megt90n000eb.img`);
  const [width, height] = [5760, 2880];
  const metres = new Uint16Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      metres[y * width + ((x + width / 2) % width)] = raw.readInt16BE((y * width + x) * 2) + 10000;
    }
  }
  const heights = await resizeHeights(metres, { raw: { width, height, channels: 1 } });
  await save('mars-slopes', slopes(heights, 1, 3_390_000, 8), WIDTH, HEIGHT, 55);
}

async function moon() {
  // Only a small moon in this scene, so the pictures can be small as well.
  const [width, height] = [1024, 512];
  await save('moon', await pixels('moon/moon.tif', 3, width, height), width, height, 62);
  const heights = await resizeHeights(`${from}/moonheight/ldem.tif`); // in steps of half a metre
  const all = sharp(slopes(heights, 0.5, 1_737_400, 2.6), { raw: { width: WIDTH, height: HEIGHT, channels: 3 } });
  await save('moon-slopes', await all.resize(width, height).raw().toBuffer(), width, height, 55);
}

/**
 * Fills the part of a map that nobody has photographed: everything beyond the row `edge`, to the south
 * (1) or to the north (-1). It continues as a mirror of what is on the other side of that row, a bit
 * darker. Further on it comes from another place, or you would see that it is a mirror.
 */
function continued(map, width, edge, towards) {
  const height = width / 2;
  const ground = Buffer.from(map);
  const end = towards === 1 ? height : -1;
  for (let y = edge; y !== end; y += towards) {
    const away = Math.abs(y - edge);
    const row = Math.round(edge - towards * away * 0.8) * width;
    const mix = Math.min(away / (0.08 * height), 1);
    const dark = 1 - (0.3 * away) / Math.abs(end - edge);
    for (let x = 0; x < width; x++) {
      const elsewhere = (x + Math.round(0.37 * width)) % width;
      for (let c = 0; c < 3; c++) {
        ground[(y * width + x) * 3 + c] = (map[(row + x) * 3 + c] * (1 - mix) + map[(row + elsewhere) * 3 + c] * mix) * dark;
      }
    }
  }
  return ground;
}

async function pluto() {
  // It was winter in the south when the only spacecraft flew past, so the map is black below 25 degrees.
  const ground = continued(await pixels('pluto/pluto.jpg', 3), WIDTH, Math.round(HEIGHT * (0.5 + 25 / 180)), 1);
  await save('pluto', ground, WIDTH, HEIGHT, 55);
}

async function mercury() {
  // A bit warmer and darker than the original. Mercury really is, and it keeps it apart from the
  // Moon. It has no slopes: the craters in this photo already have their own shadows.
  const ground = repaint(await pixels('mercury/mercury.jpg', 3), (r, g, b) => [r * 0.98, g * 0.87, b * 0.77]);
  await save('mercury', ground, WIDTH, HEIGHT, 50);
}

/** Takes away a part of the colour. Orange is reserved for the printer, and Jupiter has a lot of it. */
const paler = (part) => (r, g, b) => {
  const grey = 0.3 * r + 0.59 * g + 0.11 * b;
  return [r, g, b].map((c) => c + (grey - c) * part);
};

async function jupiter() {
  await save('jupiter', repaint(await pixels('jupiter/jupiter.jpg', 3), paler(0.32)), WIDTH, HEIGHT, 58);
}

async function saturn() {
  await save('saturn', repaint(await pixels('saturn/saturn.jpg', 3, 2048, 1024), paler(0.2)), 2048, 1024, 60);
  // The rings are the same all the way round, so one line from the inside to the outside is enough.
  for (const [end, width] of [['', 2048], ['-small', 820]]) {
    const line = sharp(`${from}/saturnring/ring.png`).extract({ left: 0, top: 250, width: 8192, height: 1 });
    await line.resize(width, 4, { fit: 'fill' }).avif({ quality: 80, chromaSubsampling: '4:4:4' }).toFile(`${to}/saturn-rings${end}.avif`);
  }
}

async function neptune() {
  await save('neptune', repaint(await pixels('neptune/neptune.jpg', 3, 2048, 1024), paler(0.25)), 2048, 1024, 60);
}

/** Colours for a black and white photo: `dark` where it is black, `light` where it is white. */
const between = (dark, light) => (r) => dark.map((c, i) => c + (light[i] - c) * (r / 255));
/** The Cassini photos show infrared and ultraviolet as colours. Your eyes would see far less. */
const asYouSeeIt = (bright, contrast) => (r, g, b) => {
  const grey = 0.3 * r + 0.59 * g + 0.11 * b;
  return [r, g, b].map((c) => (c * 0.3 + grey * 0.7 - 120) * contrast + bright);
};

const MOONS = {
  ganymede: between([38, 31, 26], [205, 196, 184]),
  europa: between([62, 34, 22], [226, 219, 206]),
  callisto: between([16, 12, 9], [214, 200, 180]),
  io: (r, g, b) => {
    const grey = 0.3 * r + 0.59 * g + 0.11 * b;
    return [r, g, b].map((c) => (c * 0.72 + grey * 0.28) * 0.95);
  },
  phobos: (r) => [1, 0.92, 0.84].map((tint) => ((r - 120) * 1.7 + 98) * tint),
  deimos: (r) => [1, 0.9, 0.79].map((tint) => r * tint),
  dione: asYouSeeIt(150, 1.25),
  tethys: asYouSeeIt(165, 1.35),
  mimas: asYouSeeIt(140, 1.35),
  rhea: asYouSeeIt(146, 1.3),
  enceladus: asYouSeeIt(184, 1), // the whitest of all: fresh ice
  iapetus: asYouSeeIt(138, 1), // its dark side is as black as space, so no more contrast here
  // Pinkish ice, as Voyager 2 saw it.
  triton: (r, g, b) => asYouSeeIt(172, 1)(r, g, b).map((c, i) => c * [1.02, 0.93, 0.88][i]),
  charon: between([20, 17, 15], [222, 214, 206]),
};

/** What to do about the parts of a map that nobody has photographed. */
const GAPS = {
  io: fromTheSameColumn,
  triton: (data, width) => continued(data, width, width / 4, -1), // it was winter in the north
  charon: async (data, width) => sharpened(continued(data, width, Math.round(0.275 * width), 1), width, [0.42, 0.22, 0.2, 0.28], 1.2),
  callisto: (data, width) => sharpened(data, width, [0.08, 0.12, 0.45, 0.4], 1.6, 112),
  deimos: (data, width) => sharpened(data, width, [0.12, 0.15, 0.4, 0.5], 1.2, 118),
};

/** The poles of Io are black in the map. Every column continues there with the last colour it has. */
function fromTheSameColumn(data, width) {
  const height = width / 2;
  for (let x = 0; x < width; x++) {
    for (const step of [1, -1]) {
      const edge = step === 1 ? 0 : height - 1;
      let y = edge;
      while (data[(y * width + x) * 3] < 60 && Math.abs(y - edge) < height / 5) y += step;
      y += 3 * step; // the first pixels next to the black are darker too
      for (let gap = edge; gap !== y; gap += step) data.copy(data, (gap * width + x) * 3, (y * width + x) * 3, (y * width + x) * 3 + 3);
    }
  }
  return data;
}

/**
 * For a map that is sharp in one place and a blur in another, because the spacecraft was further away
 * there. The blur gets fine craters from the sharp part. `sharp` says where that is: from the left, from
 * the top, width and height, all from 0 to 1. `light` is the brightness everywhere, or leave it out to
 * keep the light and dark areas of the map.
 */
async function sharpened(data, width, [left, top, wide, high], contrast, light) {
  const height = width / 2;
  const blurred = (pixels) => sharp(pixels, { raw: { width, height, channels: 3 } }).blur(width / 73).raw().toBuffer();
  const slow = await blurred(data);
  const crater = data.map((value, i) => clamp(128 + value - slow[i]));
  const rough = await blurred(crater.map((value) => Math.abs(value - 128) * 4));
  // Back and forth through the sharp part, so no seams show.
  const there = (part, size) => (1 - Math.abs(((part / size) % 2) - 1)) * size;
  const at = (x, y) => (Math.round((top + there(y / height, high)) * height) * width + Math.round((left + there(x / width, wide)) * width)) * 3;
  const middle = rough[at(width * wide * 0.5, height * high * 0.5)];
  const ground = Buffer.alloc(data.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3;
      const blur = clamp(1.7 - (2 * rough[i]) / middle, 1); // 0 where it is sharp, 1 where it is not
      const fine = (crater[i] - 128) * (1 - blur) + (crater[at(x, y)] - 128) * blur;
      ground.fill(clamp((light ?? slow[i]) + contrast * fine), i, i + 3);
    }
  }
  return ground;
}

/** The moons are small on the screen, so small pictures are enough. */
async function moons() {
  for (const [name, paint] of Object.entries(MOONS)) {
    const width = name === 'phobos' || name === 'deimos' ? 512 : 1024;
    const data = await pixels(`${name}/${name}.jpg`, 3, width, width / 2);
    await save(name, repaint((await GAPS[name]?.(data, width)) ?? data, paint), width, width / 2, 50);
  }
}

/**
 * Small round pictures for the page itself, so it looks right without the 3D scene as well. Those of
 * Jupiter, Saturn and the unfinished planets were taken in the scene itself.
 */
async function icons() {
  const size = 112;
  const light = [-0.55, 0.6, 0.58];
  const draw = async (name, colourAt) => {
    const data = Buffer.alloc(size * size * 4);
    for (let i = 0; i < size * size; i++) {
      const x = (((i % size) + 0.5) / size) * 2 - 1;
      const y = 1 - ((Math.floor(i / size) + 0.5) / size) * 2;
      const reach = Math.hypot(x, y);
      if (reach >= 1) continue;
      const z = Math.sqrt(1 - reach * reach);
      const colour = colourAt(x, y, z, Math.max(x * light[0] + y * light[1] + z * light[2], 0));
      for (let c = 0; c < 3; c++) data[i * 4 + c] = clamp(colour[c]);
      data[i * 4 + 3] = clamp(((1 - reach) * size) / 2, 1) * 255; // a soft edge
    }
    await sharp(data, { raw: { width: size, height: size, channels: 4 } }).webp({ quality: 86 }).toFile(`${to}/icon-${name}.webp`);
  };
  const [w, h] = [1024, 512];
  for (const [name, facing] of [['mercury', 40], ['earth', 12], ['mars', -62], ['neptune', 0], ['pluto', 0]]) {
    const map = await sharp(`${to}/${name}.avif`).resize(w, h).raw().toBuffer();
    await draw(name, (x, y, z, lit) => {
      const u = Math.floor(((Math.atan2(x, z) / (2 * Math.PI) + 0.5 + facing / 360 + 1) % 1) * w);
      const v = Math.floor((0.5 - Math.asin(y) / Math.PI) * h);
      return [0, 1, 2].map((c) => map[(v * w + u) * 3 + c] * (0.06 + 1.5 * lit));
    });
  }
  // The star has no map. Clouds of random numbers, from coarse to fine, stand in for its gas.
  const random = (x, y) => Math.abs(Math.sin(x * 127.1 + y * 311.7) * 43758.5453) % 1;
  const smooth = (x, y) => {
    const [cx, cy] = [Math.floor(x), Math.floor(y)];
    const [px, py] = [x - cx, y - cy].map((t) => t * t * (3 - 2 * t));
    const row = (r) => random(cx, r) * (1 - px) + random(cx + 1, r) * px;
    return row(cy) * (1 - py) + row(cy + 1) * py;
  };
  await draw('star', (x, y, z) => {
    const gas = 0.5 * smooth(x * 4 + 9, y * 4 + 5) + 0.3 * smooth(x * 9, y * 9) + 0.2 * smooth(x * 21, y * 21);
    const bright = Math.min(Math.max((gas - 0.22) * 1.9, 0), 1) * (0.35 + 0.65 * z ** 0.6);
    return [70 + 200 * bright ** 0.7, 8 + 120 * bright ** 2.4, 6 + 95 * bright ** 2.6];
  });
}

/** For a phone that keeps the site on its home screen. The logo is in src/logo.svg. */
async function touchIcon() {
  const logo = readFileSync('src/logo.svg', 'utf8').replace('.nozzle { fill: #16161a }', '.nozzle { fill: #fff }');
  const picture = await sharp(Buffer.from(logo), { density: 135 }).resize(116, 116).png().toBuffer();
  const black = sharp({ create: { width: 180, height: 180, channels: 3, background: '#000' } });
  await black.composite([{ input: picture, gravity: 'centre' }]).png().toFile('src/logo-touch.png');
}

const all = { sky, mercury, earth, mars, jupiter, saturn, neptune, pluto, moon, moons, touchIcon };
const wanted = process.argv.slice(3);
await Promise.all(Object.entries(all).map(([name, make]) => (wanted.length === 0 || wanted.includes(name)) && make()));
await icons();
