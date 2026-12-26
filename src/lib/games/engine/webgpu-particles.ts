/**
 * Shared WebGPU (WGSL) instanced particle render pass for OIYO custom WASM engines.
 *
 * Designed to consume a flat Float32Array [x, y, vx, vy] stride-4 buffer directly from
 * Rust/C++ WebAssembly linear memory with zero per-frame JS allocations.
 * Returns null from `WebGpuParticlePass.create()` when WebGPU is unavailable so callers
 * seamlessly fall back to WebGL 2.
 */

export const PARTICLE_STRIDE_FLOATS = 4; // x, y, vx, vy
export const UNIFORM_FLOATS = 20; // mat4x4 (16) + vec4(viewportW, viewportH, pointSize, time)
export const UNIFORM_BYTES = UNIFORM_FLOATS * 4; // 80 bytes (16-byte aligned)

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
  let glow = pow(1.0 - r2, 2.0);
  let heat = clamp(in.speed * 0.08, 0.0, 1.0);
  let col = mix(vec3<f32>(0.55, 0.82, 1.0), vec3<f32>(1.0, 0.85, 0.55), heat);
  return vec4<f32>(col * glow, glow * 0.85);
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

// Standard WebGPU GPUBufferUsage bitflags (spec-fixed constants).
const USAGE_UNIFORM = 0x0040;
const USAGE_STORAGE = 0x0080;
const USAGE_COPY_DST = 0x0008;

export class WebGpuParticlePass {
  private disposed = false;

  private constructor(
    private readonly device: MinimalGpuDevice,
    private readonly context: MinimalGpuCanvasContext,
    private readonly pipeline: unknown,
    private readonly bindGroup: unknown,
    private readonly uniformBuffer: MinimalGpuBuffer,
    private readonly particleBuffer: MinimalGpuBuffer,
    readonly maxParticles: number,
  ) {}

  static async create(
    canvas: { getContext(id: 'webgpu'): MinimalGpuCanvasContext | null },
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

    const context = canvas.getContext('webgpu');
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
          blend: {
            color: { srcFactor: 'src-alpha', dstFactor: 'one', operation: 'add' },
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

    return new WebGpuParticlePass(device, context, pipeline, bindGroup, uniformBuffer, particleBuffer, cap);
  }

  upload(particles: Float32Array, count: number): number {
    if (this.disposed) return 0;
    const clamped = Math.max(0, Math.min(Math.floor(count), this.maxParticles, Math.floor(particles.length / PARTICLE_STRIDE_FLOATS)));
    if (clamped === 0) return 0;
    this.device.queue.writeBuffer(this.particleBuffer, 0, particles, 0, clamped * PARTICLE_STRIDE_FLOATS);
    return clamped;
  }

  render(uniforms: Float32Array, instanceCount: number): void {
    if (this.disposed || instanceCount <= 0) return;
    const clamped = Math.min(Math.floor(instanceCount), this.maxParticles);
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
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, this.bindGroup);
    pass.draw(6, clamped);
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
