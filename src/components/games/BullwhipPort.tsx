import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Anchor,
  Clapperboard,
  Cpu,
  FlaskConical,
  Pause,
  Plane,
  Play,
  Radio,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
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
  PORT_SCENARIOS,
  applyPortAction,
  createPortState,
  getPortScenario,
  stepPortState,
  type PortActionId,
  type PortEvent,
  type PortScenarioId,
  type PortState,
} from '../../lib/games/bullwhip-port';
import {
  BullwhipPortRenderer,
  getPortLayout,
} from '../../lib/games/bullwhip-port-renderer';

export interface BullwhipPortProps {
  locale: Locale;
}

interface Copy {
  week: string;
  bullwhip: string;
  ships: string;
  fillRate: string;
  cost: string;
  orderUpBtn: string;
  orderDownBtn: string;
  posOnBtn: string;
  posOffBtn: string;
  airBtn: string;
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
  labPanic: string;
  labPortCap: string;
  stabilizedTitle: string;
  gridlockTitle: string;
  replay: string;
  webglFallback: string;
  hotkeyHint: string;
  scopeTitle: string;
  legendFac: string;
  legendDist: string;
  legendRet: string;
}

const KO_COPY: Copy = {
  week: '공급망 주차',
  bullwhip: '채찍 지수 (Bullwhip)',
  ships: '항만 대기 선박',
  fillRate: '소매 충족률',
  cost: '누적 물류비용',
  orderUpBtn: '발주 +20%',
  orderDownBtn: '발주 -20% 감쇠',
  posOnBtn: '실시간 POS 공유 ON',
  posOffBtn: 'POS 공유 켜기',
  airBtn: '긴급 항공특송',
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
  labShock: '소매 수요 충격',
  labPanic: '패닉 발주 반응성',
  labPortCap: '항만 크레인 처리력',
  stabilizedTitle: '글로벌 공급망 방어 완료 · 채찍 파동 안정화',
  gridlockTitle: 'MEGA PORT GRIDLOCK · 항만 대적체 마비',
  replay: '다시 물류 지휘하기',
  webglFallback: 'WebGL 2 컨텍스트를 초기화할 수 없습니다.',
  hotkeyHint: '단축키: 1 발주+20% · 2 발주-20% · 3 POS 공유 · 4 항공특송',
  scopeTitle: 'BULLWHIP WAVE OSCILLOSCOPE (TEU / WK)',
  legendFac: '공장발주',
  legendDist: '도매발주',
  legendRet: '소매수요',
};

const EN_COPY: Copy = {
  week: 'SCM WEEK',
  bullwhip: 'BULLWHIP RATIO',
  ships: 'WAITING SHIPS',
  fillRate: 'FILL RATE',
  cost: 'LOGISTICS COST',
  orderUpBtn: 'Order +20%',
  orderDownBtn: 'Dampen -20%',
  posOnBtn: 'POS Sync LIVE',
  posOffBtn: 'Share POS Data',
  airBtn: 'Air Freight',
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
  labShock: 'Retail Demand Shock',
  labPanic: 'Panic Order Gain',
  labPortCap: 'Port Crane Capacity',
  stabilizedTitle: 'SUPPLY CHAIN STABILIZED · BULLWHIP TAMED',
  gridlockTitle: 'MEGA PORT GRIDLOCK · MARITIME COLLAPSE',
  replay: 'Command Again',
  webglFallback: 'WebGL 2 context is unavailable on this browser.',
  hotkeyHint: 'Hotkeys: 1 Order+ · 2 Dampen- · 3 POS Share · 4 Air Freight',
  scopeTitle: 'BULLWHIP WAVE OSCILLOSCOPE (TEU / WK)',
  legendFac: 'Factory',
  legendDist: 'Dist',
  legendRet: 'Retail',
};

function getCopy(locale: Locale): Copy {
  return locale === 'ko' ? KO_COPY : EN_COPY;
}

class PortAudioEngine {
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

