/**
 * OIYO Quake Wave Simulator — Custom WebGL 2 Seismic Wave Renderer + Crisp 2D Cartographic Overlay.
 *
 * Architecture (zero Three.js / Unity / Unreal):
 * 1. Rasterizes accurate South Korea + islands + neighbor landmass polygons onto a 512x512 RGBA8
 *    cartography texture once at initialization.
 * 2. WebGL 2 fragment shader computes true-km isotropic distance per pixel from the epicenter,
 *    rendering:
 *    - Deep seismic-command ocean with subtle bathymetry and calibrated 1° radar graticule
 *    - Elevated Korean Peninsula relief with coastal rim highlight
 *    - Live Allen-Wald-Worden (2012) MMI intensity ShakeMap heatmap behind the S-wave front
 *    - Crisp electric-cyan P-wave compression front & molten amber-crimson S-wave shear front
 *    - Pulsing epicenter rupture beacon & subtle shear-zone ground ripple
 * 3. Crisp 2D canvas overlay renders city pins, localized neighborhood labels, live P/S arrival
 *    countdown badges, 100 km scale bar, and a live rolling 3-phase seismograph for the target city.
 * 4. Composite frame helper merges WebGL 2 + 2D overlay (+ Shorts 9:16 header/watermark) onto a
 *    recording canvas for direct 30–60s WebM capture.
 */

import type { Locale } from "../i18n";
import {
  KOREA_BOUNDS,
  ISLAND_MARKS,
  computeViewportTransform,
  geoToCanvas,
  type GeoPoint,
  type MapBounds,
  type ViewportInsets,
  type ViewportTransform,
} from "./korea-map-data";
import { NEIGHBOR_RINGS, SOUTH_KOREA_RINGS } from "./korea-coastline";
import { layoutLabels, type LabelRequest, type Rect } from "./quake-label-layout";
import {
  AWW12_COEFFS,
  P_WAVE_SPEED_KM_S,
  S_WAVE_SPEED_KM_S,
  sampleSeismogram,
  surfaceWaveRadiusKm,
  type StationQuakeReport,
} from "./quake-wave";

/** 지도 무늬가 덮는 범위. 가로·세로 어느 화면비에서도 땅이 화면 끝까지 이어지게 넓게 잡는다. */
const LAND_TEX_BOUNDS: MapBounds = { minLon: 119.5, maxLon: 137.5, minLat: 29, maxLat: 43, refLatDeg: 36.2 };
const LAND_TEX_W = 2048;
const LAND_TEX_H = 1976;

/** 화면 크기에 맞춘 글자·선 배율. */
function overlayScale(w: number, h: number): number {
  return Math.max(0.75, Math.min(2, Math.min(w, h) / 480));
}

/** 위 띠와 아래 지진계가 차지하는 높이. 지도는 그 사이에 그린다. */
export function overlayInsets(w: number, h: number, cinemaMode: boolean): ViewportInsets {
  const s = overlayScale(w, h);
  return cinemaMode ? { top: 96 * s, bottom: 118 * s } : { top: 8 * s, bottom: 96 * s };
}

