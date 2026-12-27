import { useCallback, useEffect, useRef, useState } from 'react';
import { shareTextLabel } from '../../lib/games/share-labels';
import { playSyntheticTone } from '../../lib/games/audio-mixer';
import {
  loadArcadePassProgress,
  reportMissionProgress,
  saveArcadePassProgress,
} from '../../lib/games/arcade-pass';
import { useArcadePortal } from '../../lib/games/arcade-portal';
import { celebrate } from '../../lib/games/celebration';
import {
  useCardTiltPro,
  MobileHapticsPro,
  useGameJuicePro,
} from '../../lib/games/engine-suite-unified';
import { createInputGenerosity } from '../../lib/games/input-generosity';
import { recordResult } from '../../lib/games/records';
import { DARKEST_TORCH_SPRITES, getSpriteUrl } from '../../lib/games/sprites';
import {
  createInitialDarkestTorchState,
  executeHeroSkill,
  getTorchLightTier,
  ignitePackTorch,
  swapHeroRanks,
  type DarkestTorchState,
  type HeroSkillId,
} from '../../lib/games/darkest-torch';
import type { Locale } from '../../lib/i18n';

import UnityEditionLabel from "../ui/game/UnityEditionLabel";
import { pickLocaleText } from "../../lib/games/game-text";
import { pickText } from "../../lib/games/pick-text";
import { localName } from "../../lib/games/local-name";
interface Props {
  locale?: Locale;
}

function TiltTorchButton({
  children,
  onClick,
  disabled,
  className,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}) {
  const { transformCss, onPointerMove, onPointerLeave, triggerPop } = useCardTiltPro();
  return (
    <button
      type="button"
      disabled={disabled}
      style={{ '--card-tilt': transformCss } as React.CSSProperties}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onClick={() => {
        triggerPop(0.2);
        onClick();
      }}
      className={`will-change-transform transform-(--card-tilt) ${className ?? ''}`}
    >
      {children}
    </button>
  );
}

