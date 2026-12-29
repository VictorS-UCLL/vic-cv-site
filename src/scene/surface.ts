// What the bodies look like: a real map on the outside, rock on the inside.
//
// Three.js does the light, the shadows and the reflections. This adds small programs to its
// shader (the program on the graphics card that places and colours everything). They answer
// three questions Three.js can't know the answer to:
//   1. Where does this corner of a piece go?                     `bend`
//   2. Which spot on the map of the planet is this?              `mapAt`
//   3. What does it look like inside, where it is broken open?   `rock`
// Every point remembers where on the planet it belongs, so a piece that flies off takes its part
// of the map with it.

import {
  Color,
  CustomBlending,
  Matrix3,
  Matrix4,
  MeshDepthMaterial,
  MeshStandardMaterial,
  OneFactor,
  ShaderChunk,
  Vector3,
  Vector4,
  type Texture,
} from 'three';
import type { BodySpec, SurfaceName } from '../data/system';
import { NOISE, noiseUniforms } from './noise';
import { MOST_OTHERS, SUN_DIRECTION } from './sun';
import type { TextureName, Textures } from './textures';

/** From where to where the rings of Saturn go, in times its radius. Both are the real numbers. */
export const RINGS = { from: 1.16, to: 2.34 };

/** Reserved: this orange means "being printed right now" and nothing else. */
export const HOT = '#FF6A2B';

interface Look {
  /** The photo, and what goes with it: slopes, or clouds and city lights. */
  maps?: [ground: TextureName, extra?: TextureName];
  /** How far the axis leans over, in degrees. */
  tilt: number;
  /** And how far its north pole leans away from you. You look down on the planets, so this shows more
      of the south. */
  away?: number;
  /** The longitude that faces the camera at the start, in degrees east. */
  facing: number;
  /** Seconds for one turn around its axis. A moon has none of its own, see `day` in createSurface. */
  day: number;
  /** How long it is in every direction, for one that isn't round. The last one points to its planet. */
  stretch?: [number, number, number];
  /** How lumpy it is, for one that isn't round either. 0 is smooth. */
  lumps?: number;
  /** For a moon: how light it is, and how deep its craters are. */
  brightness?: number;
  craters?: number;
  /** GLSL that sets the colour of the outside and which way it faces. */
  paint: string;
}

/** Mountains and craters: the ground leans, and the light does the rest. */
const relief = (brightness: number) => /* glsl */ `
  diffuseColor.rgb = groundHere * ${brightness.toFixed(2)};
  vec2 slope = (extraHere.rg - 0.502) * 2.0;
  facing = normalize(outwards - (east * slope.x + north * slope.y) * 1.15);
`;

/**
 * For a moon there is only a photo. So what is light in it is taken for high ground, and what is dark
 * for low ground. That isn't quite true, but then the light falls into the craters, and without it a
 * moon looks like a photo on a ball. The steps aside are one pixel on the screen.
 *
 * All moons share this one program. The graphics card needs time to prepare each different one.
 */
const photo = (name: TextureName, brightness = 1.5, craters = 2.6): Look => ({
  maps: [name],
  tilt: 0,
  facing: 0,
  day: 0,
  brightness,
  craters,
  paint: /* glsl */ `
    vec2 aside = vec2(max(fwidth(where.y) * 0.7, 0.001), 0.0);
    float toEast = texture2D(groundMap, where + aside.xy).g - texture2D(groundMap, where - aside.xy).g;
    float toNorth = texture2D(groundMap, where - aside.yx).g - texture2D(groundMap, where + aside.yx).g;
    facing = normalize(facing - (east * toEast + north * toNorth) * craters / (groundHere.g + 0.25));
    diffuseColor.rgb = groundHere * brightness;
  `,
});

/** Nobody has a map of the smallest moons. So their shape and brightness are real, and the craters are
    those of Mimas. */
const unmapped = (stretch: Look['stretch'], lumps: number, brightness: number): Look => ({ ...photo('mimas', brightness), stretch, lumps });

