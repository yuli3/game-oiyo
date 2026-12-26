import { useEffect, useRef, useState, useCallback } from 'react';
import { celebrate } from '../../lib/games/celebration';
import { COZY_GLIDER_SPRITES } from '../../lib/games/sprites';
import { useCardTiltPro, MobileHapticsPro } from '../../lib/games/engine-suite-unified';
import { useAudioContext } from '../../lib/games/use-audio-context';
import { playProceduralSfx } from '../../lib/games/audio-mixer';
import {
  loadArcadePassProgress,
  reportMissionProgress,
  saveArcadePassProgress,
} from '../../lib/games/arcade-pass';
import {
  applyGoldenFeatherPackPreset,
  createCozyGliderState,
  getNodeById,
  ISLAND_TRAIL_NODES,
  moveOrGlideToNode,
  restAtCampfire,
  type CozyGliderState,
  type LandmarkType,
} from '../../lib/games/cozy-glider';

import UnityEditionLabel from "../ui/game/UnityEditionLabel";
import { pickText } from "../../lib/games/pick-text";
import { localName } from "../../lib/games/local-name";
interface Props {
  locale: string;
}

const LANDMARK_ICONS: Record<LandmarkType, string> = {
  'beach-camp': '🏖️',
  'feather-chest': '🎁',
  'thermal-updraft': '🌪️',
  'cliff-wall': '🧗',
  'lookout-camp': '🔥',
  'hawk-summit': '🏔️',
};

