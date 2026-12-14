import {describe,it,expect} from 'vitest';
import {advanceLivingMaze as act,createLivingMaze,mazeTile, type MazeState} from './living-maze';
function walkY(s:MazeState,y:number){while(s.player.y!==y)s=act(s,s.player.y>y?'up':'down');return s;}
describe('living maze negotiations',()=>{
 it('allows every personality layout to escape through both negotiated doors',()=>{for(let seed=0;seed<6;seed++){let s=createLivingMaze(seed);for(let i=0;i<2;i++){const g=s.gates[i]!;s=walkY(s,g.y);s=act(s,'observe');expect(s.gates[i]!.known).toBe(true);if(g.need==='light')s=act(s,'offer');else s=act(act(s,'wait'),'wait');expect(s.gates[i]!.open).toBe(true);s=act(act(s,'right'),'right');}s=walkY(s,1);expect(s.phase).toBe('escaped');expect(s.light).toBe(2);expect(act(s,'call')).toBe(s);}});
 it('reveals a need without consuming time or light',()=>{let s=walkY(createLivingMaze(),3);const next=act(s,'observe');expect(next.turns).toBe(s.turns);expect(next.light).toBe(s.light);expect(next.gates[0]!.known).toBe(true);});
 it('blocks walls and closed gates without spending a turn',()=>{const s=createLivingMaze();expect(act(s,'right').player).toEqual(s.player);expect(act(s,'right').turns).toBe(0);expect(mazeTile(s,NaN,1)).toBe('wall');});
 it('requires consecutive quiet and resets patience after moving',()=>{let s=walkY(createLivingMaze(1),1);s=act(s,'wait');s=act(s,'down');s=act(s,'up');s=act(s,'wait');expect(s.gates[0]!.open).toBe(false);s=act(s,'wait');expect(s.gates[0]!.open).toBe(true);});
 it('rejects the wrong offering and cannot spend negative light',()=>{let s=walkY(createLivingMaze(1),1);s=act(act(s,'offer'),'offer');expect(s.light).toBe(0);expect(s.stress).toBe(4);expect(s.gates[0]!.open).toBe(false);expect(act(s,'offer').turns).toBe(s.turns);});
 it('noise recloses doors but never traps the player inside one',()=>{let s=walkY(createLivingMaze(),3);s=act(s,'offer');s=act(s,'right');s=act(s,'call');expect(s.gates[0]!.open).toBe(true);s=act(s,'right');s=act(s,'call');expect(s.gates[0]!.open).toBe(false);expect(s.phase).toBe('overwhelmed');expect(act(s,'wait')).toBe(s);});
 it('expires at the turn limit and normalizes invalid seeds',()=>{let s=createLivingMaze();for(let i=0;i<40;i++)s=act(s,'wait');expect(s.phase).toBe('expired');expect(createLivingMaze(Infinity)).toEqual(createLivingMaze());});
});

// ─── v2: the stage game ─────────────────────────────────────────────────────────────────────────────────────────
import { readFileSync } from 'node:fs';
import {
  LIVING_STAGE_COUNT, LIVING_STRESS_MAX, WET_SLATE, adjacentGates, applyLivingAction, canObserve, canOffer, canStep, gateOpen,
  livingDailyStage, livingScore, livingSolve, livingStage, livingStars, livingTile, replayLivingActions, startLivingRun, tideOpen,
  type LivingAction, type LivingStage,
} from './living-maze';

function play(stage: LivingStage, actions: readonly LivingAction[]) {
  let run = startLivingRun(stage);
  for (const a of actions) run = applyLivingAction(stage, run, a);
  return run;
}
const R: LivingAction = { t: 'm', d: 1 };
const D: LivingAction = { t: 'm', d: 2 };
const U: LivingAction = { t: 'm', d: 0 };
const L: LivingAction = { t: 'm', d: 3 };
const W: LivingAction = { t: 'w' };
const S: LivingAction = { t: 's' };

