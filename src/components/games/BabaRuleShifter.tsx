import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useOutcomeRecord } from "../../lib/games/use-run-record";
import { Button } from '@/components/ui/button';
import {
  BabaRuleShifterEngine,
  BABA_LEVELS,
  type Direction,
  type GridEntity,
  type Rule,
  type EntityType,
} from '@/lib/games/baba-rule-shifter';
import {
  useCardTiltPro,
  MobileHapticsPro,
  useGameJuicePro,
  RetroChiptuneSynth,
  getRetroChiptuneBgm,
} from '@/lib/games/engine-suite-unified';
import { celebrate } from '@/lib/games/celebration';
import { BABA_IS_YOU_SPRITES } from '@/lib/games/sprites';
import {
  loadArcadePassProgress,
  reportMissionProgress,
  saveArcadePassProgress,
} from '@/lib/games/arcade-pass';
import { pickText } from "../../lib/games/pick-text";
import { localName } from "../../lib/games/local-name";

interface BabaRuleShifterProps {
  locale?: string;
}

function TiltDirButton({
  dir,
  label,
  onMove,
}: {
  dir: Direction;
  label: string;
  onMove: (dir: Direction) => void;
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
        onMove(dir);
      }}
      className="flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-card text-foreground font-black shadow-sm transition will-change-transform transform-(--card-tilt) hover:bg-muted active:scale-95"
    >
      {label}
    </button>
  );
}

// Level names are stored as "한국어 (English)"; other pages look the English part up in GAME_NAME_TEXT.
function levelTitle(name: string, locale: string): string {
  const m = /^(.*?)\s*\((.+)\)$/.exec(name);
  if (!m) return name;
  return localName(locale, m[1], m[2]);
}

// The hero noun shows as PUFF on its text tile; the engine id stays "baba".
function ruleWord(word: string): string {
  return word === 'baba' ? 'PUFF' : word.toUpperCase();
}

