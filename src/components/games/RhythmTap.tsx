import { useState, useRef, useEffect, useCallback } from "react";
import { Maximize2, Minimize2, Volume2, VolumeX, Share2, Check } from "lucide-react";
import { celebrate } from "../../lib/games/celebration";
import { createShareCardCanvas, copyShareCardToClipboard, downloadShareCard } from "../../lib/games/share-card";
import type { Locale } from "../../lib/i18n";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import { getBest, recordBest } from "../../lib/games/records";
import { frameDeltaSeconds } from "../../lib/games/time-contracts";
import { usePrefersReducedMotion } from "../../lib/games/reduced-motion";
import { useCardTiltPro, MobileHapticsPro } from "../../lib/games/engine-suite-unified";
import { CameraShake2D, HitStopController } from "../../lib/games/game-juice";
import { getSpriteUrl, RHYTHM_TAP_UI_SPRITES } from "../../lib/games/sprites";
import { drawBackdrop, drawSprite } from "../../lib/games/pixel-kit";
import { CONCERT_STAGE, PAD, laneNote } from "../../lib/games/pixel-sprites";
import {
  GOOD_MS,
  beatToSeconds,
  comboAfterJudgement,
  generateChart,
  judgeOffset,
  levelFromRhythmRecord,
  noteProgress,
  rhythmDifficulty,
  rhythmRecordExtra,
  scoreForJudgement,
} from "../../lib/games/rhythm-beatmap";
import { shareCardLabel } from "../../lib/games/share-labels";

/* ────────────────────────────────────────────────────────────────────────────
 * Rhythm Tap — a 4-lane falling-note rhythm game. Tap the lane (touch) or press
 * D / F / J / K on the beat; timing is judged Perfect / Good / Miss with a combo.
 *
 * The beat grid is the source of truth (`rhythm-beatmap.ts`): notes sit on beats
 * of a chart rather than appearing at random, so the patterns can be learned.
 * Positions are derived from the time left until a note arrives and judgement is
 * measured in milliseconds, so scroll speed never changes how strict the game is.
 * Audio is a synthesized click layered on top — the game is fully playable muted.
 * ────────────────────────────────────────────────────────────────────────── */

function TiltRhythmButton({
  children,
  onClick,
  className = '',
  disabled = false,
  title,
  ariaLabel,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  className?: string;
  disabled?: boolean;
  title?: string;
  ariaLabel?: string;
}) {
  const { transformCss, onPointerMove, onPointerLeave, triggerPop } = useCardTiltPro();

  return (
    <button
      type="button"
      onClick={() => {
        triggerPop(0.12);
        onClick?.();
      }}
      disabled={disabled}
      title={title}
      aria-label={ariaLabel}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      className={`transition-transform duration-100 ease-out active:scale-95 disabled:pointer-events-none disabled:opacity-50 transform-(--card-tilt) ${className}`}
      style={{ '--card-tilt': transformCss || 'none' } as React.CSSProperties}
    >
      {children}
    </button>
  );
}

const W = 360;
const H = 520;
const GAME_KEY = "rhythm-tap";
const LANES = 4;
const LANE_W = W / LANES;
const HIT_Y = H - 70;
const MAX_MISS = 5;
/** Notes that may pass before the first hit without counting: a newcomer is still finding the lanes. */
const WARMUP_NOTES = 8;
const LANE_KEYS = ["d", "f", "j", "k"];
const LANE_HUE = [265, 210, 330, 150];

const finePointer = typeof window !== "undefined" && window.matchMedia("(pointer: fine)").matches;

type Phase = "menu" | "playing" | "over";

/* Synthesized feedback. No audio files, so the bundle cost is zero, and every
 * cue below is also shown on screen — muting the tab loses nothing but polish. */
let audioCtx: AudioContext | null = null;

function ensureAudio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) audioCtx = new Ctor();
  // Browsers start the context suspended until a user gesture resumes it.
  if (audioCtx.state === "suspended") void audioCtx.resume();
  return audioCtx;
}

