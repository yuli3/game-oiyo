import { useCallback, useEffect, useRef, useState } from 'react';
import { shareTextLabel } from '../../lib/games/share-labels';
import {
  loadArcadePassProgress,
  reportMissionProgress,
  saveArcadePassProgress,
} from '../../lib/games/arcade-pass';
import { useArcadePortal } from '../../lib/games/arcade-portal';
import { celebrate } from '../../lib/games/celebration';
import { useCardTiltPro, MobileHapticsPro, useGameJuicePro, RetroChiptuneSynth } from '../../lib/games/engine-suite-unified';
import { recordResult } from '../../lib/games/records';
import { FROSTPUNK_RING_SPRITES } from '../../lib/games/sprites';
import { pickText } from "../../lib/games/pick-text";
import { localName } from "../../lib/games/local-name";

function TiltFrostButton({
  children,
  onClick,
  disabled,
  className,
  title,
  'aria-label': ariaLabel,
  'aria-pressed': ariaPressed,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
  title?: string;
  'aria-label'?: string;
  'aria-pressed'?: boolean;
}) {
  const { transformCss, onPointerMove, onPointerLeave, triggerPop } = useCardTiltPro();
  return (
    <button
      type="button"
      disabled={disabled}
      title={title}
      aria-label={ariaLabel}
      aria-pressed={ariaPressed}
      style={{ '--card-tilt': transformCss } as React.CSSProperties}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onClick={() => {
        triggerPop(0.2);
        onClick?.();
      }}
      className={`will-change-transform transform-(--card-tilt) ${className ?? ''}`}
    >
      {children}
    </button>
  );
}
import {
  BUILDING_COSTS,
  constructFrostBuilding,
  createInitialFrostpunkRingState,
  enactFrostLaw,
  stepFrostpunkHour,
  toggleGeneratorOverdrive,
  upgradeSteamGenerator,
  type FrostBuildingType,
  type FrostLawId,
  type FrostpunkRingState,
} from '../../lib/games/frostpunk-ring';
import type { Locale } from '../../lib/i18n';

import UnityEditionLabel from "../ui/game/UnityEditionLabel";
interface Props {
  locale?: Locale;
}

const BUILDING_LABELS: Record<
  FrostBuildingType,
  { emoji: string; ko: string; en: string }
> = {
  empty: { emoji: '❄️', ko: '빈 눈밭 구획', en: 'Empty Snow Slot' },
  bunkhouse: { emoji: '🏠', ko: '보온 합숙소', en: 'Insulated Bunkhouse' },
  'coal-thumper': { emoji: '⛏️', ko: '석탄 채굴 파쇄기', en: 'Coal Thumper' },
  sawmill: { emoji: '🪚', ko: '증기 제재·제강소', en: 'Steam Sawmill & Foundry' },
  infirmary: { emoji: '🏥', ko: '의무실 진료소', en: 'Steam Infirmary' },
  beacon: { emoji: '📡', ko: '설원 정찰 관측탑', en: 'Frostland Beacon' },
};

