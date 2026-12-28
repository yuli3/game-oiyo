/**
 * OIYO Spacetime Forge — Custom WebGL 2 3D Curved Spacetime Fabric Renderer (zero Three.js).
 *
 * Renders a 96x96 perspective 3D holographic spacetime grid mesh directly on GPU:
 * - Real-time funnel gravity wells warped downward by every massive star/planet/black hole
 * - Live spiral quadrupole gravitational waves (h_+, h_x) from orbiting binary black holes
 * - Expanding glowing merger burst gravitational wave rings
 * - Projected Goldilocks Habitable Zone (emerald ring) & Roche Limit (crimson dashed boundary)
 * - Exact matching CPU/GPU perspective projection so 2D overlay bodies, Roche rings, & slingshot trails lock pixel-perfect!
 */

import type { SpacetimeForgeSim } from './spacetime-forge';

export interface Camera3D {
  azimuth: number;
  elevation: number;
  distance: number;
  fovY: number;
}

const GRID_N = 96;
const GRID_HALF = 21.5;

const FABRIC_VERT = /* glsl */ `#version 300 es
precision highp float;

in vec2 aGridPos; // world (x, z) on flat spacetime plane

uniform mat4 uViewProj;
uniform float uTime;
uniform int uBodyCount;
uniform vec4 uBodies[12]; // xyz=(x, z, mass, radius)
uniform int uWaveCount;
uniform vec4 uWaves[6];   // xy=(x, z), z=radius, w=amplitude
uniform vec4 uBinary;     // xy=(cx, cz), z=phase, w=strength

out vec2 vWorldXZ;
out float vDepth;
out float vWaveDisp;

void main() {
  vec2 p = aGridPos;
  float depth = 0.0;

  // 1. Einstein rubber-sheet gravity wells: smooth gravitational potential funnel under every body.
  for (int i = 0; i < 12; i += 1) {
    if (i >= uBodyCount) break;
    vec2 d = p - uBodies[i].xy;
    float r2 = dot(d, d);
    float m = uBodies[i].z;
    float soft = 1.65 + uBodies[i].w * 1.4;
    depth += (m * 0.048) / sqrt(r2 + soft * soft);
  }
  depth = min(depth, 8.6);

  // 2. Continuous spiral quadrupole gravitational waves (binary black hole inspiral h_+ / h_x!).
  float waveDisp = 0.0;
  if (uBinary.w > 0.01) {
    vec2 bd = p - uBinary.xy;
    float br = length(bd);
    float bAng = atan(bd.y, bd.x);
    float fade = smoothstep(2.2, 4.8, br) * exp(-br * 0.032);
    float spiral = cos(2.0 * (bAng - uBinary.z) - br * 0.88);
    waveDisp += spiral * uBinary.w * 0.85 * fade;
  }

  // 3. Expanding merger gravitational wave bursts!
  for (int j = 0; j < 6; j += 1) {
    if (j >= uWaveCount) break;
    float dist = length(p - uWaves[j].xy);
    float dr = dist - uWaves[j].z;
    float env = exp(-(dr * dr) / 3.4);
    waveDisp += sin(dr * 2.5) * uWaves[j].w * 1.05 * env;
  }

  float y = -depth + waveDisp;
  vWorldXZ = p;
  vDepth = depth;
  vWaveDisp = waveDisp;

  gl_Position = uViewProj * vec4(p.x, y, p.y, 1.0);
}
`;

const FABRIC_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec2 vWorldXZ;
in float vDepth;
in float vWaveDisp;

uniform vec4 uRings; // x=goldInner, y=goldOuter (0 if hidden), z=rocheRadius (0 if hidden), w=stageFlags
uniform vec2 uRocheCenter;

out vec4 outColor;

