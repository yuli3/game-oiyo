/**
 * Prisoner's Market — Pure Deterministic Iterated Prisoner's Dilemma & Oligopoly Price-War Engine.
 *
 * Models Axelrod's Evolutionary Game Theory Tournament inside a live 6-Firm Oligopoly Arena:
 *   0: Your Corp (Player-directed Cooperate / Defect / Auto Tit-for-Tat + Brand R&D Moat)
 *   1: Tit-for-Tat (Nice, Retaliatory, Forgiving — Axelrod Tournament Champion)
 *   2: Always Defect Shark (Predatory price dumper)
 *   3: Always Cooperate Dove (Naive high-margin cooperator)
 *   4: Grim Trigger (Cooperates until ONE betrayal, then permanent price war!)
 *   5: Pavlov / Win-Stay Lose-Shift (Adaptive evolutionary learner)
 *
 * Each round, all 6 firms interact pairwise using the Payoff Matrix (T > R > P > S):
 * - Mutual Cooperation (C, C) -> Reward R (+32)
 * - Unilateral Dumping (D, C) -> Temptation T (+54) vs Sucker S (-14)
 * - Mutual Price War (D, D) -> Punishment P (+6)
 * - Zero DOM/WebGL imports for deterministic unit testing.
 */

export type MarketScenarioId =
  | 'chicken-game'
  | 'axelrod-arena'
  | 'opec-cartel'
  | 'free-game-theory-lab';

export type MoveChoice = 'C' | 'D';

export type StrategyId =
  | 'player'
  | 'tft'
  | 'shark'
  | 'dove'
  | 'grim'
  | 'pavlov';

export type PlayerActionId =
  | 'set-cooperate'
  | 'set-defect'
  | 'set-tft'
  | 'invest-moat';

export interface MarketFirm {
  id: number;
  code: string;
  nameKo: string;
  nameEn: string;
  strategy: StrategyId;
  capital: number; // Cumulative profit ($M)
  lastDelta: number; // Last round profit delta ($M)
  marketSharePct: number; // Dynamic evolutionary share [4..65%]
  lastMove: MoveChoice;
  /** Per-opponent memory of last move seen from firm j */
  memory: MoveChoice[];
  /** Grim Trigger flag per opponent j */
  grudge: boolean[];
  /** Brand Moat level (reduces vulnerability to rival dumping + boosts C/C margin!) */
  moatLevel: number;
  /** Visual flash timers */
  coopFlash: number;
  betrayFlash: number;
  moatFlash: number;
}

export interface PairwiseOutcome {
  a: number;
  b: number;
  moveA: MoveChoice;
  moveB: MoveChoice;
  payoffA: number;
  payoffB: number;
}

export interface MarketHistoryPoint {
  round: number;
  playerCap: number;
  tftCap: number;
  sharkCap: number;
  coopRatePct: number;
}

export interface MarketScenarioSpec {
  id: MarketScenarioId;
  totalRounds: number;
  roundIntervalSec: number;
  rewardR: number;
  temptationT: number;
  punishmentP: number;
  suckerS: number;
  noiseProb: number; // miscommunication error probability
  labelKo: string;
  labelEn: string;
  summaryKo: string;
  summaryEn: string;
}

export interface MarketEvent {
  type:
    | 'round'
    | 'stance-change'
    | 'moat-upgrade'
    | 'grim-triggered'
    | 'price-war'
    | 'finished';
  detail?: string;
}

export interface MarketState {
  scenarioId: MarketScenarioId;
  round: number;
  totalRounds: number;
  paused: boolean;
  status: 'running' | 'finished';
  firms: MarketFirm[];
  /** Player active stance: manual Cooperate, manual Defect, or Auto Tit-for-Tat */
  playerStance: 'C' | 'D' | 'TFT';
  /** Selected rival firm (1..5) for inspecting pairwise 2x2 Nash Payoff Matrix */
  focusRival: number;
  /** Latest round pairwise outcomes involving Your Corp (index 0) and all rivals */
  latestPairs: PairwiseOutcome[];
  /** Latest payoff matrix quadrant between Your Corp and focusRival: 'CC'|'CD'|'DC'|'DD' */
  activeCell: 'CC' | 'CD' | 'DC' | 'DD';
  coopRatePct: number;
  avgMargin: number;
  playerRank: number; // 1..6
  roundAccum: number;
  history: MarketHistoryPoint[];
  /** Sandbox sliders (free-game-theory-lab) */
  labTemptation: number; // 36..80
  labPunishment: number; // -10..20
  labNoisePct: number; // 0..25
  rngState: number;
  alertCode: 'none' | 'price-war' | 'grim-wrath' | 'cartel-boom';
}