function playClick(bright: boolean) {
  const ctx = ensureAudio();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.value = bright ? 880 : 520;
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.22, ctx.currentTime + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.12);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.13);
}
/** `seconds` is when the note must be hit, measured from the start of the run. */
interface Note { lane: number; seconds: number; id: number }
interface GS {
  notes: Note[];
  /** Warm-up notes left; the first hit ends the warm-up. */
  warmup: number;
  score: number; combo: number; maxCombo: number; miss: number;
  /** Elapsed play time in seconds; the only clock the chart is read against. */
  songSeconds: number;
  approachSeconds: number;
  level: number;
  flash: number[]; // per-lane flash timer
  judge: string; judgeT: number;
}

type I18n = {
  title: string; subtitle: string; tapStart: string; controls: string;
  score: string; best: string; combo: string; miss: string;
  perfect: string; good: string; missed: string;
  gameOver: string; restart: string; newBest: string; sound: string;
};

const T: Record<Locale, I18n> = {
  ko: { title: "리듬 탭", subtitle: "노트가 라인에 닿을 때 탭하라", tapStart: "탭하여 시작", controls: "노트가 아래 판정선에 닿는 순간 해당 레인을 탭하세요(데스크탑: D·F·J·K). 5번 놓치면 끝납니다.", score: "점수", best: "최고", combo: "콤보", miss: "미스", perfect: "퍼펙트!", good: "굿", missed: "미스", gameOver: "게임 오버", restart: "다시 하기", newBest: "🎉 신기록!", sound: "소리" },
  en: { title: "Rhythm Tap", subtitle: "Tap the lane as notes hit the line", tapStart: "Tap to start", controls: "Tap a lane the moment its note reaches the hit line (desktop: D, F, J, K). Miss 5 times and it's over.", score: "Score", best: "Best", combo: "Combo", miss: "Miss", perfect: "Perfect!", good: "Good", missed: "Miss", gameOver: "Game Over", restart: "Play again", newBest: "🎉 New best!", sound: "Sound" },
  ja: { title: "リズムタップ", subtitle: "ノーツがラインに来たらタップ", tapStart: "タップで開始", controls: "ノーツが下の判定ラインに来た瞬間、そのレーンをタップ(PC: D・F・J・K)。5回ミスで終了です。", score: "スコア", best: "ベスト", combo: "コンボ", miss: "ミス", perfect: "パーフェクト！", good: "グッド", missed: "ミス", gameOver: "ゲームオーバー", restart: "もう一度", newBest: "🎉 新記録！", sound: "音" },
  fr: { title: "Rhythm Tap", subtitle: "Touchez la voie quand la note arrive", tapStart: "Touchez pour commencer", controls: "Touchez une voie au moment où sa note atteint la ligne (PC : D, F, J, K). 5 ratés et c'est fini.", score: "Score", best: "Record", combo: "Combo", miss: "Raté", perfect: "Parfait !", good: "Bien", missed: "Raté", gameOver: "Game Over", restart: "Rejouer", newBest: "🎉 Nouveau record !", sound: "Son" },
  es: { title: "Rhythm Tap", subtitle: "Toca el carril cuando la nota llegue", tapStart: "Toca para empezar", controls: "Toca un carril justo cuando su nota llega a la línea (PC: D, F, J, K). 5 fallos y se acaba.", score: "Puntos", best: "Récord", combo: "Combo", miss: "Fallo", perfect: "¡Perfecto!", good: "Bien", missed: "Fallo", gameOver: "Fin del juego", restart: "Jugar de nuevo", newBest: "🎉 ¡Nuevo récord!", sound: "Sonido" },
  zh: { title: "节奏点击", subtitle: "音符到线时点击对应轨道", tapStart: "点击开始", controls: "当音符到达下方判定线时点击对应轨道(桌面：D、F、J、K)。失误5次即结束。", score: "得分", best: "最佳", combo: "连击", miss: "失误", perfect: "完美！", good: "不错", missed: "失误", gameOver: "游戏结束", restart: "再玩一次", newBest: "🎉 新纪录！", sound: "声音" },
};

interface Props { locale: Locale }