const LOOKS: Record<SurfaceName, Look> = {
  earth: {
    maps: ['earth', 'earth-extra'],
    tilt: 23.4,
    facing: 12,
    day: 260,
    paint: /* glsl */ `
      float water = extraHere.b;
      // Clouds lie above the ground, so their shadow falls a little to the side of them.
      float cloud = smoothstep(0.08, 0.85, extraHere.r);
      float shade = smoothstep(0.1, 0.9, texture2D(extraMap, where + vec2(0.0022, 0.0028)).r);
      diffuseColor.rgb = mix(groundHere * (1.0 - 0.55 * shade), vec3(0.86, 0.88, 0.9), cloud);
      roughnessFactor = mix(0.95, 0.42, water * (1.0 - cloud));
      cityLights = vec3(1.0, 0.72, 0.42) * extraHere.g * (1.0 - cloud) * 1.6;
    `,
  },
  mars: { maps: ['mars', 'mars-slopes'], tilt: 25.2, facing: -62, day: 280, paint: relief(1.15) },
  moon: { maps: ['moon', 'moon-slopes'], tilt: 6.7, facing: -8, day: 420, paint: relief(1.9) },
  // Turns slowly, so its heart stays in view for a while.
  pluto: { maps: ['pluto'], tilt: 0, facing: -20, day: 900, paint: 'diffuseColor.rgb = groundHere * 1.15;' },
  mercury: { maps: ['mercury'], tilt: 0, facing: 40, day: 340, paint: 'diffuseColor.rgb = pow(groundHere * 1.5, vec3(1.3));' },
  // The Great Red Spot is in the south, and faces you at the start.
  jupiter: { maps: ['jupiter'], tilt: 3.1, away: 38, facing: -50, day: 300, paint: 'diffuseColor.rgb = pow(groundHere, vec3(1.15));' },
  saturn: {
    maps: ['saturn', 'saturn-rings'],
    tilt: 26.7,
    facing: 0,
    day: 220,
    // The rings throw a shadow on the clouds: go from here towards the sun, and see whether that
    // passes through them.
    paint: /* glsl */ `
      diffuseColor.rgb = pow(groundHere, vec3(1.3));
      totalEmissiveRadiance += diffuseColor.rgb * 0.07; // the bright rings light up its night a little
      vec3 axis = vec3(0.0, 1.0, 0.0) * globe;
      float reach = -dot(outwards, axis) / dot(sun, axis);
      float across = (length(outwards + sun * reach) - RINGS_FROM) / (RINGS_TO - RINGS_FROM);
      if (reach > 0.0 && across > 0.0 && across < 1.0) diffuseColor.rgb *= 1.0 - 0.8 * texture2D(extraMap, vec2(across, 0.5)).a;
    `,
  },
  neptune: { maps: ['neptune'], tilt: 28.3, facing: 0, day: 240, paint: 'diffuseColor.rgb = groundHere;' },
  io: photo('io', 1.5, 0.5), // covered in lava, so it has no craters
  europa: photo('europa', 1.5, 0.5), // the smoothest of all
  ganymede: photo('ganymede', 1.5, 1.2),
  callisto: photo('callisto'),
  mimas: photo('mimas'),
  enceladus: photo('enceladus'),
  tethys: photo('tethys'),
  dione: photo('dione'),
  rhea: photo('rhea'),
  iapetus: photo('iapetus'),
  // All your eyes would see of it is haze, a bit darker around the north pole.
  titan: {
    tilt: 0,
    facing: 0,
    day: 0,
    paint: 'diffuseColor.rgb = mix(vec3(0.6, 0.4, 0.13), vec3(0.4, 0.24, 0.08), smoothstep(0.45, 0.95, onGlobe.y));',
  },
  triton: photo('triton', 1.5, 1.2),
  proteus: unmapped([1.04, 0.96, 1], 0.25, 0.6), // as dark as soot
  // Its north pole is red: that is gas from Pluto, which froze there.
  charon: {
    ...photo('charon'),
    paint: photo('charon').paint + 'diffuseColor.rgb *= mix(vec3(1.0), vec3(1.5, 0.86, 0.72), smoothstep(0.55, 0.9, onGlobe.y));',
  },
  styx: unmapped([0.86, 0.76, 1.52], 0.5, 1.8),
  nix: unmapped([0.89, 0.84, 1.34], 0.5, 1.6),
  kerberos: unmapped([0.83, 0.75, 1.58], 0.5, 1.6),
  hydra: unmapped([0.94, 0.8, 1.33], 0.5, 2.2), // clean ice
  // The real one is 26 by 23 by 18 km. It is too light to pull itself into a ball.
  phobos: { ...photo('phobos'), stretch: [1.03, 0.82, 1.17], lumps: 0.45 },
  deimos: { ...photo('deimos'), stretch: [0.97, 0.82, 1.26], lumps: 0.45 },
  // Not real ones, but this is what most of the small ones look like.
  boulder: { ...photo('deimos', 0.9), stretch: [0.9, 0.95, 1.15], lumps: 0.9 },
  rubble: { ...photo('phobos', 1.1), stretch: [1.1, 0.8, 1.1], lumps: 0.8 },
  star: {
    tilt: 7,
    facing: 0,
    day: 300,
    // There is no map of vicLab, so its surface is worked out: gas that boils up in bright cells
    // and sinks back between them, with a few darker spots where it is cooler.
    paint: /* glsl */ `
      vec3 at = onGlobe * 3.2;
      vec3 flow = vec3(cloudy(at + time * 0.05), cloudy(at.yzx - time * 0.04), cloudy(at.zxy + 9.0));
      float broad = cloudy(at * 0.9 + flow * 1.5);
      float cells = cloudy(onGlobe * 26.0 + flow * 2.0 + time * 0.08);
      float grains = noise(onGlobe * 62.0 + flow * 5.0 - time * 0.2);
      float threads = 1.0 - abs(2.0 * cloudy(onGlobe * 6.0 + flow * 4.0 - time * 0.03) - 1.0);
      float bright = 0.2 + 0.3 * smoothstep(0.3, 0.7, broad) + 0.38 * smoothstep(0.25, 0.75, cells) + 0.1 * grains;
      bright += 0.42 * pow(threads, 9.0) * smoothstep(0.42, 0.62, broad);
      bright *= mix(0.3, 1.0, smoothstep(0.24, 0.36, broad + 0.12 * cells)); // the spots

      // You look less deep into the gas near the rim, so you only see the cooler top of it.
      float towardsYou = clamp(dot(normalize(vViewPosition), normalize(toView * outwards)), 0.0, 1.0);
      bright *= mix(0.36, 1.0, pow(towardsYou, 0.6));
      vec3 glow = mix(vec3(0.05, 0.001, 0.001), vec3(0.62, 0.016, 0.01), smoothstep(0.05, 0.5, bright));
      glow = mix(glow, vec3(1.0, 0.13, 0.075), smoothstep(0.42, 0.78, bright));
      glow = mix(glow, vec3(1.0, 0.66, 0.54), smoothstep(0.74, 1.1, bright));
      diffuseColor.rgb = vec3(0.02);
      totalEmissiveRadiance += glow * burning;
    `,
  },
};

