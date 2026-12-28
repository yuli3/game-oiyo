/**
 * OIYO Wind Tunnel Lab — Custom WebGL 2 Volumetric Aerodynamics Visualizer (zero Three.js).
 *
 * Streams the live D2Q9 LBM field (smoke, signed vorticity curl, velocity magnitude, obstacle mask)
 * to a hardware-interpolated WebGL 2 texture and shades it with 3 NASA/F1 laboratory modes:
 *   0 = Smoke Ribbons + Subtle Vorticity Glow (precision aerospace wind tunnel)
 *   1 = Kármán Vorticity Heatmap (electric cyan vs molten amber-magenta PIV curls)
 *   2 = Bernoulli Velocity & Pressure Field (speed contours + low-pressure lift glow)
 */

import type { WindVizMode } from './wind-tunnel';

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

const WIND_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUv;

uniform sampler2D uField;
uniform vec2 uResolution;
uniform vec2 uGridSize;
uniform int uVizMode; // 0=smoke, 1=vorticity, 2=velocity
uniform float uTime;

out vec4 outColor;

vec3 acesFilmic(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

// Crisp scientific wind-tunnel velocity colormap (deep sapphire -> cyan -> luminous gold -> white-hot).
vec3 velocityRamp(float v) {
  float t = clamp(v, 0.0, 1.35);
  vec3 c0 = vec3(0.02, 0.05, 0.14);
  vec3 c1 = vec3(0.04, 0.26, 0.56);
  vec3 c2 = vec3(0.08, 0.72, 0.86);
  vec3 c3 = vec3(0.98, 0.76, 0.22);
  vec3 c4 = vec3(1.00, 0.96, 0.88);
  vec3 col = mix(c0, c1, smoothstep(0.0, 0.32, t));
  col = mix(col, c2, smoothstep(0.28, 0.65, t));
  col = mix(col, c3, smoothstep(0.60, 0.98, t));
  col = mix(col, c4, smoothstep(0.95, 1.35, t));
  return col;
}

void main() {
  vec2 texel = 1.0 / max(vec2(1.0), uGridSize);
  // Clamp UV inward by 2 texels so boundary ghost cells never create a false rim on the viewport edge.
  vec2 uv = clamp(vUv, texel * 2.0, 1.0 - texel * 2.0);
  vec4 data = texture(uField, uv);
  float smoke = data.r;
  float curl = (data.g - 0.5) * 2.0; // signed vorticity [-1..+1]
  float speed = data.b;
  float solidRaw = data.a;

  // Subtle calibrated wind-tunnel laboratory grid in deep chamber space.
  vec2 gridPx = vUv * vec2(16.0, 9.0);
  vec2 gridF = abs(fract(gridPx - 0.5) - 0.5) / max(vec2(0.001), fwidth(gridPx));
  float gridLine = 1.0 - min(min(gridF.x, gridF.y), 1.0);
  vec3 chamberBg = vec3(0.016, 0.025, 0.048) + vec3(0.035, 0.055, 0.095) * gridLine * 0.42;

  // Compute smooth gradient of smoke for crisp silk filament highlights.
  float smokeDx = texture(uField, uv + vec2(texel.x, 0.0)).r - texture(uField, uv - vec2(texel.x, 0.0)).r;
  float smokeDy = texture(uField, uv + vec2(0.0, texel.y)).r - texture(uField, uv - vec2(0.0, texel.y)).r;
  float filamentEdge = clamp(length(vec2(smokeDx, smokeDy)) * 2.2, 0.0, 1.0);

  vec3 col = chamberBg;

  if (uVizMode == 0) {
    // MODE 0: Precision Aerospace Wind Tunnel Smoke Ribbons + Subtle Kármán Vorticity Glow
    vec3 cwCol  = vec3(1.00, 0.42, 0.16); // clockwise vortex warm amber-coral
    vec3 ccwCol = vec3(0.16, 0.78, 1.00); // counter-clockwise vortex electric cyan
    float absCurl = smoothstep(0.06, 0.92, abs(curl) * 1.45);
    vec3 vortGlow = (curl >= 0.0 ? cwCol : ccwCol) * pow(absCurl, 1.25) * 0.72;

    // Silky luminous white-ice smoke ribbons tinted lightly by local speed & vorticity.
    vec3 ribbonTint = mix(vec3(0.76, 0.90, 1.00), vec3(1.00, 0.94, 0.80), smoothstep(0.45, 0.95, speed));
    float silk = pow(clamp(smoke, 0.0, 1.0), 0.82);
    col += vortGlow;
    col += ribbonTint * silk * (0.95 + filamentEdge * 0.55);
    // Subtle Bernoulli lift shimmer on high-velocity zones
    col += vec3(0.10, 0.46, 0.82) * smoothstep(0.62, 1.05, speed) * 0.22;
  } else if (uVizMode == 1) {
    // MODE 1: NASA PIV Kármán Vorticity Heatmap (high-contrast electric cyan vs molten orange-magenta)
    // Threshold out micro acoustic ripples so pure coherent vortices shine like liquid neon.
    float posV = smoothstep(0.07, 0.92, curl * 1.85);
    float negV = smoothstep(0.07, 0.92, -curl * 1.85);
    vec3 warmVort = mix(vec3(0.88, 0.14, 0.34), vec3(1.00, 0.82, 0.28), pow(posV, 0.68)) * pow(posV, 0.85) * 1.55;
    vec3 coolVort = mix(vec3(0.08, 0.36, 0.98), vec3(0.32, 0.96, 1.00), pow(negV, 0.68)) * pow(negV, 0.85) * 1.55;
    col += warmVort + coolVort;
    // Crisp translucent smoke traces on top so flow direction stays crystal-clear
    col += vec3(0.86, 0.93, 1.00) * smoke * 0.32;
  } else {
    // MODE 2: Velocity & Bernoulli Pressure Contour Field
    vec3 vCol = velocityRamp(speed * 1.18);
    float contours = abs(fract(speed * 10.0) - 0.5);
    float isoLine = smoothstep(0.06, 0.01, contours) * 0.18;
    col = mix(chamberBg, vCol, 0.88) + vec3(0.9, 0.96, 1.0) * (isoLine + smoke * 0.32);
  }

  // Crisp machined aerospace test-model rendering for solid obstacles
  float isSolid = smoothstep(0.66, 0.86, solidRaw);
  float rim = smoothstep(0.28, 0.65, solidRaw) * (1.0 - isSolid);
  if (isSolid > 0.01) {
    // Brushed carbon-titanium CAD diagonal hatch inside obstacle
    float diag = sin((gl_FragCoord.x + gl_FragCoord.y) * 0.45) * 0.5 + 0.5;
    vec3 modelBody = mix(vec3(0.11, 0.14, 0.20), vec3(0.18, 0.22, 0.30), diag * 0.45);
    col = mix(col, modelBody, isSolid);
  }
  // Razor-bright luminous edge bevel around the model silhouette
  col += vec3(0.82, 0.94, 1.00) * rim * 1.15;

  // Subtle laboratory lens vignette + ACES tone mapping + sRGB gamma
  vec2 centered = vUv - 0.5;
  float vig = 1.0 - dot(centered, centered) * 0.32;
  vec3 ldr = acesFilmic(col * clamp(vig, 0.76, 1.0) * 1.06);
  ldr = pow(max(ldr, vec3(0.0)), vec3(1.0 / 2.2));
  outColor = vec4(ldr, 1.0);
}
`;

export class WindTunnelWebGlRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject | null;
  private readonly fieldTex: WebGLTexture | null;
  private readonly uField: WebGLUniformLocation | null;
  private readonly uResolution: WebGLUniformLocation | null;
  private readonly uGridSize: WebGLUniformLocation | null;
  private readonly uVizMode: WebGLUniformLocation | null;
  private readonly uTime: WebGLUniformLocation | null;
  private disposed = false;

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    gl: WebGL2RenderingContext,
    program: WebGLProgram,
    private readonly gridW: number,
    private readonly gridH: number,
  ) {
    this.gl = gl;
    this.program = program;
    this.vao = gl.createVertexArray();

    this.fieldTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.fieldTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gridW, gridH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

    this.uField = gl.getUniformLocation(program, 'uField');
    this.uResolution = gl.getUniformLocation(program, 'uResolution');
    this.uGridSize = gl.getUniformLocation(program, 'uGridSize');
    this.uVizMode = gl.getUniformLocation(program, 'uVizMode');
    this.uTime = gl.getUniformLocation(program, 'uTime');

    this.resize();
  }

  static create(canvas: HTMLCanvasElement, gridW: number, gridH: number): WindTunnelWebGlRenderer | null {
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
    const fs = compile(gl.FRAGMENT_SHADER, WIND_FRAG);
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
    return new WindTunnelWebGlRenderer(canvas, gl, program, gridW, gridH);
  }

  resize(): void {
    if (this.disposed) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(2, Math.round(this.canvas.clientWidth * dpr));
    const h = Math.max(2, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.gl.viewport(0, 0, w, h);
  }

  render(packedRgba: Uint8Array, vizMode: WindVizMode, timeSec: number): void {
    if (this.disposed) return;
    const gl = this.gl;
    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.fieldTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.gridW, this.gridH, gl.RGBA, gl.UNSIGNED_BYTE, packedRgba);

    gl.uniform1i(this.uField, 0);
    gl.uniform2f(this.uResolution, this.canvas.width, this.canvas.height);
    gl.uniform2f(this.uGridSize, this.gridW, this.gridH);
    gl.uniform1i(this.uVizMode, vizMode === 'smoke' ? 0 : vizMode === 'vorticity' ? 1 : 2);
    gl.uniform1f(this.uTime, timeSec);

    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.fieldTex) this.gl.deleteTexture(this.fieldTex);
    if (this.vao) this.gl.deleteVertexArray(this.vao);
    this.gl.deleteProgram(this.program);
  }
}
