// Fills reserve.json for Swell Rescue: calls the autopilot has already done, for when the player's own device has not
// finished trying a fresh one (src/lib/games/swell-rescue/scout.ts). One per job for each of the 30 levels of the endless
// watch, and four new layouts of each stage. Usage: npx tsx scripts/swell-rescue/reserve.ts (one process per core, about
// ten minutes). Rerun after changing the core, stages.ts or calls.ts.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { drawn, FULL_WATCH, kindOf, prove, type Wish } from '../../src/lib/games/swell-rescue/calls';
import { instantiateSim } from '../../src/lib/games/swell-rescue/sim';
import { DEFS, KINDS } from '../../src/lib/games/swell-rescue/stages';

const WORKERS = 4, LAYOUTS = 4;
const worker = process.argv.find((a) => a.startsWith('--worker='))?.slice(9);
const calls = FULL_WATCH * KINDS.length, all = calls + DEFS.length * LAYOUTS;

if (worker === undefined) {
  const runs = await Promise.all(Array.from({ length: WORKERS }, (_, i) => new Promise<string>((done) => {
    const child = spawn('npx', ['tsx', fileURLToPath(import.meta.url), `--worker=${i}`], { stdio: ['ignore', 'pipe', 'inherit'] });
    let text = '';
    child.stdout.on('data', (d: Buffer) => { text += d.toString(); });
    child.on('close', () => done(text));
  })));
  const found = new Map(runs.join('').trim().split('\n').map((line) => JSON.parse(line) as [number, number, number]).map(([at, seed, bot]) => [at, [seed, bot]]));
  if (found.size !== all) throw new Error(`only ${found.size} of ${all}`);
  const rows = (from: number, n: number, each: number) => Array.from({ length: n }, (_, i) => `    ${JSON.stringify(Array.from({ length: each }, (_, j) => found.get(from + i * each + j)))}`).join(',\n');
  writeFileSync(new URL('../../src/lib/games/swell-rescue/reserve.json', import.meta.url), `{\n  "calls": [\n${rows(0, FULL_WATCH, KINDS.length)}\n  ],\n  "stages": [\n${rows(calls, DEFS.length, LAYOUTS)}\n  ]\n}\n`);
  console.log(`${all} written`);
  process.exit(0);
}

const sim = await instantiateSim(readFileSync(new URL('../../public/games/swell-rescue/sim.wasm', import.meta.url)));
for (let at = Number(worker); at < all; at += WORKERS) {
  const kind = at < calls ? KINDS[at % KINDS.length] : null;
  const wish: Wish = kind ? { level: 1 + Math.floor(at / KINDS.length), not: [] } : { stage: Math.floor((at - calls) / LAYOUTS) };
  for (let seed = at * 1009 + 7; ; seed += 1) {
    if (kind && kindOf(seed) !== kind) continue;
    const trial = prove(sim, drawn(wish, seed));
    let step = trial.next();
    while (!step.done) step = trial.next();
    if (step.value === null) continue;
    console.log(JSON.stringify([at, seed, step.value]));
    break;
  }
}
