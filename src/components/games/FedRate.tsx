import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Banknote,
  Building,
  Clapperboard,
  Flame,
  FlaskConical,
  Landmark,
  Megaphone,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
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
  CPI_TARGET,
  FED_SCENARIOS,
  TENOR_LABELS,
  UNEMP_TARGET,
  applyFedAction,
  createFedState,
  formatFedQuarter,
  getFedScenario,
  stepFedState,
  type FedActionId,
  type FedEvent,
  type FedScenarioId,
  type FedState,
} from '../../lib/games/fed-rate';
import {
  FedRateRenderer,
  cpiToNorm,
  getFedLayout,
  unempToNorm,
} from '../../lib/games/fed-rate-renderer';

export interface FedRateProps {
  locale: Locale;
}

interface Copy {
  quarter: string;
  fedFunds: string;
  cpi: string;
  unemp: string;
  bankStress: string;
  sp500: string;
  hikeBtn: string;
  cutBtn: string;
  balanceBtn: string;
  hawkBtn: string;
  doveBtn: string;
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
  labShock: string;
  labSticky: string;
  labSpirits: string;
  softLandingTitle: string;
  crashTitle: string;
  replay: string;
  webglFallback: string;
  hotkeyHint: string;
  yieldTitle: string;
  phillipsTitle: string;
  scopeTitle: string;
  targetZone: string;
}

const KO_COPY: Copy = {
  quarter: 'FOMC 분기',
  fedFunds: '기준금리',
  cpi: '소비자물가 CPI',
  unemp: '실업률 U3',
  bankStress: '은행 스트레스',
  sp500: 'S&P 500',
  hikeBtn: '빅스텝 +50bp',
  cutBtn: '금리인하 -50bp',
  balanceBtn: '유동성',
  hawkBtn: '매파 발언',
  doveBtn: '비둘기 발언',
  pause: '일시정지',
  resume: '재개',
  reset: '초기화',
  cinema: '9:16 쇼츠',
  standard: '16:9 표준',
  soundOn: '알림음 켜짐',
  soundOff: '음소거',
  qualityAuto: '화질 자동',
  qualityHigh: '고화질',
  qualityLow: '절전',
  labShock: '공급 충격 강도',
  labSticky: '임금·물가 경직성',
  labSpirits: '시장 변동성 배율',
  softLandingTitle: '연착륙 임기 완수 · FOMC 듀얼 맨데이트 방어',
  crashTitle: '거시경제 위기 · 경착륙 발생',
  replay: '다시 FOMC 지휘하기',
  webglFallback: 'WebGL 2 컨텍스트를 초기화할 수 없습니다.',
  hotkeyHint: '단축키: 1 +50bp · 2 -50bp · 3 QE/QT · 4 매파 · 5 비둘기',
  yieldTitle: '미국채 수익률 곡선 (YIELD CURVE)',
  phillipsTitle: '필립스 곡선 · 연착륙 표적 (CPI 2% / 실업 4%)',
  scopeTitle: 'FOMC MACRO OSCILLOSCOPE',
  targetZone: '연착륙 표적 (2%/4%)',
};

const EN_COPY: Copy = {
  quarter: 'FOMC QUARTER',
  fedFunds: 'FED FUNDS',
  cpi: 'CPI INFLATION',
  unemp: 'UNEMPLOYMENT',
  bankStress: 'BANK STRESS',
  sp500: 'S&P 500',
  hikeBtn: 'Hike +50bp',
  cutBtn: 'Cut -50bp',
  balanceBtn: 'Balance',
  hawkBtn: 'Hawk Speech',
  doveBtn: 'Dove Speech',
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
  labShock: 'Supply Shock',
  labSticky: 'Wage Stickiness',
  labSpirits: 'Animal Spirits',
  softLandingTitle: 'SOFT LANDING ACHIEVED · TERM COMPLETE',
  crashTitle: 'HARD LANDING · MACRO CRISIS',
  replay: 'Chair Again',
  webglFallback: 'WebGL 2 context is unavailable on this browser.',
  hotkeyHint: 'Hotkeys: 1 +50bp · 2 -50bp · 3 QE/QT · 4 Hawk · 5 Dove',
  yieldTitle: 'U.S. TREASURY YIELD CURVE',
  phillipsTitle: 'PHILLIPS PHASE RADAR (CPI 2% / U3 4%)',
  scopeTitle: 'FOMC MACRO OSCILLOSCOPE',
  targetZone: 'TARGET (2%/4%)',
};

