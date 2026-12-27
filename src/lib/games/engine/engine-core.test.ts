import { describe, expect, it, vi } from 'vitest';
import {
  MAX_OCCLUDERS,
  PARTICLE_GLSL_FRAG,
  PARTICLE_GLSL_VERT,
  PARTICLE_STRIDE_FLOATS,
  PARTICLE_WGSL,
  UNIFORM_BYTES,
  UNIFORM_FLOATS,
  createParticlePass,
  packParticleOccluders,
  packParticleUniforms,
  type MinimalGpuDevice,
  type MinimalGpuNavigator,
  type ParticleCanvasLike,
} from './webgpu-particles';

function makeMockWebGl2(): WebGL2RenderingContext {
  return {
    VERTEX_SHADER: 35633,
    FRAGMENT_SHADER: 35632,
    COMPILE_STATUS: 35713,
    LINK_STATUS: 35714,
    ARRAY_BUFFER: 34962,
    DYNAMIC_DRAW: 35048,
    FLOAT: 5126,
    COLOR_BUFFER_BIT: 16384,
    BLEND: 3042,
    ONE_MINUS_DST_COLOR: 775,
    ONE: 1,
    ONE_MINUS_SRC_ALPHA: 771,
    POINTS: 0,
    createShader: vi.fn(() => ({})),
    shaderSource: vi.fn(),
    compileShader: vi.fn(),
    getShaderParameter: vi.fn(() => true),
    deleteShader: vi.fn(),
    createProgram: vi.fn(() => ({})),
    attachShader: vi.fn(),
    linkProgram: vi.fn(),
    getProgramParameter: vi.fn(() => true),
    deleteProgram: vi.fn(),
    createBuffer: vi.fn(() => ({})),
    deleteBuffer: vi.fn(),
    createVertexArray: vi.fn(() => ({})),
    deleteVertexArray: vi.fn(),
    bindVertexArray: vi.fn(),
    bindBuffer: vi.fn(),
    bufferData: vi.fn(),
    bufferSubData: vi.fn(),
    enableVertexAttribArray: vi.fn(),
    vertexAttribPointer: vi.fn(),
    getUniformLocation: vi.fn(() => ({})),
    viewport: vi.fn(),
    clearColor: vi.fn(),
    clear: vi.fn(),
    enable: vi.fn(),
    blendFuncSeparate: vi.fn(),
    useProgram: vi.fn(),
    uniformMatrix4fv: vi.fn(),
    uniform4f: vi.fn(),
    uniform4fv: vi.fn(),
    drawArrays: vi.fn(),
  } as unknown as WebGL2RenderingContext;
}

