import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Clapperboard,
  Crown,
  Flame,
  FlaskConical,
  Fuel,
  Handshake,
  Pause,
  Play,
  RotateCcw,
  Scale,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Locale } from '../../lib/i18n';
import {
  AdaptiveTierMonitor,
  QUALITY_PROFILES,
  detectDeviceHints,
  resolveQualityTier,
  type QualityPreference,
  type ResolvedQualityTier,
} from '../../lib/games/engine/quality-tier';
import {
  MARKET_SCENARIOS,
  applyMarketAction,
  createMarketState,
  getMarketScenario,
  resolveMarketRound,
  selectFocusRival,
  stepMarketState,
  type MarketEvent,
  type MarketScenarioId,
  type MarketState,
  type PlayerActionId,
} from '../../lib/games/prisoners-market';
import {
  PrisonersMarketRenderer,
  getFirmNodeUv,
  getMarketLayout,
} from '../../lib/games/prisoners-market-renderer';

export interface PrisonersMarketProps {
  locale: Locale;
}

interface Copy {
  round: string;
  capital: string;
  rank: string;
  coopRate: string;
  moat: string;
  coopBtn: string;
  defectBtn: string;
  tftBtn: string;
  moatBtn: string;
  pause: string;
  resume: string;
  reset: string;
  cinema: string;
  standard: string;
  soundOn: string;
  soundOff: string;
  qualityAuto: string;
  qualityHigh: string;
  qualityLow: string;
  labTempt: string;
  labPunish: string;
  labNoise: string;
  finishedTitle: string;
  replay: string;
  webglFallback: string;
  hotkeyHint: string;
  arenaTitle: string;
  matrixTitle: string;
  scopeTitle: string;
  youAxis: string;
  rivalAxis: string;
}

const KO_COPY: Copy = {
  round: '시장 라운드',
  capital: '내 누적 수익',
  rank: '시장 순위',
  coopRate: '업계 협조율',
  moat: '브랜드 해자',
  coopBtn: '가격 협조 (C)',
  defectBtn: '기습 반값덤핑 (D)',
  tftBtn: '팃포탯 자동대응',
  moatBtn: '브랜드 R&D 해자',
  pause: '일시정지',
  resume: '재개',
  reset: '초기화',
  cinema: '9:16 쇼츠',
  standard: '16:9 표준',
  soundOn: '효과음 켜짐',
  soundOff: '음소거',
  qualityAuto: '화질 자동',
  qualityHigh: '고화질',
  qualityLow: '절전',
  labTempt: '배신 유혹 수익 (T)',
  labPunish: '출혈경쟁 페널티 (P)',
  labNoise: '오해 노이즈 확률',
  finishedTitle: '과점 토너먼트 종료 · 진화적 승자 확정',
  replay: '다시 시장 지휘하기',
  webglFallback: 'WebGL 2 컨텍스트를 초기화할 수 없습니다.',
  hotkeyHint: '상대 노드 클릭 · 1 협조 · 2 덤핑 · 3 팃포탯 · 4 해자 투자',
  arenaTitle: '6강 과점 게임이론 아레나',
  matrixTitle: '2×2 내시 균형 보수 행렬',
  scopeTitle: 'CUMULATIVE PROFIT RACE ($M)',
  youAxis: '내 선택',
  rivalAxis: '상대',
};

const EN_COPY: Copy = {
  round: 'MARKET ROUND',
  capital: 'YOUR CAPITAL',
  rank: 'MARKET RANK',
  coopRate: 'COOP RATE',
  moat: 'BRAND MOAT',
  coopBtn: 'Cooperate (C)',
  defectBtn: 'Price Dump (D)',
  tftBtn: 'Auto Tit-for-Tat',
  moatBtn: 'Brand R&D Moat',
  pause: 'Pause',
  resume: 'Resume',
  reset: 'Reset',
  cinema: '9:16 Shorts',
  standard: '16:9 Wide',
  soundOn: 'Audio On',
  soundOff: 'Muted',
  qualityAuto: 'Auto GPU',
  qualityHigh: 'High',
  qualityLow: 'Saver',
  labTempt: 'Temptation Payoff (T)',
  labPunish: 'Price-War Payoff (P)',
  labNoise: 'Miscomm Noise %',
  finishedTitle: 'OLIGOPOLY TOURNAMENT COMPLETE',
  replay: 'Play Again',
  webglFallback: 'WebGL 2 context is unavailable on this browser.',
  hotkeyHint: 'Click Rival · 1 Coop · 2 Dump · 3 TFT · 4 Brand Moat',
  arenaTitle: '6-FIRM OLIGOPOLY ARENA',
  matrixTitle: '2×2 NASH PAYOFF MATRIX',
  scopeTitle: 'CUMULATIVE PROFIT RACE ($M)',
  youAxis: 'YOU',
  rivalAxis: 'RIVAL',
};