function getCopy(locale: Locale): Copy {
  return locale === 'ko' ? KO_COPY : EN_COPY;
}

class FedAudioEngine {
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

  public playCue(kind: 'hike' | 'cut' | 'alert' | 'speech'): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (kind === 'hike') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.18);
    } else if (kind === 'cut') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.18);
    } else if (kind === 'speech') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(760, now);
      osc.frequency.exponentialRampToValueAtTime(540, now + 0.14);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.24);
    }
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.27);
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

function drawOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: FedState,
  isPortrait: boolean,
  locale: Locale,
  copy: Copy,
): void {
  ctx.clearRect(0, 0, w, h);
  const layout = getFedLayout(isPortrait);
  const uvToX = (u: number) => u * w;
  const uvToY = (v: number) => (1 - v) * h;

  // Top Header Strip
  const headerH = h * 0.064;
  ctx.fillStyle = 'rgba(4, 10, 20, 0.78)';
  ctx.fillRect(0, 0, w, headerH);
  const spec = getFedScenario(state.scenarioId);
  const scTitle = locale === 'ko' ? spec.labelKo : spec.labelEn;
  const hFont = Math.max(11, Math.round(w * (isPortrait ? 0.028 : 0.013)));
  ctx.font = `700 ${hFont}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillStyle = '#94a3b8';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    isPortrait ? `FOMC · ${scTitle}` : `OIYO FOMC DESK · ${scTitle}`,
    w * 0.032,
    headerH * 0.5,
  );

  ctx.textAlign = 'right';
  const alertTxt =
    state.alertCode === 'bank-run'
      ? isPortrait
        ? '🚨 BANK STRESS'
        : '🚨 REGIONAL BANK LIQUIDITY STRESS'
      : state.alertCode === 'spiral'
        ? isPortrait
          ? `🔥 CPI ${state.cpi.toFixed(1)}%`
          : `🔥 WAGE-PRICE SPIRAL · CPI ${state.cpi.toFixed(1)}%`
        : state.alertCode === 'inversion'
          ? isPortrait
            ? `⚠ 10Y-2Y ${state.spread10y2y.toFixed(2)}%`
            : `⚠ YIELD CURVE INVERTED (${state.spread10y2y.toFixed(2)}%)`
          : `${formatFedQuarter(state)} · CRED ${Math.round(state.credibility)}%`;
  ctx.fillStyle =
    state.alertCode === 'bank-run' || state.alertCode === 'spiral'
      ? '#fb7185'
      : state.alertCode === 'inversion' || state.alertCode === 'recession'
        ? '#fbbf24'
        : '#34d399';
  ctx.fillText(alertTxt, w * 0.968, headerH * 0.5);

  const lblPx = Math.max(9, Math.round(h * (isPortrait ? 0.0145 : 0.016)));

  // Pane A: Yield Curve labels + 10Y-2Y spread badge
  {
    const rc = layout.yieldRect;
    const x = uvToX(rc.x0);
    const y = uvToY(rc.y1);
    const bw = uvToX(rc.x1) - x;
    const bh = uvToY(rc.y0) - y;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 ${lblPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(isPortrait ? 'YIELD CURVE' : copy.yieldTitle, x + 12, y + 8);

    ctx.textAlign = 'right';
    const inv = state.spread10y2y < -0.05;
    ctx.fillStyle = inv ? '#fb7185' : '#34d399';
    ctx.fillText(
      `10Y-2Y ${state.spread10y2y >= 0 ? '+' : ''}${state.spread10y2y.toFixed(2)}%${inv ? ' INV' : ''}`,
      x + bw - 12,
      y + 8,
    );

    // 6 Tenor labels & live yield values
    const tFont = Math.max(9, Math.round(lblPx * 0.92));
    ctx.font = `700 ${tFont}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.textAlign = 'center';
    for (let k = 0; k < 6; k++) {
      const kx = x + bw * (0.07 + (k / 5) * 0.86);
      const yNorm = Math.max(0.02, Math.min(0.98, state.yieldCurve[k] / 10.0));
      const ky = y + bh * (1 - (0.16 + yNorm * 0.64));
      ctx.fillStyle = '#cbd5e1';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${state.yieldCurve[k].toFixed(1)}%`, kx, ky - 7);
      ctx.fillStyle = '#64748b';
      ctx.textBaseline = 'top';
      ctx.fillText(TENOR_LABELS[k], kx, y + bh - tFont - 5);
    }
  }

  // Pane B: Phillips Curve Radar labels
  {
    const rc = layout.phillipsRect;
    const x = uvToX(rc.x0);
    const y = uvToY(rc.y1);
    const bw = uvToX(rc.x1) - x;
    const bh = uvToY(rc.y0) - y;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 ${lblPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(isPortrait ? 'PHILLIPS RADAR' : copy.phillipsTitle, x + 12, y + 8);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#38bdf8';
    ctx.fillText(
      `GDP ${state.gdpGrowth >= 0 ? '+' : ''}${state.gdpGrowth.toFixed(1)}% · ${state.balanceMode.toUpperCase()}`,
      x + bw - 12,
      y + 8,
    );

    // Bullseye label & live cursor readout
    const bx = x + bw * cpiToNorm(CPI_TARGET);
    const by = y + bh * (1 - unempToNorm(UNEMP_TARGET));
    ctx.font = `700 ${Math.max(8, lblPx - 1)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillStyle = 'rgba(52, 211, 153, 0.9)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(copy.targetZone, bx + 14, by);

    const cx = x + bw * cpiToNorm(state.cpi);
    const cy = y + bh * (1 - unempToNorm(state.unemp));
    const pill = `CPI ${state.cpi.toFixed(1)}% / U3 ${state.unemp.toFixed(1)}%`;
    const pw = ctx.measureText(pill).width + 10;
    const ph = lblPx + 5;
    const px = Math.min(x + bw - pw - 8, Math.max(x + 8, cx - pw * 0.5));
    const py = Math.max(y + 28, cy - ph - 10);
    ctx.fillStyle = 'rgba(4, 12, 24, 0.86)';
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 4);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.fillText(pill, px + pw * 0.5, py + ph * 0.52);

    // Axis corner hints
    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText('CPI INFLATION →', x + bw - 10, y + bh - 6);
    ctx.textAlign = 'left';
    ctx.fillText('↑ UNEMP', x + 10, y + bh - 6);
  }

  // Pane C: Lower Oscilloscope Labels & Legend
  {
    const rc = layout.scopeRect;
    const x = uvToX(rc.x0);
    const y = uvToY(rc.y1);
    const bw = uvToX(rc.x1) - x;
    const bh = uvToY(rc.y0) - y;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 ${lblPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(isPortrait ? 'MACRO' : copy.scopeTitle, x + 12, y + 7);

    // Right legend
    ctx.textAlign = 'right';
    const lU = `● U3 ${state.unemp.toFixed(1)}%`;
    const lF = `● FF ${state.fedFunds.toFixed(2)}%`;
    const lC = `● CPI ${state.cpi.toFixed(1)}%`;
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(lU, x + bw - 12, y + 7);
    const wU = ctx.measureText(lU).width + 12;
    ctx.fillStyle = '#38bdf8';
    ctx.fillText(lF, x + bw - 12 - wU, y + 7);
    const wF = ctx.measureText(lF).width + 12;
    ctx.fillStyle = '#fb7185';
    ctx.fillText(lC, x + bw - 12 - wU - wF, y + 7);

    // 2.0% CPI Target Rail tag
    const railY = y + bh * (1 - (0.14 + (CPI_TARGET / 11.5) * 0.72));
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = '#34d399';
    ctx.fillText('2.0% TARGET', x + 12, railY - 3);
  }
}

export default function FedRate({ locale }: FedRateProps) {
  const copy = getCopy(locale);

  const [scenarioId, setScenarioId] = useState<FedScenarioId>('inflation-shock');
  const [cinemaMode, setCinemaMode] = useState(false);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(true);
  const [qualityPref, setQualityPref] = useState<QualityPreference>('auto');
  const [resolvedTier, setResolvedTier] = useState<ResolvedQualityTier>('high');
  const [webglError, setWebglError] = useState(false);
  const [toast, setToast] = useState('');

  const stateRef = useRef<FedState>(createFedState('inflation-shock'));
  const rendererRef = useRef<FedRateRenderer | null>(null);
  const audioRef = useRef<FedAudioEngine | null>(null);
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const uiCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const tierMonitorRef = useRef<AdaptiveTierMonitor | null>(null);

  const buildHud = (s: FedState) => ({
    quarterLabel: formatFedQuarter(s),
    fedFunds: s.fedFunds,
    effectiveRate: s.effectiveRate,
    cpi: s.cpi,
    unemp: s.unemp,
    bankStress: s.bankStress,
    sp500: Math.round(s.sp500),
    credibility: Math.round(s.credibility),
    bullseyeQ: s.bullseyeQuarters.toFixed(1),
    balanceMode: s.balanceMode,
    guidance: s.guidance,
    guidanceCooldown: s.guidanceCooldown,
    status: s.status,
    crashReason: s.crashReason,
    labSupplyShock: s.labSupplyShock,
    labStickiness: s.labStickiness,
    labAnimalSpirits: s.labAnimalSpirits,
  });

  const [hud, setHud] = useState(() => buildHud(stateRef.current));

  const syncHud = useCallback(() => {
    setHud(buildHud(stateRef.current));
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(''), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

  const handleReset = useCallback(
    (nextScenario: FedScenarioId = scenarioId) => {
      stateRef.current = createFedState(nextScenario);
      setScenarioId(nextScenario);
      setPaused(false);
      setToast('');
      syncHud();
    },
    [scenarioId, syncHud],
  );

  const handleAction = useCallback(
    (action: FedActionId) => {
      const s = stateRef.current;
      const ev = applyFedAction(s, action);
      if (!ev) return;

      if (ev.type === 'hike') {
        rendererRef.current?.emitPolicyBurst('hike', cinemaMode);
        audioRef.current?.playCue('hike');
        setToast(
          locale === 'ko'
            ? `📈 빅스텝 +50bp 인상 → 기준금리 ${ev.detail}`
            : `📈 +50bp Hike → Fed Funds ${ev.detail}`,
        );
      } else if (ev.type === 'cut') {
        rendererRef.current?.emitPolicyBurst('cut', cinemaMode);
        audioRef.current?.playCue('cut');
        setToast(
          locale === 'ko'
            ? `📉 긴급 인하 -50bp → 기준금리 ${ev.detail}`
            : `📉 -50bp Cut → Fed Funds ${ev.detail}`,
        );
      } else if (ev.type === 'balance-shift') {
        rendererRef.current?.emitPolicyBurst(ev.detail === 'QE' ? 'qe' : 'qt', cinemaMode);
        audioRef.current?.playCue(ev.detail === 'QE' ? 'cut' : 'hike');
        setToast(
          locale === 'ko'
            ? `💵 대차대조표 모드 전환 → ${ev.detail}`
            : `💵 Balance Sheet Mode → ${ev.detail}`,
        );
      } else if (ev.type === 'guidance') {
        audioRef.current?.playCue('speech');
        setToast(
          locale === 'ko'
            ? ev.detail === 'HAWKISH'
              ? '🎙️ 매파 연설: "고금리 장기화(Higher for Longer)"'
              : '🎙️ 비둘기파 연설: "연착륙 피벗(Pivot) 시사"'
            : `🎙️ Forward Guidance: ${ev.detail}`,
        );
      }
      syncHud();
    },
    [cinemaMode, locale, syncHud],
  );

  // Keyboard shortcuts 1..5 + Space
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === '1') handleAction('hike-50');
      else if (e.key === '2') handleAction('cut-50');
      else if (e.key === '3') handleAction('toggle-qe-qt');
      else if (e.key === '4') handleAction('guidance-hawk');
      else if (e.key === '5') handleAction('guidance-dove');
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
    const audio = new FedAudioEngine();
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

    let renderer: FedRateRenderer;
    try {
      renderer = new FedRateRenderer(glCanvas);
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

    const handleEvents = (evs: FedEvent[]) => {
      for (const ev of evs) {
        if (ev.type === 'inversion') {
          audioRef.current?.playCue('alert');
          setToast(
            locale === 'ko'
              ? `⚠ 장단기 금리 역전 발생 (10Y-2Y ${ev.detail})!`
              : `⚠ 10Y-2Y Yield Curve Inverted (${ev.detail})!`,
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
      const evs = stepFedState(s, dt);
      if (evs.length > 0) handleEvents(evs);

      renderer.render(s, dt, cinemaMode, activeTier, dpr);
      if (uiCtx) {
        drawOverlay(uiCtx, targetW, targetH, s, cinemaMode, locale, copy);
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

  return (
    <section className="mx-auto w-full max-w-6xl space-y-4">
      {/* Top Scenario & Mode Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {FED_SCENARIOS.map((sc) => {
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
                {sc.id === 'inflation-shock' && <Flame className="h-3.5 w-3.5" />}
                {sc.id === 'bank-crunch' && <Building className="h-3.5 w-3.5" />}
                {sc.id === 'stagflation' && <Landmark className="h-3.5 w-3.5" />}
                {sc.id === 'free-fomc-lab' && <FlaskConical className="h-3.5 w-3.5" />}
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

      {/* Live FOMC Macro KPI Strip */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
        <div className="rounded-xl border border-border bg-card px-3 py-2">
          <p className="text-xs font-medium text-muted-foreground">{copy.quarter}</p>
          <p className="font-mono text-base font-bold text-foreground">{hud.quarterLabel}</p>
        </div>
        <div className="rounded-xl border border-border bg-card px-3 py-2">
          <p className="text-xs font-medium text-muted-foreground">{copy.fedFunds}</p>
          <p className="font-mono text-base font-bold text-chart-2">{hud.fedFunds.toFixed(2)}%</p>
        </div>
        <div className="rounded-xl border border-border bg-card px-3 py-2">
          <p className="text-xs font-medium text-muted-foreground">{copy.cpi}</p>
          <p
            className={`font-mono text-base font-bold ${
              hud.cpi > 4.5
                ? 'text-destructive'
                : hud.cpi > 3.1
                  ? 'text-warning'
                  : 'text-snake-jade'
            }`}
          >
            {hud.cpi.toFixed(1)}%
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card px-3 py-2">
          <p className="text-xs font-medium text-muted-foreground">{copy.unemp}</p>
          <p
            className={`font-mono text-base font-bold ${
              hud.unemp > 6.2
                ? 'text-destructive'
                : hud.unemp > 5.0
                  ? 'text-warning'
                  : 'text-snake-jade'
            }`}
          >
            {hud.unemp.toFixed(1)}%
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card px-3 py-2">
          <p className="text-xs font-medium text-muted-foreground">{copy.bankStress}</p>
          <p
            className={`font-mono text-base font-bold ${
              hud.bankStress > 70
                ? 'text-destructive'
                : hud.bankStress > 45
                  ? 'text-warning'
                  : 'text-foreground'
            }`}
          >
            {Math.round(hud.bankStress)}%
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card px-3 py-2">
          <p className="text-xs font-medium text-muted-foreground">{copy.sp500}</p>
          <p className="font-mono text-base font-bold text-foreground">
            {hud.sp500.toLocaleString()}
          </p>
        </div>
      </div>

      {/* 4-Pass WebGL 2 Holographic FOMC Macro Deck */}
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
            <canvas ref={uiCanvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />
          </>
        )}

        {toast && (
          <div className="pointer-events-none absolute left-1/2 top-11 z-10 -translate-x-1/2 rounded-full border border-chart-2/40 bg-abyss-night/90 px-4 py-1.5 text-xs font-semibold text-primary-foreground shadow-lg">
            {toast}
          </div>
        )}

        {hud.status !== 'running' && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-abyss-night/85 p-6 text-center backdrop-blur-sm">
            {hud.status === 'soft-landing' ? (
              <ShieldCheck className="mb-3 h-12 w-12 text-snake-jade" />
            ) : (
              <AlertTriangle className="mb-3 h-12 w-12 text-destructive" />
            )}
            <h3 className="text-xl font-bold text-primary-foreground">
              {hud.status === 'soft-landing' ? copy.softLandingTitle : copy.crashTitle}
            </h3>
            <p className="mt-2 font-mono text-sm text-muted-foreground">
              CPI {hud.cpi.toFixed(1)}% · U3 {hud.unemp.toFixed(1)}% · Bullseye {hud.bullseyeQ}Q ·
              Credibility {hud.credibility}%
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

      {/* FOMC Chair Monetary Policy Desk */}
      <div className="space-y-2.5 rounded-2xl border border-border bg-card p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-foreground">
            <span className="rounded bg-primary/15 px-2 py-0.5 font-mono text-primary">
              FOMC CHAIR
            </span>
            <span className="font-mono text-muted-foreground">
              {locale === 'ko'
                ? `실효전달금리 ${hud.effectiveRate.toFixed(2)}% · 스탠스 ${hud.guidance.toUpperCase()} · 대차대조표 ${hud.balanceMode.toUpperCase()}`
                : `Effective Lagged Rate ${hud.effectiveRate.toFixed(2)}% · Stance ${hud.guidance.toUpperCase()} · Sheet ${hud.balanceMode.toUpperCase()}`}
            </span>
          </div>
          <span className="text-xs text-muted-foreground">{copy.hotkeyHint}</span>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <button
            type="button"
            disabled={hud.status !== 'running'}
            onClick={() => handleAction('hike-50')}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-chart-2/40 bg-chart-2/15 px-3 py-2.5 text-xs font-bold text-chart-2 transition-colors hover:bg-chart-2/25 disabled:opacity-40"
          >
            <TrendingUp className="h-4 w-4" />
            <span>{copy.hikeBtn}</span>
          </button>

          <button
            type="button"
            disabled={hud.status !== 'running'}
            onClick={() => handleAction('cut-50')}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-warning/40 bg-warning/15 px-3 py-2.5 text-xs font-bold text-warning transition-colors hover:bg-warning/25 disabled:opacity-40"
          >
            <TrendingDown className="h-4 w-4" />
            <span>{copy.cutBtn}</span>
          </button>

          <button
            type="button"
            disabled={hud.status !== 'running'}
            onClick={() => handleAction('toggle-qe-qt')}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-snake-jade/40 bg-snake-jade/15 px-3 py-2.5 text-xs font-bold text-snake-jade transition-colors hover:bg-snake-jade/25 disabled:opacity-40"
          >
            <Banknote className="h-4 w-4" />
            <span>
              {copy.balanceBtn}: {hud.balanceMode.toUpperCase()}
            </span>
          </button>

          <button
            type="button"
            disabled={hud.guidanceCooldown > 0 || hud.status !== 'running'}
            onClick={() => handleAction('guidance-hawk')}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-destructive/40 bg-destructive/15 px-3 py-2.5 text-xs font-bold text-destructive transition-colors hover:bg-destructive/25 disabled:opacity-40"
          >
            <Megaphone className="h-4 w-4" />
            <span>
              {copy.hawkBtn}
              {hud.guidanceCooldown > 0 ? ` (${hud.guidanceCooldown.toFixed(1)}s)` : ''}
            </span>
          </button>

          <button
            type="button"
            disabled={hud.guidanceCooldown > 0 || hud.status !== 'running'}
            onClick={() => handleAction('guidance-dove')}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-accent px-3 py-2.5 text-xs font-bold text-foreground transition-colors hover:opacity-90 disabled:opacity-40"
          >
            <Megaphone className="h-4 w-4" />
            <span>{copy.doveBtn}</span>
          </button>
        </div>
      </div>

      {/* Free FOMC Lab Sandbox Sliders */}
      {scenarioId === 'free-fomc-lab' && (
        <div className="grid grid-cols-1 gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-3">
          <label className="space-y-1 text-xs">
            <span className="flex justify-between font-medium text-foreground">
              <span>{copy.labShock}</span>
              <span className="font-mono">{hud.labSupplyShock.toFixed(1)}</span>
            </span>
            <input
              type="range"
              min={0}
              max={3.0}
              step={0.1}
              value={hud.labSupplyShock}
              onChange={(e) => {
                stateRef.current.labSupplyShock = Number(e.target.value);
                syncHud();
              }}
              className="w-full accent-primary"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="flex justify-between font-medium text-foreground">
              <span>{copy.labSticky}</span>
              <span className="font-mono">{hud.labStickiness.toFixed(1)}x</span>
            </span>
            <input
              type="range"
              min={0.4}
              max={1.8}
              step={0.1}
              value={hud.labStickiness}
              onChange={(e) => {
                stateRef.current.labStickiness = Number(e.target.value);
                syncHud();
              }}
              className="w-full accent-primary"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="flex justify-between font-medium text-foreground">
              <span>{copy.labSpirits}</span>
              <span className="font-mono">{hud.labAnimalSpirits.toFixed(1)}x</span>
            </span>
            <input
              type="range"
              min={0.5}
              max={1.8}
              step={0.1}
              value={hud.labAnimalSpirits}
              onChange={(e) => {
                stateRef.current.labAnimalSpirits = Number(e.target.value);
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
