import {describe,it,expect} from 'vitest';
import {createRumorNetwork,transmitRumor,correctRumor,rumorScore,rumorEffects,RUMOR_LINKS,type RumorState} from './rumor-network';
describe('rumor network',()=>{
 it('preserves originals and refuses jumps',()=>{const s=createRumorNetwork(0);expect(transmitRumor(s,7)).toBe(s);expect(transmitRumor(s,NaN)).toBe(s);const n=transmitRumor(s,1);expect(n.message[0]).toBe(1);expect(s.message).toEqual([0,0,0]);});
 it('requires the whole message to survive at the destination',()=>{let s=createRumorNetwork(0);for(const n of [1,4,7])s=transmitRumor(s,n);expect(s.phase).toBe('lost');expect(correctRumor(s,0)).toBe(s);expect(rumorScore(s)).toBe(0);});
 it('limits corrections and does not charge for unchanged fields',()=>{let s=transmitRumor(createRumorNetwork(0),1);expect(correctRumor(s,1)).toBe(s);s=correctRumor(s,0);s=transmitRumor(s,4);s=correctRumor(s,2);expect(s.corrections).toBe(0);expect(correctRumor(s,-1)).toBe(s);s=transmitRumor(s,7);expect(s.phase).toBe('won');expect(rumorScore(s)).toBe(65);expect(transmitRumor(s,0)).toBe(s);});
 it('offers a winning route for every rule rotation',()=>{for(let seed=0;seed<30;seed++){const queue:RumorState[]=[createRumorNetwork(seed)],seen=new Set<string>();let won=false;while(queue.length){const s=queue.shift()!;const key=JSON.stringify([s.node,s.message,s.corrections]);if(seen.has(key))continue;seen.add(key);if(s.phase==='won'){won=true;break;}if(s.phase!=='playing')continue;for(const n of RUMOR_LINKS[s.node]!)queue.push(transmitRumor(s,n));for(let f=0;f<3;f++)queue.push(correctRumor(s,f));}expect(won,`seed ${seed}`).toBe(true);}});
 it('is deterministic and normalizes invalid seeds',()=>{expect(rumorEffects(42)).toEqual(rumorEffects(42));expect(createRumorNetwork(NaN)).toEqual(createRumorNetwork(0));});
});

// ─── v2 stage game (2026-12-08) ───────────────────────────────────────────────────────────────────────────────────
import { readFileSync } from 'node:fs';
import {
  LANTERN_NIGHT, RUMOR_RECIPES, RUMOR_STAGE_COUNT, applyPersona, applyRumorAction, checkRumor,
  replayRumorActions, rumorChoices, rumorDailyStage, rumorLuck, rumorNodePoint, rumorRouteChecks, rumorRouteOdds,
  rumorRunScore, rumorSolve, rumorStage, rumorStars, sendRumor, startRumorRun, type RumorAction, type RumorRun, type RumorStage,
} from './rumor-network';

function playPlan(stage: RumorStage, plan: readonly RumorAction[]): RumorRun {
  let run = startRumorRun(stage);
  for (const a of plan) {
    const next = applyRumorAction(stage, run, a);
    expect(next, `${stage.key} legal ${JSON.stringify(a)}`).not.toBe(run);
    run = next;
  }
  return run;
}

