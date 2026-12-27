/**
 * Shared GPU instanced particle renderer for OIYO custom WASM engines.
 *
 * - Primary backend: WebGPU (WGSL instanced quads reading Rust/C++ WASM stride-4 Float32Array).
 * - Automatic fallback: raw WebGL 2 (GLSL ES 3.00 point sprites with the exact same buffer layout).
 * - Overlap protection: uses screen blending (`src = one-minus-dst`, `dst = one`) with soft
 *   radial falloff so dense overlapping particle clouds keep rich color instead of clipping to white.
 */

import { DEEP_SPACE_PALETTE } from './style-shaders';

export const PARTICLE_STRIDE_FLOATS = 4; // x, y, vx, vy
export const MAX_OCCLUDERS = 16; // max celestial spheres occluded per frame
// mat4x4 (16) + params vec4 (4) + cameraPos vec4 (4) + occluders vec4[16] (64) = 88 floats
export const UNIFORM_FLOATS = 20 + 4 + MAX_OCCLUDERS * 4;
export const UNIFORM_BYTES = UNIFORM_FLOATS * 4; // 352 bytes (16-byte aligned)

const [COLD_R, COLD_G, COLD_B] = DEEP_SPACE_PALETTE.cold;
const [HOT_R, HOT_G, HOT_B] = DEEP_SPACE_PALETTE.hot;
const FALLOFF_POW = DEEP_SPACE_PALETTE.falloffPower;
const ENERGY_CAP = DEEP_SPACE_PALETTE.energyCap;

export type ParticleBackend = 'webgpu' | 'webgl2';

export interface ParticlePass {
  readonly backend: ParticleBackend;
  readonly maxParticles: number;
  upload(particles: Float32Array, count: number): number;
  render(uniforms: Float32Array, instanceCount: number): void;
  resize(width: number, height: number): void;
  dispose(): void;
}

export const PARTICLE_WGSL = /* wgsl */ `
struct Uniforms {
  viewProj  : mat4x4<f32>,
  params    : vec4<f32>, // x=viewportW, y=viewportH, z=pointSizePx, w=time
  cameraPos : vec4<f32>, // xyz=camera world position, w=active occluder count
  occluders : array<vec4<f32>, ${MAX_OCCLUDERS}>, // x=simX, y=simY, z=radius, w=pad
};

@group(0) @binding(0) var<uniform> u : Uniforms;
@group(0) @binding(1) var<storage, read> particles : array<vec4<f32>>;

struct VsOut {
  @builtin(position) pos : vec4<f32>,
  @location(0) uv        : vec2<f32>,
  @location(1) speed     : f32,
};

const QUAD = array<vec2<f32>, 6>(
  vec2<f32>(-1.0, -1.0),
  vec2<f32>( 1.0, -1.0),
  vec2<f32>( 1.0,  1.0),
  vec2<f32>(-1.0, -1.0),
  vec2<f32>( 1.0,  1.0),
  vec2<f32>(-1.0,  1.0)
);

@vertex
fn vs_main(
  @builtin(vertex_index) vid : u32,
  @builtin(instance_index) iid : u32
) -> VsOut {
  var out : VsOut;
  let p = particles[iid];
  // Parked particles sit beyond 1e7 in simulation coordinates.
  if (abs(p.x) > 1e7 || abs(p.y) > 1e7) {
    out.pos = vec4<f32>(2.0, 2.0, 2.0, 1.0);
    out.uv = vec2<f32>(0.0, 0.0);
    out.speed = 0.0;
    return out;
  }
  let worldPos = vec3<f32>(p.x, 0.0, -p.y);
  // 3D ray-sphere occlusion: hide dust particles that sit behind celestial bodies
  // so the overlay canvas never draws dust in front of planets or stars.
  let occCount = min(u32(max(0.0, u.cameraPos.w)), ${MAX_OCCLUDERS}u);
  if (occCount > 0u) {
    let rayO = u.cameraPos.xyz;
    let toP = worldPos - rayO;
    let dist = length(toP);
    if (dist > 0.0001) {
      let dir = toP / dist;
      for (var i : u32 = 0u; i < occCount; i = i + 1u) {
        let occ = u.occluders[i];
        let center = vec3<f32>(occ.x, 0.0, -occ.y);
        let r = occ.z;
        let oc = rayO - center;
        let b = dot(oc, dir);
        let c = dot(oc, oc) - r * r;
        let disc = b * b - c;
        if (disc > 0.0) {
          let t = -b - sqrt(disc);
          if (t > 0.0 && t < dist) {
            out.pos = vec4<f32>(2.0, 2.0, 2.0, 1.0);
            out.uv = vec2<f32>(0.0, 0.0);
            out.speed = 0.0;
            return out;
          }
        }
      }
    }
  }
  let clip = u.viewProj * vec4<f32>(worldPos, 1.0);
  let corner = QUAD[vid];
  let ndcOffset = vec2<f32>(
    (corner.x * u.params.z) / max(1.0, u.params.x),
    (corner.y * u.params.z) / max(1.0, u.params.y)
  );
  out.pos = vec4<f32>(clip.xy + ndcOffset * clip.w, clip.z, clip.w);
  out.uv = corner;
  out.speed = length(p.zw);
  return out;
}

@fragment
fn fs_main(in : VsOut) -> @location(0) vec4<f32> {
  let r2 = dot(in.uv, in.uv);
  if (r2 > 1.0) { discard; }
  // Soft radial falloff + capped per-particle energy from DEEP_SPACE_PALETTE so dense
  // clusters glow richly under screen blend instead of blowing out to pure white.
  let falloff = pow(1.0 - r2, ${FALLOFF_POW});
  let energy = falloff * ${ENERGY_CAP};
  let heat = clamp(in.speed * 0.06, 0.0, 1.0);
  let col = mix(vec3<f32>(${COLD_R}, ${COLD_G}, ${COLD_B}), vec3<f32>(${HOT_R}, ${HOT_G}, ${HOT_B}), heat);
  return vec4<f32>(col * energy, energy);
}
`;

