/**
 * SnakeGame.tsx - 100% Canvas GPU 120fps Modern Engine
 * Argon-style neon aesthetics, continuous sub-grid interpolation,
 * 0ms mobile touch & swipe responsiveness, procedural Web Audio synth.
 *
 * Date: 2026-10-17
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { GameShell } from '../ui/game/GameShell';
import type { FlowPhase } from '../../lib/games/game-flow';
import { getGlobalBgmController } from '../../lib/games/bgm';
import {
    createShareCardCanvas,
    copyShareCardToClipboard,
    downloadShareCard,
} from '../../lib/games/share-card';
import {
    buildChallengeUrl,
    evaluateChallengeResult,
    generateChallengeCopy,
    parseChallengeUrl,
} from '../../lib/games/seed-challenge';
import { createSnakeSfx, type SnakeSfx } from '../../lib/games/snake-sfx';
import { createHaptics, readHapticsEnabled, type Haptics, type HapticKind } from '../../lib/games/haptics';
import { createHitstop, JUICE } from '../../lib/games/juice';
import { usePrefersReducedMotion } from '../../lib/games/reduced-motion';
import { minutesUntilNextDaily } from '../../lib/games/daily';
import {
    isSnakeDailyCleared,
    isSnakeDangerAhead,
    loadSnakeDaily,
    recordSnakeDailyRun,
    snakeApples,
    snakeDailyToday,
    storeSnakeDaily,
    SNAKE_DAILY_GOAL,
    type SnakeDailyDay,
    type SnakeMode,
} from '../../lib/games/snake-daily';
import {
    AUGMENTS_CATALOG,
    calculateAugmentedTickInterval,
    isAugmentMilestone,
    rollAugmentChoices,
    type AugmentId,
    type AugmentInfo,
} from '../../lib/games/snake-augments';
import { getBest, recordAchievementEvent, recordBest } from '../../lib/games/records';
import type { Locale } from '../../lib/i18n';
import { useArcadePortal } from '../../lib/games/arcade-portal';
import { celebrate } from '../../lib/games/celebration';
import { useCardTiltPro, MobileHapticsPro } from '../../lib/games/engine-suite-unified';
import { SNAKE_GAME_SPRITES, SNAKE_GAME_UI_SPRITES } from '../../lib/games/sprites';
import {
    bufferSnakeDirection,
    createSnakeGame,
    pauseSnake,
    resumeSnake,
    SNAKE_GRID_SIZE,
    steerSnake,
    tickSnakeWithCause,
    type SnakeDeathCause,
    type SnakeDirection,
    type SnakePoint,
    type SnakeState,
} from '../../lib/games/snake';
import { clearSnakeSave, loadSnakeSave, storeSnakeSave } from '../../lib/games/snake-save';
import {
    calculateSwipeDirection,
    createDeathExplosion,
    createEatSparks,
    createSnakeRipple,
    renderSnakeCanvas,
    updateSnakeParticles,
    updateSnakeRipples,
    type SnakeParticle,
    type SnakeRipple,
} from '../../lib/games/snake-canvas';

const LEGACY_BEST_KEY = 'oiyo-snake-best'; // pre-unification key, read once for migration

const COPY = {
    ko: { title: "스네이크 게임", subtitle: "사과를 먹고 길게 자라요", score: "경력(경험치)", best: "최고 커리어", start: "게임 준비", ready: "화면을 터치·스와이프하거나 방향키를 누르세요", over: "번아웃 발생!", reset: "재충전 후 다시 시작", hint: "방향키 또는 터치 스와이프", rank: (n: number) => `최종 등급: ${n}성` },
    en: { title: "Career Growth Snake", subtitle: "Eat apples, grow long", score: "Exp", best: "Best Career", start: "Get ready", ready: "Touch/swipe the screen or press an arrow key", over: "Burnout!", reset: "Restart after Recharge", hint: "Arrow keys or touch swipe", rank: (n: number) => `Final Rank: ${n} Stars` },
    ja: { title: "キャリア成長スネーク", subtitle: "リンゴを食べて長く育とう", score: "経験値", best: "ベストキャリア", start: "準備する", ready: "画面をスワイプまたは矢印キーで開始", over: "バーンアウト発生！", reset: "充電して再スタート", hint: "矢印キーまたはスワイプ", rank: (n: number) => `最終ランク: ${n}つ星` },
    zh: { title: "职业成长贪吃蛇", subtitle: "吃苹果，长得更长", score: "经验值", best: "最佳职业", start: "准备游戏", ready: "滑动屏幕或按方向键即可开始", over: "职业倦怠！", reset: "充电后重新开始", hint: "方向键或滑动", rank: (n: number) => `最终评级: ${n}星` },
    fr: { title: "Snake de carrière", subtitle: "Mangez des pommes, grandissez", score: "XP", best: "Meilleure carrière", start: "Se préparer", ready: "Touchez, glissez ou appuyez sur une flèche", over: "Burnout !", reset: "Recharger et recommencer", hint: "Flèches ou glisser", rank: (n: number) => `Rang final : ${n} étoiles` },
    es: { title: "Snake de carrera", subtitle: "Come manzanas y crece", score: "XP", best: "Mejor carrera", start: "Prepararse", ready: "Toca, desliza o pulsa una flecha", over: "¡Burnout!", reset: "Recargar y reiniciar", hint: "Flechas o desliza", rank: (n: number) => `Rango final: ${n} estrellas` },
} as const;

const DETAILS = {
    ko: { pause: "일시정지", resume: "계속하기", soundOn: "소리 켜짐", soundOff: "소리 꺼짐", length: "길이", next: "다음 목표", points: "점", wall: "벽과 충돌했습니다", self: "몸통과 충돌했습니다", summary: (score: number, length: number) => `점수 ${score}, 길이 ${length}`, draftTitle: "스킬 증강 선택 (50점 돌파)", draftHint: "[1], [2], [3] 키 또는 카드를 터치하여 선택", activeAugments: "보유 증강", pad: "터치 방향키", up: "위로 이동", down: "아래로 이동", left: "왼쪽으로 이동", right: "오른쪽으로 이동", endless: "무한 모드", daily: "오늘의 정원", dailyLine: (n: number, goal: number) => `오늘의 정원 #${n}: 사과 ${goal}개를 먹으면 클리어예요. 모두 같은 사과 배치예요.`, dailyBest: (m: number) => `오늘 최고 기록: ${m}수`, clearTitle: "오늘의 정원 클리어!", clearSub: (m: number) => `${m}수 만에 사과를 모두 먹었어요. 더 적은 수로 다시 도전해 보세요.`, dailyFailSub: (a: number, goal: number) => `사과 ${a}/${goal}개에서 멈췄어요.`, apples: "사과", moves: "이동 수", todayBest: "오늘 최고", newDailyBest: "오늘의 새 기록이에요!", tryDaily: "오늘의 정원 도전하기", backEndless: "무한 모드로 돌아가기", nextDaily: (h: number, m: number) => `다음 정원까지 ${h}시간 ${m}분` },
    en: { pause: "Pause", resume: "Resume", soundOn: "Sound on", soundOff: "Sound off", length: "Length", next: "Next target", points: "pts", wall: "You hit the wall", self: "You crossed your own body", summary: (score: number, length: number) => `Score ${score}, length ${length}`, draftTitle: "Augment Draft (50pt Milestone)", draftHint: "Press [1], [2], [3] or tap a card to choose", activeAugments: "Augments", pad: "Touch direction pad", up: "Move up", down: "Move down", left: "Move left", right: "Move right", endless: "Endless", daily: "Daily garden", dailyLine: (n: number, goal: number) => `Daily garden #${n}: eat ${goal} apples to clear. Everyone gets the same apples.`, dailyBest: (m: number) => `Today's best: ${m} moves`, clearTitle: "Daily garden cleared!", clearSub: (m: number) => `You ate every apple in ${m} moves. Try again for fewer moves.`, dailyFailSub: (a: number, goal: number) => `You stopped at ${a}/${goal} apples.`, apples: "Apples", moves: "Moves", todayBest: "Today's best", newDailyBest: "New best for today!", tryDaily: "Play today's daily garden", backEndless: "Back to endless", nextDaily: (h: number, m: number) => `Next garden in ${h}h ${m}m` },
    ja: { pause: "一時停止", resume: "続ける", soundOn: "サウンドオン", soundOff: "サウンドオフ", length: "長さ", next: "次の目標", points: "点", wall: "壁に衝突しました", self: "自分の体に衝突しました", summary: (score: number, length: number) => `スコア ${score}、長さ ${length}`, draftTitle: "スキル増強選択 (50点達成)", draftHint: "[1], [2], [3]キーまたはタップして選択", activeAugments: "保有スキル", pad: "タッチ方向キー", up: "上へ移動", down: "下へ移動", left: "左へ移動", right: "右へ移動", endless: "エンドレス", daily: "今日の庭", dailyLine: (n: number, goal: number) => `今日の庭 #${n}：リンゴを${goal}個食べたらクリア。全員同じ配置です。`, dailyBest: (m: number) => `今日のベスト：${m}手`, clearTitle: "今日の庭クリア！", clearSub: (m: number) => `${m}手ですべてのリンゴを食べました。もっと少ない手数に挑戦しましょう。`, dailyFailSub: (a: number, goal: number) => `リンゴ ${a}/${goal}個で止まりました。`, apples: "リンゴ", moves: "手数", todayBest: "今日のベスト", newDailyBest: "今日の新記録！", tryDaily: "今日の庭に挑戦", backEndless: "エンドレスに戻る", nextDaily: (h: number, m: number) => `次の庭まで${h}時間${m}分` },
    zh: { pause: "暂停", resume: "继续", soundOn: "声音开启", soundOff: "声音关闭", length: "长度", next: "下一个目标", points: "分", wall: "撞到了墙", self: "撞到了自己的身体", summary: (score: number, length: number) => `得分 ${score}，长度 ${length}`, draftTitle: "技能增益选择 (50分里程碑)", draftHint: "按 [1], [2], [3] 或点击卡片选择", activeAugments: "拥有增益", pad: "触控方向键", up: "向上移动", down: "向下移动", left: "向左移动", right: "向右移动", endless: "无尽模式", daily: "今日花园", dailyLine: (n: number, goal: number) => `今日花园 #${n}：吃掉${goal}个苹果即可通关。所有人的苹果位置都相同。`, dailyBest: (m: number) => `今日最佳：${m}步`, clearTitle: "今日花园通关！", clearSub: (m: number) => `你用${m}步吃完了所有苹果。再试一次，争取更少的步数。`, dailyFailSub: (a: number, goal: number) => `停在了 ${a}/${goal} 个苹果。`, apples: "苹果", moves: "步数", todayBest: "今日最佳", newDailyBest: "今日新纪录！", tryDaily: "挑战今日花园", backEndless: "返回无尽模式", nextDaily: (h: number, m: number) => `下一个花园：${h}小时${m}分钟后` },
    fr: { pause: "Pause", resume: "Continuer", soundOn: "Son activé", soundOff: "Son coupé", length: "Longueur", next: "Prochain objectif", points: "pts", wall: "Vous avez heurté le mur", self: "Vous avez croisé votre propre corps", summary: (score: number, length: number) => `Score ${score}, longueur ${length}`, draftTitle: "Choix d'amélioration (50 pts)", draftHint: "Appuyez sur [1], [2], [3] ou touchez une carte", activeAugments: "Améliorations", pad: "Croix directionnelle tactile", up: "Aller en haut", down: "Aller en bas", left: "Aller à gauche", right: "Aller à droite", endless: "Sans fin", daily: "Jardin du jour", dailyLine: (n: number, goal: number) => `Jardin du jour n°${n} : mangez ${goal} pommes pour réussir. Mêmes pommes pour tout le monde.`, dailyBest: (m: number) => `Meilleur du jour : ${m} coups`, clearTitle: "Jardin du jour réussi !", clearSub: (m: number) => `Toutes les pommes mangées en ${m} coups. Rejouez pour en faire moins.`, dailyFailSub: (a: number, goal: number) => `Arrêt à ${a}/${goal} pommes.`, apples: "Pommes", moves: "Coups", todayBest: "Meilleur du jour", newDailyBest: "Nouveau record du jour !", tryDaily: "Jouer le jardin du jour", backEndless: "Retour au mode sans fin", nextDaily: (h: number, m: number) => `Prochain jardin dans ${h} h ${m} min` },
    es: { pause: "Pausa", resume: "Continuar", soundOn: "Sonido activado", soundOff: "Sonido desactivado", length: "Longitud", next: "Próximo objetivo", points: "pts", wall: "Chocaste contra la pared", self: "Chocaste contra tu propio cuerpo", summary: (score: number, length: number) => `Puntuación ${score}, longitud ${length}`, draftTitle: "Selección de aumento (50 pts)", draftHint: "Pulsa [1], [2], [3] o toca una carta", activeAugments: "Aumentos", pad: "Cruceta táctil", up: "Mover arriba", down: "Mover abajo", left: "Mover a la izquierda", right: "Mover a la derecha", endless: "Infinito", daily: "Jardín del día", dailyLine: (n: number, goal: number) => `Jardín del día n.º ${n}: come ${goal} manzanas para superarlo. Las mismas manzanas para todos.`, dailyBest: (m: number) => `Mejor de hoy: ${m} movimientos`, clearTitle: "¡Jardín del día superado!", clearSub: (m: number) => `Comiste todas las manzanas en ${m} movimientos. Inténtalo de nuevo con menos.`, dailyFailSub: (a: number, goal: number) => `Te quedaste en ${a}/${goal} manzanas.`, apples: "Manzanas", moves: "Movimientos", todayBest: "Mejor de hoy", newDailyBest: "¡Nuevo récord de hoy!", tryDaily: "Jugar el jardín del día", backEndless: "Volver al modo infinito", nextDaily: (h: number, m: number) => `Próximo jardín en ${h} h ${m} min` },
} as const;

function TiltAugmentChoiceCard({
    choice,
    idx,
    loc,
    onSelect,
}: {
    choice: AugmentInfo;
    idx: number;
    loc: Locale;
    onSelect: () => void;
}) {
    const { transformCss, onPointerMove, onPointerLeave, triggerPop } = useCardTiltPro();

    return (
        <button
            type="button"
            style={{ '--card-tilt': transformCss } as React.CSSProperties}
            onPointerMove={onPointerMove}
            onPointerLeave={onPointerLeave}
            onClick={() => {
                triggerPop(0.12);
                onSelect();
            }}
            className="group relative rounded-2xl border border-border bg-card p-4 text-left shadow-sm hover:border-primary hover:bg-card/80 transition will-change-transform transform-(--card-tilt) flex flex-col justify-between cursor-pointer"
        >
            <div>
                <div className="flex items-center justify-between mb-2">
                    <span className="text-2xl">{choice.icon}</span>
                    <span className="text-xs font-mono font-bold text-muted-foreground px-1.5 py-0.5 rounded-md border border-border bg-muted/60">
                        [{idx + 1}]
                    </span>
                </div>
                <div className="font-black text-sm text-foreground group-hover:text-primary transition-colors">
                    {choice.name[loc] ?? choice.name.en}
                </div>
                <p className="text-xs text-muted-foreground mt-1 line-clamp-3 leading-relaxed">
                    {choice.desc[loc] ?? choice.desc.en}
                </p>
            </div>
        </button>
    );
}

const SnakeGame: React.FC<{ locale?: string }> = ({ locale = 'ko' }) => {
    const loc = (locale as Locale) || 'ko';
    const t = COPY[(locale as keyof typeof COPY)] ?? COPY.en;
    const d = DETAILS[(locale as keyof typeof DETAILS)] ?? DETAILS.en;

    const [game, setGame] = useState<SnakeState | null>(null);
    const [phase, setPhase] = useState<FlowPhase>('title');
    const [activeAugments, setActiveAugments] = useState<AugmentId[]>([]);
    const activeAugmentsRef = useRef<AugmentId[]>([]);
    activeAugmentsRef.current = activeAugments;

    const [ghostCharges, setGhostCharges] = useState(0);
    const ghostChargesRef = useRef(0);
    ghostChargesRef.current = ghostCharges;

    const [draftChoices, setDraftChoices] = useState<AugmentInfo[] | null>(null);
    const draftChoicesRef = useRef<AugmentInfo[] | null>(null);
    draftChoicesRef.current = draftChoices;

    const lastMilestoneRef = useRef<number>(0);
    const [hydrated, setHydrated] = useState(false);
    const [best, setBest] = useState(0);
    const [muted, setMuted] = useState<boolean>(() => {
        try {
            return localStorage.getItem('snake_game_muted') === 'true';
        } catch {
            return false;
        }
    });
    const mutedRef = useRef(muted);
    mutedRef.current = muted;
    const [deathCause, setDeathCause] = useState<SnakeDeathCause | null>(null);

    // Run mode: the endless run (augments, random apples) or today's daily garden (same apples for everyone).
    const [mode, setMode] = useState<SnakeMode>('endless');
    const modeRef = useRef<SnakeMode>('endless');
    modeRef.current = mode;
    const dailyKeyRef = useRef<string>('');
    const movesRef = useRef(0);
    const [moves, setMoves] = useState(0);
    const [outcome, setOutcome] = useState<'dead' | 'cleared' | null>(null);
    const outcomeRef = useRef<'dead' | 'cleared' | null>(null);
    const [dailyDay, setDailyDay] = useState<SnakeDailyDay | null>(null);
    const [dailyImproved, setDailyImproved] = useState(false);
    const runSeedRef = useRef<number>(0);
    const challengeRef = useRef<{ seed: number; score?: number } | null>(null);
    const [challengeRun, setChallengeRun] = useState(false);
    const runStartBestRef = useRef(0);
    const bestCuedRef = useRef(false);
    const comboRef = useRef(0);
    const lastEatMoveRef = useRef(-1000);
    const dangerRef = useRef(false);

    const { isImmersive, containerRef, togglePortal, labels: portalLabels } = useArcadePortal({ locale: loc });

    // Sound, haptics and hit-stop come from the shared kit (snake-sfx.ts, haptics.ts, juice.ts).
    const sfxRef = useRef<SnakeSfx | null>(null);
    const getSfx = useCallback((): SnakeSfx => {
        if (!sfxRef.current) {
            sfxRef.current = createSnakeSfx();
            sfxRef.current.setMuted(mutedRef.current);
        }
        return sfxRef.current;
    }, []);
    useEffect(() => () => { sfxRef.current?.close(); sfxRef.current = null; }, []);
    const hapticsRef = useRef<Haptics | null>(null);
    const haptic = useCallback((kind: HapticKind) => {
        hapticsRef.current ??= createHaptics({ enabled: readHapticsEnabled() });
        hapticsRef.current.fire(kind);
    }, []);
    const reducedMotion = usePrefersReducedMotion();
    const reducedMotionRef = useRef(reducedMotion);
    reducedMotionRef.current = reducedMotion;
    const hitstopRef = useRef(createHitstop({ reducedMotion: () => reducedMotionRef.current }));

    const toggleMute = useCallback(() => {
        setMuted((prev) => {
            const next = !prev;
            try { localStorage.setItem('snake_game_muted', String(next)); } catch {}
            getGlobalBgmController("arcade").setMuted(next);
            sfxRef.current?.setMuted(next);
            return next;
        });
    }, []);

    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const gameRef = useRef<SnakeState | null>(null);
    const prevSnakeRef = useRef<SnakePoint[]>([]);
    const currentRunHistoryRef = useRef<Array<Array<{ x: number; y: number }>>>([]);
    const pbGhostHistoryRef = useRef<Array<Array<{ x: number; y: number }>>>([]);
    const currentTickCountRef = useRef(0);
    const previousScoreRef = useRef(0);
    const previousStatusRef = useRef<string>('idle');
    const touchStart = useRef<{ x: number; y: number } | null>(null);
    const queuedDirectionRef = useRef<SnakeDirection | null>(null);
    const activeTouchDirRef = useRef<SnakeDirection | null>(null);
    const touchTimerRef = useRef<number | null>(null);

    // VFX Refs
    const particlesRef = useRef<SnakeParticle[]>([]);
    const ripplesRef = useRef<SnakeRipple[]>([]);
    const recoilShakeRef = useRef<number>(0);
    const streakRef = useRef<number>(0);

    const score = game?.score ?? 0;
    const status = game?.status ?? 'idle';
    const length = game?.snake.length ?? 1;
    const apples = game ? snakeApples(game) : 0;
    gameRef.current = game;

    const runMeta = useCallback(() => (
        modeRef.current === 'daily'
            ? { mode: 'daily' as const, dailyKey: dailyKeyRef.current, moves: movesRef.current }
            : { mode: 'endless' as const, moves: movesRef.current }
    ), []);

    const selectAugment = useCallback((choice: AugmentInfo) => {
        activeAugmentsRef.current.push(choice.id);
        setActiveAugments([...activeAugmentsRef.current]);
        if (choice.id === 'ghost') {
            ghostChargesRef.current += 1;
            setGhostCharges(ghostChargesRef.current);
        }
        setDraftChoices(null);
        draftChoicesRef.current = null;
        haptic('combo');
        getSfx().pick();
        getGlobalBgmController('arcade').duck(10, 1.0);
        setGame((current) => current ? resumeSnake(current) : current);
    }, [getSfx, haptic]);

    const initGame = useCallback((nextMode?: SnakeMode) => {
        const runMode = nextMode ?? modeRef.current;
        modeRef.current = runMode;
        setMode(runMode);
        queuedDirectionRef.current = null;
        particlesRef.current = [];
        ripplesRef.current = [];
        recoilShakeRef.current = 0;
        streakRef.current = 0;
        comboRef.current = 0;
        lastEatMoveRef.current = -1000;
        dangerRef.current = false;
        bestCuedRef.current = false;
        lastMilestoneRef.current = 0;
        movesRef.current = 0;
        setMoves(0);
        outcomeRef.current = null;
        setOutcome(null);
        setDailyImproved(false);
        setActiveAugments([]);
        activeAugmentsRef.current = [];
        setGhostCharges(0);
        ghostChargesRef.current = 0;
        setDraftChoices(null);
        draftChoicesRef.current = null;
        setDeathCause(null);
        currentTickCountRef.current = 0;
        currentRunHistoryRef.current = [];
        let seed: number;
        let fromChallenge = false;
        if (runMode === 'daily') {
            const today = snakeDailyToday();
            dailyKeyRef.current = today.key;
            seed = today.seed;
            setDailyDay(loadSnakeDaily()[today.key] ?? null);
        } else if (challengeRef.current) {
            // A challenge link plays the sender's apples: same seed, same food sequence.
            seed = challengeRef.current.seed;
            fromChallenge = true;
        } else {
            seed = Date.now() >>> 0;
        }
        setChallengeRun(fromChallenge);
        runSeedRef.current = seed;
        const newGame = createSnakeGame(seed);
        prevSnakeRef.current = newGame.snake.map((pt) => ({ ...pt }));
        setGame(newGame);
        setPhase('play');
        const bgm = getGlobalBgmController('arcade');
        bgm.start('arcade');
        bgm.setMuted(mutedRef.current);
    }, []);

    const changeDir = useCallback((nx: number, ny: number) => {
        MobileHapticsPro.selection();
        const requested = { x: nx, y: ny };
        setGame((current) => {
            if (!current) return current;
            const buffered = bufferSnakeDirection(current.direction, queuedDirectionRef.current, requested, current.snake.length);
            if (!buffered) return current;
            if (current.status === 'playing') {
                queuedDirectionRef.current = buffered;
                return current;
            }
            queuedDirectionRef.current = null;
            return steerSnake(current, buffered);
        });
    }, []);

    // Keyboard controls
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            // When drafting augments, 1, 2, 3 selects the option
            if (draftChoicesRef.current) {
                if (e.key === '1' && draftChoicesRef.current[0]) {
                    e.preventDefault();
                    selectAugment(draftChoicesRef.current[0]);
                    return;
                }
                if (e.key === '2' && draftChoicesRef.current[1]) {
                    e.preventDefault();
                    selectAugment(draftChoicesRef.current[1]);
                    return;
                }
                if (e.key === '3' && draftChoicesRef.current[2]) {
                    e.preventDefault();
                    selectAugment(draftChoicesRef.current[2]);
                    return;
                }
            }

            if (e.key === 'f' || e.key === 'F') {
                e.preventDefault();
                togglePortal();
                return;
            }
            if (e.key === 'm' || e.key === 'M') {
                e.preventDefault();
                toggleMute();
                return;
            }
            if (e.key === 'p' || e.key === 'P') {
                e.preventDefault();
                setGame((current) => {
                    if (!current) return current;
                    if (current.status === 'playing') return pauseSnake(current);
                    if (current.status === 'paused') return resumeSnake(current);
                    return current;
                });
                return;
            }

            if (status !== 'ready' && status !== 'playing' && status !== 'paused') return;
            switch (e.key) {
                case 'ArrowUp':
                case 'w':
                case 'W':
                    e.preventDefault();
                    changeDir(0, -1);
                    break;
                case 'ArrowDown':
                case 's':
                case 'S':
                    e.preventDefault();
                    changeDir(0, 1);
                    break;
                case 'ArrowLeft':
                case 'a':
                case 'A':
                    e.preventDefault();
                    changeDir(-1, 0);
                    break;
                case 'ArrowRight':
                case 'd':
                case 'D':
                    e.preventDefault();
                    changeDir(1, 0);
                    break;
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [changeDir, selectAugment, status, toggleMute, togglePortal]);

    // 120fps continuous RAF loop with sub-grid interpolation
    useEffect(() => {
        let raf = 0;
        let lastTime: number | null = null;
        let accumulator = 0;

        const loop = (now: number) => {
            const canvas = canvasRef.current;
            if (!canvas) {
                raf = requestAnimationFrame(loop);
                return;
            }

            const ctx = canvas.getContext('2d');
            if (!ctx) {
                raf = requestAnimationFrame(loop);
                return;
            }

            const delta = lastTime === null ? 0 : Math.min(250, Math.max(0, now - lastTime));
            lastTime = now;

            // Handle game ticks if playing
            let current = gameRef.current;
            let changed = false;

            if (current?.status === 'playing' && !draftChoicesRef.current) {
                accumulator += delta;
                let steps = 0;
                const daily = modeRef.current === 'daily';
                const augments = daily ? [] : activeAugmentsRef.current;
                const hasSlow = augments.includes('slow');
                const interval = calculateAugmentedTickInterval(current.score, hasSlow);

                while (current?.status === 'playing' && accumulator >= interval && steps < 4) {
                    prevSnakeRef.current = current.snake.map((pt) => ({ ...pt }));

                    const queued = queuedDirectionRef.current;
                    if (queued) {
                        const before = current.direction;
                        current = steerSnake(current, queued);
                        queuedDirectionRef.current = null;
                        if (before && current.direction && (before.x !== current.direction.x || before.y !== current.direction.y)) {
                            sfxRef.current?.turn();
                        }
                    }

                    // Food magnet pulling effect
                    if (augments.includes('magnet')) {
                        const head = current.snake[0];
                        const dist = Math.abs(head.x - current.food.x) + Math.abs(head.y - current.food.y);
                        if (dist <= 3 && dist > 1) {
                            const dx = Math.sign(head.x - current.food.x);
                            const dy = Math.sign(head.y - current.food.y);
                            current = {
                                ...current,
                                food: {
                                    x: dx !== 0 ? current.food.x + dx : current.food.x,
                                    y: dx === 0 && dy !== 0 ? current.food.y + dy : current.food.y,
                                },
                            };
                        }
                    }

                    // Golden apple bonus
                    let goldenBonus = 0;
                    if (augments.includes('golden') && Math.random() < 0.3) {
                        goldenBonus = 20; // +20 extra for 30 total
                    }

                    const wrap = augments.includes('wrap');
                    const result = tickSnakeWithCause(current, {
                        wrap,
                        ghostActive: !daily && ghostChargesRef.current > 0,
                        onGhostUsed: () => {
                            ghostChargesRef.current = Math.max(0, ghostChargesRef.current - 1);
                            setGhostCharges(ghostChargesRef.current);
                            haptic('combo');
                            sfxRef.current?.warn();
                            recoilShakeRef.current = 6;
                        },
                        goldenScoreBonus: goldenBonus,
                    });

                    current = result.state;
                    movesRef.current += 1;
                    if (result.deathCause) {
                        setDeathCause(result.deathCause);
                        outcomeRef.current = 'dead';
                        // A short freeze on the crash (juice.ts hit-stop), skipped under reduced motion.
                        hitstopRef.current.trigger(JUICE.hitstop.boss);
                    } else if (daily && isSnakeDailyCleared(current)) {
                        outcomeRef.current = 'cleared';
                        current = { ...current, status: 'over' };
                    } else if (current.status === 'playing') {
                        // Danger one step ahead: warn once as the head comes up to a wall or the body.
                        const danger = isSnakeDangerAhead(current, wrap);
                        if (danger && !dangerRef.current) sfxRef.current?.warn();
                        dangerRef.current = danger;
                    }

                    accumulator -= interval;
                    steps += 1;
                    changed = true;
                    currentTickCountRef.current += 1;
                    currentRunHistoryRef.current.push(current.snake.map((pt) => ({ x: pt.x, y: pt.y })));
                }
                if (steps === 4 && current) {
                    accumulator = Math.min(accumulator, interval);
                }
                if (changed && current) {
                    gameRef.current = current;
                    setGame(current);
                    setMoves(movesRef.current);
                    if (current.status === 'over') setOutcome(outcomeRef.current);
                }
            }

            // High-DPI Canvas Resolution
            const rect = canvas.getBoundingClientRect();
            const dpr = window.devicePixelRatio || 1;
            const targetW = Math.floor(rect.width * dpr);
            const targetH = Math.floor(rect.height * dpr);

            if (canvas.width !== targetW || canvas.height !== targetH) {
                canvas.width = targetW;
                canvas.height = targetH;
            }

            // Update VFX on visual time: the hit-stop freezes the effects for a beat after a crash.
            const visualDelta = hitstopRef.current.consume(delta);
            particlesRef.current = updateSnakeParticles(particlesRef.current, visualDelta);
            ripplesRef.current = updateSnakeRipples(ripplesRef.current, visualDelta);
            if (visualDelta > 0) recoilShakeRef.current *= 0.9;

            // Calculate interpolation progress (0.0 to 1.0)
            const tickInterval = current
                ? calculateAugmentedTickInterval(current.score, modeRef.current !== 'daily' && activeAugmentsRef.current.includes('slow'))
                : 150;
            const progress = current?.status === 'playing' ? Math.min(1, Math.max(0, accumulator / tickInterval)) : 1;

            ctx.save();
            ctx.scale(dpr, dpr);

            const activeSnake = current?.snake ?? [{ x: 10, y: 10 }];
            const prevSnake = prevSnakeRef.current.length > 0 ? prevSnakeRef.current : activeSnake;

            renderSnakeCanvas(ctx, rect.width, rect.height, {
                snake: activeSnake,
                prevSnake,
                progress,
                food: current?.food ?? { x: 5, y: 5 },
                direction: current?.direction ?? { x: 1, y: 0 },
                status: current?.status ?? 'idle',
                particles: particlesRef.current,
                ripples: ripplesRef.current,
                now,
                // prefers-reduced-motion: no screen shake; the sparks and the sound still carry the hit.
                recoilShake: reducedMotionRef.current ? 0 : recoilShakeRef.current,
                gridSize: SNAKE_GRID_SIZE,
                activeTouchDir: activeTouchDirRef.current,
            });

            // Goal #4: Ghost PB Snake overlay
            const ghostFrame = pbGhostHistoryRef.current[currentTickCountRef.current];
            if (ghostFrame && ghostFrame.length > 0 && current?.status === 'playing' && modeRef.current === 'endless') {
                const cellSize = rect.width / SNAKE_GRID_SIZE;
                ctx.save();
                ctx.globalAlpha = 0.3;
                ctx.fillStyle = "#c084fc";
                ghostFrame.forEach((pt) => {
                    ctx.beginPath();
                    ctx.roundRect(pt.x * cellSize + 2, pt.y * cellSize + 2, cellSize - 4, cellSize - 4, 4);
                    ctx.fill();
                });
                ctx.restore();
            }

            ctx.restore();

            raf = requestAnimationFrame(loop);
        };

        raf = requestAnimationFrame(loop);
        return () => cancelAnimationFrame(raf);
    }, [haptic]);

    // Load save and a challenge link
    useEffect(() => {
        try {
            const parsed = parseChallengeUrl(window.location.search);
            if (parsed.isChallenge) challengeRef.current = { seed: parsed.seed, score: parsed.challengerScore };
        } catch { /* no challenge */ }
        const saved = loadSnakeSave();
        if (saved) {
            const restored = saved.state.status === 'playing' ? pauseSnake(saved.state) : saved.state;
            prevSnakeRef.current = restored.snake.map((pt) => ({ ...pt }));
            if (saved.run?.mode === 'daily' && saved.run.dailyKey) {
                modeRef.current = 'daily';
                setMode('daily');
                dailyKeyRef.current = saved.run.dailyKey;
                setDailyDay(loadSnakeDaily()[saved.run.dailyKey] ?? null);
            }
            movesRef.current = saved.run?.moves ?? 0;
            setMoves(movesRef.current);
            previousScoreRef.current = restored.score;
            previousStatusRef.current = restored.status;
            setGame(restored);
            // A run in progress comes back where it was: paused on the board, not behind the title.
            setPhase(restored.status === 'paused' ? 'paused' : 'play');
        }
        setHydrated(true);
    }, []);

    // Keep the shell's pause overlay in step with the run (pause button, P key, tab hidden).
    useEffect(() => {
        if (phase !== 'play' && phase !== 'paused') return;
        const next: FlowPhase = status === 'paused' && !draftChoices ? 'paused' : 'play';
        if (next !== phase && status !== 'over') setPhase(next);
    }, [draftChoices, phase, status]);

    // Garden ambience only while the snake moves.
    useEffect(() => {
        const moving = status === 'playing' && !draftChoices;
        if (moving) getSfx().setAmbience(true);
        else sfxRef.current?.setAmbience(false);
    }, [draftChoices, getSfx, status]);

    // Sync save
    useEffect(() => {
        if (!hydrated) return;
        if (status === 'over') {
            clearSnakeSave();
            return;
        }
        if (game && (status === 'ready' || status === 'paused')) storeSnakeSave(game, Date.now(), undefined, runMeta());
    }, [game, hydrated, runMeta, status]);

    useEffect(() => {
        if (!hydrated) return;
        const saveInterval = window.setInterval(() => {
            const current = gameRef.current;
            if (current && current.status !== 'over') storeSnakeSave(current, Date.now(), undefined, runMeta());
        }, 1000);
        return () => window.clearInterval(saveInterval);
    }, [hydrated, runMeta]);

    // Visibility change
    useEffect(() => {
        const handleVisibility = () => {
            if (!document.hidden) return;
            queuedDirectionRef.current = null;
            setGame((current) => {
                if (!current) return current;
                const paused = pauseSnake(current);
                if (paused.status !== 'over') storeSnakeSave(paused, Date.now(), undefined, runMeta());
                return paused;
            });
        };
        document.addEventListener('visibilitychange', handleVisibility);
        return () => document.removeEventListener('visibilitychange', handleVisibility);
    }, [runMeta]);

    // High score recording (endless only: the daily keeps its own record per day)
    useEffect(() => {
        if (mode !== 'endless') return;
        if (score > best) {
            recordAchievementEvent('snake-game', 'personal-best');
            setBest(recordBest('snake-game', score, 'score', undefined, { trackPlay: false }).value);
            if (score > 10 && containerRef.current) {
                celebrate(containerRef.current, { preset: 'stardust' });
            }
        }
    }, [score, best, containerRef, mode]);

    useEffect(() => {
        if (status === 'ready') runStartBestRef.current = best;
    }, [status, best]);

    // Score & Over sound / VFX triggers
    useEffect(() => {
        const canvas = canvasRef.current;
        const rect = canvas ? canvas.getBoundingClientRect() : null;
        const cellW = rect ? rect.width / SNAKE_GRID_SIZE : 16;
        const cellH = rect ? rect.height / SNAKE_GRID_SIZE : 16;
        const sfx = getSfx();

        if (score > previousScoreRef.current) {
            streakRef.current += 1;
            // Apples eaten close together (within 30 moves of each other) build a combo.
            comboRef.current = movesRef.current - lastEatMoveRef.current <= 30 ? comboRef.current + 1 : 1;
            lastEatMoveRef.current = movesRef.current;
            const cleared = status === 'over' && outcomeRef.current === 'cleared';
            if (!cleared) {
                if (comboRef.current >= 3) {
                    sfx.streak(comboRef.current);
                    haptic('combo');
                } else {
                    sfx.eat(game ? snakeApples(game) : 1);
                    haptic('place');
                }
            }
            recoilShakeRef.current = 6;
            getGlobalBgmController('arcade').duck(180, 0.5);

            // A new personal best in this endless run: one cue the moment the old best falls.
            if (modeRef.current === 'endless' && runStartBestRef.current > 0 && score > runStartBestRef.current && !bestCuedRef.current) {
                bestCuedRef.current = true;
                sfx.best();
            }

            // Check Augment Draft Milestone (every 50 points); the daily has no augments.
            if (modeRef.current === 'endless' && isAugmentMilestone(score, lastMilestoneRef.current)) {
                lastMilestoneRef.current = score;
                const choices = rollAugmentChoices(activeAugmentsRef.current);
                setDraftChoices(choices);
                draftChoicesRef.current = choices;
                setGame((curr) => curr ? pauseSnake(curr) : curr);
                getGlobalBgmController('arcade').duck(999999, 0.3);
                sfx.offer();
            }

            if (rect && game?.snake[0]) {
                const head = game.snake[0];
                const pxX = (head.x + 0.5) * cellW;
                const pxY = (head.y + 0.5) * cellH;
                particlesRef.current.push(...createEatSparks(pxX, pxY, '#38bdf8', 22));
                ripplesRef.current.push(createSnakeRipple(pxX, pxY, '#38bdf8', 46));
            }
        }
        if (status === 'over' && previousStatusRef.current !== 'over') {
            setPhase('result');
            streakRef.current = 0;
            sfx.setAmbience(false);
            const cleared = outcomeRef.current === 'cleared';
            if (modeRef.current === 'daily' && dailyKeyRef.current && game) {
                const res = recordSnakeDailyRun(loadSnakeDaily(), dailyKeyRef.current, { apples: snakeApples(game), moves: movesRef.current, cleared });
                storeSnakeDaily(res.record);
                setDailyDay(res.day);
                setDailyImproved(res.improved);
            }
            if (cleared) {
                sfx.clear();
                haptic('win');
                getGlobalBgmController('arcade').duck(2400, 0.3);
                if (containerRef.current) celebrate(containerRef.current, { preset: 'stardust' });
            } else {
                if (modeRef.current === 'endless' && score > best) {
                    pbGhostHistoryRef.current = [...currentRunHistoryRef.current];
                }
                sfx.death();
                haptic('fail');
                recoilShakeRef.current = 16;
                getGlobalBgmController('arcade').duck(2000, 0.2);
                if (rect && game?.snake[0]) {
                    const head = game.snake[0];
                    const pxX = (head.x + 0.5) * cellW;
                    const pxY = (head.y + 0.5) * cellH;
                    particlesRef.current.push(...createDeathExplosion(pxX, pxY, 36));
                    ripplesRef.current.push(createSnakeRipple(pxX, pxY, '#ef4444', 60));
                }
            }
            recordAchievementEvent('snake-game', 'played');
        }
        previousScoreRef.current = score;
        previousStatusRef.current = status;
    }, [best, containerRef, game, getSfx, haptic, score, status]);

    // Load best
    useEffect(() => {
        const existing = getBest('snake-game');
        if (existing) {
            setBest(existing.value);
            return;
        }
        try {
            const legacy = Number(localStorage.getItem(LEGACY_BEST_KEY));
            if (Number.isFinite(legacy) && legacy > 0) {
                setBest(recordBest('snake-game', legacy, 'score', undefined, { trackPlay: false }).value);
            }
        } catch {
            /* ignore */
        }
    }, []);

    // Sub-millisecond touch/swipe handlers directly on the canvas surface
    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
        e.preventDefault();
        touchStart.current = { x: e.clientX, y: e.clientY };

        // If ready, any touch starts the game in default or tapped direction
        if (status === 'ready' || status === 'idle') {
            if (status === 'idle') {
                initGame();
                return;
            }
            const canvas = canvasRef.current;
            if (canvas) {
                const rect = canvas.getBoundingClientRect();
                const clickX = e.clientX - rect.left;
                const clickY = e.clientY - rect.top;
                const midX = rect.width / 2;
                const midY = rect.height / 2;
                const dir = calculateSwipeDirection(clickX - midX, clickY - midY, 15);
                changeDir(dir?.x ?? 1, dir?.y ?? 0);
            }
        }
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
        if (!touchStart.current) return;
        if (status !== 'playing' && status !== 'ready' && status !== 'paused') return;

        const dx = e.clientX - touchStart.current.x;
        const dy = e.clientY - touchStart.current.y;
        const dir = calculateSwipeDirection(dx, dy, 18);

        if (dir) {
            changeDir(dir.x, dir.y);
            activeTouchDirRef.current = dir;
            if (touchTimerRef.current) window.clearTimeout(touchTimerRef.current);
            touchTimerRef.current = window.setTimeout(() => {
                activeTouchDirRef.current = null;
            }, 180);
            // Continuous swipe tracking
            touchStart.current = { x: e.clientX, y: e.clientY };
        }
    };

    const handlePointerUp = () => {
        touchStart.current = null;
    };

    const [shareCopied, setShareCopied] = useState(false);
    const [shareCardCopied, setShareCardCopied] = useState(false);

    const handleShareScore = useCallback(() => {
        const origin = typeof window !== 'undefined' ? window.location.origin : 'https://game.oiyo.net';
        const challengeUrl = buildChallengeUrl({
            baseUrl: origin,
            locale: loc,
            slug: 'snake-game',
            // The seed this run was played on, so a friend gets the same apples.
            seed: runSeedRef.current || (Date.now() >>> 0),
            score,
        });
        const shareText = generateChallengeCopy({
            locale: loc,
            gameTitle: t.title,
            score,
            url: challengeUrl,
        });
        if (typeof navigator !== 'undefined' && navigator.clipboard) {
            navigator.clipboard.writeText(shareText).then(() => {
                setShareCopied(true);
                setTimeout(() => setShareCopied(false), 2500);
            });
        }
    }, [loc, score, t.title]);

    const handleShareCard = useCallback(async () => {
        try {
            const canvas = createShareCardCanvas({
                title: t.title,
                subtitle: mode === 'daily' ? d.daily : 'SNAKE ARCADE',
                score,
                bestScore: best,
                slug: 'snake-game',
                qrUrl: typeof window !== 'undefined' ? window.location.href : undefined,
                customStats: mode === 'daily'
                    ? [
                        { label: d.apples, value: `${apples}/${SNAKE_DAILY_GOAL}` },
                        { label: d.moves, value: moves },
                    ]
                    : [
                        { label: d.length, value: length },
                        { label: d.activeAugments, value: activeAugments.length },
                    ],
            });
            const copied = await copyShareCardToClipboard(canvas);
            if (copied) {
                setShareCardCopied(true);
                setTimeout(() => setShareCardCopied(false), 2500);
            } else {
                downloadShareCard(canvas, `oiyo-snake-${score}pts.png`);
                setShareCardCopied(true);
                setTimeout(() => setShareCardCopied(false), 2500);
            }
        } catch {
            // fallback
        }
    }, [t.title, score, best, length, activeAugments.length, mode, d, apples, moves]);

    const isDaily = mode === 'daily';
    const cleared = outcome === 'cleared';
    const todayDaily = snakeDailyToday();
    const nextDailyMinutes = phase === 'result' ? minutesUntilNextDaily() : 0;
    const causeLine = deathCause === 'wall' ? d.wall : d.self;
    const challengeInfo = challengeRun && challengeRef.current?.score !== undefined && !isDaily
        ? { challengerScore: challengeRef.current.score, ...evaluateChallengeResult(score, challengeRef.current.score) }
        : undefined;
    return (
        <GameShell
            locale={loc}
            title={t.title}
            subtitle={t.subtitle}
            keyart={SNAKE_GAME_SPRITES.keyart}
            phase={phase}
            score={score}
            best={best}
            muted={muted}
            onToggleMute={toggleMute}
            isImmersive={isImmersive}
            onTogglePortal={togglePortal}
            portalLabels={portalLabels}
            containerRef={containerRef}
            onStart={() => initGame()}
            onPause={() => setGame((current) => current ? pauseSnake(current) : current)}
            onResume={() => setGame((current) => current ? resumeSnake(current) : current)}
            onRetry={() => initGame()}
            resultTitle={cleared ? d.clearTitle : t.over}
            resultSubtitle={cleared ? d.clearSub(moves) : causeLine}
            resultStats={isDaily
                ? [
                    { label: d.apples, value: `${apples}/${SNAKE_DAILY_GOAL}` },
                    { label: d.moves, value: moves },
                    { label: d.todayBest, value: dailyDay?.bestMoves ?? '-' },
                    { label: d.length, value: length },
                ]
                : [
                    { label: t.score, value: score },
                    { label: d.length, value: length },
                    { label: t.best, value: best },
                ]}
            resultExtra={
                <div className="space-y-2">
                    <p
                        className={`rounded-xl border px-3 py-2 text-xs font-black ${cleared
                            ? 'border-chart-2/50 bg-chart-2/15 text-chart-2'
                            : 'border-destructive/40 bg-destructive/10 text-destructive'}`}
                    >
                        {cleared
                            ? (dailyImproved ? d.newDailyBest : d.dailyBest(dailyDay?.bestMoves ?? moves))
                            : isDaily ? d.dailyFailSub(apples, SNAKE_DAILY_GOAL) : `${t.score} ${score} · ${t.best} ${best}`}
                    </p>
                    {isDaily && (
                        <p className="text-xs font-bold text-muted-foreground">
                            {d.nextDaily(Math.floor(nextDailyMinutes / 60), nextDailyMinutes % 60)}
                        </p>
                    )}
                    <button
                        type="button"
                        onClick={() => initGame(isDaily ? 'endless' : 'daily')}
                        className="flex min-h-11 w-full items-center justify-center rounded-xl border border-primary/40 bg-primary/10 px-3 text-xs font-black text-primary hover:bg-primary/20"
                    >
                        {isDaily ? d.backEndless : d.tryDaily}
                    </button>
                </div>
            }
            challengeInfo={challengeInfo}
            onShare={handleShareScore}
            shareCopied={shareCopied}
            onShareCard={handleShareCard}
            shareCardCopied={shareCardCopied}
            controlsHint={t.hint}
            extraHeaderActions={
                <div className="flex items-center gap-1.5 overflow-x-auto max-w-52 sm:max-w-xs py-1">
                    <span className="px-2 py-1 rounded-lg border border-border bg-muted/60 text-xs font-bold flex items-center gap-1 shrink-0">
                        <img src={SNAKE_GAME_UI_SPRITES.viper} alt="" className="size-4 object-contain" />
                        <span>{isDaily ? `${d.apples}: ${apples}/${SNAKE_DAILY_GOAL}` : `${d.length}: ${length}`}</span>
                    </span>
                    <span className="px-2 py-1 rounded-lg border border-border bg-muted/60 text-xs font-bold flex items-center gap-1 shrink-0">
                        <img src={SNAKE_GAME_UI_SPRITES.trophy} alt="" className="size-4 object-contain" />
                        <span>{best}</span>
                    </span>
                    {activeAugments.map((augId, i) => {
                        const item = AUGMENTS_CATALOG.find((a) => a.id === augId);
                        if (!item) return null;
                        return (
                            <span
                                key={`${augId}-${i}`}
                                title={item.name[loc] ?? item.name.en}
                                className="px-2 py-1 rounded-lg border border-border bg-muted/60 text-xs font-bold flex items-center gap-1 shrink-0"
                            >
                                <img src={SNAKE_GAME_UI_SPRITES.apple} alt="" className="size-3.5 object-contain" />
                                <span className="hidden sm:inline">{item.name[loc] ?? item.name.en}</span>
                                {augId === 'ghost' && ghostCharges > 0 && (
                                    <span className="font-mono text-primary font-black">x{ghostCharges}</span>
                                )}
                            </span>
                        );
                    })}
                </div>
            }
        >
            <div className="relative w-full h-full flex flex-col items-center justify-center bg-background overflow-hidden p-2 sm:p-4">
                {/* 100% Canvas GPU Game Arena */}
                <div
                    data-game-surface
                    className="relative aspect-square w-full max-w-md mx-auto rounded-2xl border border-border overflow-hidden touch-none select-none bg-background shadow-xl flex items-center justify-center"
                >
                    <canvas
                        ref={canvasRef}
                        onPointerDown={handlePointerDown}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                        className="w-full h-full block cursor-pointer touch-none"
                        aria-label={t.title}
                    />

                    {/* Ready state overlay */}
                    {status === 'ready' && !draftChoices && (
                        <div className="absolute inset-0 bg-background/70 backdrop-blur-md flex flex-col items-center justify-center gap-3 p-4 text-center pointer-events-none animate-in fade-in">
                            {/* Run picker on the board: the endless run or today's daily garden. Gone at the first move. */}
                            <div role="group" aria-label={`${d.endless} / ${d.daily}`} className="pointer-events-auto flex rounded-full border border-border bg-background/90 p-1 shadow-sm">
                                {(['endless', 'daily'] as const).map((m) => (
                                    <button
                                        key={m}
                                        type="button"
                                        aria-pressed={mode === m}
                                        onClick={() => { if (mode !== m) initGame(m); }}
                                        className={`min-h-11 rounded-full px-4 text-xs font-black transition-colors ${mode === m ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                                    >
                                        {m === 'daily' ? `${d.daily} #${todayDaily.number}` : d.endless}
                                    </button>
                                ))}
                            </div>
                            {isDaily && (
                                <p className="max-w-72 rounded-2xl border border-chart-2/40 bg-chart-2/10 px-4 py-2 text-xs font-bold text-foreground">
                                    {d.dailyLine(todayDaily.number, SNAKE_DAILY_GOAL)}
                                    {dailyDay?.bestMoves ? <span className="mt-1 block text-chart-2">{d.dailyBest(dailyDay.bestMoves)}</span> : null}
                                </p>
                            )}
                            <p className="max-w-64 rounded-2xl bg-background/90 px-5 py-3 text-sm font-bold text-foreground shadow-sm border border-border">
                                {t.ready}
                            </p>
                        </div>
                    )}

                    {/* Augment Draft Modal (Milestone Roguelite Choices) */}
                    {draftChoices && (
                        <div className="absolute inset-0 z-40 bg-background/90 backdrop-blur-md flex flex-col items-center justify-center p-4 text-center animate-in fade-in duration-200 pointer-events-auto">
                            <div className="max-w-md w-full space-y-3">
                                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-primary/40 bg-primary/10 text-primary text-xs font-black">
                                    <img src={SNAKE_GAME_UI_SPRITES.augment} alt="" className="size-4 object-contain" />
                                    <span>{d.draftTitle}</span>
                                </div>
                                <h3 className="text-xl font-black text-foreground tracking-tight">
                                    {d.draftTitle}
                                </h3>
                                <p className="text-xs text-muted-foreground">{d.draftHint}</p>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
                                    {draftChoices.map((choice, idx) => (
                                        <TiltAugmentChoiceCard
                                            key={choice.id}
                                            choice={choice}
                                            idx={idx}
                                            loc={loc}
                                            onSelect={() => selectAugment(choice)}
                                        />
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* Mobile Virtual Direction Pad */}
                <div className="mt-3 flex flex-col items-center gap-1.5 sm:pointer-fine:hidden touch-none shrink-0" role="group" aria-label={d.pad}>
                    <button
                        type="button"
                        data-game-control
                        aria-label={d.up}
                        onPointerDown={(e) => { e.preventDefault(); changeDir(0, -1); }}
                        className="w-12 h-12 rounded-xl bg-muted/60 border border-border flex items-center justify-center text-lg font-black text-foreground shadow-xs active:bg-primary/20 active:border-primary active:scale-95 transition-all"
                    >
                        ▲
                    </button>
                    <div className="flex gap-4">
                        <button
                            type="button"
                            data-game-control
                            aria-label={d.left}
                            onPointerDown={(e) => { e.preventDefault(); changeDir(-1, 0); }}
                            className="w-12 h-12 rounded-xl bg-muted/60 border border-border flex items-center justify-center text-lg font-black text-foreground shadow-xs active:bg-primary/20 active:border-primary active:scale-95 transition-all"
                        >
                            ◀
                        </button>
                        <button
                            type="button"
                            data-game-control
                            aria-label={d.down}
                            onPointerDown={(e) => { e.preventDefault(); changeDir(0, 1); }}
                            className="w-12 h-12 rounded-xl bg-muted/60 border border-border flex items-center justify-center text-lg font-black text-foreground shadow-xs active:bg-primary/20 active:border-primary active:scale-95 transition-all"
                        >
                            ▼
                        </button>
                        <button
                            type="button"
                            data-game-control
                            aria-label={d.right}
                            onPointerDown={(e) => { e.preventDefault(); changeDir(1, 0); }}
                            className="w-12 h-12 rounded-xl bg-muted/60 border border-border flex items-center justify-center text-lg font-black text-foreground shadow-xs active:bg-primary/20 active:border-primary active:scale-95 transition-all"
                        >
                            ▶
                        </button>
                    </div>
                </div>

                <div className="mt-3 flex justify-between text-xs font-bold text-muted-foreground uppercase tracking-widest shrink-0 max-w-sm w-full mx-auto">
                    <span>{t.hint}</span>
                    <span>{t.best}: {best}</span>
                </div>
            </div>
        </GameShell>
    );
};

export default SnakeGame;
