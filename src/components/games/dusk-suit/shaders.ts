// 노을 슈트 / Dusk Suit shaders. The whole city is drawn from code: facades, windows, streets, water and sky.
// Every fragment shader ends with three's tone-mapping and colour-space chunks, so it matches the standard materials.

const FOG = /* glsl */ `
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
vec3 applyFog(vec3 col, vec3 world, vec3 cam) {
  float d = length(world - cam);
  float f = 1.0 - exp(-pow(d * uFogDensity, 1.5));
  // Looking toward the sun, the haze glows.
  vec3 v = normalize(world - cam);
  float s = pow(max(dot(v, uSunDir), 0.0), 6.0);
  vec3 fogc = mix(uFogColor, uSunColor, s * 0.45);
  return mix(col, fogc, clamp(f, 0.0, 1.0));
}
float hash11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
`;

export const BUILDING_VERT = /* glsl */ `
attribute float aStyle;
attribute float aKind;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vLocal;
varying vec3 vSize;
varying float vStyle;
varying float vKind;
void main() {
  mat4 m = modelMatrix * instanceMatrix;
  vec4 w = m * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormal = normal;
  vLocal = position;
  vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vStyle = aStyle;
  vKind = aKind;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const BUILDING_FRAG = /* glsl */ `
${FOG}
uniform vec3 uSkyTop;
uniform vec3 uSkyLow;
uniform vec3 uAmbient;
uniform float uLit;      // share of windows lit, 0..1
uniform float uNight;    // 0 dusk .. 1 night
uniform float uFlash;    // lightning
uniform float uTime;
uniform vec3 uPalette[6];
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vLocal;
varying vec3 vSize;
varying float vStyle;
varying float vKind;

