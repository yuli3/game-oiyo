/**
 * Built-in stylized shader presets for OIYO Engine v1.0 (WGSL + GLSL ES 3.00).
 *
 * Instead of chasing 100GB photorealistic assets, OIYO web games lean on four cohesive
 * stylized directions: ink-wash, cel-toon, neon-bloom, and deep-space. Every preset
 * enforces soft luminance clamping so highlights stay rich and legible on mobile screens.
 */

export type StyleShaderId = 'ink-wash' | 'cel-toon' | 'neon-bloom' | 'deep-space';

export interface StyleShaderPreset {
  readonly id: StyleShaderId;
  readonly label: string;
  readonly wgslFragment: string;
  readonly glsl300Fragment: string;
}

/** Shared deep-space particle palette consumed by webgpu-particles.ts and STYLE_SHADERS['deep-space']. */
export const DEEP_SPACE_PALETTE = {
  cold: [0.98, 0.52, 0.28] as const,
  hot: [0.62, 0.84, 1.0] as const,
  falloffPower: 2.2,
  energyCap: 0.34,
} as const;

export const STYLE_SHADERS: Record<StyleShaderId, StyleShaderPreset> = {
  'ink-wash': {
    id: 'ink-wash',
    label: '먹그림 (Ink Wash)',
    wgslFragment: /* wgsl */ `
@fragment
fn fs_ink(
  @location(0) uv : vec2<f32>,
  @location(1) ndotl : f32,
  @location(2) rim : f32
) -> @location(0) vec4<f32> {
  let paper = vec3<f32>(0.95, 0.92, 0.86);
  let ink = vec3<f32>(0.11, 0.12, 0.14);
  let band = smoothstep(0.18, 0.24, ndotl) * 0.55 + smoothstep(0.58, 0.66, ndotl) * 0.45;
  let edge = smoothstep(0.55, 0.85, rim);
  let grain = fract(sin(dot(uv * 128.0, vec2<f32>(12.9898, 78.233))) * 43758.5453) * 0.04;
  let tone = clamp(band - edge * 0.65 - grain, 0.0, 1.0);
  return vec4<f32>(mix(ink, paper, tone), 1.0);
}
`,
    glsl300Fragment: /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
in float vNdotL;
in float vRim;
out vec4 outColor;
void main() {
  vec3 paper = vec3(0.95, 0.92, 0.86);
  vec3 ink = vec3(0.11, 0.12, 0.14);
  float band = smoothstep(0.18, 0.24, vNdotL) * 0.55 + smoothstep(0.58, 0.66, vNdotL) * 0.45;
  float edge = smoothstep(0.55, 0.85, vRim);
  float grain = fract(sin(dot(vUv * 128.0, vec2(12.9898, 78.233))) * 43758.5453) * 0.04;
  float tone = clamp(band - edge * 0.65 - grain, 0.0, 1.0);
  outColor = vec4(mix(ink, paper, tone), 1.0);
}
`,
  },
  'cel-toon': {
    id: 'cel-toon',
    label: '셀 셰이딩 (Cel Toon)',
    wgslFragment: /* wgsl */ `
@fragment
fn fs_cel(
  @location(0) baseColor : vec3<f32>,
  @location(1) ndotl : f32,
  @location(2) rim : f32
) -> @location(0) vec4<f32> {
  let step1 = select(0.45, 0.78, ndotl > 0.25);
  let shade = select(step1, 1.0, ndotl > 0.68);
  let rimGlow = smoothstep(0.7, 0.92, rim) * 0.22;
  let col = min(baseColor * shade + vec3<f32>(rimGlow), vec3<f32>(0.96));
  return vec4<f32>(col, 1.0);
}
`,
    glsl300Fragment: /* glsl */ `#version 300 es
precision highp float;
in vec3 vBaseColor;
in float vNdotL;
in float vRim;
out vec4 outColor;
void main() {
  float shade = vNdotL > 0.68 ? 1.0 : (vNdotL > 0.25 ? 0.78 : 0.45);
  float rimGlow = smoothstep(0.7, 0.92, vRim) * 0.22;
  vec3 col = min(vBaseColor * shade + vec3(rimGlow), vec3(0.96));
  outColor = vec4(col, 1.0);
}
`,
  },
  'neon-bloom': {
    id: 'neon-bloom',
    label: '네온 블룸 (Neon Bloom)',
    wgslFragment: /* wgsl */ `
@fragment
fn fs_neon(
  @location(0) uv : vec2<f32>,
  @location(1) accent : vec3<f32>
) -> @location(0) vec4<f32> {
  let d = length(uv * 2.0 - 1.0);
  let core = exp(-d * d * 5.0);
  let halo = exp(-d * d * 1.4) * 0.45;
  let col = accent * (core * 0.75 + halo);
  // Soft Reinhard compression prevents clipping to harsh white.
  let mapped = col / (vec3<f32>(1.0) + col);
  return vec4<f32>(mapped, clamp(core + halo, 0.0, 0.92));
}
`,
    glsl300Fragment: /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
in vec3 vAccent;
out vec4 outColor;
void main() {
  float d = length(vUv * 2.0 - 1.0);
  float core = exp(-d * d * 5.0);
  float halo = exp(-d * d * 1.4) * 0.45;
  vec3 col = vAccent * (core * 0.75 + halo);
  vec3 mapped = col / (vec3(1.0) + col);
  outColor = vec4(mapped, clamp(core + halo, 0.0, 0.92));
}
`,
  },
  'deep-space': {
    id: 'deep-space',
    label: '심우주 (Deep Space)',
    wgslFragment: /* wgsl */ `
@fragment
fn fs_space(
  @location(0) uv : vec2<f32>,
  @location(1) heat : f32
) -> @location(0) vec4<f32> {
  let r2 = dot(uv * 2.0 - 1.0, uv * 2.0 - 1.0);
  if (r2 > 1.0) { discard; }
  let falloff = pow(1.0 - r2, 2.2) * 0.34;
  let col = mix(vec3<f32>(0.98, 0.52, 0.28), vec3<f32>(0.62, 0.84, 1.0), clamp(heat, 0.0, 1.0));
  return vec4<f32>(col * falloff, falloff);
}
`,
    glsl300Fragment: /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
in float vHeat;
out vec4 outColor;
void main() {
  vec2 c = vUv * 2.0 - 1.0;
  float r2 = dot(c, c);
  if (r2 > 1.0) discard;
  float falloff = pow(1.0 - r2, 2.2) * 0.34;
  vec3 col = mix(vec3(0.98, 0.52, 0.28), vec3(0.62, 0.84, 1.0), clamp(vHeat, 0.0, 1.0));
  outColor = vec4(col * falloff, falloff);
}
`,
  },
};

export function getStyleShader(id: StyleShaderId): StyleShaderPreset {
  return STYLE_SHADERS[id];
}