describe('ParticleRenderer (WebGPU + automatic WebGL2 fallback)', () => {
  it('uses screen-blend-safe soft energy in WGSL & GLSL and 16-byte aligned uniforms', () => {
    expect(PARTICLE_WGSL).toContain('@vertex');
    expect(PARTICLE_WGSL).toContain('@fragment');
    expect(PARTICLE_WGSL).toContain('0.34');
    expect(PARTICLE_GLSL_FRAG).toContain('0.34');
    expect(UNIFORM_BYTES % 16).toBe(0);

    const identity = [
      1, 0, 0, 0,
      0, 1, 0, 0,
      0, 0, 1, 0,
      0, 0, 0, 1,
    ];
    const u = packParticleUniforms(identity, 1280, 720, 6, 3.5);
    expect(u.length).toBe(UNIFORM_FLOATS);
    expect(u[16]).toBe(1280);
    expect(u[17]).toBe(720);
    expect(u[18]).toBe(6);
    expect(u[19]).toBe(3.5);
    expect(UNIFORM_BYTES).toBe(352);

    // Ray-sphere 3D depth occlusion is present in both WGSL and GLSL vertex shaders.
    expect(PARTICLE_WGSL).toContain('occluders');
    expect(PARTICLE_WGSL).toContain('disc > 0.0');
    expect(PARTICLE_GLSL_VERT).toContain('uOccluders');
    expect(PARTICLE_GLSL_VERT).toContain('disc > 0.0');
  });

  it('packs camera position and celestial sphere occluders up to MAX_OCCLUDERS', () => {
    const u = new Float32Array(UNIFORM_FLOATS);
    const stride = 7;
    const bodies = new Float32Array((MAX_OCCLUDERS + 4) * stride);
    for (let i = 0; i < MAX_OCCLUDERS + 4; i += 1) {
      bodies[i * stride] = i * 10;
      bodies[i * stride + 1] = -i * 5;
      bodies[i * stride + 5] = 2 + i * 0.5;
    }
    const count = packParticleOccluders({ x: 1, y: 20, z: 30 }, bodies, MAX_OCCLUDERS + 4, stride, u);
    expect(count).toBe(MAX_OCCLUDERS);
    expect(u[20]).toBe(1);
    expect(u[21]).toBe(20);
    expect(u[22]).toBe(30);
    expect(u[23]).toBe(MAX_OCCLUDERS);
    expect(u[24]).toBe(0);
    expect(u[25]).toBeCloseTo(0);
    expect(u[26]).toBe(2);
    expect(u[28]).toBe(10);
    expect(u[29]).toBe(-5);
    expect(u[30]).toBe(2.5);
  });

  it('uses WebGPU with screen blend (one-minus-dst) when adapter is available', async () => {
    const createRenderPipeline = vi.fn((_desc: unknown) => ({ getBindGroupLayout: () => ({}) }));
    const writeBuffer = vi.fn();
    const submit = vi.fn();
    const draw = vi.fn();
    const destroyBuf = vi.fn();

    const device: MinimalGpuDevice = {
      queue: { writeBuffer, submit },
      createShaderModule: vi.fn(() => ({})),
      createBuffer: vi.fn(() => ({ destroy: destroyBuf })),
      createRenderPipeline,
      createBindGroup: vi.fn(() => ({})),
      createCommandEncoder: vi.fn(() => ({
        beginRenderPass: () => ({
          setPipeline: vi.fn(),
          setBindGroup: vi.fn(),
          draw,
          end: vi.fn(),
        }),
        finish: () => ({}),
      })),
    };

    const gpu: MinimalGpuNavigator = {
      requestAdapter: async () => ({ requestDevice: async () => device }),
      getPreferredCanvasFormat: () => 'bgra8unorm',
    };

    const canvas: ParticleCanvasLike = {
      width: 1,
      height: 1,
      getContext(id: string) {
        if (id === 'webgpu') {
          return {
            configure: vi.fn(),
            getCurrentTexture: () => ({ createView: () => ({}) }),
          };
        }
        return null;
      },
    } as ParticleCanvasLike;

    const pass = await createParticlePass(canvas, 64, gpu);
    expect(pass).not.toBeNull();
    expect(pass!.backend).toBe('webgpu');

    // Verify screen blend factor is configured so dense overlapping particles never clip to white.
    const pipeDesc = createRenderPipeline.mock.calls[0]?.[0] as { fragment: { targets: { blend: { color: { srcFactor: string } } }[] } };
    expect(pipeDesc.fragment.targets[0].blend.color.srcFactor).toBe('one-minus-dst');

    pass!.resize(640, 480);
    expect(canvas.width).toBe(640);
    expect(canvas.height).toBe(480);

    const data = new Float32Array(12 * PARTICLE_STRIDE_FLOATS);
    expect(pass!.upload(data, 100)).toBe(12);
    pass!.render(packParticleUniforms(new Float32Array(16), 640, 480, 5, 1), 12);
    expect(draw).toHaveBeenCalledWith(6, 12);
    expect(submit).toHaveBeenCalledTimes(1);

    pass!.dispose();
    expect(destroyBuf).toHaveBeenCalledTimes(2);
  });

  it('actually falls back to WebGL2 with screen blending when WebGPU is unavailable', async () => {
    const gl = makeMockWebGl2();
    const canvas: ParticleCanvasLike = {
      width: 1,
      height: 1,
      getContext(id: string) {
        return id === 'webgl2' ? gl : null;
      },
    } as ParticleCanvasLike;

    const pass = await createParticlePass(canvas, 128, null);
    expect(pass).not.toBeNull();
    expect(pass!.backend).toBe('webgl2');

    pass!.resize(800, 600);
    expect(gl.viewport).toHaveBeenCalledWith(0, 0, 800, 600);

    const data = new Float32Array(20 * PARTICLE_STRIDE_FLOATS);
    expect(pass!.upload(data, 20)).toBe(20);
    expect(gl.bufferSubData).toHaveBeenCalledTimes(1);

    pass!.render(packParticleUniforms(new Float32Array(16), 800, 600, 5, 1), 20);
    expect(gl.blendFuncSeparate).toHaveBeenCalledWith(gl.ONE_MINUS_DST_COLOR, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    expect(gl.drawArrays).toHaveBeenCalledWith(gl.POINTS, 0, 20);

    pass!.dispose();
    expect(gl.deleteProgram).toHaveBeenCalledTimes(1);
    expect(pass!.upload(data, 10)).toBe(0);
  });

  it('returns null when neither WebGPU nor WebGL2 is available', async () => {
    const canvas: ParticleCanvasLike = {
      width: 1,
      height: 1,
      getContext: () => null,
    } as ParticleCanvasLike;

    expect(await createParticlePass(canvas, 64, null)).toBeNull();
  });
});
