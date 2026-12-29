import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Ambulance,
  Clapperboard,
  Droplets,
  FlaskConical,
  HeartPulse,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Siren,
  Syringe,
  Volume2,
  VolumeX,
  Wind,
  Zap,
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
  BAY_COUNT,
  ER_SCENARIOS,
  admitFromQueue,
  applyIntervention,
  computeHospitalIndex,
  computeTriageAccuracy,
  createErState,
  formatErClock,
  getErScenario,
  selectBay,
  stepErState,
  triageQueuePatient,
  type ErEvent,
  type ErPatient,
  type ErScenarioId,
  type ErState,
  type InterventionId,
  type PatientConditionKey,
} from '../../lib/games/er-triage';
import {
  ErTriageRenderer,
  getBayRects,
  getRibbonRect,
} from '../../lib/games/er-triage-renderer';

export interface ErTriageProps {
  locale: Locale;
}

interface Copy {
  clock: string;
  saved: string;
  lost: string;
  accuracy: string;
  bayEmpty: string;
  admitHint: string;
  defibBtn: string;
  o2Btn: string;
  bloodBtn: string;
  epiBtn: string;
  queueTitle: string;
  triageBtn: string;
  admitBtn: string;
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
  labArrival: string;
  labSeverity: string;
  labTeam: string;
  victoryTitle: string;
  overloadTitle: string;
  replay: string;
  webglFallback: string;
  ribbonLabel: string;
  silentUnchecked: string;
  hotkeyHint: string;
}

const KO_COPY: Copy = {
  clock: '응급실 시각',
  saved: '안정·이송',
  lost: '코드블루',
  accuracy: '트리아지 정확도',
  bayEmpty: '대기 베드 · 구급차 수용 가능',
  admitHint: '아래 대기열에서 환자를 클릭해 배정하세요',
  defibBtn: '제세동기 200J',
  o2Btn: '산소·기도삽관',
  bloodBtn: 'O형 수혈·지혈',
  epiBtn: '에피네프린',
  queueTitle: '119 구급차 · 트리아지 대기열',
  triageBtn: '활력징후 확인',
  admitBtn: '베드 수용',
  pause: '일시정지',
  resume: '재개',
  reset: '초기화',
  cinema: '9:16 쇼츠',
  standard: '16:9 표준',
  soundOn: '모니터음 켜짐',
  soundOff: '음소거',
  qualityAuto: '화질 자동',
  qualityHigh: '고화질',
  qualityLow: '절전',
  labArrival: '구급차 유입 속도',
  labSeverity: '중증도 배율',
  labTeam: '의료진 처치 속도',
  victoryTitle: '골든아워 방어 성공 · 중증 외상 웨이브 종료',
  overloadTitle: 'CODE BLACK · 응급실 과부하',
  replay: '다시 지휘하기',
  webglFallback: 'WebGL 2 컨텍스트를 초기화할 수 없습니다.',
  ribbonLabel: 'ER GOLDEN-HOUR SURVIVAL INDEX',
  silentUnchecked: '초기 문진: 흉부 답답함 (활력징후 미확인)',
  hotkeyHint: '단축키: 베드 클릭 · 1 제세동기 · 2 산소 · 3 수혈 · 4 에피네프린',
};

const EN_COPY: Copy = {
  clock: 'ER CLOCK',
  saved: 'STABILIZED',
  lost: 'CODE BLUE',
  accuracy: 'TRIAGE ACC',
  bayEmpty: 'STANDBY BAY · READY FOR ADMISSION',
  admitHint: 'Click an ambulance patient below to admit',
  defibBtn: 'Defib 200J',
  o2Btn: 'Intubate O2',
  bloodBtn: 'O-Neg Blood',
  epiBtn: 'Epinephrine',
  queueTitle: '119 Ambulance & Triage Intake Queue',
  triageBtn: 'Check Vitals',
  admitBtn: 'Admit Bay',
  pause: 'Pause',
  resume: 'Resume',
  reset: 'Reset',
  cinema: '9:16 Shorts',
  standard: '16:9 Wide',
  soundOn: 'Audio On',
  soundOff: 'Muted',
  qualityAuto: 'Auto GPU',
  qualityHigh: 'Ultra',
  qualityLow: 'Saver',
  labArrival: 'Ambulance Cadence',
  labSeverity: 'Trauma Acuity',
  labTeam: 'Team Speed',
  victoryTitle: 'GOLDEN HOUR DEFENDED · SHIFT COMPLETE',
  overloadTitle: 'CODE BLACK · ER OVERLOAD',
  replay: 'Command Again',
  webglFallback: 'WebGL 2 context is unavailable on this browser.',
  ribbonLabel: 'ER GOLDEN-HOUR SURVIVAL INDEX',
  silentUnchecked: 'Walk-in: Chest tightness (Vitals unverified)',
  hotkeyHint: 'Hotkeys: Click Bay · 1 Defib · 2 O2 · 3 Blood · 4 Epi',
};

