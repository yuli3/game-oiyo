import { useState, useEffect, useRef, useCallback } from 'react';
import { useRunRecord } from '../../lib/games/use-run-record';
import { ArcadeTouchControls } from '../ui/game/ArcadeTouchControls';
import {
  useGhostTimeAttackPro,
  MobileHapticsPro,
  playProceduralSfx,
  playComboSfx,
  getSharedAudioContext,
} from '../../lib/games/engine-suite-unified';
import { createInputGenerosity } from '../../lib/games/input-generosity';
import VoxelRunnerScene from './VoxelRunnerScene';
import {
  type PlayerState,
  type Obstacle,
  createInitialPlayer,
  jump,
  duck,
  switchLane,
  updatePlayer,
  checkCollision,
  spawnObstacleWave,
  SPAWN_DISTANCE,
  DESPAWN_DISTANCE,
} from '../../lib/games/voxel-runner';
import {
  Trophy,
  RotateCcw,
  Volume2,
  VolumeX,
  Zap,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  Maximize2,
  Minimize2,
  Share2,
  Check,
} from 'lucide-react';
import { useArcadePortal } from '../../lib/games/arcade-portal';
import type { Locale } from '../../lib/i18n';
import { celebrate } from '../../lib/games/celebration';
import {
  createShareCardCanvas,
  copyShareCardToClipboard,
  downloadShareCard,
} from '../../lib/games/share-card';
import { pickText } from "../../lib/games/pick-text";

const STORAGE_KEY = 'oiyo_voxel_runner_high_score';

