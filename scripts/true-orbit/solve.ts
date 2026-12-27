/**
 * Solves every flight mission of True Orbit and writes the plans to src/components/games/true-orbit/solved.json.
 * The game uses them when the helper is asked to finish a plan; the tests replay them.
 *   npx tsx scripts/true-orbit/solve.ts [ids]      (run again after changing missions.ts or the Rust core)
 */
import fs from 'node:fs';
import { headlessCore } from '../../src/components/games/true-orbit/core';
import { MISSIONS } from '../../src/components/games/true-orbit/missions';
import { blankBurns, openFlight, ordered, planFlight, tune, type Burn } from '../../src/components/games/true-orbit/sim';

const OUT = new URL('../../src/components/games/true-orbit/solved.json', import.meta.url);
const only = process.argv[2]?.split(',');
const solved: Record<string, Burn[]> = JSON.parse(fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '{}');
const core = await headlessCore(fs.readFileSync(new URL('../../public/games/true-orbit/core.wasm', import.meta.url)));

let seed = 7;
const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const tidy = (b: Burn[]) => b.map((q) => [Math.round(q[0]), ...q.slice(1).map((v) => Math.round(v * 100) / 100)] as Burn);

for (const m of MISSIONS) {
  if (m.kind !== 'flight' || (only && !only.includes(m.id))) continue;
  openFlight(core, m);
  let best = { burns: blankBurns(m), result: planFlight(core, m, blankBurns(m)) };
  // Look only among plans that could earn the fuel star.
  const lean = { ...m, burns: m.burns.map((d) => ({ ...d, fwd: d.fwd.map((v) => Math.max(-m.par, Math.min(m.par, v))) as [number, number] })) };
  for (const s of tune(core, lean, best.burns)) best = s;
  // Trim fuel while the goal still holds.
  let k = 0.2;
  for (let i = 0; best.result.met && i < 260; i++) {
    const burns = tidy(best.burns.map((q, j) => [
      q[0] + random() * k * (m.burns[j].t[1] - m.burns[j].t[0]),
      ...q.slice(1).map((v) => v * (1 - Math.max(0, random()) * k)),
    ] as Burn));
    const inside = burns.every((q, j) => q[0] >= m.burns[j].t[0] && q[0] <= m.burns[j].t[1]);
    const result = planFlight(core, m, burns);
    if (inside && ordered(burns) && result.met && result.dv < best.result.dv) best = { burns, result };
    else k = Math.max(0.0005, k * 0.97);
  }
  const burns = tidy(best.burns);
  const result = planFlight(core, m, burns);
  console.log(m.id.padEnd(10), result.met ? 'met ' : 'FAIL', `${result.dv.toFixed(1)} m/s (par ${m.par})`, JSON.stringify(burns));
  if (result.met) solved[m.id] = burns;
}
fs.writeFileSync(OUT, `${JSON.stringify(solved, null, 1)}\n`);