const BEND = /* glsl */ `
  uniform float bodyRadius;
  uniform float ragged;
  uniform mat3 globe;
  uniform vec3 stretch;
  uniform float lumps;
  ${NOISE}
  // Everything is worked out for a perfect ball. This makes it longer, shorter and lumpy at the very
  // end, along the directions of its own map, so the shape turns together with the photo on it.
  vec3 stretched(vec3 spot) {
    vec3 at = globe * spot;
    if (lumps > 0.0) at *= 1.0 + lumps * (noise(at * 1.7 / bodyRadius + 4.0) - 0.5);
    return transpose(globe) * (stretch * at);
  }
  #ifdef USE_INSTANCING
    attribute vec3 rest; // of each piece: height of its layer, thickness of its layer, turn
    attribute float hot; // 1 when it was just printed, 0 when it is cold
    attribute float fresh; // 1 when it belongs to a new version, see release.ts
    attribute float skin;
    vec3 bend(vec3 corner) {
      float height = rest.x + corner.y * rest.y;
      // Pythagoras: how wide a ball is at this height.
      float reach = corner.x * sqrt(max(bodyRadius * bodyRadius - height * height, 0.0));
      float angle = rest.z + corner.z;
      vec3 spot = vec3(cos(angle) * reach, height, -sin(angle) * reach);
      if (ragged == 0.0) return spot;
      // Rock doesn't break along straight lines. So push every corner a bit aside, in a way that
      // only depends on where it is: neighbours still fit together, but no cut is straight.
      // The noise has a grid. The 0.37 keeps the edges of the layers off its lines, because there the
      // graphics card can round two neighbours to different sides, and that leaves a crack.
      vec3 at = spot * 3.2 / bodyRadius + 0.37;
      spot += (vec3(noise(at), noise(at + 31.0), noise(at + 57.0)) - 0.5) * 0.17 * bodyRadius;
      // The outside has to stay on the ball, and the rock inside a bit below it, or it sticks out.
      float size = length(spot);
      return spot * (corner.x > 0.999 ? bodyRadius / size : min(1.0, 0.98 * bodyRadius / size));
    }
  #endif
`;

