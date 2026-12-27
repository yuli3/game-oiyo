import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import {
  useDynamicDifficultyPro,
  useCardTiltPro,
  MobileHapticsPro,
  useGameJuicePro,
  RetroChiptuneSynth,
  getRetroChiptuneBgm,
} from '@/lib/games/engine-suite-unified';
import {
  VampireSurvivorEngine,
  UPGRADE_CATALOG,
  type UpgradeId,
  type VampireSurvivorState,
} from '@/lib/games/vampire-survivor';
import { FloatingJoystick } from '@/lib/games/floating-joystick';
import { triggerHaptic } from '@/lib/games/juice-engine';
import { GameJuice } from '@/lib/games/game-juice';
import { playSyntheticTone } from '@/lib/games/audio-mixer';
import { useArcadePortal } from '@/lib/games/arcade-portal';
import { celebrate } from '@/lib/games/celebration';
import { loadHighScore, saveHighScore } from '@/lib/games/game-save';
import { VAMPIRE_SURVIVOR_SPRITES } from '@/lib/games/sprites';
import { drawSprite } from '@/lib/games/pixel-kit';
import { BAT_A, BAT_B, GEM, GEM_GREEN, GEM_RED, GHOST, GOLEM, GRAVE_TILE, GRAVESTONE, KNIFE, MAGE, SKELETON, SPARK_BOLT, TOME } from '@/lib/games/pixel-sprites';
import {
  createShareCardCanvas,
  copyShareCardToClipboard,
  downloadShareCard,
} from '@/lib/games/share-card';
import { Maximize2, Minimize2, Share2, Check, Volume2, VolumeX } from 'lucide-react';
import { pickText } from "../../lib/games/pick-text";

function TiltSurvivorButton({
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
      title={title}
      aria-label={ariaLabel || title}
      onClick={() => {
        triggerPop(0.12);
        onClick?.();
      }}
      disabled={disabled}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      className={`transition-all duration-150 transform-(--card-tilt) will-change-transform ${className}`}
      style={{ '--card-tilt': transformCss || 'none' } as React.CSSProperties}
    >
      {children}
    </button>
  );
}

interface VampireSurvivorProps {
  locale?: string;
}

