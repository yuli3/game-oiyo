import BlockyBlastyActor from "./BlockyBlastyActor";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Pause,
  Play,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  ArrowLeft,
  Trophy,
  Ghost,
  Share2,
  Hand,
} from "lucide-react";
import { Button } from "../ui/button";
import { BBJ_COPY } from "../../lib/games/blocky-blasty-journey-copy";
import { saveBBScoreCard } from "../../lib/games/blocky-blasty-controls";
import { BB_COPY } from "../../lib/games/blocky-blasty-copy";
import { BB } from "../../lib/games/blocky-blasty-config";
import {
  bbBot,
  bbDay,
  bbSeed,
  bbPlace,
  bbReplay,
  bbChallenge,
  createBB,
  type BBMode,
  type BBMove,
  type BBState,
  type BBChallenge,
} from "../../lib/games/blocky-blasty";
import {
  bbValidDay,
  type BBPublicEntry,
} from "../../lib/games/blocky-blasty-board";
import { checkNickname } from "../../lib/games/long-short-board";
import {
  createCuePlayer,
  readMutedPref,
  writeMutedPref,
  type CuePlayer,
  type CoreCue,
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
import {
  getBest,
  getBestForConditions,
  recordBest,
  recordBestForConditions,
  recordResult,
  recordAchievementEvent,
  recordDailyWin,
} from "../../lib/games/records";
import {
  processMatchCompletion,
  loadArcadePassProgress,
  saveArcadePassProgress,
} from "../../lib/games/arcade-pass";
import { sendPlayEvent } from "../../lib/games/play-telemetry";
import { previousDayKey, todayKey } from "../../lib/games/daily";
import { subscribeAutoPause } from "../../lib/games/game-flow";
import { useClipboardShare } from "../../lib/games/use-clipboard-share";
import {
  createGhostEnvelope,
  recordGhostPB,
  loadGhostPB,
} from "../../lib/games/ghost-replay";
import type { Locale } from "../../lib/i18n";
import BlockyBlastyCanvas from "./BlockyBlastyCanvas";
import "../../styles/blocky-blasty.css";

const Journey = lazy(() => import("./BlockyBlastyJourney"));

const ACTIVE = "oiyo:blocky-blasty:active:v1",
  MUTED = "oiyo:blocky-blasty:muted:v1";
type Rival = {
  seed: number;
  moves: BBMove[];
  name: string;
  source: "bot" | "personal" | "shared" | "online";
};
type Save = {
  version: 1;
  seed: number;
  mode: BBMode;
  moves: BBMove[];
  day: string;
  rival: Rival | null;
};
const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0] || 1;
const stored = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const store = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Private mode still allows a full unsaved game. */
  }
};

