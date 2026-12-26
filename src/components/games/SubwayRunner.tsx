import React, { useEffect, useRef, useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { ArcadeTouchControls } from "../ui/game/ArcadeTouchControls";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import {
  useCardTiltPro,
  MobileHapticsPro,
  useGameJuicePro,
  RetroChiptuneSynth,
  getRetroChiptuneBgm,
} from "../../lib/games/engine-suite-unified";
import { SUBWAY_RUNNER_SPRITES } from "../../lib/games/sprites";
import { createShareCardCanvas, copyShareCardToClipboard, downloadShareCard } from "../../lib/games/share-card";
import { celebrate } from "../../lib/games/celebration";
import { loadHighScore, saveHighScore } from "../../lib/games/game-save";
import { createInputGenerosity } from "../../lib/games/input-generosity";
import { Maximize2, Minimize2, Camera, Check, Volume2, VolumeX } from "lucide-react";
import {
  changeRunnerLane,
  createInitialSubwayRunnerGame,
  jumpRunner,
  type RunnerObstacle,
  type RunnerPlayer,
  slideRunner,
  stepSubwayRunner,
  type SubwayRunnerGame,
} from "@/lib/games/subway-runner";
import { playSyntheticTone } from "@/lib/games/audio-mixer";

import UnityEditionLabel, { UnityEditionBlurb } from "../ui/game/UnityEditionLabel";
import { pickLocaleText } from "../../lib/games/game-text";
import { pickText } from "../../lib/games/pick-text";
function TiltRunnerButton({
  children,
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { transformCss, onPointerMove, onPointerLeave } = useCardTiltPro();
  return (
    <button
      style={{ "--card-tilt": transformCss } as React.CSSProperties}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      className={`transform-(--card-tilt) will-change-transform ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

interface SubwayRunnerProps {
  locale?: string;
}

export default function SubwayRunner({ locale = "ko" }: SubwayRunnerProps) {
  const { isImmersive, containerRef, togglePortal } = useArcadePortal();
  const [game, setGame] = useState<SubwayRunnerGame>(() => createInitialSubwayRunnerGame());
  const [bestScore, setBestScore] = useState(() => loadHighScore('subway-runner', 0));
  const [isCopied, setIsCopied] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const { addTrauma, shakeCssVars } = useGameJuicePro();

  // Retro Chiptune BGM loop
  useEffect(() => {
    const bgm = getRetroChiptuneBgm();
    if (soundEnabled && game.status === "running") {
      bgm.playTheme("retro-runner");
    } else {
      bgm.stop();
    }
    return () => {
      bgm.stop();
    };
  }, [soundEnabled, game.status]);

  const gameRef = useRef<SubwayRunnerGame>(game);
  gameRef.current = game;

  const audioCtxRef = useRef<AudioContext | null>(null);
  const trainHornCooldownRef = useRef(0);
  const inputGenerosityRef = useRef(createInputGenerosity());

  const handleShareCard = useCallback(async () => {
    MobileHapticsPro.click();
    const cur = gameRef.current;
    const canvas = await createShareCardCanvas({
      title: "SUBWAY MINI-PARKOUR",
      subtitle: pickText(locale, { ko: "지하철 파쿠르 질주 기록", en: "Subway Parkour Record", ja: "地下鉄パルクール記録", zh: "地铁跑酷记录", fr: "Record de parkour dans le métro", es: "Récord de parkour en el metro" }),
      score: cur.score,
      slug: "subway-runner",
      customStats: [
        { label: "점수", value: `${cur.score}점` },
        { label: "질주 거리", value: `${cur.distance.toFixed(0)}m` },
        { label: "수집 코인", value: `${cur.coins}개` },
      ],
      playerTitle: "SUBWAY RUNNER",
    });

    const ok = await copyShareCardToClipboard(canvas);
    if (ok) {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } else {
      downloadShareCard(canvas, `subway-runner-score-${cur.score}.png`);
    }
  }, [locale]);

  // Initialize Web Audio
  useEffect(() => {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      audioCtxRef.current = new AudioContextClass();
    }
    return () => {
      audioCtxRef.current?.close().catch(() => {});
    };
  }, []);

  // Main high-performance 60 FPS physics loop
  useEffect(() => {
    let animId: number;
    let lastTime = performance.now();

    const loop = (time: number) => {
      const dt = Math.min(0.04, (time - lastTime) / 1000);
      lastTime = time;

      const current = gameRef.current;
      if (current.status === "running") {
        const step = stepSubwayRunner(current, dt);

        if (step.collectedCoinCount > 0) {
          MobileHapticsPro.light();
          if (audioCtxRef.current) {
            RetroChiptuneSynth.playCoin(audioCtxRef.current);
          }
        }

        // Dynamic train approach warning horn (game-ai / audio feel)
        if (trainHornCooldownRef.current > 0) {
          trainHornCooldownRef.current -= dt;
        } else {
          const hasTrainNearby = step.game.obstacles.some(
            (o) => o.type === "train_block" && o.z > 8 && o.z < 35
          );
          if (hasTrainNearby) {
            trainHornCooldownRef.current = 4.0; // Cooldown between horns
            playSyntheticTone(audioCtxRef.current, { freq: 311.13, duration: 0.16, type: "sawtooth", gain: 0.14 });
            setTimeout(() => {
              playSyntheticTone(audioCtxRef.current, { freq: 415.3, duration: 0.22, type: "sawtooth", gain: 0.14 });
            }, 60);
          }
        }

        if (step.crashed) {
          addTrauma(0.85);
          MobileHapticsPro.heavy();
          if (audioCtxRef.current) {
            RetroChiptuneSynth.playHit(audioCtxRef.current);
          }
          saveHighScore('subway-runner', step.game.score);
        }

        if (step.game.score > bestScore) {
          setBestScore(step.game.score);
          saveHighScore('subway-runner', step.game.score);
          if (step.game.score > 200 && step.game.score % 100 === 0 && containerRef.current) {
            celebrate(containerRef.current, { preset: "stardust" });
          }
        }

        // Generous input buffering and coyote time for jump
        inputGenerosityRef.current.update(dt);
        let nextGame = step.game;
        if (nextGame.player.y <= 0.05) {
          inputGenerosityRef.current.startCoyote("ground");
          if (inputGenerosityRef.current.consumeBufferedPress("jump")) {
            nextGame = jumpRunner(nextGame);
            if (audioCtxRef.current) {
              RetroChiptuneSynth.playJump(audioCtxRef.current);
            }
            MobileHapticsPro.medium();
          }
        }
        setGame(nextGame);
      }

      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [bestScore, addTrauma]);

  // Keyboard controls (A/D/W/S and Arrow keys)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (gameRef.current.status !== "running") return;

      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
        e.preventDefault();
        setGame((prev) => changeRunnerLane(prev, -1));
        if (audioCtxRef.current) {
          RetroChiptuneSynth.playBlip(audioCtxRef.current, 380);
        }
        MobileHapticsPro.light();
      } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
        e.preventDefault();
        setGame((prev) => changeRunnerLane(prev, 1));
        if (audioCtxRef.current) {
          RetroChiptuneSynth.playBlip(audioCtxRef.current, 380);
        }
        MobileHapticsPro.light();
      } else if (e.key === "ArrowUp" || e.key === "w" || e.key === "W" || e.key === " ") {
        e.preventDefault();
        inputGenerosityRef.current.bufferPress("jump");
        setGame((prev) => {
          if (prev.player.y <= 0.05 || inputGenerosityRef.current.consumeCoyote("ground")) {
            if (audioCtxRef.current) {
              RetroChiptuneSynth.playJump(audioCtxRef.current);
            }
            MobileHapticsPro.medium();
            return jumpRunner(prev);
          }
          return prev;
        });
      } else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") {
        e.preventDefault();
        setGame((prev) => slideRunner(prev));
        if (audioCtxRef.current) {
          RetroChiptuneSynth.playBlip(audioCtxRef.current, 220);
        }
        MobileHapticsPro.medium();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Touch swipe handling
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current || gameRef.current.status !== "running") return;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);

    if (Math.max(absDx, absDy) < 20) return; // ignore tiny tap

    if (absDx > absDy) {
      if (dx < 0) {
        setGame((prev) => changeRunnerLane(prev, -1));
        if (audioCtxRef.current) {
          RetroChiptuneSynth.playBlip(audioCtxRef.current, 380);
        }
        MobileHapticsPro.light();
      } else {
        setGame((prev) => changeRunnerLane(prev, 1));
        if (audioCtxRef.current) {
          RetroChiptuneSynth.playBlip(audioCtxRef.current, 380);
        }
        MobileHapticsPro.light();
      }
    } else {
      if (dy < 0) {
        inputGenerosityRef.current.bufferPress("jump");
        setGame((prev) => {
          if (prev.player.y <= 0.05 || inputGenerosityRef.current.consumeCoyote("ground")) {
            if (audioCtxRef.current) {
              RetroChiptuneSynth.playJump(audioCtxRef.current);
            }
            MobileHapticsPro.medium();
            return jumpRunner(prev);
          }
          return prev;
        });
      } else {
        setGame((prev) => slideRunner(prev));
        if (audioCtxRef.current) {
          RetroChiptuneSynth.playBlip(audioCtxRef.current, 220);
        }
        MobileHapticsPro.medium();
      }
    }
  };

  const handleRestart = () => {
    MobileHapticsPro.click();
    setGame(createInitialSubwayRunnerGame());
  };

  const { player, obstacles, score, coins, speed, distance } = game;
  const shakeX = shakeCssVars["--shake-x"];
  const shakeY = shakeCssVars["--shake-y"];
  const shakeRot = shakeCssVars["--shake-rot"];

  return (
    <div
      ref={containerRef}
      style={
        {
          "--shake-x": shakeX,
          "--shake-y": shakeY,
          "--shake-rot": shakeRot,
        } as React.CSSProperties
      }
      className={`mx-auto flex w-full max-w-5xl translate-x-(--shake-x) translate-y-(--shake-y) rotate-(--shake-rot) flex-col items-center gap-2 sm:gap-4 p-0 sm:p-4 select-none transition-all ${
        isImmersive
          ? "fixed inset-0 z-50 overflow-y-auto bg-background/95 backdrop-blur-md max-w-none w-full h-full justify-center"
          : ""
      }`}
    >
      {/* Header HUD */}
      <div className="flex w-full items-center justify-between border-b border-border pb-3">
        <div className="flex items-center gap-2.5">
          <img
            src={SUBWAY_RUNNER_SPRITES.board}
            alt=""
            className="size-8 shrink-0 object-contain drop-shadow-xs"
            draggable={false}
          />
          <div>
            <h2 className="text-xl font-bold tracking-tight">
              {pickText(locale, { ko: "러너 빌더 3D", en: "Subway Mini-Parkour", ja: "地下鉄ミニパルクール", zh: "迷你地铁跑酷", fr: "Mini parkour dans le métro", es: "Mini parkour en el metro" })}
            </h2>
            <p className="text-xs text-muted-foreground">
              {pickText(locale, { ko: "좌우 스와이프 차선 변경, 점프와 슬라이딩으로 무한 질주!", en: "Swipe left/right to change lanes, jump and slide to sprint indefinitely!", ja: "左右スワイプでレーン変更、ジャンプとスライディングで走り続けよう！", zh: "左右滑动换道，跳跃和滑铲，一直跑下去！", fr: "Glissez à gauche ou à droite pour changer de voie, sautez et glissez pour courir sans fin !", es: "¡Desliza a izquierda o derecha para cambiar de carril, salta y deslízate para correr sin parar!" })}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right">
            <span className="block text-xs font-semibold uppercase text-muted-foreground">
              {pickText(locale, { ko: "점수", en: "Score", ja: "スコア", zh: "得分", fr: "Score", es: "Puntuación" })}
            </span>
            <span className="text-xl font-black text-primary">{score}</span>
          </div>

          <div className="text-right">
            <span className="block text-xs font-semibold uppercase text-muted-foreground">
              {pickText(locale, { ko: "코인", en: "Coins", ja: "コイン", zh: "金币", fr: "Pièces", es: "Monedas" })}
            </span>
            <span className="inline-flex items-center gap-1 text-xl font-black text-foreground">
              <img src={SUBWAY_RUNNER_SPRITES.coin} alt="" className="size-5 object-contain" draggable={false} />
              <span>{coins}</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            className="p-1.5 rounded-lg bg-card border border-border text-foreground hover:bg-muted/80 transition-colors"
            title={soundEnabled ? (pickText(locale, { ko: "사운드 끄기", en: "Mute Sound", ja: "サウンドをオフ", zh: "关闭声音", fr: "Couper le son", es: "Silenciar" })) : (pickText(locale, { ko: "사운드 켜기", en: "Unmute Sound", ja: "サウンドをオン", zh: "开启声音", fr: "Activer le son", es: "Activar sonido" }))}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 text-primary" /> : <VolumeX className="w-4 h-4 text-muted-foreground" />}
          </button>

          <button
            type="button"
            onClick={togglePortal}
            className="p-1.5 rounded-lg bg-card border border-border text-foreground hover:bg-muted/80 transition-colors"
            title={isImmersive ? "포털 축소" : "100dvh 전체화면"}
          >
            {isImmersive ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* 3D Unity 6 WebGL Launcher Banner */}
      <div className="mb-3 flex items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-3 w-full">
        <div className="flex items-center gap-2.5">
          <span className="text-2xl select-none" aria-hidden="true">🚇</span>
          <UnityEditionBlurb />
        </div>
        <a
          href="/prototypes/subway-runner-unity/index.html"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow-xs hover:bg-primary/90 transition-colors shrink-0"
        >
          <UnityEditionLabel />
        </a>
      </div>

      {/* Main 3D Runner SVG Viewport */}
      <div
        className="relative w-full overflow-hidden rounded-none sm:rounded-2xl border-x-0 sm:border border-border bg-card shadow-lg select-none touch-none"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <svg
          viewBox="0 0 500 400"
          className="h-auto w-full touch-none select-none bg-muted/30"
        >
          <defs>
            {/* Speed Warp Tunnel Gradient */}
            <linearGradient id="tunnelGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="var(--color-muted)" stopOpacity="0.8" />
              <stop offset="40%" stopColor="var(--color-card)" stopOpacity="0.4" />
              <stop offset="100%" stopColor="var(--color-background)" stopOpacity="0.9" />
            </linearGradient>
          </defs>

          {/* Background Subway Tunnel & Track Floor */}
          <rect x="0" y="0" width="500" height="400" fill="url(#tunnelGrad)" />

          {/* 3D Perspective Tracks: 3 lanes */}
          <polygon
            points="40,390 220,140 230,140 100,390"
            className="fill-muted stroke-border"
            strokeWidth="1.5"
            opacity="0.8"
          />
          <polygon
            points="180,390 245,140 255,140 320,390"
            className="fill-muted stroke-border"
            strokeWidth="1.5"
            opacity="0.8"
          />
          <polygon
            points="400,390 270,140 280,140 460,390"
            className="fill-muted stroke-border"
            strokeWidth="1.5"
            opacity="0.8"
          />

          {/* Speed line accents */}
          <line x1="20" y1="360" x2="210" y2="150" className="stroke-primary/30" strokeWidth="2" strokeDasharray="20 40" />
          <line x1="480" y1="360" x2="290" y2="150" className="stroke-primary/30" strokeWidth="2" strokeDasharray="20 40" />

          {/* Sort obstacles from back (z high) to front (z low) */}
          {obstacles
            .filter((o) => o.z >= 0 && o.z <= 120 && !o.collected)
            .sort((a, b) => b.z - a.z)
            .map((obs) => (
              <RenderObstacle3D key={obs.id} obstacle={obs} />
            ))}

          {/* Render Player Character in 3D */}
          <RenderPlayer3D player={player} />
        </svg>

        {/* Speed & Distance HUD Overlay */}
        <div className="pointer-events-none absolute top-4 left-4 flex flex-col gap-0.5">
          <span className="text-xs font-bold text-muted-foreground">
            {pickLocaleText(locale, { ko: "{0}m 질주 중", en: "{0} m run", ja: "{0}m 疾走中", zh: "已跑 {0} 米", fr: "{0} m parcourus", es: "{0} m recorridos" }).replace("{0}", distance.toFixed(0))}
          </span>
          <span className="text-xs font-semibold text-primary">
            ⚡ {speed.toFixed(1)} m/s
          </span>
        </div>

        {/* Emberdeep-Grade Mobile Touch Controls */}
        <ArcadeTouchControls
          showDPad={true}
          dPadMode="horizontal-only"
          onDirection={(dir, active) => {
            if (!active) return;
            if (dir === "left") {
              setGame((prev) => changeRunnerLane(prev, -1));
              MobileHapticsPro.light();
            } else if (dir === "right") {
              setGame((prev) => changeRunnerLane(prev, 1));
              MobileHapticsPro.light();
            }
          }}
          actions={[
            {
              id: "jump",
              label: pickText(locale, { ko: "점프", en: "JUMP", ja: "ジャンプ", zh: "跳跃", fr: "SAUT", es: "SALTAR" }),
              variant: "primary",
              onPress: () => {
                inputGenerosityRef.current.bufferPress("jump");
                setGame((prev) => {
                  if (prev.player.y <= 0.05 || inputGenerosityRef.current.consumeCoyote("ground")) {
                    playSyntheticTone(audioCtxRef.current, { freq: 440, duration: 0.08, type: "triangle" });
                    MobileHapticsPro.medium();
                    return jumpRunner(prev);
                  }
                  return prev;
                });
              },
            },
            {
              id: "slide",
              label: pickText(locale, { ko: "슬라이드", en: "SLIDE", ja: "スライド", zh: "滑铲", fr: "GLISSER", es: "DESLIZAR" }),
              variant: "secondary",
              onPress: () => {
                setGame((prev) => slideRunner(prev));
                playSyntheticTone(audioCtxRef.current, { freq: 220, duration: 0.08, type: "sawtooth" });
                MobileHapticsPro.medium();
              },
            },
          ]}
        />

        {/* Game Over Modal */}
        {game.status === "gameover" && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-background/90 p-6 text-center backdrop-blur-md">
            <div className="relative mb-2 flex items-center justify-center">
              <img
                src={SUBWAY_RUNNER_SPRITES.trophy}
                alt="3D Trophy"
                className="w-16 h-16 drop-shadow-xl animate-bounce"
              />
            </div>
            <h3 className="mb-1 text-2xl font-black tracking-tight text-destructive">
              {pickText(locale, { ko: "충돌했습니다!", en: "Crashed!", ja: "ぶつかった！", zh: "撞车了！", fr: "Collision !", es: "¡Chocaste!" })}
            </h3>
            <p className="mb-5 text-sm text-muted-foreground">
              {pickText(locale, { ko: `최종 점수: ${score}점 (질주 거리: ${distance.toFixed(0)}m, 코인: ${coins}개)`, en: `Final Score: ${score} (${distance.toFixed(0)}m, Coins: ${coins})`, ja: `最終スコア: ${score}（${distance.toFixed(0)}m、コイン ${coins}）`, zh: `最终得分：${score}（${distance.toFixed(0)} 米，金币 ${coins}）`, fr: `Score final : ${score} (${distance.toFixed(0)} m, pièces : ${coins})`, es: `Puntuación final: ${score} (${distance.toFixed(0)} m, monedas: ${coins})` })}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <TiltRunnerButton
                type="button"
                onClick={handleRestart}
                className="px-6 py-2.5 bg-primary hover:bg-primary/90 text-primary-foreground font-bold rounded-lg shadow-lg text-sm transition-all"
              >
                {pickText(locale, { ko: "다시 질주하기 ↺", en: "Run Again ↺", ja: "もう一度走る ↺", zh: "再跑一次 ↺", fr: "Recourir ↺", es: "Correr otra vez ↺" })}
              </TiltRunnerButton>
              <TiltRunnerButton
                type="button"
                onClick={handleShareCard}
                className="px-4 py-2.5 bg-secondary hover:bg-secondary/80 text-secondary-foreground font-semibold rounded-lg text-sm border border-border flex items-center gap-1.5"
              >
                {isCopied ? <Check className="w-4 h-4 text-primary" /> : <Camera className="w-4 h-4" />}
                <span>{isCopied ? "복사 완료!" : "기록 카드 공유"}</span>
              </TiltRunnerButton>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * 3D Perspective Projection Helper:
 * Projects (laneX, heightY, distanceZ) to 2D SVG canvas (x, y, scale)
 */
function project3D(laneX: number, heightY: number, distanceZ: number): { x: number; y: number; scale: number } {
  const fov = 35;
  const scale = Math.max(0.08, Math.min(1.4, fov / (distanceZ + fov)));
  const laneSpacing = 160;

  const horizonY = 140;
  const groundY = 360;

  const x = 250 + laneX * laneSpacing * scale;
  const y = groundY - (groundY - horizonY) * (1 - scale) - heightY * 40 * scale;

  return { x, y, scale };
}

function RenderPlayer3D({ player }: { player: RunnerPlayer }) {
  const { x: laneX, y: jumpY, isSliding } = player;
  // Player is fixed at z = 2.5
  const { x, y, scale } = project3D(laneX, jumpY, 2.5);

  const shadowScale = Math.max(0.2, 1 - jumpY * 0.4);

  return (
    <g transform={`translate(${x}, ${y})`}>
      {/* Floor Shadow */}
      <ellipse
        cx="0"
        cy={jumpY * 40 * scale + 15}
        rx={16 * scale * shadowScale}
        ry={4 * scale * shadowScale}
        className="fill-foreground"
        opacity="0.35"
      />

      {isSliding ? (
        // Sliding posture (low flat profile)
        <g transform={`scale(${scale})`}>
          <rect x="-18" y="-10" width="36" height="16" rx="6" className="fill-primary stroke-card" strokeWidth="2" />
          <circle cx="12" cy="-4" r="6" className="fill-foreground" />
          {/* Spark trail */}
          <line x1="-22" y1="6" x2="-32" y2="8" className="stroke-chart-5" strokeWidth="2" />
        </g>
      ) : (
        // Running or jumping posture
        <g transform={`scale(${scale})`}>
          {/* Body */}
          <rect x="-12" y="-32" width="24" height="28" rx="6" className="fill-primary stroke-card" strokeWidth="2" />
          {/* Head & Cap */}
          <circle cx="0" cy="-38" r="9" className="fill-foreground stroke-card" strokeWidth="1.5" />
          <path d="M -9 -41 L 6 -45 L 8 -41 Z" className="fill-chart-5" />
          {/* Hoverboard / Shoes */}
          <rect x="-14" y="-3" width="28" height="6" rx="3" className="fill-chart-3 stroke-card" strokeWidth="1" />
        </g>
      )}
    </g>
  );
}

function RenderObstacle3D({ obstacle }: { obstacle: RunnerObstacle }) {
  const { lane, z, type } = obstacle;
  const { x, y, scale } = project3D(lane, 0, z);

  if (type === "coin") {
    return (
      <g transform={`translate(${x}, ${y - 12 * scale}) scale(${scale})`}>
        <circle r="10" className="fill-chart-3 stroke-card" strokeWidth="2" />
        <circle r="6" className="fill-chart-5" />
        <text x="0" y="3" textAnchor="middle" fontSize="9" fontWeight="bold" className="fill-card">
          ★
        </text>
      </g>
    );
  }

  if (type === "barrier_jump") {
    // Low hurdle barrier
    return (
      <g transform={`translate(${x}, ${y}) scale(${scale})`}>
        {/* Posts */}
        <line x1="-24" y1="0" x2="-24" y2="-18" className="stroke-card" strokeWidth="4" />
        <line x1="24" y1="0" x2="24" y2="-18" className="stroke-card" strokeWidth="4" />
        {/* Warning Plank */}
        <rect x="-26" y="-18" width="52" height="10" rx="2" className="fill-destructive stroke-card" strokeWidth="1.5" />
        <line x1="-16" y1="-18" x2="-8" y2="-8" className="stroke-card" strokeWidth="2" />
        <line x1="8" y1="-18" x2="16" y2="-8" className="stroke-card" strokeWidth="2" />
      </g>
    );
  }

  if (type === "barrier_slide") {
    // High overhead barrier
    return (
      <g transform={`translate(${x}, ${y}) scale(${scale})`}>
        {/* Tall Posts */}
        <line x1="-26" y1="0" x2="-26" y2="-36" className="stroke-card" strokeWidth="4" />
        <line x1="26" y1="0" x2="26" y2="-36" className="stroke-card" strokeWidth="4" />
        {/* Overhead Barrier Block */}
        <rect x="-28" y="-36" width="56" height="16" rx="3" className="fill-chart-5 stroke-card" strokeWidth="1.5" />
        <text x="0" y="-25" textAnchor="middle" fontSize="7" fontWeight="bold" className="fill-foreground">
          ▼ SLIDE ▼
        </text>
      </g>
    );
  }

  // Train Block
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <rect x="-30" y="-45" width="60" height="45" rx="6" className="fill-muted-foreground stroke-card" strokeWidth="2" />
      {/* Train Windshield */}
      <rect x="-22" y="-40" width="44" height="16" rx="2" className="fill-info stroke-card" strokeWidth="1" />
      {/* Train Headlights */}
      <circle cx="-16" cy="-14" r="4" className="fill-chart-3" />
      <circle cx="16" cy="-14" r="4" className="fill-chart-3" />
    </g>
  );
}