const RhythmTap: React.FC<Props> = ({ locale }) => {
  const t = T[locale] ?? T.en;
  const [phase, setPhase] = useState<Phase>("menu");
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [miss, setMiss] = useState(0);
  const [best, setBest] = useState(0);
  const [isNewBest, setIsNewBest] = useState(false);
  const { isImmersive, containerRef, togglePortal, labels: portalLabels } = useArcadePortal({ locale: (locale as any) || "en" });
  const [muted, setMuted] = useState<boolean>(() => {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        return window.localStorage.getItem("rhythmtap_sound_muted") === "true";
      }
    } catch {}
    return false;
  });
  useEffect(() => {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem("rhythmtap_sound_muted", String(muted));
      }
    } catch {}
  }, [muted]);
  const mutedRef = useRef(false);
  useEffect(() => { mutedRef.current = muted; }, [muted]);
  const prefersReducedMotion = usePrefersReducedMotion();
  const [shareCardCopied, setShareCardCopied] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gsRef = useRef<GS | null>(null);
  const rafRef = useRef<number | undefined>(undefined);
  const cameraShakeRef = useRef(new CameraShake2D());
  const hitStopRef = useRef(new HitStopController());
  const lastFrame = useRef<number | null>(null);
  const phaseRef = useRef<Phase>("menu");
  phaseRef.current = phase;

  useEffect(() => { const b = getBest(GAME_KEY); setBest(b ? b.value : 0); }, []);

  const handleShareCard = useCallback(async (e?: React.MouseEvent | React.PointerEvent) => {
    if (e) e.stopPropagation();
    const gs = gsRef.current;
    const canvas = createShareCardCanvas({
      title: "Rhythm Tap",
      subtitle: `Level ${gs?.level ?? 1} Beatmap`,
      score: `${score} PTS`,
      slug: "rhythm-tap",
      customStats: [
        { label: "Max Combo", value: `${gs?.maxCombo ?? 0}` },
        { label: "Misses", value: `${miss}/${MAX_MISS}` },
        { label: "High Score", value: `${best}` },
      ],
    });
    const ok = await copyShareCardToClipboard(canvas);
    if (ok) {
      setShareCardCopied(true);
      setTimeout(() => setShareCardCopied(false), 2000);
    } else {
      downloadShareCard(canvas, `rhythm-tap-${score}pts.png`);
    }
  }, [score, miss, best]);

  const endGame = useCallback((finalScore: number) => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    const prev = getBest(GAME_KEY);
    const beat = !prev || finalScore > prev.value;
    // Clearing the chart promotes the next run. `recordBest` only stores `extra`
    // on a new personal best, so in practice promotion needs a clear *and* a
    // better score — strict, but it never demotes and never skips a level.
    const gs = gsRef.current;
    const cleared = !!gs && gs.miss < MAX_MISS;
    const nextLevel = gs ? gs.level + (cleared ? 1 : 0) : 1;
    const saved = recordBest(GAME_KEY, finalScore, "score", rhythmRecordExtra(nextLevel, gs?.maxCombo ?? 0));
    setBest(saved.value);
    setIsNewBest(beat && finalScore > 0);
    if (beat && finalScore > 0) {
      MobileHapticsPro.success();
      if (!prefersReducedMotion) celebrate(canvasRef.current, { preset: "notes", colors: ["#f0abfc", "#67e8f9", "#fde68a"], origin: { x: 0.5, y: 0.75 } });
    } else {
      MobileHapticsPro.heavy();
    }
    setPhase("over");
  }, [prefersReducedMotion]);

  const hitLane = useCallback((lane: number) => {
    const gs = gsRef.current;
    if (!gs || phaseRef.current !== "playing") return;
    gs.flash[lane] = 8;
    // Nearest note in this lane, judged on time rather than on pixels so the
    // window means the same number of milliseconds at every scroll speed.
    let bestIdx = -1;
    let bestOffsetMs = Number.POSITIVE_INFINITY;
    for (let i = 0; i < gs.notes.length; i++) {
      const n = gs.notes[i];
      if (n.lane !== lane) continue;
      const offsetMs = (gs.songSeconds - n.seconds) * 1000;
      if (Math.abs(offsetMs) < Math.abs(bestOffsetMs)) { bestOffsetMs = offsetMs; bestIdx = i; }
    }
    if (bestIdx < 0 || Math.abs(bestOffsetMs) > GOOD_MS) return;

    const judgement = judgeOffset(bestOffsetMs);
    if (judgement === "perfect") {
      MobileHapticsPro.medium();
      if (gs.combo > 0 && gs.combo % 10 === 0) {
        cameraShakeRef.current.addTrauma(0.3);
        hitStopRef.current.trigger(0.03);
      }
    } else {
      MobileHapticsPro.light();
    }
    gs.notes.splice(bestIdx, 1);
    gs.warmup = 0;
    gs.score += scoreForJudgement(judgement, gs.combo);
    gs.judge = judgement === "perfect" ? t.perfect : t.good;
    gs.combo = comboAfterJudgement(gs.combo, judgement);
    gs.maxCombo = Math.max(gs.maxCombo, gs.combo);
    gs.judgeT = 22;
    if (!mutedRef.current) playClick(judgement === "perfect");
    setScore(gs.score); setCombo(gs.combo);
  }, [t.perfect, t.good]);

  const loop = useCallback((now?: number) => {
    const gs = gsRef.current; const canvas = canvasRef.current;
    if (!gs || !canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;

    const frameNow = now ?? performance.now();
    // Clamped delta, so a backgrounded tab resumes the song instead of skipping
    // a chunk of the chart and handing the player unavoidable misses.
    const dt = Math.min(frameDeltaSeconds(lastFrame.current, frameNow), 0.05);
    const { isFrozen } = hitStopRef.current.update(dt);
    cameraShakeRef.current.update(dt);

    if (!isFrozen) {
      gs.songSeconds += dt;
    }
    lastFrame.current = frameNow;

    // Miss detection: a note is gone once the GOOD window has fully passed.
    const survivors: Note[] = [];
    let missed = false;
    for (const n of gs.notes) {
      if ((gs.songSeconds - n.seconds) * 1000 > GOOD_MS) {
        if (gs.warmup > 0) { gs.warmup -= 1; continue; }
        missed = true; gs.miss += 1; gs.combo = 0;
      }
      else survivors.push(n);
    }
    gs.notes = survivors;
    if (gs.notes.length === 0) { endGame(gs.score); return; }
    if (missed) {
      MobileHapticsPro.error();
      cameraShakeRef.current.addTrauma(0.4);
      hitStopRef.current.trigger(0.04);
      gs.judge = t.missed;
      gs.judgeT = 20;
      setMiss(gs.miss);
      setCombo(0);
    }

    // draw
    drawBackdrop(ctx, W, H, CONCERT_STAGE, 4);
    ctx.save();
    if (cameraShakeRef.current.trauma > 0) {
      ctx.translate(cameraShakeRef.current.x, cameraShakeRef.current.y);
    }
    // lanes: dark glass strips with pixel spotlights when hit
    for (let l = 0; l < LANES; l++) {
      ctx.fillStyle = l % 2 ? "rgba(15,10,36,0.45)" : "rgba(15,10,36,0.3)";
      ctx.fillRect(l * LANE_W + 4, 0, LANE_W - 8, H);
      ctx.fillStyle = "rgba(196,181,253,0.18)";
      ctx.fillRect(l * LANE_W + 4, 0, 2, H);
      if (gs.flash[l] > 0) {
        ctx.fillStyle = `hsla(${LANE_HUE[l]} 85% 65% / ${gs.flash[l] / 26})`;
        for (let k = 0; k < 6; k++) {
          const spread = 4 + k * 4;
          ctx.fillRect(l * LANE_W + LANE_W / 2 - spread, HIT_Y - (k + 1) * 60, spread * 2, 60);
        }
        gs.flash[l] -= 1;
      }
    }
    // hit line: pixel drum pads
    ctx.fillStyle = "rgba(196,181,253,0.55)";
    for (let x = 0; x < W; x += 8) ctx.fillRect(x, HIT_Y - 1, 4, 2);
    for (let l = 0; l < LANES; l++) {
      drawSprite(ctx, PAD, l * LANE_W + LANE_W / 2, HIT_Y, { scale: 4 });
    }
    // Which key plays which lane, for players with a keyboard.
    if (finePointer) {
      ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.font = "bold 16px sans-serif"; ctx.textAlign = "center";
      for (let l = 0; l < LANES; l++) ctx.fillText(LANE_KEYS[l].toUpperCase(), l * LANE_W + LANE_W / 2, HIT_Y + 40);
      ctx.textAlign = "left";
    }
    // Notes. Position is derived from the time left until the note is due, so
    // it is identical at 60Hz and 120Hz and never drifts from the judgement.
    for (const n of gs.notes) {
      const progress = noteProgress(n.seconds, gs.songSeconds, gs.approachSeconds);
      if (progress < 0) continue; // still in the lead-in, not on screen yet
      drawSprite(ctx, laneNote(n.lane), n.lane * LANE_W + LANE_W / 2, HIT_Y * progress, { scale: 4 });
    }
    // judge text
    if (gs.judgeT > 0) {
      ctx.globalAlpha = Math.min(1, gs.judgeT / 12);
      ctx.fillStyle = "#fff"; ctx.font = "bold 22px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(gs.judge, W / 2, HIT_Y - 40);
      if (gs.combo > 1) { ctx.font = "bold 15px sans-serif"; ctx.fillText(`${gs.combo} ${t.combo}`, W / 2, HIT_Y - 66); }
      ctx.globalAlpha = 1; ctx.textAlign = "left"; gs.judgeT -= 1;
    }

    if (gs.miss >= MAX_MISS) { ctx.restore(); endGame(gs.score); return; }
    ctx.restore();
    rafRef.current = requestAnimationFrame(loop);
  }, [endGame, t.missed, t.combo]);

  const begin = useCallback(() => {
    const level = levelFromRhythmRecord(getBest(GAME_KEY)?.extra);
    const { approachSeconds } = rhythmDifficulty(level);
    const chart = generateChart(level, Math.floor(Math.random() * 997));
    // Beats become absolute seconds once, so the loop never re-reads the chart.
    const leadIn = beatToSeconds(chart.leadInBeats, chart.bpm) + approachSeconds;
    const notes: Note[] = chart.notes.map((note, index) => ({
      lane: note.lane,
      seconds: leadIn + beatToSeconds(note.beat, chart.bpm),
      id: index,
    }));

    gsRef.current = {
      notes, warmup: WARMUP_NOTES, score: 0, combo: 0, maxCombo: 0, miss: 0,
      songSeconds: 0, approachSeconds, level,
      flash: [0, 0, 0, 0], judge: "", judgeT: 0,
    };
    lastFrame.current = null;
    setScore(0); setCombo(0); setMiss(0); setIsNewBest(false);
    setPhase("playing");
    ensureAudio(); // resume the context while we still have the start gesture
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(loop);
  }, [loop]);

  useEffect(() => () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (phaseRef.current !== "playing" && (e.key === "f" || e.key === "F")) {
        e.preventDefault();
        togglePortal();
        return;
      }
      if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        setMuted((prev) => !prev);
        return;
      }
      const i = LANE_KEYS.indexOf(e.key.toLowerCase());
      if (i >= 0 && phaseRef.current === "playing") { e.preventDefault(); hitLane(i); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hitLane, togglePortal]);

  const onTap = useCallback((clientX: number) => {
    const canvas = canvasRef.current; if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const lane = Math.floor((((clientX - rect.left) / rect.width) * W) / LANE_W);
    if (lane >= 0 && lane < LANES) hitLane(lane);
  }, [hitLane]);

  return (
    <div
      ref={containerRef}
      data-game-surface
      className={
        isImmersive
          ? "fixed inset-0 z-50 w-screen h-dvh bg-background p-3 sm:p-5 overflow-y-auto flex flex-col items-center justify-between m-0 select-none"
          : "relative"
      }
    >
      <div className={`not-prose ${isImmersive ? "my-0 w-full max-w-md" : "my-10 mx-auto max-w-md"} rounded-3xl border border-border bg-card p-4 text-card-foreground shadow-sm select-none`}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <div className="text-sm font-black uppercase tracking-widest text-primary">{t.title}</div>
            <div className="text-[11px] text-muted-foreground">{t.subtitle}</div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMuted((value) => !value)}
              aria-pressed={muted}
              aria-label={muted ? portalLabels.unmute : portalLabels.mute}
              title={`${muted ? portalLabels.unmute : portalLabels.mute} (M)`}
              className="min-h-11 px-3 py-2 rounded-xl border border-border text-xs font-bold text-muted-foreground hover:bg-muted flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
              <span className="hidden sm:inline">{muted ? portalLabels.unmute : portalLabels.mute}</span>
            </button>
            <button
              type="button"
              onClick={togglePortal}
              aria-pressed={isImmersive}
              aria-label={isImmersive ? portalLabels.exit : portalLabels.enter}
              title={`${isImmersive ? portalLabels.exit : portalLabels.enter} (F)`}
              className="min-h-11 px-3 py-2 rounded-xl border border-border text-xs font-bold text-muted-foreground hover:bg-muted flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {isImmersive ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
              <span className="hidden sm:inline">{isImmersive ? portalLabels.exit : portalLabels.enter}</span>
            </button>
          </div>
          <div className="text-right text-xs font-bold">
            <div>{t.score}: <b className="text-primary">{score}</b></div>
            <div className="text-muted-foreground">{t.best}: {best}</div>
          </div>
        </div>

        <div className="relative mx-auto" style={{ maxWidth: `${W}px` }}>
          <canvas
            ref={canvasRef}
            width={W}
            height={H}
            aria-label={t.title}
            className="w-full rounded-2xl border border-border touch-none bg-[#0b1020] [cursor:pointer]"
            style={{ aspectRatio: `${W} / ${H}` }}
            onPointerDown={(e) => { e.preventDefault(); if (phaseRef.current === "playing") onTap(e.clientX); }}
          />

          {phase === "playing" && (
            <div className="pointer-events-none absolute left-2 top-2 flex gap-3 text-[11px] font-bold text-white/90">
              <span>{t.combo} {combo}</span>
              <span className="text-destructive font-black">{t.miss} {miss}/{MAX_MISS}</span>
            </div>
          )}

          {phase !== "playing" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 rounded-2xl bg-black/60 px-6 text-center backdrop-blur-sm"
              onPointerDown={(e) => { e.preventDefault(); begin(); }}>
              {phase === "over" && (
                <div role="status" aria-live="polite" className="flex flex-col items-center">
                  <div className="flex items-center justify-center gap-3 mb-2">
                    <img
                      src={RHYTHM_TAP_UI_SPRITES.feverGauge}
                      alt="Fever Gauge"
                      width={38}
                      height={38}
                      className="drop-shadow-sm opacity-90"
                    />
                    <div className="flex size-16 items-center justify-center rounded-2xl bg-primary/20 p-2 shadow-lg">
                      <img
                        src={RHYTHM_TAP_UI_SPRITES.trophy}
                        alt="Beat Master Trophy"
                        className="size-12 object-contain animate-bounce"
                        draggable={false}
                      />
                    </div>
                    <img
                      src={RHYTHM_TAP_UI_SPRITES.noteHolo}
                      alt="Hologram Note"
                      width={38}
                      height={38}
                      className="drop-shadow-sm opacity-90"
                    />
                  </div>
                  {isNewBest && <div className="text-sm font-black text-primary">{t.newBest}</div>}
                  <div className="text-xl font-black text-white">{t.gameOver}</div>
                  <div className="text-sm text-white/80">{t.score}: <b>{score}</b> · {t.best}: {best}</div>
                </div>
              )}
              {phase === "menu" && (
                <div className="flex flex-col items-center">
                  <div className="flex items-center justify-center gap-2 mb-2">
                    <img
                      src={RHYTHM_TAP_UI_SPRITES.keyboard}
                      alt="Neon Synth Keyboard"
                      width={44}
                      height={44}
                      className="drop-shadow-sm"
                    />
                    <img
                      src={RHYTHM_TAP_UI_SPRITES.noteHolo}
                      alt="Hologram Beat Note"
                      width={36}
                      height={36}
                      className="drop-shadow-sm"
                    />
                  </div>
                  <p className="max-w-xs text-xs leading-relaxed text-white/80">{t.controls}</p>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-center gap-2">
                <TiltRhythmButton
                  onClick={() => begin()}
                  className="rounded-full bg-primary px-8 py-2.5 font-bold text-primary-foreground shadow-md transition-opacity hover:opacity-90"
                >
                  {phase === "over" ? t.restart : t.tapStart}
                </TiltRhythmButton>
                {phase === "over" && (
                  <TiltRhythmButton
                    onClick={handleShareCard}
                    className="flex min-h-10 items-center gap-1.5 rounded-full border border-primary/50 bg-primary/20 px-5 text-xs font-bold text-primary shadow-xs hover:bg-primary/30 transition-colors"
                    title={shareCardLabel(locale, shareCardCopied)}
                  >
                    {shareCardCopied ? <Check className="size-3.5" /> : <Share2 className="size-3.5" />}
                    <span>{shareCardLabel(locale, shareCardCopied)}</span>
                  </TiltRhythmButton>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default RhythmTap;
