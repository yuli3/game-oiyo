import {describe,it,expect} from 'vitest';
import {createEchoShift,advanceEchoShift,echoWall,echoVisible,ECHO_MAX_TURNS,type EchoState,type EchoAction} from './echo-shift';
const run=(s:EchoState,action:EchoAction,n:number)=>{for(let i=0;i<n;i++)s=advanceEchoShift(s,action);return s;};
describe('echo shift',()=>{
 it('uses distinct reveal and detection ranges',()=>{const s=createEchoShift(0),soft=advanceEchoShift(s,'soft'),loud=advanceEchoShift(s,'loud');expect(soft.alert).toBe(0);expect(loud.alert).toBe(7);expect(soft.reveal.length).toBeLessThan(loud.reveal.length);expect(echoVisible(loud,{x:9,y:1})).toBe(true);expect(echoVisible(soft,{x:9,y:1})).toBe(false);});
 it('forgets remote geometry after the pulse expires',()=>{let s=advanceEchoShift(createEchoShift(0),'soft');expect(echoVisible(s,{x:1,y:4})).toBe(true);s=run(s,'wait',3);expect(echoVisible(s,{x:1,y:4})).toBe(false);});
 it('blocks walls while still spending a turn',()=>{const s=advanceEchoShift(createEchoShift(0),'left');expect(s.player).toEqual({x:1,y:7});expect(s.turn).toBe(1);expect(echoWall({x:NaN,y:1})).toBe(true);});
 it('can recover the relic and return for every patrol phase',()=>{for(let seed=0;seed<6;seed++){let s=advanceEchoShift(createEchoShift(seed),'soft');s=run(s,'right',8);s=run(s,'up',6);expect(s.carrying).toBe(true);s=run(s,'down',6);expect(s.phase,`seed ${seed}`).toBe('escaped');expect(advanceEchoShift(s,'loud')).toBe(s);}});
 it('makes repeated loud pulses dangerous',()=>{const s=run(createEchoShift(0),'loud',20);expect(s.phase).toBe('caught');});
 it('cannot walk through the hunter during a position swap',()=>{const s:EchoState={...createEchoShift(0),player:{x:5,y:5},hunter:{x:6,y:5},heard:{x:5,y:5},alert:3};expect(advanceEchoShift(s,'right').phase).toBe('caught');});
 it('ends idle runs and normalizes invalid seeds',()=>{expect(run(createEchoShift(0),'wait',ECHO_MAX_TURNS).phase).toBe('expired');expect(createEchoShift(NaN)).toEqual(createEchoShift(0));});
});

// ─── v2: the stage game ──────────────────────────────────────────────────────────────────────────────────────────
import { readFileSync } from 'node:fs';
import {
  ECHO_RECIPES, ECHO_STAGE_COUNT, SONAR_VAULT, TILE_GLASS, TILE_WALL, advanceEcho, echoMoveToward, echoPatrolCell, echoSees,
  echoSolve, echoStage, echoStars, replayEcho, startEchoRun, type EchoFloor, type EchoMove,
} from './echo-shift';

/** A hand-made 7×5 floor: start bottom-left, relic top-right, exit bottom-right, one hunter pacing the middle row. */
function tiny(over: Partial<EchoFloor> = {}): EchoFloor {
  const w = 7;
  const h = 5;
  const tiles = Array.from({ length: w * h }, (_, i) => (i % w === 0 || i < w || i % w === w - 1 || i >= w * (h - 1) ? TILE_WALL : 0));
  return { key: 't', chapter: 0, w, h, tiles, start: 3 * w + 1, relic: w + 5, exit: 3 * w + 5, hunters: [{ route: [2 * w + 2, 2 * w + 3, 2 * w + 4, 2 * w + 3], phase: 0 }], limit: 30, par: 12, best: 8, ...over };
}

