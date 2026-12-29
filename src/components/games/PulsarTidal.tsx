import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowDownCircle,
  ArrowUpCircle,
  Clapperboard,
  Flame,
  Gauge,
  Radio,
  RotateCcw,
  Shield,
  Sparkles,
  Volume2,
  VolumeX,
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
  ORBIT_MULTIPLIERS,
  PULSAR_PRESETS,
  createPulsarState,
  getPreset,
  stepPulsarState,
  triggerPhaseHop,
  type JudgmentKind,
  type PulsarPresetId,
  type PulsarState,
} from '../../lib/games/pulsar-tidal';
import { PulsarTidalRenderer } from '../../lib/games/pulsar-tidal-renderer';

export interface PulsarTidalProps {
  locale: Locale;
}

interface Copy {
  score: string;
  best: string;
  combo: string;
  shield: string;
  tidal: string;
  ringLabel: string;
  hopBtn: string;
  inwardBtn: string;
  outwardBtn: string;
  reset: string;
  cinema: string;
  standard: string;
  soundOn: string;
  soundOff: string;
  qualityAuto: string;
  qualityHigh: string;
  qualityLow: string;
  bpmSlider: string;
  beamSlider: string;
  tapHint: string;
  gameOverTitle: string;
  perfectLabel: string;
  nodesLabel: string;
  replay: string;
  webglFallback: string;
  notes: readonly [string, string, string];
}