const SHARED = /* glsl */ `
  varying vec3 atRest; // where this point belongs in the whole planet
  varying vec3 facingAtRest;
  varying float isSkin;
  varying float heat;
  varying float isNew;
  varying vec3 inWorld;
  varying mat3 toView; // turns a direction in the planet into one as the camera sees it
`;

const PLACE_NORMAL = /* glsl */ `
  vec3 objectNormal = normal;
  #ifdef USE_INSTANCING
    float turned = rest.z + position.z;
    vec3 outward = vec3(cos(turned), 0.0, -sin(turned));
    vec3 onward = vec3(-sin(turned), 0.0, -cos(turned));
    objectNormal = skin > 0.5 ? normalize(bend(position)) : normal.x * outward + vec3(0.0, normal.y, 0.0) + normal.z * onward;
  #endif
  objectNormal = normalize(transpose(globe) * (globe * objectNormal / stretch));
  #ifdef USE_INSTANCING
    bool isOutside = skin > 0.5;
    vec3 outside = bend(position);
  #else
    bool isOutside = true;
    vec3 outside = position;
  #endif
  if (lumps > 0.0 && isOutside) {
    // Feel around: a small step in two directions tells which way the ground leans here.
    vec3 up = normalize(outside);
    vec3 a = normalize(cross(up, vec3(0.36, 0.48, 0.8))) * 0.12;
    vec3 b = cross(up, a);
    objectNormal = normalize(cross(
      stretched(normalize(up + a) * bodyRadius) - stretched(normalize(up - a) * bodyRadius),
      stretched(normalize(up + b) * bodyRadius) - stretched(normalize(up - b) * bodyRadius)
    ));
  }
`;

const PLACE = /* glsl */ `
  #ifdef USE_INSTANCING
    atRest = bend(position);
    isSkin = skin;
    heat = hot;
    isNew = fresh;
    toView = mat3(modelViewMatrix) * mat3(instanceMatrix);
  #else
    atRest = position;
    isSkin = 1.0;
    heat = 0.0;
    isNew = 0.0;
    toView = mat3(modelViewMatrix);
  #endif
  vec3 transformed = stretched(atRest);
  #ifdef USE_INSTANCING
    inWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
  #else
    inWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
  #endif
  facingAtRest = objectNormal;
`;

const PLACE_SHADOW = /* glsl */ `
  #ifdef USE_INSTANCING
    vec3 transformed = stretched(bend(position));
  #else
    vec3 transformed = stretched(position);
  #endif
`;