void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(cameraPosition - vWorld);
  float sun = max(dot(n, uSunDir), 0.0);
  float sky = 0.55 + 0.45 * n.y;
  int kind = int(vKind + 0.5);
  vec3 base = uPalette[int(floor(vStyle * 5.99))];
  vec3 col;
  float emit = 0.0;
  vec3 emitCol = vec3(1.0, 0.72, 0.42);

  // Ground-level darkening: streets between tall walls get less sky.
  float ao = mix(0.55, 1.0, smoothstep(0.0, 18.0, vWorld.y));

  if (kind == 2) { // bridge: weathered stone and a lit rail
    col = vec3(0.42, 0.38, 0.34) * (uAmbient * sky + uSunColor * sun * 0.9);
    float rail = step(0.8, fract(vLocal.y + 0.5));
    emit = rail * 0.6 * (0.3 + uNight);
  } else if (kind == 3) { // crane: painted steel, orange and white bands
    float band = step(0.5, fract(vWorld.y / 6.0));
    vec3 paint = mix(vec3(0.85, 0.32, 0.12), vec3(0.9, 0.88, 0.82), band * step(vStyle, 0.4));
    col = paint * (uAmbient * sky + uSunColor * sun);
    emit = step(0.98, fract(vWorld.y / 6.0)) * 2.0 * uNight;
    emitCol = vec3(1.0, 0.2, 0.15);
  } else if (kind == 4) { // containers: ribbed steel in a few colours
    vec3 cc[4] = vec3[4](vec3(0.55, 0.12, 0.1), vec3(0.08, 0.3, 0.5), vec3(0.75, 0.55, 0.12), vec3(0.15, 0.42, 0.3));
    float tier = floor(vWorld.y / 2.6);
    vec3 paint = cc[int(mod(floor(vStyle * 7.0 + tier * 3.0 + floor(vWorld.x / 6.0)), 4.0))];
    float rib = 0.85 + 0.15 * step(0.5, fract((vWorld.x + vWorld.z) * 2.0));
    col = paint * rib * (uAmbient * sky + uSunColor * sun);
  } else if (abs(n.y) > 0.5) { // roofs: tar and gravel, a parapet line, rooftop gear lights at night
    vec2 edge = (vec2(0.5) - abs(vLocal.xz)) * vec2(vSize.x, vSize.z);
    float parapet = 1.0 - step(0.8, min(edge.x, edge.y));
    float grit = hash21(floor(vWorld.xz * 2.0)) * 0.08;
    col = mix(vec3(0.2, 0.2, 0.22) + grit, base * 0.8, parapet) * (uAmbient * 0.8 + uSunColor * sun * 0.7);
    float beacon = step(length(edge - vec2(1.6)), 0.5);
    emit = beacon * (0.5 + 0.5 * sin(uTime * 3.0 + vStyle * 30.0)) * 3.0 * (0.2 + uNight);
    emitCol = vec3(1.0, 0.2, 0.18);
  } else { // facades
    vec2 uv = abs(n.x) > 0.5 ? vec2(vWorld.z, vWorld.y) : vec2(vWorld.x, vWorld.y);
    float glassy = step(0.62, vStyle);
    float floorH = mix(3.6, 4.2, glassy);
    float colW = mix(3.2, 1.8, glassy);
    vec2 cell = vec2(uv.x / colW, uv.y / floorH);
    vec2 id = floor(cell);
    vec2 f = fract(cell);
    float win = step(0.16, f.x) * step(f.x, 0.84) * step(0.22, f.y) * step(f.y, 0.86);
    win = mix(win, step(0.06, f.x) * step(0.1, f.y), glassy);
    float ground = step(uv.y, 4.5); // shopfronts
    float topBand = step(vSize.y * (vLocal.y + 0.5), 0.0);
    // Glass reflects the sky; at night it goes dark except where a room is lit.
    float fres = pow(1.0 - max(dot(v, n), 0.0), 3.0);
    vec3 r = reflect(-v, n);
    vec3 skyRef = mix(uSkyLow, uSkyTop, clamp(r.y * 1.5 + 0.2, 0.0, 1.0));
    float sunGlint = pow(max(dot(r, uSunDir), 0.0), 60.0) * (1.0 - uNight);
    vec3 glass = mix(vec3(0.025, 0.035, 0.055), skyRef * 0.5, 0.18 + 0.62 * fres) + uSunColor * sunGlint * 3.0;
    // Some rooms have their blinds down: a soft tint of the facade colour behind the glass.
    float blind = step(0.72, hash21(floor(cell) + vec2(vStyle * 37.0, 3.0)));
    glass = mix(glass, base * 0.35 * (uAmbient + uSunColor * 0.4), blind * 0.7);
    vec3 wall = base * (uAmbient * sky + uSunColor * sun * 1.1) * ao;
    col = mix(wall, glass, win);
    float seed = hash21(id + vec2(vStyle * 91.0, floor(vWorld.x * 0.013 + vWorld.z * 0.007) * 17.0));
    float lit = step(seed, uLit) * win * (1.0 - ground);
    float warm = hash11(seed * 71.0);
    emitCol = mix(vec3(1.0, 0.7, 0.4), vec3(0.75, 0.88, 1.0), step(0.75, warm));
    emit = lit * (0.35 + 0.4 * hash11(seed * 13.0));
    // Lit shop windows along the street.
    emit = max(emit, ground * win * 0.9 * (0.4 + uNight));
    col *= 1.0 - 0.15 * topBand;
  }
  col += emitCol * emit;
  col += vec3(0.5, 0.6, 0.9) * uFlash * (0.3 + 0.7 * sky) * 0.6;
  col = applyFog(col, vWorld, cameraPosition);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const GROUND_VERT = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const GROUND_FRAG = /* glsl */ `
${FOG}
uniform float uHalf;
uniform float uPitch;
uniform float uStreet;
uniform vec4 uWater;     // x,y: z band 1; z,w: z band 2 (unused = 0,0)
uniform float uOutside;  // 1: beyond the city is sea, 0: land
uniform vec3 uSkyTop;
uniform vec3 uSkyLow;
uniform vec3 uAmbient;
uniform float uNight;
uniform float uTime;
uniform float uFlash;
varying vec3 vWorld;

float waterAt(vec2 p) {
  float w = 0.0;
  if (uWater.y > uWater.x) w = max(w, step(uWater.x, p.y) * step(p.y, uWater.y));
  if (uWater.w > uWater.z) w = max(w, step(uWater.z, p.y) * step(p.y, uWater.w));
  float outside = step(uHalf + 30.0, max(abs(p.x), abs(p.y)));
  return max(w, outside * uOutside);
}

void main() {
  vec2 p = vWorld.xz;
  vec3 v = normalize(cameraPosition - vWorld);
  vec3 col;
  float water = waterAt(p);
  if (water > 0.5) {
    // Water: sky reflection with moving ripples and a sun path.
    vec2 q = p * 0.06;
    float rip = sin(q.x * 3.1 + uTime * 1.3) * sin(q.y * 2.3 - uTime * 0.9) + 0.5 * sin((q.x + q.y) * 6.0 + uTime * 2.1);
    vec3 n = normalize(vec3(rip * 0.05, 1.0, rip * 0.04));
    vec3 r = reflect(-v, n);
    vec3 skyRef = mix(uSkyLow, uSkyTop, clamp(r.y * 2.0, 0.0, 1.0));
    float fres = 0.25 + 0.75 * pow(1.0 - max(v.y, 0.0), 4.0);
    float glint = pow(max(dot(r, uSunDir), 0.0), 120.0) * 6.0 * (1.0 - uNight);
    col = mix(vec3(0.02, 0.05, 0.08), skyRef, fres) + uSunColor * glint;
    // City lights on the water at night.
    col += vec3(1.0, 0.65, 0.35) * uNight * 0.08 * (0.5 + 0.5 * sin(p.x * 0.4 + uTime * 2.0));
  } else {
    vec2 c = mod(p + uHalf, uPitch);
    float hw = uStreet * 0.5;
    vec2 ds = min(c, uPitch - c); // distance to the nearest street centre line, per axis
    float onX = step(ds.x, hw);
    float onZ = step(ds.y, hw);
    float street = max(onX, onZ);
    float inside = step(max(abs(p.x), abs(p.y)), uHalf + hw);
    vec3 asphalt = vec3(0.09, 0.09, 0.1) + hash21(floor(p * 3.0)) * 0.02;
    vec3 pave = vec3(0.36, 0.34, 0.31) + hash21(floor(p * 0.8)) * 0.04;
    // Lane marks: dashed centre lines; zebra crossings at the corners.
    float dashX = onX * (1.0 - onZ) * step(ds.x, 0.18) * step(0.5, fract(p.y / 6.0));
    float dashZ = onZ * (1.0 - onX) * step(ds.y, 0.18) * step(0.5, fract(p.x / 6.0));
    // Zebra crossings just outside each junction, stripes across the walking direction.
    float zebraZ = onZ * (1.0 - onX) * step(hw + 0.6, ds.x) * step(ds.x, hw + 4.4) * step(0.5, fract(p.y / 1.3)) * step(ds.y, hw - 1.0);
    float zebraX = onX * (1.0 - onZ) * step(hw + 0.6, ds.y) * step(ds.y, hw + 4.4) * step(0.5, fract(p.x / 1.3)) * step(ds.x, hw - 1.0);
    vec3 road = mix(asphalt, vec3(0.8, 0.75, 0.55), max(dashX, dashZ));
    road = mix(road, vec3(0.46), max(zebraX, zebraZ));
    col = mix(pave, road, street);
    col = mix(vec3(0.16, 0.2, 0.14), col, inside);
    float sun = max(uSunDir.y, 0.0);
    col *= uAmbient * 0.9 + uSunColor * sun * 0.8;
    // Wet streets on the storm night and at dusk: a soft sheen of the sky.
    float sheen = pow(1.0 - max(v.y, 0.0), 5.0) * (0.15 + 0.5 * uNight) * street;
    col = mix(col, uSkyLow, sheen);
    // Street-light pools at night.
    float pool = street * pow(max(0.0, 1.0 - length(vec2(fract(c.x / 30.0) - 0.5, fract(c.y / 30.0) - 0.5)) * 2.2), 2.0);
    col += vec3(1.0, 0.7, 0.4) * pool * uNight * 0.25;
  }
  col += vec3(0.5, 0.6, 0.9) * uFlash * 0.15;
  col = applyFog(col, vWorld, cameraPosition);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}
`;