const COPY: Record<Locale, Copy> = {
  ko: {
    score: '점수',
    best: '최고',
    combo: '콤보',
    shield: '실드',
    tidal: '조석력',
    ringLabel: '궤도 배율',
    hopBtn: '위상 점프 (Space)',
    inwardBtn: '안쪽 궤도 (↑)',
    outwardBtn: '바깥 궤도 (↓)',
    reset: '초기화',
    cinema: '9:16 숏폼',
    standard: '일반 화면',
    soundOn: '펄서 사운드 ON',
    soundOff: '음소거',
    qualityAuto: '화질 자동',
    qualityHigh: '고화질',
    qualityLow: '절전',
    bpmSlider: '펄서 자전 박동 (BPM)',
    beamSlider: '감마선 빔 폭',
    tapHint: '화면 클릭 · Space로 위상 점프해 감마선 빔과 성진 충격파를 돌파하세요',
    gameOverTitle: '실드 붕괴 — 조석 파쇄 완료',
    perfectLabel: '퍼펙트 위상 회피',
    nodesLabel: '공명 노드 흡수',
    replay: '다시 도전',
    webglFallback: '이 브라우저에서는 WebGL 2를 사용할 수 없습니다.',
    notes: [
      '우주 등대(Lighthouse Effect): 초신성 폭발 후 남은 중성자별 펄서는 초당 수십~수백 번 자전하며 자기극에서 쌍둥이 감마선 빔을 발사합니다.',
      '조석력 & 로슈 한계(Roche Limit): 중성자별에 가까운 안쪽 궤도(×3)일수록 중력 기울기가 급격히 커져 위성이 럭비공처럼 길게 늘어납니다.',
      '마그네타 성진(Starquake): 태양보다 100조 배 강한 자기장이 지각을 찢을 때 발생하는 성진 충격파를 박자에 맞춰 위상 점프로 넘어야 합니다.',
    ],
  },
  en: {
    score: 'Score',
    best: 'Best',
    combo: 'Combo',
    shield: 'Shield',
    tidal: 'Tidal G',
    ringLabel: 'Shell Mult',
    hopBtn: 'Phase Hop (Space)',
    inwardBtn: 'Inner Shell (↑)',
    outwardBtn: 'Outer Shell (↓)',
    reset: 'Reset',
    cinema: '9:16 Shorts',
    standard: 'Standard',
    soundOn: 'Pulsar Audio ON',
    soundOff: 'Muted',
    qualityAuto: 'Auto GFX',
    qualityHigh: 'High GFX',
    qualityLow: 'Eco GFX',
    bpmSlider: 'Pulsar Spin Rate (BPM)',
    beamSlider: 'Gamma Beam Width',
    tapHint: 'Click / Tap or press Space on the beat to Phase-Hop through gamma beams & starquakes',
    gameOverTitle: 'SHIELD COLLAPSED — TIDALLY DISRUPTED',
    perfectLabel: 'Perfect Phase Dodges',
    nodesLabel: 'Resonance Nodes',
    replay: 'Play Again',
    webglFallback: 'WebGL 2 is unavailable in this browser.',
    notes: [
      'Cosmic Lighthouse: Rapidly spinning neutron star pulsars sweep twin relativistic gamma-ray jets across space like hyper-accurate cosmic clocks.',
      'Tidal Elongation & Roche Limit: Dropping to the inner ×3 shell multiplies score but stretches your probe visibly along the steep gravity gradient.',
      'Magnetar Starquakes: Crustal fractures under 10^15-gauss magnetic fields blast radial shockwaves outward—time your Phase-Shift hop to surf right over them.',
    ],
  },
  ja: {
    score: 'スコア',
    best: '最高',
    combo: 'コンボ',
    shield: 'シールド',
    tidal: '潮汐力',
    ringLabel: '軌道倍率',
    hopBtn: '位相ジャンプ (Space)',
    inwardBtn: '内側軌道 (↑)',
    outwardBtn: '外側軌道 (↓)',
    reset: 'リセット',
    cinema: '9:16 縦画面',
    standard: '通常表示',
    soundOn: 'パルサー音 ON',
    soundOff: 'ミュート',
    qualityAuto: '画質自動',
    qualityHigh: '高画質',
    qualityLow: '軽量',
    bpmSlider: 'パルサー回転 (BPM)',
    beamSlider: 'ガンマ線ビーム幅',
    tapHint: 'クリック・Spaceで位相ジャンプしてガンマ線ビームと星震衝撃波を突破しましょう',
    gameOverTitle: 'シールド崩壊',
    perfectLabel: 'パーフェクト回避',
    nodesLabel: '共鳴ノード獲得',
    replay: 'もう一度挑戦',
    webglFallback: 'WebGL 2を利用できません。',
    notes: [
      '宇宙の灯台効果：高速自転する中性子星パルサーは磁極から双子のガンマ線ジェットを放ちます。',
      'ロシュ限界と潮汐力：内側の×3軌道ほど重力勾配が強まり、探査機が中心へ向かって引き伸ばされます。',
      'マグネター星震：超高磁場による地殻破壊の衝撃波をリズムに合わせて位相ジャンプで越えましょう。',
    ],
  },
  zh: {
    score: '得分',
    best: '最高',
    combo: '连击',
    shield: '护盾',
    tidal: '潮汐力',
    ringLabel: '轨道倍率',
    hopBtn: '相位跃迁 (Space)',
    inwardBtn: '内层轨道 (↑)',
    outwardBtn: '外层轨道 (↓)',
    reset: '重置',
    cinema: '9:16 短视频',
    standard: '标准视图',
    soundOn: '脉冲星音效 ON',
    soundOff: '静音',
    qualityAuto: '画质自动',
    qualityHigh: '高画质',
    qualityLow: '节能',
    bpmSlider: '脉冲星转速 (BPM)',
    beamSlider: '伽马射线束宽',
    tapHint: '点击屏幕或按 Space 踩点相位跃迁，穿越伽马射线束与星震冲击波',
    gameOverTitle: '护盾崩溃 — 潮汐瓦解',
    perfectLabel: '完美相位闪避',
    nodesLabel: '共鸣节点收集',
    replay: '再来一局',
    webglFallback: '当前浏览器不支持 WebGL 2。',
    notes: [
      '宇宙灯塔效应：超高速自转的中子星脉冲星从磁极喷射出对称的相对论伽马射线束。',
      '潮汐拉伸与洛希极限：越靠近内层 ×3 轨道，潮汐力越强，探测器会被明显拉长。',
      '磁星震荡：极端磁场撕裂星壳释放径向冲击波，踩准节拍相位跃迁即可安全穿越。',
    ],
  },
  fr: {
    score: 'Score',
    best: 'Record',
    combo: 'Combo',
    shield: 'Bouclier',
    tidal: 'Marée G',
    ringLabel: 'Multi',
    hopBtn: 'Saut de Phase (Space)',
    inwardBtn: 'Orbite Int. (↑)',
    outwardBtn: 'Orbite Ext. (↓)',
    reset: 'Réinitialiser',
    cinema: '9:16 Shorts',
    standard: 'Standard',
    soundOn: 'Audio Pulsar ON',
    soundOff: 'Muet',
    qualityAuto: 'GFX Auto',
    qualityHigh: 'GFX Haut',
    qualityLow: 'GFX Éco',
    bpmSlider: 'Cadence Pulsar (BPM)',
    beamSlider: 'Largeur du Faisceau',
    tapHint: 'Cliquez ou appuyez sur Espace en rythme pour esquiver les jets gamma et séismes stellaires',
    gameOverTitle: 'BOUCLIER DÉTRUIT',
    perfectLabel: 'Esquives Parfaites',
    nodesLabel: 'Nœuds Résonants',
    replay: 'Rejouer',
    webglFallback: 'WebGL 2 indisponible.',
    notes: [
      'Phare cosmique : le pulsar balaie l’espace de deux faisceaux gamma relativistes à cadence d’horloge.',
      'Effet de marée : sur l’orbite interne ×3, le gradient gravitationnel étire visiblement votre sonde.',
      'Séismes de magnétar : bondissez en phase par-dessus les ondes de choc radiales pour multiplier vos points.',
    ],
  },
  es: {
    score: 'Puntos',
    best: 'Récord',
    combo: 'Combo',
    shield: 'Escudo',
    tidal: 'Marea G',
    ringLabel: 'Multi',
    hopBtn: 'Salto de Fase (Space)',
    inwardBtn: 'Órbita Int. (↑)',
    outwardBtn: 'Órbita Ext. (↓)',
    reset: 'Reiniciar',
    cinema: '9:16 Shorts',
    standard: 'Estándar',
    soundOn: 'Audio Púlsar ON',
    soundOff: 'Silencio',
    qualityAuto: 'GFX Auto',
    qualityHigh: 'GFX Alto',
    qualityLow: 'GFX Eco',
    bpmSlider: 'Pulso (BPM)',
    beamSlider: 'Ancho del Haz',
    tapHint: 'Haz clic o pulsa Espacio al ritmo para saltar de fase a través de haces gamma y terremotos estelares',
    gameOverTitle: 'ESCUDO COLAPSADO',
    perfectLabel: 'Esquives Perfectos',
    nodesLabel: 'Nodos Resonantes',
    replay: 'Jugar de nuevo',
    webglFallback: 'WebGL 2 no disponible.',
    notes: [
      'Faro cósmico: una estrella de neutrones en rotación barre el espacio con dos chorros gamma relativistas.',
      'Fuerza de marea: acercarte a la órbita interna ×3 multiplica puntos pero estira tu sonda.',
      'Terremotos de magnetar: salta de fase al ritmo para cruzar las ondas de choque radiales.',
    ],
  },
};