const TOOLS = /* glsl */ `
  uniform vec3 sun; // the side its light comes from, see sun.ts
  uniform vec4 others[${MOST_OTHERS}]; // the balls between it and the light: where, and how big
  uniform int othersCount;
  uniform vec3 rodFrom; // the nozzle at work, see sun.ts
  uniform vec3 rodTo;
  uniform float rodThick;
  const float RINGS_FROM = float(${RINGS.from});
  const float RINGS_TO = float(${RINGS.to});
  uniform float faded; // 1 is gone, see Focus.tsx
  uniform float bodyRadius;
  uniform float layerHeight;
  uniform mat3 globe; // turns a direction in the planet into a direction on its map
  uniform sampler2D groundMap;
  uniform sampler2D extraMap;
  uniform vec3 rockColour;
  uniform vec3 hotColour;
  uniform float molten;
  uniform float scorched;
  uniform float burning;
  uniform float brightness;
  uniform float craters;
  uniform float time;
  ${NOISE}

  /** The spot on a flat map that belongs to a direction. */
  vec2 mapAt(vec3 direction) {
    float across = atan(direction.x, direction.z) / 6.2831853 + 0.5;
    // Where the left and right edges of the map meet, this jumps from 1 to 0. The graphics card
    // would take that for a huge step and draw a blurry line. Counted from the other side of
    // the planet there is no jump there, so use whichever changes the least.
    float fromBehind = fract(across + 0.5) - 0.5;
    across = fwidth(across) <= fwidth(fromBehind) + 0.0001 ? across : fromBehind;
    return vec2(across, 0.5 - asin(clamp(direction.y, -1.0, 1.0)) / 3.1415927);
  }

  float edge(float past, float ahead) {
    float soft = 0.008 + 0.012 * ahead; // further away, the edge is softer
    return smoothstep(-soft, soft, past);
  }

  /** How much of the light gets past everything around it. 0 is in the middle of a shadow. */
  float pastOthers() {
    float light = 1.0;
    for (int i = 0; i < othersCount; i++) {
      vec3 way = others[i].xyz - inWorld;
      float ahead = dot(way, sun);
      if (ahead > 0.0) light *= edge(length(way - sun * ahead) - others[i].w, ahead);
    }
    if (rodThick > 0.0) {
      // The spot on the rod that comes closest to the way to the light.
      vec3 rod = rodTo - rodFrom;
      vec3 way = rodFrom - inWorld;
      float along = dot(rod, sun);
      float at = clamp((along * dot(way, sun) - dot(rod, way)) / max(dot(rod, rod) - along * along, 0.0001), 0.0, 1.0);
      way += rod * at;
      float ahead = dot(way, sun);
      if (ahead > 0.0) light *= edge(length(way - sun * ahead) - rodThick, ahead);
    }
    return light;
  }

  float roughRock(vec3 at) { return cloudy(at * 7.0) + 0.5 * cloudy(at * 23.0); }
`;