export const PARTICLE_GLSL_VERT = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec4 aState;
uniform mat4 uViewProj;
uniform vec4 uParams;
uniform vec4 uCameraPos;
uniform vec4 uOccluders[${MAX_OCCLUDERS}];
out float vSpeed;
void main() {
  if (abs(aState.x) > 1e7 || abs(aState.y) > 1e7) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    vSpeed = 0.0;
    return;
  }
  vec3 worldPos = vec3(aState.x, 0.0, -aState.y);
  int occCount = min(int(max(0.0, uCameraPos.w)), ${MAX_OCCLUDERS});
  if (occCount > 0) {
    vec3 rayO = uCameraPos.xyz;
    vec3 toP = worldPos - rayO;
    float dist = length(toP);
    if (dist > 0.0001) {
      vec3 dir = toP / dist;
      for (int i = 0; i < ${MAX_OCCLUDERS}; i += 1) {
        if (i >= occCount) break;
        vec4 occ = uOccluders[i];
        vec3 center = vec3(occ.x, 0.0, -occ.y);
        float r = occ.z;
        vec3 oc = rayO - center;
        float b = dot(oc, dir);
        float c = dot(oc, oc) - r * r;
        float disc = b * b - c;
        if (disc > 0.0) {
          float t = -b - sqrt(disc);
          if (t > 0.0 && t < dist) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            gl_PointSize = 0.0;
            vSpeed = 0.0;
            return;
          }
        }
      }
    }
  }
  gl_Position = uViewProj * vec4(worldPos, 1.0);
  gl_PointSize = max(1.5, uParams.z);
  vSpeed = length(aState.zw);
}
`;

export const PARTICLE_GLSL_FRAG = /* glsl */ `#version 300 es
precision highp float;
in float vSpeed;
out vec4 outColor;
void main() {
  vec2 uv = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(uv, uv);
  if (r2 > 1.0) discard;
  float falloff = pow(1.0 - r2, ${FALLOFF_POW});
  float energy = falloff * ${ENERGY_CAP};
  float heat = clamp(vSpeed * 0.06, 0.0, 1.0);
  vec3 col = mix(vec3(${COLD_R}, ${COLD_G}, ${COLD_B}), vec3(${HOT_R}, ${HOT_G}, ${HOT_B}), heat);
  outColor = vec4(col * energy, energy);
}
`;

/** Packs viewProj (16 floats) + viewport/pointSize/time into a 16-byte-aligned Float32Array. */
export function packParticleUniforms(
  viewProj: ArrayLike<number>,
  viewportW: number,
  viewportH: number,
  pointSizePx: number,
  time: number,
  out: Float32Array = new Float32Array(UNIFORM_FLOATS),
): Float32Array {
  for (let i = 0; i < 16; i += 1) out[i] = Number(viewProj[i] ?? 0);
  out[16] = Math.max(1, viewportW);
  out[17] = Math.max(1, viewportH);
  out[18] = Math.max(1, pointSizePx);
  out[19] = Number.isFinite(time) ? time : 0;
  return out;
}

/**
 * Packs camera world position and up to MAX_OCCLUDERS celestial spheres (simX, simY, radius)
 * into the uniform buffer for ray-sphere depth occlusion. Zero per-frame allocations.
 */
export function packParticleOccluders(
  cameraPos: { readonly x: number; readonly y: number; readonly z: number },
  bodies: ArrayLike<number>,
  bodyCount: number,
  bodyStride: number,
  out: Float32Array,
): number {
  out[20] = Number.isFinite(cameraPos.x) ? cameraPos.x : 0;
  out[21] = Number.isFinite(cameraPos.y) ? cameraPos.y : 0;
  out[22] = Number.isFinite(cameraPos.z) ? cameraPos.z : 0;
  const maxCheck = Math.max(0, Math.floor(bodyCount));
  let written = 0;
  for (let i = 0; i < maxCheck && written < MAX_OCCLUDERS; i += 1) {
    const o = i * bodyStride;
    const r = Number(bodies[o + 5] ?? 0);
    if (!Number.isFinite(r) || r <= 0) continue;
    const base = 24 + written * 4;
    out[base] = Number(bodies[o] ?? 0);
    out[base + 1] = Number(bodies[o + 1] ?? 0);
    out[base + 2] = r;
    out[base + 3] = 0;
    written += 1;
  }
  out[23] = written;
  return written;
}

// Minimal structural interfaces so TypeScript compiles cleanly without @webgpu/types.
export interface MinimalGpuBuffer {
  destroy(): void;
}

export interface MinimalGpuQueue {
  writeBuffer(buffer: MinimalGpuBuffer, offset: number, data: ArrayBufferView, dataOffset?: number, size?: number): void;
  submit(commands: unknown[]): void;
}

export interface MinimalGpuRenderPass {
  setPipeline(pipeline: unknown): void;
  setBindGroup(index: number, bindGroup: unknown): void;
  draw(vertexCount: number, instanceCount: number): void;
  end(): void;
}

export interface MinimalGpuCommandEncoder {
  beginRenderPass(desc: unknown): MinimalGpuRenderPass;
  finish(): unknown;
}

export interface MinimalGpuDevice {
  queue: MinimalGpuQueue;
  createShaderModule(desc: { code: string }): unknown;
  createBuffer(desc: { size: number; usage: number }): MinimalGpuBuffer;
  createRenderPipeline(desc: unknown): unknown;
  createBindGroup(desc: unknown): unknown;
  createCommandEncoder(): MinimalGpuCommandEncoder;
  destroy?(): void;
}

export interface MinimalGpuCanvasContext {
  configure(desc: { device: MinimalGpuDevice; format: string; alphaMode: string }): void;
  getCurrentTexture(): { createView(): unknown };
}

export interface MinimalGpuNavigator {
  requestAdapter(opts?: { powerPreference?: 'high-performance' | 'low-power' }): Promise<{ requestDevice(): Promise<MinimalGpuDevice> } | null>;
  getPreferredCanvasFormat(): string;
}

export interface ParticleCanvasLike {
  width: number;
  height: number;
  getContext(id: string, opts?: unknown): unknown;
}

// Standard WebGPU GPUBufferUsage bitflags (spec-fixed constants).
const USAGE_UNIFORM = 0x0040;
const USAGE_STORAGE = 0x0080;
const USAGE_COPY_DST = 0x0008;

export class WebGpuParticlePass implements ParticlePass {
  readonly backend: ParticleBackend = 'webgpu';
  private disposed = false;

  private constructor(
    private readonly canvas: ParticleCanvasLike,
    private readonly device: MinimalGpuDevice,
    private readonly context: MinimalGpuCanvasContext,
    private readonly pipeline: unknown,
    private readonly bindGroup: unknown,
    private readonly uniformBuffer: MinimalGpuBuffer,
    private readonly particleBuffer: MinimalGpuBuffer,
    readonly maxParticles: number,
  ) {}

  static async create(
    canvas: ParticleCanvasLike,
    maxParticles: number,
    gpuOverride?: MinimalGpuNavigator | null,
  ): Promise<WebGpuParticlePass | null> {
    const gpu = gpuOverride !== undefined
      ? gpuOverride
      : (typeof navigator !== 'undefined' ? (navigator as unknown as { gpu?: MinimalGpuNavigator }).gpu ?? null : null);
    if (!gpu || typeof gpu.requestAdapter !== 'function') return null;

    let adapter;
    try {
      adapter = await gpu.requestAdapter({ powerPreference: 'high-performance' });
    } catch {
      return null;
    }
    if (!adapter) return null;

    let device: MinimalGpuDevice;
    try {
      device = await adapter.requestDevice();
    } catch {
      return null;
    }

    const context = canvas.getContext('webgpu') as MinimalGpuCanvasContext | null;
    if (!context) return null;

    const format = gpu.getPreferredCanvasFormat();
    context.configure({ device, format, alphaMode: 'premultiplied' });

    const cap = Math.max(1, Math.floor(maxParticles));
    const uniformBuffer = device.createBuffer({ size: UNIFORM_BYTES, usage: USAGE_UNIFORM | USAGE_COPY_DST });
    const particleBuffer = device.createBuffer({ size: cap * PARTICLE_STRIDE_FLOATS * 4, usage: USAGE_STORAGE | USAGE_COPY_DST });
    const module = device.createShaderModule({ code: PARTICLE_WGSL });

    const pipeline = device.createRenderPipeline({
      layout: 'auto',
      vertex: { module, entryPoint: 'vs_main' },
      fragment: {
        module,
        entryPoint: 'fs_main',
        targets: [{
          format,
          // Screen blend (dst + src * (1 - dst)) prevents whiteout when many particles overlap.
          blend: {
            color: { srcFactor: 'one-minus-dst', dstFactor: 'one', operation: 'add' },
            alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
          },
        }],
      },
      primitive: { topology: 'triangle-list' },
    });

    const bindGroup = device.createBindGroup({
      layout: (pipeline as { getBindGroupLayout?: (idx: number) => unknown }).getBindGroupLayout?.(0),
      entries: [
        { binding: 0, resource: { buffer: uniformBuffer } },
        { binding: 1, resource: { buffer: particleBuffer } },
      ],
    });

    return new WebGpuParticlePass(canvas, device, context, pipeline, bindGroup, uniformBuffer, particleBuffer, cap);
  }

  resize(width: number, height: number): void {
    if (this.disposed) return;
    this.canvas.width = Math.max(1, Math.floor(width));
    this.canvas.height = Math.max(1, Math.floor(height));
  }

  upload(particles: Float32Array, count: number): number {
    if (this.disposed) return 0;
    const clamped = Math.max(0, Math.min(Math.floor(count), this.maxParticles, Math.floor(particles.length / PARTICLE_STRIDE_FLOATS)));
    if (clamped === 0) return 0;
    this.device.queue.writeBuffer(this.particleBuffer, 0, particles, 0, clamped * PARTICLE_STRIDE_FLOATS);
    return clamped;
  }

  render(uniforms: Float32Array, instanceCount: number): void {
    if (this.disposed) return;
    const clamped = Math.max(0, Math.min(Math.floor(instanceCount), this.maxParticles));
    this.device.queue.writeBuffer(this.uniformBuffer, 0, uniforms, 0, UNIFORM_FLOATS);
    const encoder = this.device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [{
        view: this.context.getCurrentTexture().createView(),
        clearValue: { r: 0, g: 0, b: 0, a: 0 },
        loadOp: 'clear',
        storeOp: 'store',
      }],
    });
    if (clamped > 0) {
      pass.setPipeline(this.pipeline);
      pass.setBindGroup(0, this.bindGroup);
      pass.draw(6, clamped);
    }
    pass.end();
    this.device.queue.submit([encoder.finish()]);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.uniformBuffer.destroy();
    this.particleBuffer.destroy();
    this.device.destroy?.();
  }
}

export class WebGl2ParticlePass implements ParticlePass {
  readonly backend: ParticleBackend = 'webgl2';
  private disposed = false;

  private constructor(
    private readonly canvas: ParticleCanvasLike,
    private readonly gl: WebGL2RenderingContext,
    private readonly program: WebGLProgram,
    private readonly vao: WebGLVertexArrayObject | null,
    private readonly buffer: WebGLBuffer,
    private readonly uViewProj: WebGLUniformLocation | null,
    private readonly uParams: WebGLUniformLocation | null,
    private readonly uCameraPos: WebGLUniformLocation | null,
    private readonly uOccluders: WebGLUniformLocation | null,
    readonly maxParticles: number,
  ) {}

  static create(canvas: ParticleCanvasLike, maxParticles: number): WebGl2ParticlePass | null {
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true }) as WebGL2RenderingContext | null;
    if (!gl) return null;

    const compile = (type: number, source: string): WebGLShader | null => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, source);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, PARTICLE_GLSL_VERT);
    const fs = compile(gl.FRAGMENT_SHADER, PARTICLE_GLSL_FRAG);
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

    const cap = Math.max(1, Math.floor(maxParticles));
    const buffer = gl.createBuffer();
    if (!buffer) {
      gl.deleteProgram(program);
      return null;
    }

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, cap * PARTICLE_STRIDE_FLOATS * 4, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    const uViewProj = gl.getUniformLocation(program, 'uViewProj');
    const uParams = gl.getUniformLocation(program, 'uParams');
    const uCameraPos = gl.getUniformLocation(program, 'uCameraPos');
    const uOccluders = gl.getUniformLocation(program, 'uOccluders');
    return new WebGl2ParticlePass(canvas, gl, program, vao, buffer, uViewProj, uParams, uCameraPos, uOccluders, cap);
  }

  resize(width: number, height: number): void {
    if (this.disposed) return;
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    this.canvas.width = w;
    this.canvas.height = h;
    this.gl.viewport(0, 0, w, h);
  }

  upload(particles: Float32Array, count: number): number {
    if (this.disposed) return 0;
    const clamped = Math.max(0, Math.min(Math.floor(count), this.maxParticles, Math.floor(particles.length / PARTICLE_STRIDE_FLOATS)));
    if (clamped === 0) return 0;
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.buffer);
    this.gl.bufferSubData(this.gl.ARRAY_BUFFER, 0, particles.subarray(0, clamped * PARTICLE_STRIDE_FLOATS));
    return clamped;
  }

  render(uniforms: Float32Array, instanceCount: number): void {
    if (this.disposed) return;
    const gl = this.gl;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const clamped = Math.max(0, Math.min(Math.floor(instanceCount), this.maxParticles));
    if (clamped === 0) return;

    gl.enable(gl.BLEND);
    // Screen blend on color + standard alpha: matches WebGPU pass to prevent overlapping whiteout.
    gl.blendFuncSeparate(gl.ONE_MINUS_DST_COLOR, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.uViewProj, false, uniforms.subarray(0, 16));
    gl.uniform4f(this.uParams, uniforms[16], uniforms[17], uniforms[18], uniforms[19]);
    if (this.uCameraPos) gl.uniform4f(this.uCameraPos, uniforms[20], uniforms[21], uniforms[22], uniforms[23]);
    if (this.uOccluders && typeof gl.uniform4fv === 'function') {
      gl.uniform4fv(this.uOccluders, uniforms.subarray(24, 24 + MAX_OCCLUDERS * 4));
    }
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.POINTS, 0, clamped);
    gl.bindVertexArray(null);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.gl.deleteBuffer(this.buffer);
    if (this.vao) this.gl.deleteVertexArray(this.vao);
    this.gl.deleteProgram(this.program);
  }
}

/**
 * Unified factory: tries WebGPU first and automatically falls back to WebGL 2 when unavailable.
 */
export async function createParticlePass(
  canvas: ParticleCanvasLike,
  maxParticles: number,
  gpuOverride?: MinimalGpuNavigator | null,
): Promise<ParticlePass | null> {
  const gpuPass = await WebGpuParticlePass.create(canvas, maxParticles, gpuOverride);
  if (gpuPass) return gpuPass;
  return WebGl2ParticlePass.create(canvas, maxParticles);
}