describe('rumor network stages', () => {
  const stages = Array.from({ length: RUMOR_STAGE_COUNT }, (_, i) => rumorStage(i + 1));

  it('applies each habit to the right fact, and two Dreamers cancel out', () => {
    expect(applyPersona('boaster', [0, 0, 0])).toEqual([1, 0, 0]);
    expect(applyPersona('boaster', [2, 0, 0])).toEqual([2, 0, 0]);
    expect(applyPersona('hurrier', [0, 0, 0])).toEqual([0, 0, 1]);
    expect(applyPersona('dreamer', applyPersona('dreamer', [0, 0, 0]))).toEqual([0, 0, 0]);
    expect(applyPersona('gossip', [0, 0, 0])).toEqual([1, 1, 0]);
    expect(applyPersona('editor', [2, 1, 1])).toEqual([0, 1, 1]);
    expect(applyPersona('guide', [2, 1, 1])).toEqual([2, 1, 0]);
    expect(applyPersona('relay', [2, 1, 1])).toEqual([2, 1, 1]);
  });

  it('generates every stage the same way each time, on its recipe', () => {
    stages.forEach((s, i) => {
      const r = RUMOR_RECIPES[i]!;
      expect(rumorStage(i + 1)).toBe(s);
      expect(s.key).toBe(`s${i + 1}`);
      expect(s.chapter).toBe(Math.floor(i / 5));
      expect(s.layers.length, s.key).toBe(r.inner + 2);
      expect(s.par, s.key).toBeGreaterThanOrEqual(r.par[0]);
      expect(s.par, s.key).toBeLessThanOrEqual(r.par[1]);
      expect(s.checks, s.key).toBe(s.par + r.slack);
      expect(rumorLuck(s), s.key).toBeLessThanOrEqual(r.luck);
      expect(rumorRouteOdds(s, s.checks), s.key).toBeLessThanOrEqual(r.odds);
    });
    // The curve: the last chapter is bigger than the first.
    expect(stages[14]!.personas.length).toBeGreaterThan(stages[0]!.personas.length + 5);
  });

  it('every person can be reached and passes the notice on', () => {
    for (const s of stages) {
      const last = s.personas.length - 1;
      const seen = new Set([0]);
      for (let n = 0; n < last; n += 1) {
        expect(s.links[n]!.length, `${s.key} node ${n}`).toBeGreaterThan(0);
        if (seen.has(n)) s.links[n]!.forEach((m) => seen.add(m));
      }
      expect(seen.size, s.key).toBe(s.personas.length);
      expect(s.personas[0]).toBe('source');
      expect(s.personas[last]).toBe('target');
    }
  });



  it('the per-route check count agrees with the search', () => {
    for (const s of stages) {
      const plan = rumorSolve(s)!;
      const path = [0, ...plan.filter((a): a is { t: 's'; n: number } => a.t === 's').map((a) => a.n)];
      expect(rumorRouteChecks(s, path), s.key).toBe(s.par);
    }
  });

  it('refuses illegal moves and checks without changing the run', () => {
    const s = stages[5]!; // chapter 2: notice boards only on some people
    const run = startRumorRun(s);
    expect(sendRumor(s, run, s.personas.length - 1)).toBe(run);
    expect(sendRumor(s, run, -1)).toBe(run);
    expect(checkRumor(s, run, 0)).toBe(run); // nothing bent yet
    const noBoard = s.links[0]!.find((n) => !s.boards[n] && personaChanges(s, n));
    if (noBoard !== undefined) {
      const moved = sendRumor(s, run, noBoard);
      const bent = moved.message.findIndex((v) => v !== 0);
      expect(checkRumor(s, moved, bent)).toBe(moved);
    }
    expect(sendRumor(stages[0]!, run, 1)).toBe(run); // a run of another stage
  });

  it('spends a check, logs it, and stops at the crier', () => {
    const s = stages[0]!;
    const plan = rumorSolve(s)!;
    const run = playPlan(s, plan);
    expect(run.checksLeft).toBe(s.checks - s.par);
    expect(run.log.filter((e) => e.kind === 'check')).toHaveLength(s.par);
    expect(rumorChoices(s, run)).toEqual([]);
    expect(rumorSolve(s, run)).toEqual([]);
  });

  it('a bent arrival is lost and scores nothing', () => {
    const s = stages[0]!;
    let run = startRumorRun(s);
    while (run.phase === 'playing') {
      const bend = rumorChoices(s, run).find((n) => s.personas[n] !== 'relay') ?? rumorChoices(s, run)[0]!;
      run = sendRumor(s, run, bend);
    }
    expect(run.phase).toBe('lost');
    expect(rumorStars(s, run)).toBe(0);
    expect(rumorRunScore(s, run)).toBe(0);
    expect(rumorSolve(s, run)).toBeNull();
  });

  it('replays saved actions and rejects ones that do not fit', () => {
    const s = stages[3]!;
    const plan = rumorSolve(s)!;
    expect(replayRumorActions(s, plan.slice(0, 2))).toEqual(playPlan(s, plan.slice(0, 2)));
    expect(replayRumorActions(s, [{ t: 's', n: 99 }])).toBeNull();
    expect(replayRumorActions(s, [{ t: 'x' }])).toBeNull();
    expect(replayRumorActions(s, [])).toEqual(startRumorRun(s));
  });


  it('places people row by row inside the board', () => {
    for (const s of stages) {
      expect(rumorNodePoint(s, 0)).toEqual({ x: 0.5, y: 0.5 / s.layers.length });
      for (let n = 0; n < s.personas.length; n += 1) {
        const p = rumorNodePoint(s, n);
        expect(p.x).toBeGreaterThan(0);
        expect(p.x).toBeLessThan(1);
      }
    }
  });

  it('keeps the lantern-night palette equal to the theme tokens', () => {
    const css = readFileSync('src/styles/global.css', 'utf8');
    for (const [name, hex] of Object.entries(LANTERN_NIGHT)) expect(css, name).toContain(`--color-rumor-${name}: ${hex};`);
  });
});

function personaChanges(s: RumorStage, n: number): boolean {
  return applyPersona(s.personas[n]!, [0, 0, 0]).some((v) => v !== 0);
}