const PAINT = (paint: string, hasMaps: boolean) => /* glsl */ `
  diffuseColor.a = 1.0 - faded;
  vec3 outwards = normalize(atRest);
  vec3 onGlobe = globe * outwards;
  vec3 east = normalize(vec3(onGlobe.z, 0.0001, -onGlobe.x)) * globe;
  vec3 north = normalize(cross(outwards, east));
  vec2 where = mapAt(onGlobe);
  ${hasMaps ? 'vec3 groundHere = texture2D(groundMap, where).rgb; vec3 extraHere = texture2D(extraMap, where).rgb;' : ''}
  vec3 facing = normalize(facingAtRest);
  vec3 cityLights = vec3(0.0);
  float roughnessFactor = 0.96;

  #ifdef WHOLE
    ${paint}
  #else
  if (isSkin > 0.5) {
    ${paint}
    // A new version has no craters yet: bare grey, with the lines of the printer still in it.
    float seam = smoothstep(0.0, 0.12, abs(fract(atRest.y / layerHeight) - 0.5));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42) * (0.8 + 0.3 * cloudy(atRest * 14.0)) * mix(0.6, 1.0, seam), isNew);
    totalEmissiveRadiance += hotColour * heat * 2.4;
  } else {
    // Broken open. A dark crust, then rock, and a core that still glows right after an impact.
    float depth = length(atRest) / bodyRadius;
    float h = roughRock(atRest);
    const float NEAR = 0.012;
    vec3 climb = vec3(roughRock(atRest + vec3(NEAR, 0, 0)), roughRock(atRest + vec3(0, NEAR, 0)), roughRock(atRest + vec3(0, 0, NEAR))) - h;
    climb /= NEAR;
    vec3 flatSide = normalize(cross(dFdx(atRest), dFdy(atRest)));
    facing = dot(flatSide, facing) < 0.0 ? -flatSide : flatSide;
    facing = normalize(facing - 0.1 * (climb - dot(climb, facing) * facing));

    // It was printed, so there are fine lines in it: rings from above, layers from the side.
    float reach = length(atRest.xz) / sqrt(max(bodyRadius * bodyRadius - atRest.y * atRest.y, 0.0001));
    float line = abs(facingAtRest.y) > 0.5 ? reach * 16.0 : atRest.y / layerHeight;
    float groove = smoothstep(0.5, 0.36, abs(fract(line) - 0.5));

    vec3 rock = mix(rockColour, vec3(0.3), isNew) * mix(0.5, 1.0, smoothstep(0.45, 0.95, depth));
    rock *= mix(0.45, 1.0, smoothstep(0.985, 0.95, depth)); // the crust
    diffuseColor.rgb = rock * (0.35 + 0.95 * h) * mix(0.62, 1.0, groove) * mix(1.0, 0.3, scorched);

    float cracks = pow(1.0 - abs(2.0 * cloudy(atRest * 9.0) - 1.0), 5.0);
    float core = smoothstep(1.0, 0.15, depth);
    // Only the core of a broken planet is hot. In a crater all of the rock is.
    float hotRock = mix(0.55 * core * core + cracks * core * 1.7, 0.3 + 1.3 * cracks, scorched);
    totalEmissiveRadiance += vec3(1.0, 0.04, 0.018) * molten * hotRock;
    totalEmissiveRadiance += hotColour * heat * smoothstep(0.88, 1.0, reach) * 1.4;
  }
  #endif
`;

const NIGHT = /* glsl */ `
  float daylight = dot(reflectedLight.directDiffuse, vec3(0.4)) / (dot(diffuseColor.rgb, vec3(0.4)) + 0.02);
  // The light panels in Lights.tsx are there for the nozzle. Out here it is nearly dark. In the shade
  // there is a bit more of it, or you would hardly see the night side of a planet.
  reflectedLight.indirectDiffuse *= mix(0.36, 0.22, smoothstep(0.0, 0.6, daylight));
  reflectedLight.indirectSpecular *= 0.12;
  // You only see the lights of the cities where it is night.
  totalEmissiveRadiance += cityLights * smoothstep(0.16, 0.02, daylight);
`;

/** Three.js has one direction for the main light. Here every body has its own, and others can be in the way. */
const LIGHTS = ShaderChunk.lights_pars_begin
  .replace('light.color = directionalLight.color;', 'light.color = directionalLight.color * pastOthers();')
  .replace('light.direction = directionalLight.direction;', 'light.direction = normalize(mat3(viewMatrix) * sun);');

/** Which way is north on a planet that looks like this. */
export const axisOf = (surface: SurfaceName) => new Vector3(0, 1, 0).applyAxisAngle(new Vector3(0, 0, 1), (-LOOKS[surface].tilt * Math.PI) / 180);

const insert = (shader: string, at: string, code: string) => shader.replace(`#include <${at}>`, code);

