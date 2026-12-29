import { describe, expect, it, vi } from 'vitest';
import {
  AudioBank,
  FrameBudgetGovernor,
  JUICE,
  OrbitalCameraRig,
  STYLE_SHADERS,
  WasmMemoryViews,
  createParticlePass,
  createShake,
  getStyleShader,
  probeGraphicsBackend,
  type AudioContextLike,
} from './index';

function makeMockAudioContext(): AudioContextLike {
  return {
    currentTime: 1.5,
    state: 'running',
    destination: {},
    resume: vi.fn(async () => {}),
    close: vi.fn(async () => {}),
    createGain: vi.fn(() => ({
      gain: {
        value: 1,
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
    })),
    createBufferSource: vi.fn(() => ({
      buffer: null,
      playbackRate: { value: 1 },
      connect: vi.fn(),
      start: vi.fn(),
    })),
    createOscillator: vi.fn(() => ({
      type: 'sine',
      frequency: { value: 440 },
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    })),
  };
}

describe('OIYO Engine v1.0 — WasmMemoryViews', () => {
  it('reinterprets the same memory when a key changes element type', () => {
    const views = new WasmMemoryViews(new WebAssembly.Memory({ initial: 1 }));
    const floats = views.float32('state', 8, 2);
    floats[0] = 1;
    const bits = views.int32('state', 8, 2);
    expect(bits).toBeInstanceOf(Int32Array);
    expect(bits[0]).toBe(0x3f800000);
    expect(views.int32('state', 8, 2)).toBe(bits);
    expect(views.uint8('state', 8, 2).byteLength).toBe(2);
    expect(views.float64('state', 8, 2).byteLength).toBe(16);
    expect(views.float32('state', 8, 2)[0]).toBe(1);
    expect(views.cachedViewCount).toBe(1);
  });

  it('caches zero-copy typed views and auto-refreshes when memory grows', () => {
    const mem = new WebAssembly.Memory({ initial: 1, maximum: 2 });
    const views = new WasmMemoryViews(mem);

    const a1 = views.float32('particles', 0, 8);
    a1[0] = 42.5;
    const a2 = views.float32('particles', 0, 8);
    expect(a2).toBe(a1);
    expect(a2[0]).toBe(42.5);
    expect(views.cachedViewCount).toBe(1);

    // Growing WASM linear memory detaches previous ArrayBuffer; views must transparently rebuild.
    mem.grow(1);
    const a3 = views.float32('particles', 0, 8);
    expect(a3 === a1).toBe(false);
    expect(a3[0]).toBe(42.5);
    expect(views.cachedViewCount).toBe(1);
  });
});

describe('OIYO Engine v1.0 — Style Shaders (4 presets)', () => {
  it('provides valid WGSL and GLSL ES 3.00 shaders for all 4 art directions', () => {
    const ids = ['ink-wash', 'cel-toon', 'neon-bloom', 'deep-space'] as const;
    expect(Object.keys(STYLE_SHADERS).sort()).toEqual([...ids].sort());

    for (const id of ids) {
      const preset = getStyleShader(id);
      expect(preset.wgslFragment).toContain('@fragment');
      expect(preset.glsl300Fragment).toContain('#version 300 es');
      expect(preset.glsl300Fragment).toContain('out vec4 outColor;');
    }
  });
});

describe('OIYO Engine v1.0 — AudioBank', () => {
  it('plays registered samples, falls back to procedural synth, respects mute and ducks BGM', () => {
    const ctx = makeMockAudioContext();
    const bank = new AudioBank(ctx);

    expect(bank.play('hit', { fallbackHz: 300, random: () => 0.5 })).toBe('procedural');
    expect(ctx.createOscillator).toHaveBeenCalledTimes(1);

    bank.registerSample('hit', { duration: 0.2 });
    expect(bank.hasSample('hit')).toBe(true);
    expect(bank.play('hit', { duckBgm: true, random: () => 0.8 })).toBe('sample');
    expect(ctx.createBufferSource).toHaveBeenCalledTimes(1);

    bank.setMuted(true);
    expect(bank.isMuted).toBe(true);
    expect(bank.play('hit')).toBe('muted');

    bank.dispose();
    expect(bank.hasSample('hit')).toBe(false);
    expect(ctx.close).toHaveBeenCalledTimes(1);
  });
});

describe('OIYO Engine v1.0 — Unified 5-module barrel contract', () => {
  it('exports all 5 engine modules and re-exports existing juice without duplication', () => {
    expect(typeof WasmMemoryViews).toBe('function');
    expect(typeof createParticlePass).toBe('function');
    expect(typeof probeGraphicsBackend).toBe('function');
    expect(typeof FrameBudgetGovernor).toBe('function');
    expect(typeof OrbitalCameraRig).toBe('function');
    expect(typeof AudioBank).toBe('function');
    expect(typeof createShake).toBe('function');
    expect(JUICE.hitstop.hit).toBeGreaterThan(0);
  });
});