  public playCue(kind: 'pos' | 'air' | 'horn' | 'click'): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (kind === 'horn') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(118, now);
      osc.frequency.exponentialRampToValueAtTime(104, now + 0.35);
    } else if (kind === 'air') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(960, now + 0.22);
    } else if (kind === 'pos') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(1120, now + 0.16);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(500, now);
      osc.frequency.exponentialRampToValueAtTime(380, now + 0.1);
    }
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.38);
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
  state: PortState,
  isPortrait: boolean,
  locale: Locale,
  copy: Copy,
): void {
  ctx.clearRect(0, 0, w, h);
  const layout = getPortLayout(isPortrait);
  const uvToX = (u: number) => u * w;
  const uvToY = (v: number) => (1 - v) * h;

  // Top Header Strip
  const headerH = h * 0.064;
  ctx.fillStyle = 'rgba(4, 10, 20, 0.78)';
  ctx.fillRect(0, 0, w, headerH);
  const spec = getPortScenario(state.scenarioId);
  const scTitle = locale === 'ko' ? spec.labelKo : spec.labelEn;
  const hFont = Math.max(11, Math.round(w * (isPortrait ? 0.028 : 0.013)));
  ctx.font = `700 ${hFont}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillStyle = '#94a3b8';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    isPortrait ? `SCM · ${scTitle}` : `OIYO MARITIME SCM · ${scTitle}`,
    w * 0.032,
    headerH * 0.5,
  );

  ctx.textAlign = 'right';
  const alertTxt = state.canalBlocked
    ? isPortrait
      ? '🚨 CANAL BLOCKED'
      : '🚨 SUEZ CANAL BLOCKED · PORT CAP 34%'
    : state.alertCode === 'bullwhip'
      ? isPortrait
        ? `⚡ WHIP ${state.bullwhipRatio.toFixed(1)}x`
        : `⚡ BULLWHIP AMPLIFICATION ${state.bullwhipRatio.toFixed(2)}x`
      : `WK ${Math.floor(state.week)} · ${state.posShared ? 'POS SYNC ON' : 'INFO LAG'}`;
  ctx.fillStyle = state.canalBlocked
    ? '#fb7185'
    : state.alertCode === 'bullwhip'
      ? '#fbbf24'
      : '#34d399';
  ctx.fillText(alertTxt, w * 0.968, headerH * 0.5);

  // POS Data Bus badge when active
  if (state.posShared && !isPortrait) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.font = `700 ${Math.max(9, Math.round(h * 0.0145))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillStyle = '#2dd4bf';
    ctx.fillText('📡 REAL-TIME POS DATA BUS SYNCHRONIZED', w * 0.5, uvToY(0.908));
  }

  // 4 Supply-Chain Tier Telemetry Overlays
  const tierIcons = ['🏭', '⚓', '📦', '🛒'];
  for (let i = 0; i < 4; i++) {
    const rc = layout.tierRects[i];
    const tr = state.tiers[i];
    const x = uvToX(rc.x0);
    const y = uvToY(rc.y1);
    const bw = uvToX(rc.x1) - x;
    const bh = uvToY(rc.y0) - y;

    const titlePx = Math.max(10, Math.round(bh * (isPortrait ? 0.095 : 0.072)));
    const valPx = Math.max(12, Math.round(bh * (isPortrait ? 0.13 : 0.105)));
    const subPx = Math.max(9, Math.round(bh * (isPortrait ? 0.078 : 0.058)));

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 ${titlePx}px ui-sans-serif, system-ui, sans-serif`;
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(`${tierIcons[i]} ${locale === 'ko' ? tr.nameKo : tr.nameEn}`, x + 10, y + 9);

    // Order Rate badge top-right
    ctx.textAlign = 'right';
    ctx.font = `700 ${subPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillStyle = tr.orderRate > 190 ? '#fb7185' : '#38bdf8';
    ctx.fillText(`ORD ${Math.round(tr.orderRate)}`, x + bw - 10, y + 11);

    // Central high-contrast dark glass inventory readout
    const pillW = bw * 0.78;
    const pillH = valPx + subPx + 14;
    const px = x + (bw - pillW) * 0.5;
    const py = y + bh * 0.42;
    ctx.fillStyle = 'rgba(4, 12, 24, 0.82)';
    ctx.beginPath();
    ctx.roundRect(px, py, pillW, pillH, 6);
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = `800 ${valPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillStyle = tr.backlog > 25 ? '#fb7185' : '#f8fafc';
    ctx.fillText(`INV ${Math.round(tr.inventory)}`, x + bw * 0.5, py + 5);

    ctx.font = `700 ${subPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    if (i === 1) {
      ctx.fillStyle = state.shipsWaiting > 16 ? '#fb7185' : '#fbbf24';
      ctx.fillText(
        `SHIPS ${Math.round(state.shipsWaiting)} · CAP ${Math.round(tr.throughput)}`,
        x + bw * 0.5,
        py + valPx + 7,
      );
    } else {
      ctx.fillStyle = tr.backlog > 10 ? '#fb7185' : '#34d399';
      ctx.fillText(
        tr.backlog > 10 ? `BACKLOG -${Math.round(tr.backlog)}` : `FLOW ${Math.round(tr.throughput)}/wk`,
        x + bw * 0.5,
        py + valPx + 7,
      );
    }
  }

  // Lower Bullwhip Oscilloscope Labels & Legend
  const sr = layout.scopeRect;
  const rx = uvToX(sr.x0);
  const ry = uvToY(sr.y1);
  const rw = uvToX(sr.x1) - rx;
  const lblPx = Math.max(9, Math.round(h * (isPortrait ? 0.0145 : 0.016)));

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `700 ${lblPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillStyle = '#94a3b8';
  ctx.fillText(isPortrait ? 'BULLWHIP' : copy.scopeTitle, rx + 12, ry + 7);

  ctx.textAlign = 'right';
  const lRet = `● ${copy.legendRet} ${Math.round(state.retailDemand)}`;
  const lDist = `● ${copy.legendDist} ${Math.round(state.tiers[2].orderRate)}`;
  const lFac = `● ${copy.legendFac} ${Math.round(state.tiers[0].orderRate)}`;
  ctx.fillStyle = '#34d399';
  ctx.fillText(lRet, rx + rw - 12, ry + 7);
  const wRet = ctx.measureText(lRet).width + 10;
  ctx.fillStyle = '#fbbf24';
  ctx.fillText(lDist, rx + rw - 12 - wRet, ry + 7);
  const wDist = ctx.measureText(lDist).width + 10;
  ctx.fillStyle = '#fb7185';
  ctx.fillText(lFac, rx + rw - 12 - wRet - wDist, ry + 7);
}

export default function BullwhipPort({ locale }: BullwhipPortProps) {
  const copy = getCopy(locale);

  const [scenarioId, setScenarioId] = useState<PortScenarioId>('suez-evergreen');
  const [cinemaMode, setCinemaMode] = useState(false);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(true);
  const [qualityPref, setQualityPref] = useState<QualityPreference>('auto');
  const [resolvedTier, setResolvedTier] = useState<ResolvedQualityTier>('high');
  const [webglError, setWebglError] = useState(false);
  const [toast, setToast] = useState('');

  const stateRef = useRef<PortState>(createPortState('suez-evergreen'));
  const rendererRef = useRef<BullwhipPortRenderer | null>(null);
  const audioRef = useRef<PortAudioEngine | null>(null);
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const uiCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const tierMonitorRef = useRef<AdaptiveTierMonitor | null>(null);

  const buildHud = (s: PortState) => ({
    week: Math.floor(s.week),
    durationWeeks: s.durationWeeks,
    bullwhipRatio: s.bullwhipRatio,
    shipsWaiting: Math.round(s.shipsWaiting),
    maxShips: s.maxShipsGridlock,
    fillRatePct: Math.round(s.fillRatePct),
    totalCostK: Math.round(s.totalCostK),
    orderPolicyPct: Math.round(s.orderPolicyMult * 100),
    posShared: s.posShared,
    airBudget: s.airBudget,
    airBudgetMax: s.airBudgetMax,
    status: s.status,
    labDemandShock: s.labDemandShock,
    labPanicGain: s.labPanicGain,
    labPortCapMult: s.labPortCapMult,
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
    (nextScenario: PortScenarioId = scenarioId) => {
      stateRef.current = createPortState(nextScenario);
      setScenarioId(nextScenario);
      setPaused(false);
      setToast('');
      syncHud();
    },
    [scenarioId, syncHud],
  );

  const handleAction = useCallback(
    (action: PortActionId) => {
      const s = stateRef.current;
      const ev = applyPortAction(s, action);
      if (!ev) return;

      if (ev.type === 'order-up') {
        rendererRef.current?.emitBurst('order', cinemaMode);
        audioRef.current?.playCue('click');
        setToast(
          locale === 'ko'
            ? `📈 공장 발주 강도 상향 → ${ev.detail}`
            : `📈 Factory Order Intensity → ${ev.detail}`,
        );
      } else if (ev.type === 'order-down') {
        rendererRef.current?.emitBurst('order', cinemaMode);
        audioRef.current?.playCue('click');
        setToast(
          locale === 'ko'
            ? `📉 채찍 파동 감쇠 · 발주 강도 → ${ev.detail}`
            : `📉 Dampening Bullwhip · Orders → ${ev.detail}`,
        );
      } else if (ev.type === 'pos-on') {
        rendererRef.current?.emitBurst('pos', cinemaMode);
        audioRef.current?.playCue('pos');
        setToast(
          locale === 'ko'
            ? '📡 전 티어 실시간 POS 판매 데이터 공유 활성화!'
            : '📡 Real-Time POS Data Sharing Enabled Across All 4 Tiers!',
        );
      } else if (ev.type === 'pos-off') {
        audioRef.current?.playCue('click');
        setToast(
          locale === 'ko'
            ? '📡 POS 정보 공유 해제 (정보 지연 복귀)'
            : '📡 POS Sharing Disabled (Information Lag Restored)',
        );
      } else if (ev.type === 'air-freight') {
        rendererRef.current?.emitBurst('air', cinemaMode);
        audioRef.current?.playCue('air');
        setToast(
          locale === 'ko'
            ? `✈️ 긴급 항공특송 직배송 완료! 대기 선박 9척 해소`
            : `✈️ Emergency Air Freight Bypass! 9 Waiting Ships Cleared`,
        );
      }
      syncHud();
    },
    [cinemaMode, locale, syncHud],
  );

  // Keyboard shortcuts 1..4 + Space
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === '1') handleAction('order-up');
      else if (e.key === '2') handleAction('order-down');
      else if (e.key === '3') handleAction('toggle-pos');
      else if (e.key === '4') handleAction('air-freight');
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
    const audio = new PortAudioEngine();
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

    let renderer: BullwhipPortRenderer;
    try {
      renderer = new BullwhipPortRenderer(glCanvas);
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

    const handleEvents = (evs: PortEvent[]) => {
      for (const ev of evs) {
        if (ev.type === 'canal-blocked') {
          audioRef.current?.playCue('horn');
          setToast(
            locale === 'ko'
              ? '🚨 수에즈 운하 좌초 발생! 항만 처리력 급감 · 긴급 대응 필요'
              : '🚨 Suez Canal Blocked! Port Throughput Slashed!',
          );
        } else if (ev.type === 'canal-cleared') {
          audioRef.current?.playCue('pos');
          setToast(
            locale === 'ko'
              ? '✅ 운하 통항 재개! 적체 선박 순차 하역 중'
              : '✅ Canal Reopened! Clearing Container Ship Queue',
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
      const evs = stepPortState(s, dt);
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
          {PORT_SCENARIOS.map((sc) => {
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
                {sc.id === 'suez-evergreen' && <Anchor className="h-3.5 w-3.5" />}
                {sc.id === 'holiday-viral' && <ShoppingBag className="h-3.5 w-3.5" />}
                {sc.id === 'chip-shortage' && <Cpu className="h-3.5 w-3.5" />}
                {sc.id === 'free-scm-lab' && <FlaskConical className="h-3.5 w-3.5" />}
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

      {/* Live SCM KPI Strip */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <div className="rounded-xl border border-border bg-card px-3.5 py-2.5">
          <p className="text-xs font-medium text-muted-foreground">{copy.week}</p>
          <p className="font-mono text-lg font-bold text-foreground">
            W{hud.week} / {hud.durationWeeks}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card px-3.5 py-2.5">
          <p className="text-xs font-medium text-muted-foreground">{copy.bullwhip}</p>
          <p
            className={`font-mono text-lg font-bold ${
              hud.bullwhipRatio > 2.5
                ? 'text-destructive'
                : hud.bullwhipRatio > 1.6
                  ? 'text-warning'
                  : 'text-snake-jade'
            }`}
          >
            {hud.bullwhipRatio.toFixed(2)}x
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card px-3.5 py-2.5">
          <p className="text-xs font-medium text-muted-foreground">{copy.ships}</p>
          <p
            className={`font-mono text-lg font-bold ${
              hud.shipsWaiting > 26
                ? 'text-destructive'
                : hud.shipsWaiting > 14
                  ? 'text-warning'
                  : 'text-chart-2'
            }`}
          >
            {hud.shipsWaiting} / {hud.maxShips}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card px-3.5 py-2.5">
          <p className="text-xs font-medium text-muted-foreground">{copy.fillRate}</p>
          <p className="font-mono text-lg font-bold text-snake-jade">{hud.fillRatePct}%</p>
        </div>
        <div className="rounded-xl border border-border bg-card px-3.5 py-2.5">
          <p className="text-xs font-medium text-muted-foreground">{copy.cost}</p>
          <p className="font-mono text-lg font-bold text-foreground">${hud.totalCostK}K</p>
        </div>
      </div>

      {/* 4-Pass WebGL 2 Maritime Supply-Chain & Bullwhip Stage */}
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
            {hud.status === 'stabilized' ? (
              <ShieldCheck className="mb-3 h-12 w-12 text-snake-jade" />
            ) : (
              <AlertTriangle className="mb-3 h-12 w-12 text-destructive" />
            )}
            <h3 className="text-xl font-bold text-primary-foreground">
              {hud.status === 'stabilized' ? copy.stabilizedTitle : copy.gridlockTitle}
            </h3>
            <p className="mt-2 font-mono text-sm text-muted-foreground">
              Bullwhip {hud.bullwhipRatio.toFixed(2)}x · Fill {hud.fillRatePct}% · Cost $
              {hud.totalCostK}K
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

      {/* Supply-Chain Command Console */}
      <div className="space-y-2.5 rounded-2xl border border-border bg-card p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-foreground">
            <span className="rounded bg-primary/15 px-2 py-0.5 font-mono text-primary">
              SCM CONTROL
            </span>
            <span className="font-mono text-muted-foreground">
              {locale === 'ko'
                ? `발주 배율 ${hud.orderPolicyPct}% · POS 정보공유 ${hud.posShared ? 'ON' : 'OFF'}`
                : `Order Policy ${hud.orderPolicyPct}% · POS Sync ${hud.posShared ? 'ON' : 'OFF'}`}
            </span>
          </div>
          <span className="text-xs text-muted-foreground">{copy.hotkeyHint}</span>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <button
            type="button"
            disabled={hud.status !== 'running'}
            onClick={() => handleAction('order-up')}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-chart-2/40 bg-chart-2/15 px-3 py-2.5 text-xs font-bold text-chart-2 transition-colors hover:bg-chart-2/25 disabled:opacity-40"
          >
            <TrendingUp className="h-4 w-4" />
            <span>{copy.orderUpBtn}</span>
          </button>

          <button
            type="button"
            disabled={hud.status !== 'running'}
            onClick={() => handleAction('order-down')}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-warning/40 bg-warning/15 px-3 py-2.5 text-xs font-bold text-warning transition-colors hover:bg-warning/25 disabled:opacity-40"
          >
            <TrendingDown className="h-4 w-4" />
            <span>{copy.orderDownBtn}</span>
          </button>

          <button
            type="button"
            disabled={hud.status !== 'running'}
            onClick={() => handleAction('toggle-pos')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition-colors disabled:opacity-40 ${
              hud.posShared
                ? 'border-snake-jade bg-snake-jade text-abyss-night'
                : 'border-snake-jade/40 bg-snake-jade/15 text-snake-jade hover:bg-snake-jade/25'
            }`}
          >
            <Radio className="h-4 w-4" />
            <span>{hud.posShared ? copy.posOnBtn : copy.posOffBtn}</span>
          </button>

          <button
            type="button"
            disabled={hud.airBudget <= 0 || hud.status !== 'running'}
            onClick={() => handleAction('air-freight')}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-destructive/40 bg-destructive/15 px-3 py-2.5 text-xs font-bold text-destructive transition-colors hover:bg-destructive/25 disabled:opacity-40"
          >
            <Plane className="h-4 w-4" />
            <span>
              {copy.airBtn} ({hud.airBudget}/{hud.airBudgetMax})
            </span>
          </button>
        </div>
      </div>

      {/* Free SCM Lab Sandbox Sliders */}
      {scenarioId === 'free-scm-lab' && (
        <div className="grid grid-cols-1 gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-3">
          <label className="space-y-1 text-xs">
            <span className="flex justify-between font-medium text-foreground">
              <span>{copy.labShock}</span>
              <span className="font-mono">+{Math.round(hud.labDemandShock * 100)}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={1.0}
              step={0.05}
              value={hud.labDemandShock}
              onChange={(e) => {
                stateRef.current.labDemandShock = Number(e.target.value);
                syncHud();
              }}
              className="w-full accent-primary"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="flex justify-between font-medium text-foreground">
              <span>{copy.labPanic}</span>
              <span className="font-mono">{hud.labPanicGain.toFixed(1)}x</span>
            </span>
            <input
              type="range"
              min={0.3}
              max={1.8}
              step={0.1}
              value={hud.labPanicGain}
              onChange={(e) => {
                stateRef.current.labPanicGain = Number(e.target.value);
                syncHud();
              }}
              className="w-full accent-primary"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="flex justify-between font-medium text-foreground">
              <span>{copy.labPortCap}</span>
              <span className="font-mono">{Math.round(hud.labPortCapMult * 100)}%</span>
            </span>
            <input
              type="range"
              min={0.4}
              max={1.5}
              step={0.05}
              value={hud.labPortCapMult}
              onChange={(e) => {
                stateRef.current.labPortCapMult = Number(e.target.value);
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
