/**
 * Shared GPU instanced particle renderer for OIYO custom WASM engines.
 *
 * - Primary backend: WebGPU (WGSL instanced quads reading Rust/C++ WASM stride-4 Float32Array).
 * - Automatic fallback: raw WebGL 2 (GLSL ES 3.00 point sprites with the exact same buffer layout).
 * - Overlap protection: uses screen blending (`src = one-minus-dst`, `dst = one`) with soft
 *   radial falloff so dense overlapping particle clouds keep rich color instead of clipping to white.
 */

export const PARTICLE_STRIDE_FLOATS = 4; // x, y, vx, vy
export const UNIFORM_FLOATS = 20; // mat4x4 (16) + vec4(viewportW, viewportH, pointSize, time)
export const UNIFORM_BYTES = UNIFORM_FLOATS * 4; // 80 bytes (16-byte aligned)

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
  viewProj : mat4x4<f32>,
  params   : vec4<f32>, // x=viewportW, y=viewportH, z=pointSizePx, w=time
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
  let world = vec4<f32>(p.x, 0.0, -p.y, 1.0);
  let clip = u.viewProj * world;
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
  // Soft radial falloff + capped per-particle energy so dense clusters glow richly under screen blend
  // instead of blowing out to pure white.
  let falloff = pow(1.0 - r2, 2.2);
  let energy = falloff * 0.34;
  let heat = clamp(in.speed * 0.06, 0.0, 1.0);
  let col = mix(vec3<f32>(0.98, 0.52, 0.28), vec3<f32>(0.62, 0.84, 1.0), heat);
  return vec4<f32>(col * energy, energy);
}
`;

export const PARTICLE_GLSL_VERT = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec4 aState;
uniform mat4 uViewProj;
uniform vec4 uParams;
out float vSpeed;
void main() {
  if (abs(aState.x) > 1e7 || abs(aState.y) > 1e7) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    vSpeed = 0.0;
    return;
  }
  gl_Position = uViewProj * vec4(aState.x, 0.0, -aState.y, 1.0);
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
  float falloff = pow(1.0 - r2, 2.2);
  float energy = falloff * 0.34;
  float heat = clamp(vSpeed * 0.06, 0.0, 1.0);
  vec3 col = mix(vec3(0.98, 0.52, 0.28), vec3(0.62, 0.84, 1.0), heat);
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
    return new WebGl2ParticlePass(canvas, gl, program, vao, buffer, uViewProj, uParams, cap);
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
