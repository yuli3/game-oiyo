import { describe, expect, it, vi } from 'vitest';
import { GameFeelController } from './game-feel';
import {
  PARTICLE_STRIDE_FLOATS,
  PARTICLE_WGSL,
  UNIFORM_BYTES,
  UNIFORM_FLOATS,
  WebGpuParticlePass,
  packParticleUniforms,
  type MinimalGpuDevice,
  type MinimalGpuNavigator,
} from './webgpu-particles';

describe('WebGpuParticlePass', () => {
  it('ships valid WGSL entry points and 16-byte aligned uniform layout', () => {
    expect(PARTICLE_WGSL).toContain('@vertex');
    expect(PARTICLE_WGSL).toContain('@fragment');
    expect(PARTICLE_WGSL).toContain('struct Uniforms');
    expect(UNIFORM_BYTES % 16).toBe(0);

    const identity = [
      1, 0, 0, 0,
      0, 1, 0, 0,
      0, 0, 1, 0,
      0, 0, 0, 1,
    ];
    const u = packParticleUniforms(identity, 1280, 720, 6, 3.5);
    expect(u.length).toBe(UNIFORM_FLOATS);
    expect(u[0]).toBe(1);
    expect(u[15]).toBe(1);
    expect(u[16]).toBe(1280);
    expect(u[17]).toBe(720);
    expect(u[18]).toBe(6);
    expect(u[19]).toBe(3.5);
  });

  it('returns null gracefully when WebGPU is unavailable or adapter rejects', async () => {
    const fakeCanvas = { getContext: () => null };
    expect(await WebGpuParticlePass.create(fakeCanvas, 1000, null)).toBeNull();

    const failingGpu: MinimalGpuNavigator = {
      requestAdapter: async () => { throw new Error('disabled'); },
      getPreferredCanvasFormat: () => 'bgra8unorm',
    };
    expect(await WebGpuParticlePass.create(fakeCanvas, 1000, failingGpu)).toBeNull();
  });

  it('uploads particle buffers, renders instanced quads, and disposes cleanly', async () => {
    const writeBuffer = vi.fn();
    const submit = vi.fn();
    const draw = vi.fn();
    const end = vi.fn();
    const destroyBuf = vi.fn();
    const destroyDev = vi.fn();

    const device: MinimalGpuDevice = {
      queue: { writeBuffer, submit },
      createShaderModule: vi.fn(() => ({})),
      createBuffer: vi.fn(() => ({ destroy: destroyBuf })),
      createRenderPipeline: vi.fn(() => ({ getBindGroupLayout: () => ({}) })),
      createBindGroup: vi.fn(() => ({})),
      createCommandEncoder: vi.fn(() => ({
        beginRenderPass: () => ({
          setPipeline: vi.fn(),
          setBindGroup: vi.fn(),
          draw,
          end,
        }),
        finish: () => ({}),
      })),
      destroy: destroyDev,
    };

    const gpu: MinimalGpuNavigator = {
      requestAdapter: async () => ({ requestDevice: async () => device }),
      getPreferredCanvasFormat: () => 'bgra8unorm',
    };

    const canvas = {
      getContext: () => ({
        configure: vi.fn(),
        getCurrentTexture: () => ({ createView: () => ({}) }),
      }),
    };

    const pass = await WebGpuParticlePass.create(canvas, 64, gpu);
    expect(pass).not.toBeNull();

    const data = new Float32Array(10 * PARTICLE_STRIDE_FLOATS);
    expect(pass!.upload(data, 100)).toBe(10); // clamped to available array length
    expect(writeBuffer).toHaveBeenCalledTimes(1);

    const uniforms = packParticleUniforms(new Float32Array(16), 800, 600, 5, 1);
    pass!.render(uniforms, 10);
    expect(draw).toHaveBeenCalledWith(6, 10);
    expect(end).toHaveBeenCalledTimes(1);
    expect(submit).toHaveBeenCalledTimes(1);

    pass!.dispose();
    expect(destroyBuf).toHaveBeenCalledTimes(2);
    expect(destroyDev).toHaveBeenCalledTimes(1);
    expect(pass!.upload(data, 5)).toBe(0);
  });
});

describe('GameFeelController', () => {
  it('freezes sim dt during hitstop and resumes afterward', () => {
    const feel = new GameFeelController();
    feel.triggerHitstop(0.05);
    expect(feel.isHitstopActive).toBe(true);
    expect(feel.step(0.03)).toBe(0);
    expect(feel.step(0.03)).toBe(0);
    expect(feel.isHitstopActive).toBe(false);
    expect(feel.step(0.016)).toBeCloseTo(0.016, 5);
  });

  it('decays trauma shake and suppresses it when reducedMotion is true', () => {
    const feel = new GameFeelController({ maxShakePx: 10, traumaDecayPerSec: 2 });
    feel.addTrauma(0.8);
    feel.step(0.05);
    const active = feel.shakeOffset();
    expect(Math.hypot(active.x, active.y)).toBeGreaterThan(0);

    feel.reducedMotion = true;
    expect(feel.shakeOffset()).toEqual({ x: 0, y: 0, roll: 0 });
  });

  it('handles input buffering and coyote-time grace windows', () => {
    const feel = new GameFeelController();
    feel.bufferAction('jump', 0.12);
    feel.step(0.05);
    expect(feel.consumeAction('jump')).toBe(true);
    expect(feel.consumeAction('jump')).toBe(false);

    feel.bufferAction('dash', 0.05);
    feel.step(0.06);
    expect(feel.consumeAction('dash')).toBe(false);

    feel.setGrounded(true, 0.1);
    expect(feel.canCoyote).toBe(true);
    feel.step(0.11);
    expect(feel.canCoyote).toBe(false);
  });
});
