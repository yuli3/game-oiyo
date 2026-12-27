import { useRef, useState } from 'react';
import { useOutcomeRecord } from "../../lib/games/use-run-record";
import {
  loadArcadePassProgress,
  reportMissionProgress,
  saveArcadePassProgress,
} from '../../lib/games/arcade-pass';
import { celebrate } from '../../lib/games/celebration';
import { CHRONO_DETECTIVE_SPRITES } from '../../lib/games/sprites';
import {
  applyAutoDeductionHint,
  CAUSE_OPTIONS,
  createChronoDetectiveState,
  CULPRIT_OPTIONS,
  FATE_LEDGER_SPECS,
  IDENTITY_OPTIONS,
  inspectSceneClue,
  MARITIME_SCENES,
  updateFateDraft,
  type ChronoDetectiveState,
} from '../../lib/games/chrono-detective';
import { useCardTiltPro, MobileHapticsPro } from '../../lib/games/engine-suite-unified';
import { pickText } from "../../lib/games/pick-text";
import { localName } from "../../lib/games/local-name";

interface Props {
  locale: string;
}

function playChronoAudio(type: 'tick' | 'clue' | 'sealed' | 'victory') {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    if (type === 'tick') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(600, now);
      osc.frequency.exponentialRampToValueAtTime(300, now + 0.04);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.05);
    } else if (type === 'clue') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.12);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    } else if (type === 'sealed') {
      [220, 330, 440].forEach((freq, idx) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(freq, now + idx * 0.04);
        g.gain.setValueAtTime(0.15, now + idx * 0.04);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.04 + 0.3);
        o.connect(g).connect(ctx.destination);
        o.start(now + idx * 0.04);
        o.stop(now + idx * 0.04 + 0.3);
      });
    } else if (type === 'victory') {
      [440, 554.37, 659.25, 880].forEach((freq, idx) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(freq, now + idx * 0.08);
        g.gain.setValueAtTime(0.15, now + idx * 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.4);
        o.connect(g).connect(ctx.destination);
        o.start(now + idx * 0.08);
        o.stop(now + idx * 0.08 + 0.4);
      });
    }
    setTimeout(() => ctx.close().catch(() => {}), 500);
  } catch {}
}

function TiltMemoryTabButton({
  isSelected,
  label,
  onClick,
}: {
  isSelected: boolean;
  label: string;
  onClick: () => void;
}) {
  const { transformCss, onPointerMove, onPointerLeave, triggerPop } = useCardTiltPro();

  return (
    <button
      type="button"
      style={
        {
          '--card-tilt': transformCss,
        } as React.CSSProperties
      }
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onClick={() => {
        triggerPop(0.15);
        MobileHapticsPro.light();
        onClick();
      }}
      className={`game-btn px-3 py-1.5 text-xs will-change-transform transform-(--card-tilt) ${
        isSelected ? 'game-btn-live' : ''
      }`}
    >
      {label}
    </button>
  );
}