interface HudSnapshot {
  score: number;
  combo: number;
  maxCombo: number;
  shieldPct: number;
  tidalStrain: number;
  ringIndex: 0 | 1 | 2;
  bpm: number;
  perfectCount: number;
  nodesCollected: number;
  status: 'playing' | 'gameover';
  lastJudgment: JudgmentKind;
}

/** Synthesizes authentic radio-telescope pulsar beat thump + musical chimes via Web Audio API. */
class PulsarAudioSynth {
  private ctx: AudioContext | null = null;
  enabled = false;

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) this.ctx = new Ctx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  playBeat(isStarquake: boolean): void {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isStarquake ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(isStarquake ? 155 : 112, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + (isStarquake ? 0.19 : 0.11));
    gain.gain.setValueAtTime(isStarquake ? 0.16 : 0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + (isStarquake ? 0.2 : 0.12));
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  playCue(kind: 'hop' | 'perfect' | 'resonance' | 'hit', combo: number): void {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const baseNote = pentatonic[combo % pentatonic.length];

    if (kind === 'hit') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.22);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    } else if (kind === 'perfect') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(baseNote, now);
      osc.frequency.exponentialRampToValueAtTime(baseNote * 1.5, now + 0.14);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    } else if (kind === 'resonance') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseNote * 1.25, now);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(310, now);
      osc.frequency.exponentialRampToValueAtTime(490, now + 0.07);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    }
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }
}