export default function BabaRuleShifter({ locale = 'ko' }: BabaRuleShifterProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BabaRuleShifterEngine>(new BabaRuleShifterEngine(1));
  const [levelId, setLevelId] = useState(1);
  const [entities, setEntities] = useState<GridEntity[]>(() => [...engineRef.current.getEntities()]);
  const [activeRules, setActiveRules] = useState<Rule[]>(() => [...engineRef.current.getActiveRules()]);
  const [moveCount, setMoveCount] = useState(0);
  const [isWon, setIsWon] = useState(false);
  useOutcomeRecord("rule-blocks", isWon ? "w" : null);
  const [canUndo, setCanUndo] = useState(false);
  const { shakeCssVars, addTrauma } = useGameJuicePro();
  const audioCtxRef = useRef<AudioContext | null>(null);

  // Stardust celebration and arcade pass mission reporting on victory
  useEffect(() => {
    if (isWon) {
      MobileHapticsPro.success();
      if (containerRef.current) {
        celebrate(containerRef.current, { preset: 'stardust' });
      }
      try {
        const dateKey = new Date().toISOString().slice(0, 10);
        const current = loadArcadePassProgress(dateKey);
        const updated = reportMissionProgress(current, 'rule-blocks', 1);
        saveArcadePassProgress(updated);
      } catch {
        // arcade pass fallback
      }
    }
  }, [isWon]);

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

  // Retro Chiptune BGM loop
  useEffect(() => {
    const bgm = getRetroChiptuneBgm();
    if (!isWon) {
      bgm.playTheme('retro-puzzle');
    } else {
      bgm.stop();
    }
    return () => {
      bgm.stop();
    };
  }, [isWon]);

  const syncState = useCallback(() => {
    const engine = engineRef.current;
    setEntities([...engine.getEntities()]);
    setActiveRules([...engine.getActiveRules()]);
    setMoveCount(engine.getMoveCount());
    setIsWon(engine.getIsWon());
    setCanUndo(engine.canUndo());
  }, []);

  // Handle player directional movement
  const handleMove = useCallback((dir: Direction) => {
    const engine = engineRef.current;
    const initialRuleCount = engine.getActiveRules().length;
    const moved = engine.move(dir);

    if (moved) {
      RetroChiptuneSynth.playBlip(audioCtxRef.current);
      MobileHapticsPro.light();

      // Check if rules changed
      const currentRuleCount = engine.getActiveRules().length;
      if (currentRuleCount !== initialRuleCount) {
        RetroChiptuneSynth.playPowerup(audioCtxRef.current);
        addTrauma(0.35);
        MobileHapticsPro.medium();
      }

      if (engine.getIsWon()) {
        RetroChiptuneSynth.playPowerup(audioCtxRef.current, 0.12);
        RetroChiptuneSynth.playCoin(audioCtxRef.current, 0.1);
        addTrauma(0.45);
        MobileHapticsPro.success();
      }

      syncState();
    }
  }, [addTrauma, syncState]);

  // Handle Undo
  const handleUndo = useCallback(() => {
    const engine = engineRef.current;
    if (engine.undo()) {
      RetroChiptuneSynth.playBlip(audioCtxRef.current);
      MobileHapticsPro.click();
      syncState();
    }
  }, [syncState]);

  // Handle Reset
  const handleReset = useCallback(() => {
    engineRef.current.loadLevel(levelId);
    RetroChiptuneSynth.playHit(audioCtxRef.current);
    addTrauma(0.2);
    MobileHapticsPro.light();
    syncState();
  }, [addTrauma, levelId, syncState]);

  // Handle Next Level
  const handleNextLevel = () => {
    const next = levelId + 1;
    if (BABA_LEVELS.some((l) => l.id === next)) {
      setLevelId(next);
      engineRef.current.loadLevel(next);
      syncState();
    }
  };

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key === 'arrowup' || key === 'w') handleMove('up');
      else if (key === 'arrowdown' || key === 's') handleMove('down');
      else if (key === 'arrowleft' || key === 'a') handleMove('left');
      else if (key === 'arrowright' || key === 'd') handleMove('right');
      else if (key === 'z') handleUndo();
      else if (key === 'r') handleReset();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleMove, handleUndo, handleReset]);

  // Touch Swipe on Board
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current || e.changedTouches.length === 0) return;
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 20) {
      handleMove(dx > 0 ? 'right' : 'left');
    } else if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 20) {
      handleMove(dy > 0 ? 'down' : 'up');
    }
  };

  const currentLevelDef = BABA_LEVELS.find((l) => l.id === levelId) ?? BABA_LEVELS[0];

  // Visual helper for rendering entities
  const renderEntityBadge = (type: EntityType) => {
    switch (type) {
      case 'baba':
        return (
          <img
            src={BABA_IS_YOU_SPRITES.baba}
            alt="Rule Blocks hero"
            className="size-8 object-contain drop-shadow-sm animate-bounce"
          />
        );
      case 'flag':
        return (
          <img
            src={BABA_IS_YOU_SPRITES.flag}
            alt="Flag"
            className="size-7 object-contain drop-shadow-sm"
          />
        );
      case 'wall':
        return <span className="text-xl">🧱</span>;
      case 'rock':
        return (
          <img
            src={BABA_IS_YOU_SPRITES.rock}
            alt="Rock"
            className="size-7 object-contain drop-shadow-xs"
          />
        );
      case 'water':
        return <span className="text-xl">🌊</span>;
      case 'skull':
        return <span className="text-xl">💀</span>;

      // Text blocks
      case 'text_baba':
        return <span className="text-xs font-black font-mono text-destructive">PUFF</span>;
      case 'text_flag':
        return <span className="text-xs font-black font-mono text-warning">FLAG</span>;
      case 'text_wall':
        return <span className="text-xs font-black font-mono text-muted-foreground">WALL</span>;
      case 'text_rock':
        return <span className="text-xs font-black font-mono text-foreground">ROCK</span>;
      case 'text_water':
        return <span className="text-xs font-black font-mono text-chart-1">WATER</span>;
      case 'text_skull':
        return <span className="text-xs font-black font-mono text-destructive">SKULL</span>;
      case 'text_is':
        return <span className="text-xs font-black font-mono text-primary">IS</span>;
      case 'text_you':
        return <span className="text-xs font-black font-mono text-destructive">YOU</span>;
      case 'text_win':
        return <span className="text-xs font-black font-mono text-warning">WIN</span>;
      case 'text_stop':
        return <span className="text-xs font-black font-mono text-muted-foreground">STOP</span>;
      case 'text_push':
        return <span className="text-xs font-black font-mono text-foreground">PUSH</span>;
      case 'text_sink':
        return <span className="text-xs font-black font-mono text-chart-1">SINK</span>;
      case 'text_defeat':
        return <span className="text-xs font-black font-mono text-destructive">DEFEAT</span>;
      default:
        return null;
    }
  };

  return (
    <div
      ref={containerRef}
      style={
        {
          '--shake-x': shakeCssVars['--shake-x'] ?? '0px',
          '--shake-y': shakeCssVars['--shake-y'] ?? '0px',
          '--shake-rot': shakeCssVars['--shake-rot'] ?? '0deg',
        } as React.CSSProperties
      }
      className="relative w-full select-none overflow-hidden rounded-xl border border-border bg-card p-4 space-y-4 transform translate-x-(--shake-x) translate-y-(--shake-y) rotate-(--shake-rot)"
    >
      {/* Top Bar: Level, Steps, Active Rules */}
      <div className="flex items-center justify-between border-b border-border pb-3 text-xs font-mono">
        <div className="flex items-center gap-2">
          <img
            src={BABA_IS_YOU_SPRITES.baba}
            alt="Rule Blocks hero"
            className="size-5 object-contain inline-block"
          />
          <span className="font-bold text-primary px-2 py-0.5 rounded bg-primary/10 border border-primary/20">
            Level {levelId} / {BABA_LEVELS.length}
          </span>
          <span className="text-muted-foreground">{levelTitle(currentLevelDef.name, locale)}</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-foreground">👟 {moveCount}</span>
          <Button size="sm" variant="outline" onClick={handleUndo} disabled={!canUndo}>
            {pickText(locale, { ko: '되돌리기 (Z)', en: 'Undo (Z)', ja: "元に戻す (Z)", zh: "撤销 (Z)", fr: "Annuler (Z)", es: "Deshacer (Z)" })}
          </Button>
          <Button size="sm" variant="outline" onClick={handleReset}>
            {pickText(locale, { ko: '초기화 (R)', en: 'Reset (R)', ja: "リセット (R)", zh: "重置 (R)", fr: "Recommencer (R)", es: "Reiniciar (R)" })}
          </Button>
        </div>
      </div>

      {/* Active Rules Tags */}
      <div className="flex items-center gap-1.5 flex-wrap bg-muted/30 p-2 rounded-lg border border-border">
        <span className="text-xs font-mono font-semibold text-muted-foreground mr-1">
          {pickText(locale, { ko: '활성 법칙:', en: 'Rules:', ja: "ルール:", zh: "规则：", fr: "Règles :", es: "Reglas:" })}
        </span>
        {activeRules.map((rule, idx) => (
          <span
            key={idx}
            className="px-2 py-0.5 rounded bg-card border border-border text-xs font-mono font-bold text-primary shadow-xs"
          >
            {ruleWord(rule.subject)} IS {ruleWord(rule.predicate)}
          </span>
        ))}
      </div>

      {/* Grid Canvas Board */}
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="w-full bg-background border border-border rounded-lg p-2 overflow-x-auto touch-none"
      >
        <div className="grid grid-cols-9 gap-1 mx-auto max-w-lg">
          {Array.from({ length: currentLevelDef.height }).map((_, y) =>
            Array.from({ length: currentLevelDef.width }).map((__, x) => {
              const cellEntities = entities.filter((e) => e.x === x && e.y === y);
              const topEntity = cellEntities[cellEntities.length - 1];
              const isText = topEntity ? topEntity.type.startsWith('text_') : false;

              return (
                <div
                  key={`${x}:${y}`}
                  className={`aspect-square rounded flex items-center justify-center border transition-all ${
                    isText
                      ? 'bg-card border-primary/40 shadow-xs'
                      : cellEntities.length > 0
                      ? 'bg-muted/15 border-border/20'
                      : 'bg-muted/5 border-border/10'
                  }`}
                >
                  {topEntity && renderEntityBadge(topEntity.type)}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Mobile Touch D-Pad with 3D Tilt */}
      <div className="flex flex-col items-center gap-1.5 pt-1 md:hidden">
        <TiltDirButton dir="up" label="▲" onMove={handleMove} />
        <div className="flex gap-2">
          <TiltDirButton dir="left" label="◀" onMove={handleMove} />
          <TiltDirButton dir="down" label="▼" onMove={handleMove} />
          <TiltDirButton dir="right" label="▶" onMove={handleMove} />
        </div>
      </div>

      {/* Controls Guide */}
      <div className="text-center text-xs text-muted-foreground">
        {pickText(locale, { ko: '방향키 / WASD / 스와이프로 이동 및 글자 밀기 · Z: 되돌리기 · R: 초기화', en: 'Arrow / WASD / Swipe to push words · Z: Undo · R: Reset', ja: "矢印 / WASD / スワイプで言葉を押す · Z: 元に戻す · R: リセット", zh: "方向键 / WASD / 滑动推动词块 · Z：撤销 · R：重置", fr: "Flèches / WASD / glisser pour pousser les mots · Z : annuler · R : recommencer", es: "Flechas / WASD / deslizar para empujar palabras · Z: deshacer · R: reiniciar" })}
      </div>

      {/* Victory Level Complete Modal */}
      {isWon && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in">
          <div className="w-full max-w-sm bg-card border border-border rounded-xl p-6 shadow-2xl text-center space-y-4">
            <div className="flex justify-center">
              <img
                src={BABA_IS_YOU_SPRITES.trophy}
                alt="Rule Master Trophy"
                className="size-20 animate-bounce drop-shadow-xl object-contain"
              />
            </div>
            <div className="space-y-1">
              <span className="text-xs font-mono text-primary uppercase tracking-wider">Level Complete!</span>
              <h2 className="text-xl font-bold text-foreground">
                {pickText(locale, { ko: '법칙을 바꾸어 승리했습니다!', en: 'You Altered the Rules!', ja: "ルールを書き換えた！", zh: "你改写了规则！", fr: "Vous avez changé les règles !", es: "¡Cambiaste las reglas!" })}
              </h2>
              <p className="text-xs text-muted-foreground">
                {pickText(locale, { ko: `${moveCount}번의 발걸음으로 세상을 재구성했습니다.`, en: `You reconstructed the universe in ${moveCount} steps.`, ja: `${moveCount}手で世界を組み直しました。`, zh: `你用 ${moveCount} 步重建了世界。`, fr: `Vous avez reconstruit l’univers en ${moveCount} coups.`, es: `Reconstruiste el universo en ${moveCount} pasos.` })}
              </p>
            </div>

            <div className="flex gap-2">
              <Button variant="outline" onClick={handleReset} className="flex-1">
                {pickText(locale, { ko: '다시 하기', en: 'Replay', ja: "もう一度", zh: "再玩一次", fr: "Rejouer", es: "Volver a jugar" })}
              </Button>
              {levelId < BABA_LEVELS.length ? (
                <Button onClick={handleNextLevel} className="flex-1">
                  {pickText(locale, { ko: '다음 레벨', en: 'Next Level', ja: "次のレベル", zh: "下一关", fr: "Niveau suivant", es: "Siguiente nivel" })}
                </Button>
              ) : (
                <Button onClick={() => engineRef.current.loadLevel(1)} className="flex-1">
                  {pickText(locale, { ko: '처음부터', en: 'Start Over', ja: "最初から", zh: "从头开始", fr: "Recommencer", es: "Empezar de nuevo" })}
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