export const SKY_FRAG = /* glsl */ `
uniform vec3 uSkyTop;
uniform vec3 uSkyLow;
uniform vec3 uHorizon;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uNight;
uniform float uFlash;
uniform float uTime;
varying vec3 vDir;
float hash21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = mix(uHorizon, uSkyLow, smoothstep(-0.02, 0.18, h));
  col = mix(col, uSkyTop, smoothstep(0.15, 0.75, h));
  col = mix(col, uSkyLow * 0.4, smoothstep(0.0, -0.3, h));
  float s = max(dot(d, uSunDir), 0.0);
  col += uSunColor * (pow(s, 600.0) * 30.0 + pow(s, 24.0) * 0.6 + pow(s, 4.0) * 0.18) * (1.0 - uNight * 0.85);
  // A layer of long evening clouds, lit from below by the low sun.
  if (h > 0.0) {
    vec2 uv = d.xz / (h + 0.12) * 1.4 + vec2(uTime * 0.004, 0.0);
    float c = smoothstep(0.5, 0.85, fbm(uv * vec2(0.6, 1.8)));
    vec3 cloud = mix(uSkyLow * 0.8, uSunColor * 1.1, pow(s, 3.0) * 0.8 + 0.2) * (1.0 - uNight * 0.7);
    col = mix(col, cloud, c * smoothstep(0.0, 0.25, h) * 0.8);
    // Stars at night.
    vec2 g = floor(d.xz / (h + 0.3) * 260.0);
    float st = step(0.997, hash21(g)) * uNight * smoothstep(0.1, 0.5, h) * (1.0 - c);
    col += vec3(st);
  }
  col += vec3(0.6, 0.7, 1.0) * uFlash * smoothstep(-0.1, 0.4, h);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** Additive glow (jets, beacons, rings, lights): colour times intensity, fading at the edges of the mesh's uv. */
export const GLOW_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const BEAM_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uPower;
uniform float uTime;
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  float edge = 1.0 - abs(vUv.x - 0.5) * 2.0;
  float up = pow(1.0 - vUv.y, 1.4);
  float pulse = 0.75 + 0.25 * sin(uTime * 4.0 - vWorld.y * 0.15);
  float a = edge * edge * up * pulse * uPower;
  gl_FragColor = vec4(uColor * a, a);
}
`;