export default function VoxelRunner({ locale = 'ko' }: { locale?: string }) {
  const loc = (locale as Locale) || 'ko';
  const isKo = loc === 'ko';
  const { isImmersive, containerRef, togglePortal, labels: portalLabels } = useArcadePortal({ locale: loc });

  const [status, setStatus] = useState<'idle' | 'playing' | 'gameover'>('idle');
  const [score, setScore] = useState(0);
  const [crystals, setCrystals] = useState(0);
  const [distance, setDistance] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [shareCardCopied, setShareCardCopied] = useState(false);
  useRunRecord("voxel-runner-3d", status === 'gameover', score);

  const {
    liveDelta,
    recordLap: recordGhostLap,
    updateProgress: updateGhostProgress,
  } = useGhostTimeAttackPro('voxel-runner');

  const handleShareCard = useCallback(async () => {
    const canvas = createShareCardCanvas({
      title: "3D Voxel Runner",
      subtitle: pickText(loc, { ko: "사이버 하이웨이 질주 기록", en: "Cyber Highway Sprint", ja: "サイバーハイウェイ疾走", zh: "赛博高速狂奔", fr: "Sprint sur l’autoroute cyber", es: "Carrera por la autopista cibernética" }),
      score: `${score.toLocaleString()} PTS`,
      slug: "voxel-runner",
      customStats: [
        { label: "DISTANCE", value: `${Math.round(distance)}m` },
        { label: "CRYSTALS", value: `${crystals}` },
        { label: "BEST", value: `${highScore.toLocaleString()} PTS` },
      ],
    });
    const ok = await copyShareCardToClipboard(canvas);
    if (ok) {
      setShareCardCopied(true);
      setTimeout(() => setShareCardCopied(false), 2000);
    } else {
      downloadShareCard(canvas, `voxel-runner-${score}pts.png`);
    }
  }, [score, distance, crystals, highScore, isKo]);
  const [audioEnabled, setAudioEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('voxel_runner_audio') !== 'false';
    } catch {
      return true;
    }
  });

  const toggleAudio = useCallback(() => {
    setAudioEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('voxel_runner_audio', String(next));
      } catch {}
      return next;
    });
  }, []);

  const [player, setPlayer] = useState<PlayerState>(createInitialPlayer());
  const [obstacles, setObstacles] = useState<Obstacle[]>([]);
  const speedRef = useRef(18);

  const animFrameRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);
  const spawnTimerRef = useRef(0);
  const waveSeedRef = useRef(1);
  const inputGenerosityRef = useRef(createInputGenerosity());

  // Load high score
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setHighScore(parseInt(saved, 10) || 0);
    } catch {
      // ignore
    }
  }, []);

  // Web Audio synth (multi-layered cyber audio via unified engine audio-mixer)
  const playSound = useCallback((type: 'jump' | 'duck' | 'collect' | 'gameover' | 'lane') => {
    if (!audioEnabled) return;
    const ctx = getSharedAudioContext();
    if (!ctx) return;

    switch (type) {
      case 'jump':
        playProceduralSfx(ctx, 'jump');
        break;
      case 'duck':
        playProceduralSfx(ctx, 'move');
        break;
      case 'collect':
        playComboSfx(ctx, 'gem', crystals);
        break;
      case 'gameover':
        playProceduralSfx(ctx, 'fail');
        break;
      case 'lane':
        playProceduralSfx(ctx, 'tap');
        break;
    }
  }, [audioEnabled, crystals]);

  const startGame = useCallback(() => {
    setPlayer(createInitialPlayer());
    setObstacles([]);
    setScore(0);
    setCrystals(0);
    setDistance(0);
    speedRef.current = 18;
    spawnTimerRef.current = 0;
    waveSeedRef.current = 1;
    setStatus('playing');
    lastTimeRef.current = performance.now();
  }, []);

  const handleAction = useCallback((act: 'left' | 'right' | 'jump' | 'duck') => {
    if (status !== 'playing') return;
    if (act === 'left') {
      MobileHapticsPro.selection();
      playSound('lane');
      setPlayer((p) => switchLane(p, 'left'));
    } else if (act === 'right') {
      MobileHapticsPro.selection();
      playSound('lane');
      setPlayer((p) => switchLane(p, 'right'));
    } else if (act === 'jump') {
      inputGenerosityRef.current.bufferPress('jump');
      MobileHapticsPro.impact();
      setPlayer((p) => {
        if (!p.isJumping || inputGenerosityRef.current.consumeCoyote('ground')) {
          playSound('jump');
          return jump(p);
        }
        return p;
      });
    } else if (act === 'duck') {
      MobileHapticsPro.light();
      playSound('duck');
      setPlayer((p) => duck(p));
    }
  }, [status, playSound]);

  // Main loop
  useEffect(() => {
    if (status !== 'playing') return;

    let active = true;
    const loop = (time: number) => {
      if (!active) return;
      const delta = Math.min((time - lastTimeRef.current) / 1000, 0.05);
      lastTimeRef.current = time;

      // Accelerate speed slightly
      speedRef.current = Math.min(speedRef.current + delta * 0.25, 34);
      const curSpeed = speedRef.current;

      setDistance((d) => {
        const nextDist = d + curSpeed * delta;
        updateGhostProgress(Math.min(1, nextDist / 1000), nextDist / 20);
        return nextDist;
      });
      setScore((s) => s + Math.round(curSpeed * delta * 2));

      // Update player physics with generous input buffering and coyote time
      inputGenerosityRef.current.update(delta);
      setPlayer((p) => {
        let updated = updatePlayer(p, delta);
        if (!updated.isJumping) {
          inputGenerosityRef.current.startCoyote('ground');
          if (inputGenerosityRef.current.consumeBufferedPress('jump')) {
            playSound('jump');
            updated = jump(updated);
          }
        }
        return updated;
      });

      // Spawn waves
      spawnTimerRef.current += delta;
      const spawnInterval = Math.max(1.1, 28 / curSpeed);
      if (spawnTimerRef.current >= spawnInterval) {
        spawnTimerRef.current = 0;
        const newWave = spawnObstacleWave(SPAWN_DISTANCE, waveSeedRef.current++);
        setObstacles((prev) => [...prev, ...newWave]);
      }

      // Move & check collisions
      setObstacles((prev) => {
        const updatedObs: Obstacle[] = [];
        let hit = false;

        for (const obs of prev) {
          const nextZ = obs.z + curSpeed * delta;
          if (nextZ > DESPAWN_DISTANCE) continue;

          const moved = { ...obs, z: nextZ };
          const result = checkCollision(player, moved);

          if (result.collect && !moved.collected) {
            moved.collected = true;
            setCrystals((c) => c + 1);
            setScore((s) => s + 50);
            playSound('collect');
            MobileHapticsPro.light();
          }

          if (result.collision) {
            hit = true;
          }

          updatedObs.push(moved);
        }

        if (hit) {
          setStatus('gameover');
          playSound('gameover');
          MobileHapticsPro.heavy();
          recordGhostLap(distance / 20);
          if (containerRef.current) {
            celebrate(containerRef.current, { preset: "sparks" });
          }
          setScore((finalScore) => {
            if (finalScore > highScore) {
              setHighScore(finalScore);
              try { localStorage.setItem(STORAGE_KEY, String(finalScore)); } catch { /* ignore */ }
            }
            return finalScore;
          });
        }

        return updatedObs;
      });

      animFrameRef.current = requestAnimationFrame(loop);
    };

    lastTimeRef.current = performance.now();
    animFrameRef.current = requestAnimationFrame(loop);

    return () => {
      active = false;
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [status, player, highScore, playSound]);

  // Keyboard controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyF') {
        e.preventDefault();
        togglePortal();
        return;
      }
      if (e.code === 'KeyM') {
        e.preventDefault();
        toggleAudio();
        return;
      }

      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        handleAction('left');
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        handleAction('right');
      } else if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space') {
        e.preventDefault();
        if (status === 'playing') handleAction('jump');
        else if (status === 'idle' || status === 'gameover') startGame();
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        handleAction('duck');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [status, handleAction, startGame, toggleAudio, togglePortal]);

  return (
    <div
      ref={containerRef}
      className={`mx-auto w-full transition-all duration-200 ${
        isImmersive
          ? 'fixed inset-0 z-50 flex flex-col justify-between bg-background p-3 sm:p-5 h-dvh w-screen overflow-hidden'
          : 'w-full max-w-5xl mx-auto p-0 sm:p-6 space-y-2 sm:space-y-4'
      }`}
    >
      {/* Header bar */}
      <div className="flex items-center justify-between bg-card border border-border p-4 rounded-xl shadow-xs shrink-0">
        <div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-foreground flex items-center gap-2">
            <span>3D Voxel Runner</span>
            <span className="text-xs bg-primary/10 text-primary border border-primary/30 px-2 py-0.5 rounded-full font-bold flex items-center gap-1">
              <Zap className="w-3 h-3" />
              CYBER HIGHWAY
            </span>
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {pickText(loc, { ko: '좌우 이동, 점프(위/스페이스), 슬라이딩(아래)으로 장애물을 돌파하세요', en: 'Steer lanes, jump (Up/Space), and slide (Down) to survive the cyber run', ja: "左右移動・ジャンプ（↑/スペース）・スライディング（↓）で障害物を突破しよう", zh: "左右换道、跳跃（上/空格）、滑铲（下），冲过障碍", fr: "Changez de voie, sautez (Haut/Espace) et glissez (Bas) pour survivre", es: "Cambia de carril, salta (Arriba/Espacio) y deslízate (Abajo) para sobrevivir" })}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={toggleAudio}
            className="p-2 rounded-lg border border-border hover:bg-muted text-muted-foreground transition-colors"
            aria-label="Toggle Audio"
            title="Mute / Unmute (M)"
          >
            {audioEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            onClick={togglePortal}
            aria-label={isImmersive ? portalLabels.exit : portalLabels.enter}
            className="p-2 rounded-lg border border-border hover:bg-muted text-muted-foreground transition-colors"
            title={isImmersive ? portalLabels.exit : portalLabels.enter}
          >
            {isImmersive ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main 3D Canvas Box */}
      <div className={`relative rounded-none sm:rounded-2xl overflow-hidden shadow-lg border-x-0 sm:border border-border ${
        isImmersive ? 'flex-1 min-h-0' : 'h-full min-h-130 max-h-205'
      }`}>
        <VoxelRunnerScene
          player={player}
          obstacles={obstacles}
          speed={speedRef.current}
          status={status}
        />

        {/* HUD Overlay */}
        <div className="absolute top-4 left-4 pointer-events-none flex items-center gap-4">
          <div>
            <div className="text-3xl sm:text-4xl font-black text-white drop-shadow-md">
              {score}
            </div>
            <div className="text-xs font-semibold text-white/60 tracking-wider uppercase flex items-center gap-1">
              <Trophy className="w-3 h-3 text-warning" />
              BEST: {highScore}
            </div>
          </div>
          <div className="bg-background/80 backdrop-blur-xs px-3 py-1.5 rounded-lg border border-border flex items-center gap-2 text-foreground font-bold text-sm">
            <Zap className="w-4 h-4 text-primary" />
            <span>{crystals}</span>
          </div>
          <div className="text-xs text-white/70 font-mono">
            {Math.round(distance)}m
          </div>
          {liveDelta && (
            <div
              className={`rounded-md border px-2 py-0.5 text-xs font-black ${
                liveDelta.isAhead
                  ? 'border-success/30 bg-success/10 text-success'
                  : 'border-destructive/30 bg-destructive/10 text-destructive'
              }`}
            >
              PB {liveDelta.deltaSec <= 0 ? '' : '+'}
              {liveDelta.deltaSec.toFixed(2)}s
            </div>
          )}
        </div>

        {/* Start / Gameover Overlays */}
        {status === 'idle' && (
          <div className="absolute inset-0 bg-background/80 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center text-foreground">
            <div className="text-3xl font-black mb-2">3D VOXEL RUNNER</div>
            <p className="text-sm text-muted-foreground max-w-xs mb-6">
              {pickText(loc, { ko: '빛나는 사이버 고속도로를 질주하며 장애물을 피하고 에너지 크리스탈을 획득하세요!', en: 'Sprint along the cyber highway, evade laser barriers, and gather energy crystals!', ja: "光るサイバーハイウェイを駆け抜け、障害物をかわしてエネルギークリスタルを集めよう！", zh: "在闪耀的赛博高速上飞驰，躲避障碍，收集能量水晶！", fr: "Foncez sur l’autoroute cyber, évitez les barrières laser et ramassez des cristaux d’énergie !", es: "¡Corre por la autopista cibernética, esquiva las barreras láser y recoge cristales de energía!" })}
            </p>
            <button
              onClick={startGame}
              className="px-6 py-3 rounded-xl bg-primary text-primary-foreground font-bold shadow-lg hover:scale-105 transition-transform"
            >
              {pickText(loc, { ko: '달리기 시작', en: 'START RUNNING', ja: "スタート", zh: "开始奔跑", fr: "COMMENCER", es: "EMPEZAR" })}
            </button>
          </div>
        )}

        {/* Emberdeep-Grade In-Viewport Mobile Touch Controls */}
        {status === "playing" && (
          <ArcadeTouchControls
            showDPad={true}
            dPadMode="horizontal-only"
            onDirection={(dir, active) => {
              if (!active) return;
              if (dir === "left") handleAction("left");
              else if (dir === "right") handleAction("right");
            }}
            actions={[
              {
                id: "jump",
                label: pickText(loc, { ko: "점프", en: "JUMP", ja: "ジャンプ", zh: "跳跃", fr: "SAUT", es: "SALTAR" }),
                variant: "primary",
                onPress: () => handleAction("jump"),
              },
              {
                id: "slide",
                label: pickText(loc, { ko: "슬라이드", en: "SLIDE", ja: "スライド", zh: "滑铲", fr: "GLISSER", es: "DESLIZAR" }),
                variant: "warning",
                onPress: () => handleAction("duck"),
              },
            ]}
          />
        )}
      </div>
    </div>
  );
}
