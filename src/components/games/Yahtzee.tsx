import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Die, GameContainer } from '../ui/game/GamePrimitives';
import {
    hasYahtzeeBonus, initializeGame, legalCategories, nextYahtzeeRandom, recommendYahtzeeCategory, reviewYahtzeeChoice, rollDice, scoreCategory, toggleHoldDie,
    UPPER_CATEGORIES, LOWER_CATEGORIES,
    type Category, type GameState, type YahtzeeChoiceReview,
} from '../../lib/games/yahtzee';
import { clearYahtzeeSave, loadYahtzeeSave, restoredYahtzeeSeconds, storeYahtzeeSave } from '../../lib/games/yahtzee-save';
import { getBest, recordBest } from '../../lib/games/records';
import { celebrate } from '../../lib/games/celebration';
import { copyShareCardToClipboard, createShareCardCanvas, downloadShareCard } from '../../lib/games/share-card';
import { Maximize2, Minimize2, Share2, Volume2, VolumeX } from 'lucide-react';
import { useArcadePortal } from '../../lib/games/arcade-portal';
import { YAHTZEE_UI_SPRITES } from '../../lib/games/sprites';
import { pickText } from "../../lib/games/pick-text";

const BEST_KEY = 'oiyo-yahtzee-best';
const ROLL_MS = 500;

const createRandomSeed = () => {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
        return crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
    }
    return Math.floor(Math.random() * 0x1_0000_0000);
};

const formatSeconds = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