void main() {
  float distOrigin = length(vWorldXZ);
  float edgeFade = 1.0 - smoothstep(14.5, 21.2, distOrigin);
  if (edgeFade <= 0.002) discard;

  // Anti-aliased glowing spacetime coordinate gridlines (major + minor)
  vec2 coord = vWorldXZ * 0.72;
  vec2 grid = abs(fract(coord - 0.5) - 0.5) / max(vec2(0.001), fwidth(coord));
  float minorLine = 1.0 - min(min(grid.x, grid.y), 1.0);

  vec2 majorCoord = vWorldXZ * 0.18;
  vec2 mGrid = abs(fract(majorCoord - 0.5) - 0.5) / max(vec2(0.001), fwidth(majorCoord));
  float majorLine = 1.0 - min(min(mGrid.x, mGrid.y), 1.0);

  // Subtle gravity potential contour rings wrapping around deep gravity wells
  float potBand = abs(fract(vDepth * 1.15) - 0.5) / max(0.015, fwidth(vDepth * 1.15));
  float contour = (1.0 - min(potBand, 1.0)) * smoothstep(0.6, 2.2, vDepth);

  // Color shifts from cool cosmic indigo in flat space -> electric cyan/violet -> fiery amber deep inside gravity wells!
  float wellT = clamp(vDepth / 5.5, 0.0, 1.0);
  vec3 flatCol = vec3(0.18, 0.42, 0.86);
  vec3 midWell = vec3(0.56, 0.28, 0.98);
  vec3 deepWell = vec3(1.00, 0.56, 0.22);
  vec3 gridCol = mix(flatCol, midWell, smoothstep(0.0, 0.52, wellT));
  gridCol = mix(gridCol, deepWell, smoothstep(0.45, 1.0, wellT));

  // Luminous electric-cyan & gold wave crests where gravitational waves ripple the spacetime fabric!
  float crest = clamp(abs(vWaveDisp) * 1.35, 0.0, 1.0);
  vec3 waveCol = vWaveDisp >= 0.0 ? vec3(0.32, 0.96, 1.00) : vec3(0.95, 0.45, 0.98);

  float lineAlpha = clamp(minorLine * 0.42 + majorLine * 0.65 + contour * 0.52, 0.0, 1.0);
  vec3 col = mix(vec3(0.015, 0.024, 0.058), gridCol * 1.35, lineAlpha);
  col += waveCol * pow(crest, 1.25) * (0.48 + lineAlpha * 0.85);

  // Subtle glowing emerald Goldilocks Habitable Zone band directly on the curved spacetime sheet
  if (uRings.y > 0.1) {
    float inGold = smoothstep(uRings.x - 0.4, uRings.x + 0.3, distOrigin) * (1.0 - smoothstep(uRings.y - 0.3, uRings.y + 0.4, distOrigin));
    float borderIn = exp(-pow((distOrigin - uRings.x) * 4.5, 2.0));
    float borderOut = exp(-pow((distOrigin - uRings.y) * 4.5, 2.0));
    col += vec3(0.12, 0.88, 0.56) * (inGold * 0.16 + (borderIn + borderOut) * 0.62);
  }

  // Crimson-amber dashed Roche Limit ring around the primary massive body
  if (uRings.z > 0.1) {
    vec2 rd = vWorldXZ - uRocheCenter;
    float rDist = length(rd);
    float rAng = atan(rd.y, rd.x);
    float dash = smoothstep(-0.1, 0.1, sin(rAng * 24.0));
    float ringLine = exp(-pow((rDist - uRings.z) * 5.2, 2.0)) * dash;
    col += vec3(1.00, 0.34, 0.38) * ringLine * 1.15;
  }

  float alpha = clamp((0.18 + lineAlpha * 0.78 + crest * 0.55) * edgeFade, 0.0, 0.96);
  outColor = vec4(col * edgeFade, alpha);
}
`;

export function buildViewProjMatrix(cam: Camera3D, aspect: number): Float32Array {
  const cosE = Math.cos(cam.elevation);
  const eyeX = Math.sin(cam.azimuth) * cosE * cam.distance;
  const eyeY = Math.sin(cam.elevation) * cam.distance;
  const eyeZ = Math.cos(cam.azimuth) * cosE * cam.distance;

  // LookAt (eye -> (0, -0.8, 0))
  const tx = 0, ty = -0.9, tz = 0;
  let fx = tx - eyeX, fy = ty - eyeY, fz = tz - eyeZ;
  const fLen = Math.hypot(fx, fy, fz) || 1;
  fx /= fLen; fy /= fLen; fz /= fLen;

  // right = normalize(cross(f, (0,1,0)))
  let rx = -fz, ry = 0, rz = fx;
  const rLen = Math.hypot(rx, ry, rz) || 1;
  rx /= rLen; rz /= rLen;

  // up = cross(right, f)
  const ux = -rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy;

  // Perspective matrix (column-major)
  const near = 0.5;
  const far = 140.0;
  const f = 1 / Math.tan(cam.fovY * 0.5);
  const nf = 1 / (near - far);

  // View matrix (column-major) * Perspective matrix
  const vx0 = rx, vx1 = ux, vx2 = -fx;
  const vy0 = ry, vy1 = uy, vy2 = -fy;
  const vz0 = rz, vz1 = uz, vz2 = -fz;
  const vw0 = -(rx * eyeX + ry * eyeY + rz * eyeZ);
  const vw1 = -(ux * eyeX + uy * eyeY + uz * eyeZ);
  const vw2 = fx * eyeX + fy * eyeY + fz * eyeZ;

  const p00 = f / Math.max(0.2, aspect);
  const p11 = f;
  const p22 = (far + near) * nf;
  const p32 = 2 * far * near * nf;

  const m = new Float32Array(16);
  // M = P * V
  m[0] = p00 * vx0; m[1] = p11 * vx1; m[2] = p22 * vx2; m[3] = -vx2;
  m[4] = p00 * vy0; m[5] = p11 * vy1; m[6] = p22 * vy2; m[7] = -vy2;
  m[8] = p00 * vz0; m[9] = p11 * vz1; m[10] = p22 * vz2; m[11] = -vz2;
  m[12] = p00 * vw0; m[13] = p11 * vw1; m[14] = p22 * vw2 + p32; m[15] = -vw2;
  return m;
}

/** Projects a 3D world point (x, y, z) to screen pixel coordinates using the exact GPU ViewProj matrix. */
export function projectWorldPoint(
  m: Float32Array,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
): { sx: number; sy: number; w: number } | null {
  const cx = m[0] * x + m[4] * y + m[8] * z + m[12];
  const cy = m[1] * x + m[5] * y + m[9] * z + m[13];
  const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
  if (cw <= 0.1) return null;
  const ndcX = cx / cw;
  const ndcY = cy / cw;
  return {
    sx: (ndcX * 0.5 + 0.5) * width,
    sy: (0.5 - ndcY * 0.5) * height,
    w: cw,
  };
}

/** Intersects a normalized screen point (nx, ny in [0,1]) with the horizontal y=0 orbital plane. */
export function unprojectToOrbitPlane(cam: Camera3D, aspect: number, nx: number, ny: number): { x: number; z: number } | null {
  const cosE = Math.cos(cam.elevation);
  const eyeX = Math.sin(cam.azimuth) * cosE * cam.distance;
  const eyeY = Math.sin(cam.elevation) * cam.distance;
  const eyeZ = Math.cos(cam.azimuth) * cosE * cam.distance;

  let fx = -eyeX, fy = -0.9 - eyeY, fz = -eyeZ;
  const fLen = Math.hypot(fx, fy, fz) || 1;
  fx /= fLen; fy /= fLen; fz /= fLen;

  let rx = -fz, rz = fx;
  const rLen = Math.hypot(rx, rz) || 1;
  rx /= rLen; rz /= rLen;

  const ux = -rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy;

  const tanHalf = Math.tan(cam.fovY * 0.5);
  const sx = (nx * 2 - 1) * aspect * tanHalf;
  const sy = (1 - ny * 2) * tanHalf;

  const dx = fx + rx * sx + ux * sy;
  const dy = fy + uy * sy;
  const dz = fz + rz * sx + uz * sy;
  if (Math.abs(dy) < 1e-4) return null;
  const t = -eyeY / dy;
  if (t <= 0) return null;
  return { x: eyeX + dx * t, z: eyeZ + dz * t };
}

/** Evaluates the approximate vertical gravity well depth at (x, z) so celestial bodies float cleanly in their funnel. */
export function evalWellY(sim: SpacetimeForgeSim, x: number, z: number): number {
  let depth = 0;
  for (let i = 0; i < Math.min(12, sim.bodies.length); i += 1) {
    const b = sim.bodies[i];
    const dx = x - b.x;
    const dz = z - b.z;
    const soft = 1.65 + b.radius * 1.4;
    depth += (b.mass * 0.048) / Math.sqrt(dx * dx + dz * dz + soft * soft);
  }
  return -Math.min(depth, 8.6);
}

export class SpacetimeFabricRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject | null;
  private readonly vbo: WebGLBuffer | null;
  private readonly ebo: WebGLBuffer | null;
  private indexCount = 0;
  private currentSegments = 0;
  private dprCap = 2.0;

  private readonly uViewProj: WebGLUniformLocation | null;
  private readonly uTime: WebGLUniformLocation | null;
  private readonly uBodyCount: WebGLUniformLocation | null;
  private readonly uBodies: WebGLUniformLocation | null;
  private readonly uWaveCount: WebGLUniformLocation | null;
  private readonly uWaves: WebGLUniformLocation | null;
  private readonly uBinary: WebGLUniformLocation | null;
  private readonly uRings: WebGLUniformLocation | null;
  private readonly uRocheCenter: WebGLUniformLocation | null;

  private readonly bodyUniformBuf = new Float32Array(12 * 4);
  private readonly waveUniformBuf = new Float32Array(6 * 4);
  private disposed = false;

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    gl: WebGL2RenderingContext,
    program: WebGLProgram,
    initialSegments: number,
    initialDprCap: number,
  ) {
    this.gl = gl;
    this.program = program;
    this.dprCap = initialDprCap;
    this.vao = gl.createVertexArray();
    this.vbo = gl.createBuffer();
    this.ebo = gl.createBuffer();

    this.uViewProj = gl.getUniformLocation(program, 'uViewProj');
    this.uTime = gl.getUniformLocation(program, 'uTime');
    this.uBodyCount = gl.getUniformLocation(program, 'uBodyCount');
    this.uBodies = gl.getUniformLocation(program, 'uBodies');
    this.uWaveCount = gl.getUniformLocation(program, 'uWaveCount');
    this.uWaves = gl.getUniformLocation(program, 'uWaves');
    this.uBinary = gl.getUniformLocation(program, 'uBinary');
    this.uRings = gl.getUniformLocation(program, 'uRings');
    this.uRocheCenter = gl.getUniformLocation(program, 'uRocheCenter');

    this.rebuildMesh(initialSegments);
    this.resize();
  }

  get context(): WebGL2RenderingContext {
    return this.gl;
  }

  private rebuildMesh(segments: number): void {
    const n = Math.max(24, Math.min(112, Math.round(segments)));
    if (n === this.currentSegments) return;
    this.currentSegments = n;
    const gl = this.gl;
    const verts = new Float32Array((n + 1) * (n + 1) * 2);
    let vi = 0;
    for (let iz = 0; iz <= n; iz += 1) {
      const z = -GRID_HALF + (iz / n) * GRID_HALF * 2;
      for (let ix = 0; ix <= n; ix += 1) {
        const x = -GRID_HALF + (ix / n) * GRID_HALF * 2;
        verts[vi++] = x;
        verts[vi++] = z;
      }
    }
    const indices = new Uint16Array(n * n * 6);
    let ii = 0;
    const stride = n + 1;
    for (let iz = 0; iz < n; iz += 1) {
      for (let ix = 0; ix < n; ix += 1) {
        const a = iz * stride + ix;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices[ii++] = a; indices[ii++] = c; indices[ii++] = b;
        indices[ii++] = b; indices[ii++] = c; indices[ii++] = d;
      }
    }
    this.indexCount = indices.length;

    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(this.program, 'aGridPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ebo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
  }

  setQuality(meshSegments: number, dprCap: number): void {
    if (this.disposed) return;
    this.dprCap = dprCap;
    this.rebuildMesh(meshSegments);
    this.resize();
  }

  static create(
    canvas: HTMLCanvasElement,
    initialSegments = GRID_N,
    initialDprCap = 2.0,
  ): SpacetimeFabricRenderer | null {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, depth: true, powerPreference: 'high-performance' });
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
    const vs = compile(gl.VERTEX_SHADER, FABRIC_VERT);
    const fs = compile(gl.FRAGMENT_SHADER, FABRIC_FRAG);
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
    return new SpacetimeFabricRenderer(canvas, gl, program, initialSegments, initialDprCap);
  }

  resize(): void {
    if (this.disposed) return;
    const dpr = Math.min(window.devicePixelRatio || 1, this.dprCap);
    const w = Math.max(2, Math.round(this.canvas.clientWidth * dpr));
    const h = Math.max(2, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.gl.viewport(0, 0, w, h);
  }

  render(sim: SpacetimeForgeSim, viewProj: Float32Array): void {
    if (this.disposed) return;
    const gl = this.gl;
    gl.clearColor(0.012, 0.018, 0.042, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    const bCount = Math.min(12, sim.bodies.length);
    for (let i = 0; i < bCount; i += 1) {
      const b = sim.bodies[i];
      this.bodyUniformBuf[i * 4] = b.x;
      this.bodyUniformBuf[i * 4 + 1] = b.z;
      this.bodyUniformBuf[i * 4 + 2] = b.mass;
      this.bodyUniformBuf[i * 4 + 3] = b.radius;
    }

    const wCount = Math.min(6, sim.waves.length);
    for (let j = 0; j < wCount; j += 1) {
      const wv = sim.waves[j];
      this.waveUniformBuf[j * 4] = wv.x;
      this.waveUniformBuf[j * 4 + 1] = wv.z;
      this.waveUniformBuf[j * 4 + 2] = wv.radius;
      this.waveUniformBuf[j * 4 + 3] = wv.amplitude;
    }

    const tel = sim.telemetry();
    const showGold = sim.stage === 'genesis' ? 1 : 0;
    const showRoche = sim.stage === 'roche' ? tel.rocheRadius : 0;

    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.uViewProj, false, viewProj);
    gl.uniform1f(this.uTime, sim.simTime);
    gl.uniform1i(this.uBodyCount, bCount);
    gl.uniform4fv(this.uBodies, this.bodyUniformBuf);
    gl.uniform1i(this.uWaveCount, wCount);
    gl.uniform4fv(this.uWaves, this.waveUniformBuf);
    gl.uniform4f(
      this.uBinary,
      sim.binaryCenterX,
      sim.binaryCenterZ,
      sim.binaryPhase,
      sim.binaryActive ? sim.binaryStrength : 0,
    );
    gl.uniform4f(
      this.uRings,
      showGold ? tel.goldilocksInner : 0,
      showGold ? tel.goldilocksOuter : 0,
      showRoche,
      0,
    );
    gl.uniform2f(this.uRocheCenter, tel.rocheCenterX, tel.rocheCenterZ);

    gl.bindVertexArray(this.vao);
    gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(null);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.vbo) this.gl.deleteBuffer(this.vbo);
    if (this.ebo) this.gl.deleteBuffer(this.ebo);
    if (this.vao) this.gl.deleteVertexArray(this.vao);
    this.gl.deleteProgram(this.program);
  }
}