export default function BlockyBlasty({ locale = "ko" }: { locale?: Locale }) {
  const t = BB_COPY[locale],
    portal = useArcadePortal({ locale }),
    { copied, shareText } = useClipboardShare();
  const [failureCount, setFailureCount] = useState(0);
  const [journeyOpen, setJourneyOpen] = useState(false);
  const startedAt = useRef(0);
  const [invalidMove, setInvalidMove] = useState(false);
  const [state, setState] = useState(() => createBB(1)),
    ref = useRef(state);
  ref.current = state;
  const [phase, setPhase] = useState<
      "title" | "countdown" | "play" | "paused" | "celebrate" | "result"
    >("title"),
    phaseRef = useRef(phase);
  phaseRef.current = phase;
  const [mode, setMode] = useState<BBMode>("free"),
    [day, setDay] = useState(""),
    dayRef = useRef(day);
  dayRef.current = day;
  const [rival, setRival] = useState<Rival | null>(null),
    rivalRef = useRef(rival);
  rivalRef.current = rival;
  const [best, setBest] = useState(0),
    [muted, setMuted] = useState(false),
    [vibration, setVibration] = useState(true),
    [canVibrate, setCanVibrate] = useState(false);
  const [boardDay, setBoardDay] = useState("");
  const [entries, setEntries] = useState<BBPublicEntry[]>([]),
    [boardStatus, setBoardStatus] = useState<"loading" | "ready" | "offline">(
      "loading",
    ),
    [notice, setNotice] = useState("");
  const [name, setName] = useState(""),
    [posting, setPosting] = useState(false),
    [posted, setPosted] = useState(false),
    [saved, setSaved] = useState<Save | null>(null),
    [incoming, setIncoming] = useState<BBChallenge | null>(null),
    [count, setCount] = useState(3),
    [manualShare, setManualShare] = useState("");
  const finishTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const audio = useRef<CuePlayer<CoreCue> | null>(null),
    haptics = useRef<Haptics | null>(null),
    countdown = useRef<ReturnType<typeof setInterval> | null>(null);
  const refresh = useCallback(async () => {
    try {
      const response = await fetch(
        `/api/blocky-blasty?day=${bbDay(new Date())}`,
        { signal: AbortSignal.timeout(8000) },
      );
      const data = await response.json();
      if (!response.ok || !data.ok || !Array.isArray(data.entries))
        throw new Error();
      const checked: BBPublicEntry[] = data.entries.filter(
        (e: BBPublicEntry) =>
          typeof e.name === "string" &&
          typeof e.tag === "string" &&
          bbReplay(bbSeed(data.day), "daily", e.moves)?.score === e.score,
      );
      setBoardDay(data.day);
      setEntries(checked);
      setBoardStatus("ready");
    } catch {
      setBoardStatus("offline");
    }
  }, []);
  useEffect(() => {
    setDay(bbDay(new Date()));
    setBest(getBest("blocky-blasty:free")?.value ?? 0);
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
    try {
      const raw = JSON.parse(stored(ACTIVE) ?? "null") as Save | null;
      if (
        raw?.version === 1 &&
        ["free", "daily", "duel"].includes(raw.mode) &&
        bbValidDay(raw.day)
      ) {
        const s = bbReplay(raw.seed, raw.mode, raw.moves);
        if (s && !s.over && s.moves.length) setSaved(raw);
      }
    } catch {
      /* A corrupt save never blocks a new game. */
    }
    void refresh();
    const unpause = subscribeAutoPause(document, window, () => {
      setPhase((p) => (p === "play" || p === "countdown" ? "paused" : p));
    });
    return () => {
      unpause();
      audio.current?.close();
      if (countdown.current) clearInterval(countdown.current);
      if (finishTimer.current) clearTimeout(finishTimer.current);
    };
  }, [refresh]);
  useEffect(() => {
    if (phase !== "title") return;
    // 2027-01-03: same-document challenge links update the title without interrupting an active run.
    const readChallenge = () => {
      if (phaseRef.current !== "title") return;
      try {
        const hash = location.hash.slice(1);
        const challenge =
          hash.length > 0 && hash.length < 16000
            ? bbChallenge(JSON.parse(decodeURIComponent(hash)))
            : null;
        setIncoming(challenge);
        if (challenge) setMode("duel");
      } catch {
        setIncoming(null);
      }
    };
    readChallenge();
    window.addEventListener("hashchange", readChallenge);
    return () => window.removeEventListener("hashchange", readChallenge);
  }, [phase]);
  useEffect(() => {
    // 2027-01-02 studio integration: expose actual public state, never identity or storage.
    const scope = window as Window & { render_game_to_text?: () => string };
    const previous = scope.render_game_to_text;
    const render = () =>
      JSON.stringify({
        game: "blocky-blasty",
        mode: ref.current.mode,
        phase: phaseRef.current,
        seed: ref.current.seed,
        score: ref.current.score,
        lines: ref.current.lines,
        moves: ref.current.moves.length,
        board: ref.current.board,
        over: ref.current.over,
      });
    scope.render_game_to_text = render;
    return () => {
      if (scope.render_game_to_text === render)
        scope.render_game_to_text = previous;
    };
  }, []);
  useEffect(() => {
    if (journeyOpen) return;
    function key(e: KeyboardEvent) {
      if ((e.target as HTMLElement).matches("input,textarea,select")) return;
      if (e.key.toLowerCase() === "p")
        setPhase((p) =>
          p === "play" || p === "countdown"
            ? "paused"
            : p === "paused"
              ? "play"
              : p,
        );
      if (e.key.toLowerCase() === "m") toggleMute();
      if (e.key.toLowerCase() === "f") {
        e.preventDefault();
        void portal.togglePortal();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  useEffect(() => {
    if (phase !== "paused" && phase !== "result") return;
    const overlay =
      portal.containerRef.current?.querySelector<HTMLElement>(
        "[data-bb-overlay]",
      );
    const controls = () =>
      Array.from(
        overlay?.querySelectorAll<HTMLElement>("button,input,a[href]") ?? [],
      ).filter((e) => !(e as HTMLButtonElement).disabled);
    controls()[0]?.focus({ preventScroll: true });
    // 2027-01-02 review: nonmodal results keep ranking and manual sharing reachable.
    if (phase !== "paused") return;
    const trap = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const items = controls(),
        first = items[0],
        last = items.at(-1);
      if (!first) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    overlay?.addEventListener("keydown", trap);
    return () => overlay?.removeEventListener("keydown", trap);
  }, [phase, portal.containerRef]);
  function toggleMute() {
    setMuted((v) => {
      audio.current?.setMuted(!v);
      writeMutedPref(MUTED, !v);
      return !v;
    });
  }
  function persist(s: BBState, r: Rival | null, d: string) {
    store(ACTIVE, {
      version: 1,
      seed: s.seed,
      mode: s.mode,
      moves: s.moves,
      day: d,
      rival: r,
    });
  }
  function start(resume = false) {
    if (countdown.current) clearInterval(countdown.current);
    const d = resume && saved ? saved.day : bbDay(new Date());
    let seed = mode === "free" ? newSeed() : bbSeed(d),
      r: Rival | null = null,
      s: BBState;
    if (resume && saved) {
      seed = saved.seed;
      s = bbReplay(seed, saved.mode, saved.moves)!;
      setMode(saved.mode);
      r =
        saved.rival &&
        saved.rival.seed === seed &&
        typeof saved.rival.name === "string" &&
        saved.rival.name.length <= 100 &&
        ["bot", "personal", "shared", "online"].includes(saved.rival.source) &&
        bbReplay(seed, "duel", saved.rival.moves)
          ? saved.rival
          : null;
    } else {
      if (mode === "duel") {
        if (incoming) {
          seed = incoming.seed;
          r = { seed, moves: incoming.moves, name: t.shared, source: "shared" };
        } else if (entries[0] && boardDay === d)
          r = {
            seed,
            moves: entries[0].moves,
            name: `${entries[0].name} #${entries[0].tag}`,
            source: "online",
          };
        else {
          const personal = loadGhostPB<BBMove>(`blocky-blasty:${seed}`);
          const moves = personal?.frames.map((f) => f.pose);
          if (moves?.length && bbReplay(seed, "duel", moves))
            r = { seed, moves, name: t.personal, source: "personal" };
          else
            r = { seed, moves: bbBot(seed).moves, name: t.bot, source: "bot" };
        }
      }
      s = createBB(seed, mode);
    }
    setInvalidMove(false);
    setDay(d);
    dayRef.current = d;
    setRival(r);
    rivalRef.current = r;
    ref.current = s;
    setState(s);
    setPosted(false);
    setNotice("");
    setManualShare("");
    setSaved(null);
    setBest(
      s.mode === "free"
        ? (getBest("blocky-blasty:free")?.value ?? 0)
        : (getBestForConditions("blocky-blasty", {
            seed: String(s.seed),
            difficulty: "duel-60-v1",
            assist: "none",
          })?.value ?? 0),
    );
    startedAt.current = performance.now();
    sendPlayEvent("game_start", { game_id: "blocky-blasty", mode: s.mode });
    recordAchievementEvent("blocky-blasty", "played");
    audio.current?.play("tap");
    persist(s, r, d);
    setPhase("countdown");
    setCount(3);
    let n = 3;
    countdown.current = setInterval(
      () => {
        n--;
        if (n === 0) {
          clearInterval(countdown.current!);
          countdown.current = null;
          setPhase((p) => (p === "countdown" ? "play" : p));
        } else setCount(n);
      },
      matchMedia("(prefers-reduced-motion: reduce)").matches ? 50 : 220,
    );
    void portal.enterPortal();
  }
  const place = useCallback((move: BBMove) => {
    if (phaseRef.current !== "play") return null;
    const result = bbPlace(ref.current, move);
    if (!result) {
      setInvalidMove(true);
      setFailureCount((count) => count + 1);
      audio.current?.play("fail");
      haptics.current?.fire("fail");
      return null;
    }
    setInvalidMove(false);
    const s = result.state;
    ref.current = s;
    setState(s);
    persist(s, rivalRef.current, dayRef.current);
    audio.current?.play(
      result.lines ? (s.combo > 1 ? "combo" : "success") : "place",
      { step: s.combo },
    );
    haptics.current?.fire(result.lines ? "success" : "place");
    if (s.over) {
      // 2027-01-02: finish the final particles before the result overlay covers the board.
      setPhase("celebrate");
      phaseRef.current = "celebrate";
      finishTimer.current = setTimeout(
        () => {
          setPhase("result");
          phaseRef.current = "result";
        },
        matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 600,
      );
      const conditional = recordBestForConditions(
        "blocky-blasty",
        s.score,
        "score",
        {
          seed: String(s.seed),
          difficulty: s.mode === "free" ? "free-v1" : "duel-60-v1",
          assist: "none",
        },
      );
      setBest(
        s.mode === "free"
          ? recordBest("blocky-blasty:free", s.score, "score").value
          : conditional.value,
      );
      const ghost = rivalRef.current;
      const other = ghost ? bbReplay(ghost.seed, "duel", ghost.moves) : null;
      if (other)
        recordResult(
          "blocky-blasty",
          s.score > other.score ? "w" : s.score === other.score ? "d" : "l",
        );
      if (s.mode !== "free") {
        recordGhostPB(
          createGhostEnvelope({
            game: `blocky-blasty:${s.seed}`,
            seed: s.seed,
            score: s.score,
            durationMs: s.moves.length,
            sampleIntervalTicks: 1,
            frames: s.moves.map((pose, tick) => ({ pose, tick })),
          }),
        );
        if (s.seed === bbSeed(dayRef.current) && s.lines > 0)
          recordDailyWin(
            "blocky-blasty",
            dayRef.current,
            previousDayKey(dayRef.current),
          );
      }
      // Arcade Pass shares a local calendar with other games; ranked runs stay KST.
      const date = todayKey();
      const pass = processMatchCompletion(loadArcadePassProgress(date), {
        gameSlug: "blocky-blasty",
        progressValue: s.score,
        won: !!other && s.score > other.score,
        today: date,
        previousDay: previousDayKey(date),
      });
      saveArcadePassProgress(pass.updatedProgress);
      sendPlayEvent("game_end", {
        game_id: "blocky-blasty",
        mode: s.mode,
        score: s.score,
        result: other
          ? s.score > other.score
            ? "win"
            : s.score === other.score
              ? "draw"
              : "loss"
          : "finished",
        duration_ms: Math.round(performance.now() - startedAt.current),
        moves: s.moves.length,
      });
      audio.current?.play(other && s.score < other.score ? "lose" : "win");
    }
    return result;
  }, []);
  async function submit() {
    const nick = checkNickname(name);
    if (!nick.ok) {
      setNotice(t.invalid);
      return;
    }
    setPosting(true);
    setNotice("");
    try {
      let pid = stored("oiyo:blocky-blasty:pid:v1");
      if (!pid || !/^[a-f0-9]{16}$/.test(pid)) {
        pid = Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) =>
          n.toString(16).padStart(2, "0"),
        ).join("");
        try {
          localStorage.setItem("oiyo:blocky-blasty:pid:v1", pid);
        } catch {}
      }
      const response = await fetch("/api/blocky-blasty", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ day, name: nick.name, pid, moves: state.moves }),
        signal: AbortSignal.timeout(10000),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error();
      setPosted(true);
      setNotice(`${t.sent}${data.rank ? ` · #${data.rank}` : ""}`);
      void refresh();
    } catch {
      setNotice(t.failed);
    } finally {
      setPosting(false);
    }
  }
  async function share() {
    sendPlayEvent("share_click", {
      game_id: "blocky-blasty",
      mode: state.mode,
    });
    const challenge: BBChallenge = {
      version: 1,
      seed: state.seed,
      moves: state.moves.slice(0, BB.duelMoves),
    };
    const url = `${location.origin}/${locale}/blocky-blasty/#${encodeURIComponent(JSON.stringify(challenge))}`;
    if (!(await shareText(url))) setManualShare(url);
  }
  const ghostState = rival
    ? bbReplay(rival.seed, "duel", rival.moves.slice(0, state.moves.length))
    : null;
  const ghostFinal = rival ? bbReplay(rival.seed, "duel", rival.moves) : null;
  const resultTitle = ghostFinal
    ? state.score > ghostFinal.score
      ? t.won
      : state.score < ghostFinal.score
        ? t.lost
        : t.tie
    : t.finished;
  const canPost =
    phase === "result" &&
    state.mode !== "free" &&
    state.seed === bbSeed(day) &&
    [bbDay(new Date()), bbDay(new Date(Date.now() - 86400000))].includes(day);
  const preview =
    phase === "title"
      ? (() => {
          const s = createBB(83);
          for (let i = 0; i < 64; i++)
            if (
              [
                0, 1, 7, 8, 9, 15, 17, 18, 23, 26, 27, 30, 33, 40, 47, 48, 49,
                54, 55, 56, 57, 62, 63,
              ].includes(i)
            )
              s.board[i] = 1 + (i % 5);
          return s;
        })()
      : state;
  if (journeyOpen)
    return (
      <Suspense fallback={<p role="status">{t.loading}</p>}>
        <Journey
          locale={locale}
          onExit={() => {
            setJourneyOpen(false);
            const mute = readMutedPref(MUTED);
            setMuted(mute);
            audio.current?.setMuted(mute);
            const vibrate = readHapticsEnabled();
            setVibration(vibrate);
            haptics.current?.setEnabled(vibrate);
          }}
        />
      </Suspense>
    );
  return (
    <section
      ref={portal.containerRef}
      data-bb-game
      data-immersive={portal.isImmersive}
      data-phase={phase}
      className="relative mx-auto w-full max-w-xl px-3 py-4 text-foreground"
    >
      <p className="sr-only" role="status" aria-live="polite">
        {invalidMove
          ? t.invalidMove
          : `${t.moves} ${state.moves.length} · ${t.score} ${state.score} · ${t.lines} ${state.lines}`}
      </p>
      <header className="flex items-center justify-between gap-2 border-b border-border pb-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-xs font-bold tracking-widest text-muted-foreground">
            {phase !== "title" && (
              <BlockyBlastyActor
                moves={state.moves.length}
                lines={state.lines}
                failures={failureCount}
                paused={phase === "paused"}
              />
            )}
            <span className="truncate">OIYO · BLOCKY BLASTY</span>
          </p>
          <h2 className="text-2xl font-bold">{t.name}</h2>
        </div>
        <div className="flex shrink-0 gap-1">
          {phase === "play" && (
            <Button
              variant="ghost"
              size="icon"
              aria-label={t.pause}
              onClick={() => setPhase("paused")}
            >
              <Pause />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            aria-label={t.sound}
            aria-pressed={!muted}
            onClick={toggleMute}
          >
            {muted ? <VolumeX /> : <Volume2 />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={portal.isImmersive ? t.exit : t.full}
            onClick={() => void portal.togglePortal()}
          >
            {portal.isImmersive ? <Minimize2 /> : <Maximize2 />}
          </Button>
        </div>
      </header>
      {phase === "title" ? (
        <div className="py-4">
          <p className="text-lg font-medium">{t.lead}</p>
          <p className="mt-1 text-sm text-muted-foreground">{t.subtitle}</p>
          <fieldset className="mt-4 grid grid-cols-3 gap-2">
            <legend className="sr-only">{t.choose}</legend>
            {(["free", "daily", "duel"] as const).map((m) => (
              <label
                key={m}
                className="relative flex min-h-14 cursor-pointer flex-col items-center justify-center gap-1 border-b-2 border-border text-center text-sm has-checked:border-primary has-checked:text-primary"
              >
                <input
                  type="radio"
                  name="bb-mode"
                  value={m}
                  checked={mode === m}
                  onChange={() => setMode(m)}
                  className="absolute inset-0 size-full cursor-pointer opacity-0"
                />
                {m === "duel" ? (
                  <Ghost className="size-4" />
                ) : m === "daily" ? (
                  <Trophy className="size-4" />
                ) : (
                  <Hand className="size-4" />
                )}
                <span>
                  {m === "free" ? t.free : m === "daily" ? t.daily : t.ghost}
                </span>
              </label>
            ))}
          </fieldset>
          <p className="mt-3 min-h-10 text-center text-sm text-muted-foreground">
            {mode === "free"
              ? t.practice
              : mode === "daily"
                ? t.dailyNote
                : t.ghostNote}
          </p>
          <Button className="mt-2 min-h-12 w-full" onClick={() => start()}>
            <Play />
            {t.start}
          </Button>
          <Button
            variant="outline"
            className="mt-2 min-h-12 w-full"
            onClick={() => setJourneyOpen(true)}
          >
            {BBJ_COPY[locale].entry}
          </Button>
          <a
            href={`/${locale}/blocky-blasty-play/${incoming ? `#${encodeURIComponent(JSON.stringify(incoming))}` : ""}`}
            className="mt-2 flex min-h-11 items-center justify-center text-sm underline"
          >
            {t.full}
          </a>
          {saved && (
            <button
              type="button"
              className="mt-2 min-h-11 w-full text-sm underline"
              onClick={() => start(true)}
            >
              {t.restored} · {t.resume}
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2 border-b border-border py-3 text-center">
          <div>
            <p className="text-xs text-muted-foreground">{t.score}</p>
            <p className="text-3xl font-bold tabular-nums" data-bb-score>
              {state.score.toLocaleString(locale)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t.best}</p>
            <p className="text-3xl font-bold tabular-nums">
              {Math.max(state.score, best).toLocaleString(locale)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">{t.moves}</p>
            <p className="text-3xl font-bold tabular-nums">
              {state.moves.length}
              {state.mode !== "free" && <span className="text-sm">/60</span>}
            </p>
          </div>
        </div>
      )}
      {rival && phase !== "title" && (
        <div className="border-b border-border py-2 text-sm" aria-live="polite">
          <div className="flex justify-between gap-2">
            <span>{rival.name}</span>
            <strong>{ghostState?.score ?? 0}</strong>
          </div>
          <p className="text-xs text-muted-foreground">
            {t[rival.source]} · {t.delta}{" "}
            {state.score - (ghostState?.score ?? 0) > 0 ? "+" : ""}
            {state.score - (ghostState?.score ?? 0)}
          </p>
        </div>
      )}
      <div className="relative" data-bb-play-area>
        {phase === "title" ? (
          <img
            src="/assets/sprites/blocky-blasty/keyart-phone-v3.webp"
            srcSet="/assets/sprites/blocky-blasty/keyart-phone-v3.webp 800w, /assets/sprites/blocky-blasty/keyart.webp 1200w"
            sizes="(max-width: 600px) 100vw, 576px"
            fetchPriority="high"
            alt=""
            width="1200"
            height="630"
            decoding="async"
            className="w-full rounded-xl"
          />
        ) : (
          <BlockyBlastyCanvas
            state={preview}
            active={phase === "play" || phase === "celebrate"}
            onMove={place}
            label={t.canvas}
            loading={t.loading}
            error={t.loadError}
            retry={t.retry}
            locale={locale}
          />
        )}
        {phase === "countdown" && (
          <div data-bb-overlay role="status">
            <strong className="text-6xl">{count}</strong>
          </div>
        )}
        {phase === "paused" && (
          <div
            data-bb-overlay
            role="dialog"
            aria-modal="true"
            aria-label={t.pause}
          >
            <h2 className="text-2xl font-bold">{t.pause}</h2>
            <Button
              className="min-h-12 w-full max-w-xs"
              onClick={() => setPhase("play")}
            >
              {t.resume}
            </Button>
            <Button
              variant="outline"
              className="min-h-11 w-full max-w-xs"
              onClick={() => start()}
            >
              {t.retry}
            </Button>
            <button
              type="button"
              className="min-h-11 underline"
              onClick={() => {
                setPhase("title");
                void portal.exitPortal();
              }}
            >
              <ArrowLeft className="inline size-4" />
              {t.menu}
            </button>
            {canVibrate && (
              <label className="flex min-h-11 items-center gap-3">
                <input
                  type="checkbox"
                  checked={vibration}
                  onChange={(e) => {
                    setVibration(e.target.checked);
                    haptics.current?.setEnabled(e.target.checked);
                    writeHapticsEnabled(e.target.checked);
                  }}
                />
                {t.haptics}
              </label>
            )}
          </div>
        )}
        {phase === "result" && (
          <div data-bb-overlay role="region" aria-label={t.result}>
            <Trophy className="size-9 text-primary" />
            <h2 className="text-2xl font-bold">{resultTitle}</h2>
            <strong className="text-5xl tabular-nums">
              {state.score.toLocaleString(locale)}
            </strong>
            <p className="text-sm">
              {t.lines}: {state.lines} · {t.moves}: {state.moves.length}
            </p>
            <Button
              className="min-h-12 w-full max-w-xs"
              onClick={() => {
                startedAt.current = performance.now();
                setMode("free");
                setIncoming(null);
                setBest(getBest("blocky-blasty:free")?.value ?? 0);
                setDay(bbDay(new Date()));
                const s = createBB(newSeed(), "free");
                ref.current = s;
                setState(s);
                setRival(null);
                rivalRef.current = null;
                setPhase("play");
                setPosted(false);
                setNotice("");
                setManualShare("");
                setInvalidMove(false);
                const newDay = bbDay(new Date());
                dayRef.current = newDay;
                recordAchievementEvent("blocky-blasty", "played");
                sendPlayEvent("retry_click", {
                  game_id: "blocky-blasty",
                  mode: "free",
                });
                persist(s, null, newDay);
              }}
            >
              {t.retry}
            </Button>
            <button
              type="button"
              className="min-h-11 underline"
              onClick={() => void share()}
            >
              <Share2 className="mr-2 inline size-4" />
              {copied ? t.copied : t.share}
            </button>
            <button
              type="button"
              className="min-h-11 underline"
              onClick={() => {
                setPhase("title");
                void portal.exitPortal();
              }}
            >
              {t.menu}
            </button>
            <button
              type="button"
              className="min-h-11 underline"
              onClick={() =>
                void saveBBScoreCard(
                  locale,
                  state.score,
                  state.lines,
                  String(state.seed),
                )
              }
            >
              {BBJ_COPY[locale].card}
            </button>
            <p className="text-xs text-muted-foreground">{t.shareNote}</p>
          </div>
        )}
      </div>
      <p
        className="text-center text-sm text-muted-foreground"
        aria-live="polite"
      >
        {phase === "play"
          ? `${t.place}${state.combo > 1 ? ` · ×${Math.min(state.combo, 8)}` : ""}`
          : phase === "title"
            ? t.ready
            : t.save}
      </p>
      {manualShare && (
        <label className="mt-3 block text-sm">
          {t.copyFail}
          <input
            readOnly
            value={manualShare}
            className="mt-2 min-h-11 w-full border border-border bg-background px-2 text-foreground"
            onFocus={(e) => e.target.select()}
          />
        </label>
      )}
      {canPost && (
        <div className="mt-4 border-y border-border py-4">
          <label className="block text-sm" htmlFor="bb-name">
            {t.nickname}
          </label>
          <input
            id="bb-name"
            value={name}
            maxLength={12}
            onChange={(e) => setName(e.target.value)}
            className="mt-2 min-h-11 w-full rounded-md border border-input bg-background px-3 text-foreground"
            autoComplete="off"
          />
          <Button
            variant="outline"
            className="mt-2 min-h-11 w-full"
            onClick={() => void submit()}
            disabled={posting || posted}
          >
            {posting ? t.loading : t.send}
          </Button>
        </div>
      )}
      <p role="status" className="mt-2 text-center text-sm">
        {notice}
      </p>
      <details className="mt-4 border-t border-border pt-3">
        <summary className="min-h-11 cursor-pointer text-sm font-bold">
          {t.rank}
        </summary>
        <p className="mb-3 text-xs text-muted-foreground">{t.rankNote}</p>
        {boardStatus === "loading" ? (
          <p>{t.loading}</p>
        ) : boardStatus === "offline" ? (
          <p>{t.offline}</p>
        ) : entries.length === 0 ? (
          <p>{t.empty}</p>
        ) : (
          <ol>
            {entries.map((e, i) => (
              <li
                key={e.tag + e.at}
                className="flex justify-between gap-2 border-t border-border py-2 text-sm"
              >
                <span>
                  #{i + 1} {e.name}{" "}
                  <span className="text-muted-foreground">#{e.tag}</span>
                </span>
                <strong>{e.score.toLocaleString(locale)}</strong>
              </li>
            ))}
          </ol>
        )}
        {boardStatus !== "loading" && (
          <button
            type="button"
            className="min-h-11 text-sm underline"
            onClick={() => void refresh()}
          >
            {t.today} · {t.rank}
          </button>
        )}
      </details>
      <details className="mt-2 border-t border-border pt-3">
        <summary className="min-h-11 cursor-pointer text-sm font-bold">
          {t.rules}
        </summary>
        <p className="text-sm leading-relaxed">{t.help}</p>
        <p className="mt-2 text-xs text-muted-foreground">{t.keyboard}</p>
      </details>
      <p className="mt-4 text-center text-xs text-muted-foreground">
        {t.seed} {state.seed} · {t.day} {day} · {t.save}
      </p>
    </section>
  );
}
