/**
 * OIYO Einstein Lens — Custom WebGL 2 Real-Time Gravitationally Lensed Background Shader (zero Three.js).
 *
 * Warps a deep procedural Milky Way starfield + optical calibration grid in real time around every
 * movable Black Hole and Dark Matter Galaxy Cluster — producing genuine glowing Einstein Rings on GPU!
 */

import { CHAMBER_H, CHAMBER_W, type GravityLens } from './einstein-lens';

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

const LENS_BG_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUv;

uniform vec2 uResolution;
uniform float uTime;
uniform int uLensCount;
uniform vec4 uLenses[8];    // xy = world (x, y), z = mass, w = horizonR (0 => dark matter cluster)

out vec4 outColor;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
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

void main() {
  vec2 world = vec2(vUv.x * 16.0, vUv.y * 9.0);
  vec2 deflected = world;
  bool inShadow = false;
  vec3 lensGlow = vec3(0.0);

  // Real-time gravitational deflection of background spacetime grid & starfield!
  for (int i = 0; i < 8; i += 1) {
    if (i >= uLensCount) break;
    vec2 lp = uLenses[i].xy;
    float mass = uLenses[i].z;
    float hr = uLenses[i].w;
    vec2 d = world - lp;
    float r = length(d);

    if (hr > 0.01) {
      // Black hole: sharp Schwarzschild absorption shadow + luminous golden-amber Photon Ring!
      if (r < hr * 0.96) {
        inShadow = true;
      }
      float einsteinR = sqrt(mass * 0.42);
      float pull = (einsteinR * einsteinR) / max(0.18, r * r + 0.12);
      deflected -= d * min(pull, 0.92);

      // Razor-bright photon ring right outside event horizon
      float pRing = exp(-pow((r - hr * 1.08) / 0.085, 2.0));
      float outerRing = exp(-pow((r - einsteinR * 1.25) / 0.24, 2.0));
      lensGlow += vec3(1.00, 0.78, 0.36) * pRing * 1.55;
      lensGlow += vec3(0.42, 0.72, 1.00) * outerRing * 0.35;
    } else {
      // Dark Matter Galaxy Cluster: smooth broad purple-cyan translucent gravitational lens halo
      float pull = (mass * 0.28) / (r * r + 1.35);
      deflected -= d * min(pull, 0.75);
      float halo = exp(-r * r * 0.42);
      float ring = exp(-pow((r - 1.05) / 0.28, 2.0));
      lensGlow += vec3(0.54, 0.28, 0.96) * halo * 0.48 + vec3(0.32, 0.82, 1.00) * ring * 0.35;
    }
  }

  vec3 col = vec3(0.008, 0.012, 0.028);

  if (!inShadow) {
    // Deep cosmic nebula wisps distorted by the lenses!
    float neb = noise2(deflected * 0.45 + vec2(uTime * 0.015, 0.0));
    float neb2 = noise2(deflected * 0.95 - vec2(0.0, uTime * 0.01));
    col += vec3(0.028, 0.042, 0.095) * neb + vec3(0.065, 0.025, 0.085) * neb * neb2;

    // Subtle bent optical coordinate grid so players immediately SEE curved spacetime around every lens!
    vec2 gCoord = deflected * 1.0;
    vec2 gf = abs(fract(gCoord - 0.5) - 0.5) / max(vec2(0.008), fwidth(gCoord));
    float gridLine = 1.0 - min(min(gf.x, gf.y), 1.0);
    col += vec3(0.14, 0.30, 0.58) * gridLine * 0.24;

    // Gravitationally lensed pinpoint starfield (stretches into curved Einstein arcs near lenses!)
    for (int layer = 0; layer < 2; layer += 1) {
      float scale = layer == 0 ? 3.2 : 6.4;
      vec2 sp = deflected * scale;
      vec2 id = floor(sp);
      vec2 f = fract(sp) - 0.5;
      float rnd = hash21(id + float(layer) * 41.3);
      if (rnd > (layer == 0 ? 0.92 : 0.94)) {
        vec2 j = vec2(hash21(id + 2.1), hash21(id + 7.4)) - 0.5;
        float dist = length(f - j * 0.55);
        float bright = smoothstep(0.14, 0.015, dist) * (0.45 + 0.55 * fract(rnd * 37.0));
        vec3 sCol = mix(vec3(1.0, 0.85, 0.65), vec3(0.72, 0.88, 1.0), hash21(id + 13.7));
        col += sCol * bright * (layer == 0 ? 1.05 : 0.55);
      }
    }
  } else {
    col = vec3(0.002, 0.002, 0.005);
  }

  col += lensGlow;

  // Soft vignette + gamma
  vec2 centered = vUv - 0.5;
  float vig = 1.0 - dot(centered, centered) * 0.36;
  col *= clamp(vig, 0.72, 1.0);
  col = col / (col + vec3(0.65)); // smooth Reinhard highlight rolloff
  col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.1));
  outColor = vec4(col, 1.0);
}
`;

export class EinsteinLensBgRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject | null;
  private readonly uResolution: WebGLUniformLocation | null;
  private readonly uTime: WebGLUniformLocation | null;
  private readonly uLensCount: WebGLUniformLocation | null;
  private readonly uLenses: WebGLUniformLocation | null;
  private readonly lensBuf = new Float32Array(8 * 4);
  private disposed = false;

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    gl: WebGL2RenderingContext,
    program: WebGLProgram,
  ) {
    this.gl = gl;
    this.program = program;
    this.vao = gl.createVertexArray();
    this.uResolution = gl.getUniformLocation(program, 'uResolution');
    this.uTime = gl.getUniformLocation(program, 'uTime');
    this.uLensCount = gl.getUniformLocation(program, 'uLensCount');
    this.uLenses = gl.getUniformLocation(program, 'uLenses');
    this.resize();
  }

  static create(canvas: HTMLCanvasElement): EinsteinLensBgRenderer | null {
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
    const fs = compile(gl.FRAGMENT_SHADER, LENS_BG_FRAG);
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
    return new EinsteinLensBgRenderer(canvas, gl, program);
  }

  resize(dprCap = 2.0): void {
    if (this.disposed) return;
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    const w = Math.max(2, Math.round(this.canvas.clientWidth * dpr));
    const h = Math.max(2, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.gl.viewport(0, 0, w, h);
  }

  render(lenses: readonly GravityLens[], timeSec: number): void {
    if (this.disposed) return;
    const gl = this.gl;
    const count = Math.min(8, lenses.length);
    for (let i = 0; i < count; i += 1) {
      const l = lenses[i];
      this.lensBuf[i * 4] = (l.x / CHAMBER_W) * 16.0;
      this.lensBuf[i * 4 + 1] = (l.y / CHAMBER_H) * 9.0;
      this.lensBuf[i * 4 + 2] = l.mass;
      this.lensBuf[i * 4 + 3] = l.horizonR;
    }
    gl.useProgram(this.program);
    gl.uniform2f(this.uResolution, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.uTime, timeSec);
    gl.uniform1i(this.uLensCount, count);
    gl.uniform4fv(this.uLenses, this.lensBuf);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.vao) this.gl.deleteVertexArray(this.vao);
    this.gl.deleteProgram(this.program);
  }
}