export const FLAME_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uPower;
uniform float uTime;
varying vec2 vUv;
void main() {
  // A cone with uv.y along its length (0 at the nozzle) and uv.x around it.
  float along = vUv.y;
  float flicker = 0.85 + 0.15 * sin(uTime * 60.0 + vUv.x * 30.0);
  float core = pow(1.0 - along, 2.5);
  vec3 col = mix(uColor, vec3(1.0, 0.95, 0.9), core * 0.8);
  float a = core * flicker * uPower;
  gl_FragColor = vec4(col * a * 3.0, a);
}
`;

export const POINTS_VERT = /* glsl */ `
attribute float aSize;
attribute vec3 aColor;
attribute float aAlpha;
uniform float uPixel;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(aSize * uPixel / max(1.0, -mv.z), 0.0, 64.0);
  vColor = aColor;
  vAlpha = aAlpha;
}
`;

export const POINTS_FRAG = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float a = smoothstep(0.5, 0.0, length(c)) * vAlpha;
  gl_FragColor = vec4(vColor * a, a);
}
`;

/** Cars as lights moving along the streets, positioned entirely in the vertex shader. */
export const TRAFFIC_VERT = /* glsl */ `
attribute vec4 aLane;   // x: line coordinate, y: axis (0 = along x, 1 = along z), z: direction (+1/-1), w: speed
attribute vec3 aRange;  // x: from, y: to, z: phase
uniform float uTime;
uniform float uPixel;
varying vec3 vColor;
varying float vAlpha;
void main() {
  float len = aRange.y - aRange.x;
  float s = aRange.x + mod(aRange.z + uTime * aLane.w, len);
  if (aLane.z < 0.0) s = aRange.y - (s - aRange.x);
  float side = aLane.z * 3.2;
  vec3 p = aLane.y < 0.5 ? vec3(s, 0.8, aLane.x + side) : vec3(aLane.x - side, 0.8, s);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(5.0 * uPixel / max(1.0, -mv.z), 0.0, 9.0);
  // Toward the camera you see headlights, away from it tail lights.
  vec3 dir = aLane.y < 0.5 ? vec3(aLane.z, 0.0, 0.0) : vec3(0.0, 0.0, aLane.z);
  vec3 toCam = normalize(cameraPosition - p);
  float facing = dot(dir, toCam);
  vColor = facing > 0.0 ? vec3(1.0, 0.92, 0.75) * 2.2 : vec3(1.0, 0.12, 0.08) * 1.6;
  vAlpha = 1.0;
}
`;
