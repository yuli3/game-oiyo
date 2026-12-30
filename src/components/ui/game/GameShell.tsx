import React, { useEffect, useRef, useState } from "react";
import {
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX,
  Pause,
  Play,
  RotateCcw,
  Share2,
  ArrowLeft,
  Camera,
  Swords,
  Music,
  QrCode,
  X,
  Award,
  Trophy,
  Eye,
  HelpCircle,
} from "lucide-react";
import {
  getColorblindMode,
  setColorblindMode,
  type ColorblindMode,
} from "../../../lib/games/accessibility";
import type { FlowPhase } from "../../../lib/games/game-flow";
import type { SoundPresetName } from "../../../lib/games/game-audio";
import { translateEnglishText } from "../../../lib/games/game-text";
import { GAME_SHELL_TEXT } from "../../../lib/games/text/game-shell";
import { generateChallengeQrSvg } from "../../../lib/games/challenge-qr";
import { shareCardSavedLabel } from "../../../lib/games/share-labels";
import { ArcadePassModal } from "./ArcadePassModal";
import { ArcadeTrophyModal } from "./ArcadeTrophyModal";
import {
  loadArcadePassProgress,
  calculateArcadeLevel,
  processMatchCompletion,
  getEquippedTitleData,
} from "../../../lib/games/arcade-pass";
import { todayKey, previousDayKey } from "../../../lib/games/daily";
import { getGlobalBgmController, type BgmTrack, BGM_TRACK_STORAGE_KEY, BGM_VOLUME_STORAGE_KEY } from "../../../lib/games/bgm";

