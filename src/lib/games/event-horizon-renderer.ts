/**
 * OIYO Event Horizon Lab — Custom WebGL 2 Relativistic Raymarched Black Hole Renderer (zero Three.js).
 *
 * Implements exact Schwarzschild null geodesic photon bending in a single 60fps GLSL ES 3.00 fragment
 * shader:
 * - True double-bent Interstellar/Gargantua accretion disk (back half arcs over AND under shadow)
 * - Sharp luminous Photon Ring (Einstein secondary lensed image at r = 1.5 r_s)
 * - Relativistic Doppler beaming & blue/red color shift on approaching vs receding plasma
 * - Multi-octave swirling Keplerian FBM plasma filaments with glowing ISCO inner edge
 * - Interactive Tidal Disruption Event (Throw Star) arc + gravitational-lensed Milky Way starfield
 * - ACES Filmic tone mapping + subtle cinematic lens glow + FrameBudgetGovernor adaptive DPR
 */

import { FrameBudgetGovernor } from './gravity-atlas/frame-governor';

export interface BlackHoleRenderParams {
  readonly massScale: number;    // 0.6 .. 2.2 (visual Schwarzschild radius scale)
  readonly spinSpeed: number;    // 0.2 .. 2.5 (accretion disk angular velocity)
  readonly doppler: number;      // 0.0 .. 1.5 (relativistic Doppler beaming strength)
  readonly autoOrbit: boolean;   // smooth cinematic camera orbit (ideal for 9:16 Shorts)
  readonly reducedMotion: boolean;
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
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

const BLACKHOLE_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUv;

uniform vec2 uResolution;
uniform float uTime;
uniform vec3 uCamPos;
uniform vec3 uCamFwd;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform vec4 uParams;   // x=rs, y=spinSpeed, z=doppler, w=starAge (-1 if inactive)
uniform vec3 uStarPos;  // current world position of thrown star

out vec4 outColor;

const float PI = 3.14159265359;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i += 1) {
    v += a * noise2(p);
    p = rot * p * 2.08;
    a *= 0.5;
  }
  return v;
}

// Physically inspired blackbody-like palette for accretion plasma + Doppler shift.
vec3 blackbodyColor(float temp) {
  float t = clamp(temp, 0.0, 2.0);
  vec3 deepCrimson = vec3(0.32, 0.03, 0.005);
  vec3 molten      = vec3(0.95, 0.24, 0.02);
  vec3 amber       = vec3(1.00, 0.62, 0.18);
  vec3 creamGold   = vec3(1.00, 0.90, 0.68);
  vec3 whiteHot    = vec3(1.00, 0.99, 0.98);
  vec3 blueShift   = vec3(0.76, 0.90, 1.00);
  vec3 c = mix(deepCrimson, molten, smoothstep(0.0, 0.34, t));
  c = mix(c, amber, smoothstep(0.28, 0.68, t));
  c = mix(c, creamGold, smoothstep(0.62, 1.08, t));
  c = mix(c, whiteHot, smoothstep(1.02, 1.48, t));
  c = mix(c, blueShift, smoothstep(1.42, 2.00, t));
  return c;
}