function getCopy(locale: Locale): Copy {
  return locale === 'ko' ? KO_COPY : EN_COPY;
}

function getConditionLabel(cond: PatientConditionKey, locale: Locale, revealed: boolean): string {
  if (!revealed) {
    return locale === 'ko' ? '흉부 불편감 (미확인)' : 'Chest Discomfort (?)';
  }
  const ko: Record<PatientConditionKey, string> = {
    hemorrhage: '다발성 외상 · 대량출혈',
    'vfib-arrest': '심실세동 (V-Fib 심정지)',
    'smoke-hypoxia': '연기흡입 · 급성 저산소',
    anaphylaxis: '아나필락시스 쇼크',
    stemi: '급성 심근경색 (STEMI)',
    pneumothorax: '긴장성 기흉',
    hypothermia: '중증 저체온 · 서맥',
    'silent-aorta': '대동맥 박리 (숨은 초응급!)',
    fracture: '대퇴골 골절',
    laceration: '열상 · 경증',
  };
  const en: Record<PatientConditionKey, string> = {
    hemorrhage: 'Trauma Hemorrhage',
    'vfib-arrest': 'V-Fib Cardiac Arrest',
    'smoke-hypoxia': 'Acute Airway Hypoxia',
    anaphylaxis: 'Anaphylactic Shock',
    stemi: 'Acute STEMI',
    pneumothorax: 'Tension Pneumothorax',
    hypothermia: 'Severe Hypothermia',
    'silent-aorta': 'Aortic Dissection (KTAS 1!)',
    fracture: 'Femur Fracture',
    laceration: 'Minor Laceration',
  };
  return (locale === 'ko' ? ko : en)[cond];
}

function getNeedBadge(need: InterventionId, locale: Locale): string {
  const ko: Record<InterventionId, string> = {
    defib: '⚡ 제세동 필요',
    oxygen: '🫁 산소 급구',
    blood: '🩸 수혈 필요',
    epi: '💉 에피네프린',
  };
  const en: Record<InterventionId, string> = {
    defib: '⚡ DEFIB',
    oxygen: '🫁 O2 AIRWAY',
    blood: '🩸 O-NEG',
    epi: '💉 EPI',
  };
  return (locale === 'ko' ? ko : en)[need];
}

function ktasBadgeColor(ktas: number): string {
  if (ktas === 1) return '#ef4444';
  if (ktas === 2) return '#f97316';
  if (ktas === 3) return '#eab308';
  return '#22c55e';
}

function ktasBadgeClass(ktas: number): string {
  if (ktas === 1) return 'bg-destructive text-primary-foreground';
  if (ktas === 2) return 'bg-warning text-abyss-night';
  if (ktas === 3) return 'bg-chart-3 text-abyss-night';
  return 'bg-snake-jade text-abyss-night';
}