export const MARKET_SCENARIOS: readonly MarketScenarioSpec[] = [
  {
    id: 'chicken-game',
    totalRounds: 36,
    roundIntervalSec: 1.45,
    rewardR: 32,
    temptationT: 56,
    punishmentP: 4,
    suckerS: -16,
    noiseProb: 0.0,
    labelKo: '배달앱·치킨 치킨게임',
    labelEn: 'Delivery App Price War',
    summaryKo: '반값 덤핑 상어와 원한 보복 기업 사이에서 마진을 지키는 반복 죄수의 딜레마',
    summaryEn: 'Outlast predatory price-dumping Sharks & Grim Triggers without destroying margins',
  },
  {
    id: 'axelrod-arena',
    totalRounds: 36,
    roundIntervalSec: 1.45,
    rewardR: 36,
    temptationT: 50,
    punishmentP: 4,
    suckerS: -8,
    noiseProb: 0.0,
    labelKo: '액설로드 진화 토너먼트',
    labelEn: 'Axelrod Evolution Arena',
    summaryKo: '관용적 팃포탯 vs 배신자 상어 vs 파블로프 — 장기 반복 게임의 진화적 승자 검증',
    summaryEn: 'Tit-for-Tat vs Sharks vs Pavlov — watch why nice, retaliatory strategies win long-term',
  },
  {
    id: 'opec-cartel',
    totalRounds: 36,
    roundIntervalSec: 1.45,
    rewardR: 40,
    temptationT: 72,
    punishmentP: -4,
    suckerS: -22,
    noiseProb: 0.04,
    labelKo: '산유국 감산 카르텔',
    labelEn: 'OPEC Oil Cartel',
    summaryKo: '비밀 증산 유혹(+$72M)이 극대화된 고위험 담합 시장 — 한 번의 배신이 유가 폭락을 부릅니다',
    summaryEn: 'Extreme +$72M secret-cheating temptation — one betrayal triggers an oil price crash',
  },
  {
    id: 'free-game-theory-lab',
    totalRounds: 60,
    roundIntervalSec: 1.35,
    rewardR: 32,
    temptationT: 54,
    punishmentP: 6,
    suckerS: -14,
    noiseProb: 0.02,
    labelKo: '자유 게임이론 랩',
    labelEn: 'Free Game-Theory Lab',
    summaryKo: '배신 유혹(T)·출혈경쟁 페널티(P)·오해 노이즈를 실시간 조절하는 내시 균형 실험실',
    summaryEn: 'Tune Temptation (T), Price-War Penalty (P) & Noise live on the Nash payoff matrix',
  },
] as const;

export function getMarketScenario(id: MarketScenarioId): MarketScenarioSpec {
  return MARKET_SCENARIOS.find((s) => s.id === id) ?? MARKET_SCENARIOS[0];
}

