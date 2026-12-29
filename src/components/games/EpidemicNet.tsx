import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Building2,
  Clapperboard,
  FlaskConical,
  Lock,
  Pause,
  Plane,
  Play,
  Radar,
  RotateCcw,
  ShieldCheck,
  Syringe,
  TrainFront,
  Unlock,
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
  EPI_SCENARIOS,
  applyEpiAction,
  createEpiState,
  getEpiScenario,
  selectNode,
  stepEpiState,
  type EpiActionId,
  type EpiEvent,
  type EpiScenarioId,
  type EpiState,
} from '../../lib/games/epidemic-net';
import {
  EpidemicNetRenderer,
  getCurveRect,
  getNodeUv,
} from '../../lib/games/epidemic-net-renderer';

export interface EpidemicNetProps {
  locale: Locale;
}

interface Copy {
  day: string;
  rt: string;
  icu: string;
  vaxRate: string;
  trust: string;
  ringVaxBtn: string;
  quarantineOnBtn: string;
  quarantineOffBtn: string;
  traceBtn: string;
  fieldIcuBtn: string;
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
  labBeta: string;
  labIncub: string;
  labVax: string;
  containedTitle: string;
  collapseTitle: string;
  replay: string;
  webglFallback: string;
  hotkeyHint: string;
  curveLabel: string;
  icuCeiling: string;
  legendI: string;
  legendE: string;
  legendV: string;
  roleAirport: string;
  roleHub: string;
  roleMetro: string;
  roleSuburb: string;
}

const KO_COPY: Copy = {
  day: '방역 경과',
  rt: '실효 감염재생산수 Rt',
  icu: '중환자실 가동률',
  vaxRate: '백신 접종률',
  trust: '시민 신뢰도',
  ringVaxBtn: '표적 링 백신',
  quarantineOnBtn: '허브 봉쇄',
  quarantineOffBtn: '봉쇄 해제',
  traceBtn: '추적·격리',
  fieldIcuBtn: '이동식 ICU 증설',
  pause: '일시정지',
  resume: '재개',
  reset: '초기화',
  cinema: '9:16 쇼츠',
  standard: '16:9 표준',
  soundOn: '소나음 켜짐',
  soundOff: '음소거',
  qualityAuto: '화질 자동',
  qualityHigh: '고화질',
  qualityLow: '절전',
  labBeta: '전파율 R0 배율',
  labIncub: '잠복기 진행 속도',
  labVax: '백신 R&D 속도',
  containedTitle: '방역 성공 · 중환자실 곡선 평탄화 달성',
  collapseTitle: '의료 시스템 붕괴 · 중환자실 수용 한계 초과',
  replay: '다시 방역하기',
  webglFallback: 'WebGL 2 컨텍스트를 초기화할 수 없습니다.',
  hotkeyHint: '노드 클릭 · 1 링 백신 · 2 허브 봉쇄 · 3 추적·격리 · 4 이동식 ICU',
  curveLabel: 'SEIR FLATTEN THE CURVE · ICU CEILING',
  icuCeiling: 'ICU 100% 한계선',
  legendI: '감염(I)',
  legendE: '잠복(E)',
  legendV: '백신(V)',
  roleAirport: '국제공항 허브',
  roleHub: '초대형 환승 허브',
  roleMetro: '광역 거점',
  roleSuburb: '외곽 권역',
};

const EN_COPY: Copy = {
  day: 'OUTBREAK DAY',
  rt: 'EFFECTIVE Rt',
  icu: 'ICU OCCUPANCY',
  vaxRate: 'VACCINATED',
  trust: 'PUBLIC TRUST',
  ringVaxBtn: 'Ring Vaccine',
  quarantineOnBtn: 'Lock Hub',
  quarantineOffBtn: 'Lift Lock',
  traceBtn: 'Contact Trace',
  fieldIcuBtn: 'Field ICU',
  pause: 'Pause',
  resume: 'Resume',
  reset: 'Reset',
  cinema: '9:16 Shorts',
  standard: '16:9 Wide',
  soundOn: 'Sonar On',
  soundOff: 'Muted',
  qualityAuto: 'Auto GPU',
  qualityHigh: 'High',
  qualityLow: 'Saver',
  labBeta: 'R0 Transmission',
  labIncub: 'Incubation Speed',
  labVax: 'Vaccine R&D Speed',
  containedTitle: 'OUTBREAK CONTAINED · CURVE FLATTENED',
  collapseTitle: 'HEALTHCARE COLLAPSE · ICU OVERLOADED',
  replay: 'Command Again',
  webglFallback: 'WebGL 2 context is unavailable on this browser.',
  hotkeyHint: 'Click Node · 1 Ring Vax · 2 Quarantine · 3 Trace · 4 Field ICU',
  curveLabel: 'SEIR FLATTEN THE CURVE · ICU CEILING',
  icuCeiling: 'ICU 100% CEILING',
  legendI: 'Infected(I)',
  legendE: 'Exposed(E)',
  legendV: 'Vax(V)',
  roleAirport: 'Intl Airport',
  roleHub: 'Mega Transit Hub',
  roleMetro: 'Metro Hub',
  roleSuburb: 'District',
};