export default function FrostpunkRing({ locale = 'en' }: Props) {
  const isKo = locale === 'ko';
  const [state, setState] = useState<FrostpunkRingState>(() =>
    createInitialFrostpunkRingState(20261027)
  );
  const [copied, setCopied] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const spritesRef = useRef<Record<string, HTMLImageElement>>({});
  const { isImmersive, containerRef, togglePortal, labels: portalLabels } =
    useArcadePortal({ locale });
  const { shakeCssVars, addTrauma } = useGameJuicePro();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const load = (key: string, src: string) => {
      const img = new Image();
      img.src = src;
      img.onload = () => {
        spritesRef.current[key] = img;
      };
    };
    load('generator', FROSTPUNK_RING_SPRITES.generator);
    load('thumper', FROSTPUNK_RING_SPRITES.thumper);
    load('bunkhouse', FROSTPUNK_RING_SPRITES.bunkhouse);
    load('trophy', FROSTPUNK_RING_SPRITES.trophy);
  }, []);

  const ensureAudio = useCallback(() => {
    if (typeof window === 'undefined') return null;
    if (!audioRef.current) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (Ctx) audioRef.current = new Ctx();
    }
    return audioRef.current;
  }, []);

  useEffect(() => {
    if (state.status === 'won') {
      try {
        const dateKey = new Date().toISOString().slice(0, 10);
        const current = loadArcadePassProgress(dateKey);
        const updated = reportMissionProgress(current, 'heat-ring-city', 1);
        saveArcadePassProgress(updated);
      } catch {
        // ignore storage errors
      }
      recordResult('heat-ring-city', 'w');
      MobileHapticsPro.success();
      addTrauma(0.5);
      RetroChiptuneSynth.playPowerup(audioRef.current, 0.12);
      if (containerRef.current) {
        celebrate(containerRef.current, { preset: 'stardust' });
      }
    } else if (state.status === 'lost') {
      recordResult('heat-ring-city', 'l');
      MobileHapticsPro.error();
      addTrauma(0.6);
      RetroChiptuneSynth.playGameOver(audioRef.current);
    }
  }, [addTrauma, state.status]);

  // Draw concentric Heat Ring city canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;

    ctx.clearRect(0, 0, w, h);

    // Frozen crater background
    const bgGrad = ctx.createRadialGradient(cx, cy, 18, cx, cy, w * 0.52);
    if (state.generatorOn) {
      bgGrad.addColorStop(
        0,
        state.overdriveActive ? 'rgba(239, 68, 68, 0.55)' : 'rgba(249, 115, 22, 0.45)'
      );
      bgGrad.addColorStop(0.45, 'rgba(30, 41, 59, 0.92)');
      bgGrad.addColorStop(1, '#090d16');
    } else {
      bgGrad.addColorStop(0, '#1e293b');
      bgGrad.addColorStop(1, '#090d16');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Draw 4 concentric rings
    const ringRadii = [52, 88, 124, 158];
    ringRadii.forEach((radius, idx) => {
      const ringNum = (idx + 1) as 1 | 2 | 3 | 4;
      const isHeated =
        state.generatorOn &&
        (ringNum <= state.generatorLevel ||
          (state.overdriveActive && ringNum <= state.generatorLevel + 1));
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = isHeated
        ? state.overdriveActive
          ? 'rgba(248, 113, 113, 0.55)'
          : 'rgba(251, 146, 60, 0.5)'
        : 'rgba(56, 189, 248, 0.25)';
      ctx.lineWidth = isHeated ? 3 : 1.5;
      ctx.stroke();
    });

    // Draw radial slots on rings
    state.slots.forEach((slot) => {
      const sectorsInRing = slot.ring === 1 ? 6 : 8;
      const angle = (slot.sector / sectorsInRing) * Math.PI * 2 - Math.PI / 2;
      const r = ringRadii[slot.ring - 1];
      const sx = cx + Math.cos(angle) * r;
      const sy = cy + Math.sin(angle) * r;

      const isSelected = state.selectedSlotId === slot.id;
      ctx.beginPath();
      ctx.arc(sx, sy, isSelected ? 15 : 12, 0, Math.PI * 2);
      if (slot.building === 'empty') {
        ctx.fillStyle = slot.frozen
          ? 'rgba(30, 58, 138, 0.55)'
          : 'rgba(71, 85, 105, 0.65)';
      } else {
        ctx.fillStyle = slot.frozen ? '#1d4ed8' : '#ea580c';
      }
      ctx.fill();
      ctx.lineWidth = isSelected ? 2.5 : 1.2;
      ctx.strokeStyle = isSelected ? '#facc15' : '#94a3b8';
      ctx.stroke();

      if (slot.building === 'bunkhouse' && spritesRef.current['bunkhouse']) {
        ctx.drawImage(spritesRef.current['bunkhouse'], sx - 13, sy - 13, 26, 26);
      } else if (slot.building === 'coal-thumper' && spritesRef.current['thumper']) {
        ctx.drawImage(spritesRef.current['thumper'], sx - 13, sy - 13, 26, 26);
      } else {
        ctx.font = '11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(BUILDING_LABELS[slot.building].emoji, sx, sy);
      }
    });

    // Central Steam Generator Tower
    const genImg = spritesRef.current['generator'];
    if (genImg) {
      if (state.generatorOn) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, 32, 0, Math.PI * 2);
        ctx.fillStyle = state.overdriveActive
          ? 'rgba(239, 68, 68, 0.45)'
          : 'rgba(249, 115, 22, 0.35)';
        ctx.fill();
        ctx.restore();
      }
      ctx.drawImage(genImg, cx - 28, cy - 28, 56, 56);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`LV.${state.generatorLevel}`, cx, cy + 24);
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy, 26, 0, Math.PI * 2);
      ctx.fillStyle = state.generatorOn
        ? state.overdriveActive
          ? '#dc2626'
          : '#f97316'
        : '#334155';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#fde047';
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`LV.${state.generatorLevel}`, cx, cy - 3);
      ctx.font = '9px monospace';
      ctx.fillText(`${state.ambientTempC}°C`, cx, cy + 9);
    }
  }, [state]);

  const selectedSlot =
    state.slots.find((s) => s.id === state.selectedSlotId) ?? state.slots[0];

  const onBuild = (building: Exclude<FrostBuildingType, 'empty'>) => {
    if (!selectedSlot) return;
    MobileHapticsPro.medium();
    RetroChiptuneSynth.playBlip(ensureAudio());
    setState((prev) => constructFrostBuilding(prev, selectedSlot.id, building));
  };

  const onAdvanceShift = () => {
    MobileHapticsPro.light();
    RetroChiptuneSynth.playBlip(ensureAudio());
    setState((prev) => {
      const next = stepFrostpunkHour(prev, 4);
      if (next.ambientTempC < prev.ambientTempC || next.sickCitizens > prev.sickCitizens || next.citizens < prev.citizens) {
        addTrauma(0.35);
        MobileHapticsPro.error();
      }
      return next;
    });
  };

  const onUpgradeGen = () => {
    MobileHapticsPro.heavy();
    addTrauma(0.35);
    RetroChiptuneSynth.playPowerup(ensureAudio());
    setState((prev) => upgradeSteamGenerator(prev));
  };

  const onToggleOverdrive = () => {
    MobileHapticsPro.heavy();
    addTrauma(0.25);
    RetroChiptuneSynth.playLaser(ensureAudio());
    setState((prev) => toggleGeneratorOverdrive(prev));
  };

  const onEnactLaw = (lawId: FrostLawId) => {
    MobileHapticsPro.impact();
    addTrauma(0.18);
    RetroChiptuneSynth.playCoin(ensureAudio());
    setState((prev) => enactFrostLaw(prev, lawId));
  };

  const onQuickAutoSetup = () => {
    MobileHapticsPro.impact();
    addTrauma(0.15);
    setState((prev) => {
      let s = constructFrostBuilding(prev, 'r1-s1', 'coal-thumper');
      s = constructFrostBuilding(s, 'r1-s3', 'coal-thumper');
      s = upgradeSteamGenerator(s);
      return s;
    });
  };

  const handleShare = async () => {
    const text = `❄️ ${pickText(locale, { ko: '히트 링 시티', en: 'Heat Ring City', ja: "熱の環の街", zh: "热环之城", fr: "Cité des anneaux de chaleur", es: "Ciudad de los anillos de calor" })}\nDay ${state.day}/${state.maxDays} (${state.ambientTempC}°C) | Coal: ${state.coal} | Hope: ${state.hope}% | Score: ${state.score}\nhttps://game.oiyo.net/${locale === 'en' ? '' : `${locale}/`}frostpunk-ring`;
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    const ok = await navigator.clipboard.writeText(text).then(() => true, () => false);
    if (!ok) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      ref={containerRef}
      style={{
        '--shake-x': shakeCssVars['--shake-x'] ?? '0px',
        '--shake-y': shakeCssVars['--shake-y'] ?? '0px',
        '--shake-rot': shakeCssVars['--shake-rot'] ?? '0deg',
      } as React.CSSProperties}
      className={`mx-auto max-w-4xl rounded-3xl border border-border bg-card p-4 text-card-foreground shadow-xl md:p-6 transform translate-x-(--shake-x) translate-y-(--shake-y) rotate-(--shake-rot) ${
        isImmersive
          ? 'fixed inset-0 z-50 max-w-none overflow-y-auto rounded-none'
          : ''
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <h1 className="text-xl font-black tracking-tight md:text-2xl">
            {pickText(locale, { ko: '❄️ 히트 링 시티 (Heat Ring City)', en: '❄️ Heat Ring City', ja: "❄️ 熱の環の街", zh: "❄️ 热环之城", fr: "❄️ Cité des anneaux de chaleur", es: "❄️ Ciudad de los anillos de calor" })}
          </h1>
          <p className="mt-1 text-xs text-muted-foreground md:text-sm">
            {pickText(locale, { ko: '중앙 증기 발전기의 동심원 열기 구역(Ring 1~4)을 설계하고 -70°C 대폭설 화이트아웃까지 10일을 생존하세요.', en: 'Manage 4 concentric Steam Generator heat rings, coal supply, and laws to survive the -70°C Day 10 Whiteout.', ja: "4つの同心円状の熱の環、石炭の供給、法律を管理し、10日目の-70°Cの猛吹雪を生き延びよう。", zh: "管理四圈同心热环、煤炭供应和法令，熬过第 10 天零下 70°C 的暴风雪。", fr: "Gérez 4 anneaux de chaleur concentriques, le charbon et les lois pour survivre au blizzard de −70 °C du 10e jour.", es: "Gestiona 4 anillos de calor concéntricos, el carbón y las leyes para sobrevivir a la ventisca de −70 °C del día 10." })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/prototypes/frostpunk-ring-unity/index.html"
            className="rounded-xl border border-primary/50 bg-primary/15 px-3 py-1.5 text-xs font-black text-primary hover:bg-primary/25 transition-colors whitespace-nowrap"
          >
            <UnityEditionLabel />
          </a>
          <TiltFrostButton
            onClick={onQuickAutoSetup}
            className="rounded-xl bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground shadow hover:opacity-90"
          >
            {pickText(locale, { ko: '⚡ 발전기 & 탄광 급속 증설', en: '⚡ Quick Coal & Gen Setup', ja: "⚡ 石炭と発電機をすぐ配置", zh: "⚡ 快速布置煤炭和发电机", fr: "⚡ Installation rapide charbon et générateur", es: "⚡ Preparar carbón y generador" })}
          </TiltFrostButton>
          <TiltFrostButton
            onClick={onAdvanceShift}
            className="rounded-xl border border-border bg-secondary px-3 py-1.5 text-xs font-bold text-secondary-foreground hover:opacity-90"
          >
            {pickText(locale, { ko: '⏱️ +4시간 교대 근무 진행', en: '⏱️ Advance +4 Hours', ja: "⏱️ 4時間進める", zh: "⏱️ 前进 4 小时", fr: "⏱️ Avancer de 4 heures", es: "⏱️ Avanzar 4 horas" })}
          </TiltFrostButton>
          <TiltFrostButton
            onClick={() => setState(createInitialFrostpunkRingState(Date.now()))}
            className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-bold text-foreground hover:bg-muted"
          >
            {pickText(locale, { ko: '새 도시', en: 'New City', ja: "新しい街", zh: "新城市", fr: "Nouvelle cité", es: "Nueva ciudad" })}
          </TiltFrostButton>
          <TiltFrostButton
            onClick={togglePortal}
            aria-pressed={isImmersive}
            aria-label={isImmersive ? portalLabels.exit : portalLabels.enter}
            title={isImmersive ? portalLabels.exit : portalLabels.enter}
            className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-bold text-foreground hover:bg-muted"
          >
            {isImmersive ? portalLabels.exit : portalLabels.enter}
          </TiltFrostButton>
        </div>
      </div>

      {/* Resource & Weather Telemetry Bar */}
      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-6">
        <div className="rounded-2xl border border-border bg-background p-2.5">
          <div className="text-xs font-semibold text-muted-foreground">
            {pickText(locale, { ko: '생존 일차 / 기온', en: 'Day / Temp', ja: "日数 / 気温", zh: "天数 / 气温", fr: "Jour / température", es: "Día / temperatura" })}
          </div>
          <div className="mt-1 text-sm font-black text-foreground">
            D{state.day}/{state.maxDays} · {state.ambientTempC}°C
          </div>
        </div>
        <div className="rounded-2xl border border-border bg-background p-2.5">
          <div className="text-xs font-semibold text-muted-foreground">
            {pickText(locale, { ko: '석탄 비축량', en: 'Coal Reserve', ja: "石炭の備蓄", zh: "煤炭储备", fr: "Réserve de charbon", es: "Reserva de carbón" })}
          </div>
          <div className="mt-1 text-sm font-black text-foreground">
            🪨 {state.coal}
          </div>
        </div>
        <div className="rounded-2xl border border-border bg-background p-2.5">
          <div className="text-xs font-semibold text-muted-foreground">
            {pickText(locale, { ko: '목재 / 강철', en: 'Wood / Steel', ja: "木材 / 鋼材", zh: "木材 / 钢材", fr: "Bois / acier", es: "Madera / acero" })}
          </div>
          <div className="mt-1 text-sm font-black text-foreground">
            🪵 {state.wood} · ⚙️ {state.steel}
          </div>
        </div>
        <div className="rounded-2xl border border-border bg-background p-2.5">
          <div className="text-xs font-semibold text-muted-foreground">
            {pickText(locale, { ko: '시민 / 동상 환자', en: 'Citizens / Sick', ja: "市民 / 病人", zh: "市民 / 病人", fr: "Habitants / malades", es: "Habitantes / enfermos" })}
          </div>
          <div className="mt-1 text-sm font-black text-foreground">
            👥 {state.citizens} / 🤒 {state.sickCitizens}
          </div>
        </div>
        <div className="rounded-2xl border border-border bg-background p-2.5">
          <div className="text-xs font-semibold text-muted-foreground">
            {pickText(locale, { ko: '희망 / 불만', en: 'Hope / Discontent', ja: "希望 / 不満", zh: "希望 / 不满", fr: "Espoir / mécontentement", es: "Esperanza / descontento" })}
          </div>
          <div className="mt-1 text-sm font-black text-primary">
            🔥 {state.hope}% / 💢 {state.discontent}%
          </div>
        </div>
        <div className="rounded-2xl border border-border bg-background p-2.5">
          <div className="text-xs font-semibold text-muted-foreground">
            {pickText(locale, { ko: '과부하 압력', en: 'Generator Stress', ja: "発電機の負荷", zh: "发电机负荷", fr: "Tension du générateur", es: "Presión del generador" })}
          </div>
          <div className="mt-1 text-sm font-black text-foreground">
            ⚠️ {state.generatorStress}%
          </div>
        </div>
      </div>

      {/* Main Split Grid: Radial Crater Canvas + District & Generator Controls */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="flex flex-col items-center rounded-2xl border border-border bg-background p-4 lg:col-span-6">
          <div className="mb-2 flex w-full items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {pickText(locale, { ko: '동심원 증기 열기 구역 레이더 (Ring 1~4)', en: 'Concentric Heat Ring Radar (Ring 1~4)', ja: "同心円の熱レーダー（環1〜4）", zh: "同心热环雷达（第 1~4 环）", fr: "Radar des anneaux de chaleur (anneaux 1 à 4)", es: "Radar de anillos de calor (anillos 1 a 4)" })}
            </span>
            <span className="text-xs font-semibold text-primary">
              {state.generatorOn
                ? state.overdriveActive
                  ? pickText(locale, { ko: '🔥 오버드라이브 가동 중', en: '🔥 OVERDRIVE ACTIVE', ja: "🔥 オーバードライブ中", zh: "🔥 超载运行中", fr: "🔥 SURRÉGIME ACTIF", es: "🔥 SOBRECARGA ACTIVA" })
                  : pickText(locale, { ko: `정상 가동 (Lv.${state.generatorLevel})`, en: `Generator Lv.${state.generatorLevel}`, ja: `発電機 Lv.${state.generatorLevel}`, zh: `发电机 Lv.${state.generatorLevel}`, fr: `Générateur niv. ${state.generatorLevel}`, es: `Generador nv. ${state.generatorLevel}` })
                : pickText(locale, { ko: '❄️ 발전기 꺼짐 (석탄 고갈)', en: '❄️ Generator Offline', ja: "❄️ 発電機停止", zh: "❄️ 发电机停机", fr: "❄️ Générateur à l’arrêt", es: "❄️ Generador apagado" })}
            </span>
          </div>
          <canvas
            ref={canvasRef}
            width={350}
            height={350}
            aria-label="Heat Ring City concentric radial heat ring map"
            className="w-full max-w-sm rounded-2xl border border-border"
          />

          {/* Quick Ring Slot Selector */}
          <div className="mt-3 w-full">
            <div className="mb-1.5 text-xs font-bold text-muted-foreground">
              {pickText(locale, { ko: '구획 선택 (클릭하여 건물 건설/점검):', en: 'Select Radial District Slot:', ja: "区画を選ぶ:", zh: "选择地块：", fr: "Choisissez un emplacement :", es: "Elige una parcela:" })}
            </div>
            <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-8">
              {state.slots.slice(0, 16).map((slot) => {
                const isSel = slot.id === selectedSlot?.id;
                return (
                  <TiltFrostButton
                    key={slot.id}
                    onClick={() => {
                      MobileHapticsPro.selection();
                      setState((prev) => ({ ...prev, selectedSlotId: slot.id }));
                    }}
                    className={`flex flex-col items-center rounded-lg border px-1.5 py-1 text-xs font-bold transition ${
                      isSel
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-secondary text-secondary-foreground hover:opacity-90'
                    }`}
                  >
                    <span>{BUILDING_LABELS[slot.building].emoji}</span>
                    <span>R{slot.ring}</span>
                  </TiltFrostButton>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Selected Slot Construction + Steam Generator + Book of Laws */}
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-background p-4 lg:col-span-6">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black uppercase tracking-wider text-foreground">
                {pickText(locale, { ko: `선택 구획 [${selectedSlot?.id.toUpperCase()}] — ${BUILDING_LABELS[selectedSlot?.building ?? 'empty'].ko}`, en: `Slot [${selectedSlot?.id.toUpperCase()}] — ${BUILDING_LABELS[selectedSlot?.building ?? 'empty'].en}`, ja: `区画 [${selectedSlot?.id.toUpperCase()}] — ${BUILDING_LABELS[selectedSlot?.building ?? 'empty'].en}`, zh: `地块 [${selectedSlot?.id.toUpperCase()}] — ${BUILDING_LABELS[selectedSlot?.building ?? 'empty'].en}`, fr: `Emplacement [${selectedSlot?.id.toUpperCase()}] — ${BUILDING_LABELS[selectedSlot?.building ?? 'empty'].en}`, es: `Parcela [${selectedSlot?.id.toUpperCase()}] — ${BUILDING_LABELS[selectedSlot?.building ?? 'empty'].en}` })}
              </h2>
              <span className="rounded-lg bg-secondary px-2 py-0.5 text-xs font-bold text-secondary-foreground">
                {selectedSlot?.heatedTempC}°C{' '}
                {selectedSlot?.frozen
                  ? pickText(locale, { ko: '(결빙 위험)', en: '(Freezing)', ja: "（凍結）", zh: "（冰冻）", fr: "(gelé)", es: "(helado)" })
                  : pickText(locale, { ko: '(보온 안정)', en: '(Heated)', ja: "（暖房中）", zh: "（供暖中）", fr: "(chauffé)", es: "(calentado)" })}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(
                [
                  'coal-thumper',
                  'sawmill',
                  'bunkhouse',
                  'infirmary',
                  'beacon',
                ] as const
              ).map((bType) => {
                const cost = BUILDING_COSTS[bType];
                const canBuild =
                  selectedSlot?.building === 'empty' &&
                  state.wood >= cost.wood &&
                  state.steel >= cost.steel;
                return (
                  <TiltFrostButton
                    key={bType}
                    disabled={!canBuild}
                    onClick={() => onBuild(bType)}
                    className="flex items-center justify-between rounded-xl border border-border bg-card p-2.5 text-left text-xs transition hover:border-primary disabled:opacity-45"
                  >
                    <div>
                      <div className="font-bold text-foreground">
                        {BUILDING_LABELS[bType].emoji}{' '}
                        {isKo
                          ? BUILDING_LABELS[bType].ko
                          : BUILDING_LABELS[bType].en}
                      </div>
                      <div className="mt-0.5 text-muted-foreground">
                        🪵{cost.wood} · ⚙️{cost.steel} · +{cost.insulationC}°C
                      </div>
                    </div>
                    <span className="rounded-lg bg-primary px-2 py-1 font-bold text-primary-foreground">
                      {pickText(locale, { ko: '건설', en: 'Build', ja: "建てる", zh: "建造", fr: "Construire", es: "Construir" })}
                    </span>
                  </TiltFrostButton>
                );
              })}
            </div>
          </div>

          {/* Central Steam Generator Controls */}
          <div className="rounded-xl border border-border bg-card p-3">
            <div className="text-xs font-black uppercase tracking-wider text-foreground">
              {pickText(locale, { ko: '🔥 중앙 증기 발전기 제어실 (Central Steam Generator)', en: '🔥 Central Steam Generator Controls', ja: "🔥 中央蒸気発電機の操作", zh: "🔥 中央蒸汽发电机控制", fr: "🔥 Commandes du générateur central", es: "🔥 Controles del generador central" })}
            </div>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <TiltFrostButton
                onClick={onUpgradeGen}
                disabled={state.generatorLevel >= 4}
                className="rounded-xl bg-primary px-3 py-2 text-xs font-bold text-primary-foreground shadow hover:opacity-90 disabled:opacity-45"
              >
                {pickText(locale, { ko: `증기 코어 증폭 Lv.${state.generatorLevel} → Lv.${Math.min(4, state.generatorLevel + 1)} (🪵${state.generatorLevel * 30}/⚙️${state.generatorLevel * 20})`, en: `Upgrade Core Lv.${state.generatorLevel} → Lv.${Math.min(4, state.generatorLevel + 1)}`, ja: `コアを強化 Lv.${state.generatorLevel} → Lv.${Math.min(4, state.generatorLevel + 1)}`, zh: `升级核心 Lv.${state.generatorLevel} → Lv.${Math.min(4, state.generatorLevel + 1)}`, fr: `Améliorer le cœur niv. ${state.generatorLevel} → niv. ${Math.min(4, state.generatorLevel + 1)}`, es: `Mejorar núcleo nv. ${state.generatorLevel} → nv. ${Math.min(4, state.generatorLevel + 1)}` })}
              </TiltFrostButton>
              <TiltFrostButton
                onClick={onToggleOverdrive}
                className="rounded-xl border border-border bg-secondary px-3 py-2 text-xs font-bold text-secondary-foreground hover:opacity-90"
              >
                {state.overdriveActive
                  ? pickText(locale, { ko: '🛑 오버드라이브 해제 (압력 냉각)', en: '🛑 Disengage Overdrive', ja: "🛑 オーバードライブ解除", zh: "🛑 解除超载", fr: "🛑 Couper le surrégime", es: "🛑 Desactivar sobrecarga" })
                  : pickText(locale, { ko: '🔥 오버드라이브 가동 (전 구역 +15°C)', en: '🔥 Engage Overdrive (+15°C)', ja: "🔥 オーバードライブ（+15°C）", zh: "🔥 启动超载（+15°C）", fr: "🔥 Activer le surrégime (+15 °C)", es: "🔥 Activar sobrecarga (+15 °C)" })}
              </TiltFrostButton>
            </div>
          </div>

          {/* Book of Laws */}
          <div className="rounded-xl border border-border bg-card p-3">
            <div className="text-xs font-black uppercase tracking-wider text-foreground">
              {pickText(locale, { ko: '📜 혹한기 비상 법령집 (Book of Laws)', en: '📜 Book of Laws', ja: "📜 法律の書", zh: "📜 法典", fr: "📜 Livre des lois", es: "📜 Libro de leyes" })}
            </div>
            <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-3">
              {(
                [
                  {
                    id: 'soup-rations',
                    ko: '묽은 수프 배급령',
                    en: 'Soup Rations',
                  },
                  {
                    id: 'extended-shift',
                    ko: '14시간 연장 근무',
                    en: 'Extended Shift (+35%)',
                  },
                  {
                    id: 'overdrive-couplings',
                    ko: '안전 밸브 커플링',
                    en: 'Safety Couplings',
                  },
                ] as const
              ).map((law) => {
                const enacted = state.laws[law.id].enacted;
                return (
                  <TiltFrostButton
                    key={law.id}
                    disabled={enacted}
                    onClick={() => onEnactLaw(law.id)}
                    className="rounded-lg border border-border bg-background px-2.5 py-2 text-xs font-bold text-foreground hover:border-primary disabled:opacity-50"
                  >
                    {enacted ? '✓ ' : '⚖️ '}
                    {localName(locale, law.ko, law.en)}
                  </TiltFrostButton>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Win / Loss Banner */}
      {state.status !== 'playing' && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/40 bg-primary/10 p-4 shadow-md animate-in fade-in zoom-in-95">
          <div className="flex items-center gap-3">
            {state.status === 'won' ? (
              <img
                src={FROSTPUNK_RING_SPRITES.trophy}
                alt="Heat Ring City Trophy"
                width={48}
                height={48}
                className="size-12 object-contain animate-bounce drop-shadow-md"
              />
            ) : (
              <span className="text-3xl">💥</span>
            )}
            <div>
              <div className="text-sm font-black text-foreground">
                {state.status === 'won'
                  ? pickText(locale, { ko: '🏆 -70°C 대폭설 화이트아웃 생존 성공! 뉴 런던이 살아남았습니다!', en: '🏆 Survived the -70°C Great Whiteout! The City Survived!', ja: "🏆 -70°Cの大吹雪を乗り切った！街は生き残った！", zh: "🏆 熬过了零下 70°C 的大暴风雪！城市幸存了！", fr: "🏆 La cité a survécu au grand blizzard de −70 °C !", es: "🏆 ¡La ciudad sobrevivió a la gran ventisca de −70 °C!" })
                  : pickText(locale, { ko: '💥 증기 발전기 폭발 또는 추방으로 도시가 무너졌습니다.', en: '💥 The City Fell — Generator Exploded or Hope Reached Zero.', ja: "💥 街は滅んだ — 発電機が爆発したか、希望が尽きた。", zh: "💥 城市陷落——发电机爆炸或希望耗尽。", fr: "💥 La cité est tombée : le générateur a explosé ou l’espoir est tombé à zéro.", es: "💥 La ciudad cayó: el generador explotó o la esperanza llegó a cero." })}
              </div>
              <div className="mt-1 text-xs text-muted-foreground">
                Score: {state.score} · Day {state.day}/{state.maxDays} · Hope{' '}
                {state.hope}%
              </div>
            </div>
          </div>
          <TiltFrostButton
            onClick={handleShare}
            className="rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground shadow"
          >
            {shareTextLabel(locale, copied)}
          </TiltFrostButton>
        </div>
      )}
    </div>
  );
}