describe('living maze v2 rules', () => {
  it('builds 12 stages in three chapters whose par rises from chapter 1 to chapter 3', () => {
    const stages = Array.from({ length: LIVING_STAGE_COUNT }, (_, i) => livingStage(i + 1));
    expect(stages.map((s) => s.chapter)).toEqual([0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2]);
    for (const s of stages) {
      expect(s.rock).toHaveLength(7);
      expect(s.rock.every((r) => r.length === 7)).toBe(true);
      expect(s.limit).toBeGreaterThan(s.par);
      expect(livingTile(s, s.exit.x, s.exit.y)).toBe('exit');
    }
    const avg = (c: number) => stages.filter((s) => s.chapter === c).reduce((n, s) => n + s.par, 0) / 4;
    expect(avg(2)).toBeGreaterThan(avg(0));
    // Chapters bring in new temperaments.
    expect(new Set(stages.slice(0, 4).flatMap((s) => s.gates.map((g) => g.kind)))).toEqual(new Set(['moth', 'sleeper']));
    expect(stages.slice(4, 8).some((s) => s.gates.some((g) => g.kind === 'echo'))).toBe(true);
    expect(stages.slice(8).some((s) => s.gates.some((g) => g.kind === 'tide'))).toBe(true);
    expect(livingStage(0)).toBe(stages[0]);
    expect(livingStage(99)).toBe(stages[11]);
    expect(livingStage(Number.NaN)).toBe(stages[0]);
  });

  it('a Moth wall opens for 2 light; stage 1 is cleared by the shortest route', () => {
    const s = livingStage(1);
    let run = play(s, [R, R, D, D]);
    expect(adjacentGates(s, run)).toEqual([0]);
    expect(canObserve(s, run, 0)).toBe(true);
    const listened = applyLivingAction(s, run, { t: 'o', g: 0 });
    expect(listened.turns).toBe(run.turns);
    expect(listened.known[0]).toBe(true);
    expect(applyLivingAction(s, listened, { t: 'o', g: 0 })).toBe(listened);
    expect(canStep(s, listened, 1)).toBe(false);
    run = applyLivingAction(s, listened, { t: 'l', g: 0 });
    expect(run.light).toBe(0);
    expect(gateOpen(s, run, 0)).toBe(true);
    run = play(s, [...run.actions, R, R, U, U, R, R, D, D]);
    expect(run.phase).toBe('won');
    expect(run.turns).toBe(s.par);
    expect(livingStars(s, run)).toBe(3);
    expect(livingScore(s, run)).toBeGreaterThanOrEqual(100);
  });

  it('rock, the edge and shut walls block without spending a turn', () => {
    const s = livingStage(1);
    const run = startLivingRun(s);
    expect(applyLivingAction(s, run, U)).toBe(run);
    expect(applyLivingAction(s, run, L)).toBe(run);
    expect(applyLivingAction(s, run, D)).toBe(run);
    expect(applyLivingAction(s, run, { t: 'l', g: 0 })).toBe(run);
    expect(applyLivingAction(s, run, { t: 'o', g: 0 })).toBe(run);
    expect(applyLivingAction(s, run, { t: 'x' } as unknown as LivingAction)).toBe(run);
    expect(livingTile(s, -1, 0)).toBe('rock');
    expect(livingTile(s, 1.5, 2)).toBe('rock');
  });

  it('a Sleeper wall needs two quiet waits in a row beside it, and waiting calms', () => {
    const s = livingStage(2);
    let run = play(s, [R, R, R, R, D, D, L]);
    expect(adjacentGates(s, run)).toEqual([0]);
    run = applyLivingAction(s, run, W);
    expect(run.event.kind).toBe('hush');
    run = applyLivingAction(s, run, { t: 'o', g: 0 });
    expect(run.hush).toBe(1);
    run = applyLivingAction(s, run, W);
    expect(run.event.kind).toBe('open');
    expect(gateOpen(s, run, 0)).toBe(true);
    // A move between the waits breaks the quiet.
    let broken = play(s, [R, R, R, R, D, D, L, W, R, L, W]);
    expect(gateOpen(s, broken, 0)).toBe(false);
    broken = applyLivingAction(s, broken, W);
    expect(gateOpen(s, broken, 0)).toBe(true);
  });

  it('a refused offering costs light and 2 tension and loses a star', () => {
    const s = livingStage(2);
    // Stage 2 starts with no light: nothing to offer.
    const run = play(s, [R, R, R, R, D, D, L]);
    expect(canOffer(s, run, 0)).toBe(false);
    const rich: LivingStage = { ...s, key: 's2-rich', light: 4 };
    let r = play(rich, [R, R, R, R, D, D, L, { t: 'l', g: 0 }]);
    expect(r.event.kind).toBe('refuse');
    expect(r.stress).toBe(2);
    expect(r.light).toBe(2);
    expect(r.known[0]).toBe(true);
    r = play(rich, [...r.actions, W, W, L, L, L]);
    expect(r.phase).toBe('won');
    expect(livingStars(rich, r)).toBe(1);
  });

  it('a shout opens a neighbouring Echo wall, adds 3 tension and slams the other open walls', () => {
    const s = livingStage(6);
    let run = play(s, [R, { t: 'l', g: 0 }]);
    expect(gateOpen(s, run, 0)).toBe(true);
    run = play(s, [...run.actions, R, R, D, D, D, D, R, R, R, U, U, L]);
    expect(adjacentGates(s, run)).toContain(1);
    run = applyLivingAction(s, run, S);
    expect(run.event.opened).toEqual([1]);
    expect(run.event.slammed).toEqual([0]);
    expect(run.stress).toBe(3);
    expect(gateOpen(s, run, 0)).toBe(false);
    expect(gateOpen(s, run, 1)).toBe(true);
    // Two shouts in a row: 6 tension ends the expedition.
    const twice = applyLivingAction(s, run, S);
    expect(twice.phase).toBe('lost');
    expect(twice.event.kind).toBe('stress');
    expect(applyLivingAction(s, twice, W)).toBe(twice);
    expect(twice.stress).toBe(LIVING_STRESS_MAX);
  });

  it('a wall never closes on the player standing in it', () => {
    const s = livingStage(5);
    let run = play(s, [L, L, L, L, L, D, D, R, S, R]);
    expect(run.x).toBe(3);
    run = applyLivingAction(s, run, W);
    run = applyLivingAction(s, run, S);
    expect(gateOpen(s, run, 0)).toBe(true);
  });

  it('a Tide wall breathes two turns open and two shut, whatever you do', () => {
    const s = livingStage(9);
    const tide = s.gates[0]!;
    expect([0, 1, 2, 3, 4].map((n) => tideOpen(tide, n))).toEqual([true, true, false, false, true]);
    const shifted = s.gates[1]!;
    expect([0, 1, 2, 3].map((n) => tideOpen(shifted, n))).toEqual([false, false, true, true]);
  });

  it('glow-moss gives 2 light once', () => {
    const s6 = livingStage(6);
    let run = play(s6, [R, { t: 'l', g: 0 }, R, R, D, D, L, L, L, D, D, D, D, R, R, R]);
    expect(run.event.kind).toBe('moss');
    expect(run.light).toBe(2);
    run = play(s6, [...run.actions, L, R]);
    expect(run.light).toBe(2);
  });

  it('ends at the turn limit', () => {
    const s = livingStage(1);
    let run = startLivingRun(s);
    while (run.phase === 'playing') run = applyLivingAction(s, run, W);
    expect(run.turns).toBe(s.limit);
    expect(run.event.kind).toBe('time');
    expect(livingStars(s, run)).toBe(0);
    expect(livingScore(s, run)).toBe(0);
  });

  it('replays saved actions and refuses a save that does not fit', () => {
    const s = livingStage(3);
    const plan = livingSolve(s)!;
    const run = replayLivingActions(s, plan.slice(0, 6))!;
    expect(run.actions).toHaveLength(6);
    expect(replayLivingActions(s, [{ t: 'm', d: 0 }])).toBeNull();
    expect(replayLivingActions(s, [{ t: 'm', d: 9 }])).toBeNull();
    expect(replayLivingActions(s, ['x'])).toBeNull();
    expect(livingSolve(s, run)).toEqual(plan.slice(6));
  });

  it('builds a daily from a local date, the same for everyone', () => {
    expect(livingDailyStage('2026-13-01')).toBeNull();
    expect(livingDailyStage('20261214')).toBeNull();
    const a = livingDailyStage('2026-12-14')!;
    expect(a.key).toBe('d2026-12-14');
    expect(a.chapter).toBe(2);
    expect(livingDailyStage('2026-12-14')).toBe(a);
    expect(livingDailyStage('2026-12-15')!.rock.join('') + JSON.stringify(livingDailyStage('2026-12-15')!.gates)).not.toBe(a.rock.join('') + JSON.stringify(a.gates));
  });

  it('keeps the art direction equal to the --color-maze-* tokens', () => {
    const css = readFileSync('src/styles/global.css', 'utf8');
    for (const [name, hex] of Object.entries(WET_SLATE)) expect(css, name).toContain(`--color-maze-${name}: ${hex};`);
  });
});