describe('echo shift v2 rules', () => {
  it('feels only the four tiles around you until a pulse lights more', () => {
    const f = tiny({ hunters: [{ route: [11, 12], phase: 0 }] });
    const run = startEchoRun(f);
    expect(echoSees(f, run, f.start + 1)).toBe(true);
    expect(echoSees(f, run, f.start + 2)).toBe(false);
    const soft = advanceEcho(f, run, 's');
    expect(echoSees(f, soft, f.start + 3)).toBe(true);
    expect(echoSees(f, soft, f.relic)).toBe(false);
    const loud = advanceEcho(f, run, 'L');
    expect(echoSees(f, loud, f.relic)).toBe(true);
    expect(loud.pulses).toBe(1);
    // A soft pulse lights for two more turns, then the floor goes dark again; the afterimage remembers when.
    let later = soft;
    for (let i = 0; i < 3; i += 1) later = advanceEcho(f, later, 'w');
    expect(echoSees(f, later, f.start + 3)).toBe(false);
    expect(later.seen[f.start + 3]).toBe(3);
  });

  it('a soft pulse is heard within three steps, a loud one everywhere, and hunters walk to the sound', () => {
    const far = tiny({ hunters: [{ route: [11, 12], phase: 0 }] });
    const quiet = advanceEcho(far, startEchoRun(far), 's');
    expect(quiet.heard).toBe(0);
    expect(quiet.echo).not.toBeNull();
    const loud = advanceEcho(far, startEchoRun(far), 'L');
    expect(loud.heard).toBe(1);
    expect(loud.hunters[0]!.target).toBe(far.start);
    expect(loud.last.alerted).toBe(1);
    const near = tiny();
    expect(advanceEcho(near, startEchoRun(near), 's').heard).toBe(1);
  });

  it('patrols keep to their schedule while nothing is heard', () => {
    const f = tiny();
    let run = startEchoRun(f);
    for (let t = 1; t <= 6; t += 1) {
      run = advanceEcho(f, run, 'w');
      expect(run.hunters[0]!.pos).toBe(echoPatrolCell(f.hunters[0]!, t));
    }
  });

  it('glass cracks under your feet: heard within four steps, with no light', () => {
    const f = tiny();
    const tiles = [...f.tiles];
    tiles[f.start + 1] = TILE_GLASS;
    const g = { ...f, tiles };
    const run = advanceEcho(g, startEchoRun(g), 'r');
    expect(run.last.noise).toBe('glass');
    expect(run.heard).toBe(1);
    expect(run.pulses).toBe(0);
    expect(run.lit).toEqual([]);
  });

  it('bumps walls without moving, takes the relic, escapes, and scores stars', () => {
    const f = tiny({ hunters: [{ route: [8, 9], phase: 0 }] });
    const bumped = advanceEcho(f, startEchoRun(f), 'l');
    expect(bumped.player).toBe(f.start);
    expect(bumped.last.bumped).toBe(true);
    expect(bumped.turn).toBe(1);
    const plan: EchoMove[] = ['r', 'r', 'r', 'r', 'u', 'u', 'd', 'd'];
    const run = replayEcho(f, plan.join(''))!;
    expect(run.carrying).toBe(true);
    expect(run.phase).toBe('escaped');
    expect(echoStars(f, run)).toBe(3);
    expect(advanceEcho(f, run, 'u')).toBe(run);
    expect(echoStars(f, { ...run, heard: 1 })).toBe(2);
    expect(echoStars(f, { ...run, heard: 1, turn: 99 })).toBe(1);
    expect(echoStars(f, { ...run, phase: 'caught' })).toBe(0);
  });

  it('walking into a hunter, or a hunter walking into you, ends the run; so does the turn limit', () => {
    const f = tiny({ hunters: [{ route: [3 * 7 + 2], phase: 0 }] });
    expect(advanceEcho(f, startEchoRun(f), 'r').phase).toBe('caught');
    const g = tiny({ hunters: [{ route: [2 * 7 + 1, 3 * 7 + 1], phase: 0 }] });
    expect(advanceEcho(g, startEchoRun(g), 'w').phase).toBe('caught');
    const h = tiny({ limit: 3, hunters: [{ route: [8], phase: 0 }] });
    expect(replayEcho(h, 'www')!.phase).toBe('expired');
  });

  it('rejects bad moves and saves that do not fit', () => {
    const f = tiny();
    const run = startEchoRun(f);
    expect(advanceEcho(f, run, 'x' as EchoMove)).toBe(run);
    expect(replayEcho(f, 'rrq')).toBeNull();
    expect(replayEcho(f, 42)).toBeNull();
    expect(replayEcho(f, 'w'.repeat(31))).toBeNull();
    expect(replayEcho(tiny({ limit: 2, hunters: [{ route: [8], phase: 0 }] }), 'www')).toBeNull();
  });

  it('a tap steps one tile toward it, the longer way first', () => {
    const f = tiny();
    expect(echoMoveToward(f, f.start, f.relic)).toBe('r');
    expect(echoMoveToward(f, f.start, f.start - 14)).toBe('u');
    expect(echoMoveToward(f, f.start, f.start)).toBeNull();
  });

  it('builds 15 floors on a curve: bigger, more hunters, glass in chapter 3, and each is the same every time', () => {
    expect(ECHO_RECIPES).toHaveLength(ECHO_STAGE_COUNT);
    let prevArea = 0;
    for (let i = 1; i <= ECHO_STAGE_COUNT; i += 1) {
      const f = echoStage(i);
      expect(echoStage(i)).toBe(f);
      expect(f.chapter).toBe(Math.floor((i - 1) / 5));
      expect(f.hunters.length).toBe(ECHO_RECIPES[i - 1]!.hunters);
      expect(f.tiles.includes(TILE_GLASS)).toBe(f.chapter === 2);
      expect(f.best).toBeLessThan(f.par);
      expect(f.par).toBeLessThan(f.limit);
      expect(echoSolve(f)).not.toBeNull();
      if (i % 5 === 1) expect(f.w * f.h).toBeGreaterThanOrEqual(prevArea);
      if (i % 5 === 1) prevArea = f.w * f.h;
    }
    expect(echoStage(99).key).toBe('s15');
    expect(echoStage(NaN).key).toBe('s1');
  });

  it('keeps the colour tokens in global.css equal to the art direction', () => {
    const css = readFileSync('src/styles/global.css', 'utf8');
    for (const [name, hex] of Object.entries(SONAR_VAULT)) expect(css, name).toContain(`--color-sonar-${name}: ${hex};`);
  });
});