const FULLSCREEN_VERT = /* glsl */ `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](
  vec2(-1.0, -1.0),
  vec2( 3.0, -1.0),
  vec2(-1.0,  3.0)
);
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

/** GLSL 실수 표기. */
const glf = (v: number): string => v.toFixed(4);

const QUAKE_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUv;

uniform sampler2D uLandTex;
uniform vec2 uResolution;
uniform vec4 uMapRect;      // (mapX, mapY, mapW, mapH) in pixels
uniform vec4 uViewGeo;     // (minLon, maxLon, minLat, maxLat) of uMapRect
uniform vec4 uTexGeo;      // same for the land texture
uniform vec2 uEpicenterPx;  // epicenter (x, y) in pixels
uniform float uKmPerPx;
uniform float uMagnitude;
uniform float uDepthKm;
uniform float uElapsedSec;
uniform float uPRadiusKm;
uniform float uSRadiusKm;
uniform float uShowHeatmap; // 1.0 or 0.0
uniform float uClockSec;

out vec4 outColor;

vec3 acesFilmic(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

// KMA / ShakeMap inspired MMI intensity colormap (II teal -> IV gold -> VI orange -> VIII+ crimson)
vec3 mmiColor(float mmi) {
  float t = clamp((mmi - 1.5) / 7.0, 0.0, 1.0);
  vec3 c0 = vec3(0.08, 0.42, 0.56); // II-III mild cyan-teal
  vec3 c1 = vec3(0.24, 0.74, 0.62); // III-IV jade
  vec3 c2 = vec3(0.96, 0.76, 0.20); // V amber-gold
  vec3 c3 = vec3(0.98, 0.40, 0.16); // VI-VII molten orange
  vec3 c4 = vec3(0.92, 0.14, 0.36); // VIII+ seismic crimson
  vec3 col = mix(c0, c1, smoothstep(0.00, 0.25, t));
  col = mix(col, c2, smoothstep(0.22, 0.52, t));
  col = mix(col, c3, smoothstep(0.48, 0.76, t));
  col = mix(col, c4, smoothstep(0.72, 1.00, t));
  return col;
}

void main() {
  vec2 px = vUv * uResolution;
  vec2 mapUv = (px - uMapRect.xy) / max(vec2(1.0), uMapRect.zw);
  vec2 lonLat = vec2(mix(uViewGeo.x, uViewGeo.y, mapUv.x), mix(uViewGeo.w, uViewGeo.z, mapUv.y));
  vec2 landUv = vec2(
    (lonLat.x - uTexGeo.x) / (uTexGeo.y - uTexGeo.x),
    (uTexGeo.w - lonLat.y) / (uTexGeo.w - uTexGeo.z)
  );
  vec4 land = texture(uLandTex, landUv);
  float southMask = land.r;
  float relief = land.g;
  float neighborMask = land.b;
  float coastLine = land.a;

  // True isotropic km distance from epicenter
  vec2 deltaPx = px - uEpicenterPx;
  float distKm = length(deltaPx) * uKmPerPx;
  float rHyp = sqrt(distKm * distKm + uDepthKm * uDepthKm);

  // Deep seismic-observatory ocean background with subtle radial depth gradient
  vec2 centered = vUv - 0.5;
  vec3 ocean = mix(vec3(0.024, 0.046, 0.084), vec3(0.012, 0.022, 0.044), clamp(length(centered) * 1.4, 0.0, 1.0));

  // Subtle 1-degree lat/lon radar grid
  vec2 gf = abs(fract(lonLat - 0.5) - 0.5) / max(vec2(0.0001), fwidth(lonLat));
  float gridLine = 1.0 - min(min(gf.x, gf.y), 1.0);
  ocean += vec3(0.05, 0.11, 0.19) * gridLine * 0.18;

  // Bathymetric coastal shelf glow around South Korea
  ocean += vec3(0.03, 0.12, 0.20) * relief * (1.0 - southMask) * 0.65;

  // Neighbor land (North Korea, Japan, China, Russia) rendered subtly darker for clean focus on South Korea
  vec3 neighborCol = vec3(0.040, 0.056, 0.078);
  vec3 col = mix(ocean, neighborCol, neighborMask * (1.0 - southMask));

  // South Korea landmass with subtle warm-slate topographic elevation
  vec3 skBase = mix(vec3(0.050, 0.085, 0.092), vec3(0.082, 0.125, 0.118), relief);
  col = mix(col, skBase, southMask);

  // Subtle topographic coastline crisp rim
  col += vec3(0.28, 0.48, 0.66) * coastLine * 0.52;

  // 도시 표와 같은 식(predictContinuousMmi, AWW12 진원거리)을 같은 상수로 계산한다.
  float rSat = ${glf(AWW12_COEFFS.m1)} + ${glf(AWW12_COEFFS.m2)} * exp(uMagnitude - 5.0);
  float rEff = sqrt(rHyp * rHyp + rSat * rSat);
  float mmiRaw = ${glf(AWW12_COEFFS.c0)} + ${glf(AWW12_COEFFS.c1)} * uMagnitude + ${glf(AWW12_COEFFS.c2)} * log(rEff);
  mmiRaw += ${glf(AWW12_COEFFS.c4)} * log(max(rHyp, 50.0) / 50.0);
  float mmi = clamp(mmiRaw, 1.0, 12.0);

  // Expanding S-wave ShakeMap heatmap (only illuminates after S-wave passes each pixel)
  if (uShowHeatmap > 0.5 && uSRadiusKm > 0.5) {
    float insideS = 1.0 - smoothstep(uSRadiusKm - 8.0, uSRadiusKm + 3.0, distKm);
    float mmiStrength = smoothstep(2.0, 7.2, mmi);
    vec3 heat = mmiColor(mmi);
    float landBoost = mix(0.22, 0.62, southMask);
    col = mix(col, heat, insideS * mmiStrength * landBoost);

    // Subtle seismic iso-intensity contour rings every 1.0 MMI step inside S-zone
    float iso = abs(fract(mmi) - 0.5);
    float isoLine = smoothstep(0.055, 0.012, iso) * insideS * smoothstep(2.2, 3.5, mmi);
    col += heat * isoLine * 0.28;
  }

  // P-Wave (Primary compression wave — electric cyan)
  if (uPRadiusKm > 0.5) {
    float pDist = distKm - uPRadiusKm;
    float pBand = exp(-pow(pDist / 4.2, 2.0));
    float pTrailing = smoothstep(-28.0, 0.0, pDist) * step(pDist, 0.0);
    float pRipple = 0.5 + 0.5 * sin((uPRadiusKm - distKm) * 0.9 - uClockSec * 8.0);
    vec3 pCyan = vec3(0.20, 0.88, 1.00);
    col += pCyan * (pBand * 1.25 + pTrailing * pRipple * 0.14);
  }

  // S-Wave (Secondary shear wave — molten amber-crimson with shear oscillation trail)
  if (uSRadiusKm > 0.5) {
    float sDist = distKm - uSRadiusKm;
    float sBand = exp(-pow(sDist / 6.5, 2.0));
    float sCore = exp(-pow(sDist / 2.2, 2.0));
    float sTrailing = smoothstep(-48.0, 0.0, sDist) * step(sDist, 0.0);
    float shearWave = 0.5 + 0.5 * sin((uSRadiusKm - distKm) * 0.65 - uClockSec * 12.0);
    float mmiBoost = clamp((mmi - 1.5) / 5.5, 0.25, 1.25);
    vec3 sAmber = vec3(1.00, 0.44, 0.16);
    vec3 sCrimson = vec3(1.00, 0.18, 0.34);
    vec3 sCol = mix(sAmber, sCrimson, smoothstep(3.5, 7.0, mmi));
    col += sCol * (sBand * 1.15 + sTrailing * shearWave * 0.24) * mmiBoost;
    col += vec3(1.00, 0.92, 0.72) * sCore * 0.65 * mmiBoost;
  }

  // Epicenter hypocenter rupture glow (visible immediately at t >= 0)
  float epiPulse = 0.75 + 0.25 * sin(uClockSec * 6.5);
  float epiGlow = exp(-distKm / 12.0) * (0.45 + 0.35 * epiPulse);
  float epiCore = exp(-distKm / 3.2);
  col += vec3(1.00, 0.36, 0.24) * epiGlow;
  col += vec3(1.00, 0.96, 0.88) * epiCore * 0.9;

  // Subtle vignette + ACES tone mapping + sRGB gamma
  float vig = 1.0 - dot(centered, centered) * 0.28;
  vec3 ldr = acesFilmic(col * clamp(vig, 0.78, 1.0) * 1.08);
  ldr = pow(max(ldr, vec3(0.0)), vec3(1.0 / 2.2));
  outColor = vec4(ldr, 1.0);
}
`;

