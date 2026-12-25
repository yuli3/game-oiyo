/**
 * Graphics backend negotiation for Gravity Atlas (2026 WebGPU-first / WebGL2 fallback ladder).
 *
 * Pure capability probe with no hard dependency on browser globals so it can be unit-tested
 * and called safely in SSR or headless environments.
 */

export type GraphicsBackend = 'webgpu' | 'webgl2' | 'none';
export type RecommendedQuality = 'high' | 'low';

export interface GraphicsCapability {
  backend: GraphicsBackend;
  webgpuAvailable: boolean;
  webgl2Available: boolean;
  softwareRenderer: boolean;
  rendererName: string;
  recommendedQuality: RecommendedQuality;
}

export interface GpuLike {
  requestAdapter(options?: { powerPreference?: 'high-performance' | 'low-power' }): Promise<unknown>;
}

export interface ProbeEnv {
  gpu?: GpuLike | null;
  hasWebGL2?: () => boolean;
  rendererName?: string;
}

const SOFTWARE_RENDERER_RE = /swiftshader|llvmpipe|software|basic render|microsoft basic/i;

export function isSoftwareRenderer(rendererName: string): boolean {
  return SOFTWARE_RENDERER_RE.test(rendererName);
}

/**
 * Probes WebGPU first (2026 primary path across Chrome, Edge, Safari macOS/iOS, Firefox),
 * then falls back to WebGL 2 for older hardware or restricted environments.
 */
export async function probeGraphicsBackend(env?: ProbeEnv): Promise<GraphicsCapability> {
  const rendererName = env?.rendererName ?? '';
  const softwareRenderer = isSoftwareRenderer(rendererName);

  const gpu = env && 'gpu' in env
    ? env.gpu
    : (typeof navigator !== 'undefined' ? (navigator as Navigator & { gpu?: GpuLike }).gpu ?? null : null);

  let webgpuAvailable = false;
  if (gpu && typeof gpu.requestAdapter === 'function') {
    try {
      const adapter = await gpu.requestAdapter({ powerPreference: 'high-performance' });
      webgpuAvailable = Boolean(adapter);
    } catch {
      webgpuAvailable = false;
    }
  }

  let webgl2Available = false;
  if (env?.hasWebGL2) {
    try {
      webgl2Available = Boolean(env.hasWebGL2());
    } catch {
      webgl2Available = false;
    }
  } else if (typeof document !== 'undefined') {
    try {
      const canvas = document.createElement('canvas');
      webgl2Available = Boolean(canvas.getContext('webgl2'));
    } catch {
      webgl2Available = false;
    }
  }

  const backend: GraphicsBackend = webgpuAvailable ? 'webgpu' : webgl2Available ? 'webgl2' : 'none';
  const recommendedQuality: RecommendedQuality = !softwareRenderer && backend !== 'none' ? 'high' : 'low';

  return {
    backend,
    webgpuAvailable,
    webgl2Available,
    softwareRenderer,
    rendererName,
    recommendedQuality,
  };
}
