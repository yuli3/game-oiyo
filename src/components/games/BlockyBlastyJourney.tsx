import BlockyBlastyActor from "./BlockyBlastyActor";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Pause,
  Play,
  Volume2,
  VolumeX,
  Trophy,
  Download,
  Maximize2,
} from "lucide-react";
import { Button } from "../ui/button";
import BlockyBlastyCanvas from "./BlockyBlastyCanvas";
import type { Locale } from "../../lib/i18n";
import { BB_COPY } from "../../lib/games/blocky-blasty-copy";
import { BB_SHAPES } from "../../lib/games/blocky-blasty-config";
import {
  BBJ_COPY,
  BBJ_EXTRAS,
} from "../../lib/games/blocky-blasty-journey-copy";
import {
  BB_PERKS,
  BB_PLAIN_STYLE,
  bbStyle,
  bbPerkOffer,
  bbSurprise,
  bbStageBudget,
  bbCareerTier,
  type BBJourneyStyle,
  BB_STAGES,
  BB_JOURNEY_PROGRESS,
  BB_JOURNEY_SAVE,
  bbJourneyProgress,
  bbJourneyUnlocked,
  bbStageMedal,
  bbStagePlace,
  bbStageReplay,
  bbStageWon,
  createBBStage,
} from "../../lib/games/blocky-blasty-journey";
import { bbPeekNext, type BBMove } from "../../lib/games/blocky-blasty";
import {
  createCuePlayer,
  readMutedPref,
  writeMutedPref,
  type CoreCue,
  type CuePlayer,
} from "../../lib/games/game-audio";
import {
  BB_CUES,
  createBBTonePlayer,
} from "../../lib/games/blocky-blasty-audio";
import {
  createHaptics,
  readHapticsEnabled,
  writeHapticsEnabled,
  type Haptics,
} from "../../lib/games/haptics";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import { subscribeAutoPause } from "../../lib/games/game-flow";
import { sendPlayEvent } from "../../lib/games/play-telemetry";
import {
  getAchievementEvents,
  recordAchievementEvent,
} from "../../lib/games/records";
import { saveBBScoreCard } from "../../lib/games/blocky-blasty-controls";