/**
 * 지도 무늬(R=남한, G=남한 둘레의 부드러운 음영, B=이웃 나라, A=해안선).
 * 캔버스에 담아 올리면 알파가 0인 곳의 RGB가 지워지므로 바이트 배열로 바로 올린다.
 */
function buildLandTexture(): Uint8Array {
  const W = LAND_TEX_W;
  const H = LAND_TEX_H;
  const B = LAND_TEX_BOUNDS;
  const out = new Uint8Array(W * H * 4);

  const toPath = (rings: readonly string[]): Path2D => {
    const path = new Path2D();
    for (const ring of rings) {
      const v = ring.split(" ").map(Number);
      for (let i = 0; i + 1 < v.length; i += 2) {
        const x = ((v[i] - B.minLon) / (B.maxLon - B.minLon)) * W;
        const y = ((B.maxLat - v[i + 1]) / (B.maxLat - B.minLat)) * H;
        if (i === 0) path.moveTo(x, y);
        else path.lineTo(x, y);
      }
      path.closePath();
    }
    return path;
  };

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  if (!g) return out;
  const south = toPath(SOUTH_KOREA_RINGS);
  const near = toPath(NEIGHBOR_RINGS);

  const bake = (channel: number, draw: () => void) => {
    g.globalCompositeOperation = "source-over";
    g.fillStyle = "#000000";
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#ffffff";
    draw();
    const data = g.getImageData(0, 0, W, H).data;
    for (let i = 0; i < data.length; i += 4) out[i + channel] = data[i];
  };

  bake(0, () => g.fill(south));
  bake(2, () => g.fill(near));
  bake(3, () => {
    g.lineJoin = "round";
    g.lineWidth = 1.6;
    g.strokeStyle = "#5c5c5c";
    g.stroke(near);
    g.lineWidth = 2.2;
    g.strokeStyle = "#ffffff";
    g.stroke(south);
  });
  bake(1, () => {
    // 작게 줄였다 다시 키워 흐린다. ctx.filter는 사파리에서 동작하지 않는다.
    const small = document.createElement("canvas");
    small.width = 128;
    small.height = Math.round((128 * H) / W);
    const sg = small.getContext("2d");
    if (!sg) return;
    sg.fillStyle = "#ffffff";
    sg.scale(small.width / W, small.height / H);
    sg.fill(south);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    g.drawImage(small, 0, 0, W, H);
  });
  return out;
}

export interface QuakeRenderParams {
  readonly epicenter: GeoPoint;
  readonly magnitude: number;
  readonly depthKm: number;
  readonly elapsedSec: number;
  readonly showHeatmap: boolean;
  readonly clockSec: number;
  /** 맞히기 판에서 답이 되는 고리를 숨길 때 false. */
  readonly showP?: boolean;
  readonly showS?: boolean;
}

