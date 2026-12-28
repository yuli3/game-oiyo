#!/usr/bin/env node
/**
 * OIYO Engine v1.0 unified verification harness (`node scripts/engine-verify.mjs`).
 *
 * Applies:
 *   - Sokol 5-module contract presence check
 *   - Craft-Anything real-game wiring check (zero orphan engine parts)
 *   - Game-Anything automated unit + regression test run
 *   - REA explicit capability & non-goals summary
 */
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const REQUIRED_MODULES = [
  'src/lib/games/engine/index.ts',
  'src/lib/games/engine/sim-bridge.ts',
  'src/lib/games/engine/webgpu-particles.ts',
  'src/lib/games/engine/style-shaders.ts',
  'src/lib/games/engine/audio-bank.ts',
  'src/lib/games/gravity-atlas/backend.ts',
  'src/lib/games/gravity-atlas/frame-governor.ts',
  'src/lib/games/gravity-atlas/camera.ts',
  'src/lib/games/juice.ts',
];

const REAL_GAME_WIRING = [
  { file: 'src/lib/games/gravity-atlas/sim.ts', expect: "from '../engine/sim-bridge'" },
  { file: 'src/lib/games/gravity-atlas/sfx.ts', expect: "from '../engine/audio-bank'" },
  { file: 'src/lib/games/engine/webgpu-particles.ts', expect: "from './style-shaders'" },
  { file: 'src/components/games/gravity-atlas/scene.ts', expect: "from '../../../lib/games/engine/webgpu-particles'" },
  { file: 'src/components/games/gravity-atlas/scene.ts', expect: "from '../../../lib/games/gravity-atlas/frame-governor'" },
  { file: 'src/components/games/gravity-atlas/scene.ts', expect: "from '../../../lib/games/gravity-atlas/camera'" },
];

let failed = false;

console.log('=== 1. OIYO Engine v1.0 5-Module Contract ===');
for (const rel of REQUIRED_MODULES) {
  const ok = existsSync(path.join(ROOT, rel));
  console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${rel}`);
  if (!ok) failed = true;
}

console.log('=== 2. Craft-Anything Real-Game Wiring Check ===');
for (const rule of REAL_GAME_WIRING) {
  const full = path.join(ROOT, rule.file);
  const ok = existsSync(full) && readFileSync(full, 'utf8').includes(rule.expect);
  console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${rule.file} imports ${rule.expect}`);
  if (!ok) failed = true;
}

console.log('=== 3. Game-Anything Vitest Suite (Engine + Gravity Atlas) ===');
try {
  execFileSync('npx', ['vitest', 'run', 'src/lib/games/engine/', 'src/lib/games/gravity-atlas/'], {
    cwd: ROOT,
    stdio: 'inherit',
  });
} catch {
  failed = true;
}

console.log('=== 4. REA Capability & Scope Summary ===');
console.log('  Viewports: 375x812 (mobile) · 768x1024 (tablet) · 1280x800 (desktop)');
console.log('  Supported: Rust/C++ WASM linear memory, WebGPU->WebGL2 fallback, screen blend, 4 style shaders, AudioBank');
console.log('  Non-goals: 100GB photorealistic open-world, hardware ray tracing, copyrighted raw audio in public repo');

if (failed) {
  console.error('\nENGINE VERIFY FAILED');
  process.exit(1);
}
console.log('\nENGINE VERIFY PASSED');