export default function VampireSurvivor({ locale = 'ko' }: VampireSurvivorProps) {
  const { isImmersive, containerRef, togglePortal } = useArcadePortal({ locale: locale as any });
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const engineRef = useRef<VampireSurvivorEngine>(new VampireSurvivorEngine(2400));
  const joystickRef = useRef<FloatingJoystick>(new FloatingJoystick({ maxRadius: 50, deadzone: 8 }));
  const keysPressedRef = useRef<Record<string, boolean>>({});

  const [gameState, setGameState] = useState<VampireSurvivorState['gameState']>('playing');
  const [highScore, setHighScore] = useState(() => loadHighScore('vampire-survivor', 0));
  const [isCopied, setIsCopied] = useState(false);
  const [hud, setHud] = useState({
    hp: 100,
    maxHp: 100,
    level: 1,
    xp: 0,
    nextXp: 40,
    kills: 0,
    survivalTime: 0,
    offeredUpgrades: [] as UpgradeId[],
    upgrades: {} as Record<UpgradeId, number>,
  });

  const handleShareScore = useCallback(async () => {
    MobileHapticsPro.mediumImpact();
    try {
      const mins = Math.floor(hud.survivalTime / 60);
      const secs = hud.survivalTime % 60;
      const timeStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
      const canvas = await createShareCardCanvas({
        title: pickText(locale, { ko: '나이트 호드', en: 'Night Horde', ja: "ナイトホード", zh: "夜行魔群", fr: "Horde nocturne", es: "Horda nocturna" }),
        slug: 'night-horde',
        score: `${timeStr} (${hud.kills} Kills)`,
        subtitle: pickText(locale, { ko: `생존 레벨 Lv.${hud.level} 달성!`, en: `Reached Level ${hud.level}!`, ja: `レベル${hud.level}に到達！`, zh: `达到 ${hud.level} 级！`, fr: `Niveau ${hud.level} atteint !`, es: `¡Nivel ${hud.level} alcanzado!` }),
      });
      const copied = await copyShareCardToClipboard(canvas);
      if (copied) {
        setIsCopied(true);
        setTimeout(() => setIsCopied(false), 2000);
      } else {
        downloadShareCard(canvas, 'vampire-survivor-score.png');
      }
    } catch {
      // fallback
    }
  }, [locale, hud.survivalTime, hud.kills, hud.level]);

  const [joystickVisual, setJoystickVisual] = useState<{
    active: boolean;
    ox: number;
    oy: number;
    cx: number;
    cy: number;
  }>({ active: false, ox: 0, oy: 0, cx: 0, cy: 0 });

  const { addTrauma, shakeCssVars } = useGameJuicePro();
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Retro Chiptune BGM loop
  useEffect(() => {
    const bgm = getRetroChiptuneBgm();
    if (soundEnabled && gameState === 'playing') {
      bgm.playTheme('gothic-rogue');
    } else {
      bgm.stop();
    }
    return () => {
      bgm.stop();
    };
  }, [soundEnabled, gameState]);
  const juiceRef = useRef(new GameJuice(512));
  const lastKillsRef = useRef<number>(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const lastHpRef = useRef<number>(100);

  const { modifiers, reportAction, reportHit, reportDeath, updateTime: updateDdaTime } =
    useDynamicDifficultyPro();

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

  // Keyboard listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      keysPressedRef.current[e.key.toLowerCase()] = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysPressedRef.current[e.key.toLowerCase()] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Touch & Pointer controls for Floating Joystick
  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    joystickRef.current.start(e.pointerId, x, y);
    setJoystickVisual({
      active: true,
      ox: x,
      oy: y,
      cx: x,
      cy: y,
    });
  }, []);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (joystickRef.current.move(e.pointerId, x, y)) {
      const s = joystickRef.current.getState();
      setJoystickVisual({
        active: true,
        ox: s.originX,
        oy: s.originY,
        cx: s.currentX,
        cy: s.currentY,
      });
    }
  }, []);

  const handlePointerUp = useCallback((e: React.PointerEvent) => {
    if (joystickRef.current.end(e.pointerId)) {
      setJoystickVisual((prev) => ({ ...prev, active: false }));
    }
  }, []);

  // Choose Upgrade callback
  const handleSelectUpgrade = (upgradeId: UpgradeId) => {
    const engine = engineRef.current;
    engine.chooseUpgrade(upgradeId);
    reportAction();

    if (audioCtxRef.current) {
      playSyntheticTone(audioCtxRef.current, { freq: 587.33, duration: 0.1, type: 'triangle', gain: 0.2 });
      setTimeout(() => {
        if (audioCtxRef.current) {
          playSyntheticTone(audioCtxRef.current, { freq: 880.0, duration: 0.15, type: 'triangle', gain: 0.25 });
        }
      }, 100);
    }
    triggerHaptic('success');

    const s = engine.getState();
    setGameState(s.gameState);
    setHud({
      hp: s.playerHp,
      maxHp: s.playerMaxHp,
      level: s.playerLevel,
      xp: s.playerXp,
      nextXp: s.nextLevelXp,
      kills: s.killCount,
      survivalTime: Math.floor(s.survivalTime),
      offeredUpgrades: s.offeredUpgrades,
      upgrades: { ...s.upgrades },
    });
  };

  const handleRestart = () => {
    const engine = engineRef.current;
    engine.restart();
    lastHpRef.current = 100;
    const s = engine.getState();
    setGameState(s.gameState);
    setHud({
      hp: s.playerHp,
      maxHp: s.playerMaxHp,
      level: s.playerLevel,
      xp: s.playerXp,
      nextXp: s.nextLevelXp,
      kills: s.killCount,
      survivalTime: 0,
      offeredUpgrades: [],
      upgrades: { ...s.upgrades },
    });
  };

  // Main 60fps Game & Canvas Loop
  useEffect(() => {
    let animId: number;
    let lastTime = performance.now();
    let hudTimer = 0;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const loop = (time: number) => {
      const dt = Math.min(0.05, (time - lastTime) / 1000);
      lastTime = time;

      const engine = engineRef.current;
      const curState = engine.getState();

      // GameJuice step (Screen Shake, Hit-Stop, Particles, Combat Text)
      const effectiveDt = juiceRef.current.update(dt);
      const isFrozen = juiceRef.current.hitStop.isFreezing();

      if (curState.gameState === 'playing' && !isFrozen) {
        // Compute movement input: Joystick or Keyboard
        let vx = 0;
        let vy = 0;

        const jState = joystickRef.current.getState();
        if (jState.active && jState.intensity > 0) {
          vx = jState.vectorX;
          vy = jState.vectorY;
        } else {
          const keys = keysPressedRef.current;
          if (keys['w'] || keys['arrowup']) vy -= 1;
          if (keys['s'] || keys['arrowdown']) vy += 1;
          if (keys['a'] || keys['arrowleft']) vx -= 1;
          if (keys['d'] || keys['arrowright']) vx += 1;
        }

        engine.movePlayer(vx, vy, effectiveDt);
        engine.update(effectiveDt);
        updateDdaTime(effectiveDt);

        // Throttle React state updates to ~10Hz
        hudTimer += dt;
        if (hudTimer > 0.1 || curState.gameState !== 'playing') {
          hudTimer = 0;
          const s = engine.getState();

          // HP 감소 감지 시 묵직한 타격감(피격 히트스톱, 셰이크, 파티클, 팝업)
          if (s.playerHp < lastHpRef.current) {
            reportHit();
            addTrauma(0.35);
            MobileHapticsPro.heavyImpact();
            juiceRef.current.impact(s.playerX, s.playerY, 'heavy', '-HP');
          }
          lastHpRef.current = s.playerHp;

          // 킬 수 증가 감지 시 스파크 비산 & 콤보 팝업 & 타격 사운드
          if (s.killCount > lastKillsRef.current) {
            const killsDiff = s.killCount - lastKillsRef.current;
            juiceRef.current.impact(s.playerX, s.playerY, killsDiff >= 3 ? 'heavy' : 'medium', `+${killsDiff} KILL!`);
          }
          lastKillsRef.current = s.killCount;

          if (s.gameState !== gameState) {
            setGameState(s.gameState);
            if (s.gameState === 'level_up') {
              addTrauma(0.3);
              if (audioCtxRef.current) {
                RetroChiptuneSynth.playPowerup(audioCtxRef.current);
              }
              triggerHaptic('combo');
              MobileHapticsPro.heavyImpact();
              celebrate(containerRef.current, { preset: 'stardust' });
            } else if (s.gameState === 'game_over') {
              addTrauma(0.75);
              if (audioCtxRef.current) {
                RetroChiptuneSynth.playGameOver(audioCtxRef.current);
              }
              triggerHaptic('heavy');
              MobileHapticsPro.warningPattern();
              reportDeath();
              const { isNewBest, bestScore } = saveHighScore('vampire-survivor', s.killCount);
              if (isNewBest) setHighScore(bestScore);
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('oiyo:game-score', { detail: { slug: 'night-horde', score: s.killCount } }));
              }
              if (s.survivalTime >= 60 || s.killCount >= 30) {
                celebrate(containerRef.current, { preset: 'stardust' });
              }
            }
          }
          setHud({
            hp: s.playerHp,
            maxHp: s.playerMaxHp,
            level: s.playerLevel,
            xp: s.playerXp,
            nextXp: s.nextLevelXp,
            kills: s.killCount,
            survivalTime: Math.floor(s.survivalTime),
            offeredUpgrades: s.offeredUpgrades,
            upgrades: { ...s.upgrades },
          });
        }
      }

      // Render Canvas
      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      // Camera coordinates (centered on player)
      const p = engine.getState();
      const camX = p.playerX - width / 2;
      const camY = p.playerY - height / 2;

      ctx.save();
      juiceRef.current.camera.applyToContext(ctx, width / 2, height / 2);
      ctx.translate(-camX, -camY);

      // 1. Graveyard floor: 64px pixel tiles + seeded gravestones
      const tile = 64;
      const tx0 = Math.floor(camX / tile) - 1;
      const ty0 = Math.floor(camY / tile) - 1;
      const tx1 = Math.ceil((camX + width) / tile) + 1;
      const ty1 = Math.ceil((camY + height) / tile) + 1;
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          drawSprite(ctx, GRAVE_TILE, tx * tile, ty * tile, { scale: 4, center: false, flipX: false });
        }
      }
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          const hsh = ((tx * 73856093) ^ (ty * 19349663)) >>> 0;
          if (hsh % 11 === 0) drawSprite(ctx, GRAVESTONE, tx * tile + 20 + (hsh % 24), ty * tile + 24 + ((hsh >>> 4) % 20), { scale: 3 });
        }
      }

      // 2. Arena Boundary
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.4)';
      ctx.lineWidth = 4;
      ctx.strokeRect(0, 0, p.arenaWidth, p.arenaHeight);

      // 3. Garlic Aura
      if (p.upgrades.garlic_aura > 0) {
        const auraRadius = 60 + p.upgrades.garlic_aura * 15;
        const pulse = 1 + Math.sin(time * 0.005) * 0.05;
        ctx.beginPath();
        ctx.arc(p.playerX, p.playerY, auraRadius * pulse, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(34, 197, 94, 0.12)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(34, 197, 94, 0.35)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // 4. Orbiting tomes
      const books = engine.getBibleBookPositions();
      for (const b of books) drawSprite(ctx, TOME, b.x, b.y, { scale: 2 });

      // 5. XP Gems
      for (const gem of engine.gems) {
        drawSprite(ctx, gem.color === 'red' ? GEM_RED : gem.color === 'green' ? GEM_GREEN : GEM, gem.x, gem.y, { scale: 2 });
      }

      // 6. Projectiles
      for (const proj of engine.projectiles) {
        if (proj.type === 'missile') {
          drawSprite(ctx, SPARK_BOLT, proj.x, proj.y, { scale: 3 });
        } else if (proj.type === 'knife') {
          drawSprite(ctx, KNIFE, proj.x, proj.y, { scale: 2, rotate: Math.atan2(proj.vy, proj.vx) });
        } else if (proj.type === 'lightning') {
          ctx.save();
          ctx.fillStyle = '#fde047';
          const zx = Math.round(proj.x);
          const zy = Math.round(proj.y);
          ctx.fillRect(zx - 2, zy - 30, 4, 10);
          ctx.fillRect(zx + 2, zy - 22, 4, 10);
          ctx.fillRect(zx - 2, zy - 14, 4, 14);
          ctx.restore();
        }
      }

      // 7. Enemies (pixel sprites, flip to face the hero)
      const flap = Math.floor(time / 140) % 2 === 0;
      for (const enemy of engine.enemies) {
        const flipX = enemy.x > p.playerX;
        const bob = Math.round(Math.sin(time / 200 + enemy.x) * 2);
        if (enemy.type === 'bat') drawSprite(ctx, flap ? BAT_A : BAT_B, enemy.x, enemy.y + bob, { scale: 2, flipX });
        else if (enemy.type === 'skeleton') drawSprite(ctx, SKELETON, enemy.x, enemy.y, { scale: 2, flipX });
        else if (enemy.type === 'ghost') drawSprite(ctx, GHOST, enemy.x, enemy.y + bob, { scale: 2, flipX, alpha: 0.85 });
        else if (enemy.type === 'golem') drawSprite(ctx, GOLEM, enemy.x, enemy.y, { scale: 3, flipX });

        // Mini HP bar for tanky enemies
        if (enemy.maxHp > 30) {
          const hpPct = Math.max(0, enemy.hp / enemy.maxHp);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
          ctx.fillRect(Math.round(enemy.x) - 12, Math.round(enemy.y) - enemy.radius - 12, 24, 4);
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(Math.round(enemy.x) - 12, Math.round(enemy.y) - enemy.radius - 12, Math.round(24 * hpPct), 4);
        }
      }

      // 8. Player Hero: hooded mage, faces where they aim
      const facingLeft = Math.cos(p.playerFacingAngle) < 0;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(Math.round(p.playerX) - 10, Math.round(p.playerY) + 14, 20, 4);
      drawSprite(ctx, MAGE, p.playerX, p.playerY, { scale: 2, flipX: facingLeft });

      // 9. GameJuice Particles & Floating Combat Text
      juiceRef.current.render(ctx);

      ctx.restore();

      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [gameState, addTrauma]);

  // Responsive canvas resize
  useEffect(() => {
    const handleResize = () => {
      if (containerRef.current && canvasRef.current) {
        const width = containerRef.current.clientWidth;
        const height = containerRef.current.clientHeight;
        canvasRef.current.width = width;
        canvasRef.current.height = height;
      }
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const xpPercent = Math.min(100, Math.floor((hud.xp / hud.nextXp) * 100));
  const hpPercent = Math.max(0, Math.min(100, Math.floor((hud.hp / hud.maxHp) * 100)));

  const shakeX = shakeCssVars['--shake-x'];
  const shakeY = shakeCssVars['--shake-y'];
  const shakeRot = shakeCssVars['--shake-rot'];

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`select-none overflow-hidden touch-none font-sans bg-background border border-border transition-all ${
        isImmersive
          ? 'fixed inset-0 z-50 w-screen h-screen rounded-none'
          : 'relative w-full h-150 rounded-xl shadow-2xl'
      } translate-x-(--shake-x) translate-y-(--shake-y) rotate-(--shake-rot)`}
      style={
        {
          '--shake-x': shakeX,
          '--shake-y': shakeY,
          '--shake-rot': shakeRot,
        } as React.CSSProperties
      }
    >
      {/* 2D Viewport Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 block w-full h-full" />

      {/* Top HUD: XP Bar */}
      <div className="absolute top-0 left-0 right-0 h-3 bg-muted z-10">
        <div
          className="h-full bg-primary transition-all duration-150 w-(--xp-w)"
          style={{ '--xp-w': `${xpPercent}%` } as React.CSSProperties}
        />
      </div>

      {/* Stats Bar */}
      <div className="absolute top-4 left-4 right-4 flex items-center justify-between pointer-events-none z-10">
        <div className="flex items-center gap-2 sm:gap-3 bg-card/85 backdrop-blur-sm px-3 py-1.5 rounded-lg border border-border text-xs text-foreground font-mono">
          <span className="font-bold text-primary">Lv.{hud.level}</span>
          <span>⏱️ {formatTime(hud.survivalTime)}</span>
          <span className="inline-flex items-center gap-1">
            <img
              src={VAMPIRE_SURVIVOR_SPRITES.gem}
              alt="Gem"
              className="size-3.5 object-contain select-none pointer-events-none"
            />
            {hud.kills}
          </span>
          <span
            className={`hidden sm:inline-block px-1.5 py-0.5 rounded text-xs font-bold ${
              modifiers.flowCategory === 'frustrated'
                ? 'bg-success/15 text-success'
                : modifiers.flowCategory === 'bored'
                  ? 'bg-destructive/15 text-destructive'
                  : 'bg-primary/15 text-primary'
            }`}
          >
            {modifiers.flowCategory === 'frustrated'
              ? 'DDA: Assist'
              : modifiers.flowCategory === 'bored'
                ? 'DDA: Intense'
                : 'DDA: Flow'}
          </span>
        </div>

        {/* Right Controls: HP bar + Portal / Share buttons */}
        <div className="flex items-center gap-2 pointer-events-auto">
          {/* Player HP Bar */}
          <div className="w-24 sm:w-32 bg-card/85 backdrop-blur-sm p-1.5 rounded-lg border border-border">
            <div className="flex justify-between text-xs font-mono text-muted-foreground mb-1">
              <span>HP</span>
              <span>{hud.hp}/{hud.maxHp}</span>
            </div>
            <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
              <div
                className="h-full bg-destructive transition-all duration-100 w-(--hp-w)"
                style={{ '--hp-w': `${hpPercent}%` } as React.CSSProperties}
              />
            </div>
          </div>

          <TiltSurvivorButton
            onClick={() => setSoundEnabled((prev) => !prev)}
            title={soundEnabled ? (pickText(locale, { ko: '사운드 끄기', en: 'Mute Sound', ja: "サウンドをオフ", zh: "关闭声音", fr: "Couper le son", es: "Silenciar" })) : (pickText(locale, { ko: '사운드 켜기', en: 'Unmute Sound', ja: "サウンドをオン", zh: "开启声音", fr: "Activer le son", es: "Activar sonido" }))}
            className="p-2 rounded-lg bg-card/85 backdrop-blur-sm border border-border text-foreground hover:text-primary hover:border-primary transition-colors"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 text-primary" /> : <VolumeX className="w-4 h-4" />}
          </TiltSurvivorButton>

          <TiltSurvivorButton
            onClick={handleShareScore}
            title={pickText(locale, { ko: '기록 공유', en: 'Share Score', ja: "スコアをシェア", zh: "分享成绩", fr: "Partager le score", es: "Compartir puntuación" })}
            className="p-2 rounded-lg bg-card/85 backdrop-blur-sm border border-border text-foreground hover:text-primary hover:border-primary transition-colors"
          >
            {isCopied ? <Check className="w-4 h-4 text-primary" /> : <Share2 className="w-4 h-4" />}
          </TiltSurvivorButton>

          <TiltSurvivorButton
            onClick={togglePortal}
            title={isImmersive ? '창모드로 복귀' : '100dvh 전체화면 몰입'}
            className="p-2 rounded-lg bg-card/85 backdrop-blur-sm border border-border text-foreground hover:text-primary hover:border-primary transition-colors"
          >
            {isImmersive ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </TiltSurvivorButton>
        </div>
      </div>

      {/* Virtual Floating Joystick Indicator */}
      {joystickVisual.active && (
        <div
          className="absolute pointer-events-none rounded-full border-2 border-primary/40 bg-primary/10 transition-opacity w-24 h-24 left-(--joy-left) top-(--joy-top)"
          style={
            {
              '--joy-left': `${joystickVisual.ox - 48}px`,
              '--joy-top': `${joystickVisual.oy - 48}px`,
            } as React.CSSProperties
          }
        >
          {/* Knob */}
          <div
            className="absolute rounded-full bg-primary shadow-md w-9 h-9 left-(--knob-left) top-(--knob-top)"
            style={
              {
                '--knob-left': `${48 + (joystickVisual.cx - joystickVisual.ox) - 18}px`,
                '--knob-top': `${48 + (joystickVisual.cy - joystickVisual.oy) - 18}px`,
              } as React.CSSProperties
            }
          />
        </div>
      )}

      {/* Controls Hint */}
      <div className="absolute bottom-3 left-4 text-xs text-muted-foreground pointer-events-none bg-card/60 backdrop-blur-xs px-2 py-1 rounded">
        {pickText(locale, { ko: '드래그 / WASD 키로 360° 이동 (자동 발사)', en: 'Drag / WASD keys to move (Auto-aim)', ja: "ドラッグ / WASDで移動（自動照準）", zh: "拖动或用 WASD 移动（自动瞄准）", fr: "Glissez ou utilisez ZQSD/WASD pour bouger (visée auto)", es: "Arrastra o usa WASD para moverte (apuntado automático)" })}
      </div>

      {/* Level Up Upgrade Selection Modal */}
      {gameState === 'level_up' && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in">
          <div className="w-full max-w-md bg-card border border-border rounded-xl p-5 shadow-2xl space-y-4">
            <div className="text-center space-y-1">
              <span className="text-xs font-mono text-primary uppercase tracking-wider">Level Up!</span>
              <h2 className="text-lg font-bold text-foreground">
                {pickText(locale, { ko: '무기 및 패시브 강화 선택', en: 'Select an Upgrade', ja: "強化を選ぶ", zh: "选择强化", fr: "Choisissez une amélioration", es: "Elige una mejora" })}
              </h2>
              <p className="text-xs text-muted-foreground">
                {pickText(locale, { ko: '다음 강화 항목 중 하나를 선택하여 생존력을 높이세요.', en: 'Choose one power to enhance your build.', ja: "強化をひとつ選んでビルドを伸ばしましょう。", zh: "选择一项能力来强化你的配置。", fr: "Choisissez un pouvoir pour renforcer votre build.", es: "Elige un poder para mejorar tu build." })}
              </p>
            </div>

            <div className="space-y-2">
              {hud.offeredUpgrades.map((id) => {
                const def = UPGRADE_CATALOG[id];
                const curLvl = hud.upgrades[id] ?? 0;
                const customSprite =
                  id === 'throwing_knife'
                    ? VAMPIRE_SURVIVOR_SPRITES.knife
                    : id === 'magic_missile'
                      ? VAMPIRE_SURVIVOR_SPRITES.wand
                      : null;

                return (
                  <TiltSurvivorButton
                    key={id}
                    onClick={() => handleSelectUpgrade(id)}
                    className="w-full flex items-center gap-3 p-3 rounded-lg border border-border bg-muted/40 hover:bg-muted/80 hover:border-primary transition-all text-left group"
                  >
                    <div className="size-10 rounded-md bg-background border border-border flex items-center justify-center shrink-0 p-1">
                      {customSprite ? (
                        <img
                          src={customSprite}
                          alt={def.name}
                          className="size-full object-contain filter drop-shadow-xs select-none pointer-events-none"
                          draggable={false}
                        />
                      ) : (
                        <span className="text-2xl">{def.icon}</span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
                          {def.name}
                        </span>
                        <span className="text-xs font-mono text-primary font-bold">
                          {curLvl === 0 ? 'NEW' : `Lv.${curLvl} → Lv.${curLvl + 1}`}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">
                        {def.description}
                      </p>
                    </div>
                  </TiltSurvivorButton>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Game Over Modal */}
      {gameState === 'game_over' && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in zoom-in-95">
          <div className="w-full max-w-sm bg-card border border-border rounded-xl p-6 shadow-2xl text-center space-y-4">
            <div className="flex justify-center">
              <img
                src={VAMPIRE_SURVIVOR_SPRITES.trophy}
                alt="Victory Trophy"
                className="size-16 object-contain drop-shadow-xl animate-bounce select-none pointer-events-none"
                draggable={false}
              />
            </div>
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-primary">
                {pickText(locale, { ko: '원정 기록 정산', en: 'Expedition Summary', ja: "遠征の結果", zh: "远征总结", fr: "Bilan de l’expédition", es: "Resumen de la expedición" })}
              </h2>
              <p className="text-xs text-muted-foreground">
                {pickText(locale, { ko: '마물들의 거대한 파도에 맞서 용맹하게 싸웠습니다.', en: 'You fought valiantly against the horde.', ja: "魔物の大群を相手に勇敢に戦いました。", zh: "你英勇地对抗了怪物大军。", fr: "Vous avez combattu la horde avec bravoure.", es: "Luchaste con valentía contra la horda." })}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 bg-muted/40 p-3 rounded-lg text-xs font-mono">
              <div>
                <span className="text-muted-foreground block">생존 시간</span>
                <span className="text-sm font-bold text-foreground">{formatTime(hud.survivalTime)}</span>
              </div>
              <div>
                <span className="text-muted-foreground block">처치 수</span>
                <span className="text-sm font-bold text-foreground">{hud.kills} 마리</span>
              </div>
            </div>

            <div className="flex gap-2">
              <TiltSurvivorButton
                onClick={handleShareScore}
                className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-lg border border-border bg-muted/40 text-xs font-bold text-foreground hover:bg-muted/80 transition-colors"
              >
                {isCopied ? <Check className="w-4 h-4 text-primary" /> : <Share2 className="w-4 h-4" />}
                <span>{isCopied ? pickText(locale, { ko: '복사됨!', en: 'Copied!', ja: 'コピーしました！', zh: '已复制！', fr: 'Copié !', es: '¡Copiado!' }) : pickText(locale, { ko: '기록 공유', en: 'Share', ja: 'シェア', zh: '分享', fr: 'Partager', es: 'Compartir' })}</span>
              </TiltSurvivorButton>

              <TiltSurvivorButton
                onClick={handleRestart}
                className="flex-1 py-2.5 rounded-lg bg-primary text-primary-foreground font-bold text-xs hover:bg-primary/90 transition-colors"
              >
                {pickText(locale, { ko: '다시 도전하기', en: 'Try Again', ja: "もう一度", zh: "再试一次", fr: "Réessayer", es: "Reintentar" })}
              </TiltSurvivorButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