export class QuakeWaveWebGlRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject | null;
  private readonly landTex: WebGLTexture | null;
  private readonly uniforms: {
    uLandTex: WebGLUniformLocation | null;
    uResolution: WebGLUniformLocation | null;
    uMapRect: WebGLUniformLocation | null;
    uViewGeo: WebGLUniformLocation | null;
    uTexGeo: WebGLUniformLocation | null;
    uEpicenterPx: WebGLUniformLocation | null;
    uKmPerPx: WebGLUniformLocation | null;
    uMagnitude: WebGLUniformLocation | null;
    uDepthKm: WebGLUniformLocation | null;
    uElapsedSec: WebGLUniformLocation | null;
    uPRadiusKm: WebGLUniformLocation | null;
    uSRadiusKm: WebGLUniformLocation | null;
    uShowHeatmap: WebGLUniformLocation | null;
    uClockSec: WebGLUniformLocation | null;
  };
  private disposed = false;
  private cinemaMode = false;
  private bounds: MapBounds = KOREA_BOUNDS;

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    gl: WebGL2RenderingContext,
    program: WebGLProgram,
  ) {
    this.gl = gl;
    this.program = program;
    this.vao = gl.createVertexArray();

    // Upload rasterized cartographic RGBA8 texture
    const land = buildLandTexture();
    this.landTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.landTex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, LAND_TEX_W, LAND_TEX_H, 0, gl.RGBA, gl.UNSIGNED_BYTE, land);
    gl.generateMipmap(gl.TEXTURE_2D);

    this.uniforms = {
      uLandTex: gl.getUniformLocation(program, "uLandTex"),
      uResolution: gl.getUniformLocation(program, "uResolution"),
      uMapRect: gl.getUniformLocation(program, "uMapRect"),
      uViewGeo: gl.getUniformLocation(program, "uViewGeo"),
      uTexGeo: gl.getUniformLocation(program, "uTexGeo"),
      uEpicenterPx: gl.getUniformLocation(program, "uEpicenterPx"),
      uKmPerPx: gl.getUniformLocation(program, "uKmPerPx"),
      uMagnitude: gl.getUniformLocation(program, "uMagnitude"),
      uDepthKm: gl.getUniformLocation(program, "uDepthKm"),
      uElapsedSec: gl.getUniformLocation(program, "uElapsedSec"),
      uPRadiusKm: gl.getUniformLocation(program, "uPRadiusKm"),
      uSRadiusKm: gl.getUniformLocation(program, "uSRadiusKm"),
      uShowHeatmap: gl.getUniformLocation(program, "uShowHeatmap"),
      uClockSec: gl.getUniformLocation(program, "uClockSec"),
    };

    this.resize();
  }

  static create(canvas: HTMLCanvasElement): QuakeWaveWebGlRenderer | null {
    const gl = canvas.getContext("webgl2", {
      antialias: false,
      alpha: false,
      depth: false,
      preserveDrawingBuffer: true, // needed for clean MediaRecorder composite frames
      powerPreference: "high-performance",
    });
    if (!gl) return null;

    const compile = (type: number, src: string): WebGLShader | null => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, FULLSCREEN_VERT);
    const fs = compile(gl.FRAGMENT_SHADER, QUAKE_FRAG);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return null;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return null;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return null;
    }
    return new QuakeWaveWebGlRenderer(canvas, gl, program);
  }

  setCinemaMode(on: boolean): void {
    this.cinemaMode = on;
  }

  /** 다른 범위를 크게 보고 싶을 때. */
  setBounds(bounds: MapBounds): void {
    this.bounds = bounds;
  }

  private viewport(w: number, h: number): ViewportTransform {
    return computeViewportTransform(w, h, this.bounds, overlayInsets(w, h, this.cinemaMode));
  }

  resize(): ViewportTransform {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(2, Math.round(this.canvas.clientWidth * dpr));
    const h = Math.max(2, Math.round(this.canvas.clientHeight * dpr));
    if (!this.disposed) {
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
      this.gl.viewport(0, 0, w, h);
    }
    return this.viewport(w, h);
  }

  render(params: QuakeRenderParams): ViewportTransform {
    const vp = this.viewport(this.canvas.width, this.canvas.height);
    if (this.disposed) return vp;

    const gl = this.gl;
    const epiPx = geoToCanvas(params.epicenter, vp);
    const pRadiusKm = surfaceWaveRadiusKm(params.elapsedSec, params.depthKm, P_WAVE_SPEED_KM_S);
    const sRadiusKm = surfaceWaveRadiusKm(params.elapsedSec, params.depthKm, S_WAVE_SPEED_KM_S);

    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.landTex);

    gl.uniform1i(this.uniforms.uLandTex, 0);
    gl.uniform2f(this.uniforms.uResolution, this.canvas.width, this.canvas.height);
    gl.uniform4f(this.uniforms.uMapRect, vp.mapX, vp.mapY, vp.mapW, vp.mapH);
    const vb = vp.bounds;
    const tb = LAND_TEX_BOUNDS;
    gl.uniform4f(this.uniforms.uViewGeo, vb.minLon, vb.maxLon, vb.minLat, vb.maxLat);
    gl.uniform4f(this.uniforms.uTexGeo, tb.minLon, tb.maxLon, tb.minLat, tb.maxLat);
    gl.uniform2f(this.uniforms.uEpicenterPx, epiPx.x, epiPx.y);
    gl.uniform1f(this.uniforms.uKmPerPx, vp.kmPerPx);
    gl.uniform1f(this.uniforms.uMagnitude, params.magnitude);
    gl.uniform1f(this.uniforms.uDepthKm, params.depthKm);
    gl.uniform1f(this.uniforms.uElapsedSec, params.elapsedSec);
    gl.uniform1f(this.uniforms.uPRadiusKm, params.showP === false ? 0 : pRadiusKm);
    gl.uniform1f(this.uniforms.uSRadiusKm, params.showS === false ? 0 : sRadiusKm);
    gl.uniform1f(this.uniforms.uShowHeatmap, params.showHeatmap ? 1 : 0);
    gl.uniform1f(this.uniforms.uClockSec, params.clockSec);

    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);

    return vp;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.landTex) this.gl.deleteTexture(this.landTex);
    if (this.vao) this.gl.deleteVertexArray(this.vao);
    this.gl.deleteProgram(this.program);
  }
}

