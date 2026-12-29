import { describe, expect, it } from 'vitest';
import {
  applyMarketAction,
  createMarketState,
  resolveMarketRound,
  selectFocusRival,
} from './prisoners-market';

describe('prisoners-market evolutionary game theory & oligopoly engine', () => {
  it('initializes 6 firms with market shares summing to 100% and opening round resolved', () => {
    const s = createMarketState('axelrod-arena');
    expect(s.firms.length).toBe(6);
    expect(s.round).toBe(1);
    const shareSum = s.firms.reduce((a, f) => a + f.marketSharePct, 0);
    expect(shareSum).toBeCloseTo(100, 1);
    expect(s.latestPairs.length).toBe(15);
  });

  it('Tit-for-Tat outperforms Always Defect Shark in long-run Axelrod tournament', () => {
    const s = createMarketState('axelrod-arena');
    applyMarketAction(s, 'set-tft');
    while (s.status === 'running') {
      resolveMarketRound(s);
    }
    const tft = s.firms.find((f) => f.strategy === 'tft')!;
    const shark = s.firms.find((f) => f.strategy === 'shark')!;
    expect(s.status).toBe('finished');
    expect(tft.capital).toBeGreaterThan(shark.capital);
  });

  it('betraying Grim Trigger triggers permanent grudge retaliation in subsequent rounds', () => {
    const s = createMarketState('chicken-game');
    const grim = s.firms.find((f) => f.strategy === 'grim')!;
    expect(grim.grudge[0]).toBe(false);

    applyMarketAction(s, 'set-defect');
    const evs = resolveMarketRound(s);
    expect(evs.some((e) => e.type === 'grim-triggered')).toBe(true);
    expect(grim.grudge[0]).toBe(true);

    // Even if player switches back to Cooperate, Grim Trigger keeps defecting forever!
    applyMarketAction(s, 'set-cooperate');
    resolveMarketRound(s);
    const pair = s.latestPairs.find((p) => p.a === 0 && p.b === grim.id)!;
    expect(pair.moveA).toBe('C');
    expect(pair.moveB).toBe('D');
  });

  it('switching focus rival updates active 2x2 Nash Payoff Matrix quadrant accurately', () => {
    const s = createMarketState('axelrod-arena');
    applyMarketAction(s, 'set-cooperate');
    resolveMarketRound(s);

    selectFocusRival(s, 1); // Tit-for-Tat cooperates -> CC
    expect(s.activeCell).toBe('CC');

    selectFocusRival(s, 2); // Always Defect Shark -> CD
    expect(s.activeCell).toBe('CD');
  });

  it('investing in Brand R&D Moat deducts capital and upgrades moat level up to 3', () => {
    const s = createMarketState('chicken-game');
    const before = s.firms[0].capital;
    const ev = applyMarketAction(s, 'invest-moat');
    expect(ev?.type).toBe('moat-upgrade');
    expect(s.firms[0].moatLevel).toBe(1);
    expect(s.firms[0].capital).toBeLessThan(before);
  });

  it('mutual dumping price war drops industry cooperation rate below 50% in OPEC scenario', () => {
    const s = createMarketState('opec-cartel');
    applyMarketAction(s, 'set-defect');
    for (let i = 0; i < 4; i++) resolveMarketRound(s);
    expect(s.coopRatePct).toBeLessThan(40);
    expect(s.alertCode).toBe('price-war');
  });

  it('records full trajectory history across all rounds until completion', () => {
    const s = createMarketState('chicken-game');
    for (let i = 0; i < 10; i++) resolveMarketRound(s);
    expect(s.history.length).toBeGreaterThanOrEqual(11);
    expect(s.playerRank).toBeGreaterThanOrEqual(1);
    expect(s.playerRank).toBeLessThanOrEqual(6);
  });
});