function getCopy(locale: Locale): Copy {
  return locale === 'ko' ? KO_COPY : EN_COPY;
}

class MarketAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = true;

  private ensureCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
  }

  public playTone(kind: 'coop' | 'defect' | 'war' | 'moat'): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (kind === 'coop') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(528, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.14);
    } else if (kind === 'defect') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + 0.16);
    } else if (kind === 'moat') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.22);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(170, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.25);
    }
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

function describePayoffPunch(
  delta: number,
  activeCell: 'CC' | 'CD' | 'DC' | 'DD',
  locale: Locale,
): { title: string; color: string; bg: string } {
  const sign = delta >= 0 ? '+' : '';
  const amt = `${sign}$${Math.round(delta)}M`;
  if (delta >= 34 || activeCell === 'DC') {
    return {
      title: locale === 'ko' ? `🔥 개이득! ${amt} (배신 독식!)` : `🔥 JACKPOT! ${amt} (DUMP STEAL)`,
      color: '#fde047',
      bg: 'rgba(180, 83, 9, 0.92)',
    };
  }
  if (delta >= 18) {
    return {
      title: locale === 'ko' ? `💎 상생 이득 ${amt}` : `💎 MUTUAL GAIN ${amt}`,
      color: '#6ee7b7',
      bg: 'rgba(6, 95, 70, 0.9)',
    };
  }
  if (delta < 0 || activeCell === 'CD') {
    return {
      title: locale === 'ko' ? `💀 개손해! ${amt} (호구당함!)` : `💀 SUCKER HIT! ${amt}`,
      color: '#fecdd3',
      bg: 'rgba(159, 18, 57, 0.94)',
    };
  }
  return {
    title: locale === 'ko' ? `⚔️ 출혈 손해 ${amt} (치킨게임)` : `⚔️ PRICE WAR BLEED ${amt}`,
    color: '#fdba74',
    bg: 'rgba(124, 45, 18, 0.9)',
  };
}

function drawOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: MarketState,
  isPortrait: boolean,
  locale: Locale,
  copy: Copy,
  punchAlpha: number,
): void {
  ctx.clearRect(0, 0, w, h);
  const layout = getMarketLayout(isPortrait);
  const spec = getMarketScenario(state.scenarioId);
  const uvToX = (u: number) => u * w;
  const uvToY = (v: number) => (1 - v) * h;

  // Top Header Strip
  const headerH = h * 0.064;
  ctx.fillStyle = 'rgba(4, 10, 20, 0.78)';
  ctx.fillRect(0, 0, w, headerH);
  const scTitle = locale === 'ko' ? spec.labelKo : spec.labelEn;
  const hFont = Math.max(11, Math.round(w * (isPortrait ? 0.028 : 0.013)));
  ctx.font = `700 ${hFont}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillStyle = '#94a3b8';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    isPortrait ? `NASH · ${scTitle}` : `OIYO GAME-THEORY ARENA · ${scTitle}`,
    w * 0.032,
    headerH * 0.5,
  );

  ctx.textAlign = 'right';
  const alertTxt =
    state.alertCode === 'grim-wrath'
      ? isPortrait
        ? '🔥 GRIM RETALIATION'
        : '🔥 GRIM TRIGGER PERMANENT PRICE WAR!'
      : state.alertCode === 'price-war'
        ? isPortrait
          ? `⚔ WAR · COOP ${state.coopRatePct}%`
          : `⚔ INDUSTRY PRICE WAR · COOP ${state.coopRatePct}%`
        : `R${state.round}/${state.totalRounds} · COOP ${state.coopRatePct}%`;
  ctx.fillStyle =
    state.alertCode === 'grim-wrath' || state.alertCode === 'price-war'
      ? '#fb7185'
      : state.alertCode === 'cartel-boom'
        ? '#34d399'
        : '#38bdf8';
  ctx.fillText(alertTxt, w * 0.968, headerH * 0.5);

  const lblPx = Math.max(9, Math.round(h * (isPortrait ? 0.0145 : 0.0155)));

  // Pane A: 6-Firm Arena labels
  {
    const rc = layout.arenaRect;
    const x = uvToX(rc.x0);
    const y = uvToY(rc.y1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 ${lblPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(isPortrait ? '6-FIRM ARENA' : copy.arenaTitle, x + 12, y + 8);

    const nodeFont = Math.max(9, Math.round(w * (isPortrait ? 0.025 : 0.011)));
    for (let i = 0; i < state.firms.length; i++) {
      const f = state.firms[i];
      const pos = getFirmNodeUv(i, isPortrait);
      const nx = uvToX(pos.u);
      const ny = uvToY(pos.v);
      const isFocus = i === state.focusRival;

      const tag = `${f.code} $${Math.round(f.capital)}M`;
      ctx.font = `800 ${nodeFont}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      const tw = ctx.measureText(tag).width + 10;
      const th = nodeFont + 6;
      const py = ny + Math.max(17, h * 0.028);

      ctx.fillStyle =
        i === 0
          ? 'rgba(14, 165, 233, 0.9)'
          : isFocus
            ? 'rgba(245, 158, 11, 0.88)'
            : 'rgba(4, 12, 24, 0.84)';
      ctx.beginPath();
      ctx.roundRect(nx - tw * 0.5, py, tw, th, 4);
      ctx.fill();

      ctx.fillStyle = i === 0 || isFocus ? '#020617' : f.lastMove === 'D' ? '#fda4af' : '#6ee7b7';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, nx, py + th * 0.52);

      // Tiny C/D badge inside circle center
      ctx.font = `900 ${Math.max(10, nodeFont)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.fillStyle = '#020617';
      ctx.fillText(f.lastMove, nx, ny);
    }

    // Big tactile floating payoff callout in arena center (개이득 / 이득 / 손해 / 개손해)
    if (punchAlpha > 0.02 && state.round > 0) {
      const you = state.firms[0];
      const punch = describePayoffPunch(you.lastDelta, state.activeCell, locale);
      const ax = uvToX(0.5 * (rc.x0 + rc.x1));
      const ay = uvToY(0.5 * (rc.y0 + rc.y1)) - (1 - punchAlpha) * 24;
      const pFont = Math.max(13, Math.round(w * (isPortrait ? 0.036 : 0.017)));
      ctx.save();
      ctx.globalAlpha = Math.min(1, punchAlpha * 1.4);
      ctx.font = `900 ${pFont}px ui-sans-serif, system-ui, sans-serif`;
      const pw = ctx.measureText(punch.title).width + 26;
      const ph = pFont + 14;
      ctx.fillStyle = punch.bg;
      ctx.beginPath();
      ctx.roundRect(ax - pw * 0.5, ay - ph * 0.5, pw, ph, 10);
      ctx.fill();
      ctx.strokeStyle = punch.color;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = punch.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(punch.title, ax, ay + 1);
      ctx.restore();
    }
  }

  // Pane B: 2x2 Nash Payoff Matrix labels
  {
    const rc = layout.matrixRect;
    const x = uvToX(rc.x0);
    const y = uvToY(rc.y1);
    const bw = uvToX(rc.x1) - x;
    const bh = uvToY(rc.y0) - y;
    const rival = state.firms[state.focusRival] ?? state.firms[1];

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 ${lblPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(isPortrait ? 'NASH MATRIX' : copy.matrixTitle, x + 12, y + 8);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(`vs ${rival.code}`, x + bw - 12, y + 8);

    const R = spec.rewardR;
    const T = state.scenarioId === 'free-game-theory-lab' ? state.labTemptation : spec.temptationT;
    const P = state.scenarioId === 'free-game-theory-lab' ? state.labPunishment : spec.punishmentP;
    const S = spec.suckerS;

    // Matrix bounds matching shader: x in [0.16..0.94], bottom-up y in [0.10..0.78]
    const gx0 = x + bw * 0.16;
    const gw = bw * 0.78;
    const gy0 = y + bh * (1 - 0.78);
    const gh = bh * 0.68;

    const axisFont = Math.max(8, Math.round(lblPx * 0.88));
    ctx.font = `700 ${axisFont}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillStyle = '#94a3b8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`${rival.code} C`, gx0 + gw * 0.25, gy0 - 4);
    ctx.fillText(`${rival.code} D`, gx0 + gw * 0.75, gy0 - 4);

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('YOU C', gx0 - 6, gy0 + gh * 0.25);
    ctx.fillText('YOU D', gx0 - 6, gy0 + gh * 0.75);

    const cells: { cx: number; cy: number; title: string; pay: string; active: boolean }[] = [
      { cx: gx0 + gw * 0.25, cy: gy0 + gh * 0.25, title: 'COOP (R,R)', pay: `+${R} / +${R}`, active: state.activeCell === 'CC' },
      { cx: gx0 + gw * 0.75, cy: gy0 + gh * 0.25, title: 'SUCKER (S,T)', pay: `${S} / +${T}`, active: state.activeCell === 'CD' },
      { cx: gx0 + gw * 0.25, cy: gy0 + gh * 0.75, title: 'DUMP (T,S)', pay: `+${T} / ${S}`, active: state.activeCell === 'DC' },
      { cx: gx0 + gw * 0.75, cy: gy0 + gh * 0.75, title: 'NASH WAR (P,P)', pay: `${P >= 0 ? '+' : ''}${P} / ${P >= 0 ? '+' : ''}${P}`, active: state.activeCell === 'DD' },
    ];

    const cValFont = Math.max(10, Math.round(bh * (isPortrait ? 0.085 : 0.068)));
    const cSubFont = Math.max(8, Math.round(cValFont * 0.72));
    for (const cell of cells) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${cSubFont}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.fillStyle = cell.active ? '#f8fafc' : '#94a3b8';
      ctx.fillText(cell.title, cell.cx, cell.cy - cValFont * 0.65);
      ctx.font = `800 ${cValFont}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.fillStyle = cell.active ? '#ffffff' : '#cbd5e1';
      ctx.fillText(cell.pay, cell.cx, cell.cy + cSubFont * 0.65);
    }
  }

  // Pane C: Lower Oscilloscope Legend
  {
    const rc = layout.scopeRect;
    const x = uvToX(rc.x0);
    const y = uvToY(rc.y1);
    const bw = uvToX(rc.x1) - x;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 ${lblPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(isPortrait ? 'PROFIT ($M)' : copy.scopeTitle, x + 12, y + 7);

    const you = state.firms[0];
    const tft = state.firms.find((f) => f.strategy === 'tft') ?? state.firms[1];
    const shk = state.firms.find((f) => f.strategy === 'shark') ?? state.firms[2];
    ctx.textAlign = 'right';
    const lS = `● ${shk.code} $${Math.round(shk.capital)}M`;
    const lT = `● TFT $${Math.round(tft.capital)}M`;
    const lY = `● YOU $${Math.round(you.capital)}M`;
    ctx.fillStyle = '#fb7185';
    ctx.fillText(lS, x + bw - 12, y + 7);
    const wS = ctx.measureText(lS).width + 10;
    ctx.fillStyle = '#34d399';
    ctx.fillText(lT, x + bw - 12 - wS, y + 7);
    const wT = ctx.measureText(lT).width + 10;
    ctx.fillStyle = '#38bdf8';
    ctx.fillText(lY, x + bw - 12 - wS - wT, y + 7);
  }
}

export default function PrisonersMarket({ locale }: PrisonersMarketProps) {
  const copy = getCopy(locale);

  const [scenarioId, setScenarioId] = useState<MarketScenarioId>('chicken-game');
  const [cinemaMode, setCinemaMode] = useState(false);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(true);
  const [qualityPref, setQualityPref] = useState<QualityPreference>('auto');
  const [resolvedTier, setResolvedTier] = useState<ResolvedQualityTier>('high');
  const [webglError, setWebglError] = useState(false);
  const [toast, setToast] = useState('');

  const stateRef = useRef<MarketState>(createMarketState('chicken-game'));
  const rendererRef = useRef<PrisonersMarketRenderer | null>(null);
  const audioRef = useRef<MarketAudioEngine | null>(null);
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const uiCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const tierMonitorRef = useRef<AdaptiveTierMonitor | null>(null);
  const punchAlphaRef = useRef(0.95);

  const buildHud = (s: MarketState) => {
    const you = s.firms[0];
    const moatCost = 90 + you.moatLevel * 40;
    return {
      round: s.round,
      totalRounds: s.totalRounds,
      capital: Math.round(you.capital),
      rank: s.playerRank,
      coopRatePct: s.coopRatePct,
      moatLevel: you.moatLevel,
      moatCost,
      playerStance: s.playerStance,
      status: s.status,
      firms: s.firms.map((f) => ({ ...f })),
      labTemptation: s.labTemptation,
      labPunishment: s.labPunishment,
      labNoisePct: s.labNoisePct,
    };
  };

  const [hud, setHud] = useState(() => buildHud(stateRef.current));

  const syncHud = useCallback(() => {
    setHud(buildHud(stateRef.current));
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(''), 2500);
    return () => window.clearTimeout(id);
  }, [toast]);

  const handleReset = useCallback(
    (nextScenario: MarketScenarioId = scenarioId) => {
      stateRef.current = createMarketState(nextScenario);
      setScenarioId(nextScenario);
      setPaused(false);
      setToast('');
      syncHud();
    },
    [scenarioId, syncHud],
  );

  const handleAction = useCallback(
    (action: PlayerActionId) => {
      const s = stateRef.current;
      const ev = applyMarketAction(s, action);
      if (!ev) return;

      if (ev.type === 'moat-upgrade') {
        rendererRef.current?.emitMoatBurst(cinemaMode);
        audioRef.current?.playTone('moat');
        setToast(
          locale === 'ko'
            ? `🛡️ 브랜드 R&D 해자 ${ev.detail} 업그레이드! 마진 방어 강화`
            : `🛡️ Brand R&D Moat Upgraded to ${ev.detail}!`,
        );
      } else if (ev.type === 'stance-change') {
        // Resolve one round immediately on click so player feels instant 개이득/개손해 feedback!
        s.roundAccum = 0;
        const roundEvs = resolveMarketRound(s);
        if (roundEvs.length > 0) {
          rendererRef.current?.emitRoundSparks(s, cinemaMode);
          punchAlphaRef.current = 1.0;
        }
        const punch = describePayoffPunch(s.firms[0].lastDelta, s.activeCell, locale);
        audioRef.current?.playTone(
          s.firms[0].lastDelta >= 28 ? 'moat' : s.firms[0].lastDelta < 0 ? 'war' : 'coop',
        );
        setToast(punch.title);
      }
      syncHud();
    },
    [cinemaMode, locale, syncHud],
  );

  // Hotkeys 1-4 + Space
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === '1') handleAction('set-cooperate');
      else if (e.key === '2') handleAction('set-defect');
      else if (e.key === '3') handleAction('set-tft');
      else if (e.key === '4') handleAction('invest-moat');
      else if (e.key === ' ') {
        e.preventDefault();
        stateRef.current.paused = !stateRef.current.paused;
        setPaused(stateRef.current.paused);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleAction]);

  useEffect(() => {
    const audio = new MarketAudioEngine();
    audio.setMuted(true);
    audioRef.current = audio;
    return () => {
      audio.dispose();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    audioRef.current?.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    const hints = detectDeviceHints();
    const initial = resolveQualityTier(qualityPref, hints);
    setResolvedTier(initial);
    tierMonitorRef.current = new AdaptiveTierMonitor(initial);
  }, [qualityPref]);

  // WebGL 2 + Main RAF loop
  useEffect(() => {
    const glCanvas = glCanvasRef.current;
    const uiCanvas = uiCanvasRef.current;
    if (!glCanvas || !uiCanvas) return;

    let renderer: PrisonersMarketRenderer;
    try {
      renderer = new PrisonersMarketRenderer(glCanvas);
      rendererRef.current = renderer;
      setWebglError(false);
    } catch {
      setWebglError(true);
      return;
    }

    const uiCtx = uiCanvas.getContext('2d');
    let rafId = 0;
    let lastTs = performance.now();
    let hudAccum = 0;

    const handleEvents = (evs: MarketEvent[]) => {
      for (const ev of evs) {
        if (ev.type === 'round') {
          renderer.emitRoundSparks(stateRef.current, cinemaMode);
          punchAlphaRef.current = 1.0;
          audioRef.current?.playTone(
            stateRef.current.activeCell === 'CC'
              ? 'coop'
              : stateRef.current.activeCell === 'DD'
                ? 'war'
                : 'defect',
          );
        } else if (ev.type === 'grim-triggered') {
          audioRef.current?.playTone('war');
          setToast(
            locale === 'ko'
              ? '🔥 원한 보복(Grim Trigger) 발동! 영구 출혈 보복 시작!'
              : '🔥 Grim Trigger Activated! Permanent Price War Retaliation!',
          );
        }
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const monitor = tierMonitorRef.current;
      let activeTier = resolvedTier;
      if (monitor && monitor.record(dt, qualityPref === 'auto')) {
        activeTier = monitor.current;
        setResolvedTier(activeTier);
      }

      const profile = QUALITY_PROFILES[activeTier];
      const dpr = Math.min(window.devicePixelRatio || 1, profile.dprCap);
      const rect = glCanvas.getBoundingClientRect();
      const targetW = Math.max(2, Math.round(rect.width * dpr));
      const targetH = Math.max(2, Math.round(rect.height * dpr));
      if (glCanvas.width !== targetW || glCanvas.height !== targetH) {
        glCanvas.width = targetW;
        glCanvas.height = targetH;
      }
      if (uiCanvas.width !== targetW || uiCanvas.height !== targetH) {
        uiCanvas.width = targetW;
        uiCanvas.height = targetH;
      }

      const s = stateRef.current;
      const evs = stepMarketState(s, dt);
      if (evs.length > 0) handleEvents(evs);

      punchAlphaRef.current = Math.max(0, punchAlphaRef.current - dt * 0.72);
      renderer.render(s, dt, cinemaMode, activeTier, dpr);
      if (uiCtx) {
        drawOverlay(uiCtx, targetW, targetH, s, cinemaMode, locale, copy, punchAlphaRef.current);
      }

      hudAccum += dt;
      if (hudAccum >= 0.14 || evs.length > 0) {
        hudAccum = 0;
        syncHud();
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [cinemaMode, copy, locale, qualityPref, resolvedTier, syncHud]);

  const handleCanvasClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const u = (e.clientX - rect.left) / Math.max(rect.width, 1);
      const v = 1 - (e.clientY - rect.top) / Math.max(rect.height, 1);
      let bestId = -1;
      let bestD = 0.085;
      for (let i = 1; i < 6; i++) {
        const pos = getFirmNodeUv(i, cinemaMode);
        const d = Math.hypot(u - pos.u, v - pos.v);
        if (d < bestD) {
          bestD = d;
          bestId = i;
        }
      }
      if (bestId >= 1) {
        selectFocusRival(stateRef.current, bestId);
        syncHud();
      }
    },
    [cinemaMode, syncHud],
  );

  const winner = [...hud.firms].sort((a, b) => b.capital - a.capital)[0];

  return (
    <section className="mx-auto w-full max-w-6xl space-y-4">
      {/* Top Scenario & Mode Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {MARKET_SCENARIOS.map((sc) => {
            const active = sc.id === scenarioId;
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => handleReset(sc.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-card text-foreground hover:bg-accent'
                }`}
              >
                {sc.id === 'chicken-game' && <Swords className="h-3.5 w-3.5" />}
                {sc.id === 'axelrod-arena' && <Trophy className="h-3.5 w-3.5" />}
                {sc.id === 'opec-cartel' && <Fuel className="h-3.5 w-3.5" />}
                {sc.id === 'free-game-theory-lab' && <FlaskConical className="h-3.5 w-3.5" />}
                <span>{locale === 'ko' ? sc.labelKo : sc.labelEn}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-accent"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            <span>{muted ? copy.soundOff : copy.soundOn}</span>
          </button>

          <button
            type="button"
            onClick={() => setCinemaMode((c) => !c)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              cinemaMode
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-card text-foreground hover:bg-accent'
            }`}
          >
            <Clapperboard className="h-3.5 w-3.5" />
            <span>{cinemaMode ? copy.standard : copy.cinema}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setQualityPref((q) => (q === 'auto' ? 'high' : q === 'high' ? 'low' : 'auto'))
            }
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-accent"
          >
            <Activity className="h-3.5 w-3.5" />
            <span>
              {qualityPref === 'auto'
                ? `${copy.qualityAuto} (${resolvedTier.toUpperCase()})`
                : qualityPref === 'high'
                  ? copy.qualityHigh
                  : copy.qualityLow}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              stateRef.current.paused = !stateRef.current.paused;
              setPaused(stateRef.current.paused);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-accent"
          >
            {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            <span>{paused ? copy.resume : copy.pause}</span>
          </button>

          <button
            type="button"
            onClick={() => handleReset(scenarioId)}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-accent"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{copy.reset}</span>
          </button>
        </div>
      </div>

      {/* Live Game-Theory KPI Strip */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <div className="rounded-xl border border-border bg-card px-3.5 py-2.5">
          <p className="text-xs font-medium text-muted-foreground">{copy.round}</p>
          <p className="font-mono text-lg font-bold text-foreground">
            R{hud.round} / {hud.totalRounds}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card px-3.5 py-2.5">
          <p className="text-xs font-medium text-muted-foreground">{copy.capital}</p>
          <p className="font-mono text-lg font-bold text-chart-2">${hud.capital}M</p>
        </div>
        <div className="rounded-xl border border-border bg-card px-3.5 py-2.5">
          <p className="text-xs font-medium text-muted-foreground">{copy.rank}</p>
          <p className="font-mono text-lg font-bold text-warning">#{hud.rank} / 6</p>
        </div>
        <div className="rounded-xl border border-border bg-card px-3.5 py-2.5">
          <p className="text-xs font-medium text-muted-foreground">{copy.coopRate}</p>
          <p
            className={`font-mono text-lg font-bold ${
              hud.coopRatePct < 45
                ? 'text-destructive'
                : hud.coopRatePct < 70
                  ? 'text-warning'
                  : 'text-snake-jade'
            }`}
          >
            {hud.coopRatePct}%
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card px-3.5 py-2.5">
          <p className="text-xs font-medium text-muted-foreground">{copy.moat}</p>
          <p className="font-mono text-lg font-bold text-foreground">LV.{hud.moatLevel} / 3</p>
        </div>
      </div>

      {/* 4-Pass WebGL 2 Strategic War Room Stage */}
      <div
        className={
          cinemaMode
            ? 'relative mx-auto h-160 w-full max-w-sm overflow-hidden rounded-2xl border border-border bg-abyss-night shadow-xl'
            : 'relative aspect-video w-full overflow-hidden rounded-2xl border border-border bg-abyss-night shadow-xl'
        }
      >
        {webglError ? (
          <div className="flex h-full items-center justify-center p-6 text-sm text-destructive">
            {copy.webglFallback}
          </div>
        ) : (
          <>
            <canvas ref={glCanvasRef} className="absolute inset-0 h-full w-full" />
            <canvas
              ref={uiCanvasRef}
              onClick={handleCanvasClick}
              className="absolute inset-0 h-full w-full cursor-pointer"
            />
          </>
        )}

        {toast && (
          <div className="pointer-events-none absolute left-1/2 top-11 z-10 -translate-x-1/2 rounded-full border border-chart-2/40 bg-abyss-night/90 px-4 py-1.5 text-xs font-semibold text-primary-foreground shadow-lg">
            {toast}
          </div>
        )}

        {hud.status === 'finished' && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-abyss-night/85 p-6 text-center backdrop-blur-sm">
            <Crown className="mb-3 h-12 w-12 text-warning" />
            <h3 className="text-xl font-bold text-primary-foreground">{copy.finishedTitle}</h3>
            <p className="mt-2 font-mono text-sm text-muted-foreground">
              Champion: {locale === 'ko' ? winner.nameKo : winner.nameEn} (${Math.round(winner.capital)}M) · Your Rank #{hud.rank} (${hud.capital}M)
            </p>
            <button
              type="button"
              onClick={() => handleReset(scenarioId)}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{copy.replay}</span>
            </button>
          </div>
        )}
      </div>

      {/* CEO Strategy Command Deck */}
      <div className="space-y-2.5 rounded-2xl border border-border bg-card p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-foreground">
            <span className="rounded bg-primary/15 px-2 py-0.5 font-mono text-primary">
              CEO STANCE: {hud.playerStance}
            </span>
            <span className="font-mono text-muted-foreground">
              {locale === 'ko'
                ? '상대 기업 노드를 클릭하면 2×2 내시 보수 행렬이 전환됩니다'
                : 'Click any rival node to inspect its 2×2 Nash Payoff Matrix'}
            </span>
          </div>
          <span className="text-xs text-muted-foreground">{copy.hotkeyHint}</span>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <button
            type="button"
            disabled={hud.status !== 'running'}
            onClick={() => handleAction('set-cooperate')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition-colors disabled:opacity-40 ${
              hud.playerStance === 'C'
                ? 'border-snake-jade bg-snake-jade text-abyss-night'
                : 'border-snake-jade/40 bg-snake-jade/15 text-snake-jade hover:bg-snake-jade/25'
            }`}
          >
            <Handshake className="h-4 w-4" />
            <span>{copy.coopBtn}</span>
          </button>

          <button
            type="button"
            disabled={hud.status !== 'running'}
            onClick={() => handleAction('set-defect')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition-colors disabled:opacity-40 ${
              hud.playerStance === 'D'
                ? 'border-destructive bg-destructive text-primary-foreground'
                : 'border-destructive/40 bg-destructive/15 text-destructive hover:bg-destructive/25'
            }`}
          >
            <Flame className="h-4 w-4" />
            <span>{copy.defectBtn}</span>
          </button>

          <button
            type="button"
            disabled={hud.status !== 'running'}
            onClick={() => handleAction('set-tft')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition-colors disabled:opacity-40 ${
              hud.playerStance === 'TFT'
                ? 'border-chart-2 bg-chart-2 text-abyss-night'
                : 'border-chart-2/40 bg-chart-2/15 text-chart-2 hover:bg-chart-2/25'
            }`}
          >
            <Scale className="h-4 w-4" />
            <span>{copy.tftBtn}</span>
          </button>

          <button
            type="button"
            disabled={hud.moatLevel >= 3 || hud.capital < hud.moatCost || hud.status !== 'running'}
            onClick={() => handleAction('invest-moat')}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-warning/40 bg-warning/15 px-3 py-2.5 text-xs font-bold text-warning transition-colors hover:bg-warning/25 disabled:opacity-40"
          >
            {hud.moatLevel >= 3 ? <Sparkles className="h-4 w-4" /> : <Shield className="h-4 w-4" />}
            <span>
              {copy.moatBtn}
              {hud.moatLevel < 3 ? ` ($${hud.moatCost}M)` : ' (MAX)'}
            </span>
          </button>
        </div>
      </div>

      {/* Free Game-Theory Lab Sandbox Sliders */}
      {scenarioId === 'free-game-theory-lab' && (
        <div className="grid grid-cols-1 gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-3">
          <label className="space-y-1 text-xs">
            <span className="flex justify-between font-medium text-foreground">
              <span>{copy.labTempt}</span>
              <span className="font-mono">+${hud.labTemptation}M</span>
            </span>
            <input
              type="range"
              min={36}
              max={80}
              step={2}
              value={hud.labTemptation}
              onChange={(e) => {
                stateRef.current.labTemptation = Number(e.target.value);
                syncHud();
              }}
              className="w-full accent-primary"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="flex justify-between font-medium text-foreground">
              <span>{copy.labPunish}</span>
              <span className="font-mono">${hud.labPunishment}M</span>
            </span>
            <input
              type="range"
              min={-10}
              max={20}
              step={2}
              value={hud.labPunishment}
              onChange={(e) => {
                stateRef.current.labPunishment = Number(e.target.value);
                syncHud();
              }}
              className="w-full accent-primary"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="flex justify-between font-medium text-foreground">
              <span>{copy.labNoise}</span>
              <span className="font-mono">{hud.labNoisePct}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={25}
              step={1}
              value={hud.labNoisePct}
              onChange={(e) => {
                stateRef.current.labNoisePct = Number(e.target.value);
                syncHud();
              }}
              className="w-full accent-primary"
            />
          </label>
        </div>
      )}
    </section>
  );
}
