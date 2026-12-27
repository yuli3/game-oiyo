import { useGameText } from "../../lib/games/game-text";
import { useRunRecord } from "../../lib/games/use-run-record";
import { STACK_TOWER_TEXT } from "../../lib/games/text/stack-tower";
import { useState, useEffect, useRef, useCallback } from 'react';
import StackTowerScene from './StackTowerScene';
import { useArcadePortal } from '../../lib/games/arcade-portal';
import { MobileHapticsPro } from '../../lib/games/engine-suite-unified';
import { createInputGenerosity } from '../../lib/games/input-generosity';
import {
  type TowerBlock,
  type MovingBlock,
  type CutPiece,
  INITIAL_SIZE,
  sliceBlock,
  updateMovingBlock,
  createInitialMovingBlock,
} from '../../lib/games/stack-tower';
import { Trophy, RotateCcw, Volume2, VolumeX, Sparkles, Maximize2, Minimize2, Share2 } from 'lucide-react';
import { celebrate } from '../../lib/games/celebration';
import { STACK_TOWER_UI_SPRITES } from '../../lib/games/sprites';
import {
  createShareCardCanvas,
  copyShareCardToClipboard,
  downloadShareCard,
} from '../../lib/games/share-card';
import { pickText } from "../../lib/games/pick-text";

interface FallingPiece extends CutPiece {
  vy: number;
  rotX: number;
  rotZ: number;
}

const STORAGE_KEY = 'oiyo_stack_tower_high_score';

