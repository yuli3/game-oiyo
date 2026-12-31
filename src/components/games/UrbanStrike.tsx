import { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { Crosshair, Headphones, Maximize2, Minimize2, Radio, Shield, Smartphone, Target, Volume2, VolumeX, Share2, Check } from "lucide-react";
import type { Locale } from "../../lib/i18n";
import { getBest, recordBest } from "../../lib/games/records";
import { URBAN_STRIKE_OPS, URBAN_STRIKE_OP_SLUG, reviewUrbanStrikeResult, urbanStrikeOpWon } from "../../lib/games/urban-strike";
import StageBar from "./StageBar";
import { finaleLabel, loadClearedStages, markStageCleared, nextOpenStage } from "../../lib/games/stage-progress";
import type { MatchResult } from "./UrbanStrikeScene";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import { celebrate } from "../../lib/games/celebration";
import {
  createShareCardCanvas,
  copyShareCardToClipboard,
  downloadShareCard,
} from "../../lib/games/share-card";

/** Operation labels (2026-11-22): 20 matches against ever sharper bots. */
const OP_COPY: Record<string, { op: (n: number) => string; next: string; hint: string; share: string }> = {
  ko: { op: (n) => `작전 ${n}`, next: "다음 작전", hint: "이기면 다음 작전이 열려요. 작전마다 적이 더 정확하고 빨라져요.", share: "전투 결과 카드 공유" },
  en: { op: (n) => `Operation ${n}`, next: "Next operation", hint: "Win to unlock the next operation. Each one has sharper, faster enemies.", share: "Share battle card" },
  ja: { op: (n) => `作戦${n}`, next: "次の作戦", hint: "勝つと次の作戦が開きます。作戦ごとに敵が正確で速くなります。", share: "戦闘結果カードを共有" },
  zh: { op: (n) => `行动 ${n}`, next: "下一次行动", hint: "获胜即可解锁下一次行动，每次行动敌人都更准、更快。", share: "分享战斗结果卡" },
  fr: { op: (n) => `Opération ${n}`, next: "Opération suivante", hint: "Gagnez pour débloquer l'opération suivante. Les ennemis deviennent plus précis et plus rapides.", share: "Partager la carte de combat" },
  es: { op: (n) => `Operación ${n}`, next: "Siguiente operación", hint: "Gana para desbloquear la siguiente operación. Cada una trae enemigos más precisos y rápidos.", share: "Compartir tarjeta de combate" },
};

const Scene = lazy(() => import("./UrbanStrikeScene"));
const GAME_KEY = "urban-strike";

type Phase = "briefing" | "loading" | "playing" | "result";

import { COPY } from "./urban-strike/copy";


function supportsWebgl(): boolean {
  if (typeof document === "undefined") return true;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

export default function UrbanStrike({ locale }: { locale: Locale }) {
  const t = COPY[locale] ?? COPY.en;
  const opCopy = OP_COPY[locale] ?? OP_COPY.en;
  const [op, setOp] = useState(1);
  const [clearedOps, setClearedOps] = useState<number[]>([]);
  const [phase, setPhase] = useState<Phase>("briefing");
  const [best, setBest] = useState(0);
  const [available, setAvailable] = useState(true);
  const [result, setResult] = useState<MatchResult | null>(null);
  const [shareCardCopied, setShareCardCopied] = useState(false);
  const [muted, setMuted] = useState(() => {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        return window.localStorage.getItem("urban_strike_muted") === "true";
      }
    } catch {}
    return false;
  });

  const { isImmersive, containerRef, togglePortal, labels: portalLabels } = useArcadePortal({
    locale: (locale as any) || "ko",
  });

  const handleShareCard = useCallback(async () => {
    if (!result) return;
    const canvas = createShareCardCanvas({
      title: "Urban Strike",
      subtitle: result.blueScore > result.redScore ? "전술 구역 승리 (VICTORY)" : "전술 작전 기록",
      score: `${result.score.toLocaleString()} PTS`,
      slug: "urban-strike",
      customStats: [
        { label: "K/D", value: `${result.kills}K / ${result.deaths}D` },
        { label: "MATCH", value: `${result.blueScore} - ${result.redScore}` },
        { label: "ACCURACY", value: `${result.accuracy}%` },
        { label: "BEST", value: `${best.toLocaleString()}` },
      ],
    });
    const ok = await copyShareCardToClipboard(canvas);
    if (ok) {
      setShareCardCopied(true);
      setTimeout(() => setShareCardCopied(false), 2000);
    } else {
      downloadShareCard(canvas, `urban-strike-${result.score}pts.png`);
    }
  }, [result, best]);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      try {
        if (typeof window !== "undefined" && window.localStorage) {
          window.localStorage.setItem("urban_strike_muted", String(next));
        }
      } catch {}
      return next;
    });
  }, []);

  useEffect(() => {
    setAvailable(supportsWebgl());
    setBest(getBest(GAME_KEY)?.value ?? 0);
    const cleared = loadClearedStages(URBAN_STRIKE_OP_SLUG, URBAN_STRIKE_OPS);
    setClearedOps(cleared);
    setOp(nextOpenStage(cleared, URBAN_STRIKE_OPS) + 1);
  }, []);

  // Keyboard shortcut: F for portal only when not playing to avoid hijacking KeyF (fire)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (phase !== "playing" && (e.key === "f" || e.key === "F")) {
        e.preventDefault();
        togglePortal();
      } else if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        toggleMute();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [phase, togglePortal, toggleMute]);

  const begin = useCallback(() => {
    if (!available) return;
    setPhase("loading");
    setResult(null);
    window.setTimeout(() => setPhase("playing"), 60);
  }, [available]);

  const finish = useCallback((next: MatchResult) => {
    const saved = recordBest(GAME_KEY, next.score, "score", JSON.stringify({
      kills: next.kills,
      deaths: next.deaths,
      accuracy: next.accuracy,
      won: next.blueScore > next.redScore,
    }));
    setBest(saved.value);
    if (urbanStrikeOpWon(next)) setClearedOps(markStageCleared(URBAN_STRIKE_OP_SLUG, op - 1, URBAN_STRIKE_OPS));
    setResult(next);
    setPhase("result");
    if (containerRef.current) {
      celebrate(containerRef.current, {
        preset: next.blueScore > next.redScore ? "sparks" : "shards",
      });
    }
  }, [containerRef, op]);

  if (phase === "playing" || phase === "loading") {
    return (
      <div
        ref={containerRef}
        data-game-surface
        className={`not-prose relative select-none overflow-hidden bg-[#07090c] ${
          isImmersive
            ? "fixed inset-0 z-50 h-dvh w-screen"
            : "left-1/2 my-6 w-[min(100vw-1rem,1440px)] -translate-x-1/2 rounded-2xl border border-slate-800 shadow-2xl"
        }`}
      >
        {/* Floating Portal Toggle button */}
        <div className="absolute right-3 top-3 z-30 flex items-center gap-2">
          <button
            type="button"
            onClick={toggleMute}
            aria-pressed={muted}
            aria-label={muted ? portalLabels.unmute : portalLabels.mute}
            title={`${muted ? portalLabels.unmute : portalLabels.mute} (M)`}
            className="flex min-h-11 items-center gap-1.5 rounded-xl border border-border bg-card/85 px-3 py-2 text-xs font-bold text-foreground shadow-xs backdrop-blur-md transition-transform hover:bg-muted active:scale-95"
          >
            {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
            <span className="hidden sm:inline">{muted ? portalLabels.unmute : portalLabels.mute}</span>
          </button>
          <button
            type="button"
            onClick={togglePortal}
            aria-pressed={isImmersive}
            aria-label={isImmersive ? portalLabels.exit : portalLabels.enter}
            title={isImmersive ? portalLabels.exit : portalLabels.enter}
            className="flex min-h-11 items-center gap-1.5 rounded-xl border border-border bg-card/85 px-3 py-2 text-xs font-bold text-foreground shadow-xs backdrop-blur-md transition-transform hover:bg-muted active:scale-95"
          >
            {isImmersive ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
            <span className="hidden sm:inline">{isImmersive ? portalLabels.exit : portalLabels.enter}</span>
          </button>
        </div>

        <div className={`w-full ${isImmersive ? "h-full" : "aspect-[16/10] min-h-[560px] max-h-[82vh]"}`}>
          <Suspense fallback={<Loading label={t.loading} />}>
            {phase === "playing" ? (
              <Scene copy={t.scene} onFinish={finish} muted={muted} op={op} />
            ) : (
              <Loading label={t.loading} />
            )}
          </Suspense>
        </div>
      </div>
    );
  }

  return (
    <section className="not-prose relative left-1/2 my-8 w-[min(100vw-1rem,1180px)] -translate-x-1/2 overflow-hidden rounded-[2rem] border border-slate-800 bg-[#0a0d10] text-white shadow-2xl">
      <div className="absolute inset-0 opacity-70 [background:radial-gradient(circle_at_72%_20%,rgba(245,158,11,.16),transparent_28%),linear-gradient(135deg,transparent_45%,rgba(132,204,22,.08))]" />
      <div className="relative grid gap-8 p-6 sm:p-10 lg:grid-cols-[1.15fr_.85fr] lg:p-14">
        <div>
          <p className="font-mono text-[11px] font-bold tracking-[.28em] text-lime-400">{t.eyebrow}</p>
          <h2 className="mt-4 text-4xl font-black uppercase tracking-[-.04em] sm:text-6xl">{t.title}</h2>
          <p className="mt-5 max-w-2xl text-sm leading-7 text-slate-300 sm:text-base">{t.subtitle}</p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={begin}
              disabled={!available}
              className="min-h-12 rounded-xl bg-lime-400 px-8 py-3 text-sm font-black uppercase tracking-widest text-foreground shadow-[0_0_28px_rgba(163,230,53,.2)] transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {phase === "result" ? t.again : t.start}
            </button>
            {result && urbanStrikeOpWon(result) && (
              <button
                type="button"
                onClick={() => { setOp(op >= URBAN_STRIKE_OPS ? 1 : op + 1); setResult(null); }}
                className="min-h-12 rounded-xl border border-border bg-card/60 px-5 py-3 text-xs font-black uppercase tracking-widest text-foreground"
              >
                {op >= URBAN_STRIKE_OPS ? finaleLabel(locale) : opCopy.next}
              </button>
            )}
            <button
              type="button"
              onClick={togglePortal}
              aria-pressed={isImmersive}
              aria-label={isImmersive ? portalLabels.exit : portalLabels.enter}
              title={isImmersive ? portalLabels.exit : portalLabels.enter}
              className="flex min-h-12 items-center gap-1.5 rounded-xl border border-border bg-card/60 px-4 py-3 text-xs font-bold text-foreground transition-transform hover:bg-muted active:scale-95"
            >
              {isImmersive ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
              <span>{isImmersive ? portalLabels.exit : portalLabels.enter}</span>
            </button>
            <span className="rounded-lg border border-white/10 bg-white/5 px-4 py-3 font-mono text-xs text-slate-300">
              {t.best}: <strong className="text-white">{best.toLocaleString()}</strong>
            </span>
          </div>

          <div className="mt-5 rounded-2xl border border-border bg-card p-3 text-foreground" data-urban-ops>
            <p className="mb-2 text-xs font-bold text-muted-foreground">{opCopy.op(op)} / {URBAN_STRIKE_OPS} · {opCopy.hint}</p>
            <StageBar count={URBAN_STRIKE_OPS} current={op - 1} cleared={clearedOps} locale={locale} onSelect={(i) => { setOp(i + 1); setResult(null); }} />
          </div>

          {!available && <p role="alert" className="mt-4 text-sm font-bold text-amber-300">{t.unavailable}</p>}

          {result && (
            <div className="mt-7 rounded-2xl border border-white/10 bg-black/35 p-5">
              <div className={`text-xl font-black uppercase tracking-widest ${result.blueScore > result.redScore ? "text-lime-300" : result.blueScore < result.redScore ? "text-red-300" : "text-white"}`}>
                {result.blueScore > result.redScore ? t.victory : result.blueScore < result.redScore ? t.defeat : t.draw}
                <span className="ml-3 font-mono text-white">{result.blueScore} — {result.redScore}</span>
              </div>
              <dl className="mt-4 grid grid-cols-4 gap-3 text-center">
                {[
                  [t.score, result.score.toLocaleString()],
                  [t.kills, result.kills],
                  [t.deaths, result.deaths],
                  [t.accuracy, `${result.accuracy}%`],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-xl bg-white/5 p-3">
                    <dt className="text-[10px] font-bold uppercase text-slate-400">{label}</dt>
                    <dd className="mt-1 font-mono text-lg font-black">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-center text-xs font-black uppercase tracking-widest text-amber-300">
                → {reviewUrbanStrikeResult(result) === "aim" ? t.accuracy : reviewUrbanStrikeResult(result) === "survival" ? t.deaths : t.scene.objective}
              </p>
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  onClick={handleShareCard}
                  className="flex min-h-11 items-center gap-1.5 rounded-xl border border-border bg-card/80 hover:bg-muted px-5 py-2.5 text-xs font-bold text-foreground transition-colors shadow-xs"
                >
                  {shareCardCopied ? <Check className="size-4 text-primary" /> : <Share2 className="size-4" />}
                  <span>{shareCardCopied ? "✓" : opCopy.share}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col justify-between gap-5">
          <div className="grid gap-3">
            {t.features.map((feature, index) => {
              const Icon = [Crosshair, Shield, Headphones][index];
              return (
                <div key={feature.title} className="flex gap-4 rounded-2xl border border-white/10 bg-white/[.045] p-4">
                  <Icon className="mt-0.5 size-5 shrink-0 text-lime-400" aria-hidden="true" />
                  <div>
                    <h3 className="text-sm font-black uppercase tracking-wide">{feature.title}</h3>
                    <p className="mt-1 text-xs leading-5 text-slate-400">{feature.body}</p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="rounded-2xl border border-amber-400/20 bg-amber-400/[.06] p-4">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-amber-300">
              <Radio className="size-4" aria-hidden="true" /> {t.privateMatch}
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-400">{t.privateDescription}</p>
          </div>
        </div>
      </div>

      <div className="relative border-t border-white/10 bg-black/25 px-6 py-5 sm:px-10">
        <h3 className="text-xs font-black uppercase tracking-[.2em] text-slate-400">{t.controls}</h3>
        <div className="mt-3 grid gap-3 text-xs text-slate-300 md:grid-cols-2">
          <p className="flex gap-2"><Target className="size-4 shrink-0 text-lime-400" aria-hidden="true" /> {t.desktopControls}</p>
          <p className="flex gap-2"><Smartphone className="size-4 shrink-0 text-lime-400" aria-hidden="true" /> {t.mobileControls}</p>
        </div>
      </div>
    </section>
  );
}

function Loading({ label }: { label: string }) {
  return (
    <div className="flex h-full min-h-[560px] flex-col items-center justify-center gap-4 bg-[#07090c] text-white">
      <div className="size-11 animate-spin rounded-full border-2 border-white/15 border-t-lime-400 motion-reduce:animate-none" />
      <p className="font-mono text-xs font-bold uppercase tracking-[.2em] text-slate-400">{label}</p>
    </div>
  );
}