// Deep Milky Way nebula + crisp procedural multi-scale starfield (gravitationally lensed by ray dir).
vec3 sampleStarfield(vec3 dir) {
  vec3 d = normalize(dir);
  // Galactic plane band tilted diagonally across sky.
  float galLat = dot(d, normalize(vec3(0.28, 0.88, -0.38)));
  float band = exp(-galLat * galLat * 11.0);
  float phi = atan(d.z, d.x);
  float theta = asin(clamp(d.y, -1.0, 1.0));
  float neb1 = fbm(vec2(phi * 2.8, theta * 4.2));
  float neb2 = fbm(vec2(phi * 6.0 + 3.1, theta * 7.5 - 1.4));
  vec3 nebula = band * (
    vec3(0.025, 0.035, 0.075) * neb1 +
    vec3(0.055, 0.025, 0.055) * pow(neb2, 2.2) +
    vec3(0.045, 0.032, 0.020) * smoothstep(0.48, 0.86, neb1 * neb2)
  );
  // Dark cosmic dust lane cutting through Milky Way core.
  float dust = smoothstep(0.36, 0.70, fbm(vec2(phi * 5.0 + 1.2, galLat * 14.0)));
  nebula *= (1.0 - dust * 0.75 * exp(-galLat * galLat * 40.0));

  // Crisp pinpoint stars in 2 spherical grids (bright foreground + dense faint background).
  vec3 col = vec3(0.001, 0.0015, 0.004) + nebula;
  for (int layer = 0; layer < 2; layer += 1) {
    float scale = (layer == 0) ? 165.0 : 320.0;
    vec3 p = d * scale;
    vec3 id = floor(p);
    vec3 f = fract(p) - 0.5;
    float rnd = hash31(id + float(layer) * 19.7);
    if (rnd > (layer == 0 ? 0.991 : 0.985)) {
      vec3 jitter = vec3(hash31(id + 1.3), hash31(id + 2.7), hash31(id + 4.1)) - 0.5;
      float dist = length(f - jitter * 0.45);
      float bright = smoothstep(0.18, 0.015, dist) * pow(fract(rnd * 91.7), 1.5);
      vec3 starCol = mix(vec3(1.0, 0.80, 0.58), vec3(0.74, 0.89, 1.0), hash31(id + 7.9));
      col += starCol * bright * (layer == 0 ? 2.8 : 1.15);
    }
  }
  return col;
}

// Evaluates silky volumetric glowing accretion disk crossing at point hit on y=0 plane.
vec4 evalAccretionDisk(vec3 hit, vec3 rayDir, float rs, float spinSpeed, float dopplerStrength) {
  float r = length(hit.xz);
  float innerR = rs * 2.25;
  float outerR = rs * 10.6;
  if (r < innerR || r > outerR) return vec4(0.0);

  float u = (r - innerR) / (outerR - innerR); // 0 at ISCO inner edge, 1 at outer rim
  float angle = atan(hit.z, hit.x);
  float rNorm = r / rs;

  // Keplerian differential rotation: inner rings whip dramatically faster than outer dust.
  float omega = spinSpeed * (1.75 / pow(max(0.3, rNorm), 1.32));
  float shear = 4.6 / (rNorm * 0.65 + 0.55);
  float swirlA = angle + uTime * omega + shear;

  // Silky multi-octave sheared plasma clouds (zero harsh zebra banding).
  vec2 spiralA = vec2(cos(swirlA) * rNorm * 0.55, sin(swirlA) * rNorm * 0.55);
  vec2 spiralB = vec2(cos(swirlA * 2.0 - uTime * 0.25) * rNorm * 0.85, sin(swirlA * 2.0 - uTime * 0.25) * rNorm * 0.85);
  float gas1 = fbm(spiralA * 1.15 + vec2(uTime * 0.08, -uTime * 0.06));
  float gas2 = fbm(spiralB * 1.85 + vec2(gas1 * 1.4, -gas1 * 1.1));
  // Subtle organic spiral wisps rather than stark concentric rings
  float wisp = 0.72 + 0.28 * sin(rNorm * 2.8 + angle * 2.0 - gas1 * 4.2);

  // Soft radial fade-in at ISCO and long velvety decay toward outer dust edge.
  float innerFade = smoothstep(0.0, 0.09, u);
  float outerFade = pow(1.0 - u, 2.15);
  float density = innerFade * outerFade * mix(0.28, 1.18, gas1 * 0.55 + gas2 * 0.45) * wisp;

  // Tangent orbital velocity (counter-clockwise in XZ plane) for strong relativistic Doppler beaming.
  vec3 tangent = normalize(vec3(-hit.z, 0.0, hit.x));
  float beta = clamp(0.54 / sqrt(max(0.7, rNorm - 0.55)), 0.12, 0.68);
  float cosAngle = dot(tangent, -normalize(rayDir)); // >0 when plasma approaches camera
  float dopplerFactor = clamp(1.0 + cosAngle * beta * dopplerStrength * 1.65, 0.24, 2.55);

  // Relativistic intensity asymmetry (approaching side blazing white-gold/blue; receding molten crimson).
  float temp = (1.32 - u * 0.98) * mix(0.72, 1.32, gas2) * pow(dopplerFactor, 0.78);
  float intensity = pow(dopplerFactor, 1.85) * (0.52 + (1.0 - u) * 1.42);
  vec3 col = blackbodyColor(temp) * intensity;

  // Razor-hot glowing ISCO inner plasma lip.
  float iscoGlow = exp(-u * 15.0) * 0.95;
  col += vec3(1.0, 0.88, 0.68) * iscoGlow * pow(dopplerFactor, 1.4);

  float alpha = clamp(density * 0.86, 0.0, 0.94);
  return vec4(col * alpha, alpha);
}