export interface GameShellProps {
  title: string;
  subtitle?: string;
  keyart?: string;
  phase: FlowPhase;
  score?: number | string;
  best?: number | string;
  muted: boolean;
  onToggleMute: () => void;
  soundTheme?: SoundPresetName;
  onSelectSoundTheme?: (theme: SoundPresetName) => void;
  showArcadePassButton?: boolean;
  gameSlug?: string;
  locale?: string;
  isImmersive: boolean;
  onTogglePortal: () => void;
  containerRef?: React.RefObject<HTMLDivElement | null>;
  portalLabels?: {
    enter: string;
    exit: string;
    mute: string;
    unmute: string;
  };
  onStart: () => void;
  onResume?: () => void;
  onPause?: () => void;
  onRetry?: () => void;
  onExit?: () => void;
  countdownValue?: number;
  resultTitle?: string;
  resultSubtitle?: string;
  resultStats?: Array<{ label: string; value: string | number }>;
  /** Extra content on the result card above the buttons, such as a stage clear line and next-stage button. */
  resultExtra?: React.ReactNode;
  onShare?: () => void;
  shareCopied?: boolean;
  onShareCard?: () => void;
  shareCardCopied?: boolean;
  /** True for a moment after the card was saved as a PNG because the clipboard refused it. */
  shareCardSaved?: boolean;
  challengeUrl?: string;
  challengeInfo?: {
    challengerScore: number;
    outcome: "win" | "lose" | "tie" | "solo";
    diff?: number;
  };
  controlsHint?: string;
  /** Text games own A–Z; keep shell letter shortcuts out of their input. W1, 2026-12-30. */
  letterShortcuts?: boolean;
  extraHeaderActions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export const GameShell: React.FC<GameShellProps> = ({
  title,
  subtitle,
  keyart,
  phase,
  score,
  best,
  muted,
  onToggleMute,
  soundTheme = "core",
  onSelectSoundTheme,
  isImmersive,
  onTogglePortal,
  containerRef,
  portalLabels: portalLabelsProp,
  onStart,
  onResume,
  onPause,
  onRetry,
  onExit,
  countdownValue = 3,
  resultTitle,
  resultSubtitle,
  resultStats,
  resultExtra,
  onShare,
  shareCopied = false,
  onShareCard,
  shareCardCopied = false,
  shareCardSaved = false,
  challengeUrl,
  challengeInfo,
  controlsHint,
  letterShortcuts = true,
  showArcadePassButton = true,
  gameSlug,
  locale = "ko",
  extraHeaderActions,
  children,
  className = "",
}) => {
  const g = (source: string, ...args: Array<string | number>) => translateEnglishText(GAME_SHELL_TEXT, locale, source, ...args);
  const portalLabels = portalLabelsProp ?? {
    enter: g("Full screen"),
    exit: g("Exit"),
    mute: g("Mute"),
    unmute: g("Sound on"),
  };
  const innerRef = useRef<HTMLDivElement>(null);
  const targetRef = containerRef ?? innerRef;
  const [showSoundMenu, setShowSoundMenu] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [masterVolume, setMasterVolume] = useState<number>(() => {
    try {
      if (typeof window !== "undefined") {
        const val = localStorage.getItem("oiyo_master_volume");
        if (val !== null) {
          const parsed = parseInt(val, 10);
          if (!isNaN(parsed) && parsed >= 0 && parsed <= 100) return parsed;
        }
      }
    } catch {}
    return 100;
  });
  const [showQrModal, setShowQrModal] = useState(false);
  const [showArcadePass, setShowArcadePass] = useState(false);
  const [showTrophyModal, setShowTrophyModal] = useState(false);
  const [missionToast, setMissionToast] = useState<{ title: string; xp: number } | null>(null);
  const [liveOpsBanner, setLiveOpsBanner] = useState<{
    streakBonusXp: number;
    currentStreak: number;
    levelUp: boolean;
    newLevel: number;
    newTier: string;
    unlockedTitle: { badge: string; name: string } | null;
  } | null>(null);
  const [colorblind, setColorblind] = useState<ColorblindMode>(getColorblindMode);
  // Server and first client render must match (React #418): start from the
  // signed-out defaults; the pass HUD effect below loads saved progress after mount.
  const [playerTitle, setPlayerTitle] = useState(() => getEquippedTitleData(null, locale));
  const [playerLevel, setPlayerLevel] = useState(() => calculateArcadeLevel(0).level);
  const [playerStreak, setPlayerStreak] = useState(0);

  const [isZenActive, setIsZenActive] = useState(false);
  const idleTimerRef = useRef<number>(0);

  useEffect(() => {
    const resetIdle = () => {
      idleTimerRef.current = 0;
      if (isZenActive) setIsZenActive(false);
    };

    const interval = setInterval(() => {
      idleTimerRef.current += 1;
      if (idleTimerRef.current >= 60 && phase !== 'play' && phase !== 'countdown') {
        setIsZenActive(true);
      }
    }, 1000);

    window.addEventListener('pointermove', resetIdle);
    window.addEventListener('keydown', resetIdle);
    window.addEventListener('touchstart', resetIdle);

    return () => {
      clearInterval(interval);
      window.removeEventListener('pointermove', resetIdle);
      window.removeEventListener('keydown', resetIdle);
      window.removeEventListener('touchstart', resetIdle);
    };
  }, [phase, isZenActive]);

  const [isOfflineReady, setIsOfflineReady] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const checkSw = () => {
      if ('serviceWorker' in navigator) {
        setIsOfflineReady(Boolean(navigator.serviceWorker.controller));
      }
    };
    checkSw();
    navigator.serviceWorker?.addEventListener('controllerchange', checkSw);
    return () => {
      navigator.serviceWorker?.removeEventListener('controllerchange', checkSw);
    };
  }, []);

  useEffect(() => {
    const syncPassHud = () => {
      const p = loadArcadePassProgress(todayKey());
      setPlayerTitle(getEquippedTitleData(p, locale));
      setPlayerLevel(calculateArcadeLevel(p.xp).level);
      setPlayerStreak(p.streakCount ?? 0);
    };
    syncPassHud();
    window.addEventListener("oiyo:title-changed", syncPassHud);
    window.addEventListener("oiyo:arcade-pass-updated", syncPassHud);
    return () => {
      window.removeEventListener("oiyo:title-changed", syncPassHud);
      window.removeEventListener("oiyo:arcade-pass-updated", syncPassHud);
    };
  }, [locale]);

  const [bgmTrack, setBgmTrack] = useState<BgmTrack>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem(BGM_TRACK_STORAGE_KEY) as BgmTrack | null;
        if (saved && (saved === "zen" || saved === "arcade" || saved === "cosmic")) return saved;
      } catch {}
    }
    return "zen";
  });

  const [bgmVolume, setBgmVolume] = useState<number>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem(BGM_VOLUME_STORAGE_KEY);
        if (saved !== null) {
          const parsed = parseFloat(saved);
          if (!isNaN(parsed) && parsed >= 0 && parsed <= 1) return Math.round(parsed * 100);
        }
      } catch {}
    }
    return 35;
  });

  const handleBgmVolumeChange = (newPercent: number) => {
    setBgmVolume(newPercent);
    const controller = getGlobalBgmController();
    controller.setVolume(newPercent / 100);
  };

  const handleBgmTrackChange = (track: BgmTrack) => {
    setBgmTrack(track);
    const controller = getGlobalBgmController();
    controller.setTrack(track);
    if (!muted && !controller.isPlaying) {
      controller.start(track);
    }
  };

  // Auto-progress Arcade Pass Daily Missions, Daily Streak & Match XP on result phase
  useEffect(() => {
    if (phase !== "result") return;
    const targetSlug = gameSlug || challengeUrl?.match(/\/games\/([^?]+)/)?.[1] || "arcade";

    const numScore =
      typeof score === "number"
        ? score
        : typeof score === "string"
        ? parseInt(score.replace(/,/g, ""), 10)
        : 1;

    const today = todayKey();
    const prevDay = previousDayKey(today);
    const currentProgress = loadArcadePassProgress(today);

    const completion = processMatchCompletion(currentProgress, {
      gameSlug: targetSlug,
      progressValue: Number.isFinite(numScore) && numScore > 0 ? numScore : 1,
      won: challengeInfo?.outcome === "win",
      today,
      previousDay: prevDay,
    });

    setPlayerLevel(completion.newLevel);
    setPlayerStreak(completion.currentStreak);
    setPlayerTitle(getEquippedTitleData(completion.updatedProgress, locale));

    const newlyCompleted = completion.completedMissions[0];
    if (newlyCompleted) {
      const loc = locale in newlyCompleted.title ? locale : "ko";
      setMissionToast({
        title: newlyCompleted.title[loc] ?? newlyCompleted.title.ko ?? g("Daily mission"),
        xp: newlyCompleted.xpReward,
      });
    }

    const firstUnlocked = completion.newlyUnlockedTitles[0];
    if (completion.streakCheckedInToday || completion.levelUp || firstUnlocked) {
      setLiveOpsBanner({
        streakBonusXp: completion.streakCheckedInToday ? completion.streakBonusXp : 0,
        currentStreak: completion.currentStreak,
        levelUp: completion.levelUp,
        newLevel: completion.newLevel,
        newTier: completion.newTier,
        unlockedTitle: firstUnlocked
          ? {
              badge: firstUnlocked.badge,
              name: firstUnlocked.name[locale] ?? firstUnlocked.name.en ?? firstUnlocked.name.ko,
            }
          : null,
      });
    }
  }, [phase, gameSlug, challengeUrl, score, locale, challengeInfo?.outcome]);

  // Keyboard navigation for Pause/Mute/Fullscreen
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (target?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]')) return;
      // Menus and dialogs own their input; shell shortcuts must not act behind them. 2026-12-30.
      const dialog = targetRef.current?.querySelector('[role="dialog"][aria-modal="true"]');
      if (e.key !== "Escape" && (showSoundMenu || showShortcuts || dialog)) return;
      if (e.key === "Escape" && dialog && !showShortcuts) return;
      if ((e.key === "Enter" || e.key === " ") && target?.closest('button, a[href], [role="button"]')) return;

      if (e.key === "?" || (e.shiftKey && e.key === "/")) {
        e.preventDefault();
        setShowShortcuts((prev) => !prev);
      } else if (e.key === "Escape") {
        if (showShortcuts) {
          e.preventDefault();
          setShowShortcuts(false);
          return;
        }
        if (showSoundMenu) {
          e.preventDefault();
          setShowSoundMenu(false);
          return;
        }
        if (phase === "play" && onPause) {
          e.preventDefault();
          onPause();
        } else if (phase === "paused" && onResume) {
          e.preventDefault();
          onResume();
        }
      } else if (e.key === "f" || e.key === "F") {
        if (!letterShortcuts) return;
        e.preventDefault();
        onTogglePortal();
      } else if (e.key === "m" || e.key === "M") {
        if (!letterShortcuts) return;
        e.preventDefault();
        onToggleMute();
      } else if (e.key === "p" || e.key === "P") {
        if (!letterShortcuts) return;
        if (phase === "play" && onPause) {
          e.preventDefault();
          onPause();
        } else if (phase === "paused" && onResume) {
          e.preventDefault();
          onResume();
        }
      } else if (e.key === "Enter" || e.key === " ") {
        if (phase === "title") {
          e.preventDefault();
          onStart();
        } else if (phase === "result" && onRetry) {
          e.preventDefault();
          onRetry();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [phase, onStart, onResume, onPause, onRetry, onToggleMute, onTogglePortal, letterShortcuts, showShortcuts, showSoundMenu, targetRef]);

  return (
    <div
      ref={targetRef}
      data-game-surface
      data-game-keyboard-blocked={showSoundMenu || showShortcuts || showQrModal || showArcadePass || showTrophyModal || undefined}
      className={
        isImmersive
          ? "fixed inset-0 z-50 flex h-dvh w-screen flex-col overflow-hidden bg-background p-3 sm:p-5 select-none touch-none"
          : `relative mx-auto my-0 sm:my-6 w-full max-w-5xl sm:max-w-6xl h-full min-h-145 sm:min-h-165 max-h-220 flex flex-col rounded-none sm:rounded-3xl border-x-0 sm:border border-border bg-card p-0 sm:p-5 shadow-xl ${className}`
      }
    >
      {/* ── Top Header Bar ── */}
      <div className="mb-2 sm:mb-3 flex flex-wrap items-center justify-between gap-2 shrink-0 px-3 sm:px-0 pt-2 sm:pt-0">
        <div className="flex items-center gap-2">
          {onExit && phase !== "title" && (
            <button
              type="button"
              onClick={onExit}
              className="flex min-h-11 items-center gap-1 rounded-xl border border-border bg-muted/60 px-3 py-2 text-xs font-bold text-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary"
              aria-label={g("Back to title")}
            >
              <ArrowLeft className="size-4" />
              <span className="hidden sm:inline">Title</span>
            </button>
          )}

          <div>
            <h3 className="text-lg font-black tracking-tight text-foreground sm:text-xl">{title}</h3>
            {subtitle && (
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                {subtitle}
              </p>
            )}
            {isOfflineReady && (
              <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary mt-1">
                🔒 {g("Works offline")}
              </span>
            )}
          </div>
        </div>

        {/* HUD Controls */}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {extraHeaderActions}

          {score !== undefined && (
            <div className="rounded-xl border border-border bg-muted/50 px-3 py-1 text-center">
              <span className="block text-xs font-black uppercase text-muted-foreground">SCORE</span>
              <span className="font-mono text-sm font-black text-primary">{score}</span>
            </div>
          )}

          {best !== undefined && (
            <div className="rounded-xl border border-border bg-muted/50 px-3 py-1 text-center">
              <span className="block text-xs font-black uppercase text-muted-foreground">BEST</span>
              <span className="font-mono text-sm font-black text-chart-2">{best}</span>
            </div>
          )}

          {phase === "play" && onPause && (
            <button
              type="button"
              onClick={onPause}
              className="flex min-h-11 items-center gap-1 rounded-xl border border-border bg-muted px-3 py-2 text-xs font-bold text-foreground hover:bg-muted/80 focus-visible:ring-2 focus-visible:ring-primary"
              aria-label={g("Pause (P)")}
              title={g("Pause (P)")}
            >
              <Pause className="size-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowShortcuts((v) => !v)}
            aria-label={g("Keyboard shortcuts (?)")}
            title={g("Keyboard shortcuts (?)")}
            className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-border bg-muted p-2 text-xs font-bold text-muted-foreground hover:bg-muted/80 focus-visible:ring-2 focus-visible:ring-primary"
          >
            <HelpCircle className="size-4" />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowSoundMenu((v) => !v)}
              aria-expanded={showSoundMenu}
              aria-label={g("Jukebox and audio")}
              title={g("Jukebox (BGM/volume)")}
              className="flex min-h-11 items-center gap-1 rounded-xl border border-border bg-muted px-2.5 py-2 text-xs font-bold text-muted-foreground hover:bg-muted/80 focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Music className="size-4" />
              <span className="hidden uppercase sm:inline font-mono text-xs">{bgmTrack}</span>
            </button>
            {showSoundMenu && (
              <div className="absolute right-0 top-12 z-50 flex w-56 flex-col gap-2.5 rounded-xl border border-border bg-popover p-3 shadow-xl backdrop-blur-md animate-in fade-in zoom-in-95 text-foreground">
                <div className="flex items-center justify-between border-b border-border pb-1.5">
                  <span className="font-black text-xs">🎵 JUKEBOX</span>
                  <span className="text-xs text-muted-foreground uppercase font-mono font-bold">{bgmTrack}</span>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground font-semibold">{g("Master volume")}</span>
                    <span className="font-mono font-bold text-primary">{masterVolume}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={masterVolume}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setMasterVolume(v);
                      try {
                        localStorage.setItem("oiyo_master_volume", String(v));
                      } catch {}
                    }}
                    className="w-full h-1.5 bg-muted rounded-lg appearance-none cursor-pointer accent-primary"
                    aria-label={g("Adjust master volume")}
                  />
                </div>

                <div className="space-y-1">
                  <span className="text-xs text-muted-foreground block font-semibold">{g("BGM theme")}</span>
                  <div className="grid grid-cols-3 gap-1">
                    {(["zen", "arcade", "cosmic"] as const).map((track) => (
                      <button
                        key={track}
                        type="button"
                        onClick={() => handleBgmTrackChange(track)}
                        className={`py-1.5 px-1 rounded-lg text-xs font-bold capitalize transition-colors text-center ${
                          bgmTrack === track
                            ? "bg-primary text-primary-foreground shadow-xs"
                            : "bg-muted/50 hover:bg-muted text-foreground"
                        }`}
                      >
                        {track}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground font-semibold">{g("BGM volume")}</span>
                    <span className="font-mono font-bold text-primary">{bgmVolume}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={bgmVolume}
                    onChange={(e) => handleBgmVolumeChange(Number(e.target.value))}
                    className="w-full h-1.5 bg-muted rounded-lg appearance-none cursor-pointer accent-primary"
                    aria-label={g("Adjust BGM volume")}
                  />
                </div>

                {onSelectSoundTheme && (
                  <div className="space-y-1 pt-1 border-t border-border">
                    <span className="text-xs text-muted-foreground block font-semibold">{g("Sound effects")}</span>
                    <div className="grid grid-cols-2 gap-1">
                      {(["core", "retro", "zen", "cyber"] as const).map((theme) => (
                        <button
                          key={theme}
                          type="button"
                          onClick={() => {
                            onSelectSoundTheme(theme);
                          }}
                          className={`py-1 px-1.5 rounded-lg text-xs font-bold uppercase transition-colors text-center ${
                            soundTheme === theme
                              ? "bg-primary/20 text-primary border border-primary/40"
                              : "hover:bg-muted text-foreground"
                          }`}
                        >
                          {theme}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-1 pt-1.5 border-t border-border">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground block font-semibold">{g("Accessibility (color vision)")}</span>
                    <Eye className="size-3 text-muted-foreground" />
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {(["none", "deuteranopia", "tritanopia", "high-contrast"] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          setColorblindMode(mode);
                          setColorblind(mode);
                          if (typeof window !== "undefined") {
                            window.dispatchEvent(new CustomEvent("oiyo:colorblind-changed", { detail: mode }));
                          }
                        }}
                        className={`py-1 px-1 rounded-lg text-xs font-bold uppercase transition-colors text-center ${
                          colorblind === mode
                            ? "bg-primary/20 text-primary border border-primary/40"
                            : "hover:bg-muted text-foreground"
                        }`}
                      >
                        {g(mode === "none" ? "Standard" : mode === "deuteranopia" ? "Red-green" : mode === "tritanopia" ? "Blue-yellow" : "High contrast")}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Player Title Badge (Clicking opens Arcade Pass) */}
          <button
            type="button"
            onClick={() => setShowArcadePass(true)}
            aria-label={g("Title: {0}", playerTitle.name)}
            title={g("Equipped title: {0} (open Arcade Pass)", playerTitle.name)}
            className="hidden md:inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border bg-card/60 hover:bg-muted/60 px-2.5 py-1.5 text-xs font-bold text-foreground transition-all active:scale-95 shadow-xs"
          >
            <span className="text-sm">{playerTitle.badge}</span>
            <span className="truncate max-w-28">{playerTitle.name}</span>
          </button>

          {showArcadePassButton && (
            <button
              type="button"
              onClick={() => setShowArcadePass(true)}
              aria-label={g("Arcade Pass")}
              title={g("Arcade Pass")}
              className="flex min-h-11 items-center gap-1 rounded-xl border border-primary/40 bg-primary/10 px-2.5 py-2 text-xs font-black text-primary hover:bg-primary/20 focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Award className="size-4" />
              <span className="hidden sm:inline font-mono text-xs">
                PASS · Lv.{playerLevel}
              </span>
              {playerStreak > 0 && (
                <span className="inline-flex items-center rounded-full bg-warning/20 px-1.5 py-0.5 text-xs font-black text-warning">
                  🔥{playerStreak}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowTrophyModal(true)}
            aria-label={g("Hall of fame")}
            title={g("Hall of fame")}
            className="flex min-h-11 items-center gap-1 rounded-xl border border-warning/40 bg-warning/10 px-2.5 py-2 text-xs font-black text-warning hover:bg-warning/20 focus-visible:ring-2 focus-visible:ring-warning"
          >
            <Trophy className="size-4" />
            <span className="hidden sm:inline font-mono text-xs">TROPHY</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-pressed={muted}
            aria-label={muted ? portalLabels.unmute : portalLabels.mute}
            title={`${muted ? portalLabels.unmute : portalLabels.mute} (M)`}
            className="flex min-h-11 items-center gap-1 rounded-xl border border-border bg-muted px-3 py-2 text-xs font-bold text-muted-foreground hover:bg-muted/80 focus-visible:ring-2 focus-visible:ring-primary"
          >
            {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
          </button>

          <button
            type="button"
            onClick={onTogglePortal}
            aria-pressed={isImmersive}
            aria-label={isImmersive ? portalLabels.exit : portalLabels.enter}
            title={`${isImmersive ? portalLabels.exit : portalLabels.enter} (F)`}
            className="flex min-h-11 items-center gap-1 rounded-xl border border-border bg-muted px-3 py-2 text-xs font-bold text-muted-foreground hover:bg-muted/80 focus-visible:ring-2 focus-visible:ring-primary"
          >
            {isImmersive ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
            <span className="hidden sm:inline">{isImmersive ? portalLabels.exit : portalLabels.enter}</span>
          </button>
        </div>
      </div>

      {/* ── Live Dual Duel Bar ── */}
      {challengeInfo && challengeInfo.challengerScore > 0 && phase === "play" && (
        <div className="flex w-full items-center justify-between gap-3 rounded-xl border border-primary/40 bg-primary/10 px-3.5 py-1 text-xs font-black">
          <div className="flex items-center gap-1.5 text-primary font-mono">
            <span>YOU</span>
            <span className="font-bold">{typeof score === "number" ? score.toLocaleString() : score}</span>
          </div>
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full bg-primary transition-all duration-300 w-(--duel-pct)"
              style={
                {
                  "--duel-pct": `${Math.min(
                    100,
                    Math.round(
                      ((typeof score === "number" ? score : parseFloat(String(score)) || 0) /
                        Math.max(1, challengeInfo.challengerScore)) *
                        100
                    )
                  )}%`,
                } as React.CSSProperties
              }
            />
          </div>
          <div className="flex items-center gap-1.5 text-muted-foreground font-mono">
            <span className="text-xs uppercase tracking-wide">RIVAL</span>
            <span className="font-bold">{challengeInfo.challengerScore.toLocaleString()}</span>
          </div>
        </div>
      )}

      {/* ── Main Viewport Wrapper ── */}
      <div className="relative flex-1 min-h-0 w-full overflow-hidden rounded-none sm:rounded-2xl border-y sm:border border-border/80 bg-background/95">
        {/* In-Game Children (Canvas or UI Grid) */}
        {children}

        {/* ── 1. Title Screen Overlay ── */}
        {phase === "title" && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center p-4 bg-background/90 backdrop-blur-md text-center animate-in fade-in duration-200">
            {keyart && (
              <div className="mb-4 w-full max-w-sm overflow-hidden rounded-2xl border border-border shadow-lg">
                <img src={keyart} alt={title} className="h-40 w-full object-cover sm:h-52" />
              </div>
            )}
            <h2 className="text-2xl sm:text-3xl font-black text-foreground">{title}</h2>
            {subtitle && <p className="mt-1 text-xs sm:text-sm text-muted-foreground max-w-md">{subtitle}</p>}

            <button
              type="button"
              onClick={onStart}
              className="mt-6 min-h-12 w-full max-w-xs rounded-full bg-primary px-8 text-base font-black text-primary-foreground shadow-lg hover:bg-primary/90 active:scale-95 transition-all"
            >
              START GAME
            </button>
            <p className="mt-2 text-xs text-muted-foreground">Press Enter or Space</p>
          </div>
        )}

        {/* ── 2. Countdown Overlay ── */}
        {phase === "countdown" && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-background/60 backdrop-blur-xs select-none pointer-events-none">
            <span className="text-7xl sm:text-8xl font-black tracking-tighter text-primary animate-ping">
              {countdownValue === 0 ? "GO!" : countdownValue}
            </span>
          </div>
        )}

        {/* ── 3. Paused Overlay ── */}
        {phase === "paused" && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center p-6 bg-background/80 backdrop-blur-md animate-in fade-in duration-150">
            <div className="max-w-xs w-full rounded-2xl border border-border bg-card p-6 shadow-2xl text-center space-y-4">
              <h3 className="text-xl font-black text-foreground">PAUSED</h3>
              <div className="space-y-2 pt-2">
                {onResume && (
                  <button
                    type="button"
                    onClick={onResume}
                    className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary text-primary-foreground font-bold text-sm shadow-sm hover:bg-primary/90"
                  >
                    <Play className="size-4" />
                    {g("Resume")}
                  </button>
                )}
                {onRetry && (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-muted/50 text-foreground font-bold text-sm hover:bg-muted"
                  >
                    <RotateCcw className="size-4" />
                    {g("Restart")}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── 4. Result Overlay ── */}
        {phase === "result" && (
          <div className="absolute inset-0 z-30 flex items-center justify-center p-4 sm:p-6 bg-background/85 backdrop-blur-md animate-in zoom-in-95 duration-200">
            <div className="max-w-sm w-full rounded-3xl border border-border bg-card p-6 shadow-2xl text-center space-y-4">
              {keyart && (
                <div className="mx-auto mb-2 overflow-hidden rounded-xl border border-border bg-muted max-w-48">
                  <img src={keyart} alt="" className="h-24 w-full object-cover" />
                </div>
              )}

              <h4 className="text-2xl font-black text-foreground">{resultTitle ?? "ROUND COMPLETE"}</h4>
              {resultSubtitle && <p className="text-xs text-muted-foreground">{resultSubtitle}</p>}

              {/* Equipped Title Badge on Result Card */}
              <div className="flex items-center justify-center gap-1.5 py-0.5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-primary/30 bg-primary/10 text-xs font-bold text-primary shadow-xs">
                  <span>{playerTitle.badge}</span>
                  <span>{playerTitle.name}</span>
                </span>
              </div>

              {missionToast && (
                <div className="rounded-xl border border-primary/40 bg-primary/10 p-2.5 text-center text-xs font-bold text-primary animate-in fade-in slide-in-from-top-2 duration-300">
                  🎯 {g("Daily mission complete! ")}<strong>{missionToast.title}</strong> (+{missionToast.xp} XP)
                </div>
              )}

              {liveOpsBanner && (
                <div className="space-y-1.5">
                  {liveOpsBanner.streakBonusXp > 0 && (
                    <div className="rounded-xl border border-warning/40 bg-warning/10 p-2 text-center text-xs font-black text-warning animate-in fade-in">
                      🔥 {g("Day {0} streak! (+{1} XP)", liveOpsBanner.currentStreak, liveOpsBanner.streakBonusXp)}
                    </div>
                  )}
                  {liveOpsBanner.levelUp && (
                    <div className="rounded-xl border border-chart-2/40 bg-chart-2/10 p-2 text-center text-xs font-black text-chart-2 animate-in fade-in">
                      🆙 {g("Studio level up! Lv.{0} ({1})", liveOpsBanner.newLevel, liveOpsBanner.newTier)}
                    </div>
                  )}
                  {liveOpsBanner.unlockedTitle && (
                    <div className="rounded-xl border border-chart-4/40 bg-chart-4/10 p-2 text-center text-xs font-black text-chart-4 animate-in fade-in">
                      🏅 {g("New title unlocked: ")}{liveOpsBanner.unlockedTitle.badge} {liveOpsBanner.unlockedTitle.name}
                    </div>
                  )}
                </div>
              )}

              {/* Rival Challenge Outcome Banner */}
              {challengeInfo && challengeInfo.outcome !== "solo" && (
                <div
                  className={`rounded-xl border p-2.5 text-center ${
                    challengeInfo.outcome === "win"
                      ? "border-chart-2/40 bg-chart-2/10 text-chart-2"
                      : challengeInfo.outcome === "lose"
                      ? "border-destructive/40 bg-destructive/10 text-destructive"
                      : "border-border bg-muted/40 text-foreground"
                  }`}
                >
                  <div className="flex items-center justify-center gap-1.5 text-xs font-black uppercase tracking-wider">
                    <Swords className="size-3.5" />
                    <span>
                      {challengeInfo.outcome === "win"
                        ? "CHALLENGE WON!"
                        : challengeInfo.outcome === "lose"
                        ? "CHALLENGE LOST"
                        : "TIED RUN"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs font-semibold">
                    Rival: {challengeInfo.challengerScore.toLocaleString()} pts{" "}
                    {challengeInfo.diff !== undefined &&
                      `(${challengeInfo.diff > 0 ? `+${challengeInfo.diff}` : challengeInfo.diff})`}
                  </p>
                </div>
              )}

              {resultStats && resultStats.length > 0 && (
                <div className="grid grid-cols-2 gap-2 py-2">
                  {resultStats.map((st, i) => (
                    <div key={i} className="rounded-xl border border-border bg-muted/40 p-2.5">
                      <span className="block text-xs font-bold uppercase text-muted-foreground">{st.label}</span>
                      <span className="font-mono text-base font-black text-foreground">{st.value}</span>
                    </div>
                  ))}
                </div>
              )}

              {resultExtra}

              <div className="flex flex-wrap gap-2 pt-2">
                {onShareCard && (
                  <button
                    type="button"
                    onClick={onShareCard}
                    className="flex flex-1 min-h-11 items-center justify-center gap-1.5 rounded-xl border border-primary/40 bg-primary/10 text-xs font-black text-primary hover:bg-primary/20"
                  >
                    <Camera className="size-4" />
                    {shareCardSaved ? shareCardSavedLabel(locale) : g(shareCardCopied ? "Card copied!" : "Snapshot card")}
                  </button>
                )}
                {onShare && (
                  <button
                    type="button"
                    onClick={onShare}
                    className="flex flex-1 min-h-11 items-center justify-center gap-1.5 rounded-xl border border-border bg-muted/60 text-xs font-bold text-foreground hover:bg-muted"
                  >
                    <Share2 className="size-4" />
                    {g(shareCopied ? "Copied!" : "Challenge link")}
                  </button>
                )}
                {challengeUrl && (
                  <button
                    type="button"
                    onClick={() => setShowQrModal(true)}
                    className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-border bg-muted/60 px-3 text-xs font-bold text-foreground hover:bg-muted"
                    aria-label={g("QR code mobile duel")}
                    title={g("QR code mobile duel")}
                  >
                    <QrCode className="size-4" />
                    <span className="hidden sm:inline">QR</span>
                  </button>
                )}
                {onRetry && (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="flex flex-1 min-h-11 items-center justify-center gap-1.5 rounded-xl bg-primary text-xs font-black text-primary-foreground shadow-md hover:bg-primary/90"
                  >
                    <RotateCcw className="size-4" />
                    {g("One more round")}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Bottom Controls Hint ── */}
      {controlsHint && (
        <div className="mt-2 text-center shrink-0">
          <p className="text-xs font-medium text-muted-foreground">{controlsHint}</p>
        </div>
      )}

      {/* ── Arcade Pass Modal ── */}
      <ArcadePassModal
        isOpen={showArcadePass}
        onClose={() => setShowArcadePass(false)}
        locale={locale}
      />

      {/* ── Studio Trophy Cabinet Modal ── */}
      <ArcadeTrophyModal
        isOpen={showTrophyModal}
        onClose={() => setShowTrophyModal(false)}
        locale={locale}
      />

      {/* ── Mobile Challenge QR Modal ── */}
      {showQrModal && challengeUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowQrModal(false)}
        >
          <div
            className="relative w-full max-w-xs rounded-3xl border border-border bg-card p-6 shadow-2xl text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowQrModal(false)}
              className="absolute right-4 top-4 rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label={g("Close")}
            >
              <X className="size-5" />
            </button>

            <h4 className="text-base font-black text-foreground">{g("Instant mobile duel")}</h4>
            <p className="mt-1 text-xs font-medium text-muted-foreground">
              {g("Scan the QR with a phone camera to play the same seed.")}
            </p>

            <div
              className="my-4 mx-auto grid place-items-center rounded-2xl bg-white p-3 shadow-inner"
              dangerouslySetInnerHTML={{
                __html: generateChallengeQrSvg(challengeUrl, { size: 192, color: "#09090b" }),
              }}
            />

            <button
              type="button"
              onClick={() => {
                if (typeof navigator !== "undefined" && navigator.clipboard) {
                  navigator.clipboard.writeText(challengeUrl);
                }
                setShowQrModal(false);
              }}
              className="w-full rounded-xl bg-primary px-4 py-2.5 text-xs font-black text-primary-foreground hover:opacity-90 transition-opacity"
            >
              {g("Copy challenge link")}
            </button>
          </div>
        </div>
      )}

      {/* ── Global Keyboard Shortcuts HUD Modal ── */}
      {showShortcuts && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={g("Keyboard shortcuts")}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in"
          onClick={() => setShowShortcuts(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-border bg-card p-5 shadow-2xl text-card-foreground"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <span className="text-sm font-black">⌨️ {g("Keyboard shortcuts")}</span>
              </div>
              <button
                type="button"
                onClick={() => setShowShortcuts(false)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label={g("Close")}
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2 text-xs">
              {[
                ...(letterShortcuts ? [
                  { key: "F", desc: g("Toggle full screen / immersive mode") },
                  { key: "M", desc: g("Mute / unmute audio") },
                ] : []),
                { key: letterShortcuts ? "P / Esc" : "Esc", desc: g("Pause / resume") },
                { key: "Space / Enter", desc: g("Start / retry from results") },
                { key: "?", desc: g("Toggle this shortcut panel") },
              ].map(({ key, desc }) => (
                <div key={key} className="flex items-center justify-between gap-2 py-1.5 border-b border-border/40">
                  <span className="text-muted-foreground font-medium">{desc}</span>
                  <kbd className="rounded-md border border-border bg-muted px-2 py-1 font-mono text-xs font-black text-foreground shadow-xs">
                    {key}
                  </kbd>
                </div>
              ))}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowShortcuts(false)}
                className="rounded-xl bg-primary px-5 py-2 text-xs font-bold text-primary-foreground shadow-xs hover:bg-primary/90"
              >
                {g("OK")}
              </button>
            </div>
          </div>
        </div>
      )}

      {isZenActive && (
        <div
          onClick={() => setIsZenActive(false)}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-background/90 backdrop-blur-md cursor-pointer animate-in fade-in duration-500"
        >
          <div className="text-4xl animate-pulse">✨</div>
          <h4 className="mt-4 text-xl font-black text-foreground">ZEN MODE</h4>
          <p className="mt-1 text-xs text-muted-foreground">{g("Move the mouse or press any key to return to the game")}</p>
        </div>
      )}
    </div>
  );
};