export default function PulsarTidal({ locale }: PulsarTidalProps) {
  const c = COPY[locale] ?? COPY.en;

  const [presetId, setPresetId] = useState<PulsarPresetId>('crab');
  const [cinemaMode, setCinemaMode] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [qualityPref, setQualityPref] = useState<QualityPreference>('auto');
  const [resolvedTier, setResolvedTier] = useState<ResolvedQualityTier>('high');
  const [webglFailed, setWebglFailed] = useState(false);
  const [bestScore, setBestScore] = useState(0);
  const [zenBpm, setZenBpm] = useState(96);
  const [zenBeamWidth, setZenBeamWidth] = useState(0.15);

  const stateRef = useRef<PulsarState>(createPulsarState('crab', { warmup: true }));
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<PulsarTidalRenderer | null>(null);
  const monitorRef = useRef<AdaptiveTierMonitor>(new AdaptiveTierMonitor('high'));
  const qualityPrefRef = useRef<QualityPreference>('auto');
  const audioRef = useRef<PulsarAudioSynth>(new PulsarAudioSynth());
  const bestScoreRef = useRef(0);

  const [hud, setHud] = useState<HudSnapshot>(() => ({
    score: 0,
    combo: 0,
    maxCombo: 0,
    shieldPct: 100,
    tidalStrain: stateRef.current.tidalStrain,
    ringIndex: stateRef.current.ringIndex,
    bpm: stateRef.current.bpm,
    perfectCount: 0,
    nodesCollected: 0,
    status: 'playing',
    lastJudgment: null,
  }));

  const preset = getPreset(presetId);

  const syncHudFromState = useCallback((st: PulsarState) => {
    if (st.score > bestScoreRef.current) {
      bestScoreRef.current = st.score;
      setBestScore(st.score);
    }
    setHud({
      score: st.score,
      combo: st.combo,
      maxCombo: st.maxCombo,
      shieldPct: Math.round(st.shieldPct),
      tidalStrain: st.tidalStrain,
      ringIndex: st.ringIndex,
      bpm: st.bpm,
      perfectCount: st.perfectCount,
      nodesCollected: st.nodesCollected,
      status: st.status,
      lastJudgment: st.lastJudgment,
    });
  }, []);

  const loadPreset = useCallback(
    (nextId: PulsarPresetId) => {
      const p = getPreset(nextId);
      setPresetId(p.id);
      if (p.id === 'zen') {
        setZenBpm(p.bpm);
        setZenBeamWidth(p.beamHalfAngle);
      }
      const next = createPulsarState(p.id, { warmup: true });
      stateRef.current = next;
      syncHudFromState(next);
    },
    [syncHudFromState],
  );

  // Support shareable ?preset=crab|millisecond|magnetar|zen&cinema=1 deep links
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const pParam = sp.get('preset') as PulsarPresetId | null;
    if (pParam && PULSAR_PRESETS.some((p) => p.id === pParam)) {
      loadPreset(pParam);
    }
    if (sp.get('cinema') === '1') {
      setCinemaMode(true);
    }
  }, [loadPreset]);

  const handleHop = useCallback(
    (dir: 'cycle' | 'in' | 'out') => {
      const st = stateRef.current;
      if (st.status === 'gameover') {
        loadPreset(st.presetId);
        return;
      }
      audioRef.current.unlock();
      const prevPerfect = st.perfectCount;
      triggerPhaseHop(st, dir);
      audioRef.current.playCue(st.perfectCount > prevPerfect ? 'perfect' : 'hop', st.combo);
      syncHudFromState(st);
    },
    [loadPreset, syncHudFromState],
  );

  // Keyboard controls: Space (cycle Phase-Hop), ArrowUp/W (inner shell), ArrowDown/S (outer shell), R (reset)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleHop('cycle');
      } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        handleHop('in');
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        handleHop('out');
      } else if (e.code === 'KeyR') {
        loadPreset(stateRef.current.presetId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleHop, loadPreset]);

  // Apply quality tier preference changes
  useEffect(() => {
    qualityPrefRef.current = qualityPref;
    const gl = rendererRef.current?.getContext() ?? null;
    const nextTier = resolveQualityTier(qualityPref, detectDeviceHints(gl));
    monitorRef.current.setTier(nextTier);
    setResolvedTier(nextTier);
    if (rendererRef.current) {
      rendererRef.current.setQualityTier(nextTier);
      rendererRef.current.resize(QUALITY_PROFILES[nextTier].dprCap);
    }
  }, [qualityPref]);

  // Mount 4-Pass WebGL 2 renderer & main simulation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const renderer = PulsarTidalRenderer.create(canvas);
    if (!renderer) {
      setWebglFailed(true);
      return;
    }
    setWebglFailed(false);
    rendererRef.current = renderer;

    const initialTier = resolveQualityTier(qualityPrefRef.current, detectDeviceHints(renderer.getContext()));
    monitorRef.current.setTier(initialTier);
    setResolvedTier(initialTier);
    renderer.setQualityTier(initialTier);
    renderer.resize(QUALITY_PROFILES[initialTier].dprCap);

    const onResize = () => {
      renderer.resize(QUALITY_PROFILES[monitorRef.current.current].dprCap);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(canvas);

    let raf = 0;
    let lastMs = performance.now();
    let hudAccum = 0;

    const tick = (now: number) => {
      const dt = Math.min((now - lastMs) / 1000, 0.05);
      lastMs = now;

      const st = stateRef.current;
      const prevNodes = st.nodesCollected;
      const prevShield = st.shieldPct;
      const prevPerfect = st.perfectCount;

      stepPulsarState(st, dt, false);

      if (st.beatTriggered) {
        const curPreset = getPreset(st.presetId);
        const isQuake = curPreset.starquakeEveryBeats > 0 && st.beatCount % curPreset.starquakeEveryBeats === 0;
        audioRef.current.playBeat(isQuake);
      }
      if (st.perfectCount > prevPerfect) {
        audioRef.current.playCue('perfect', st.combo);
      } else if (st.nodesCollected > prevNodes) {
        audioRef.current.playCue('resonance', st.combo);
      } else if (st.shieldPct < prevShield) {
        audioRef.current.playCue('hit', 0);
      }

      if (monitorRef.current.record(dt, qualityPrefRef.current === 'auto')) {
        const nextTier = monitorRef.current.current;
        setResolvedTier(nextTier);
        renderer.setQualityTier(nextTier);
        renderer.resize(QUALITY_PROFILES[nextTier].dprCap);
      }

      renderer.render(st, dt);

      hudAccum += dt;
      if (hudAccum >= 0.08 || st.status === 'gameover') {
        hudAccum = 0;
        syncHudFromState(st);
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [syncHudFromState]);

  const toggleSound = () => {
    audioRef.current.unlock();
    const next = !soundEnabled;
    audioRef.current.enabled = next;
    setSoundEnabled(next);
  };

  const cycleQuality = () => {
    setQualityPref((prev) => (prev === 'auto' ? 'high' : prev === 'high' ? 'low' : 'auto'));
  };

  const qualityLabel =
    qualityPref === 'auto'
      ? `${c.qualityAuto} (${resolvedTier.toUpperCase()})`
      : qualityPref === 'high'
        ? c.qualityHigh
        : c.qualityLow;

  return (
    <section className="mx-auto w-full max-w-6xl">
      {/* Top Toolbar: Presets + Mode / Audio / Quality Controls */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist">
          {PULSAR_PRESETS.map((p) => {
            const active = p.id === presetId;
            return (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => loadPreset(p.id)}
                className={
                  active
                    ? 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground shadow-sm'
                    : 'inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground hover:bg-accent'
                }
              >
                {p.id === 'magnetar' ? (
                  <Flame className="h-4 w-4" aria-hidden="true" />
                ) : p.id === 'zen' ? (
                  <Radio className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Zap className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{locale === 'ko' ? p.name.ko : p.name.en}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={toggleSound}
            className={
              soundEnabled
                ? 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground'
                : 'inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent'
            }
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" aria-hidden="true" /> : <VolumeX className="h-4 w-4" aria-hidden="true" />}
            {soundEnabled ? c.soundOn : c.soundOff}
          </button>

          <button
            type="button"
            onClick={cycleQuality}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent"
          >
            <Gauge className="h-4 w-4" aria-hidden="true" />
            {qualityLabel}
          </button>

          <button
            type="button"
            onClick={() => setCinemaMode((p) => !p)}
            className={
              cinemaMode
                ? 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground'
                : 'inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent'
            }
          >
            <Clapperboard className="h-4 w-4" aria-hidden="true" />
            {cinemaMode ? c.standard : c.cinema}
          </button>

          <button
            type="button"
            onClick={() => loadPreset(presetId)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            {c.reset}
          </button>
        </div>
      </div>

      {/* Main 4-Pass WebGL 2 Pulsar Arena Viewport */}
      <div
        className={
          cinemaMode
            ? 'relative mx-auto h-160 w-full max-w-sm overflow-hidden rounded-2xl border border-border bg-foreground shadow-xl'
            : 'relative aspect-video w-full overflow-hidden rounded-2xl border border-border bg-foreground shadow-xl'
        }
      >
        {webglFailed ? (
          <div className="flex h-full w-full items-center justify-center p-6 text-center text-sm text-primary-foreground">
            {c.webglFallback}
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            onPointerDown={() => handleHop('cycle')}
            className="h-full w-full cursor-pointer touch-none"
            aria-label={locale === 'ko' ? preset.name.ko : preset.name.en}
          />
        )}

        {/* Top-Left Live Telemetry HUD */}
        <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-2">
          <div className="rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md">
            <div className="text-xs text-muted-foreground">{c.score}</div>
            <div className="text-sm font-bold tabular-nums text-foreground">{hud.score.toLocaleString()}</div>
          </div>

          <div className="rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md">
            <div className="text-xs text-muted-foreground">{c.combo}</div>
            <div className="text-sm font-bold tabular-nums text-primary">{hud.combo}x</div>
          </div>

          {!preset.isSandbox && (
            <div className="rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md">
              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                {c.shield}
              </div>
              <div className="text-sm font-bold tabular-nums text-foreground">{hud.shieldPct}%</div>
            </div>
          )}

          {!cinemaMode && (
            <div className="hidden rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md sm:block">
              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                {c.tidal}
              </div>
              <div className="text-sm font-bold tabular-nums text-foreground">
                {hud.tidalStrain.toFixed(1)}g (×{ORBIT_MULTIPLIERS[hud.ringIndex]})
              </div>
            </div>
          )}
        </div>

        {/* Top-Right BPM & Best Score Pill */}
        <div className="pointer-events-none absolute top-3 right-3 flex items-center gap-2">
          <div className="rounded-lg bg-background/85 px-2.5 py-1.5 text-right backdrop-blur-md">
            <div className="text-xs text-muted-foreground">BPM</div>
            <div className="text-sm font-bold tabular-nums text-foreground">{hud.bpm}</div>
          </div>
          {!cinemaMode && bestScore > 0 && (
            <div className="hidden rounded-lg bg-background/85 px-2.5 py-1.5 text-right backdrop-blur-md sm:block">
              <div className="text-xs text-muted-foreground">{c.best}</div>
              <div className="text-sm font-bold tabular-nums text-foreground">{bestScore.toLocaleString()}</div>
            </div>
          )}
        </div>

        {/* Momentary Rhythm Judgment Toast */}
        {hud.lastJudgment && hud.status === 'playing' && (
          <div className="pointer-events-none absolute top-18 left-1/2 -translate-x-1/2">
            <div
              className={
                hud.lastJudgment === 'HIT'
                  ? 'flex items-center gap-1.5 rounded-full bg-destructive px-3.5 py-1 text-xs font-bold text-destructive-foreground shadow-md'
                  : 'flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-1 text-xs font-bold text-primary-foreground shadow-md'
              }
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{hud.lastJudgment}</span>
            </div>
          </div>
        )}

        {/* Bottom-Right Controls Hint */}
        {hud.status === 'playing' && (
          <div className="pointer-events-none absolute right-3 bottom-3 rounded-full bg-background/80 px-3 py-1 text-xs font-medium text-foreground backdrop-blur-md">
            {c.tapHint}
          </div>
        )}

        {/* Game Over Overlay */}
        {hud.status === 'gameover' && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/75 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 text-center shadow-xl space-y-4">
              <h2 className="text-lg font-bold text-foreground">{c.gameOverTitle}</h2>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div>
                  <div className="text-xs text-muted-foreground">{c.score}</div>
                  <div className="text-base font-bold tabular-nums text-foreground">{hud.score.toLocaleString()}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">{c.perfectLabel}</div>
                  <div className="text-base font-bold tabular-nums text-primary">{hud.perfectCount}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">{c.nodesLabel}</div>
                  <div className="text-base font-bold tabular-nums text-foreground">{hud.nodesCollected}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => loadPreset(presetId)}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                {c.replay}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Tactile Control Deck (Flat Single Surface — OIYO 결) */}
      <div className="mt-4 rounded-xl border border-border bg-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-medium text-foreground">
            {locale === 'ko' ? preset.subtitle.ko : preset.subtitle.en}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleHop('in')}
              className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-sm font-medium text-foreground hover:bg-accent"
            >
              <ArrowUpCircle className="h-4 w-4" aria-hidden="true" />
              {c.inwardBtn}
            </button>
            <button
              type="button"
              onClick={() => handleHop('cycle')}
              className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm"
            >
              <Zap className="h-4 w-4" aria-hidden="true" />
              {c.hopBtn}
            </button>
            <button
              type="button"
              onClick={() => handleHop('out')}
              className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-sm font-medium text-foreground hover:bg-accent"
            >
              <ArrowDownCircle className="h-4 w-4" aria-hidden="true" />
              {c.outwardBtn}
            </button>
          </div>
        </div>

        {/* Radio Telescope Lab Sandbox Sliders */}
        {preset.isSandbox && (
          <div className="grid gap-4 pt-1 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-foreground">
                <span>{c.bpmSlider}</span>
                <span className="tabular-nums text-muted-foreground">{zenBpm} BPM</span>
              </div>
              <input
                type="range"
                min={60}
                max={180}
                step={2}
                value={zenBpm}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setZenBpm(val);
                  stateRef.current.bpm = val;
                }}
                className="h-2 w-full cursor-pointer accent-primary"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs font-medium text-foreground">
                <span>{c.beamSlider}</span>
                <span className="tabular-nums text-muted-foreground">{Math.round((zenBeamWidth * 180) / Math.PI)}°</span>
              </div>
              <input
                type="range"
                min={0.08}
                max={0.28}
                step={0.01}
                value={zenBeamWidth}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setZenBeamWidth(val);
                  stateRef.current.beamHalfAngle = val;
                }}
                className="h-2 w-full cursor-pointer accent-primary"
              />
            </label>
          </div>
        )}
      </div>

      {/* Astrophysics Explainer Strip */}
      <ul className="mt-5 grid gap-3 sm:grid-cols-3">
        {c.notes.map((note, idx) => (
          <li key={idx} className="rounded-xl border border-border bg-card p-4 text-sm leading-relaxed text-muted-foreground">
            {note}
          </li>
        ))}
      </ul>
    </section>
  );
}