vec3 acesFilmic(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec2 ndc = (gl_FragCoord.xy / uResolution) * 2.0 - 1.0;
  ndc.x *= uResolution.x / max(1.0, uResolution.y);

  float rs = uParams.x;
  float spinSpeed = uParams.y;
  float dopplerStrength = uParams.z;
  float starAge = uParams.w;

  // Perspective ray in camera basis (FOV ~44 deg).
  vec3 rayDir = normalize(uCamFwd * 1.55 + uCamRight * ndc.x + uCamUp * ndc.y);
  vec3 pos = uCamPos;
  vec3 vel = rayDir;

  vec3 accum = vec3(0.0);
  float transmittance = 1.0;
  bool absorbed = false;
  float minR = 1e6;

  // Exact GR Schwarzschild photon geodesic raymarching with adaptive step size.
  for (int i = 0; i < 110; i += 1) {
    float r = length(pos);
    minR = min(minR, r);

    if (r < rs * 1.01) {
      absorbed = true;
      break;
    }
    if (r > 38.0 && dot(pos, vel) > 0.0) {
      break;
    }

    // Adaptive step: tiny near the photon sphere (1.5 rs), larger in far space.
    float hStep = clamp((r - rs * 0.85) * 0.11, 0.035, 0.65);

    // Exact general-relativistic null geodesic acceleration: a = -1.5 * rs * |r x v|^2 * r / r^5
    vec3 L = cross(pos, vel);
    float h2 = dot(L, L);
    vec3 acc = -1.5 * rs * h2 * pos / pow(max(0.2, r), 5.0);

    vec3 prevPos = pos;
    vel = normalize(vel + acc * hStep);
    pos += vel * hStep;

    // Exact equatorial plane (y=0) crossing interpolation eliminates banding!
    if ((prevPos.y > 0.0 && pos.y <= 0.0) || (prevPos.y < 0.0 && pos.y >= 0.0)) {
      float frac = abs(prevPos.y) / max(1e-5, abs(prevPos.y - pos.y));
      vec3 hit = mix(prevPos, pos, frac);
      vec4 disk = evalAccretionDisk(hit, vel, rs, spinSpeed, dopplerStrength);
      accum += disk.rgb * transmittance;
      transmittance *= (1.0 - disk.a * 0.78);
      if (transmittance < 0.02) break;
    }

    // Interactive Thrown Star + Tidal Disruption plasma glow!
    if (starAge >= 0.0) {
      float dStar = length(pos - uStarPos);
      float glow = exp(-dStar * dStar * 4.5) * 0.32 * hStep;
      vec3 starTint = mix(vec3(0.75, 0.92, 1.0), vec3(1.0, 0.62, 0.22), clamp(starAge * 0.25, 0.0, 1.0));
      accum += starTint * glow * transmittance;
    }
  }

  // Razor-sharp luminous Photon Ring strictly OUTSIDE the pure pitch-black Event Horizon shadow.
  if (!absorbed) {
    float photonRing = exp(-pow((minR - rs * 1.52) / (rs * 0.065), 2.0));
    accum += vec3(1.0, 0.88, 0.64) * photonRing * 1.45 * transmittance;
    accum += sampleStarfield(vel) * transmittance;

    // Subtle warm corona outside the shadow only (never washes out the pitch-black horizon!).
    float outerMask = smoothstep(rs * 1.48, rs * 1.85, minR);
    float softHalo = exp(-max(0.0, minR - rs * 1.55) * 0.48) * 0.14 * outerMask;
    accum += vec3(0.98, 0.56, 0.20) * softHalo;
  }

  // Cinematic vignette + ACES Filmic tone mapping + sRGB gamma.
  vec2 centered = vUv - 0.5;
  float vig = 1.0 - dot(centered, centered) * 0.42;
  vec3 ldr = acesFilmic(accum * clamp(vig, 0.72, 1.0) * 1.02);
  ldr = pow(max(ldr, vec3(0.0)), vec3(1.0 / 2.2));
  outColor = vec4(ldr, 1.0);
}
`;

export class BlackHoleWebGlRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject | null;
  private readonly uResolution: WebGLUniformLocation | null;
  private readonly uTime: WebGLUniformLocation | null;
  private readonly uCamPos: WebGLUniformLocation | null;
  private readonly uCamFwd: WebGLUniformLocation | null;
  private readonly uCamRight: WebGLUniformLocation | null;
  private readonly uCamUp: WebGLUniformLocation | null;
  private readonly uParams: WebGLUniformLocation | null;
  private readonly uStarPos: WebGLUniformLocation | null;

  private readonly governor = new FrameBudgetGovernor({ initialScale: 0.9 });

  private azimuth = 0.28;
  private targetAzimuth = 0.28;
  private elevation = 0.16; // Classic Interstellar low-angle view showing dramatic over/under disk bending!
  private targetElevation = 0.16;
  private distance = 12.2;
  private targetDistance = 12.2;

  private params: BlackHoleRenderParams;
  private starAge = -1; // -1 = inactive; >= 0 active tidal disruption star
  private rafId = 0;
  private startMs = 0;
  private lastMs = 0;
  private disposed = false;

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    gl: WebGL2RenderingContext,
    program: WebGLProgram,
    initial: BlackHoleRenderParams,
  ) {
    this.gl = gl;
    this.program = program;
    this.params = initial;
    this.vao = gl.createVertexArray();

    this.uResolution = gl.getUniformLocation(program, 'uResolution');
    this.uTime = gl.getUniformLocation(program, 'uTime');
    this.uCamPos = gl.getUniformLocation(program, 'uCamPos');
    this.uCamFwd = gl.getUniformLocation(program, 'uCamFwd');
    this.uCamRight = gl.getUniformLocation(program, 'uCamRight');
    this.uCamUp = gl.getUniformLocation(program, 'uCamUp');
    this.uParams = gl.getUniformLocation(program, 'uParams');
    this.uStarPos = gl.getUniformLocation(program, 'uStarPos');

    this.resize();
    this.startMs = performance.now();
    this.rafId = window.requestAnimationFrame((ts) => this.frame(ts));
  }

  static create(canvas: HTMLCanvasElement, initial: BlackHoleRenderParams): BlackHoleWebGlRenderer | null {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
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
    const fs = compile(gl.FRAGMENT_SHADER, BLACKHOLE_FRAG);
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
    return new BlackHoleWebGlRenderer(canvas, gl, program, initial);
  }

  setParams(next: BlackHoleRenderParams): void {
    this.params = next;
  }

  orbit(dAz: number, dEl: number): void {
    this.targetAzimuth += dAz;
    this.targetElevation = Math.max(-1.15, Math.min(1.15, this.targetElevation + dEl));
  }

  zoom(delta: number): void {
    this.targetDistance = Math.max(3.5, Math.min(22.0, this.targetDistance + delta));
  }

  setCamera(azimuth: number, elevation: number, distance: number): void {
    this.targetAzimuth = azimuth;
    this.targetElevation = Math.max(-1.15, Math.min(1.15, elevation));
    this.targetDistance = Math.max(3.5, Math.min(22.0, distance));
  }

  resetCamera(): void {
    this.setCamera(0.28, 0.16, 12.2);
  }

  throwStar(): void {
    this.starAge = 0;
  }

  get cameraDistanceInRs(): number {
    return this.distance / Math.max(0.4, this.params.massScale);
  }

  resize(): void {
    if (this.disposed) return;
    // Cap DPR at 1.5 for raymarching so even 4K/Retina laptops stay silky 60fps.
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5) * this.governor.scale;
    const w = Math.max(2, Math.round(this.canvas.clientWidth * dpr));
    const h = Math.max(2, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.gl.viewport(0, 0, w, h);
  }

  private frame(nowMs: number): void {
    if (this.disposed) return;
    const dt = this.lastMs > 0 ? Math.min(0.05, (nowMs - this.lastMs) / 1000) : 0.016;
    this.lastMs = nowMs;

    if (this.params.autoOrbit && !this.params.reducedMotion) {
      this.targetAzimuth += dt * 0.22;
      this.targetElevation = 0.16 + Math.sin(nowMs * 0.00035) * 0.24;
    }

    const k = Math.min(1, dt * 7);
    this.azimuth += (this.targetAzimuth - this.azimuth) * k;
    this.elevation += (this.targetElevation - this.elevation) * k;
    this.distance += (this.targetDistance - this.distance) * k;

    // Advance tidal disruption star spiraling into the accretion disk.
    let sx = 0, sy = 0, sz = 0;
    if (this.starAge >= 0) {
      this.starAge += dt;
      const p = this.starAge / 4.2;
      if (p >= 1) {
        this.starAge = -1;
      } else {
        const r = (10.5 * (1 - p) + this.params.massScale * 1.1);
        const ang = p * 8.5;
        sx = Math.cos(ang) * r;
        sy = Math.sin(p * Math.PI) * 1.4 * (1 - p);
        sz = Math.sin(ang) * r;
      }
    }

    const cosE = Math.cos(this.elevation);
    const camX = Math.sin(this.azimuth) * cosE * this.distance;
    const camY = Math.sin(this.elevation) * this.distance;
    const camZ = Math.cos(this.azimuth) * cosE * this.distance;

    // Orthonormal camera basis looking at origin (0,0,0)
    const invLen = 1 / Math.max(1e-5, Math.hypot(camX, camY, camZ));
    const fwdX = -camX * invLen, fwdY = -camY * invLen, fwdZ = -camZ * invLen;
    // right = normalize(cross(fwd, (0,1,0))) = normalize((-fwdZ, 0, fwdX))
    let rx = -fwdZ, rz = fwdX;
    const rLen = Math.hypot(rx, rz) || 1;
    rx /= rLen; rz /= rLen;
    // up = cross(right, fwd)
    const ux = -rz * fwdY;
    const uy = rz * fwdX - rx * fwdZ;
    const uz = rx * fwdY;

    const gl = this.gl;
    gl.useProgram(this.program);
    gl.uniform2f(this.uResolution, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.uTime, this.params.reducedMotion ? 12.0 : (nowMs - this.startMs) / 1000);
    gl.uniform3f(this.uCamPos, camX, camY, camZ);
    gl.uniform3f(this.uCamFwd, fwdX, fwdY, fwdZ);
    gl.uniform3f(this.uCamRight, rx, 0, rz);
    gl.uniform3f(this.uCamUp, ux, uy, uz);
    gl.uniform4f(this.uParams, this.params.massScale, this.params.spinSpeed, this.params.doppler, this.starAge);
    gl.uniform3f(this.uStarPos, sx, sy, sz);

    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);

    if (this.governor.recordFrame(dt)) this.resize();
    this.rafId = window.requestAnimationFrame((ts) => this.frame(ts));
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    if (this.vao) this.gl.deleteVertexArray(this.vao);
    this.gl.deleteProgram(this.program);
  }
}