export default function DarkestTorch({ locale = 'en' }: Props) {
  const isKo = locale === 'ko';
  const [state, setState] = useState<DarkestTorchState>(() =>
    createInitialDarkestTorchState(20261028)
  );
  const [selectedEnemyId, setSelectedEnemyId] = useState<string | undefined>(
    undefined
  );
  const [copied, setCopied] = useState(false);
  const audioRef = useRef<AudioContext | null>(null);
  const inputGenerosityRef = useRef(createInputGenerosity());
  const { isImmersive, containerRef, togglePortal, labels: portalLabels } =
    useArcadePortal({ locale });

  const { shakeCssVars, addTrauma, triggerHitStop } = useGameJuicePro();
  const [combatPops, setCombatPops] = useState<Array<{ id: number; enemyId?: string; text: string; color: string }>>([]);

  const ensureAudio = useCallback(() => {
    if (typeof window === 'undefined') return null;
    if (!audioRef.current) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (Ctx) audioRef.current = new Ctx();
    }
    return audioRef.current;
  }, []);

  useEffect(() => {
    if (state.status === 'won') {
      MobileHapticsPro.success();
      if (containerRef.current) {
        celebrate(containerRef.current, { preset: 'stardust' });
      }
      try {
        const dateKey = new Date().toISOString().slice(0, 10);
        const current = loadArcadePassProgress(dateKey);
        const updated = reportMissionProgress(current, 'torch-expedition', 1);
        saveArcadePassProgress(updated);
      } catch {
        // ignore storage errors
      }
      recordResult('torch-expedition', 'w');
    } else if (state.status === 'lost') {
      MobileHapticsPro.warning();
    }
  }, [containerRef, state.status]);

  const torchTier = getTorchLightTier(state.torch);

  const onSkill = (skillId: HeroSkillId) => {
    inputGenerosityRef.current.bufferPress(`skill-${skillId}`, 0.16);
    if (skillId === 'smite' || skillId === 'point-blank') {
      MobileHapticsPro.heavy();
    } else if (skillId === 'plague-grenade') {
      MobileHapticsPro.impact();
    } else {
      MobileHapticsPro.light();
    }
    playSyntheticTone(ensureAudio(), {
      freq: state.lastVoiceFormantHz || 420,
      duration: 0.14,
      type: 'sawtooth',
      gain: 0.14,
    });

    const prevEnemies = state.enemies;
    const targetId = selectedEnemyId ?? prevEnemies[0]?.id;
    const nextState = executeHeroSkill(state, skillId, selectedEnemyId);

    const prevTarget = prevEnemies.find((e) => e.id === targetId);
    const nextTarget = nextState.enemies.find((e) => e.id === targetId);
    const dmg = (prevTarget?.hp ?? 0) - (nextTarget?.hp ?? 0);

    if (dmg > 0) {
      addTrauma(Math.min(0.8, 0.35 + dmg * 0.015));
      triggerHitStop(dmg >= 25 ? 90 : 50);
      const isKill = (nextTarget?.hp ?? 0) <= 0;
      const popText = isKill
        ? `-${dmg} 처치! 💀`
        : `-${dmg}${dmg >= 25 ? ' 치명타! 💥' : ''}`;
      const newPop = {
        id: Date.now() + Math.random(),
        enemyId: targetId,
        text: popText,
        color: dmg >= 25 ? 'text-destructive font-black' : 'text-primary font-bold',
      };
      setCombatPops((prev) => [...prev, newPop]);
      setTimeout(() => {
        setCombatPops((prev) => prev.filter((p) => p.id !== newPop.id));
      }, 1200);
    } else if (skillId === 'divine-comfort') {
      addTrauma(0.12);
      const newPop = {
        id: Date.now() + Math.random(),
        text: '+14 전체 치유! ✨',
        color: 'text-success font-black',
      };
      setCombatPops((prev) => [...prev, newPop]);
      setTimeout(() => {
        setCombatPops((prev) => prev.filter((p) => p.id !== newPop.id));
      }, 1200);
    }

    setState(nextState);
  };

  const onRelightTorch = () => {
    MobileHapticsPro.medium();
    playSyntheticTone(ensureAudio(), {
      freq: 560,
      duration: 0.14,
      type: 'triangle',
      gain: 0.15,
    });
    setState((prev) => ignitePackTorch(prev));
  };

  const onSwap = (rankA: 1 | 2 | 3 | 4, rankB: 1 | 2 | 3 | 4) => {
    MobileHapticsPro.selection();
    setState((prev) => swapHeroRanks(prev, rankA, rankB));
  };

  const handleShare = async () => {
    const text = `🕯️ ${pickText(locale, { ko: '횃불 원정대', en: 'Torch Expedition', ja: "たいまつ探検隊", zh: "火炬远征", fr: "Expédition à la torche", es: "Expedición de la antorcha" })}\nRoom ${state.room}/${state.maxRooms} | Torch: ${state.torch}% | Gold: ${state.gold} | Score: ${state.score}\nhttps://game.oiyo.net/${locale === 'en' ? '' : `${locale}/`}darkest-torch`;
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    const ok = await navigator.clipboard.writeText(text).then(() => true, () => false);
    if (!ok) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      ref={containerRef}
      style={{
        '--shake-x': shakeCssVars['--shake-x'] ?? '0px',
        '--shake-y': shakeCssVars['--shake-y'] ?? '0px',
        '--shake-rot': shakeCssVars['--shake-rot'] ?? '0deg',
      } as React.CSSProperties}
      className={`mx-auto max-w-4xl rounded-3xl border border-border bg-card p-4 text-card-foreground shadow-xl md:p-6 transform translate-x-(--shake-x) translate-y-(--shake-y) rotate-(--shake-rot) ${
        isImmersive
          ? 'fixed inset-0 z-50 max-w-none overflow-y-auto rounded-none'
          : ''
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <img
            src={DARKEST_TORCH_SPRITES.torch}
            alt="Expedition Torch"
            width={44}
            height={44}
            className="size-11 object-contain drop-shadow-md"
          />
          <div>
            <h1 className="text-xl font-black tracking-tight md:text-2xl">
              {pickText(locale, { ko: '횃불 원정대 (Torch Expedition)', en: 'Torch Expedition', ja: "たいまつ探検隊", zh: "火炬远征", fr: "Expédition à la torche", es: "Expedición de la antorcha" })}
            </h1>
            <p className="mt-1 text-xs text-muted-foreground md:text-sm">
              {pickText(locale, { ko: '4열 파티 포지셔닝(Rank 1~4), 횃불 광량(Torchlight), 스트레스 100 결의 판정(영웅적 각성 vs 붕괴)을 관리하며 강령술사 군주를 토벌하세요.', en: 'Command a 4-Rank expedition, manage Torchlight & Stress 100 Resolve Checks (Virtue vs Affliction), and vanquish the Necromancer Lord.', ja: "4列の探検隊を率い、たいまつの明かりとストレス100の決意判定（美徳か苦悩か）を管理して、死霊術師の王を倒そう。", zh: "率领四排远征队，管理火炬亮度和压力 100 的意志检定（美德或苦难），击败死灵领主。", fr: "Menez une expédition sur 4 rangs, gérez la lumière de la torche et le test de volonté à 100 de stress (vertu ou affliction), puis terrassez le seigneur nécromancien.", es: "Dirige una expedición de 4 filas, gestiona la luz de la antorcha y la prueba de voluntad con 100 de estrés (virtud o aflicción) y derrota al señor nigromante." })}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/prototypes/darkest-torch-unity/index.html"
            className="rounded-xl border border-primary/50 bg-primary/15 px-3 py-1.5 text-xs font-black text-primary hover:bg-primary/25 transition-colors whitespace-nowrap"
          >
            <UnityEditionLabel />
          </a>
          <TiltTorchButton
            disabled={state.torchesInPack <= 0}
            onClick={onRelightTorch}
            className="flex items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground shadow hover:opacity-90 disabled:opacity-45"
          >
            <img src={DARKEST_TORCH_SPRITES.torch} alt="" width={16} height={16} className="size-4 object-contain" />
            {pickText(locale, { ko: `횃불 점화 (+30 광량 · 잔여 ${state.torchesInPack}개)`, en: `Light Torch (+30 · ${state.torchesInPack} left)`, ja: `たいまつを灯す（+30 · 残り ${state.torchesInPack}）`, zh: `点燃火炬（+30 · 剩 ${state.torchesInPack}）`, fr: `Allumer une torche (+30 · ${state.torchesInPack} restantes)`, es: `Encender antorcha (+30 · quedan ${state.torchesInPack})` })}
          </TiltTorchButton>
          <TiltTorchButton
            onClick={() => setState(createInitialDarkestTorchState(Date.now()))}
            className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-bold text-foreground hover:bg-muted"
          >
            {pickText(locale, { ko: '새 원정', en: 'New Expedition', ja: "新しい探検", zh: "新的远征", fr: "Nouvelle expédition", es: "Nueva expedición" })}
          </TiltTorchButton>
          <TiltTorchButton
            onClick={togglePortal}
            className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-bold text-foreground hover:bg-muted"
          >
            {isImmersive ? portalLabels.exit : portalLabels.enter}
          </TiltTorchButton>
        </div>
      </div>

      {/* Torchlight Ambient Overlay (Darkest Dungeon Visual Juice) */}
      <div
        className={`pointer-events-none mt-2 rounded-2xl border border-border/50 p-2 transition-all duration-500 ${
          state.torch > 75
            ? 'shadow-inner'
            : state.torch > 50
              ? 'ring-1 ring-primary/30'
              : state.torch > 25
                ? 'ring-2 ring-destructive/40'
                : 'ring-2 ring-destructive/80 bg-destructive/5'
        }`}
      >
        {/* Torchlight & Dungeon Status Bar */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          <div className="rounded-2xl border border-border bg-background p-2.5">
            <div className="text-xs font-semibold text-muted-foreground">
              {pickText(locale, { ko: '지하 묘지 구역', en: 'Crypt Room', ja: "地下墓所の部屋", zh: "地穴房间", fr: "Salle de la crypte", es: "Sala de la cripta" })}
            </div>
            <div className="mt-1 text-sm font-black text-foreground">
              🚪 Room {state.room}/{state.maxRooms} · T{state.turn}
            </div>
          </div>
          <div className="rounded-2xl border border-border bg-background p-2.5">
            <div className="text-xs font-semibold text-muted-foreground">
              {pickText(locale, { ko: '횃불 광량 단계', en: 'Torchlight Tier', ja: "明かりの段階", zh: "火炬亮度", fr: "Niveau de lumière", es: "Nivel de luz" })}
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-sm font-black text-primary">
              <img src={DARKEST_TORCH_SPRITES.torch} alt="" width={16} height={16} className="size-4 object-contain" />
              {state.torch}% ({torchTier.toUpperCase()})
            </div>
          </div>
          <div className="rounded-2xl border border-border bg-background p-2.5">
            <div className="text-xs font-semibold text-muted-foreground">
              {pickText(locale, { ko: '전리품 금화', en: 'Looted Gold', ja: "集めた金貨", zh: "拾得金币", fr: "Or récupéré", es: "Oro saqueado" })}
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-sm font-black text-foreground">
              <img src={getSpriteUrl('coin', 64)} alt="" width={16} height={16} className="size-4 object-contain" />
              {state.gold} G
            </div>
          </div>
          <div className="rounded-2xl border border-border bg-background p-2.5">
            <div className="text-xs font-semibold text-muted-foreground">
              {pickText(locale, { ko: '각성 보정 스택', en: 'Virtue Pity', ja: "美徳の救済", zh: "美德保底", fr: "Garantie de vertu", es: "Garantía de virtud" })}
            </div>
            <div className="mt-1 text-sm font-black text-foreground">
              🌟 {state.virtuePityCounter}/3
            </div>
          </div>
          <div className="rounded-2xl border border-border bg-background p-2.5">
            <div className="text-xs font-semibold text-muted-foreground">
              {pickText(locale, { ko: '원정 점수', en: 'Expedition Score', ja: "探検スコア", zh: "远征得分", fr: "Score d’expédition", es: "Puntuación de la expedición" })}
            </div>
            <div className="mt-1 text-sm font-black text-foreground">
              🏆 {state.score}
            </div>
          </div>
        </div>
      </div>

      {/* 4-Rank Party vs Dungeon Enemies Arena */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Heroes 4-Rank Formation */}
        <div className="rounded-2xl border border-border bg-background p-4 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-black uppercase tracking-wider text-foreground">
              {pickText(locale, { ko: '🛡️ 원정대 4열 대형 (Rank 4 후열 ← Rank 1 전열)', en: '🛡️ Hero 4-Rank Formation (Rank 1 Front → Rank 4 Back)', ja: "🛡️ 英雄の4列陣形（1列目が前 → 4列目が後ろ）", zh: "🛡️ 英雄四排阵型（第 1 排在前 → 第 4 排在后）", fr: "🛡️ Formation sur 4 rangs (rang 1 devant → rang 4 derrière)", es: "🛡️ Formación de 4 filas (fila 1 delante → fila 4 detrás)" })}
            </h2>
            <div className="flex gap-1.5">
              <TiltTorchButton
                onClick={() => onSwap(1, 2)}
                className="rounded-lg border border-border bg-secondary px-2 py-1 text-xs font-bold text-secondary-foreground hover:opacity-90"
              >
                ⇄ R1↔R2
              </TiltTorchButton>
              <TiltTorchButton
                onClick={() => onSwap(2, 3)}
                className="rounded-lg border border-border bg-secondary px-2 py-1 text-xs font-bold text-secondary-foreground hover:opacity-90"
              >
                ⇄ R2↔R3
              </TiltTorchButton>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {state.heroes.map((hero) => (
              <div
                key={hero.id}
                className="flex flex-col justify-between rounded-xl border border-border bg-card p-3"
              >
                <div>
                  <div className="flex items-center justify-between text-xs font-bold text-muted-foreground">
                    <span>RANK {hero.rank}</span>
                    <span>
                      {hero.resolve === 'virtuous'
                        ? '🌟 ' + pickLocaleText(locale, { ko: "각성", en: "Virtuous", ja: "覚醒", zh: "觉醒", fr: "Vertueux", es: "Virtuoso" })
                        : hero.resolve === 'afflicted'
                          ? '🌑 ' + pickLocaleText(locale, { ko: "붕괴", en: "Afflicted", ja: "崩壊", zh: "崩溃", fr: "Affligé", es: "Afligido" })
                          : '⚖️ ' + pickLocaleText(locale, { ko: "평정", en: "Steady", ja: "平静", zh: "平静", fr: "Serein", es: "Sereno" })}
                    </span>
                  </div>
                  <div className="mt-1.5 text-lg">{hero.emoji}</div>
                  <div className="mt-1 text-xs font-black text-foreground">
                    {localName(locale, hero.nameKo, hero.nameEn)}
                  </div>
                </div>

                <div className="mt-3 space-y-1.5 text-xs">
                  <div>
                    <div className="flex justify-between font-bold text-foreground">
                      <span>HP</span>
                      <span>
                        {hero.hp}/{hero.maxHp}
                      </span>
                    </div>
                    <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary transition-all duration-300 w-(--hp-pct)"
                        style={{
                          '--hp-pct': `${Math.max(0, Math.min(100, (hero.hp / hero.maxHp) * 100))}%`,
                        } as React.CSSProperties}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between font-bold text-muted-foreground">
                      <span>STRESS</span>
                      <span>{hero.stress}/100</span>
                    </div>
                    <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-destructive transition-all duration-300 w-(--stress-pct)"
                        style={{
                          '--stress-pct': `${Math.max(0, Math.min(100, hero.stress))}%`,
                        } as React.CSSProperties}
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Tactical Skill Bar */}
          <div className="mt-4">
            <div className="mb-2 text-xs font-black uppercase tracking-wider text-muted-foreground">
              {pickText(locale, { ko: '전술 스킬 발동 (스킬마다 전열 타격·넉백 교대·역병·수녀 치유·횃불 고무 수행):', en: 'Execute Tactical Skill:', ja: "戦術スキルを使う:", zh: "施放战术技能：", fr: "Utiliser une compétence :", es: "Usar habilidad táctica:" })}
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <TiltTorchButton
                onClick={() => onSkill('smite')}
                className="rounded-xl bg-primary px-3 py-2.5 text-left text-xs font-bold text-primary-foreground shadow hover:opacity-90"
              >
                ⚔️{' '}
                {pickText(locale, { ko: '횃불 기사 강타 (Smite — 단일 강타 + 치명타 보정)', en: 'Torch Knight Smite (Single Target Strike)', ja: "たいまつ騎士の一撃（単体攻撃）", zh: "火炬骑士重击（单体攻击）", fr: "Châtiment du chevalier (cible unique)", es: "Golpe del caballero (un objetivo)" })}
              </TiltTorchButton>
              <TiltTorchButton
                onClick={() => onSkill('point-blank')}
                className="rounded-xl border border-border bg-secondary px-3 py-2.5 text-left text-xs font-bold text-secondary-foreground hover:opacity-90"
              >
                🔫{' '}
                {pickText(locale, { ko: '총잡이 영거리 사격 (135% 피해 + R1↔R2 전열 교대)', en: 'Point Blank Shot (135% DMG + R1↔R2 Shift)', ja: "至近距離射撃（135%ダメージ + 1列↔2列入れ替え）", zh: "抵近射击（135% 伤害 + 第 1↔2 排换位）", fr: "Tir à bout portant (135 % de dégâts + échange rangs 1↔2)", es: "Disparo a quemarropa (135 % de daño + cambio filas 1↔2)" })}
              </TiltTorchButton>
              <TiltTorchButton
                onClick={() => onSkill('plague-grenade')}
                className="rounded-xl border border-border bg-secondary px-3 py-2.5 text-left text-xs font-bold text-secondary-foreground hover:opacity-90"
              >
                🧪{' '}
                {pickText(locale, { ko: '약초꾼 맹독 수류탄 (적 전체 광역 역병 타격)', en: 'Plague Grenade (AoE Blight All Enemies)', ja: "疫病の手榴弾（敵全体に腐敗）", zh: "瘟疫手雷（全体敌人腐蚀）", fr: "Grenade de peste (fléau sur tous les ennemis)", es: "Granada de plaga (añublo a todos los enemigos)" })}
              </TiltTorchButton>
              <TiltTorchButton
                onClick={() => onSkill('divine-comfort')}
                className="rounded-xl border border-border bg-secondary px-3 py-2.5 text-left text-xs font-bold text-secondary-foreground hover:opacity-90"
              >
                ✨{' '}
                {pickText(locale, { ko: '등불 수녀 신성한 위로 (파티 전원 +14 HP & -6 스트레스)', en: 'Lantern Nun Comfort (+14 Party HP & -6 Stress)', ja: "ランタン修道女の慰め（味方HP +14・ストレス -6）", zh: "提灯修女的慰藉（全队生命 +14、压力 -6）", fr: "Réconfort de la nonne (+14 PV d’équipe, −6 stress)", es: "Consuelo de la monja (+14 PV al grupo, −6 estrés)" })}
              </TiltTorchButton>
              <TiltTorchButton
                onClick={() => onSkill('inspiring-torch')}
                className="rounded-xl border border-border bg-card px-3 py-2.5 text-left text-xs font-bold text-foreground hover:border-primary sm:col-span-2"
              >
                🕯️{' '}
                {pickText(locale, { ko: '횃불 기사 고무의 외침 (횃불 광량 +22 & 파티 전원 스트레스 -14)', en: 'Inspiring Cry (+22 Torchlight & -14 Party Stress)', ja: "鼓舞の叫び（明かり +22・味方ストレス -14）", zh: "鼓舞呐喊（火炬 +22、全队压力 -14）", fr: "Cri d’encouragement (+22 lumière, −14 stress d’équipe)", es: "Grito de ánimo (+22 luz, −14 estrés al grupo)" })}
              </TiltTorchButton>
            </div>
          </div>
        </div>

        {/* Enemies & Combat Chronicle */}
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-background p-4 lg:col-span-5">
          <div>
            <h2 className="text-xs font-black uppercase tracking-wider text-foreground">
              {pickText(locale, { ko: '💀 심연의 적군 진영 (클릭하여 타겟 지정)', en: '💀 Abyssal Enemy Ranks (Click to Target)', ja: "💀 深淵の敵の列（クリックで狙う）", zh: "💀 深渊敌阵（点击选择目标）", fr: "💀 Rangs ennemis des abysses (cliquez pour cibler)", es: "💀 Filas enemigas del abismo (haz clic para apuntar)" })}
            </h2>
            <div className="mt-3 space-y-2.5">
              {state.enemies.map((enemy) => {
                const isTarget =
                  (selectedEnemyId ?? state.enemies[0]?.id) === enemy.id;
                return (
                  <button
                    key={enemy.id}
                    type="button"
                    onClick={() => {
                      MobileHapticsPro.light();
                      setSelectedEnemyId(enemy.id);
                    }}
                    className={`relative flex w-full items-center justify-between rounded-xl border p-3 text-left transition ${
                      isTarget
                        ? 'border-destructive bg-destructive/10 ring-2 ring-destructive/40 shadow-sm'
                        : 'border-border bg-card hover:border-primary/50'
                    }`}
                  >
                    {isTarget && (
                      <span className="absolute -top-2.5 right-3 text-xs bg-destructive text-destructive-foreground px-2 py-0.5 rounded-full font-black animate-pulse shadow-sm">
                        🎯 TARGET
                      </span>
                    )}
                    {combatPops
                      .filter((p) => p.enemyId === enemy.id)
                      .map((pop) => (
                        <span
                          key={pop.id}
                          className={`absolute -top-5 left-1/2 -translate-x-1/2 text-sm drop-shadow-md z-20 animate-fade-up ${pop.color}`}
                        >
                          {pop.text}
                        </span>
                      ))}
                    <div className="flex items-center gap-2.5">
                      <span className="text-2xl">{enemy.emoji}</span>
                      <div>
                        <div className="text-xs font-black text-foreground">
                          [Rank {enemy.rank}]{' '}
                          {localName(locale, enemy.nameKo, enemy.nameEn)}
                        </div>
                        <div className="mt-0.5 text-xs text-muted-foreground">
                          ATK {enemy.atk} · Stress +{enemy.stressAtk}
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="rounded-lg bg-secondary px-2.5 py-1 text-xs font-black text-secondary-foreground">
                        HP {enemy.hp}/{enemy.maxHp}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Combat Log */}
          <div className="rounded-xl border border-border bg-card p-3">
            <div className="text-xs font-black uppercase tracking-wider text-muted-foreground">
              {pickText(locale, { ko: '📜 원정 연대기 로그', en: '📜 Expedition Chronicle', ja: "📜 探検の記録", zh: "📜 远征日志", fr: "📜 Chronique de l’expédition", es: "📜 Crónica de la expedición" })}
            </div>
            <ul className="mt-2 space-y-1 text-xs text-foreground">
              {state.combatLog.map((line, idx) => (
                <li key={`${idx}-${line}`} className="truncate">
                  • {line}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Win / Loss Banner */}
      {state.status !== 'playing' && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary bg-primary/10 p-4">
          <div className="flex items-center gap-3">
            {state.status === 'won' ? (
              <img
                src={DARKEST_TORCH_SPRITES.trophy}
                alt="Expedition Trophy"
                width={56}
                height={56}
                className="size-14 object-contain animate-bounce drop-shadow-md"
              />
            ) : (
              <img
                src={DARKEST_TORCH_SPRITES.skull}
                alt="Necromancer Skull"
                width={52}
                height={52}
                className="size-13 object-contain drop-shadow-md"
              />
            )}
            <div>
              <div className="text-sm font-black text-foreground">
                {state.status === 'won'
                  ? pickText(locale, { ko: '강령술사 군주 토벌 완료! 폐허의 어둠 속에서 원정대가 승리했습니다!', en: 'Necromancer Lord Vanquished! The Expedition Triumphed!', ja: "死霊術師の王を倒した！探検は勝利した！", zh: "死灵领主被击败！远征大获全胜！", fr: "Le seigneur nécromancien est vaincu ! L’expédition triomphe !", es: "¡El señor nigromante ha caído! ¡La expedición triunfa!" })
                  : pickText(locale, { ko: '원정대가 심연의 공포에 쓰러졌습니다.', en: 'The Expedition Fell Into the Abyss.', ja: "探検隊は深淵に落ちた。", zh: "远征队坠入了深渊。", fr: "L’expédition a sombré dans les abysses.", es: "La expedición cayó al abismo." })}
              </div>
              <div className="mt-1 text-xs text-muted-foreground">
                Score: {state.score} · Gold: {state.gold} G · Torch: {state.torch}%
              </div>
            </div>
          </div>
          <TiltTorchButton
            onClick={handleShare}
            className="rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground shadow"
          >
            {shareTextLabel(locale, copied)}
          </TiltTorchButton>
        </div>
      )}
    </div>
  );
}