const COPY = {
    ko: {
        title: '파이브 다이스', subtitle: 'Dice Strategy',
        round: (n: number) => `라운드 ${n} / 13`, rollsLeft: (n: number) => `남은 굴림 ${n}`,
        total: '총점', best: '최고 기록', roll: '주사위 굴리기 🎲', rollFirst: '먼저 주사위를 굴리세요',
        gameOver: '게임 종료!', playAgain: '다시 하기', holdHint: '주사위를 눌러 고정/해제',
        upper: '상단 섹션', lower: '하단 섹션', bonus: '보너스 (63점 이상 +35)', yahtzeeBonus: '파이브 다이스 보너스',
        rules: '규칙 보기', joker: '추가 파이브 다이스! 같은 눈의 상단 칸을 먼저 채워야 합니다.',
        time: '시간', sound: '소리', recommendation: '추천', upperReason: '상단 보너스에 유리', scoreReason: '현재 최고 점수', jokerReason: '공식 조커 규칙', breakdown: '결과 분석', zeroes: '0점 칸', nextGoal: '다음 목표', points: '점',
        rulesBody: ['13라운드 동안 매 라운드 주사위 5개를 최대 3번 굴립니다.', '굴림 사이에 주사위를 눌러 고정할 수 있습니다.', '굴림 후 점수표에서 한 칸을 선택해 채점합니다(빈 칸은 0점 처리 가능).', '상단(1~6) 합계가 63점 이상이면 +35 보너스.', '파이브 다이스(같은 눈 5개)는 50점, 이후 추가 파이브 다이스마다 +100 보너스.'],
        cats: { aces: '1 (Aces)', twos: '2 (Twos)', threes: '3 (Threes)', fours: '4 (Fours)', fives: '5 (Fives)', sixes: '6 (Sixes)', threeOfAKind: '트리플', fourOfAKind: '포카드', fullHouse: '풀하우스', smallStraight: '스몰 스트레이트', largeStraight: '라지 스트레이트', yahtzee: '파이브 다이스!', chance: '찬스' },
    },
    en: {
        title: 'Five Dice', subtitle: 'Dice Strategy',
        round: (n: number) => `Round ${n} / 13`, rollsLeft: (n: number) => `Rolls left ${n}`,
        total: 'Total', best: 'Best', roll: 'Roll Dice 🎲', rollFirst: 'Roll the dice first',
        gameOver: 'Game Over!', playAgain: 'Play Again', holdHint: 'Tap a die to hold/release it',
        upper: 'Upper Section', lower: 'Lower Section', bonus: 'Bonus (63+ → +35)', yahtzeeBonus: 'Five Dice Bonus',
        rules: 'Rules', joker: 'Extra Five Dice! Score the matching upper box first.',
        time: 'Time', sound: 'Sound', recommendation: 'Suggested', upperReason: 'helps the upper bonus', scoreReason: 'highest score now', jokerReason: 'official Joker rule', breakdown: 'Breakdown', zeroes: 'Zero boxes', nextGoal: 'Next target', points: 'pts',
        rulesBody: ['Play 13 rounds; each round roll five dice up to 3 times.', 'Tap dice between rolls to hold them.', 'After rolling, pick one scorecard category (you may take a 0).', 'Upper section (1–6) totalling 63+ earns a +35 bonus.', 'Five Dice (five of a kind) scores 50; each extra five-dice roll adds +100.'],
        cats: { aces: 'Aces', twos: 'Twos', threes: 'Threes', fours: 'Fours', fives: 'Fives', sixes: 'Sixes', threeOfAKind: '3 of a Kind', fourOfAKind: '4 of a Kind', fullHouse: 'Full House', smallStraight: 'Small Straight', largeStraight: 'Large Straight', yahtzee: 'Five Dice!', chance: 'Chance' },
    },
    ja: {
        title: 'ファイブダイス', subtitle: 'Dice Strategy',
        round: (n: number) => `ラウンド ${n} / 13`, rollsLeft: (n: number) => `残り ${n} 回`,
        total: '合計', best: 'ベスト', roll: 'サイコロを振る 🎲', rollFirst: 'まずサイコロを振ってください',
        gameOver: 'ゲーム終了！', playAgain: 'もう一度', holdHint: 'サイコロをタップでホールド/解除',
        upper: '上段セクション', lower: '下段セクション', bonus: 'ボーナス (63点以上 +35)', yahtzeeBonus: 'ファイブダイスボーナス',
        rules: 'ルール', joker: '追加ファイブダイス！同じ目の上段を先に記入します。',
        time: '時間', sound: '音', recommendation: 'おすすめ', upperReason: '上段ボーナスに有利', scoreReason: '現在の最高点', jokerReason: '公式ジョーカールール', breakdown: '結果分析', zeroes: '0点の枠', nextGoal: '次の目標', points: '点',
        rulesBody: ['13ラウンド、各ラウンドで5個のサイコロを最大3回振ります。', '振る合間にサイコロをタップしてホールドできます。', '振った後、スコア表から1つのカテゴリを選んで記入します(0点も可)。', '上段(1〜6)の合計が63点以上で+35ボーナス。', 'ファイブダイス(同じ目5個)は50点、以降の追加ファイブダイスは+100。'],
        cats: { aces: '1の目', twos: '2の目', threes: '3の目', fours: '4の目', fives: '5の目', sixes: '6の目', threeOfAKind: 'スリーカード', fourOfAKind: 'フォーカード', fullHouse: 'フルハウス', smallStraight: 'Sストレート', largeStraight: 'Lストレート', yahtzee: 'ファイブダイス！', chance: 'チャンス' },
    },
    zh: {
        title: '五骰计分', subtitle: 'Dice Strategy',
        round: (n: number) => `第 ${n} / 13 轮`, rollsLeft: (n: number) => `剩余 ${n} 次`,
        total: '总分', best: '最高分', roll: '掷骰子 🎲', rollFirst: '请先掷骰子',
        gameOver: '游戏结束！', playAgain: '再来一局', holdHint: '点击骰子锁定/解锁',
        upper: '上区', lower: '下区', bonus: '奖励 (满63分 +35)', yahtzeeBonus: '快艇奖励',
        rules: '规则', joker: '额外快艇！必须先填写对应点数的上区。',
        time: '时间', sound: '声音', recommendation: '建议', upperReason: '有利于上区奖励', scoreReason: '当前最高分', jokerReason: '官方百搭规则', breakdown: '结果分析', zeroes: '零分格', nextGoal: '下一目标', points: '分',
        rulesBody: ['共13轮，每轮最多掷5颗骰子3次。', '两次投掷之间可点击骰子锁定。', '掷完后在计分表中选择一格计分(可记0分)。', '上区(1~6)合计满63分获得+35奖励。', '快艇(五个相同)得50分，之后每次额外快艇+100。'],
        cats: { aces: '一点', twos: '二点', threes: '三点', fours: '四点', fives: '五点', sixes: '六点', threeOfAKind: '三条', fourOfAKind: '四条', fullHouse: '葫芦', smallStraight: '小顺', largeStraight: '大顺', yahtzee: '快艇！', chance: '全选' },
    },
    fr: {
        title: 'Five Dice', subtitle: 'Dice Strategy',
        round: (n: number) => `Manche ${n} / 13`, rollsLeft: (n: number) => `Lancers restants ${n}`,
        total: 'Total', best: 'Record', roll: 'Lancer les dés 🎲', rollFirst: "Lancez d'abord les dés",
        gameOver: 'Partie terminée !', playAgain: 'Rejouer', holdHint: 'Touchez un dé pour le garder/relâcher',
        upper: 'Section supérieure', lower: 'Section inférieure', bonus: 'Bonus (63+ → +35)', yahtzeeBonus: 'Bonus Five Dice',
        rules: 'Règles', joker: "Five Dice supplémentaire ! Remplissez d'abord la case supérieure correspondante.",
        time: 'Temps', sound: 'Son', recommendation: 'Conseil', upperReason: 'favorise le bonus supérieur', scoreReason: 'meilleur score actuel', jokerReason: 'règle Joker officielle', breakdown: 'Analyse', zeroes: 'Cases à zéro', nextGoal: 'Prochain objectif', points: 'pts',
        rulesBody: ['13 manches ; à chaque manche, lancez 5 dés jusqu\'à 3 fois.', 'Touchez les dés entre les lancers pour les garder.', 'Après un lancer, choisissez une case du tableau (0 possible).', 'Section supérieure (1–6) à 63+ : bonus de +35.', 'Le Five Dice (5 identiques) vaut 50 ; chaque Five Dice suivant +100.'],
        cats: { aces: 'As', twos: 'Deux', threes: 'Trois', fours: 'Quatre', fives: 'Cinq', sixes: 'Six', threeOfAKind: 'Brelan', fourOfAKind: 'Carré', fullHouse: 'Full', smallStraight: 'Petite suite', largeStraight: 'Grande suite', yahtzee: 'Five Dice !', chance: 'Chance' },
    },
    es: {
        title: 'Five Dice', subtitle: 'Dice Strategy',
        round: (n: number) => `Ronda ${n} / 13`, rollsLeft: (n: number) => `Tiradas restantes ${n}`,
        total: 'Total', best: 'Récord', roll: 'Lanzar dados 🎲', rollFirst: 'Lanza los dados primero',
        gameOver: '¡Fin del juego!', playAgain: 'Jugar otra vez', holdHint: 'Toca un dado para fijarlo/soltarlo',
        upper: 'Sección superior', lower: 'Sección inferior', bonus: 'Bono (63+ → +35)', yahtzeeBonus: 'Bono Five Dice',
        rules: 'Reglas', joker: '¡Five Dice extra! Primero debes anotar la casilla superior correspondiente.',
        time: 'Tiempo', sound: 'Sonido', recommendation: 'Sugerencia', upperReason: 'ayuda al bono superior', scoreReason: 'mayor puntuación actual', jokerReason: 'regla oficial del comodín', breakdown: 'Análisis', zeroes: 'Casillas en cero', nextGoal: 'Próximo objetivo', points: 'pts',
        rulesBody: ['13 rondas; en cada una lanza 5 dados hasta 3 veces.', 'Toca los dados entre tiradas para fijarlos.', 'Tras lanzar, elige una casilla del marcador (puedes anotar 0).', 'Sección superior (1–6) con 63+ gana un bono de +35.', 'El Five Dice (5 iguales) vale 50; cada Five Dice extra suma +100.'],
        cats: { aces: 'Unos', twos: 'Doses', threes: 'Treses', fours: 'Cuatros', fives: 'Cincos', sixes: 'Seises', threeOfAKind: 'Trío', fourOfAKind: 'Póker', fullHouse: 'Full', smallStraight: 'Escalera corta', largeStraight: 'Escalera larga', yahtzee: '¡Five Dice!', chance: 'Suerte' },
    },
} as const;