export default function ChronoDetective({ locale }: Props) {
  const isKo = locale === 'ko';
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [state, setState] = useState<ChronoDetectiveState>(() =>
    createChronoDetectiveState()
  );
  useOutcomeRecord("chrono-detective", state.status === 'case-solved' ? "w" : null);

  const recordArcadePass = (casesSolved: number) => {
    try {
      const dateKey = new Date().toISOString().slice(0, 10);
      const current = loadArcadePassProgress(dateKey);
      const updated = reportMissionProgress(
        current,
        'chrono-detective',
        casesSolved
      );
      saveArcadePassProgress(updated);
    } catch {
      // Safe fallback in SSR/test
    }
  };

  const handleUpdateDraft = (
    entryId: string,
    field: 'identity' | 'cause' | 'culprit',
    value: string
  ) => {
    playChronoAudio('tick');
    MobileHapticsPro.click();
    const next = updateFateDraft(state, entryId, field, value);
    setState(next);
    if (next.status === 'case-solved') {
      playChronoAudio('victory');
      MobileHapticsPro.success();
      if (containerRef.current) {
        celebrate(containerRef.current, { preset: 'stardust' });
      }
      recordArcadePass(1);
    } else if (next.confirmedTriadsCount > state.confirmedTriadsCount) {
      playChronoAudio('sealed');
      MobileHapticsPro.success();
    }
  };

  const handleAutoSolve = () => {
    playChronoAudio('victory');
    MobileHapticsPro.success();
    const next = applyAutoDeductionHint(state);
    setState(next);
    if (containerRef.current) {
      celebrate(containerRef.current, { preset: 'stardust' });
    }
    recordArcadePass(1);
  };

  const activeScene = MARITIME_SCENES[state.activeSceneIndex];

  return (
    <div ref={containerRef} className="mx-auto max-w-5xl p-4 text-foreground">
      {/* Top Pocket Watch & Rule of Three HUD */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <img
            src={CHRONO_DETECTIVE_SPRITES.watch}
            alt="Memento Mori Pocket Watch"
            width={48}
            height={48}
            className="size-12 object-contain drop-shadow-sm"
          />
          <div className="rounded-xl border border-border bg-secondary px-3.5 py-2 text-secondary-foreground">
            <div className="text-xs text-muted-foreground">
              {pickText(locale, { ko: '⏱️ 3인의 법칙 검증 (Rule of Three)', en: '⏱️ Rule of Three Validation', ja: "⏱️ 3つそろいの確認", zh: "⏱️ 三连核对规则", fr: "⏱️ Vérification par trois", es: "⏱️ Comprobación de tres en tres" })}
            </div>
            <div className="flex items-center gap-1.5 text-xl font-extrabold text-primary">
              <img src={CHRONO_DETECTIVE_SPRITES.ledger} alt="" width={20} height={20} className="size-5 object-contain" />
              {state.confirmedTriadsCount} / 3{' '}
              <span className="text-xs font-semibold text-foreground">
                {state.status === 'case-solved'
                  ? pickText(locale, { ko: '· 장부 봉인 완료!', en: '· Ledger Sealed!', ja: "· 記録を確定！", zh: "· 已封存记录！", fr: "· Registre scellé !", es: "· ¡Registro sellado!" })
                  : pickText(locale, { ko: '· 3인 모두 정답 시 확정', en: '· Locks when all 3 match', ja: "· 3つすべて合うと確定", zh: "· 三项全对时锁定", fr: "· Se verrouille quand les 3 concordent", es: "· Se bloquea cuando coinciden las 3" })}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-secondary px-3.5 py-2 text-secondary-foreground">
            <div className="text-xs text-muted-foreground">
              {pickText(locale, { ko: '단서 조사 현황', en: 'Inspected Clues', ja: "調べた手がかり", zh: "已调查线索", fr: "Indices examinés", es: "Pistas examinadas" })}
            </div>
            <div className="flex items-center gap-1.5 text-lg font-bold text-foreground">
              <img src={CHRONO_DETECTIVE_SPRITES.lens} alt="" width={18} height={18} className="size-4.5 object-contain" />
              {state.inspectedClueIds.length} / 4
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleAutoSolve}
            className="game-btn game-btn-live px-3 py-2 text-xs"
          >
            {pickText(locale, { ko: '⚡ 회중시계 진실 계시 (자동 추리)', en: '⚡ Reveal True Fates (Auto-Deduce)', ja: "⚡ 真相を明かす（自動推理）", zh: "⚡ 揭示真相（自动推理）", fr: "⚡ Révéler les destins (déduction auto)", es: "⚡ Revelar los destinos (deducción automática)" })}
          </button>
          <button
            type="button"
            onClick={() => setState(createChronoDetectiveState())}
            className="game-btn px-3 py-2 text-xs"
          >
            {pickText(locale, { ko: '초기화', en: 'Reset', ja: "リセット", zh: "重置", fr: "Recommencer", es: "Reiniciar" })}
          </button>
        </div>
      </div>

      {/* Case Solved Banner */}
      {state.status === 'case-solved' && (
        <div className="mb-4 flex flex-col items-center gap-2 rounded-2xl border border-primary bg-primary/10 p-4 text-center">
          <img
            src={CHRONO_DETECTIVE_SPRITES.trophy}
            alt="Fate Ledger Trophy"
            width={56}
            height={56}
            className="size-14 object-contain animate-bounce drop-shadow-md"
          />
          <h3 className="text-lg font-extrabold text-primary">
            {pickText(locale, { ko: '[3인의 법칙 달성!] 상선 메멘토 호의 3대 비극과 진범이 장부에 영구 기록되었습니다!', en: '[Rule of Three Complete!] All 3 Maritime Fates Have Been Permanently Sealed in the Ledger!', ja: "[3つそろい完了！] 3人の船員の運命が記録に確定しました！", zh: "[三连完成！] 三名船员的命运已永久写入记录！", fr: "[Série de trois réussie !] Le destin de 3 marins est définitivement scellé dans le registre !", es: "[¡Trío completado!] ¡El destino de 3 marineros queda sellado en el registro!" })}
          </h3>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left Column: Memento Mori Frozen Time Diorama & Hotspots */}
        <div className="lg:col-span-6 flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
          {/* Scene Switcher Tabs */}
          <div className="flex flex-wrap gap-1.5">
            {MARITIME_SCENES.map((scene, idx) => (
              <TiltMemoryTabButton
                key={scene.id}
                isSelected={state.activeSceneIndex === idx}
                label={`⏱️ ${pickText(locale, { ko: `기억 #${idx + 1}`, en: `Memory #${idx + 1}`, ja: `記憶 #${idx + 1}`, zh: `记忆 #${idx + 1}`, fr: `Souvenir n° ${idx + 1}`, es: `Recuerdo n.º ${idx + 1}` })}`}
                onClick={() => {
                  playChronoAudio('tick');
                  setState((prev) => ({ ...prev, activeSceneIndex: idx }));
                }}
              />
            ))}
          </div>

          {/* 1-Bit Monochrome Style Diorama Box */}
          <div className="rounded-xl border-2 border-foreground bg-background p-4">
            <div className="flex items-center justify-between border-b border-border pb-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-primary">
                {activeScene.timestamp}
              </span>
              <span className="rounded bg-secondary px-2 py-0.5 text-xs font-bold text-secondary-foreground">
                MEMENTO MORI
              </span>
            </div>

            <h3 className="mt-3 text-base font-extrabold text-foreground">
              {localName(locale, activeScene.titleKo, activeScene.titleEn)}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              {localName(locale, activeScene.summaryKo, activeScene.summaryEn)}
            </p>

            {/* Interactive Evidence Hotspots */}
            <div className="mt-4 space-y-2">
              <div className="text-xs font-bold text-foreground">
                {pickText(locale, { ko: '현장 정밀 조사 포인트 (클릭하여 단서 해금):', en: 'Interactive Evidence Hotspots (Click to Inspect):', ja: "証拠のポイント（クリックで調べる）:", zh: "证据热点（点击调查）：", fr: "Indices à examiner (cliquez) :", es: "Puntos de prueba (haz clic para examinar):" })}
              </div>
              {activeScene.clues.map((clue) => {
                const inspected = state.inspectedClueIds.includes(clue.id);
                return (
                  <button
                    key={clue.id}
                    type="button"
                    onClick={() => {
                      playChronoAudio('clue');
                      MobileHapticsPro.light();
                      setState(inspectSceneClue(state, clue.id));
                    }}
                    className={`game-btn flex w-full items-center justify-between p-3 text-left text-xs ${
                      inspected ? '' : 'game-btn-live'
                    }`}
                  >
                    <span>{localName(locale, clue.labelKo, clue.labelEn)}</span>
                    <span>
                      {inspected
                        ? pickText(locale, { ko: '✓ 단서 확보됨', en: '✓ Inspected', ja: "✓ 調査済み", zh: "✓ 已调查", fr: "✓ Examiné", es: "✓ Examinado" })
                        : pickText(locale, { ko: '조사하기 →', en: 'Inspect →', ja: "調べる →", zh: "调查 →", fr: "Examiner →", es: "Examinar →" })}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Pocket Watch Investigation Note */}
          <div className="rounded-xl border border-border bg-secondary p-3 text-xs leading-relaxed text-secondary-foreground">
            <strong className="text-primary">
              {pickText(locale, { ko: '📜 현장 검시 기록:', en: '📜 Coroner Note:', ja: "📜 検死メモ:", zh: "📜 验尸笔记：", fr: "📜 Note du légiste :", es: "📜 Nota del forense:" })}
            </strong>{' '}
            {localName(locale, state.feedbackKo, state.feedbackEn)}
          </div>
        </div>

        {/* Right Column: Obra Dinn / Golden Idol Fate Ledger */}
        <div className="lg:col-span-6 flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-foreground">
              📖 {pickText(locale, { ko: '선원 운명 추리 장부 (The Fate Ledger)', en: 'The Crew Fate Ledger', ja: "船員の運命の記録", zh: "船员命运记录", fr: "Registre du destin de l’équipage", es: "Registro del destino de la tripulación" })}
            </h3>
            <span className="text-xs text-muted-foreground">
              {pickText(locale, { ko: '신원 · 사인 · 가해자 3요소 기입', en: 'Fill Identity · Cause · Culprit', ja: "身元 · 死因 · 犯人を埋める", zh: "填写身份 · 死因 · 凶手", fr: "Remplir identité · cause · coupable", es: "Completa identidad · causa · culpable" })}
            </span>
          </div>

          <div className="space-y-3">
            {FATE_LEDGER_SPECS.map((spec) => {
              const draft = state.drafts.find((d) => d.entryId === spec.id)!;
              return (
                <div
                  key={spec.id}
                  className={`rounded-xl border p-3.5 ${
                    draft.lockedCorrect
                      ? 'border-primary bg-primary/10'
                      : 'border-border bg-background'
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-extrabold text-foreground">
                      {spec.portraitIcon}{' '}
                      {localName(locale, spec.silhouetteTitleKo, spec.silhouetteTitleEn)}
                    </span>
                    {draft.lockedCorrect && (
                      <span className="rounded bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">
                        {pickText(locale, { ko: '✓ 진실 봉인됨', en: '✓ Fate Sealed', ja: "✓ 運命確定", zh: "✓ 命运已定", fr: "✓ Destin scellé", es: "✓ Destino sellado" })}
                      </span>
                    )}
                  </div>

                  <div className="grid gap-2 sm:grid-cols-3">
                    {/* 1. Identity */}
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-muted-foreground">
                        {pickText(locale, { ko: '1. 신원 (Identity)', en: '1. Identity', ja: "1. 身元", zh: "1. 身份", fr: "1. Identité", es: "1. Identidad" })}
                      </label>
                      <select
                        disabled={draft.lockedCorrect}
                        value={draft.identity}
                        onChange={(e) =>
                          handleUpdateDraft(spec.id, 'identity', e.target.value)
                        }
                        className="w-full rounded-lg border border-border bg-card px-2 py-1.5 text-xs font-semibold text-foreground"
                      >
                        <option value="">
                          {pickText(locale, { ko: '-- 신원 선택 --', en: '-- Select Identity --', ja: "-- 身元を選ぶ --", zh: "-- 选择身份 --", fr: "-- Choisir l’identité --", es: "-- Elige identidad --" })}
                        </option>
                        {IDENTITY_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {localName(locale, opt.ko, opt.en)}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* 2. Cause of Fate */}
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-muted-foreground">
                        {pickText(locale, { ko: '2. 사인 (Cause)', en: '2. Cause of Fate', ja: "2. 運命の原因", zh: "2. 命运原因", fr: "2. Cause du destin", es: "2. Causa del destino" })}
                      </label>
                      <select
                        disabled={draft.lockedCorrect}
                        value={draft.cause}
                        onChange={(e) =>
                          handleUpdateDraft(spec.id, 'cause', e.target.value)
                        }
                        className="w-full rounded-lg border border-border bg-card px-2 py-1.5 text-xs font-semibold text-foreground"
                      >
                        <option value="">
                          {pickText(locale, { ko: '-- 사인 선택 --', en: '-- Select Cause --', ja: "-- 原因を選ぶ --", zh: "-- 选择原因 --", fr: "-- Choisir la cause --", es: "-- Elige causa --" })}
                        </option>
                        {CAUSE_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {localName(locale, opt.ko, opt.en)}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* 3. Culprit / Source */}
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-muted-foreground">
                        {pickText(locale, { ko: '3. 가해자/원인 (Source)', en: '3. Culprit / Source', ja: "3. 犯人 / 原因", zh: "3. 凶手 / 来源", fr: "3. Coupable / origine", es: "3. Culpable / origen" })}
                      </label>
                      <select
                        disabled={draft.lockedCorrect}
                        value={draft.culprit}
                        onChange={(e) =>
                          handleUpdateDraft(spec.id, 'culprit', e.target.value)
                        }
                        className="w-full rounded-lg border border-border bg-card px-2 py-1.5 text-xs font-semibold text-foreground"
                      >
                        <option value="">
                          {pickText(locale, { ko: '-- 가해자 선택 --', en: '-- Select Culprit --', ja: "-- 犯人を選ぶ --", zh: "-- 选择凶手 --", fr: "-- Choisir le coupable --", es: "-- Elige culpable --" })}
                        </option>
                        {CULPRIT_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {localName(locale, opt.ko, opt.en)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
