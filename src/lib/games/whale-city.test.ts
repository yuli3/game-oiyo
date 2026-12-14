import {describe,it,expect} from 'vitest';
import {createWhaleCity,moveWhaleBuilding,braceWhaleBuilding,sootheWhale,advanceWhale,floodedSlots,whalePeople,whaleTilt,seaForecast,whaleScore} from './whale-city';
describe('city on a whale',()=>{
 it('finishes all voyages by moving homes to the ridge and protecting forecast waves',()=>{for(let mission=0;mission<3;mission++){let s=createWhaleCity(mission);s=moveWhaleBuilding(s,0,3);s=moveWhaleBuilding(s,2,5);while(s.phase==='sailing'){for(const b of s.buildings)if(b.health>0&&floodedSlots(s).includes(b.slot))s=braceWhaleBuilding(s,b.id);while(s.actions>0&&s.fatigue>0)s=sootheWhale(s);s=advanceWhale(s);}expect(s.phase).toBe('arrived');expect(whalePeople(s)).toBe(12);expect(s.turn).toBe(12);expect(whaleScore(s)).toBeGreaterThan(500);expect(advanceWhale(s)).toBe(s);}});
 it('fails an unmanaged voyage and locks terminal actions',()=>{let s=createWhaleCity();while(s.phase==='sailing')s=advanceWhale(s);expect(s.phase).toBe('lost');expect(moveWhaleBuilding(s,0,3)).toBe(s);expect(sootheWhale(s)).toBe(s);});
 it('rejects occupied, fractional, invalid and exhausted moves without changing state',()=>{let s=createWhaleCity();expect(moveWhaleBuilding(s,0,4)).toBe(s);expect(moveWhaleBuilding(s,0,NaN)).toBe(s);expect(moveWhaleBuilding(s,0,1.5)).toBe(s);s=moveWhaleBuilding(moveWhaleBuilding(s,0,3),2,5);expect(moveWhaleBuilding(s,3,1)).toBe(s);expect(s.actions).toBe(0);});
 it('protection lasts one wave and cannot be stacked',()=>{let s=advanceWhale(createWhaleCity());expect(seaForecast(s)).toBe('left');s=braceWhaleBuilding(s,0);expect(braceWhaleBuilding(s,0)).toBe(s);s=advanceWhale(s);expect(s.buildings[0]!.health).toBe(3);expect(s.buildings[0]!.braced).toBe(false);s=advanceWhale(s);expect(s.buildings[0]!.health).toBe(2);});
 it('breathing restores fatigue while asymmetric mass increases it',()=>{const s=createWhaleCity();expect(whaleTilt(s)).toBe(1);const n=advanceWhale(s);expect(n.fatigue).toBeLessThan(s.fatigue);const off=moveWhaleBuilding(s,1,5);expect(whaleTilt(off)).toBe(3);expect(advanceWhale(off).fatigue).toBeGreaterThan(n.fatigue);});
 it('deep water threatens ridge edges only in the third voyage',()=>{const a={...createWhaleCity(),turn:2},b={...createWhaleCity(2),turn:2};expect(floodedSlots(a)).not.toContain(3);expect(floodedSlots(b)).toContain(3);expect(floodedSlots(b)).not.toContain(4);});
 it('normalizes missions and keeps simulations deterministic and immutable',()=>{const s=createWhaleCity();expect(createWhaleCity(NaN)).toEqual(s);expect(advanceWhale(s)).toEqual(advanceWhale(s));expect(s.turn).toBe(0);});
});

// ─── v2 stage game (2026-12-14) ───────────────────────────────────────────────────────────────────────────────────
import { readFileSync } from 'node:fs';
import {
  WHALE_DUSK, WHALE_STAGES, WHALE_STAGE_COUNT, applyWhaleAction, braceWhalePiece, canMoveWhalePiece, meetWhaleWave,
  moveWhalePiece, replayWhaleActions, sootheWhaleRun, startWhaleRun, undoWhaleAction, whaleDailyStage, whaleFatigueDelta,
  whaleFlood, whaleForecast, whaleResidents, whaleRunScore, whaleStage, whaleStarParts, whaleStars, whaleTiltOf,
  type WhaleAction, type WhaleStage,
} from './whale-city';

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