const CHOICE_COPY:Record<keyof typeof COPY,{last:string;cost:string;matched:string}>={ko:{last:'직전 선택',cost:'즉시 점수 차이',matched:'추천과 같은 점수'},en:{last:'Last choice',cost:'immediate score gap',matched:'matched the suggested score'},ja:{last:'直前の選択',cost:'即時得点差',matched:'おすすめと同点'},zh:{last:'上次选择',cost:'即时分差',matched:'与建议同分'},fr:{last:'Dernier choix',cost:'écart immédiat',matched:'même score que le conseil'},es:{last:'Última elección',cost:'diferencia inmediata',matched:'igualó la puntuación sugerida'}};

const Yahtzee: React.FC<{ locale?: string }> = ({ locale = 'ko' }) => {
    const t = COPY[(locale as keyof typeof COPY)] ?? COPY.en;
    const choiceCopy=CHOICE_COPY[locale as keyof typeof COPY]??CHOICE_COPY.en;
    const { isImmersive, containerRef, togglePortal, labels: portalLabels } = useArcadePortal({ locale: (locale as any) || 'ko' });

    const rngState = useRef(0x5eed_cafe);
    const nextRandom = useCallback(() => {
        const next = nextYahtzeeRandom(rngState.current);
        rngState.current = next.state;
        return next.value;
    }, []);
    const [state, setState] = useState<GameState>(() => initializeGame(nextRandom));
    const [best, setBest] = useState(0);
    const [seconds, setSeconds] = useState(0);
    const [hydrated, setHydrated] = useState(false);
    const [rolling, setRolling] = useState(false);
    const [showRules, setShowRules] = useState(false);
    const [muted, setMuted] = useState<boolean>(() => {
        try {
            if (typeof window !== 'undefined' && window.localStorage) {
                return window.localStorage.getItem('yahtzee_sound_muted') === 'true';
            }
        } catch {}
        return false;
    });
    const toggleMute = useCallback(() => {
        setMuted((m) => {
            const next = !m;
            try {
                if (typeof window !== 'undefined' && window.localStorage) {
                    window.localStorage.setItem('yahtzee_sound_muted', String(next));
                }
            } catch {}
            return next;
        });
    }, []);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null;
            if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
            if (e.key === 'f' || e.key === 'F') {
                e.preventDefault();
                togglePortal();
            } else if (e.key === 'm' || e.key === 'M') {
                e.preventDefault();
                toggleMute();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [togglePortal, toggleMute]);

    const [lastChoice,setLastChoice]=useState<YahtzeeChoiceReview|null>(null);
    const [shareCardCopied, setShareCardCopied] = useState(false);
    const rollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const audioContext = useRef<AudioContext | null>(null);
    const scoreButtonRefs = useRef(new Map<Category, HTMLButtonElement>());

    const playTone = useCallback((frequency: number, duration = 0.08) => {
        if (muted || typeof window === 'undefined') return;
        try {
            const AudioContextClass = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
            if (!AudioContextClass) return;
            const context = audioContext.current ?? new AudioContextClass();
            audioContext.current = context;
            const oscillator = context.createOscillator();
            const gain = context.createGain();
            oscillator.frequency.value = frequency;
            gain.gain.setValueAtTime(0.045, context.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + duration);
            oscillator.connect(gain).connect(context.destination);
            oscillator.start();
            oscillator.stop(context.currentTime + duration);
        } catch { /* audio is progressive enhancement */ }
    }, [muted]);

    const playDiceShakeSound = useCallback(() => {
        if (muted || typeof window === 'undefined') return;
        try {
            const AudioContextClass = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
            if (!AudioContextClass) return;
            const context = audioContext.current ?? new AudioContextClass();
            audioContext.current = context;
            const now = context.currentTime;
            for (let i = 0; i < 5; i++) {
                const osc = context.createOscillator();
                const gain = context.createGain();
                osc.type = i % 2 === 0 ? "triangle" : "sine";
                osc.frequency.setValueAtTime(450 + Math.random() * 550, now + i * 0.035);
                gain.gain.setValueAtTime(0.04, now + i * 0.035);
                gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.035 + 0.03);
                osc.connect(gain).connect(context.destination);
                osc.start(now + i * 0.035);
                osc.stop(now + i * 0.035 + 0.035);
            }
        } catch {}
    }, [muted]);

    useEffect(() => {
        try {
            const legacyBest = Number(localStorage.getItem(BEST_KEY));
            const unifiedBest = getBest('five-dice');
            const migratedBest = Math.max(
                Number.isFinite(legacyBest) && legacyBest > 0 ? legacyBest : 0,
                unifiedBest?.unit === 'score' ? unifiedBest.value : 0,
            );
            if (migratedBest > 0) {
                setBest(migratedBest);
                recordBest('five-dice', migratedBest, 'score', undefined, { trackPlay: false });
            }
            const saved = loadYahtzeeSave();
            if (saved) {
                rngState.current = saved.rngState;
                setState(saved.state);
                setSeconds(restoredYahtzeeSeconds(saved));
            } else {
                rngState.current = createRandomSeed();
                setState(initializeGame(nextRandom));
            }
        } catch { /* ignore */ }
        setHydrated(true);
        return () => {
            if (rollTimer.current) clearTimeout(rollTimer.current);
            void audioContext.current?.close();
        };
    }, []);

    const hasStarted = state.round > 1 || state.rollsLeft < 3;

    useEffect(() => {
        if (!hydrated || !hasStarted || state.isGameOver) return;
        const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
        return () => window.clearInterval(timer);
    }, [hasStarted, hydrated, state.isGameOver]);

    useEffect(() => {
        if (!hydrated || !hasStarted || rolling || state.isGameOver) return;
        storeYahtzeeSave({ state, rngState: rngState.current, seconds, savedAtEpochMs: Date.now() });
    }, [hasStarted, hydrated, rolling, seconds, state]);

    const handleRoll = () => {
        if (rolling || state.rollsLeft <= 0 || state.isGameOver) return;
        playDiceShakeSound();
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            try { navigator.vibrate([25, 35, 25]); } catch {}
        }
        setRolling(true);
        rollTimer.current = setTimeout(() => {
            setRolling(false);
            setState((s) => rollDice(s, nextRandom));
        }, ROLL_MS);
    };

    const handleScore = (category: Category) => {
        if (rolling) return;
        setLastChoice(reviewYahtzeeChoice(state,category));
        setState((s) => {
            const next = scoreCategory(s, category);
            const isYahtzeeHit = category === 'yahtzee' && (next.scorecard.lower.yahtzee.score ?? 0) === 50;
            const isExtraYahtzee = next.scorecard.yahtzeeBonusCount > s.scorecard.yahtzeeBonusCount;
            if (isYahtzeeHit && containerRef.current) {
                celebrate(containerRef.current, { preset: "coins", label: "YAHTZEE!" });
            } else if (isExtraYahtzee && containerRef.current) {
                celebrate(containerRef.current, { preset: "stardust", label: "+100 YAHTZEE!" });
            } else if (s.scorecard.upperBonus === 0 && next.scorecard.upperBonus > 0 && containerRef.current) {
                celebrate(containerRef.current, { preset: "tiles", label: "+35 BONUS!" });
            }
            playTone(isYahtzeeHit || isExtraYahtzee ? 880 : hasYahtzeeBonus(s) ? 660 : 440, isYahtzeeHit || isExtraYahtzee ? 0.3 : 0.1);
            if (next.isGameOver && next.scorecard.totalScore > best) {
                setBest(next.scorecard.totalScore);
                try { localStorage.setItem(BEST_KEY, String(next.scorecard.totalScore)); } catch { /* ignore */ }
                recordBest('five-dice', next.scorecard.totalScore, 'score');
            }
            if (next.isGameOver) clearYahtzeeSave();
            return next;
        });
    };

    const restart = () => {
        clearYahtzeeSave();
        rngState.current = createRandomSeed();
        setSeconds(0);
        setLastChoice(null);
        setState(initializeGame(nextRandom));
    };

    const canPick = state.rollsLeft < 3 && !state.isGameOver && !rolling;
    const legal = new Set(legalCategories(state));
    const forcedJoker = hasYahtzeeBonus(state) && legal.size === 1;
    const recommendation = recommendYahtzeeCategory(state);
    const recommendationReason = recommendation?.reason === 'joker' ? t.jokerReason : recommendation?.reason === 'upper-bonus' ? t.upperReason : t.scoreReason;
    const upperScore = UPPER_CATEGORIES.reduce((total, category) => total + (state.scorecard.upper[category].score ?? 0), 0);
    const zeroCount = [...UPPER_CATEGORIES.map((category) => state.scorecard.upper[category]), ...LOWER_CATEGORIES.map((category) => state.scorecard.lower[category])]
        .filter((cell) => cell.used && cell.score === 0).length;
    const nextTarget = Math.max(best, Math.ceil((state.scorecard.totalScore + 1) / 25) * 25);

    useEffect(() => {
        if (!canPick || !recommendation) return;
        const timer = window.setTimeout(() => scoreButtonRefs.current.get(recommendation.category)?.focus(), 0);
        return () => window.clearTimeout(timer);
    }, [canPick, recommendation?.category, state.round]);

    const moveScoreFocus = (category: Category, direction: 1 | -1) => {
        const selectable = legalCategories(state);
        const index = selectable.indexOf(category);
        if (index < 0) return;
        const next = selectable[(index + direction + selectable.length) % selectable.length];
        scoreButtonRefs.current.get(next)?.focus();
    };

    const handleShareCard = useCallback(async () => {
        try {
            const canvas = createShareCardCanvas({
                title: t.title,
                subtitle: `Score: ${state.scorecard.totalScore} · Upper: ${upperScore + state.scorecard.upperBonus}`,
                score: `${state.scorecard.totalScore} PTS`,
                bestScore: best ? `${best} PTS` : undefined,
                slug: "five-dice",
                durationSeconds: seconds,
                locale,
                customStats: [
                    { label: t.upper, value: `${upperScore + state.scorecard.upperBonus}` },
                    { label: t.yahtzeeBonus, value: `${state.scorecard.yahtzeeBonusCount * 100}` },
                    { label: t.zeroes, value: `${zeroCount}` },
                ],
            });
            const success = await copyShareCardToClipboard(canvas);
            if (success) {
                setShareCardCopied(true);
                setTimeout(() => setShareCardCopied(false), 2500);
            } else {
                downloadShareCard(canvas, `five-dice-${state.scorecard.totalScore}pts.png`);
            }
        } catch { /* best effort */ }
    }, [best, locale, seconds, state.scorecard.totalScore, state.scorecard.upperBonus, state.scorecard.yahtzeeBonusCount, t.title, t.upper, t.yahtzeeBonus, t.zeroes, upperScore, zeroCount]);

    const ScoreRow: React.FC<{ category: Category; section: 'upper' | 'lower' }> = ({ category, section }) => {
        const cell = section === 'upper'
            ? state.scorecard.upper[category as keyof typeof state.scorecard.upper]
            : state.scorecard.lower[category as keyof typeof state.scorecard.lower];
        const isRec = recommendation?.category === category && canPick && legal.has(category);
        return (
            <tr className={`border-b border-border/50 transition-colors ${isRec ? 'bg-primary/5' : ''}`}>
                <td className="py-1.5 px-3 text-sm font-medium text-foreground">
                    <div className="flex items-center justify-between gap-1">
                        <span>{t.cats[category]}</span>
                        {isRec && <span className="text-xs font-black text-primary animate-pulse">✨ {t.recommendation}</span>}
                    </div>
                </td>
                <td className={`p-0 text-center text-sm w-20 ${cell.used ? 'bg-muted/60 font-black text-foreground' : 'text-muted-foreground'}`}>
                    {cell.used ? <span className="inline-flex min-h-11 items-center">{cell.score}</span> : (
                        <button
                            ref={(node) => { if (node) scoreButtonRefs.current.set(category, node); else scoreButtonRefs.current.delete(category); }}
                            onClick={() => handleScore(category)}
                            onKeyDown={(event) => {
                                if (event.key === 'ArrowDown' || event.key === 'ArrowRight') { event.preventDefault(); moveScoreFocus(category, 1); }
                                if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') { event.preventDefault(); moveScoreFocus(category, -1); }
                            }}
                            disabled={!canPick || !legal.has(category)}
                            aria-label={`${t.cats[category]}: ${cell.possibleScore ?? 0}${isRec ? ` (${t.recommendation})` : ''}`}
                            className={`min-h-11 w-full px-3 transition-colors ${
                                isRec
                                    ? 'bg-primary/20 font-black text-primary ring-2 ring-primary/60'
                                    : canPick && legal.has(category)
                                    ? 'hover:bg-primary/10 text-muted-foreground focus-visible:outline-2 focus-visible:outline-primary'
                                    : 'cursor-not-allowed opacity-40'
                            }`}
                        >
                            {canPick ? cell.possibleScore ?? 0 : ''}
                        </button>
                    )}
                </td>
            </tr>
        );
    };

    return (
        <div
            ref={containerRef}
            data-game-surface
            className={
                isImmersive
                    ? "fixed inset-0 z-50 w-screen h-dvh bg-background p-3 sm:p-5 overflow-y-auto flex flex-col items-center justify-between m-0 select-none"
                    : "relative"
            }
        >
            <GameContainer title={t.title} subtitle={t.subtitle} onReset={restart}>
                {/* Status */}
                <div className="flex justify-between items-center mb-4 text-xs font-bold text-muted-foreground">
                    <div>
                        <div>{t.round(Math.min(state.round, 13))}</div>
                        <div>{t.rollsLeft(state.rollsLeft)}</div>
                        <div>{t.time}: {formatSeconds(seconds)}</div>
                    </div>
                    <div className="text-right flex flex-col items-end gap-1">
                        <div>{t.total}: <span className="text-primary text-lg font-black">{state.scorecard.totalScore}</span></div>
                        <div>{t.best}: <span className="text-chart-2 font-black">{best}</span></div>
                        <div className="flex items-center gap-1.5 pt-1">
                            <button
                                type="button"
                                onClick={toggleMute}
                                aria-pressed={!muted}
                                aria-label={muted ? portalLabels.unmute : portalLabels.mute}
                                title={`${muted ? portalLabels.unmute : portalLabels.mute} (M)`}
                                className="grid min-h-11 min-w-11 place-items-center rounded-lg border border-border text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            >
                                {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
                            </button>
                            <button
                                type="button"
                                onClick={togglePortal}
                                aria-pressed={isImmersive}
                                aria-label={isImmersive ? portalLabels.exit : portalLabels.enter}
                                title={`${isImmersive ? portalLabels.exit : portalLabels.enter} (F)`}
                                className="grid min-h-11 min-w-11 place-items-center rounded-lg border border-border text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            >
                                {isImmersive ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
                            </button>
                        </div>
                    </div>
                </div>

                {state.isGameOver ? (
                    <div className="py-10 text-center space-y-4 animate-fade-up motion-reduce:animate-none flex flex-col items-center" role="status" aria-live="polite">
                        <div className="flex items-center justify-center gap-3 mb-1">
                            <img
                                src={YAHTZEE_UI_SPRITES.diceCup}
                                alt="Leather Dice Cup"
                                width={40}
                                height={40}
                                className="drop-shadow-sm opacity-90"
                            />
                            <img
                                src={YAHTZEE_UI_SPRITES.trophy}
                                alt="Five Dice Master Trophy"
                                width={60}
                                height={60}
                                className="drop-shadow-lg animate-bounce"
                            />
                            <img
                                src={YAHTZEE_UI_SPRITES.goldDice}
                                alt="Golden 3D Dice"
                                width={40}
                                height={40}
                                className="drop-shadow-sm opacity-90"
                            />
                        </div>
                        <h4 className="text-2xl font-black text-foreground">{t.gameOver}</h4>
                        <p className="text-4xl font-black text-primary">{state.scorecard.totalScore}</p>
                        <div className="mx-auto max-w-sm rounded-2xl border border-border bg-muted/30 p-4 text-left text-sm">
                            <h5 className="mb-2 font-black">{t.breakdown}</h5>
                            <dl className="grid grid-cols-2 gap-2">
                                <dt>{t.upper}</dt><dd className="text-right font-bold">{upperScore + state.scorecard.upperBonus}</dd>
                                <dt>{t.yahtzeeBonus}</dt><dd className="text-right font-bold">{state.scorecard.yahtzeeBonusCount * 100}</dd>
                                <dt>{t.zeroes}</dt><dd className="text-right font-bold">{zeroCount}</dd>
                                <dt>{t.time}</dt><dd className="text-right font-bold">{formatSeconds(seconds)}</dd>
                            </dl>
                            <p className="mt-3 border-t border-border pt-3 font-bold">{t.nextGoal}: {nextTarget} {t.points}</p>
                        </div>
                        <div className="flex flex-wrap justify-center gap-3">
                            <button onClick={restart} className="px-8 py-3 bg-primary text-primary-foreground rounded-full font-bold shadow-lg hover:opacity-90 transition-opacity">
                                {t.playAgain}
                            </button>
                            <button
                                type="button"
                                onClick={handleShareCard}
                                className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-6 py-3 font-bold text-sm hover:bg-muted"
                            >
                                <Share2 className="size-4" />
                                <span>{shareCardCopied ? (pickText(locale, { ko: "✓ 카드 복사됨", en: "✓ Copied", ja: "✓ コピーしました", zh: "✓ 已复制", fr: "✓ Copié", es: "✓ Copiado" })) : (pickText(locale, { ko: "결과 카드 복사", en: "Share Result Card", ja: "結果カードをシェア", zh: "分享结果卡", fr: "Partager la carte de résultat", es: "Compartir tarjeta de resultado" }))}</span>
                            </button>
                        </div>
                    </div>
                ) : (
                    <>
                        {/* Dice tray */}
                        <div className="flex justify-center gap-2 sm:gap-3 my-4">
                            {state.diceValues.map((value, i) => (
                                <button
                                    key={i}
                                    onClick={() => { playTone(state.heldDice[i] ? 260 : 330); setState((s) => toggleHoldDie(s, i)); }}
                                    disabled={state.rollsLeft === 3 || state.rollsLeft === 0 || rolling}
                                    aria-pressed={state.heldDice[i]}
                                    aria-label={`Die ${i + 1}: ${value}${state.heldDice[i] ? ' (held)' : ''}`}
                                    className={`min-h-11 min-w-11 rounded-2xl p-1 transition-all ${
                                        state.heldDice[i] ? 'ring-4 ring-primary bg-primary/20 -translate-y-1.5 shadow-lg shadow-primary/25 scale-105' : 'hover:scale-105'
                                    } disabled:cursor-default`}
                                >
                                    <Die type="D6" value={value} rolling={rolling && !state.heldDice[i]} size={52} />
                                </button>
                            ))}
                        </div>
                        <p className="text-center text-xs text-muted-foreground mb-3">
                            {state.rollsLeft === 3 ? t.rollFirst : t.holdHint}
                        </p>
                        {forcedJoker && <p className="mb-3 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-center text-xs font-bold text-primary" role="status">🎯 {t.joker}</p>}
                        {recommendation && <p className="mb-3 text-center text-xs text-muted-foreground" role="status" aria-live="polite">💡 {t.recommendation}: <strong>{t.cats[recommendation.category]} · {recommendation.score}</strong> — {recommendationReason}</p>}
                        {lastChoice && <div className="mb-3 rounded-xl border border-border bg-muted/30 px-3 py-2 text-center text-xs text-muted-foreground"><strong>{choiceCopy.last}: {t.cats[lastChoice.chosen]} · {lastChoice.chosenScore}</strong>{lastChoice.opportunityCost>0?` · ${choiceCopy.cost} ${lastChoice.opportunityCost} (${t.cats[lastChoice.recommended]} ${lastChoice.recommendedScore})`:` · ${choiceCopy.matched}`}</div>}

                        <button
                            onClick={handleRoll}
                            disabled={state.rollsLeft === 0 || rolling}
                            className="min-h-11 w-full py-3 bg-primary text-primary-foreground rounded-2xl font-black shadow-md hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                        >
                            {t.roll}
                        </button>

                        {/* Scorecard */}
                        <div className="mt-6 grid sm:grid-cols-2 gap-4">
                            <table className="w-full border-collapse">
                                <thead>
                                    <tr><th colSpan={2} className="text-left py-2 px-3 text-xs font-black uppercase tracking-widest text-muted-foreground border-b border-border">{t.upper}</th></tr>
                                </thead>
                                <tbody>
                                    {UPPER_CATEGORIES.map((c) => <ScoreRow key={c} category={c} section="upper" />)}
                                    <tr>
                                        <td className="py-1.5 px-3 text-xs font-bold text-muted-foreground">{t.bonus}</td>
                                        <td className="py-1.5 px-3 text-center text-sm font-black">{state.scorecard.upperBonus}</td>
                                    </tr>
                                </tbody>
                            </table>
                            <table className="w-full border-collapse">
                                <thead>
                                    <tr><th colSpan={2} className="text-left py-2 px-3 text-xs font-black uppercase tracking-widest text-muted-foreground border-b border-border">{t.lower}</th></tr>
                                </thead>
                                <tbody>
                                    {LOWER_CATEGORIES.map((c) => <ScoreRow key={c} category={c} section="lower" />)}
                                    {state.scorecard.yahtzeeBonusCount > 0 && (
                                        <tr>
                                            <td className="py-1.5 px-3 text-xs font-bold text-chart-2">{t.yahtzeeBonus}</td>
                                            <td className="py-1.5 px-3 text-center text-sm font-black text-chart-2">+{state.scorecard.yahtzeeBonusCount * 100}</td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}

                {/* Rules */}
                <div className="mt-6">
                    <button
                        onClick={() => setShowRules((v) => !v)}
                        aria-expanded={showRules}
                        className="text-xs font-bold text-muted-foreground hover:text-foreground transition-colors"
                    >
                        {showRules ? '▾' : '▸'} {t.rules}
                    </button>
                    {showRules && (
                        <ul className="mt-2 space-y-1 text-xs text-muted-foreground list-disc pl-5">
                            {t.rulesBody.map((line, i) => <li key={i}>{line}</li>)}
                        </ul>
                    )}
                </div>
            </GameContainer>
        </div>
    );
};

export default Yahtzee;
