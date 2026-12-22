// 노을 슈트: fly every stage with the autopilot and write its times as par (src/lib/games/dusk-suit/par.json).
// Rerun after changing the city, the stages or the flight model:  npx tsx scripts/dusk-suit/solve.ts
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { autoFly } from '../../src/lib/games/dusk-suit/autopilot';
import { Run } from '../../src/lib/games/dusk-suit/run';
import { stages } from '../../src/lib/games/dusk-suit/stages';

const out: Record<string, number> = {};
let failed = 0;
for (const stage of stages()) {
  const run = autoFly(new Run({ ...stage, limit: 900 }), 900);
  const ok = run.status === 'cleared';
  if (!ok) failed += 1;
  out[stage.id] = Math.ceil(run.t);
  console.log(`${String(stage.index + 1).padStart(2)} ${stage.id.padEnd(16)} ${stage.kind.padEnd(7)} ${run.status.padEnd(8)} ${run.t.toFixed(1).padStart(6)}s hull ${run.flyer.hull.toFixed(0)} goals ${run.goal}/${stage.goals.length}`);
}
if (failed) { console.error(`${failed} stage(s) not cleared; par not written`); process.exit(1); }
writeFileSync(fileURLToPath(new URL('../../src/lib/games/dusk-suit/par.json', import.meta.url)), `${JSON.stringify(out, null, 2)}\n`);
console.log('par.json written');
