// Runs the autopilot through every Swell Rescue stage and writes its times to par.json (one process per sea).
// Usage: npx tsx scripts/swell-rescue/solve.ts [--check] [stage ids]. Rerun after changing the core or stages.ts.
// --check keeps the cold and the clock on, as in play, and writes nothing.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { instantiateSim, S } from '../../src/lib/games/swell-rescue/sim';
import { SEAS, setUp, stages } from '../../src/lib/games/swell-rescue/stages';

const PAR = new URL('../../src/lib/games/swell-rescue/par.json', import.meta.url);
const args = process.argv.slice(2);
const check = args.includes('--check');
const chapter = args.find((a) => a.startsWith('--sea='))?.slice(6);
const only = args.filter((a) => !a.startsWith('--'));

if (chapter === undefined) {
  const runs = await Promise.all(SEAS.map((_, i) => new Promise<string>((done) => {
    const child = spawn('npx', ['tsx', fileURLToPath(import.meta.url), ...args, `--sea=${i}`], { stdio: ['ignore', 'pipe', 'inherit'] });
    let text = '';
    child.stdout.on('data', (d: Buffer) => { text += d.toString(); });
    child.on('close', () => done(text));
  })));
  const text = runs.join('');
  console.log(text.trim());
  const out: Record<string, number> = JSON.parse(readFileSync(PAR, 'utf8'));
  for (const m of text.matchAll(/^ok +(\S+) +(\S+)s/gm)) out[m[1]] = Number(m[2]);
  if (!check) writeFileSync(PAR, `${JSON.stringify(Object.fromEntries(stages().filter((s) => s.id in out).map((s) => [s.id, out[s.id]])), null, 2)}\n`);
  process.exit(/^FAIL/m.test(text) ? 1 : 0);
}

const sim = await instantiateSim(readFileSync(new URL('../../public/games/swell-rescue/sim.wasm', import.meta.url)));
for (const stage of stages()) {
  if (stage.chapter !== Number(chapter) || (only.length && !only.includes(stage.id))) continue;
  setUp(sim, stage, !check);
  const hs = sim.significant();
  let code: 0 | 1 | 2 = 0;
  const log: string[] = [];
  for (let i = 0; i < 360 && code === 0; i += 1) {
    code = sim.auto(60);
    for (const e of sim.events()) if (e.type !== 'slam' || e.value > 6.6) log.push(`${e.type}${e.type === 'slam' || e.type === 'bump' ? e.value.toFixed(1) : ''}`);
  }
  const s = sim.state;
  console.log(`${code === 1 ? 'ok  ' : 'FAIL'} ${stage.id.padEnd(18)} ${s[S.seconds].toFixed(1)}s hull ${s[S.health].toFixed(0)} Hs ${hs.toFixed(1)} at ${s[S.pos].toFixed(0)},${s[S.pos + 2].toFixed(0)} :: ${log.join(' ')}`);
}
