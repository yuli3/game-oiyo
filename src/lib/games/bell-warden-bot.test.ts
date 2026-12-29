// The whole descent, played by a bot that reads the same warnings a player sees.
import { describe, expect, it } from 'vitest';
import { bot, descend, playBell } from './bell-warden/bot';
import { BELLS, BOSSES, Sim, carryAt, firstCarry } from './bell-warden/sim';
import { rack } from './bell-warden/weapons';

const SEEDS = [11, 2027, 90210, 400007];
describe('마지막 종지기 자동 플레이', () => {
  it('잘 피하는 봇은 어떤 판이든 열두 종을 모두 멈춘다', () => {
    for (const s of SEEDS) expect(descend(s, 1).cleared, `seed ${s}`).toBe(BELLS);
  }, 60_000);
  it('쉬어 가는 자리에서 시작해도 끝까지 갈 수 있다', () => {
    for (const from of [3, 6, 9]) for (const s of SEEDS.slice(0, 2)) expect(descend(s, 1, from).cleared, `${from} / ${s}`).toBe(BELLS);
  }, 60_000);
  it('피하지 않고 베기만 하는 봇은 끝까지 못 간다', () => {
    for (const s of SEEDS) expect(descend(s, 0).cleared, `seed ${s}`).toBeLessThan(4);
  }, 60_000);
  it('조금 서툰 봇도 첫 종은 대부분 멈춘다', () => {
    let won = 0; for (let s = 1; s <= 12; s += 1) if (playBell(s * 7919, 0, firstCarry(rack(s * 7919)[0]), 0.7).won) won += 1;
    expect(won).toBeGreaterThanOrEqual(8);
  }, 60_000);
  it('보스 넷을 모두 만나고 이길 수 있다', () => {
    const met = new Set<string>(); for (const s of SEEDS) for (const r of descend(s, 1).results) if (r.won) met.add(r.sim.bossKind);
    expect([...met].sort()).toEqual([...BOSSES].sort());
  }, 60_000);
  it('같은 판을 같은 손으로 하면 결과가 똑같다', () => {
    const w = rack(77)[0], a = playBell(77, 4, carryAt(77, 4, w)), b = playBell(77, 4, carryAt(77, 4, w));
    expect([a.won, a.time, a.hurt]).toEqual([b.won, b.time, b.hurt]);
  });
  it('그림을 그리는 빠르기가 달라도 망가진 값이 생기지 않는다', () => {
    for (const hz of [30, 60, 144]) { const s = new Sim(5, 2, firstCarry(rack(5)[0])); s.start(); for (let i = 0; i < hz * 40; i += 1) s.step(1 / hz, bot(s, 0.85)); expect(Number.isFinite(s.p.x + s.p.z + s.p.hp + (s.boss?.hp ?? 0))).toBe(true); }
  });
});