function TiltGliderActionButton({
  onClick,
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { transformCss, onPointerMove, onPointerLeave, triggerPop } = useCardTiltPro();
  return (
    <button
      type="button"
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onClick={(e) => {
        triggerPop();
        onClick?.(e);
      }}
      style={{ '--card-tilt': transformCss } as React.CSSProperties}
      className={`will-change-transform transform-(--card-tilt) transition-transform duration-150 ${className ?? ''}`}
      {...props}
    >
      {children}
    </button>
  );
}

export default function CozyGlider({ locale }: Props) {
  const isKo = locale === 'ko';
  const [state, setState] = useState<CozyGliderState>(() =>
    createCozyGliderState()
  );
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const getAudioContext = useAudioContext();
  const playSfx = useCallback((cue: "move" | "jump" | "success" | "fail" | "win" | "tap") => {
    playProceduralSfx(getAudioContext(), cue);
  }, [getAudioContext]);

  const recordArcadePass = (summits: number) => {
    try {
      const dateKey = new Date().toISOString().slice(0, 10);
      const current = loadArcadePassProgress(dateKey);
      const updated = reportMissionProgress(current, 'cozy-glider', summits);
      saveArcadePassProgress(updated);
    } catch {
      // Safe fallback in SSR/test
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw Autumn Sunset Sky
    const skyGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    skyGrad.addColorStop(0, '#0f172a');
    skyGrad.addColorStop(0.55, '#1e3a8a');
    skyGrad.addColorStop(1, '#0284c7');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw Hawk Peak silhouette polygon
    ctx.beginPath();
    ctx.moveTo(40, 340);
    ctx.lineTo(190, 225);
    ctx.lineTo(355, 115);
    ctx.lineTo(500, 130);
    ctx.lineTo(665, 48);
    ctx.lineTo(750, 340);
    ctx.closePath();
    ctx.fillStyle = '#334155';
    ctx.fill();

    // Snowcap peak
    ctx.beginPath();
    ctx.moveTo(575, 100);
    ctx.lineTo(665, 48);
    ctx.lineTo(710, 145);
    ctx.closePath();
    ctx.fillStyle = '#f8fafc';
    ctx.fill();

    const currentNode = getNodeById(state.currentNodeId);

    // Draw Climbing & Gliding Routes
    for (const node of ISLAND_TRAIL_NODES) {
      for (const connId of node.connectedTo) {
        const target = getNodeById(connId);
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.35)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(node.x, node.y);
        ctx.lineTo(target.x, target.y);
        ctx.stroke();
      }
    }

    // Highlight Glide trajectories from current node
    for (const glideId of currentNode.glideTargets) {
      const target = getNodeById(glideId);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(currentNode.x, currentNode.y);
      ctx.lineTo(target.x, target.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Draw Nodes
    for (const node of ISLAND_TRAIL_NODES) {
      const isCurrent = node.id === state.currentNodeId;
      const isVisited = state.visitedNodeIds.includes(node.id);

      ctx.beginPath();
      ctx.arc(node.x, node.y, isCurrent ? 16 : 12, 0, Math.PI * 2);
      ctx.fillStyle = isCurrent
        ? '#facc15'
        : isVisited
          ? '#10b981'
          : '#e2e8f0';
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        localName(locale, node.nameKo, node.nameEn).split(' ')[0],
        node.x,
        node.y - 20
      );
    }
  }, [state, isKo]);

  const handleMove = (targetId: string) => {
    const next = moveOrGlideToNode(state, targetId);
    if (next.currentNodeId === state.currentNodeId) {
      MobileHapticsPro.warning();
      playSfx('fail');
    } else {
      const isGlide = currentNode.glideTargets.includes(targetId);
      if (isGlide) {
        MobileHapticsPro.medium();
        playSfx('jump');
      } else {
        MobileHapticsPro.light();
        playSfx('move');
      }
    }
    setState(next);
    if (next.status === 'summit-reached') {
      MobileHapticsPro.success();
      playSfx('win');
      if (canvasRef.current) {
        celebrate(canvasRef.current, { preset: 'stardust' });
      }
      recordArcadePass(1);
    }
  };

  const currentNode = getNodeById(state.currentNodeId);

  return (
    <div className="mx-auto max-w-5xl p-4 text-foreground">
      {/* Top Feather Stamina & Elevation HUD */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-xl border border-border bg-secondary px-3.5 py-2 text-secondary-foreground">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <img src={COZY_GLIDER_SPRITES.feather} alt="" className="size-4 object-contain" draggable={false} />
              <span>{pickText(locale, { ko: '황금 깃털 스태미나 (활성 / 최대)', en: 'Golden Feathers (Active / Max)', ja: "金の羽スタミナ（使用可能 / 最大）", zh: "金羽体力（可用 / 上限）", fr: "Plumes d’or (actives / max)", es: "Plumas doradas (activas / máx.)" })}</span>
            </div>
            <div className="text-lg font-extrabold text-primary">
              {'🪶'.repeat(state.activeFeathers)}
              {'▫️'.repeat(Math.max(0, state.maxFeathers - state.activeFeathers))}{' '}
              <span className="ml-1 text-sm text-foreground">
                ({state.activeFeathers} / {state.maxFeathers})
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-secondary px-3.5 py-2 text-secondary-foreground">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <img src={COZY_GLIDER_SPRITES.glider} alt="" className="size-4 object-contain" draggable={false} />
              <span>{pickText(locale, { ko: '현재 고도 / 수집한 조개껍질', en: 'Elevation / Seashells', ja: "標高 / 集めた貝殻", zh: "海拔 / 收集的贝壳", fr: "Altitude / coquillages", es: "Altitud / conchas" })}</span>
            </div>
            <div className="text-lg font-bold text-foreground">
              ⛰️ {pickText(locale, { ko: `${state.elevation}단 고도`, en: `Tier ${state.elevation}`, ja: `${state.elevation}段目`, zh: `第 ${state.elevation} 层`, fr: `Palier ${state.elevation}`, es: `Nivel ${state.elevation}` })} · 🐚{' '}
              {state.shellsCollected}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/prototypes/cozy-glider-unity/index.html"
            className="inline-flex items-center gap-1.5 rounded-xl border border-primary/50 bg-primary/15 px-3 py-2 text-xs font-black text-primary hover:bg-primary/25 transition-colors whitespace-nowrap"
          >
            <UnityEditionLabel />
          </a>
          <TiltGliderActionButton
            onClick={() => {
              MobileHapticsPro.click();
              setState(restAtCampfire(state));
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-secondary px-3 py-2 text-xs font-semibold text-secondary-foreground hover:bg-accent"
          >
            <img src={COZY_GLIDER_SPRITES.campfire} alt="" className="size-4 object-contain" draggable={false} />
            <span>{pickText(locale, { ko: '깃털 숨고르기 충전', en: 'Recharge Feathers', ja: "ひと休みして羽を回復", zh: "休息恢复羽毛", fr: "Recharger les plumes", es: "Recargar plumas" })}</span>
          </TiltGliderActionButton>
          <TiltGliderActionButton
            onClick={() => {
              MobileHapticsPro.selection();
              setState(applyGoldenFeatherPackPreset(state));
            }}
            className="rounded-xl border border-border bg-secondary px-3 py-2 text-xs font-semibold text-secondary-foreground hover:bg-accent"
          >
            {pickText(locale, { ko: '⚡ 황금 깃털 6개 + 능선 캠프 이동', en: '⚡ 6 Feathers + Ridge Camp', ja: "⚡ 金の羽6枚＋尾根キャンプへ", zh: "⚡ 6根金羽 + 前往山脊营地", fr: "⚡ 6 plumes + camp de la crête", es: "⚡ 6 plumas + campamento de la cresta" })}
          </TiltGliderActionButton>
          <TiltGliderActionButton
            onClick={() => {
              MobileHapticsPro.selection();
              setState(createCozyGliderState());
            }}
            className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold hover:bg-accent"
          >
            {pickText(locale, { ko: '새 하이킹', en: 'New Hike', ja: "新しいハイキング", zh: "新的徒步", fr: "Nouvelle randonnée", es: "Nueva excursión" })}
          </TiltGliderActionButton>
        </div>
      </div>

      {/* Summit Reached Banner */}
      {state.status === 'summit-reached' && (
        <div className="mb-4 flex items-center justify-center gap-3 rounded-2xl border border-primary bg-primary/10 p-4 text-center">
          <img src={COZY_GLIDER_SPRITES.trophy} alt="" className="size-10 shrink-0 object-contain drop-shadow-sm" draggable={false} />
          <h3 className="text-lg font-extrabold text-primary">
            {pickText(locale, { ko: '🏆 호크 피크 정상 전망대(550m) 등정 성공! 아래 해변으로 장거리 활공을 즐겨보세요!', en: '🏆 Hawk Peak Summit (550m) Reached! Enjoy a long scenic glide back down to the beach!', ja: "🏆 ホークピーク山頂（550m）に到達！ 浜辺まで長い滑空を楽しもう！", zh: "🏆 登顶鹰峰（550米）！尽情滑翔回海滩吧！", fr: "🏆 Sommet du pic du Faucon (550 m) atteint ! Profitez d’un long vol plané jusqu’à la plage !", es: "🏆 ¡Cima del pico Halcón (550 m) alcanzada! ¡Disfruta de un largo planeo hasta la playa!" })}
          </h3>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Mountain Trail & Glider Viewport */}
        <div className="lg:col-span-7 flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-primary">
              {pickText(locale, { ko: '🏔️ 호크 피크 다층 등반 & 활공 루트', en: '🏔️ Hawk Peak Trail & Glide Map', ja: "🏔️ ホークピーク 登山＆滑空ルート", zh: "🏔️ 鹰峰攀登与滑翔路线", fr: "🏔️ Sentiers et vols planés du pic du Faucon", es: "🏔️ Rutas de ascenso y planeo del pico Halcón" })}
            </span>
            <span className="text-xs text-muted-foreground">
              {pickText(locale, { ko: `현재 위치: ${currentNode.nameKo}`, en: `Location: ${currentNode.nameEn}`, ja: `現在地: ${currentNode.nameEn}`, zh: `当前位置：${currentNode.nameEn}`, fr: `Position : ${currentNode.nameEn}`, es: `Ubicación: ${currentNode.nameEn}` })}
            </span>
          </div>

          <div className="overflow-hidden rounded-xl border border-border bg-background">
            <canvas
              ref={canvasRef}
              width={760}
              height={350}
              className="block h-auto w-full"
            />
          </div>

          <p className="rounded-xl border border-border bg-secondary p-3 text-xs text-secondary-foreground">
            {localName(locale, state.logKo, state.logEn)}
          </p>
        </div>

        {/* Right Column: Climb & Glide Action Panel */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
            <h3 className="mb-2 text-sm font-bold text-foreground">
              🧗 {pickText(locale, { ko: '연결된 등반·이동 코스', en: 'Connected Trail & Climb Routes', ja: "つながっている登山・移動ルート", zh: "相连的攀登与步行路线", fr: "Sentiers et voies d’escalade reliés", es: "Rutas de senderismo y escalada conectadas" })}
            </h3>
            <div className="space-y-2">
              {currentNode.connectedTo.map((targetId) => {
                const target = getNodeById(targetId);
                const climbingUp = target.elevation > currentNode.elevation;
                const firstVisit = !state.claimedChestIds.includes(target.id);
                return (
                  <TiltGliderActionButton
                    key={target.id}
                    onClick={() => handleMove(target.id)}
                    className="flex w-full items-center justify-between rounded-xl border border-border bg-background p-3 text-left transition hover:border-primary hover:bg-accent"
                  >
                    <div>
                      <div className="text-xs font-bold text-foreground">
                        {LANDMARK_ICONS[target.type]}{' '}
                        {localName(locale, target.nameKo, target.nameEn)}
                      </div>
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        {climbingUp
                          ? pickText(locale, { ko: `등반 요구: 🪶×${target.featherCostToClimb}`, en: `Climb Cost: 🪶×${target.featherCostToClimb}`, ja: `登るのに必要: 🪶×${target.featherCostToClimb}`, zh: `攀登消耗：🪶×${target.featherCostToClimb}`, fr: `Coût de l’ascension : 🪶×${target.featherCostToClimb}`, es: `Coste de escalada: 🪶×${target.featherCostToClimb}` })
                          : pickText(locale, { ko: '하산/평지 이동 (깃털 100% 회복)', en: 'Descend / Trail (Recharges Feathers)', ja: "下山・平地移動（羽が全回復）", zh: "下山/平地移动（羽毛全部恢复）", fr: "Descendre / marcher (recharge les plumes)", es: "Bajar / caminar (recarga plumas)" })}
                        {firstVisit && target.featherReward > 0
                          ? pickText(locale, { ko: ` · 첫 방문 보상: +🪶${target.featherReward}`, en: ` · First Visit: +🪶${target.featherReward}`, ja: ` · 初訪問ボーナス: +🪶${target.featherReward}`, zh: ` · 首次到访奖励：+🪶${target.featherReward}`, fr: ` · Première visite : +🪶${target.featherReward}`, es: ` · Primera visita: +🪶${target.featherReward}` })
                          : ''}
                      </div>
                    </div>
                    <span className="rounded-lg bg-primary px-2.5 py-1 text-xs font-bold text-primary-foreground">
                      {climbingUp ? (pickText(locale, { ko: '등반', en: 'Climb', ja: "登る", zh: "攀登", fr: "Grimper", es: "Escalar" })) : pickText(locale, { ko: '이동', en: 'Hike', ja: "歩く", zh: "步行", fr: "Marcher", es: "Caminar" })}
                    </span>
                  </TiltGliderActionButton>
                );
              })}
            </div>
          </div>

          {currentNode.glideTargets.length > 0 && (
            <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
              <h3 className="mb-2 text-sm font-bold text-primary">
                🪂 {pickText(locale, { ko: '활공 비행 (Glide Down & 스태미나 완충)', en: 'Wingsuit Glide Targets (Recharge)', ja: "滑空先（スタミナ全回復）", zh: "滑翔目标（体力回满）", fr: "Destinations en vol plané (recharge)", es: "Destinos de planeo (recarga)" })}
              </h3>
              <div className="space-y-2">
                {currentNode.glideTargets.map((glideId) => {
                  const target = getNodeById(glideId);
                  return (
                    <TiltGliderActionButton
                      key={`glide-${target.id}`}
                      onClick={() => handleMove(target.id)}
                      className="flex w-full items-center justify-between rounded-xl border border-border bg-secondary p-2.5 text-left transition hover:bg-accent"
                    >
                      <span className="text-xs font-bold text-secondary-foreground">
                        🪂 {localName(locale, target.nameKo, target.nameEn)}
                      </span>
                      <span className="text-xs font-semibold text-primary">
                        {pickText(locale, { ko: '활공 착륙 → 🪶완충', en: 'Glide & Recharge', ja: "滑空して着地 → 🪶全回復", zh: "滑翔着陆 → 🪶回满", fr: "Planer et recharger", es: "Planear y recargar" })}
                      </span>
                    </TiltGliderActionButton>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