/** Realistic Web Audio ICU pulse-oximeter beep & 200J defibrillator synthesizer. */
class ErAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
  }

  public playPulseBeep(spo2: number, urgent: boolean): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    // Real hospital pulse-oximeters drop pitch linearly with SpO2 desaturation!
    const freq = urgent ? 980 : 480 + Math.max(0, Math.min(1, (spo2 - 70) / 30)) * 380;
    osc.type = urgent ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(urgent ? 0.045 : 0.028, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (urgent ? 0.11 : 0.075));
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playDefibShock(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Capacitor charge whine -> 200J discharge thump
    const whine = ctx.createOscillator();
    const wGain = ctx.createGain();
    whine.type = 'triangle';
    whine.frequency.setValueAtTime(620, now);
    whine.frequency.exponentialRampToValueAtTime(2400, now + 0.16);
    wGain.gain.setValueAtTime(0.05, now);
    wGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    whine.connect(wGain).connect(ctx.destination);
    whine.start(now);
    whine.stop(now + 0.19);

    const thump = ctx.createOscillator();
    const tGain = ctx.createGain();
    thump.type = 'sawtooth';
    thump.frequency.setValueAtTime(160, now + 0.16);
    thump.frequency.exponentialRampToValueAtTime(38, now + 0.34);
    tGain.gain.setValueAtTime(0.14, now + 0.16);
    tGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
    thump.connect(tGain).connect(ctx.destination);
    thump.start(now + 0.16);
    thump.stop(now + 0.37);
  }

  public playChime(positive: boolean): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(positive ? 660 : 280, now);
    osc.frequency.exponentialRampToValueAtTime(positive ? 990 : 180, now + 0.22);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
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
  state: ErState,
  isPortrait: boolean,
  locale: Locale,
  copy: Copy,
): void {
  ctx.clearRect(0, 0, w, h);
  const bayRects = getBayRects(isPortrait);
  const ribbonRect = getRibbonRect(isPortrait);

  const uvToX = (u: number) => u * w;
  const uvToY = (v: number) => (1 - v) * h;

  // Header badge strip inside top margin
  const headerH = h * 0.068;
  ctx.fillStyle = 'rgba(4, 11, 22, 0.72)';
  ctx.fillRect(0, 0, w, headerH);
  ctx.font = `700 ${Math.max(11, Math.round(w * (isPortrait ? 0.028 : 0.013)))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillStyle = '#94a3b8';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const spec = getErScenario(state.scenarioId);
  const scTitle = locale === 'ko' ? spec.labelKo : spec.labelEn;
  const headerLeft = isPortrait ? `ER DECK · ${scTitle}` : `OIYO TRAUMA DECK · ${scTitle}`;
  ctx.fillText(headerLeft, w * 0.032, headerH * 0.5);

  ctx.textAlign = 'right';
  const alertText = isPortrait
    ? state.alertCode === 'vfib'
      ? '⚡ V-FIB ARREST'
      : state.alertCode === 'code-blue'
        ? '⚠ CRITICAL'
        : state.alertCode === 'silent-killer'
          ? '🚨 KTAS 1'
          : `LIVE ${formatErClock(state)}`
    : state.alertCode === 'vfib'
      ? '⚡ CODE BLUE · V-FIB ARREST'
      : state.alertCode === 'code-blue'
        ? '⚠ CRITICAL INSTABILITY'
        : state.alertCode === 'silent-killer'
          ? '🚨 SILENT KILLER DETECTED (KTAS 1)'
          : `LIVE ${formatErClock(state)}`;
  ctx.fillStyle =
    state.alertCode === 'vfib' || state.alertCode === 'silent-killer'
      ? '#fb7185'
      : state.alertCode === 'code-blue'
        ? '#fbbf24'
        : '#34d399';
  ctx.fillText(alertText, w * 0.968, headerH * 0.5);

  // Draw crisp medical telemetry overlays for all 4 trauma bays
  for (let i = 0; i < BAY_COUNT; i++) {
    const rc = bayRects[i];
    const x = uvToX(rc.x0);
    const y = uvToY(rc.y1);
    const bw = uvToX(rc.x1) - x;
    const bh = uvToY(rc.y0) - y;
    const p = state.bays[i];
    const selected = i === state.selectedBay;

    // Top bay title bar
    const padX = Math.max(10, bw * 0.032);
    const padY = Math.max(8, bh * 0.09);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const titlePx = Math.max(11, Math.round(bh * (isPortrait ? 0.13 : 0.088)));
    ctx.font = `700 ${titlePx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillStyle = selected ? '#38bdf8' : '#cbd5e1';
    const bayTitle = `BAY 0${i + 1}${p ? ` · ${p.code}` : ''}`;
    ctx.fillText(bayTitle, x + padX, y + padY);
    const bayTitleW = ctx.measureText(bayTitle).width;

    if (!p) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `600 ${Math.max(11, Math.round(bh * 0.082))}px ui-sans-serif, system-ui, sans-serif`;
      ctx.fillStyle = 'rgba(148, 163, 184, 0.78)';
      ctx.fillText(copy.bayEmpty, x + bw * 0.5, y + bh * 0.5);
      continue;
    }

    // KTAS badge pill positioned right after measured bayTitle width (zero overlap)
    const ktasColor = ktasBadgeColor(p.ktas);
    const badgeW = Math.max(54, bw * 0.125);
    const badgeH = Math.max(18, bh * 0.115);
    const badgeX = x + padX + bayTitleW + 10;
    const badgeY = y + padY - 1;
    ctx.fillStyle = ktasColor;
    ctx.beginPath();
    ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 4);
    ctx.fill();
    ctx.fillStyle = '#020617';
    ctx.font = `800 ${Math.max(10, Math.round(badgeH * 0.62))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`KTAS ${p.ktas}`, badgeX + badgeW * 0.5, badgeY + badgeH * 0.52);

    // Condition label under BAY title (left zone)
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `600 ${Math.max(11, Math.round(bh * (isPortrait ? 0.11 : 0.075)))}px ui-sans-serif, system-ui, sans-serif`;
    ctx.fillStyle = p.rhythm === 'vfib' ? '#fda4af' : '#e2e8f0';
    ctx.fillText(
      getConditionLabel(p.condition, locale, p.revealed),
      x + padX,
      y + padY + titlePx + 6,
    );

    // Active care chips at bottom-left of ECG pane
    let chipX = x + padX;
    const chipY = y + bh - Math.max(22, bh * 0.145);
    const chipFont = Math.max(9, Math.round(bh * 0.062));
    ctx.font = `700 ${chipFont}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    const activeChips: { label: string; bg: string; fg: string }[] = [];
    if (p.rhythm === 'vfib') {
      activeChips.push({ label: '⚡ DEFIB NOW', bg: 'rgba(225,29,72,0.88)', fg: '#fff1f2' });
    }
    if (p.oxygenBoostTimer > 0) {
      activeChips.push({
        label: `O2 ${Math.ceil(p.oxygenBoostTimer)}s`,
        bg: 'rgba(14,165,233,0.78)',
        fg: '#f0f9ff',
      });
    }
    if (p.bloodBoostTimer > 0) {
      activeChips.push({
        label: `O-NEG ${Math.ceil(p.bloodBoostTimer)}s`,
        bg: 'rgba(225,29,72,0.75)',
        fg: '#fff1f2',
      });
    }
    if (p.epiBoostTimer > 0) {
      activeChips.push({
        label: `EPI ${Math.ceil(p.epiBoostTimer)}s`,
        bg: 'rgba(217,119,6,0.8)',
        fg: '#fffbeb',
      });
    }
    if (activeChips.length === 0) {
      activeChips.push({
        label: getNeedBadge(p.primaryNeed, locale),
        bg: 'rgba(15,23,42,0.85)',
        fg: '#cbd5e1',
      });
    }
    for (const ch of activeChips) {
      const tw = ctx.measureText(ch.label).width + 12;
      const th = chipFont + 7;
      ctx.fillStyle = ch.bg;
      ctx.beginPath();
      ctx.roundRect(chipX, chipY, tw, th, 4);
      ctx.fill();
      ctx.fillStyle = ch.fg;
      ctx.textBaseline = 'middle';
      ctx.fillText(ch.label, chipX + 6, chipY + th * 0.52);
      chipX += tw + 6;
    }

    // Right-side ICU Vital Readouts (HR / SpO2 / BP / Stability Bar)
    const rx = x + bw * 0.71;
    const rw = bw * 0.26;
    const hrValPx = Math.max(16, Math.round(bh * (isPortrait ? 0.20 : 0.165)));
    const subValPx = Math.max(12, Math.round(bh * (isPortrait ? 0.14 : 0.115)));
    const lblPx = Math.max(9, Math.round(bh * 0.058));

    // HR
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 ${lblPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillStyle = p.rhythm === 'vfib' ? '#fb7185' : '#4ade80';
    ctx.fillText(p.rhythm === 'vfib' ? 'HR · V-FIB' : 'HR BPM', rx, y + padY);
    ctx.font = `800 ${hrValPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillText(`${Math.round(p.hr)}`, rx, y + padY + lblPx + 1);

    // SpO2
    const spo2Y = y + bh * 0.37;
    ctx.font = `700 ${lblPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillStyle = p.spo2 < 88 ? '#fb7185' : '#38bdf8';
    ctx.fillText('SpO2 %', rx, spo2Y);
    ctx.font = `800 ${subValPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillText(`${Math.round(p.spo2)}%`, rx, spo2Y + lblPx + 1);

    // SBP
    const bpY = y + bh * 0.59;
    ctx.font = `700 ${lblPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillStyle = p.sbp < 85 ? '#fb7185' : '#fbbf24';
    ctx.fillText('NIBP mmHg', rx, bpY);
    ctx.font = `800 ${subValPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillText(`${Math.round(p.sbp)}/${Math.round(p.sbp * 0.62)}`, rx, bpY + lblPx + 1);

    // Stability survival progress bar at bottom-right
    const barY = y + bh * 0.84;
    const barH = Math.max(6, bh * 0.048);
    ctx.fillStyle = 'rgba(30, 41, 59, 0.9)';
    ctx.beginPath();
    ctx.roundRect(rx, barY, rw, barH, 3);
    ctx.fill();
    ctx.fillStyle =
      p.stability < 35 ? '#f43f5e' : p.stability < 68 ? '#f59e0b' : '#10b981';
    ctx.beginPath();
    ctx.roundRect(rx, barY, rw * Math.max(0, Math.min(1, p.stability / 100)), barH, 3);
    ctx.fill();
    ctx.font = `700 ${lblPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillStyle = '#cbd5e1';
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.round(p.stability)}%`, rx + rw, barY - lblPx - 2);
  }

  // Lower Ribbon Label
  const ribX = uvToX(ribbonRect.x0);
  const ribY = uvToY(ribbonRect.y1);
  const ribW = uvToX(ribbonRect.x1) - ribX;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `700 ${Math.max(10, Math.round(h * 0.017))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillStyle = '#94a3b8';
  ctx.fillText(copy.ribbonLabel, ribX + 12, ribY + 7);

  ctx.textAlign = 'right';
  const idx = Math.round(computeHospitalIndex(state));
  ctx.fillStyle = idx < 45 ? '#fb7185' : idx < 70 ? '#fbbf24' : '#34d399';
  ctx.fillText(`${idx} / 100`, ribX + ribW - 12, ribY + 7);
}

export default function ErTriage({ locale }: ErTriageProps) {
  const copy = getCopy(locale);

  const [scenarioId, setScenarioId] = useState<ErScenarioId>('highway-pileup');
  const [cinemaMode, setCinemaMode] = useState(false);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(true);
  const [qualityPref, setQualityPref] = useState<QualityPreference>('auto');
  const [resolvedTier, setResolvedTier] = useState<ResolvedQualityTier>('high');
  const [webglError, setWebglError] = useState(false);
  const [toast, setToast] = useState<string>('');

  const stateRef = useRef<ErState>(createErState('highway-pileup'));
  const rendererRef = useRef<ErTriageRenderer | null>(null);
  const audioRef = useRef<ErAudioEngine | null>(null);
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const uiCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const tierMonitorRef = useRef<AdaptiveTierMonitor | null>(null);
  const beepAccumRef = useRef(0);

  // React UI snapshot refreshed at ~8Hz + immediately on interactions
  const [hud, setHud] = useState(() => ({
    clock: formatErClock(stateRef.current),
    saved: 0,
    lost: 0,
    maxLosses: stateRef.current.maxLosses,
    accuracy: 100,
    selectedBay: 0,
    defibCooldown: 0,
    epiStock: stateRef.current.epiStock,
    epiMaxStock: stateRef.current.epiMaxStock,
    status: stateRef.current.status,
    queue: [...stateRef.current.queue],
    bays: [...stateRef.current.bays],
    labArrivalRate: 1.0,
    labSeverity: 1.0,
    labTeamSpeed: 1.0,
  }));

  const syncHud = useCallback(() => {
    const s = stateRef.current;
    setHud({
      clock: formatErClock(s),
      saved: s.savedCount,
      lost: s.lostCount,
      maxLosses: s.maxLosses,
      accuracy: computeTriageAccuracy(s),
      selectedBay: s.selectedBay,
      defibCooldown: s.defibCooldown,
      epiStock: s.epiStock,
      epiMaxStock: s.epiMaxStock,
      status: s.status,
      queue: s.queue.map((q) => ({ ...q })),
      bays: s.bays.map((b) => (b ? { ...b } : null)),
      labArrivalRate: s.labArrivalRate,
      labSeverity: s.labSeverity,
      labTeamSpeed: s.labTeamSpeed,
    });
  }, []);

  const flashToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(''), 2800);
    return () => window.clearTimeout(id);
  }, [toast]);

  const handleReset = useCallback(
    (nextScenario: ErScenarioId = scenarioId) => {
      stateRef.current = createErState(nextScenario);
      setScenarioId(nextScenario);
      setPaused(false);
      setToast('');
      syncHud();
    },
    [scenarioId, syncHud],
  );

  const handleIntervention = useCallback(
    (action: InterventionId) => {
      const s = stateRef.current;
      const ev = applyIntervention(s, action, s.selectedBay);
      if (!ev) return;

      rendererRef.current?.emitBurst(s.selectedBay, action, cinemaMode);
      if (action === 'defib') {
        audioRef.current?.playDefibShock();
        if (ev.detail === 'ROSC') {
          flashToast(
            locale === 'ko'
              ? `⚡ BAY 0${s.selectedBay + 1} 자발순환 회복(ROSC)!`
              : `⚡ BAY 0${s.selectedBay + 1} ROSC Restored!`,
          );
        } else {
          flashToast(
            locale === 'ko'
              ? `⚠ 정상 리듬에 제세동! 심근 충격 주의`
              : `⚠ Shocked normal sinus rhythm!`,
          );
        }
      } else {
        audioRef.current?.playChime(true);
      }
      syncHud();
    },
    [cinemaMode, flashToast, locale, syncHud],
  );

  const handleAdmit = useCallback(
    (patientId: number) => {
      const s = stateRef.current;
      const ev = admitFromQueue(s, patientId);
      if (!ev) {
        flashToast(
          locale === 'ko'
            ? '모든 중증 베드가 위급 환자 수용 중입니다.'
            : 'All trauma bays are occupied by critical patients.',
        );
        return;
      }
      if (ev.type === 'silent-reveal') {
        audioRef.current?.playChime(false);
        flashToast(
          locale === 'ko'
            ? `🚨 ${ev.patientCode} 숨은 대동맥 박리 (KTAS 1) 감지!`
            : `🚨 ${ev.patientCode} Silent Aortic Dissection (KTAS 1)!`,
        );
      } else {
        audioRef.current?.playChime(true);
      }
      syncHud();
    },
    [flashToast, locale, syncHud],
  );

  const handleTriageCheck = useCallback(
    (patientId: number) => {
      const ev = triageQueuePatient(stateRef.current, patientId);
      if (ev?.type === 'silent-reveal') {
        audioRef.current?.playChime(false);
        flashToast(
          locale === 'ko'
            ? `🚨 ${ev.patientCode} 활력징후 확인 → 숨은 초응급 KTAS 1!`
            : `🚨 ${ev.patientCode} Vitals Checked → Hidden KTAS 1!`,
        );
      }
      syncHud();
    },
    [flashToast, locale, syncHud],
  );

  // Keyboard shortcuts: 1-4 interventions, Space pause
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === '1') handleIntervention('defib');
      else if (e.key === '2') handleIntervention('oxygen');
      else if (e.key === '3') handleIntervention('blood');
      else if (e.key === '4') handleIntervention('epi');
      else if (e.key === ' ') {
        e.preventDefault();
        stateRef.current.paused = !stateRef.current.paused;
        setPaused(stateRef.current.paused);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleIntervention]);

  // Audio init
  useEffect(() => {
    const audio = new ErAudioEngine();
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

  // Adaptive Quality Tier init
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

    let renderer: ErTriageRenderer;
    try {
      renderer = new ErTriageRenderer(glCanvas);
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

    const handleEvents = (evs: ErEvent[]) => {
      for (const ev of evs) {
        if (ev.type === 'stabilized' && ev.bayIndex !== undefined) {
          renderer.emitBurst(ev.bayIndex, 'stabilized', cinemaMode);
          audioRef.current?.playChime(true);
          flashToast(
            locale === 'ko'
              ? `✅ ${ev.patientCode} 안정화 완료 · 중환자실 이송!`
              : `✅ ${ev.patientCode} Stabilized & Transferred!`,
          );
        } else if (ev.type === 'arrest' && ev.bayIndex !== undefined) {
          audioRef.current?.playChime(false);
          flashToast(
            locale === 'ko'
              ? `⚡ BAY 0${ev.bayIndex + 1} 심실세동 발생! 즉시 제세동!`
              : `⚡ BAY 0${ev.bayIndex + 1} V-Fib Arrest! Defib Now!`,
          );
        } else if (ev.type === 'code-blue') {
          audioRef.current?.playChime(false);
          flashToast(
            locale === 'ko'
              ? `💔 ${ev.patientCode} 코드블루 발생`
              : `💔 ${ev.patientCode} Code Blue`,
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
      const evs = stepErState(s, dt);
      if (evs.length > 0) handleEvents(evs);

      // Periodic pulse-oximeter cardiac beep synced to selected bay HR
      const selP = s.bays[s.selectedBay];
      if (!s.paused && s.status === 'running' && selP) {
        const interval = 60 / Math.max(40, selP.hr);
        beepAccumRef.current += dt;
        if (beepAccumRef.current >= interval) {
          beepAccumRef.current = 0;
          audioRef.current?.playPulseBeep(selP.spo2, selP.rhythm === 'vfib');
        }
      }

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
  }, [cinemaMode, copy, flashToast, locale, qualityPref, resolvedTier, syncHud]);

  const handleCanvasClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const u = (e.clientX - rect.left) / Math.max(rect.width, 1);
      const v = 1 - (e.clientY - rect.top) / Math.max(rect.height, 1);
      const bayRects = getBayRects(cinemaMode);
      for (let i = 0; i < BAY_COUNT; i++) {
        const b = bayRects[i];
        if (u >= b.x0 && u <= b.x1 && v >= b.y0 && v <= b.y1) {
          selectBay(stateRef.current, i);
          syncHud();
          return;
        }
      }
    },
    [cinemaMode, syncHud],
  );

  const selectedPatient: ErPatient | null = hud.bays[hud.selectedBay] ?? null;

  return (
    <section className="mx-auto w-full max-w-6xl space-y-4">
      {/* Top Scenario & Mode Bar (OIYO 결 flat tokens — zero nested cards) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {ER_SCENARIOS.map((sc) => {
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
                {sc.id === 'highway-pileup' && <Ambulance className="h-3.5 w-3.5" />}
                {sc.id === 'concert-crowd' && <Wind className="h-3.5 w-3.5" />}
                {sc.id === 'winter-black-ice' && <HeartPulse className="h-3.5 w-3.5" />}
                {sc.id === 'free-er-lab' && <FlaskConical className="h-3.5 w-3.5" />}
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

      {/* Live Telemetry KPI Strip */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-xl border border-border bg-card px-3.5 py-2.5">
          <p className="text-xs font-medium text-muted-foreground">{copy.clock}</p>
          <p className="font-mono text-lg font-bold tracking-tight text-foreground">{hud.clock}</p>
        </div>
        <div className="rounded-xl border border-border bg-card px-3.5 py-2.5">
          <p className="text-xs font-medium text-muted-foreground">{copy.saved}</p>
          <p className="font-mono text-lg font-bold text-snake-jade">{hud.saved}</p>
        </div>
        <div className="rounded-xl border border-border bg-card px-3.5 py-2.5">
          <p className="text-xs font-medium text-muted-foreground">{copy.lost}</p>
          <p className="font-mono text-lg font-bold text-destructive">
            {hud.lost} / {hud.maxLosses}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card px-3.5 py-2.5">
          <p className="text-xs font-medium text-muted-foreground">{copy.accuracy}</p>
          <p className="font-mono text-lg font-bold text-chart-2">{hud.accuracy}%</p>
        </div>
      </div>

      {/* 4-Pass WebGL 2 Multi-Lead ECG Stage */}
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
            {hud.status === 'victory' ? (
              <ShieldCheck className="mb-3 h-12 w-12 text-snake-jade" />
            ) : (
              <AlertTriangle className="mb-3 h-12 w-12 text-destructive" />
            )}
            <h3 className="text-xl font-bold text-primary-foreground">
              {hud.status === 'victory' ? copy.victoryTitle : copy.overloadTitle}
            </h3>
            <p className="mt-2 font-mono text-sm text-muted-foreground">
              {copy.saved}: {hud.saved} · {copy.lost}: {hud.lost} · {copy.accuracy}: {hud.accuracy}%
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

      {/* Selected Bay Trauma Intervention Deck */}
      <div className="space-y-2 rounded-2xl border border-border bg-card p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
            <span className="rounded bg-primary/15 px-2 py-0.5 font-mono text-primary">
              BAY 0{hud.selectedBay + 1}
            </span>
            <span>
              {selectedPatient
                ? `${selectedPatient.code} · ${getConditionLabel(selectedPatient.condition, locale, selectedPatient.revealed)}`
                : copy.admitHint}
            </span>
          </div>
          <span className="text-xs text-muted-foreground">{copy.hotkeyHint}</span>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <button
            type="button"
            disabled={!selectedPatient || hud.defibCooldown > 0 || hud.status !== 'running'}
            onClick={() => handleIntervention('defib')}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-destructive/40 bg-destructive/15 px-3 py-2.5 text-xs font-bold text-destructive transition-colors hover:bg-destructive/25 disabled:opacity-40"
          >
            <Zap className="h-4 w-4" />
            <span>
              {copy.defibBtn}
              {hud.defibCooldown > 0 ? ` (${hud.defibCooldown.toFixed(1)}s)` : ''}
            </span>
          </button>

          <button
            type="button"
            disabled={!selectedPatient || hud.status !== 'running'}
            onClick={() => handleIntervention('oxygen')}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-chart-2/40 bg-chart-2/15 px-3 py-2.5 text-xs font-bold text-chart-2 transition-colors hover:bg-chart-2/25 disabled:opacity-40"
          >
            <Wind className="h-4 w-4" />
            <span>{copy.o2Btn}</span>
          </button>

          <button
            type="button"
            disabled={!selectedPatient || hud.status !== 'running'}
            onClick={() => handleIntervention('blood')}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-chart-5/40 bg-chart-5/15 px-3 py-2.5 text-xs font-bold text-destructive transition-colors hover:bg-chart-5/25 disabled:opacity-40"
          >
            <Droplets className="h-4 w-4" />
            <span>{copy.bloodBtn}</span>
          </button>

          <button
            type="button"
            disabled={!selectedPatient || hud.epiStock <= 0 || hud.status !== 'running'}
            onClick={() => handleIntervention('epi')}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-warning/40 bg-warning/15 px-3 py-2.5 text-xs font-bold text-warning transition-colors hover:bg-warning/25 disabled:opacity-40"
          >
            <Syringe className="h-4 w-4" />
            <span>
              {copy.epiBtn} ({hud.epiStock}/{hud.epiMaxStock})
            </span>
          </button>
        </div>
      </div>

      {/* Ambulance & Triage Intake Queue */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-bold text-foreground">
            <Siren className="h-4 w-4 text-destructive" />
            <span>{copy.queueTitle}</span>
            <span className="font-mono text-xs text-muted-foreground">({hud.queue.length}/6)</span>
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {hud.queue.map((q) => (
            <div
              key={q.id}
              className="flex flex-col justify-between gap-2 rounded-xl border border-border bg-card p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-xs font-extrabold ${ktasBadgeClass(q.ktas)}`}
                    >
                      KTAS {q.ktas}
                    </span>
                    <span className="font-mono text-xs font-bold text-foreground">{q.code}</span>
                  </div>
                  <p className="mt-1 text-xs font-medium text-muted-foreground">
                    {q.revealed
                      ? getConditionLabel(q.condition, locale, true)
                      : copy.silentUnchecked}
                  </p>
                </div>
                <span className="font-mono text-xs font-bold text-foreground">
                  {Math.round(q.stability)}%
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {!q.revealed && (
                  <button
                    type="button"
                    onClick={() => handleTriageCheck(q.id)}
                    className="flex-1 rounded-lg border border-warning/40 bg-warning/15 px-2.5 py-1.5 text-xs font-semibold text-warning hover:bg-warning/25"
                  >
                    {copy.triageBtn}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleAdmit(q.id)}
                  className="flex-1 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90"
                >
                  {copy.admitBtn}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Free ER Lab Sandbox Sliders */}
      {scenarioId === 'free-er-lab' && (
        <div className="grid grid-cols-1 gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-3">
          <label className="space-y-1 text-xs">
            <span className="flex justify-between font-medium text-foreground">
              <span>{copy.labArrival}</span>
              <span className="font-mono">{hud.labArrivalRate.toFixed(1)}x</span>
            </span>
            <input
              type="range"
              min={0.4}
              max={2.2}
              step={0.1}
              value={hud.labArrivalRate}
              onChange={(e) => {
                stateRef.current.labArrivalRate = Number(e.target.value);
                syncHud();
              }}
              className="w-full accent-primary"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="flex justify-between font-medium text-foreground">
              <span>{copy.labSeverity}</span>
              <span className="font-mono">{hud.labSeverity.toFixed(1)}x</span>
            </span>
            <input
              type="range"
              min={0.5}
              max={1.8}
              step={0.1}
              value={hud.labSeverity}
              onChange={(e) => {
                stateRef.current.labSeverity = Number(e.target.value);
                syncHud();
              }}
              className="w-full accent-primary"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="flex justify-between font-medium text-foreground">
              <span>{copy.labTeam}</span>
              <span className="font-mono">{hud.labTeamSpeed.toFixed(1)}x</span>
            </span>
            <input
              type="range"
              min={0.6}
              max={2.0}
              step={0.1}
              value={hud.labTeamSpeed}
              onChange={(e) => {
                stateRef.current.labTeamSpeed = Number(e.target.value);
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
