import { describe, expect, it } from 'vitest';
import { isSoftwareRenderer, probeGraphicsBackend } from './backend';
import { FrameBudgetGovernor } from './frame-governor';

describe('Gravity Atlas graphics backend probe', () => {
  it('prefers WebGPU when adapter is available', async () => {
    const cap = await probeGraphicsBackend({
      gpu: { requestAdapter: async () => ({ name: 'Apple M3' }) },
      hasWebGL2: () => true,
      rendererName: 'Apple GPU',
    });
    expect(cap.backend).toBe('webgpu');
    expect(cap.webgpuAvailable).toBe(true);
    expect(cap.webgl2Available).toBe(true);
    expect(cap.softwareRenderer).toBe(false);
    expect(cap.recommendedQuality).toBe('high');
  });

  it('falls back to WebGL2 when WebGPU adapter is unavailable or throws', async () => {
    const cap = await probeGraphicsBackend({
      gpu: { requestAdapter: async () => { throw new Error('blocked'); } },
      hasWebGL2: () => true,
      rendererName: 'ANGLE (Mali-G78)',
    });
    expect(cap.backend).toBe('webgl2');
    expect(cap.webgpuAvailable).toBe(false);
    expect(cap.webgl2Available).toBe(true);
    expect(cap.recommendedQuality).toBe('high');
  });

  it('detects software rasterizers and recommends low quality', async () => {
    expect(isSoftwareRenderer('Google SwiftShader')).toBe(true);
    expect(isSoftwareRenderer('llvmpipe (LLVM 15.0)')).toBe(true);
    expect(isSoftwareRenderer('Apple M2')).toBe(false);

    const cap = await probeGraphicsBackend({
      gpu: null,
      hasWebGL2: () => true,
      rendererName: 'Google SwiftShader',
    });
    expect(cap.backend).toBe('webgl2');
    expect(cap.softwareRenderer).toBe(true);
    expect(cap.recommendedQuality).toBe('low');
  });

  it('returns none when neither WebGPU nor WebGL2 is available', async () => {
    const cap = await probeGraphicsBackend({
      gpu: null,
      hasWebGL2: () => false,
    });
    expect(cap.backend).toBe('none');
    expect(cap.recommendedQuality).toBe('low');
  });
});

describe('FrameBudgetGovernor', () => {
  it('drops scale immediately after 4 consecutive crawl frames (>70ms)', () => {
    const gov = new FrameBudgetGovernor({ initialScale: 1 });
    expect(gov.recordFrame(0.08)).toBe(false);
    expect(gov.recordFrame(0.08)).toBe(false);
    expect(gov.recordFrame(0.08)).toBe(false);
    expect(gov.recordFrame(0.08)).toBe(true);
    expect(gov.scale).toBeCloseTo(0.55, 5);
  });

  it('sheds scale smoothly on sustained slow frames (>30ms)', () => {
    const gov = new FrameBudgetGovernor({ initialScale: 1 });
    let resized = false;
    for (let i = 0; i < 46; i += 1) {
      if (gov.recordFrame(0.04)) resized = true;
    }
    expect(resized).toBe(true);
    expect(gov.scale).toBeCloseTo(0.85, 5);
  });

  it('recovers scale gradually when frames stay fast (<19ms)', () => {
    const gov = new FrameBudgetGovernor({ initialScale: 0.7 });
    let resized = false;
    for (let i = 0; i < 965; i += 1) {
      if (gov.recordFrame(0.016)) {
        resized = true;
        break;
      }
    }
    expect(resized).toBe(true);
    expect(gov.scale).toBeCloseTo(0.85, 5);
  });

  it('respects lock() and computes rolling p50/p95 frame metrics', () => {
    const gov = new FrameBudgetGovernor({ initialScale: 1, windowSize: 20 });
    gov.lock(0.75);
    expect(gov.isLocked).toBe(true);
    for (let i = 0; i < 10; i += 1) {
      expect(gov.recordFrame(0.08)).toBe(false);
    }
    expect(gov.scale).toBe(0.75);
    expect(gov.recordFrame(Number.NaN)).toBe(false);
    expect(gov.recordFrame(-0.01)).toBe(false);

    const m = gov.metrics();
    expect(m.samples).toBe(10);
    expect(m.p50Ms).toBe(80);
    expect(m.p95Ms).toBe(80);
    expect(m.droppedFrames).toBe(10);
  });
});