export function createSurface(spec: BodySpec, textures: Textures) {
  const look = LOOKS[spec.surface];
  const map = (name?: TextureName): Texture | null => (name ? textures[name] : null);
  // The shader reads these on every frame, so changing a value here changes the picture.
  const uniforms = {
    ...noiseUniforms,
    bodyRadius: { value: spec.radius },
    layerHeight: { value: (2 * spec.radius) / spec.layers },
    globe: { value: new Matrix3() },
    stretch: { value: new Vector3(...(look.stretch ?? [1, 1, 1])) },
    lumps: { value: look.lumps ?? 0 },
    brightness: { value: look.brightness ?? 1 },
    craters: { value: look.craters ?? 0 },
    groundMap: { value: map(look.maps?.[0]) },
    extraMap: { value: map(look.maps?.[1]) },
    rockColour: { value: new Color(spec.colour) },
    hotColour: { value: new Color(HOT) },
    /** 1 while the planet is in pieces, so the cuts look broken. A print has straight ones. */
    ragged: { value: 0 },
    /** How much the inside still glows after an impact. */
    molten: { value: 0 },
    /** 1 while there is only a crater in the ground: burnt black, and glowing for a moment. */
    scorched: { value: 0 },
    /** How bright the star burns. */
    burning: { value: 1 },
    time: { value: 0 },
    faded: { value: 0 },
    sun: { value: SUN_DIRECTION.clone() },
    rodFrom: { value: new Vector3() },
    rodTo: { value: new Vector3() },
    rodThick: { value: 0 },
    othersCount: { value: 0 },
    others: { value: Array.from({ length: MOST_OTHERS }, () => new Vector4()) },
  };

  const material = new MeshStandardMaterial();
  material.customProgramCacheKey = () => look.paint; // one shader for all surfaces that are painted alike
  const build: MeshStandardMaterial['onBeforeCompile'] = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    let vertex = insert(shader.vertexShader, 'common', `#include <common>\n${BEND}\n${SHARED}`);
    vertex = insert(vertex, 'beginnormal_vertex', PLACE_NORMAL);
    shader.vertexShader = insert(vertex, 'begin_vertex', PLACE);

    let fragment = insert(shader.fragmentShader, 'common', `#include <common>\n${SHARED}\n${TOOLS}`);
    fragment = insert(fragment, 'lights_pars_begin', LIGHTS);
    fragment = insert(fragment, 'map_fragment', PAINT(look.paint, look.maps !== undefined));
    fragment = insert(fragment, 'roughnessmap_fragment', '');
    fragment = insert(fragment, 'normal_fragment_maps', 'normal = normalize(toView * facing);');
    shader.fragmentShader = insert(fragment, 'aomap_fragment', NIGHT);
  };

  material.onBeforeCompile = build;

  // The same without the rock inside, for a planet that is whole. The rock is most of the work when
  // the graphics card prepares this, and on a whole planet nobody would ever see it.
  const whole = new MeshStandardMaterial();
  whole.defines = { ...whole.defines, WHOLE: '' };
  whole.customProgramCacheKey = material.customProgramCacheKey;
  whole.onBeforeCompile = build;

  // Shadows are drawn by a simpler shader, which has to give everything the same shape.
  const shadow = new MeshDepthMaterial();
  shadow.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    const vertex = insert(shader.vertexShader, 'common', `#include <common>\n${BEND}`);
    shader.vertexShader = insert(vertex, 'begin_vertex', PLACE_SHADOW);
  };

  // For a planet that fades. If it was drawn half see-through just like that, you would see the rock
  // inside it. So first this marks how far away its outside is, without any colour. Then the graphics
  // card leaves out everything behind that.
  const outside = new MeshDepthMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  outside.onBeforeCompile = shadow.onBeforeCompile;
  outside.transparent = true;

  // The blending is always set up, or Three.js would prepare a second program without it.
  for (const each of [material, whole]) {
    each.blending = CustomBlending;
    each.blendSrcAlpha = OneFactor;
  }

  const radians = Math.PI / 180;
  const tilt = new Matrix4().makeRotationX((look.away ?? 0) * radians).multiply(new Matrix4().makeRotationZ(look.tilt * radians));
  const spin = new Matrix4();
  return {
    material,
    whole,
    shadow,
    outside,
    uniforms,
    /** 0 is all there, 1 is gone. What is see-through has to be drawn after everything behind it. */
    fade(faded: number) {
      uniforms.faded.value = faded;
      material.transparent = whole.transparent = faded > 0;
    },
    /** Turns the map around the axis of the planet. `days` counts how often it went round. */
    turnTo(days: number) {
      spin.makeRotationY((look.facing * Math.PI) / 180 - days * 2 * Math.PI);
      uniforms.globe.value.setFromMatrix4(spin.multiply(tilt));
    },
    /** A moon always shows its planet the same side, like ours does: a day is as long as an orbit. */
    day: spec.moonOf ? -spec.orbit!.periodSeconds : look.day,
  };
}
