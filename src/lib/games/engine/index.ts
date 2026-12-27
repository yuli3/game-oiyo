/**
 * OIYO Engine v1.0 — Unified 5-module contract for custom WASM + WebGPU/WebGL2 games.
 *
 * 1. sim-bridge   : WasmMemoryViews (zero-copy Rust/C++ WASM linear memory views)
 * 2. gfx          : createParticlePass (WebGPU -> WebGL2 fallback), STYLE_SHADERS (4 presets),
 *                   probeGraphicsBackend, isSoftwareRenderer, FrameBudgetGovernor
 * 3. camera       : OrbitalCameraRig
 * 4. audio        : AudioBank (sample bank + procedural fallback + BGM ducking)
 * 5. feel         : JUICE, createShake (re-exported from ../juice — zero duplication)
 */

export { WasmMemoryViews, type MemoryLike } from './sim-bridge';
export {
  PARTICLE_GLSL_FRAG,
  PARTICLE_GLSL_VERT,
  PARTICLE_STRIDE_FLOATS,
  PARTICLE_WGSL,
  UNIFORM_BYTES,
  UNIFORM_FLOATS,
  WebGl2ParticlePass,
  WebGpuParticlePass,
  createParticlePass,
  packParticleUniforms,
  type ParticleBackend,
  type ParticleCanvasLike,
  type ParticlePass,
} from './webgpu-particles';
export { STYLE_SHADERS, getStyleShader, type StyleShaderId, type StyleShaderPreset } from './style-shaders';
export { AudioBank, type AudioContextLike, type PlaySfxOptions } from './audio-bank';
export { loadGlbMeshes, parseGlb, type GlbPrimitiveMesh } from './glb-loader';
export {
  buildBoxMesh,
  buildDiscMesh,
  buildTabletopStageMesh,
  enableAnisotropy,
  invertMat4,
  lookAtMat4,
  mergeMeshes,
  multiplyMat4,
  orthoMat4,
  perspectiveMat4,
  revolveProfile,
  type MeshData,
} from './pbr-3d';

// Existing tested modules unified under the v1.0 engine contract.
export {
  isSoftwareRenderer,
  probeGraphicsBackend,
  type GraphicsBackend,
  type GraphicsCapability,
  type RecommendedQuality,
} from '../gravity-atlas/backend';
export {
  FrameBudgetGovernor,
  type FrameBudgetMetrics,
  type FrameGovernorOptions,
} from '../gravity-atlas/frame-governor';
export {
  OrbitalCameraRig,
  type OrbitPose,
  type OrbitalCameraOptions,
  type OrbitalCameraPose,
  type OrbitalCameraState,
} from '../gravity-atlas/camera';
export { JUICE, createShake, type Shake } from '../juice';