export interface OverlayDrawOptions {
  readonly locale: Locale;
  readonly vp: ViewportTransform;
  readonly epicenter: GeoPoint;
  readonly magnitude: number;
  readonly depthKm: number;
  readonly elapsedSec: number;
  readonly clockSec: number;
  readonly reports: readonly StationQuakeReport[];
  readonly selectedCityId: string;
  readonly cinemaMode: boolean;
  readonly eventTitle: string;
  readonly disclaimerShort: string;
  readonly pLabel: string;
  readonly sLabel: string;
  readonly mmiLabel: string;
  readonly seismographLabel: string;
  readonly phaseLabels: {
    waiting: string;
    pArrived: string;
    sShaking: string;
    passed: string;
  };
}

function mmiAccentHex(level: number): string {
  if (level >= 8) return "#ff3355";
  if (level >= 6) return "#ff6b2b";
  if (level >= 5) return "#f7b733";
  if (level >= 4) return "#3dd6a5";
  return "#47c9ff";
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

interface MapLabel extends LabelRequest {
  readonly text: string;
  readonly font: string;
  readonly fill: string;
  readonly ink: string;
  readonly border?: string;
}

function drawMapLabels(
  ctx: CanvasRenderingContext2D,
  opts: OverlayDrawOptions,
  selected: StationQuakeReport | undefined,
  epiPx: { x: number; y: number },
  scale: number,
): void {
  const { vp, reports, locale, cinemaMode } = opts;
  const w = vp.width;
  const h = vp.height;
  const pad = 14 * scale;
  const font = (weight: number, size: number) => `${weight} ${Math.round(size * scale)}px Inter, system-ui, sans-serif`;

  const labels: MapLabel[] = [];
  // sizeText는 가장 길어질 때의 글자다. 진도가 붙어도 자리가 흔들리지 않게 미리 재 둔다.
  const add = (l: Omit<MapLabel, "w" | "h">, padX: number, boxH: number, sizeText = l.text) => {
    ctx.font = l.font;
    labels.push({ ...l, w: ctx.measureText(sizeText).width + padX * 2 * scale, h: boxH * scale });
  };

  add(
    {
      id: "epicenter",
      ...epiPx,
      r: 12 * scale,
      required: true,
      text: `M ${opts.magnitude.toFixed(1)} · ${opts.depthKm} km`,
      font: font(700, 11.5),
      fill: "rgba(185, 28, 28, 0.94)",
      ink: "#ffffff",
    },
    7,
    20,
  );

  const cityLabel = (r: StationQuakeReport) => {
    const name = r.station.name[locale] ?? r.station.name.en;
    const arrived = r.phase === "s-shaking" || r.phase === "passed";
    const isSelected = r === selected;
    add(
      {
        id: r.station.id,
        ...geoToCanvas(r.station, vp),
        r: (isSelected ? 6.5 : 4) * scale,
        required: isSelected,
        text: isSelected ? `${name} · ${opts.mmiLabel} ${r.mmiSpec.roman}` : arrived ? `${name} ${r.mmiSpec.roman}` : name,
        font: font(isSelected ? 700 : 600, isSelected ? 13 : 11),
        fill: isSelected ? "rgba(10, 20, 38, 0.94)" : "rgba(8, 16, 30, 0.72)",
        ink: isSelected ? "#ffffff" : "#e2e8f0",
        border: isSelected ? mmiAccentHex(r.mmiSpec.level) : undefined,
      },
      5,
      isSelected ? 22 : 17,
      isSelected ? undefined : `${name} ${r.mmiSpec.roman}`,
    );
  };

  if (selected) cityLabel(selected);
  for (const r of reports) if (r !== selected && r.station.major) cityLabel(r);
  if (selected && selected.epicentralKm >= 12) {
    const sel = geoToCanvas(selected.station, vp);
    add(
      {
        id: "distance",
        x: (epiPx.x + sel.x) / 2,
        y: (epiPx.y + sel.y) / 2,
        r: 0,
        text: `${Math.round(selected.epicentralKm)} km`,
        font: font(600, 11),
        fill: "rgba(8, 17, 32, 0.82)",
        ink: "#dbeafe",
      },
      6,
      18,
    );
  }
  if (!cinemaMode) for (const r of reports) if (r !== selected && !r.station.major) cityLabel(r);
  for (const isl of ISLAND_MARKS) {
    const pt = geoToCanvas(isl, vp);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 1.8 * scale, 0, Math.PI * 2);
    ctx.fillStyle = "#cbd5e1";
    ctx.fill();
    add(
      {
        id: isl.id,
        ...pt,
        r: 2 * scale,
        text: isl.name[locale] ?? isl.name.en,
        font: font(500, 10),
        fill: "rgba(8, 16, 30, 0.45)",
        ink: "#b6c4d6",
      },
      3,
      14,
    );
  }

  // 글자표가 가리면 안 되는 것: 도시 점, 진앙, 범례
  const dots: Rect[] = reports
    .filter((r) => r === selected || r.station.major || !cinemaMode)
    .map((r) => {
      const pt = geoToCanvas(r.station, vp);
      const d = (r === selected ? 7 : 4) * scale;
      return { x: pt.x - d, y: pt.y - d, w: d * 2, h: d * 2 };
    });
  const e = 11 * scale;
  const obstacles: Rect[] = [...dots, { x: epiPx.x - e, y: epiPx.y - e, w: e * 2, h: e * 2 }];
  if (!cinemaMode) {
    obstacles.push({ x: w - 148 * scale - pad, y: 0, w: 148 * scale + pad, h: 62 * scale + pad });
    // 왼쪽 위 경과 시간과 안내(HTML)
    obstacles.push({ x: 0, y: 0, w: Math.min(w * 0.4, 300 * scale), h: 66 * scale });
  }
  const insets = overlayInsets(w, h, cinemaMode);
  const edge = 6 * scale;
  const area: Rect = { x: edge, y: Math.max(edge, insets.top - 8 * scale), w: w - edge * 2, h: h - insets.top - insets.bottom + 8 * scale };
  const placed = layoutLabels(labels, area, obstacles, 4 * scale);

  // 덜 중요한 것부터 그려 중요한 글자표가 위에 오게 한다
  for (const l of [...labels].reverse()) {
    const box = placed.get(l.id);
    if (!box) continue;
    const cx = Math.max(box.x, Math.min(l.x, box.x + box.w));
    const cy = Math.max(box.y, Math.min(l.y, box.y + box.h));
    if (Math.hypot(cx - l.x, cy - l.y) > l.r + 12 * scale) {
      ctx.beginPath();
      ctx.moveTo(l.x, l.y);
      ctx.lineTo(cx, cy);
      ctx.strokeStyle = l.border ?? "rgba(226, 232, 240, 0.7)";
      ctx.lineWidth = 1.4 * scale;
      ctx.stroke();
    }
    roundRectPath(ctx, box.x, box.y, box.w, box.h, 5 * scale);
    ctx.fillStyle = l.fill;
    ctx.fill();
    if (l.border) {
      ctx.strokeStyle = l.border;
      ctx.lineWidth = 1.5 * scale;
      ctx.stroke();
    }
    ctx.font = l.font;
    ctx.fillStyle = l.ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(l.text, box.x + box.w / 2, box.y + box.h / 2);
  }
}