function getCopy(locale: Locale): Copy {
  return locale === 'ko' ? KO_COPY : EN_COPY;
}

class EpiAudioEngine {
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

  public playAction(kind: 'vax' | 'quarantine' | 'trace' | 'alert'): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (kind === 'vax') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(1040, now + 0.18);
    } else if (kind === 'quarantine') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.16);
    } else if (kind === 'trace') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.14);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.25);
    }
    gain.gain.setValueAtTime(0.055, now);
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

function drawOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: EpiState,
  isPortrait: boolean,
  locale: Locale,
  copy: Copy,
): void {
  ctx.clearRect(0, 0, w, h);
  const curveRect = getCurveRect(isPortrait);
  const uvToX = (u: number) => u * w;
  const uvToY = (v: number) => (1 - v) * h;

  // Top dark glass header bar
  const headerH = h * 0.064;
  ctx.fillStyle = 'rgba(4, 11, 22, 0.74)';
  ctx.fillRect(0, 0, w, headerH);
  const spec = getEpiScenario(state.scenarioId);
  const scTitle = locale === 'ko' ? spec.labelKo : spec.labelEn;
  const hFont = Math.max(11, Math.round(w * (isPortrait ? 0.028 : 0.013)));
  ctx.font = `700 ${hFont}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillStyle = '#94a3b8';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    isPortrait ? `BIO-NET · ${scTitle}` : `OIYO BIO-COMMAND · ${scTitle}`,
    w * 0.032,
    headerH * 0.5,
  );

  ctx.textAlign = 'right';
  const alertTxt =
    state.alertCode === 'icu-overload'
      ? isPortrait
        ? '⚠ ICU OVERLOAD'
        : '🚨 ICU CAPACITY EXCEEDED (>100%)'
      : state.alertCode === 'stealth-wave'
        ? isPortrait
          ? '⚠ LATENT SURGE'
          : '⚠ SILENT LATENT (E) WAVE'
        : state.alertCode === 'super-spreader'
          ? isPortrait
            ? `⚡ Rt ${state.rt.toFixed(2)}`
            : `⚡ SUPER-SPREADER HUB ACTIVE · Rt ${state.rt.toFixed(2)}`
          : `DAY ${Math.floor(state.day)} · Rt ${state.rt.toFixed(2)}`;
  ctx.fillStyle =
    state.alertCode === 'icu-overload'
      ? '#fb7185'
      : state.alertCode === 'super-spreader' || state.alertCode === 'stealth-wave'
        ? '#fbbf24'
        : '#34d399';
  ctx.fillText(alertTxt, w * 0.968, headerH * 0.5);

  // Node labels & live hub infection badges
  const codeFont = Math.max(9, Math.round(w * (isPortrait ? 0.024 : 0.011)));
  for (const n of state.nodes) {
    const pos = getNodeUv(n.u, n.v, isPortrait);
    const x = uvToX(pos.u);
    const y = uvToY(pos.v);
    const isMajor = n.role === 'airport' || n.role === 'hub';
    const isSel = n.id === state.selectedNode;

    // Dark backing pill for readability over glowing links
    const label = isMajor ? `${n.code} ${Math.round(n.i * 100)}%` : n.code;
    ctx.font = `${isMajor || isSel ? '800' : '600'} ${codeFont}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    const tw = ctx.measureText(label).width + 10;
    const th = codeFont + 6;
    const ly = y + (isMajor ? Math.max(15, h * 0.025) : Math.max(11, h * 0.019));

    ctx.fillStyle = isSel ? 'rgba(14, 165, 233, 0.88)' : 'rgba(4, 12, 24, 0.78)';
    ctx.beginPath();
    ctx.roundRect(x - tw * 0.5, ly, tw, th, 4);
    ctx.fill();

    ctx.fillStyle = isSel
      ? '#f8fafc'
      : n.quarantined
        ? '#fbbf24'
        : n.i > 0.14
          ? '#fda4af'
          : n.vax > 0.4
            ? '#6ee7b7'
            : '#cbd5e1';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, ly + th * 0.52);
  }

  // Lower Curve Oscilloscope Labels & Legend
  const rx = uvToX(curveRect.x0);
  const ry = uvToY(curveRect.y1);
  const rw = uvToX(curveRect.x1) - rx;
  const rh = uvToY(curveRect.y0) - ry;
  const lblPx = Math.max(9, Math.round(h * 0.0155));

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `700 ${lblPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillStyle = '#94a3b8';
  ctx.fillText(
    isPortrait ? 'SEIR' : copy.curveLabel,
    rx + 10,
    ry + 6,
  );

  // Legend top-right of curve pane
  ctx.textAlign = 'right';
  const legY = ry + 6;
  ctx.fillStyle = '#34d399';
  ctx.fillText(`● ${copy.legendV} ${state.totalVaxPct.toFixed(0)}%`, rx + rw - 10, legY);
  const vW = ctx.measureText(`● ${copy.legendV} ${state.totalVaxPct.toFixed(0)}%`).width + 12;
  ctx.fillStyle = '#fbbf24';
  ctx.fillText(`● ${copy.legendE} ${state.totalExposedPct.toFixed(1)}%`, rx + rw - 10 - vW, legY);
  const eW = ctx.measureText(`● ${copy.legendE} ${state.totalExposedPct.toFixed(1)}%`).width + 12;
  ctx.fillStyle = '#fb7185';
  ctx.fillText(
    `● ${copy.legendI} ${state.totalInfectedPct.toFixed(1)}%`,
    rx + rw - 10 - vW - eW,
    legY,
  );

  // ICU Ceiling label on left edge of rail
  const maxCurvePct = Math.max(35, state.icuCapacityInfectedPct * 1.65);
  const icuNorm = Math.min(0.86, Math.max(0.28, state.icuCapacityInfectedPct / maxCurvePct));
  const ceilingY = ry + rh * (1 - icuNorm);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = state.icuLoadPct > 100 ? '#fb7185' : '#fbbf24';
  ctx.fillText(`${copy.icuCeiling} (${Math.round(state.icuLoadPct)}%)`, rx + 10, ceilingY - 3);
}

export default function EpidemicNet({ locale }: EpidemicNetProps) {
  const copy = getCopy(locale);

  const [scenarioId, setScenarioId] = useState<EpiScenarioId>('airport-zero');
  const [cinemaMode, setCinemaMode] = useState(false);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(true);
  const [qualityPref, setQualityPref] = useState<QualityPreference>('auto');
  const [resolvedTier, setResolvedTier] = useState<ResolvedQualityTier>('high');
  const [webglError, setWebglError] = useState(false);
  const [toast, setToast] = useState('');

  const stateRef = useRef<EpiState>(createEpiState('airport-zero'));
  const rendererRef = useRef<EpidemicNetRenderer | null>(null);
  const audioRef = useRef<EpiAudioEngine | null>(null);
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const uiCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const tierMonitorRef = useRef<AdaptiveTierMonitor | null>(null);

  const buildHud = (s: EpiState) => {
    const sel = s.nodes[s.selectedNode] ?? s.nodes[0];
    return {
      day: Math.floor(s.day),
      durationDays: s.durationDays,
      rt: s.rt,
      icuLoadPct: s.icuLoadPct,
      icuPeakPct: s.icuPeakPct,
      totalVaxPct: s.totalVaxPct,
      publicTrust: s.publicTrust,
      vaxDoses: s.vaxDoses,
      vaxMaxDoses: s.vaxMaxDoses,
      vaxRdPct: Math.round(s.vaxRdProgress * 100),
      traceCooldown: s.traceCooldown,
      fieldIcuDeployed: s.fieldIcuDeployed,
      fieldIcuMax: s.fieldIcuMax,
      status: s.status,
      selectedNode: { ...sel },
      labBetaMult: s.labBetaMult,
      labIncubationMult: s.labIncubationMult,
      labVaxSpeed: s.labVaxSpeed,
    };
  };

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
    (nextScenario: EpiScenarioId = scenarioId) => {
      stateRef.current = createEpiState(nextScenario);
      setScenarioId(nextScenario);
      setPaused(false);
      setToast('');
      syncHud();
    },
    [scenarioId, syncHud],
  );

  const handleAction = useCallback(
    (action: EpiActionId) => {
      const s = stateRef.current;
      const ev = applyEpiAction(s, action, s.selectedNode);
      if (!ev) return;

      if (ev.type === 'ring-vax' && ev.nodeId !== undefined) {
        rendererRef.current?.emitNodeBurst(s, ev.nodeId, 'vax', cinemaMode);
        audioRef.current?.playAction('vax');
        setToast(
          locale === 'ko'
            ? `💉 ${ev.detail} 허브 + 인접 권역 표적 링 백신 투입!`
            : `💉 Ring Vaccine deployed at ${ev.detail} & neighbors!`,
        );
      } else if (ev.type === 'quarantine-on' && ev.nodeId !== undefined) {
        rendererRef.current?.emitNodeBurst(s, ev.nodeId, 'quarantine', cinemaMode);
        audioRef.current?.playAction('quarantine');
        setToast(
          locale === 'ko'
            ? `🚧 ${ev.detail} 교통 링크 전면 봉쇄 완료`
            : `🚧 ${ev.detail} transit corridors quarantined`,
        );
      } else if (ev.type === 'quarantine-off') {
        audioRef.current?.playAction('trace');
        setToast(
          locale === 'ko'
            ? `🔓 ${ev.detail} 허브 봉쇄 해제`
            : `🔓 ${ev.detail} quarantine lifted`,
        );
      } else if (ev.type === 'trace' && ev.nodeId !== undefined) {
        rendererRef.current?.emitNodeBurst(s, ev.nodeId, 'trace', cinemaMode);
        audioRef.current?.playAction('trace');
        setToast(
          locale === 'ko'
            ? `🧪 ${ev.detail} 무증상 잠복자(E) 역학 추적·격리!`
            : `🧪 ${ev.detail} silent Exposed carriers isolated!`,
        );
      } else if (ev.type === 'field-icu') {
        audioRef.current?.playAction('vax');
        setToast(
          locale === 'ko'
            ? `🏥 이동식 중환자실 증설 (${ev.detail}) · ICU 수용력 상승!`
            : `🏥 Field ICU deployed (${ev.detail}) · Ceiling expanded!`,
        );
      }
      syncHud();
    },
    [cinemaMode, locale, syncHud],
  );

  // Hotkeys 1-4 + Space
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === '1') handleAction('ring-vax');
      else if (e.key === '2') handleAction('quarantine');
      else if (e.key === '3') handleAction('trace');
      else if (e.key === '4') handleAction('field-icu');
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
    const audio = new EpiAudioEngine();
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

    let renderer: EpidemicNetRenderer;
    try {
      renderer = new EpidemicNetRenderer(glCanvas);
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

    const handleEvents = (evs: EpiEvent[]) => {
      for (const ev of evs) {
        if (ev.type === 'vax-ready') {
          audioRef.current?.playAction('vax');
          setToast(
            locale === 'ko'
              ? '🧬 mRNA 백신 R&D 완료! 긴급 물량 +3회분 공급'
              : '🧬 Vaccine R&D Complete! +3 Emergency Doses',
          );
        } else if (ev.type === 'icu-breach') {
          audioRef.current?.playAction('alert');
          setToast(
            locale === 'ko'
              ? '🚨 중환자실(ICU) 가동률 100% 돌파! 즉시 곡선 평탄화 필요'
              : '🚨 ICU Occupancy breached 100%! Flatten the curve now!',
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
      const evs = stepEpiState(s, dt);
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

  const handleCanvasClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const u = (e.clientX - rect.left) / Math.max(rect.width, 1);
      const v = 1 - (e.clientY - rect.top) / Math.max(rect.height, 1);
      const s = stateRef.current;
      let bestId = -1;
      let bestDist = 0.065;
      for (const n of s.nodes) {
        const pos = getNodeUv(n.u, n.v, cinemaMode);
        const d = Math.hypot(u - pos.u, v - pos.v);
        if (d < bestDist) {
          bestDist = d;
          bestId = n.id;
        }
      }
      if (bestId >= 0) {
        selectNode(s, bestId);
        syncHud();
      }
    },
    [cinemaMode, syncHud],
  );

  const roleLabel =
    hud.selectedNode.role === 'airport'
      ? copy.roleAirport
      : hud.selectedNode.role === 'hub'
        ? copy.roleHub
        : hud.selectedNode.role === 'metro'
          ? copy.roleMetro
          : copy.roleSuburb;

  return (
    <section className="mx-auto w-full max-w-6xl space-y-4">
      {/* Top Scenario & Mode Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {EPI_SCENARIOS.map((sc) => {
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
                {sc.id === 'airport-zero' && <Plane className="h-3.5 w-3.5" />}
                {sc.id === 'subway-rush' && <TrainFront className="h-3.5 w-3.5" />}
                {sc.id === 'stealth-variant' && <Radar className="h-3.5 w-3.5" />}
                {sc.id === 'free-epi-lab' && <FlaskConical className="h-3.5 w-3.5" />}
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

      {/* Live Epidemiological KPI Strip */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <div className="rounded-xl border border-border bg-card px-3.5 py-2.5">
          <p className="text-xs font-medium text-muted-foreground">{copy.day}</p>
          <p className="font-mono text-lg font-bold text-foreground">
            D+{hud.day} / {hud.durationDays}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card px-3.5 py-2.5">
          <p className="text-xs font-medium text-muted-foreground">{copy.rt}</p>
          <p
            className={`font-mono text-lg font-bold ${
              hud.rt >= 1.2
                ? 'text-destructive'
                : hud.rt >= 0.9
                  ? 'text-warning'
                  : 'text-snake-jade'
            }`}
          >
            {hud.rt.toFixed(2)}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card px-3.5 py-2.5">
          <p className="text-xs font-medium text-muted-foreground">{copy.icu}</p>
          <p
            className={`font-mono text-lg font-bold ${
              hud.icuLoadPct > 100
                ? 'text-destructive'
                : hud.icuLoadPct > 75
                  ? 'text-warning'
                  : 'text-chart-2'
            }`}
          >
            {Math.round(hud.icuLoadPct)}%
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card px-3.5 py-2.5">
          <p className="text-xs font-medium text-muted-foreground">{copy.vaxRate}</p>
          <p className="font-mono text-lg font-bold text-snake-jade">
            {hud.totalVaxPct.toFixed(1)}%
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card px-3.5 py-2.5">
          <p className="text-xs font-medium text-muted-foreground">{copy.trust}</p>
          <p className="font-mono text-lg font-bold text-foreground">
            {Math.round(hud.publicTrust)}%
          </p>
        </div>
      </div>

      {/* 4-Pass WebGL 2 Bio-Telemetry Network Stage */}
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

        {hud.status !== 'running' && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-abyss-night/85 p-6 text-center backdrop-blur-sm">
            {hud.status === 'contained' ? (
              <ShieldCheck className="mb-3 h-12 w-12 text-snake-jade" />
            ) : (
              <AlertTriangle className="mb-3 h-12 w-12 text-destructive" />
            )}
            <h3 className="text-xl font-bold text-primary-foreground">
              {hud.status === 'contained' ? copy.containedTitle : copy.collapseTitle}
            </h3>
            <p className="mt-2 font-mono text-sm text-muted-foreground">
              D+{hud.day} · Rt {hud.rt.toFixed(2)} · ICU Peak {Math.round(hud.icuPeakPct)}% · Vax{' '}
              {hud.totalVaxPct.toFixed(1)}%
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

      {/* Selected Hub & 4 Public Health Command Levers */}
      <div className="space-y-2.5 rounded-2xl border border-border bg-card p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-foreground">
            <span className="rounded bg-primary/15 px-2 py-0.5 font-mono text-primary">
              {hud.selectedNode.code}
            </span>
            <span>
              {locale === 'ko' ? hud.selectedNode.nameKo : hud.selectedNode.nameEn} ({roleLabel} ·{' '}
              k={hud.selectedNode.degree})
            </span>
            <span className="font-mono text-muted-foreground">
              I {Math.round(hud.selectedNode.i * 100)}% · E {Math.round(hud.selectedNode.e * 100)}%
              · V {Math.round(hud.selectedNode.vax * 100)}%
            </span>
          </div>
          <span className="text-xs text-muted-foreground">{copy.hotkeyHint}</span>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <button
            type="button"
            disabled={hud.vaxDoses <= 0 || hud.status !== 'running'}
            onClick={() => handleAction('ring-vax')}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-snake-jade/40 bg-snake-jade/15 px-3 py-2.5 text-xs font-bold text-snake-jade transition-colors hover:bg-snake-jade/25 disabled:opacity-40"
          >
            <Syringe className="h-4 w-4" />
            <span>
              {copy.ringVaxBtn} ({hud.vaxDoses}/{hud.vaxMaxDoses} · R&D {hud.vaxRdPct}%)
            </span>
          </button>

          <button
            type="button"
            disabled={hud.status !== 'running'}
            onClick={() => handleAction('quarantine')}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-warning/40 bg-warning/15 px-3 py-2.5 text-xs font-bold text-warning transition-colors hover:bg-warning/25 disabled:opacity-40"
          >
            {hud.selectedNode.quarantined ? (
              <Unlock className="h-4 w-4" />
            ) : (
              <Lock className="h-4 w-4" />
            )}
            <span>
              {hud.selectedNode.quarantined ? copy.quarantineOffBtn : copy.quarantineOnBtn}
            </span>
          </button>

          <button
            type="button"
            disabled={hud.traceCooldown > 0 || hud.status !== 'running'}
            onClick={() => handleAction('trace')}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-chart-2/40 bg-chart-2/15 px-3 py-2.5 text-xs font-bold text-chart-2 transition-colors hover:bg-chart-2/25 disabled:opacity-40"
          >
            <Radar className="h-4 w-4" />
            <span>
              {copy.traceBtn}
              {hud.traceCooldown > 0 ? ` (${hud.traceCooldown.toFixed(1)}s)` : ''}
            </span>
          </button>

          <button
            type="button"
            disabled={hud.fieldIcuDeployed >= hud.fieldIcuMax || hud.status !== 'running'}
            onClick={() => handleAction('field-icu')}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-destructive/40 bg-destructive/15 px-3 py-2.5 text-xs font-bold text-destructive transition-colors hover:bg-destructive/25 disabled:opacity-40"
          >
            <Building2 className="h-4 w-4" />
            <span>
              {copy.fieldIcuBtn} ({hud.fieldIcuDeployed}/{hud.fieldIcuMax})
            </span>
          </button>
        </div>
      </div>

      {/* Free Epidemic Lab Sandbox Sliders */}
      {scenarioId === 'free-epi-lab' && (
        <div className="grid grid-cols-1 gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-3">
          <label className="space-y-1 text-xs">
            <span className="flex justify-between font-medium text-foreground">
              <span>{copy.labBeta}</span>
              <span className="font-mono">{hud.labBetaMult.toFixed(1)}x</span>
            </span>
            <input
              type="range"
              min={0.4}
              max={2.0}
              step={0.1}
              value={hud.labBetaMult}
              onChange={(e) => {
                stateRef.current.labBetaMult = Number(e.target.value);
                syncHud();
              }}
              className="w-full accent-primary"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="flex justify-between font-medium text-foreground">
              <span>{copy.labIncub}</span>
              <span className="font-mono">{hud.labIncubationMult.toFixed(1)}x</span>
            </span>
            <input
              type="range"
              min={0.4}
              max={2.0}
              step={0.1}
              value={hud.labIncubationMult}
              onChange={(e) => {
                stateRef.current.labIncubationMult = Number(e.target.value);
                syncHud();
              }}
              className="w-full accent-primary"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="flex justify-between font-medium text-foreground">
              <span>{copy.labVax}</span>
              <span className="font-mono">{hud.labVaxSpeed.toFixed(1)}x</span>
            </span>
            <input
              type="range"
              min={0.5}
              max={2.5}
              step={0.1}
              value={hud.labVaxSpeed}
              onChange={(e) => {
                stateRef.current.labVaxSpeed = Number(e.target.value);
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
