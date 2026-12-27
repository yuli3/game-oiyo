// Picks the calls of the day for Swell Rescue and writes them to daily.json: eight weeks, each day another job than the day before,
// a typhoon on every seventh. Only runs the autopilot clears with a sound hull get in.
// Usage: npx tsx scripts/swell-rescue/daily.ts (one process per core). Rerun after changing the core or stages.ts.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { instantiateSim, S } from '../../src/lib/games/swell-rescue/sim';
import { dayStage, KINDS, setUp, stages, starHull, type Day } from '../../src/lib/games/swell-rescue/stages';

const COUNT = 56, WORKERS = 4;
const worker = process.argv.find((a) => a.startsWith('--worker='))?.slice(9);

if (worker === undefined) {
  const runs = await Promise.all(Array.from({ length: WORKERS }, (_, i) => new Promise<string>((done) => {
    const child = spawn('npx', ['tsx', fileURLToPath(import.meta.url), `--worker=${i}`], { stdio: ['ignore', 'pipe', 'inherit'] });
    let text = '';
    child.stdout.on('data', (d: Buffer) => { text += d.toString(); });
    child.on('close', () => done(text));
  })));
  const found = runs.join('').trim().split('\n').map((line) => JSON.parse(line) as { day: number; pick: Day }).sort((a, b) => a.day - b.day);
  if (found.length !== COUNT) throw new Error(`only ${found.length} of ${COUNT} days`);
  writeFileSync(new URL('../../src/lib/games/swell-rescue/daily.json', import.meta.url), `[\n${found.map((f) => `  ${JSON.stringify(f.pick)}`).join(',\n')}\n]\n`);
  console.log(`${COUNT} days written`);
  process.exit(0);
}

const sim = await instantiateSim(readFileSync(new URL('../../public/games/swell-rescue/sim.wasm', import.meta.url)));
for (let day = Number(worker); day < COUNT; day += WORKERS) {
  // Six jobs in turn, so a weekday asks for another one each week.
  const kind = KINDS[(day * 5) % KINDS.length];
  const sea = day % 7 === 6 ? 3 : (day * 2 + Math.floor(day / 5)) % 3;
  const base = stages().findIndex((s) => s.chapter === sea && s.kind === kind);
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const flipped = (day + attempt) % 2, seed = 1000 + day * 37 + attempt * 11;
    const stage = dayStage([base, flipped, seed, 120], '');
    setUp(sim, stage, true);
    let code = 0;
    for (let i = 0; i < 300 && !code; i += 1) code = sim.auto(60);
    const s = sim.state;
    if (code !== 1 || s[S.health] < starHull(stage) + 5 || s[S.ran] > 0) continue;
    console.log(JSON.stringify({ day, pick: [base, flipped, seed, Math.round(s[S.seconds] * 10) / 10] }));
    break;
  }
}