describe('city on a whale stages', () => {
  it('floods the right plots for every wave', () => {
    expect(whaleFlood('breath')).toEqual([]);
    expect(whaleFlood('left')).toEqual([0, 3, 6]);
    expect(whaleFlood('right')).toEqual([2, 5, 8]);
    expect(whaleFlood('spout')).toEqual([1, 4, 7]);
    expect(whaleFlood('dive')).toEqual([0, 1, 2, 6, 7, 8]);
    expect(whaleFlood('deep')).toEqual([0, 1, 2, 3, 5, 6, 7, 8]);
  });

  it('stages 2, 3 and 5 are the prototype missions 1-3, number for number', () => {
    for (const [stageNo, mission] of [[2, 0], [3, 1], [5, 2]] as const) {
      const stage = whaleStage(stageNo);
      const rand = mulberry(stageNo * 101);
      for (let game = 0; game < 40; game += 1) {
        let a = createWhaleCity(mission);
        let b = startWhaleRun(stage);
        expect(b.fatigue).toBe(a.fatigue);
        while (a.phase === 'sailing') {
          const r = rand();
          const id = Math.floor(rand() * 4);
          const slot = Math.floor(rand() * 9);
          if (r < 0.3) { a = moveWhaleBuilding(a, id, slot); b = moveWhalePiece(stage, b, id, slot); }
          else if (r < 0.55) { a = braceWhaleBuilding(a, id); b = braceWhalePiece(stage, b, id); }
          else if (r < 0.7) { a = sootheWhale(a); b = sootheWhaleRun(stage, b); }
          else { expect(Math.max(0, b.fatigue + whaleFatigueDelta(stage, b))).toBe(advanceWhale(a).fatigue); a = advanceWhale(a); b = meetWhaleWave(stage, b); }
          expect(b.fatigue, `stage ${stageNo}`).toBe(a.fatigue);
          expect(b.actions).toBe(a.actions);
          expect(b.turn).toBe(a.turn);
          expect(b.pieces.map((p) => [p.slot, p.health, p.braced])).toEqual(a.buildings.map((p) => [p.slot, p.health, p.braced]));
          expect(whaleTiltOf(b.pieces)).toBe(whaleTilt(a));
          expect(whaleResidents(b)).toBe(whalePeople(a));
          expect(b.phase).toBe(a.phase);
        }
        if (b.phase === 'arrived') expect(whaleRunScore(b)).toBe(whaleScore(a));
      }
    }
  });

  it('keeps fifteen valid stages in three chapters', () => {
    expect(WHALE_STAGES).toHaveLength(WHALE_STAGE_COUNT);
    for (let n = 1; n <= WHALE_STAGE_COUNT; n += 1) {
      const s = whaleStage(n);
      expect(s.key).toBe(`s${n}`);
      expect(s.chapter).toBe(Math.floor((n - 1) / 5));
      expect(s.waves.length).toBeGreaterThanOrEqual(6);
      const slots = s.pieces.map((p) => p.slot);
      expect(new Set(slots).size, s.key).toBe(slots.length);
      for (const p of s.pieces) {
        expect(s.reefs.includes(p.slot), s.key).toBe(false);
        expect(p.health).toBeGreaterThanOrEqual(1);
        expect(p.health).toBeLessThanOrEqual(3);
      }
      expect(s.pieces.filter((p) => p.kind === 'garden')).toHaveLength(1);
    }
    expect(whaleStage(0).key).toBe('s1');
    expect(whaleStage(99).key).toBe('s15');
    expect(whaleStage(NaN).key).toBe('s1');
    // New things arrive on the curve: spout in chapter 1, reefs and the hall in chapter 2, deep dives return in chapter 3.
    expect(whaleStage(4).waves).toContain('spout');
    expect(whaleStage(6).reefs.length).toBeGreaterThan(0);
    expect(whaleStage(8).pieces.some((p) => p.kind === 'hall')).toBe(true);
    for (let n = 11; n <= 15; n += 1) expect(whaleStage(n).waves.filter((x) => x === 'deep').length).toBeGreaterThanOrEqual(2);
  });

  it('refuses reefs, occupied plots, a hall move with one action left, and anything after the voyage ends', () => {
    const s = whaleStage(8);
    let run = startWhaleRun(s);
    const hall = run.pieces.findIndex((p) => p.kind === 'hall');
    expect(moveWhalePiece(s, run, 1, 4)).toBe(run);
    expect(moveWhalePiece(s, run, 1, 6)).toBe(run);
    expect(moveWhalePiece(s, run, 1, 1.5)).toBe(run);
    expect(moveWhalePiece(s, run, 1, -1)).toBe(run);
    expect(moveWhalePiece(s, run, 9, 0)).toBe(run);
    run = sootheWhaleRun(s, run);
    expect(canMoveWhalePiece(s, run, hall, 0)).toBe(false);
    run = undoWhaleAction(s, run);
    const moved = moveWhalePiece(s, run, hall, 0);
    expect(moved.actions).toBe(0);
    expect(moved.moves).toBe(1);
    expect(sootheWhaleRun(s, moved)).toBe(moved);
    const other = whaleStage(2);
    expect(moveWhalePiece(other, run, 1, 0)).toBe(run);
    let end = startWhaleRun(s);
    while (end.phase === 'sailing') end = meetWhaleWave(s, end);
    expect(end.phase).toBe('lost');
    expect(meetWhaleWave(s, end)).toBe(end);
    expect(braceWhalePiece(s, end, 0)).toBe(end);
    expect(undoWhaleAction(s, end)).toBe(end);
    expect(whaleStars(end)).toBe(0);
    expect(whaleRunScore(end)).toBe(0);
  });

  it('a brace lasts one wave, a fallen house loses the voyage, and the report says what happened', () => {
    const s = whaleStage(6);
    let run = meetWhaleWave(s, startWhaleRun(s));
    expect(whaleForecast(s, run)).toEqual(['left', 'dive', 'spout']);
    run = braceWhalePiece(s, run, 1);
    expect(braceWhalePiece(s, run, 1)).toBe(run);
    run = meetWhaleWave(s, run);
    expect(run.last?.saved).toEqual([1]);
    expect(run.last?.fallen).toEqual([2]);
    expect(run.phase).toBe('lost');
    expect(run.reason).toBe('house');
    expect(run.pieces[1]!.braced).toBe(false);
  });

  it('the fatigue preview matches what the wave does, and a tired whale ends the voyage', () => {
    for (let n = 1; n <= WHALE_STAGE_COUNT; n += 1) {
      const s = whaleStage(n);
      let run = startWhaleRun(s);
      while (run.phase === 'sailing') {
        const expected = Math.max(0, run.fatigue + whaleFatigueDelta(s, run));
        run = meetWhaleWave(s, run);
        expect(run.fatigue, s.key).toBe(expected);
      }
    }
    const tired: WhaleStage = { ...whaleStage(1), key: 'tired', waves: ['left', 'left'], fatigue: 97, pieces: [{ kind: 'house', slot: 4, health: 3 }, { kind: 'garden', slot: 8, health: 3 }] };
    const run = meetWhaleWave(tired, startWhaleRun(tired));
    expect(run.phase).toBe('lost');
    expect(run.reason).toBe('fatigue');
  });

  it('replays, undoes within a turn only, and rejects foreign or illegal action lists', () => {
    const s = whaleStage(4);
    const actions: WhaleAction[] = [{ t: 'm', id: 0, to: 3 }, { t: 's' }, { t: 'w' }, { t: 'b', id: 1 }];
    let run = startWhaleRun(s);
    for (const a of actions) run = applyWhaleAction(s, run, a);
    expect(replayWhaleActions(s, actions)).toEqual(run);
    const undone = undoWhaleAction(s, run);
    expect(undone.log).toEqual(actions.slice(0, 3));
    expect(undoWhaleAction(s, undone)).toBe(undone);
    expect(replayWhaleActions(s, [{ t: 'm', id: 0, to: 4 }])).toBeNull();
    expect(replayWhaleActions(s, [{ t: 'nope' }])).toBeNull();
  });

  it('scores like the prototype and splits the three stars', () => {
    const s = whaleStage(1);
    let run = startWhaleRun(s);
    while (run.phase === 'sailing') run = meetWhaleWave(s, run);
    expect(run.phase).toBe('arrived');
    expect(run.damage).toBe(2);
    expect(whaleStarParts(run)).toEqual([true, false, true]);
    expect(whaleRunScore(run)).toBe(12 * 50 + (3 + 2 + 2 + 3) * 20 + 100);
  });

  it('builds a daily voyage from a local date, the same for everyone', () => {
    expect(whaleDailyStage('2026-13-01')).toBeNull();
    expect(whaleDailyStage('20261214')).toBeNull();
    const a = whaleDailyStage('2026-12-14')!;
    expect(a.key).toBe('d2026-12-14');
    expect(a.waves).toHaveLength(13);
    expect(whaleDailyStage('2026-12-14')).toBe(a);
  });

  it('keeps the palette equal to the --color-whale-* tokens in global.css', () => {
    const css = readFileSync('src/styles/global.css', 'utf8');
    for (const [name, hex] of Object.entries(WHALE_DUSK)) expect(css, name).toContain(`--color-whale-${name}: ${hex};`);
  });
});