export default function StackTower({ locale = 'ko' }: { locale?: string }) {
  const { isImmersive, containerRef, togglePortal, labels: portalLabels } = useArcadePortal({ locale: (locale as any) || 'ko' });
  const [status, setStatus] = useState<'idle' | 'playing' | 'gameover'>('idle');
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [shareCopied, setShareCopied] = useState(false);
  useRunRecord("stack-tower", status === 'gameover', score);
  const [audioEnabled, setAudioEnabled] = useState(() => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = localStorage.getItem('stack_tower_sound_enabled');
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('stack_tower_sound_enabled', String(audioEnabled));
    } catch {
      // SSR-safe fallback
    }
  }, [audioEnabled]);

  const [perfectFlash, setPerfectFlash] = useState(false);
  const [cutShake, setCutShake] = useState(false);
  const [comboBanner, setComboBanner] = useState<string | null>(null);

  const baseBlock: TowerBlock = {
    x: 0,
    y: 0,
    z: 0,
    width: INITIAL_SIZE,
    depth: INITIAL_SIZE,
    color: 'hsl(200, 80%, 55%)',
  };

  const [blocks, setBlocks] = useState<TowerBlock[]>([baseBlock]);
  const [movingBlock, setMovingBlock] = useState<MovingBlock | null>(null);
  const [fallingPieces, setFallingPieces] = useState<FallingPiece[]>([]);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);
  const inputGenerosityRef = useRef(createInputGenerosity());

  // Load high score
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setHighScore(parseInt(saved, 10) || 0);
    } catch {
      // storage unavailable
    }
  }, []);

  // Web Audio chime with multi-layered sound design
  const playSound = useCallback((type: 'drop' | 'perfect' | 'gameover', comboLevel = 0) => {
    if (!audioEnabled) return;
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') ctx.resume();

      const now = ctx.currentTime;
      if (type === 'perfect') {
        const baseFreq = 440 * Math.pow(2, (comboLevel % 12) / 12);
        // Layer 1: Core bell
        const osc1 = ctx.createOscillator();
        const gain1 = ctx.createGain();
        osc1.type = 'triangle';
        osc1.frequency.setValueAtTime(baseFreq, now);
        osc1.frequency.exponentialRampToValueAtTime(baseFreq * 1.5, now + 0.18);
        gain1.gain.setValueAtTime(0.2, now);
        gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
        osc1.connect(gain1).connect(ctx.destination);
        osc1.start(now);
        osc1.stop(now + 0.25);

        // Layer 2: Harmonic Sparkle
        const osc2 = ctx.createOscillator();
        const gain2 = ctx.createGain();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(baseFreq * 3.8, now);
        gain2.gain.setValueAtTime(0.08, now);
        gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc2.connect(gain2).connect(ctx.destination);
        osc2.start(now);
        osc2.stop(now + 0.16);
      } else if (type === 'drop') {
        // Layer 1: Mid tap
        const osc1 = ctx.createOscillator();
        const gain1 = ctx.createGain();
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(320, now);
        gain1.gain.setValueAtTime(0.15, now);
        gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc1.connect(gain1).connect(ctx.destination);
        osc1.start(now);
        osc1.stop(now + 0.12);

        // Layer 2: Sub-bass cut impact
        const osc2 = ctx.createOscillator();
        const gain2 = ctx.createGain();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(95, now);
        osc2.frequency.exponentialRampToValueAtTime(45, now + 0.1);
        gain2.gain.setValueAtTime(0.18, now);
        gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        osc2.connect(gain2).connect(ctx.destination);
        osc2.start(now);
        osc2.stop(now + 0.1);
      } else if (type === 'gameover') {
        // Layer 1: Descending saw
        const osc1 = ctx.createOscillator();
        const gain1 = ctx.createGain();
        osc1.type = 'sawtooth';
        osc1.frequency.setValueAtTime(220, now);
        osc1.frequency.exponentialRampToValueAtTime(80, now + 0.4);
        gain1.gain.setValueAtTime(0.25, now);
        gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        osc1.connect(gain1).connect(ctx.destination);
        osc1.start(now);
        osc1.stop(now + 0.45);

        // Layer 2: Sub rumble
        const osc2 = ctx.createOscillator();
        const gain2 = ctx.createGain();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(65, now);
        osc2.frequency.exponentialRampToValueAtTime(35, now + 0.4);
        gain2.gain.setValueAtTime(0.25, now);
        gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        osc2.connect(gain2).connect(ctx.destination);
        osc2.start(now);
        osc2.stop(now + 0.45);
      }
    } catch {
      // audio disabled/failed
    }
  }, [audioEnabled]);

  // Start game
  const startGame = useCallback(() => {
    const initBlocks = [baseBlock];
    setBlocks(initBlocks);
    setScore(0);
    setCombo(0);
    setFallingPieces([]);
    setMovingBlock(createInitialMovingBlock(initBlocks[0], 0));
    setStatus('playing');
    lastTimeRef.current = performance.now();
  }, [baseBlock]);

  // Place block on tap / click with input buffering
  const placeBlock = useCallback(() => {
    inputGenerosityRef.current.bufferPress('place', 0.14);
    if (status !== 'playing' || !movingBlock) return;

    const top = blocks[blocks.length - 1];
    const res = sliceBlock(movingBlock, top, blocks.length - 1);

    if (!res.success) {
      // Missed tower completely
      setStatus('gameover');
      setMovingBlock(null);
      playSound('gameover');
      MobileHapticsPro.heavy();
      setCutShake(true);
      setTimeout(() => setCutShake(false), 350);
      if (score > highScore) {
        setHighScore(score);
        try { localStorage.setItem(STORAGE_KEY, String(score)); } catch { /* ignore */ }
        if (containerRef.current) celebrate(containerRef.current, { preset: "stardust" });
      }
      return;
    }

    const nextScore = score + 1;
    setScore(nextScore);

    if (res.isPerfect) {
      const nextCombo = combo + 1;
      setCombo(nextCombo);
      playSound('perfect', nextCombo);
      MobileHapticsPro.success();
      setPerfectFlash(true);
      setComboBanner(`PERFECT! x${nextCombo}`);
      setTimeout(() => setPerfectFlash(false), 300);
      setTimeout(() => setComboBanner(null), 700);
    } else {
      setCombo(0);
      playSound('drop');
      MobileHapticsPro.impact();
      setCutShake(true);
      setTimeout(() => setCutShake(false), 160);
    }

    const nextBlocks = [...blocks, res.placedBlock!];
    setBlocks(nextBlocks);

    if (res.cutPiece) {
      setFallingPieces((prev) => [
        ...prev.slice(-6),
        {
          ...res.cutPiece!,
          vy: 0,
          rotX: (Math.random() - 0.5) * 0.2,
          rotZ: (Math.random() - 0.5) * 0.2,
        },
      ]);
    }

    // Spawn next moving block
    setMovingBlock(createInitialMovingBlock(res.placedBlock!, nextBlocks.length - 1));
  }, [status, movingBlock, blocks, score, combo, highScore, playSound]);

  // Main game loop (moving block animation & falling debris)
  useEffect(() => {
    if (status !== 'playing') return;

    let active = true;
    const loop = (time: number) => {
      if (!active) return;
      const delta = Math.min((time - lastTimeRef.current) / 1000, 0.05);
      lastTimeRef.current = time;

      setMovingBlock((prev) => (prev ? updateMovingBlock(prev, delta) : null));

      setFallingPieces((prev) =>
        prev
          .map((p) => ({
            ...p,
            y: p.y + p.vy * delta,
            vy: p.vy - 18 * delta,
            rotX: p.rotX + 2 * delta,
            rotZ: p.rotZ + 2 * delta,
          }))
          .filter((p) => p.y > -15)
      );

      animFrameRef.current = requestAnimationFrame(loop);
    };

    lastTimeRef.current = performance.now();
    animFrameRef.current = requestAnimationFrame(loop);

    return () => {
      active = false;
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [status]);

  // Keyboard control (Spacebar, F portal, M audio)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (status === 'playing') {
          placeBlock();
        } else if (status === 'idle' || status === 'gameover') {
          startGame();
        }
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        void togglePortal();
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        setAudioEnabled((v) => !v);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [status, placeBlock, startGame, togglePortal]);

  const handleShareCard = useCallback(async () => {
    const isNewBest = score >= highScore && score > 0;
    const canvas = createShareCardCanvas({
      title: "Stack Tower 3D",
      subtitle: isNewBest ? "New Tower Apex Record!" : "3D Skyscraper Run",
      score: `${score} Floors`,
      slug: "stack-tower",
      customStats: [
        { label: "Height", value: `${score} Blocks` },
        { label: "High Score", value: `${Math.max(highScore, score)} Floors` },
        { label: "Combo", value: `${combo} Perfects` },
      ],
    });
    const ok = await copyShareCardToClipboard(canvas);
    if (ok) {
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2000);
    } else {
      downloadShareCard(canvas, `stack-tower-${score}.png`);
    }
  }, [score, highScore, combo]);

  const isKo = locale === 'ko';
  const { t: tx } = useGameText(STACK_TOWER_TEXT, locale);

  return (
    <div
      ref={containerRef}
      className={`max-w-2xl mx-auto p-4 sm:p-6 space-y-4 transition-all duration-300 ${
        isImmersive ? 'fixed inset-0 z-50 flex flex-col items-center justify-center bg-background overflow-y-auto p-4 max-w-none' : ''
      }`}
    >
      {/* Header bar */}
      <div className="flex items-center justify-between bg-card border border-border p-4 rounded-xl shadow-xs">
        <div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-foreground flex items-center gap-2">
            <span>3D Stack Tower</span>
            {combo > 1 && (
              <span className="text-xs bg-warning/10 text-warning border border-warning/30 px-2 py-0.5 rounded-full font-bold flex items-center gap-1 animate-pulse">
                <Sparkles className="w-3 h-3" />
                {combo} COMBO!
              </span>
            )}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {pickText(locale, { ko: '화면을 탭하거나 스페이스바를 눌러 블록을 정확히 쌓으세요', en: 'Tap screen or press Spacebar to stack blocks perfectly', ja: "画面をタップかスペースキーでぴったり積もう", zh: "点击屏幕或按空格键，把方块叠整齐", fr: "Touchez l’écran ou appuyez sur Espace pour empiler parfaitement", es: "Toca la pantalla o pulsa Espacio para apilar a la perfección" })}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAudioEnabled(!audioEnabled)}
            className="flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-bold text-foreground shadow-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label={!audioEnabled ? portalLabels.unmute : portalLabels.mute}
            title={!audioEnabled ? portalLabels.unmute : portalLabels.mute}
          >
            {!audioEnabled ? <VolumeX className="w-4 h-4 text-muted-foreground" /> : <Volume2 className="w-4 h-4 text-primary" />}
            <span className="sr-only">{!audioEnabled ? portalLabels.unmute : portalLabels.mute}</span>
          </button>
          <button
            type="button"
            onClick={togglePortal}
            className="flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-bold text-foreground shadow-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label={isImmersive ? portalLabels.exit : portalLabels.enter}
            title={isImmersive ? portalLabels.exit : portalLabels.enter}
          >
            {isImmersive ? <Minimize2 className="w-4 h-4 text-primary" /> : <Maximize2 className="w-4 h-4" />}
            <span className="sr-only">{isImmersive ? portalLabels.exit : portalLabels.enter}</span>
          </button>
        </div>
      </div>

      {/* Main 3D Canvas Area */}
      <div
        className={`relative cursor-pointer rounded-2xl overflow-hidden shadow-lg border border-border group transition-transform duration-100 ${cutShake ? 'translate-x-1 -rotate-1' : ''}`}
        onClick={() => {
          if (status === 'playing') placeBlock();
          else if (status === 'idle' || status === 'gameover') startGame();
        }}
      >
        <StackTowerScene
          blocks={blocks}
          movingBlock={movingBlock}
          fallingPieces={fallingPieces}
          status={status}
        />

        {/* Live Score Overlay */}
        <div className="absolute top-4 left-4 pointer-events-none">
          <div className="flex items-center gap-2">
            <img src={STACK_TOWER_UI_SPRITES.slab} alt="" className="size-8 object-contain drop-shadow" />
            <div className="text-4xl sm:text-5xl font-black text-white/90 drop-shadow-md">
              {score}
            </div>
            {combo > 1 && (
              <div className="flex items-center gap-1 bg-warning/20 border border-warning/40 px-2 py-0.5 rounded-full text-xs font-black text-warning">
                <img src={STACK_TOWER_UI_SPRITES.crown} alt="" className="size-3.5 object-contain" />
                <span>x{combo}</span>
              </div>
            )}
          </div>
          <div className="text-xs font-semibold text-white/60 tracking-wider uppercase mt-1 flex items-center gap-1">
            <Trophy className="w-3 h-3 text-warning" />
            BEST: {highScore}
          </div>
        </div>

        {/* Floating Combo Popup */}
        {comboBanner && (
          <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-30 animate-in fade-in zoom-in-75 duration-200">
            <div className="px-5 py-2 rounded-2xl bg-gradient-to-r from-warning/90 to-warning/70 text-warning-foreground font-black text-xl sm:text-2xl shadow-xl border-2 border-white/60 tracking-wider uppercase flex items-center gap-2 backdrop-blur-xs">
              <Sparkles className="size-5 text-warning-foreground" />
              <span>{comboBanner}</span>
            </div>
          </div>
        )}

        {/* Perfect Placement Pulse Effect */}
        {perfectFlash && (
          <div className="absolute inset-0 bg-white/20 pointer-events-none animate-out fade-out duration-300" />
        )}

        {/* Start / Gameover Overlays */}
        {status === 'idle' && (
          <div className="absolute inset-0 bg-black/50 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center text-white">
            <div className="text-3xl font-black mb-2">3D STACK TOWER</div>
            <p className="text-sm text-white/80 max-w-xs mb-6">
              {pickText(locale, { ko: '움직이는 블록을 아래 타워에 오차 없이 맞추세요. 연속 퍼펙트 시 콤보 보너스!', en: 'Stack the sliding blocks without missing. Consecutive perfect drops unleash combo bonuses!', ja: "動くブロックをずらさずに積もう。ぴったりが続くとコンボボーナス！", zh: "把滑动的方块叠稳不要偏。连续完美落下会触发连击奖励！", fr: "Empilez les blocs sans les décaler. Les poses parfaites d’affilée donnent des bonus de combo !", es: "Apila los bloques sin fallar. ¡Los aciertos perfectos seguidos dan bonus de combo!" })}
            </p>
            <button
              onClick={(e) => {
                e.stopPropagation();
                startGame();
              }}
              className="px-6 py-3 rounded-xl bg-primary text-primary-foreground font-bold shadow-lg hover:scale-105 transition-transform"
            >
              {pickText(locale, { ko: '게임 시작 (스페이스 / 탭)', en: 'START GAME (Space / Tap)', ja: "ゲーム開始（スペース / タップ）", zh: "开始游戏（空格 / 点击）", fr: "JOUER (Espace / toucher)", es: "EMPEZAR (Espacio / tocar)" })}
            </button>
          </div>
        )}

        {status === 'gameover' && (
          <div className="absolute inset-0 bg-black/60 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center text-white animate-in fade-in duration-200">
            <img src={STACK_TOWER_UI_SPRITES.trophy} alt="" className="size-14 object-contain mb-2 animate-bounce drop-shadow-md" />
            <div className="text-destructive text-xs font-bold tracking-widest uppercase mb-1">
              GAME OVER
            </div>
            <div className="text-4xl font-black mb-2">{score} FLOORS</div>
            <p className="text-xs text-white/70 mb-6">
              {score >= highScore && score > 0
                ? (pickText(locale, { ko: '🎉 최고 기록 갱신!', en: '🎉 New High Score!', ja: "🎉 ハイスコア更新！", zh: "🎉 新纪录！", fr: "🎉 Nouveau record !", es: "🎉 ¡Nuevo récord!" }))
                : (pickText(locale, { ko: `최고 기록: ${highScore}층`, en: `Personal Best: ${highScore}`, ja: `自己ベスト: ${highScore}`, zh: `个人最佳：${highScore}`, fr: `Record personnel : ${highScore}`, es: `Mejor marca: ${highScore}` }))}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void handleShareCard();
                }}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-primary/50 bg-primary/20 px-4 py-2.5 text-xs font-bold text-primary transition-colors hover:bg-primary/30 active:scale-95"
              >
                <Share2 className="w-4 h-4" />
                <span>{shareCopied ? tx("복사됨!") : tx("공유 카드")}</span>
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  startGame();
                }}
                className="px-6 py-3 rounded-xl bg-primary text-primary-foreground font-bold shadow-lg hover:scale-105 transition-transform flex items-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                {pickText(locale, { ko: '다시 도전하기', en: 'PLAY AGAIN', ja: "もう一度遊ぶ", zh: "再玩一次", fr: "REJOUER", es: "JUGAR DE NUEVO" })}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Instructions footer */}
      <div className="grid grid-cols-3 gap-2 text-center text-xs text-muted-foreground bg-card p-3 rounded-xl border border-border">
        <div>
          <span className="font-semibold text-foreground">Tap / Space</span>: {tx("블록 배치")}
        </div>
        <div>
          <span className="font-semibold text-foreground">Perfect</span>: {tx("콤보 가산점")}
        </div>
        <div>
          <span className="font-semibold text-foreground">Slice</span>: {tx("빗나간 부분 절단")}
        </div>
      </div>
    </div>
  );
}