function nextRand(state: MarketState): number {
  let t = (state.rngState + 0x6d2b79f5) | 0;
  state.rngState = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function makeFirm(
  id: number,
  code: string,
  nameKo: string,
  nameEn: string,
  strategy: StrategyId,
): MarketFirm {
  return {
    id,
    code,
    nameKo,
    nameEn,
    strategy,
    capital: 200,
    lastDelta: 0,
    marketSharePct: 100 / 6,
    lastMove: strategy === 'shark' ? 'D' : 'C',
    memory: ['C', 'C', 'C', 'C', 'C', 'C'],
    grudge: [false, false, false, false, false, false],
    moatLevel: 0,
    coopFlash: 0,
    betrayFlash: 0,
    moatFlash: 0,
  };
}

export function createMarketState(scenarioId: MarketScenarioId = 'chicken-game'): MarketState {
  const spec = getMarketScenario(scenarioId);
  const seedMap: Record<MarketScenarioId, number> = {
    'chicken-game': 20261241,
    'axelrod-arena': 20261242,
    'opec-cartel': 20261243,
    'free-game-theory-lab': 20261244,
  };

  const firms: MarketFirm[] =
    scenarioId === 'chicken-game'
      ? [
          makeFirm(0, 'YOU', '내 기업 (CEO)', 'Your Corp', 'player'),
          makeFirm(1, 'TFT', '팃포탯 상사', 'Tit-for-Tat', 'tft'),
          makeFirm(2, 'SHK1', '상어 덤핑 A', 'Shark Dump A', 'shark'),
          makeFirm(3, 'DOVE', '평화 협조', 'Peace Dove', 'dove'),
          makeFirm(4, 'GRIM', '원한 보복', 'Grim Trigger', 'grim'),
          makeFirm(5, 'PAV', '파블로프 AI', 'Pavlov WSLS', 'pavlov'),
        ]
      : scenarioId === 'opec-cartel'
        ? [
            makeFirm(0, 'YOU', '내 산유국', 'Your State', 'player'),
            makeFirm(1, 'TFT', '사우디 팃포탯', 'Tit-for-Tat', 'tft'),
            makeFirm(2, 'SHK', '비밀증산 상어', 'Rogue Quotas', 'shark'),
            makeFirm(3, 'GRIM1', '강경 보복국 A', 'Grim Trigger A', 'grim'),
            makeFirm(4, 'GRIM2', '강경 보복국 B', 'Grim Trigger B', 'grim'),
            makeFirm(5, 'PAV', '적응형 산유국', 'Pavlov State', 'pavlov'),
          ]
        : [
            makeFirm(0, 'YOU', '내 기업 (CEO)', 'Your Corp', 'player'),
            makeFirm(1, 'TFT', '팃포탯 (챔피언)', 'Tit-for-Tat', 'tft'),
            makeFirm(2, 'SHK', '항상 배신 상어', 'Always Defect', 'shark'),
            makeFirm(3, 'DOVE', '항상 협조 비둘기', 'Always Coop', 'dove'),
            makeFirm(4, 'GRIM', '원한 보복', 'Grim Trigger', 'grim'),
            makeFirm(5, 'PAV', '파블로프 학습', 'Pavlov WSLS', 'pavlov'),
          ];

  const state: MarketState = {
    scenarioId,
    round: 0,
    totalRounds: spec.totalRounds,
    paused: false,
    status: 'running',
    firms,
    playerStance: 'C',
    focusRival: 1,
    latestPairs: [],
    activeCell: 'CC',
    coopRatePct: 83,
    avgMargin: spec.rewardR,
    playerRank: 1,
    roundAccum: 0,
    history: [
      { round: 0, playerCap: 200, tftCap: 200, sharkCap: 200, coopRatePct: 83 },
    ],
    labTemptation: spec.temptationT,
    labPunishment: spec.punishmentP,
    labNoisePct: Math.round(spec.noiseProb * 100),
    rngState: seedMap[scenarioId],
    alertCode: 'none',
  };

  // Run 1 opening preview round so frame 1 immediately shows live colored strategic beams & Nash cell!
  resolveMarketRound(state);
  return state;
}

export function selectFocusRival(state: MarketState, firmId: number): void {
  if (firmId >= 1 && firmId < state.firms.length) {
    state.focusRival = firmId;
    const pair = state.latestPairs.find(
      (p) => (p.a === 0 && p.b === firmId) || (p.a === firmId && p.b === 0),
    );
    if (pair) {
      const mYou = pair.a === 0 ? pair.moveA : pair.moveB;
      const mRiv = pair.a === 0 ? pair.moveB : pair.moveA;
      state.activeCell = `${mYou}${mRiv}` as 'CC' | 'CD' | 'DC' | 'DD';
    }
  }
}

export function applyMarketAction(state: MarketState, action: PlayerActionId): MarketEvent | null {
  if (state.status !== 'running') return null;
  const you = state.firms[0];

  if (action === 'set-cooperate') {
    state.playerStance = 'C';
    you.coopFlash = 1.0;
    return { type: 'stance-change', detail: 'COOPERATE' };
  }
  if (action === 'set-defect') {
    state.playerStance = 'D';
    you.betrayFlash = 1.0;
    return { type: 'stance-change', detail: 'DEFECT' };
  }
  if (action === 'set-tft') {
    state.playerStance = 'TFT';
    you.coopFlash = 0.8;
    return { type: 'stance-change', detail: 'TFT' };
  }
  if (action === 'invest-moat') {
    const cost = 90 + you.moatLevel * 40;
    if (you.moatLevel >= 3 || you.capital < cost) return null;
    you.capital -= cost;
    you.moatLevel += 1;
    you.moatFlash = 1.0;
    return { type: 'moat-upgrade', detail: `LV.${you.moatLevel}` };
  }

  return null;
}

function decideMove(
  state: MarketState,
  firm: MarketFirm,
  opponentId: number,
  noiseProb: number,
): MoveChoice {
  let move: MoveChoice = 'C';
  const lastOpp = firm.memory[opponentId];

  if (firm.strategy === 'player') {
    if (state.playerStance === 'C') move = 'C';
    else if (state.playerStance === 'D') move = 'D';
    else move = state.round === 0 ? 'C' : lastOpp;
  } else if (firm.strategy === 'tft') {
    move = state.round === 0 ? 'C' : lastOpp;
  } else if (firm.strategy === 'shark') {
    move = 'D';
  } else if (firm.strategy === 'dove') {
    move = 'C';
  } else if (firm.strategy === 'grim') {
    move = firm.grudge[opponentId] ? 'D' : 'C';
  } else if (firm.strategy === 'pavlov') {
    // Win-Stay, Lose-Shift: cooperate if both played same move last round, else defect
    if (state.round === 0) move = 'C';
    else move = firm.lastMove === lastOpp ? 'C' : 'D';
  }

  // Optional miscommunication noise (skip on round 0 so opening state stays crisp)
  if (state.round > 0 && noiseProb > 0 && firm.strategy !== 'player' && nextRand(state) < noiseProb) {
    move = move === 'C' ? 'D' : 'C';
  }

  return move;
}

/** Execute one complete pairwise oligopoly market round across all 6 firms. */
export function resolveMarketRound(state: MarketState): MarketEvent[] {
  const events: MarketEvent[] = [];
  if (state.status !== 'running') return events;

  const spec = getMarketScenario(state.scenarioId);
  const R = spec.rewardR;
  const T = state.scenarioId === 'free-game-theory-lab' ? state.labTemptation : spec.temptationT;
  const P = state.scenarioId === 'free-game-theory-lab' ? state.labPunishment : spec.punishmentP;
  const S = spec.suckerS;
  const noise = state.scenarioId === 'free-game-theory-lab' ? state.labNoisePct / 100 : spec.noiseProb;

  const n = state.firms.length;
  const roundDeltas = new Array(n).fill(0);
  const nextMoves: MoveChoice[][] = Array.from({ length: n }, () => new Array(n).fill('C'));
  const pairs: PairwiseOutcome[] = [];

  let coopMoves = 0;
  let totalMoves = 0;
  let grimTriggered = false;

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const fA = state.firms[i];
      const fB = state.firms[j];
      const mA = decideMove(state, fA, j, noise);
      const mB = decideMove(state, fB, i, noise);
      nextMoves[i][j] = mA;
      nextMoves[j][i] = mB;
      if (mA === 'C') coopMoves++;
      if (mB === 'C') coopMoves++;
      totalMoves += 2;

      let pA = 0;
      let pB = 0;
      if (mA === 'C' && mB === 'C') {
        pA = R + fA.moatLevel * 5;
        pB = R + fB.moatLevel * 5;
      } else if (mA === 'D' && mB === 'C') {
        pA = T;
        pB = S + fB.moatLevel * 5;
      } else if (mA === 'C' && mB === 'D') {
        pA = S + fA.moatLevel * 5;
        pB = T;
      } else {
        pA = P + fA.moatLevel * 2;
        pB = P + fB.moatLevel * 2;
      }

      // Scale by 1/5 so 5 pairwise matches yield realistic quarterly $M operating profit
      roundDeltas[i] += pA / 5;
      roundDeltas[j] += pB / 5;
      pairs.push({ a: i, b: j, moveA: mA, moveB: mB, payoffA: pA, payoffB: pB });
    }
  }

  // Commit memories, grudges, capital & visual flashes
  for (let i = 0; i < n; i++) {
    const f = state.firms[i];
    f.lastDelta = roundDeltas[i];
    f.capital = Math.max(10, f.capital + roundDeltas[i]);

    let dCount = 0;
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const oppMove = nextMoves[j][i];
      f.memory[j] = oppMove;
      if (oppMove === 'D') {
        if (f.strategy === 'grim' && !f.grudge[j] && j === 0) {
          grimTriggered = true;
        }
        f.grudge[j] = true;
      }
      if (nextMoves[i][j] === 'D') dCount++;
    }
    f.lastMove = dCount >= 3 ? 'D' : 'C';
    if (f.lastMove === 'D') f.betrayFlash = 0.85;
    else f.coopFlash = 0.65;
  }

  // Evolutionary market share updates proportional to capital^1.15
  const shareWeights = state.firms.map((f) => Math.pow(Math.max(20, f.capital), 1.15));
  const wSum = shareWeights.reduce((a, b) => a + b, 0);
  state.firms.forEach((f, idx) => {
    f.marketSharePct = (shareWeights[idx] / Math.max(wSum, 1)) * 100;
  });

  state.round += 1;
  state.latestPairs = pairs;
  state.coopRatePct = Math.round((coopMoves / Math.max(totalMoves, 1)) * 100);
  state.avgMargin = roundDeltas.reduce((a, b) => a + b, 0) / n;

  // Player rank (1 = highest capital)
  const sorted = [...state.firms].sort((a, b) => b.capital - a.capital);
  state.playerRank = sorted.findIndex((f) => f.id === 0) + 1;

  // Active 2x2 Nash cell against focusRival
  const focusPair = pairs.find((p) => p.a === 0 && p.b === state.focusRival);
  if (focusPair) {
    state.activeCell = `${focusPair.moveA}${focusPair.moveB}` as 'CC' | 'CD' | 'DC' | 'DD';
  }

  // History point
  const tftFirm = state.firms.find((f) => f.strategy === 'tft') ?? state.firms[1];
  const sharkFirm = state.firms.find((f) => f.strategy === 'shark') ?? state.firms[2];
  state.history.push({
    round: state.round,
    playerCap: state.firms[0].capital,
    tftCap: tftFirm.capital,
    sharkCap: sharkFirm.capital,
    coopRatePct: state.coopRatePct,
  });
  if (state.history.length > 80) state.history.shift();

  // Alert priority
  if (grimTriggered) {
    state.alertCode = 'grim-wrath';
    events.push({ type: 'grim-triggered' });
  } else if (state.coopRatePct < 38) {
    state.alertCode = 'price-war';
    events.push({ type: 'price-war' });
  } else if (state.coopRatePct >= 75) {
    state.alertCode = 'cartel-boom';
  } else {
    state.alertCode = 'none';
  }

  events.push({ type: 'round', detail: `R${state.round}` });

  if (state.round >= state.totalRounds) {
    state.status = 'finished';
    events.push({ type: 'finished' });
  }

  return events;
}

export function stepMarketState(state: MarketState, rawDt: number): MarketEvent[] {
  const dt = Math.max(0, Math.min(0.12, rawDt));
  for (const f of state.firms) {
    f.coopFlash = Math.max(0, f.coopFlash - dt * 1.8);
    f.betrayFlash = Math.max(0, f.betrayFlash - dt * 1.8);
    f.moatFlash = Math.max(0, f.moatFlash - dt * 1.6);
  }
  if (state.paused || state.status !== 'running') return [];

  const spec = getMarketScenario(state.scenarioId);
  state.roundAccum += dt;
  if (state.roundAccum >= spec.roundIntervalSec) {
    state.roundAccum -= spec.roundIntervalSec;
    return resolveMarketRound(state);
  }
  return [];
}