/**
 * Draws the crisp 2D cartographic overlay (city markers, arrival labels, epicenter pin,
 * scale bar, and live 3-phase seismograph) in pixel coordinates matching the WebGL 2 canvas.
 */
export function drawSeismicOverlay(
  ctx: CanvasRenderingContext2D,
  opts: OverlayDrawOptions,
): void {
  const { vp, reports, selectedCityId, elapsedSec, clockSec, cinemaMode } = opts;
  const w = vp.width;
  const h = vp.height;
  const scale = overlayScale(w, h);

  ctx.clearRect(0, 0, w, h);
  ctx.save();

  const selected = reports.find((r) => r.station.id === selectedCityId) ?? reports[0];
  const epiPx = geoToCanvas(opts.epicenter, vp);

  // 1. Connecting great-circle ray from epicenter to selected city
  if (selected) {
    const selPx = geoToCanvas(selected.station, vp);
    ctx.save();
    ctx.setLineDash([6 * scale, 5 * scale]);
    ctx.strokeStyle = "rgba(186, 230, 253, 0.42)";
    ctx.lineWidth = 1.5 * scale;
    ctx.beginPath();
    ctx.moveTo(epiPx.x, epiPx.y);
    ctx.lineTo(selPx.x, selPx.y);
    ctx.stroke();
    ctx.restore();

  }

  // 2. City markers & live arrival indicators
  for (const r of reports) {
    const isSelected = r.station.id === selectedCityId;
    if (!isSelected && !r.station.major && cinemaMode) continue;

    const pt = geoToCanvas(r.station, vp);
    const jitter =
      r.phase === "s-shaking"
        ? Math.sin(clockSec * 42 + pt.x) * 3.2 * scale * Math.max(0.3, r.liveShake)
        : r.phase === "p-arrived"
          ? Math.sin(clockSec * 58 + pt.y) * 1.1 * scale
          : 0;
    const cx = pt.x + jitter;
    const cy = pt.y + jitter * 0.6;

    // Live ripple ring when P or S arrives
    if (r.phase === "p-arrived" || r.phase === "s-shaking") {
      const pulse = (clockSec * 1.8) % 1;
      ctx.beginPath();
      ctx.arc(cx, cy, (6 + pulse * (isSelected ? 18 : 11)) * scale, 0, Math.PI * 2);
      ctx.strokeStyle =
        r.phase === "s-shaking"
          ? `rgba(255, 107, 43, ${(1 - pulse) * 0.85})`
          : `rgba(56, 232, 255, ${(1 - pulse) * 0.8})`;
      ctx.lineWidth = (isSelected ? 2.4 : 1.6) * scale;
      ctx.stroke();
    }

    // City dot
    const dotR = (isSelected ? 6.5 : r.station.major ? 4.2 : 3.0) * scale;
    ctx.beginPath();
    ctx.arc(cx, cy, dotR, 0, Math.PI * 2);
    ctx.fillStyle =
      r.phase === "s-shaking" || r.phase === "passed"
        ? mmiAccentHex(r.mmiSpec.level)
        : r.phase === "p-arrived"
          ? "#38e8ff"
          : isSelected
            ? "#ffffff"
            : "#cbd5e1";
    ctx.fill();
    ctx.lineWidth = (isSelected ? 2.4 : 1.2) * scale;
    ctx.strokeStyle = isSelected ? "#0b1324" : "rgba(6, 12, 24, 0.85)";
    ctx.stroke();
  }

  // 3. Epicenter crosshairs & diamond marker
  const eSize = 9 * scale;
  ctx.save();
  ctx.translate(epiPx.x, epiPx.y);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2 * scale;
  ctx.beginPath();
  ctx.moveTo(-eSize * 1.4, 0);
  ctx.lineTo(eSize * 1.4, 0);
  ctx.moveTo(0, -eSize * 1.4);
  ctx.lineTo(0, eSize * 1.4);
  ctx.stroke();

  ctx.fillStyle = "#ff3b30";
  ctx.beginPath();
  ctx.moveTo(0, -eSize);
  ctx.lineTo(eSize, 0);
  ctx.lineTo(0, eSize);
  ctx.lineTo(-eSize, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.6 * scale;
  ctx.stroke();
  ctx.restore();

  // 글자표: 중요한 것부터 자리를 잡고, 겹치면 옮기거나 뺀다
  drawMapLabels(ctx, opts, selected, epiPx, scale);

  // 4. Scale bar (100 km) & P/S legend (top-right in landscape, mid-left in vertical)
  const barPx = 100 / Math.max(1e-6, vp.kmPerPx);
  const pad = 14 * scale;
  if (!cinemaMode) {
    // Top-right 100 km scale bar + P/S legend
    const legendW = 148 * scale;
    const legendH = 62 * scale;
    const lx = w - legendW - pad;
    const ly = pad;
    roundRectPath(ctx, lx, ly, legendW, legendH, 10 * scale);
    ctx.fillStyle = "rgba(8, 16, 30, 0.80)";
    ctx.fill();

    // P-wave dot + label
    ctx.font = `600 ${Math.round(10.5 * scale)}px Inter, system-ui, sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#38e8ff";
    ctx.beginPath();
    ctx.arc(lx + 12 * scale, ly + 16 * scale, 4 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e2e8f0";
    ctx.fillText(`${opts.pLabel} ${P_WAVE_SPEED_KM_S.toFixed(1)} km/s`, lx + 22 * scale, ly + 16 * scale);

    // S-wave dot + label
    ctx.fillStyle = "#ff6b2b";
    ctx.beginPath();
    ctx.arc(lx + 12 * scale, ly + 33 * scale, 4 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e2e8f0";
    ctx.fillText(`${opts.sLabel} ${S_WAVE_SPEED_KM_S.toFixed(1)} km/s`, lx + 22 * scale, ly + 33 * scale);

    // Scale bar line
    const sbX = lx + 12 * scale;
    const sbY = ly + 50 * scale;
    const clampedBar = Math.min(legendW - 58 * scale, barPx);
    const barKm = Math.round((clampedBar * vp.kmPerPx) / 10) * 10 || 100;
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 2 * scale;
    ctx.beginPath();
    ctx.moveTo(sbX, sbY - 3 * scale);
    ctx.lineTo(sbX, sbY);
    ctx.lineTo(sbX + clampedBar, sbY);
    ctx.lineTo(sbX + clampedBar, sbY - 3 * scale);
    ctx.stroke();
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText(`${barKm} km`, sbX + clampedBar + 6 * scale, sbY - 1 * scale);
  } else {
    // 9:16 Shorts broadcast top banner (baked onto canvas so WebM capture looks studio-grade!)
    const bannerH = 74 * scale;
    roundRectPath(ctx, pad, pad, w - pad * 2, bannerH, 12 * scale);
    ctx.fillStyle = "rgba(8, 16, 30, 0.88)";
    ctx.fill();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    ctx.lineWidth = 1.2 * scale;
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.font = `700 ${Math.round(14 * scale)}px Inter, system-ui, sans-serif`;
    ctx.fillStyle = "#f8fafc";
    ctx.fillText(opts.eventTitle, pad + 14 * scale, pad + 24 * scale);

    ctx.font = `600 ${Math.round(11.5 * scale)}px Inter, system-ui, sans-serif`;
    ctx.fillStyle = "#94a3b8";
    const selName = selected ? selected.station.name[opts.locale] ?? selected.station.name.en : "";
    const infoLine = selected
      ? `${selName} · P ${selected.pArrivalSec.toFixed(1)}s · S ${selected.sArrivalSec.toFixed(1)}s · ${opts.mmiLabel} ${selected.mmiSpec.roman}`
      : "";
    ctx.fillText(infoLine, pad + 14 * scale, pad + 50 * scale);

    // Live elapsed timer badge on right
    const timeText = `T+${elapsedSec.toFixed(1)}s`;
    ctx.textAlign = "right";
    ctx.font = `700 ${Math.round(14 * scale)}px Inter, system-ui, sans-serif`;
    ctx.fillStyle = "#38e8ff";
    ctx.fillText(timeText, w - pad - 14 * scale, pad + 24 * scale);
  }

  // 5. Live 3-phase seismograph strip at the bottom of the stage
  if (selected) {
    const stripH = (cinemaMode ? 96 : 74) * scale;
    const stripY = h - stripH - pad;
    const stripX = pad;
    const stripW = w - pad * 2;

    roundRectPath(ctx, stripX, stripY, stripW, stripH, 10 * scale);
    ctx.fillStyle = "rgba(7, 14, 27, 0.88)";
    ctx.fill();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.24)";
    ctx.lineWidth = 1.1 * scale;
    ctx.stroke();

    const cityName = selected.station.name[opts.locale] ?? selected.station.name.en;
    const phaseText =
      selected.phase === "s-shaking"
        ? opts.phaseLabels.sShaking
        : selected.phase === "p-arrived"
          ? opts.phaseLabels.pArrived
          : selected.phase === "passed"
            ? opts.phaseLabels.passed
            : opts.phaseLabels.waiting;

    ctx.font = `700 ${Math.round(11 * scale)}px Inter, system-ui, sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#f1f5f9";
    ctx.fillText(`${opts.seismographLabel} · ${cityName}`, stripX + 12 * scale, stripY + 15 * scale);

    ctx.textAlign = "right";
    ctx.fillStyle =
      selected.phase === "s-shaking"
        ? "#ff6b2b"
        : selected.phase === "p-arrived"
          ? "#38e8ff"
          : "#94a3b8";
    ctx.fillText(phaseText, stripX + stripW - 12 * scale, stripY + 15 * scale);

    // Seismogram waveform plot area (rolling window centered on elapsedSec)
    const plotX = stripX + 12 * scale;
    const plotW = stripW - 24 * scale;
    const plotTop = stripY + 26 * scale;
    const plotH = stripH - (cinemaMode ? 44 : 34) * scale;
    const midY = plotTop + plotH * 0.5;
    const windowSec = 32;
    const tEnd = Math.max(windowSec, elapsedSec + 4);
    const tStart = tEnd - windowSec;

    // Baseline
    ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
    ctx.lineWidth = 1 * scale;
    ctx.beginPath();
    ctx.moveTo(plotX, midY);
    ctx.lineTo(plotX + plotW, midY);
    ctx.stroke();

    // P and S vertical guide markers inside visible window
    const drawMarker = (tSec: number, color: string, tag: string) => {
      if (tSec < tStart || tSec > tEnd) return;
      const mx = plotX + ((tSec - tStart) / windowSec) * plotW;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2 * scale;
      ctx.beginPath();
      ctx.moveTo(mx, plotTop);
      ctx.lineTo(mx, plotTop + plotH);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.font = `700 ${Math.round(9.5 * scale)}px Inter, system-ui, sans-serif`;
      ctx.textAlign = "left";
      ctx.fillText(tag, mx + 3 * scale, plotTop + 7 * scale);
    };

    drawMarker(selected.pArrivalSec, "#38e8ff", "P");
    drawMarker(selected.sArrivalSec, "#ff6b2b", "S");

    // Waveform polyline up to current elapsedSec
    const samples = 180;
    ctx.beginPath();
    let started = false;
    for (let i = 0; i <= samples; i += 1) {
      const frac = i / samples;
      const t = tStart + frac * windowSec;
      if (t > elapsedSec) break;
      const val = sampleSeismogram(
        t,
        selected.pArrivalSec,
        selected.sArrivalSec,
        selected.continuousMmi,
      );
      const px = plotX + frac * plotW;
      const py = midY - val * (plotH * 0.46);
      if (!started) {
        ctx.moveTo(px, py);
        started = true;
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.strokeStyle =
      selected.phase === "s-shaking"
        ? "#ff7a3d"
        : selected.phase === "p-arrived"
          ? "#38e8ff"
          : "#7dd3fc";
    ctx.lineWidth = 1.6 * scale;
    ctx.stroke();

    // Watermark disclaimer inside 9:16 recording strip
    if (cinemaMode) {
      ctx.font = `500 ${Math.round(9.5 * scale)}px Inter, system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(203, 213, 225, 0.78)";
      ctx.fillText(opts.disclaimerShort, stripX + stripW * 0.5, stripY + stripH - 9 * scale);
    }
  }

  ctx.restore();
}