const MUTED = "oiyo:blocky-blasty:muted:v1";
function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Private browsing remains playable. */
  }
}
type Saved = {
  version: 1;
  id: number;
  moves: BBMove[];
  style?: BBJourneyStyle;
};
export default function BlockyBlastyJourney({
  locale,
  onExit,
}: {
  locale: Locale;
  onExit: () => void;
}) {
  const t = BBJ_COPY[locale],
    extra = BBJ_EXTRAS[locale],
    base = BB_COPY[locale],
    portal = useArcadePortal({ locale });
  const [failureCount, setFailureCount] = useState(0);
  const [id, setId] = useState(0),
    idRef = useRef(id);
  idRef.current = id;
  const [state, setState] = useState(() => createBBStage(0)),
    ref = useRef(state);
  ref.current = state;
  const [phase, setPhase] = useState<
      "choose" | "play" | "paused" | "celebrate" | "result"
    >("choose"),
    phaseRef = useRef(phase);
  phaseRef.current = phase;
  const [style, setStyle] = useState<BBJourneyStyle>({ ...BB_PLAIN_STYLE }),
    styleRef = useRef(style);
  styleRef.current = style;
  const [career, setCareer] = useState(0),
    [event, setEvent] = useState<number | null>(null);
  const [medals, setMedals] = useState<number[]>(Array(10).fill(0));
  const [vibration, setVibration] = useState(true),
    [canVibrate, setCanVibrate] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null),
    [muted, setMuted] = useState(false),
    [invalid, setInvalid] = useState(false);
  const audio = useRef<CuePlayer<CoreCue> | null>(null),
    haptics = useRef<Haptics | null>(null),
    started = useRef(0);
  const finishTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const offer = bbPerkOffer(id);
  const def = BB_STAGES[id],
    won = bbStageWon(id, state),
    unlocked = bbJourneyUnlocked(medals);
  useEffect(() => {
    const progress = bbJourneyProgress(read(BB_JOURNEY_PROGRESS));
    setMedals(progress);
    setId(bbJourneyUnlocked(progress));
    const active = read(BB_JOURNEY_SAVE) as Saved | null;
    if (
      active?.version === 1 &&
      Number.isInteger(active.id) &&
      active.id >= 0 &&
      active.id <= bbJourneyUnlocked(progress)
    ) {
      const profile = bbStyle(active.style),
        run = profile ? bbStageReplay(active.id, active.moves, profile) : null;
      if (run && !run.over && run.moves.length) setSaved(active);
    }
    setCareer(getAchievementEvents("blocky-blasty").cleared);
    const mute = readMutedPref(MUTED);
    setMuted(mute);
    audio.current = createCuePlayer({
      cues: BB_CUES,
      player: createBBTonePlayer(),
      muted: mute,
      juice: false,
    });
    haptics.current = createHaptics({ enabled: readHapticsEnabled() });
    setVibration(haptics.current.enabled);
    setCanVibrate(haptics.current.supported);
    const stop = subscribeAutoPause(document, window, () =>
      setPhase((p) => (p === "play" ? "paused" : p)),
    );
    return () => {
      stop();
      audio.current?.close();
      if (finishTimer.current) clearTimeout(finishTimer.current);
    };
  }, []);
  useEffect(() => {
    const scope = window as Window & { render_game_to_text?: () => string },
      previous = scope.render_game_to_text;
    const render = () =>
      JSON.stringify({
        game: "blocky-blasty",
        mode: "journey",
        stage: idRef.current + 1,
        phase: phaseRef.current,
        score: ref.current.score,
        lines: ref.current.lines,
        moves: ref.current.moves.length,
        board: ref.current.board,
        perk: styleRef.current.perk,
        surprise: styleRef.current.surprise,
        over: ref.current.over,
      });
    scope.render_game_to_text = render;
    return () => {
      if (scope.render_game_to_text === render)
        scope.render_game_to_text = previous;
    };
  }, []);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.target as HTMLElement).matches("input,textarea,select")) return;
      if (e.key.toLowerCase() === "p")
        setPhase((p) =>
          p === "play" ? "paused" : p === "paused" ? "play" : p,
        );
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    if (phase === "result" || phase === "paused")
      portal.containerRef.current
        ?.querySelector<HTMLButtonElement>(
          phase === "result"
            ? "[data-bbj-result] button"
            : "[data-bbj-pause] button",
        )
        ?.focus({ preventScroll: true });
  }, [phase, portal.containerRef]);
  function begin(stage: number, resume = false) {
    const profile = resume && saved ? bbStyle(saved.style) : styleRef.current;
    if (!profile) return;
    const run =
      resume && saved
        ? bbStageReplay(saved.id, saved.moves, profile)
        : createBBStage(stage);
    if (!run) return;
    setStyle(profile);
    styleRef.current = profile;
    setEvent(null);
    const selected = resume && saved ? saved.id : stage;
    setId(selected);
    idRef.current = selected;
    setState(run);
    ref.current = run;
    setInvalid(false);
    setSaved(null);
    setPhase("play");
    phaseRef.current = "play";
    started.current = performance.now();
    write(BB_JOURNEY_SAVE, {
      version: 1,
      id: selected,
      moves: run.moves,
      style: profile,
    });
    recordAchievementEvent("blocky-blasty", "played");
    sendPlayEvent("game_start", {
      game_id: "blocky-blasty",
      mode: "journey",
      stage: selected + 1,
    });
    audio.current?.play("tap");
    void portal.enterPortal();
  }
  function place(move: BBMove) {
    if (phaseRef.current !== "play") return null;
    const result = bbStagePlace(
      idRef.current,
      ref.current,
      move,
      styleRef.current,
    );
    if (!result) {
      setInvalid(true);
      setFailureCount((count) => count + 1);
      audio.current?.play("fail");
      haptics.current?.fire("fail");
      return null;
    }
    setInvalid(false);
    setState(result.state);
    ref.current = result.state;
    setEvent(
      bbSurprise(idRef.current, result.state.moves.length, styleRef.current),
    );
    write(BB_JOURNEY_SAVE, {
      version: 1,
      id: idRef.current,
      moves: result.state.moves,
      style: styleRef.current,
    });
    audio.current?.play(
      result.lines ? (result.state.combo > 1 ? "combo" : "success") : "place",
      { step: result.state.combo },
    );
    haptics.current?.fire(result.lines ? "success" : "place");
    if (result.state.over) {
      const finishedId = idRef.current;
      const clear = bbStageWon(finishedId, result.state),
        medal = bbStageMedal(idRef.current, result.state);
      setPhase("celebrate");
      phaseRef.current = "celebrate";
      write(BB_JOURNEY_SAVE, null);
      finishTimer.current = setTimeout(
        () => {
          setPhase("result");
          phaseRef.current = "result";
        },
        matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 600,
      );
      if (clear) {
        setMedals((previous) => {
          const next = [...previous];
          next[finishedId] = Math.max(next[finishedId], medal);
          write(BB_JOURNEY_PROGRESS, next);
          return next;
        });
        setCareer(recordAchievementEvent("blocky-blasty", "cleared").cleared);
      }
      sendPlayEvent("game_end", {
        game_id: "blocky-blasty",
        mode: "journey",
        stage: idRef.current + 1,
        result: clear ? "win" : "loss",
        duration_ms: Math.round(performance.now() - started.current),
        score: result.state.score,
        moves: result.state.moves.length,
      });
      audio.current?.play(clear ? "win" : "lose");
    }
    return result;
  }
  const title = phase === "choose" ? t.title : t.names[id];
  return (
    <section
      ref={portal.containerRef}
      data-bb-game
      data-bb-journey
      data-phase={phase}
      data-immersive={portal.isImmersive}
      className="relative mx-auto w-full max-w-xl px-3 py-4 text-foreground"
    >
      <header className="flex items-center justify-between gap-2 border-b border-border pb-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-xs font-bold tracking-widest text-muted-foreground">
            <BlockyBlastyActor
              moves={state.moves.length}
              lines={state.lines}
              failures={failureCount}
              paused={phase === "paused"}
            />
            <span className="truncate">OIYO · BLOCKY BLASTY</span>
          </p>
          <h2 className="text-xl font-bold">{title}</h2>
        </div>
        <div className="flex shrink-0 gap-1">
          {(phase === "play" || phase === "paused") && (
            <Button
              size="icon"
              variant="ghost"
              aria-label={phase === "paused" ? base.resume : base.pause}
              onClick={() =>
                setPhase((p) => (p === "paused" ? "play" : "paused"))
              }
            >
              {phase === "paused" ? <Play /> : <Pause />}
            </Button>
          )}
          <Button
            size="icon"
            variant="ghost"
            aria-label={base.sound}
            aria-pressed={!muted}
            onClick={() => {
              audio.current?.setMuted(!muted);
              writeMutedPref(MUTED, !muted);
              setMuted(!muted);
            }}
          >
            {muted ? <VolumeX /> : <Volume2 />}
          </Button>
          <Button
            size="icon"
            variant="ghost"
            aria-label={base.full}
            onClick={() => void portal.togglePortal()}
          >
            <Maximize2 />
          </Button>
        </div>
      </header>
      {phase === "choose" ? (
        <>
          <div className="py-4" data-bbj-intro>
            <div data-bb-office-bot aria-hidden="true">
              <BlockyBlastyActor portrait />
            </div>
            <p className="text-sm leading-relaxed">{t.lead}</p>
            <p className="mt-2 text-xs font-bold text-primary">
              {extra.titles[bbCareerTier(career)]}
            </p>
            <p className="mt-3 text-sm font-bold">
              {t.medals} {medals.reduce((a, b) => a + b, 0)} / 30
            </p>
          </div>
          <ol className="grid grid-cols-2 gap-2" data-bbj-stages>
            {BB_STAGES.map((stage) => (
              <li key={stage.id}>
                <button
                  type="button"
                  disabled={stage.id > unlocked}
                  aria-current={stage.id === id ? "step" : undefined}
                  className="flex min-h-16 w-full items-center gap-2 rounded-lg border border-border px-3 py-2 text-left text-sm disabled:opacity-40 aria-current:border-primary"
                  onClick={() => {
                    setId(stage.id);
                    if (style.perk)
                      setStyle({
                        perk: bbPerkOffer(stage.id)[0],
                        surprise: style.surprise,
                      });
                  }}
                >
                  <strong className="text-xl">{stage.id + 1}</strong>
                  <span>
                    {t.names[stage.id]}
                    <span className="block text-xs text-muted-foreground">
                      {t.medals} {medals[stage.id]} / 3
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-sm">
            {t.hint}: {t.tips[id]}
          </p>
          <p className="mt-2 text-sm">
            {t.goal} {def.goal} · {base.moves} {def.limit}
          </p>
          <details className="mt-3 border-y border-border py-2" data-bbj-office>
            <summary className="min-h-11 cursor-pointer text-sm font-bold">
              {extra.office}
            </summary>
            <p className="my-2 text-xs text-muted-foreground">
              {extra.officeNote}
            </p>
            <label className="relative flex min-h-11 cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="absolute inset-0 size-full cursor-pointer opacity-0"
                checked={style.surprise}
                onChange={(e) =>
                  setStyle(
                    e.target.checked
                      ? { perk: offer[0], surprise: true }
                      : { ...BB_PLAIN_STYLE },
                  )
                }
              />
              <span aria-hidden="true">
                {style.surprise ? base.on : base.off}
              </span>
              {extra.office}
            </label>
            {style.surprise && (
              <fieldset className="grid gap-2 py-2">
                <legend className="text-sm">{extra.perk}</legend>
                {offer.map((perk) => {
                  const index = BB_PERKS.findIndex((p) => p.id === perk),
                    tier = BB_PERKS[index].tier;
                  return (
                    <label
                      key={perk}
                      data-tier={tier}
                      className="relative flex min-h-16 cursor-pointer flex-col rounded-lg border border-border px-3 py-2 text-sm has-checked:border-primary"
                    >
                      <input
                        type="radio"
                        name="bbj-perk"
                        checked={style.perk === perk}
                        onChange={() => setStyle({ perk, surprise: true })}
                        className="absolute inset-0 size-full cursor-pointer opacity-0"
                      />
                      <strong>
                        {extra.perkNames[index]} ·{" "}
                        {
                          extra.tiers[
                            tier === "silver" ? 0 : tier === "gold" ? 1 : 2
                          ]
                        }
                      </strong>
                      <span className="text-xs text-muted-foreground">
                        {extra.perkDescriptions[index]}
                      </span>
                    </label>
                  );
                })}
              </fieldset>
            )}
          </details>
          <Button className="mt-3 min-h-12 w-full" onClick={() => begin(id)}>
            <Play />
            {t.start}
          </Button>
          {saved && (
            <Button
              variant="outline"
              className="mt-2 min-h-11 w-full"
              onClick={() => begin(saved.id, true)}
            >
              {t.resume} · {saved.id + 1}
            </Button>
          )}
          <p className="mt-4 text-xs text-muted-foreground">{t.ranked}</p>
        </>
      ) : (
        <>
          <div
            data-bbj-stats
            className="grid grid-cols-3 gap-2 border-b border-border py-3 text-center"
          >
            <div>
              <p className="text-xs">{base.score}</p>
              <strong className="text-2xl" data-bb-score>
                {state.score.toLocaleString(locale)}
              </strong>
            </div>
            <div>
              <p className="text-xs">{t.goal}</p>
              <strong className="text-2xl">
                {state.lines} / {def.goal}
              </strong>
            </div>
            <div>
              <p className="text-xs">{t.remaining}</p>
              <strong className="text-2xl">
                {bbStageBudget(id, state.moves.length, style) -
                  state.moves.length}
              </strong>
            </div>
          </div>
          {style.perk && (
            <p className="pt-2 text-xs text-primary">
              {extra.perk}:{" "}
              {extra.perkNames[BB_PERKS.findIndex((p) => p.id === style.perk)]}
            </p>
          )}
          {style.perk === "forecast" && (
            <p className="text-xs">
              {extra.forecast}:{" "}
              {bbPeekNext(state)
                .map((piece) => BB_SHAPES[piece.shape].length)
                .join(" · ")}
            </p>
          )}
          <p data-bbj-hint className="py-2 text-sm" role="status">
            {invalid ? base.invalidMove : t.tips[id]}
          </p>
          <div className="relative" data-bb-play-area>
            {event !== null && (
              <p
                data-bbj-event={event}
                className="pointer-events-none absolute inset-x-0 top-4 z-10 border-y border-primary bg-background px-3 py-4 text-center text-sm font-bold text-primary"
                role="status"
              >
                {extra.events[event]}
              </p>
            )}
            <BlockyBlastyCanvas
              state={state}
              active={phase === "play" || phase === "celebrate"}
              onMove={place}
              label={base.canvas}
              loading={base.loading}
              error={base.loadError}
              retry={base.retry}
              locale={locale}
            />
            {phase === "paused" && (
              <div
                data-bb-overlay
                data-bbj-pause
                role="region"
                aria-label={base.pause}
              >
                <h3 className="text-xl font-bold">{base.pause}</h3>
                <Button className="min-h-12" onClick={() => setPhase("play")}>
                  {base.resume}
                </Button>
                <Button
                  variant="outline"
                  className="min-h-11"
                  onClick={() => begin(id)}
                >
                  {t.retry}
                </Button>
                <button
                  type="button"
                  className="min-h-11 underline"
                  onClick={() => setPhase("choose")}
                >
                  {t.menu}
                </button>
                {canVibrate && (
                  <label className="relative flex min-h-11 items-center gap-2">
                    <input
                      type="checkbox"
                      checked={vibration}
                      onChange={(e) => {
                        setVibration(e.target.checked);
                        haptics.current?.setEnabled(e.target.checked);
                        writeHapticsEnabled(e.target.checked);
                      }}
                    />
                    {base.haptics}
                  </label>
                )}
              </div>
            )}
          </div>
          {phase === "result" && (
            <div
              className="py-5 text-center"
              data-bbj-result
              role="region"
              aria-label={t.result}
            >
              <p className="text-sm font-bold text-primary">
                {won ? t.cleared : t.failed}
              </p>
              <h3 className="mt-2 text-2xl font-bold">
                {won && id === 9 ? t.finished : t.names[id]}
              </h3>
              <p className="mt-3 text-lg">
                <Trophy className="mr-2 inline size-5" />
                {t.medals} {bbStageMedal(id, state)} / 3 · {base.score}{" "}
                {state.score.toLocaleString(locale)}
              </p>
              {won && id < 9 ? (
                <Button
                  className="mt-4 min-h-12 w-full"
                  onClick={() => {
                    if (style.surprise) {
                      setId(id + 1);
                      setStyle({
                        perk: bbPerkOffer(id + 1)[0],
                        surprise: true,
                      });
                      setPhase("choose");
                    } else begin(id + 1);
                  }}
                >
                  {t.next}
                </Button>
              ) : (
                <Button
                  className="mt-4 min-h-12 w-full"
                  onClick={() => begin(id)}
                >
                  {t.retry}
                </Button>
              )}
              {won && id < 9 && (
                <Button
                  variant="outline"
                  className="mt-2 min-h-11 w-full"
                  onClick={() => begin(id)}
                >
                  {t.retry}
                </Button>
              )}
              <Button
                variant="outline"
                className="mt-2 min-h-11 w-full"
                onClick={() =>
                  void saveBBScoreCard(
                    locale,
                    state.score,
                    state.lines,
                    `stage-${id + 1}${style.perk || style.surprise ? "-office" : ""}`,
                  )
                }
              >
                <Download />
                {t.card}
              </Button>
              <button
                type="button"
                className="mt-2 min-h-11 w-full underline"
                onClick={() => setPhase("choose")}
              >
                {t.menu}
              </button>
            </div>
          )}
        </>
      )}
      <p className="mt-4 text-xs text-muted-foreground">{t.progress}</p>
      <button
        type="button"
        className="mt-3 flex min-h-11 items-center gap-2 text-sm underline"
        onClick={() => {
          void portal.exitPortal();
          onExit();
        }}
      >
        <ArrowLeft className="size-4" />
        {t.leave}
      </button>
    </section>
  );
}
