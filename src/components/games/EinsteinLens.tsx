import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Clapperboard,
  Lightbulb,
  Plus,
  RotateCcw,
  Sparkles,
  Star,
} from 'lucide-react';
import type { Locale } from '../../lib/i18n';
import {
  CHAMBER_H,
  CHAMBER_W,
  LENS_LEVELS,
  tracePhotonBundle,
  type GravityLens,
  type LensKind,
} from '../../lib/games/einstein-lens';
import { EinsteinLensBgRenderer } from '../../lib/games/einstein-lens-renderer';

export interface EinsteinLensProps {
  locale: Locale;
}

interface Copy {
  levelPrefix: string;
  fluxLabel: string;
  absorbedLabel: string;
  starsLabel: string;
  lockedBadge: string;
  aimingBadge: string;
  showHint: string;
  nextLevel: string;
  reset: string;
  cinema: string;
  standard: string;
  addBlackHole: string;
  addCluster: string;
  massLabel: string;
  dragHint: string;
  webglFallback: string;
  notes: readonly [string, string, string];
}

const COPY: Record<Locale, Copy> = {
  ko: {
    levelPrefix: 'Lv.',
    fluxLabel: '관측 광량',
    absorbedLabel: '사건지평선 흡수',
    starsLabel: '보너스 별',
    lockedBadge: '관측 성공 ✓',
    aimingBadge: '빛 굴절 조준 중',
    showHint: '해답 위치 적용',
    nextLevel: '다음 퍼즐',
    reset: '초기화',
    cinema: '9:16 숏폼',
    standard: '일반 화면',
    addBlackHole: '+ 블랙홀 추가',
    addCluster: '+ 암흑물질 은하단',
    massLabel: '선택 렌즈 질량',
    dragHint: '블랙홀·암흑물질 렌즈를 직접 드래그해 빛줄기를 휘어 보세요',
    webglFallback: '이 브라우저에서는 WebGL 2를 사용할 수 없습니다.',
    notes: [
      '1919 아인슈타인 개기일식 검증: 질량이 시공간을 휘게 만들므로, 질량이 없는 빛조차 블랙홀·항성 옆을 지나면 곡선으로 꺾입니다.',
      '아인슈타인 링(Einstein Ring): 광원·중력 렌즈·관측자가 일직선에 서면 중심 빛은 사건의 지평선에 흡수되고 바깥 빛은 위·아래 대칭 고리로 모입니다.',
      '암흑물질 은하단 집광: 눈에 보이지 않는 암흑물질도 중력으로 빛을 돋보기처럼 모아 먼 퀘이사의 광도를 증폭시킵니다.',
    ],
  },
  en: {
    levelPrefix: 'Lv.',
    fluxLabel: 'Photon Flux',
    absorbedLabel: 'Horizon Absorbed',
    starsLabel: 'Bonus Stars',
    lockedBadge: 'TARGET LOCKED ✓',
    aimingBadge: 'Bending Starlight',
    showHint: 'Apply Hint',
    nextLevel: 'Next Puzzle',
    reset: 'Reset',
    cinema: '9:16 Shorts',
    standard: 'Standard',
    addBlackHole: '+ Black Hole',
    addCluster: '+ Dark Matter',
    massLabel: 'Selected Lens Mass',
    dragHint: 'Drag Black Holes or Dark Matter Clusters directly to bend the photon beam',
    webglFallback: 'WebGL 2 is unavailable in this browser.',
    notes: [
      'Einstein 1919 Deflection: Even massless photons follow curved geodesics around massive stars and black holes.',
      'Einstein Ring: Align a black hole directly along the beam to swallow central rays while splitting outer rays symmetrically around both sides.',
      'Dark Matter Magnifier: Invisible dark matter clusters act like giant cosmic convex lenses, focusing wide diffuse quasar light onto distant telescopes.',
    ],
  },
  ja: {
    levelPrefix: 'Lv.',
    fluxLabel: '観測光量',
    absorbedLabel: '地平線吸収',
    starsLabel: 'ボーナス星',
    lockedBadge: '観測成功 ✓',
    aimingBadge: '重力レンズ調整中',
    showHint: 'ヒント配置',
    nextLevel: '次のパズル',
    reset: 'リセット',
    cinema: '9:16 縦画面',
    standard: '通常表示',
    addBlackHole: '+ ブラックホール',
    addCluster: '+ 暗黒物質銀河団',
    massLabel: '選択レンズ質量',
    dragHint: 'ブラックホールや暗黒物質レンズをドラッグして光線を曲げましょう',
    webglFallback: 'WebGL 2を利用できません。',
    notes: [
      '質量が時空を歪めるため、光もブラックホールの近くを通ると大きく湾曲します。',
      '光源・レンズ・望遠鏡が一直線に並ぶと上下対称のアインシュタインリングが現れます。',
      '暗黒物質銀河団は巨大な凸レンズのように遠くのクエーサー光を集光します。',
    ],
  },
  zh: {
    levelPrefix: 'Lv.',
    fluxLabel: '观测光通量',
    absorbedLabel: '视界吞噬',
    starsLabel: '奖励恒星',
    lockedBadge: '观测锁定 ✓',
    aimingBadge: '引力偏折瞄准中',
    showHint: '应用提示位置',
    nextLevel: '下一关',
    reset: '重置',
    cinema: '9:16 短视频',
    standard: '标准视图',
    addBlackHole: '+ 添加黑洞',
    addCluster: '+ 暗物质星系团',
    massLabel: '选中透镜质量',
    dragHint: '直接拖动黑洞或暗物质团来弯曲光子束绕过暗星云',
    webglFallback: '当前浏览器不支持 WebGL 2。',
    notes: [
      '爱因斯坦引力透镜：大质量天体弯曲时空，使光子沿测地线偏折。',
      '爱因斯坦环：黑洞位于光束正中央时，中心光线被视界吞噬，外侧光线呈对称双弧汇聚。',
      '暗物质星系团宛如宇宙凸透镜，可将发散的类星体光束聚焦至望远镜。',
    ],
  },
  fr: {
    levelPrefix: 'Niv.',
    fluxLabel: 'Flux Photonique',
    absorbedLabel: 'Absorbés',
    starsLabel: 'Étoiles Bonus',
    lockedBadge: 'VERROUILLÉ ✓',
    aimingBadge: 'Courbure en cours',
    showHint: 'Appliquer Indice',
    nextLevel: 'Niveau Suivant',
    reset: 'Réinitialiser',
    cinema: '9:16 Shorts',
    standard: 'Standard',
    addBlackHole: '+ Trou Noir',
    addCluster: '+ Matière Noire',
    massLabel: 'Masse de la Lentille',
    dragHint: 'Glissez les trous noirs et amas pour courber la lumière autour des nébuleuses',
    webglFallback: 'WebGL 2 indisponible.',
    notes: [
      'Les photons suivent les géodésiques courbées par la masse des trous noirs.',
      'Alignée au centre, une lentille sépare la lumière en un anneau d’Einstein symétrique.',
      'Les amas de matière noire concentrent la lumière comme d’immenses loupes cosmiques.',
    ],
  },
  es: {
    levelPrefix: 'Nv.',
    fluxLabel: 'Flujo Fotónico',
    absorbedLabel: 'Absorbidos',
    starsLabel: 'Estrellas Bonus',
    lockedBadge: 'BLOQUEADO ✓',
    aimingBadge: 'Curvando Luz',
    showHint: 'Aplicar Pista',
    nextLevel: 'Siguiente Nivel',
    reset: 'Reiniciar',
    cinema: '9:16 Shorts',
    standard: 'Estándar',
    addBlackHole: '+ Agujero Negro',
    addCluster: '+ Materia Oscura',
    massLabel: 'Masa de Lente',
    dragHint: 'Arrastra agujeros negros y cúmulos para curvar la luz alrededor de nebulosas',
    webglFallback: 'WebGL 2 no disponible.',
    notes: [
      'La gravedad curva el espacio-tiempo desviando incluso los rayos de luz sin masa.',
      'Al centrar un agujero negro se forma un anillo de Einstein simétrico alrededor de su sombra.',
      'Los cúmulos de materia oscura enfocan haces dispersos como gigantescas lentes cósmicas.',
    ],
  },
};

function drawStarShape(ctx: CanvasRenderingContext2D, cx: number, cy: number, outerR: number, innerR: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(ang) * r;
    const y = cy + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export default function EinsteinLens({ locale }: EinsteinLensProps) {
  const c = COPY[locale] ?? COPY.en;

  const [levelIdx, setLevelIdx] = useState(0);
  const [lenses, setLenses] = useState<GravityLens[]>(() => LENS_LEVELS[0].initialLenses.map((l) => ({ ...l })));
  const [selectedLensId, setSelectedLensId] = useState<string | null>(LENS_LEVELS[0].initialLenses[0]?.id ?? null);
  const [cinemaMode, setCinemaMode] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

  const level = LENS_LEVELS[levelIdx] ?? LENS_LEVELS[0];

  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const ovCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<EinsteinLensBgRenderer | null>(null);
  const dragLensRef = useRef<{ id: number; lensId: string; offX: number; offY: number } | null>(null);

  const trace = useMemo(
    () => tracePhotonBundle(level.emitter, level.target, level.walls, level.stars, lenses),
    [level, lenses],
  );

  const lensesRef = useRef(lenses);
  lensesRef.current = lenses;
  const traceRef = useRef(trace);
  traceRef.current = trace;
  const levelRef = useRef(level);
  levelRef.current = level;
  const selectedRef = useRef(selectedLensId);
  selectedRef.current = selectedLensId;

  // Support shareable ?level=1..5&solve=1&cinema=1 deep links
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const lvParam = Number(sp.get('level'));
    const idx = !Number.isNaN(lvParam) && lvParam >= 1 && lvParam <= LENS_LEVELS.length ? lvParam - 1 : 0;
    const targetLv = LENS_LEVELS[idx];
    setLevelIdx(idx);
    const solve = sp.get('solve') === '1';
    const nextLenses = targetLv.initialLenses.map((l) => {
      const h = solve ? targetLv.hintPositions[l.id] : undefined;
      return h ? { ...l, x: h.x, y: h.y } : { ...l };
    });
    setLenses(nextLenses);
    setSelectedLensId(nextLenses[0]?.id ?? null);
    if (sp.get('cinema') === '1') setCinemaMode(true);
  }, []);

  // Mount WebGL 2 Real-Time Gravitationally Lensed Background + HiDPI Photon Ray Optics Overlay
  useEffect(() => {
    const glCanvas = glCanvasRef.current;
    const ovCanvas = ovCanvasRef.current;
    if (!glCanvas || !ovCanvas) return;

    const renderer = EinsteinLensBgRenderer.create(glCanvas);
    if (!renderer) {
      setWebglFailed(true);
      return;
    }
    setWebglFailed(false);
    rendererRef.current = renderer;

    const ctx = ovCanvas.getContext('2d');
    const resizeAll = () => {
      renderer.resize(2.0);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(2, Math.round(ovCanvas.clientWidth * dpr));
      const h = Math.max(2, Math.round(ovCanvas.clientHeight * dpr));
      if (ovCanvas.width !== w || ovCanvas.height !== h) {
        ovCanvas.width = w;
        ovCanvas.height = h;
      }
    };
    resizeAll();
    const ro = new ResizeObserver(resizeAll);
    ro.observe(glCanvas);

    let raf = 0;
    const startMs = performance.now();

    const loop = (now: number) => {
      const tSec = (now - startMs) / 1000;
      const curLenses = lensesRef.current;
      const curTrace = traceRef.current;
      const curLv = levelRef.current;

      renderer.render(curLenses, tSec);

      if (ctx) {
        const w = ovCanvas.width;
        const h = ovCanvas.height;
        const sx = (wx: number) => (wx / CHAMBER_W) * w;
        const sy = (wy: number) => (wy / CHAMBER_H) * h;
        const unit = w / CHAMBER_W;

        ctx.clearRect(0, 0, w, h);

        // 1. Opaque Dark Matter Nebula Barrier Walls
        for (let i = 0; i < curLv.walls.length; i += 1) {
          const wl = curLv.walls[i];
          ctx.save();
          ctx.lineCap = 'round';
          // Outer soft crimson-indigo barrier aura
          ctx.strokeStyle = 'rgba(99, 102, 241, 0.32)';
          ctx.lineWidth = wl.thickness * 2.4 * unit;
          ctx.beginPath();
          ctx.moveTo(sx(wl.x1), sy(wl.y1));
          ctx.lineTo(sx(wl.x2), sy(wl.y2));
          ctx.stroke();

          // Dark opaque dust core
          ctx.strokeStyle = '#090d1a';
          ctx.lineWidth = wl.thickness * 1.9 * unit;
          ctx.stroke();

          // Crisp rim edge
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
          ctx.lineWidth = Math.max(1.5, unit * 0.05);
          ctx.stroke();
          ctx.restore();
        }

        // 2. Relativistic Bent Photon Rays (Additive Multi-Spectral Bloom + Animated Light Packets!)
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        for (let i = 0; i < curTrace.rays.length; i += 1) {
          const ray = curTrace.rays[i];
          if (ray.points.length < 2) continue;

          const isHit = ray.outcome === 'hit';
          const isAbs = ray.outcome === 'absorbed';

          ctx.beginPath();
          ctx.moveTo(sx(ray.points[0].x), sy(ray.points[0].y));
          for (let p = 1; p < ray.points.length; p += 1) {
            ctx.lineTo(sx(ray.points[p].x), sy(ray.points[p].y));
          }

          // Outer spectral glow
          ctx.strokeStyle = isHit
            ? curTrace.solved
              ? 'rgba(52, 211, 153, 0.34)'
              : 'rgba(250, 204, 21, 0.34)'
            : isAbs
              ? 'rgba(251, 146, 60, 0.22)'
              : 'rgba(56, 189, 248, 0.24)';
          ctx.lineWidth = Math.max(4.5, unit * 0.16);
          ctx.stroke();

          // Crisp white-hot photon core
          ctx.strokeStyle = isHit
            ? curTrace.solved
              ? 'rgba(209, 250, 229, 0.85)'
              : 'rgba(254, 249, 195, 0.82)'
            : isAbs
              ? 'rgba(254, 215, 170, 0.52)'
              : 'rgba(186, 230, 253, 0.56)';
          ctx.lineWidth = Math.max(1.4, unit * 0.045);
          ctx.stroke();

          // Racing light-pulse spark moving along each curved geodesic!
          const pulsePos = ((tSec * 0.85 + (i % 7) * 0.14) % 1) * (ray.points.length - 1);
          const pi = Math.min(ray.points.length - 1, Math.floor(pulsePos));
          const pt = ray.points[pi];
          ctx.fillStyle = isHit ? 'rgba(255, 255, 255, 0.92)' : 'rgba(186, 230, 253, 0.72)';
          ctx.beginPath();
          ctx.arc(sx(pt.x), sy(pt.y), Math.max(2, unit * 0.06), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // 3. Bonus Star Relays
        const litSet = new Set(curTrace.litStarIds);
        for (let i = 0; i < curLv.stars.length; i += 1) {
          const st = curLv.stars[i];
          const lit = litSet.has(st.id);
          const px = sx(st.x);
          const py = sy(st.y);
          const r = unit * 0.26;
          ctx.save();
          if (lit) {
            ctx.globalCompositeOperation = 'lighter';
            const glow = ctx.createRadialGradient(px, py, 0, px, py, r * 3.0);
            glow.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
            glow.addColorStop(0.45, 'rgba(250, 204, 21, 0.42)');
            glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(px, py, r * 3.0, 0, Math.PI * 2);
            ctx.fill();
          }
          drawStarShape(ctx, px, py, r, r * 0.44);
          ctx.fillStyle = lit ? '#fef08a' : 'rgba(148, 163, 184, 0.28)';
          ctx.fill();
          ctx.strokeStyle = lit ? '#ffffff' : 'rgba(226, 232, 240, 0.65)';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.restore();
        }

        // 4. Quasar Photon Emitter (Left)
        const ex = sx(curLv.emitter.x);
        const ey = sy(curLv.emitter.y);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const eGlow = ctx.createRadialGradient(ex, ey, 0, ex, ey, unit * 0.95);
        eGlow.addColorStop(0, 'rgba(255, 255, 255, 1)');
        eGlow.addColorStop(0.28, 'rgba(56, 189, 248, 0.85)');
        eGlow.addColorStop(0.65, 'rgba(99, 102, 241, 0.25)');
        eGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = eGlow;
        ctx.beginPath();
        ctx.arc(ex, ey, unit * 0.95, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 5. Target Observatory Telescope Receiver (Right) with Live Flux Progress Ring
        const tx = sx(curLv.target.x);
        const ty = sy(curLv.target.y);
        const tr = curLv.target.radius * unit;
        ctx.save();
        if (curTrace.solved) {
          ctx.globalCompositeOperation = 'lighter';
          const tGlow = ctx.createRadialGradient(tx, ty, 0, tx, ty, tr * 2.2);
          tGlow.addColorStop(0, 'rgba(52, 211, 153, 0.72)');
          tGlow.addColorStop(0.5, 'rgba(16, 185, 129, 0.28)');
          tGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = tGlow;
          ctx.beginPath();
          ctx.arc(tx, ty, tr * 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = Math.max(3, unit * 0.08);
        ctx.beginPath();
        ctx.arc(tx, ty, tr, 0, Math.PI * 2);
        ctx.stroke();

        // Flux arc
        const fluxRatio = Math.min(1, curTrace.fluxPct / Math.max(1, curLv.target.requiredFluxPct));
        ctx.strokeStyle = curTrace.solved ? '#34d399' : '#38bdf8';
        ctx.lineWidth = Math.max(4, unit * 0.10);
        ctx.beginPath();
        ctx.arc(tx, ty, tr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * fluxRatio);
        ctx.stroke();

        ctx.fillStyle = '#f8fafc';
        ctx.font = `700 ${Math.max(12, Math.round(unit * 0.24))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${curTrace.fluxPct}%`, tx, ty);
        ctx.restore();

        // 6. Movable Lens Interactive Handle Rings & Labels
        for (let i = 0; i < curLenses.length; i += 1) {
          const l = curLenses[i];
          const lx = sx(l.x);
          const ly = sy(l.y);
          const isSel = selectedRef.current === l.id;
          const ringR = (l.kind === 'blackhole' ? Math.max(0.66, l.horizonR * 1.45) : 0.92) * unit;
          ctx.save();
          ctx.setLineDash(isSel ? [] : [5, 5]);
          ctx.strokeStyle =
            l.kind === 'blackhole'
              ? isSel
                ? 'rgba(253, 224, 71, 0.92)'
                : 'rgba(253, 224, 71, 0.45)'
              : isSel
                ? 'rgba(192, 132, 252, 0.95)'
                : 'rgba(192, 132, 252, 0.48)';
          ctx.lineWidth = isSel ? 2.4 : 1.5;
          ctx.beginPath();
          ctx.arc(lx, ly, ringR, 0, Math.PI * 2);
          ctx.stroke();

          ctx.setLineDash([]);
          ctx.fillStyle = 'rgba(241, 245, 249, 0.82)';
          ctx.font = `600 ${Math.max(10, Math.round(unit * 0.18))}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(
            l.kind === 'blackhole' ? `BH ${l.mass.toFixed(1)}M` : `DM ${l.mass.toFixed(1)}M`,
            lx,
            ly + ringR + Math.max(13, unit * 0.22),
          );
          ctx.restore();
        }
      }

      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.dispose();
      rendererRef.current = null;
    };
  }, []);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => rendererRef.current?.resize(2.0));
    return () => window.cancelAnimationFrame(id);
  }, [cinemaMode]);

  const selectLevel = (idx: number) => {
    const lv = LENS_LEVELS[idx] ?? LENS_LEVELS[0];
    setLevelIdx(idx);
    const next = lv.initialLenses.map((l) => ({ ...l }));
    setLenses(next);
    setSelectedLensId(next[0]?.id ?? null);
  };

  const toWorld = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      wx: Math.max(0.8, Math.min(CHAMBER_W - 0.8, ((e.clientX - rect.left) / Math.max(1, rect.width)) * CHAMBER_W)),
      wy: Math.max(0.7, Math.min(CHAMBER_H - 0.7, ((e.clientY - rect.top) / Math.max(1, rect.height)) * CHAMBER_H)),
    };
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const { wx, wy } = toWorld(e);
    let best: GravityLens | null = null;
    let bestD = 1.45;
    for (let i = 0; i < lenses.length; i += 1) {
      const l = lenses[i];
      if (!l.movable) continue;
      const d = Math.hypot(wx - l.x, wy - l.y);
      if (d < bestD) {
        bestD = d;
        best = l;
      }
    }
    if (!best) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setSelectedLensId(best.id);
    dragLensRef.current = { id: e.pointerId, lensId: best.id, offX: best.x - wx, offY: best.y - wy };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const dg = dragLensRef.current;
    if (!dg || dg.id !== e.pointerId) return;
    const { wx, wy } = toWorld(e);
    const nx = Math.max(2.0, Math.min(CHAMBER_W - 2.0, wx + dg.offX));
    const ny = Math.max(0.8, Math.min(CHAMBER_H - 0.8, wy + dg.offY));
    setLenses((prev) => prev.map((l) => (l.id === dg.lensId ? { ...l, x: nx, y: ny } : l)));
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (dragLensRef.current?.id === e.pointerId) {
      dragLensRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const handleApplyHint = () => {
    setLenses((prev) =>
      prev.map((l) => {
        const h = level.hintPositions[l.id];
        return h ? { ...l, x: h.x, y: h.y } : l;
      }),
    );
  };

  const handleAddLens = (kind: LensKind) => {
    if (lenses.length >= 6) return;
    const id = `sb-${Date.now()}`;
    const next: GravityLens = {
      id,
      x: 5.5 + (lenses.length % 3) * 2.2,
      y: 3.0 + (lenses.length % 2) * 3.0,
      mass: kind === 'blackhole' ? 1.8 : 2.1,
      kind,
      horizonR: kind === 'blackhole' ? 0.46 : 0,
      movable: true,
    };
    setLenses((prev) => [...prev, next]);
    setSelectedLensId(id);
  };

  const selectedLens = lenses.find((l) => l.id === selectedLensId) ?? null;

  return (
    <section className="mx-auto w-full max-w-6xl px-3 sm:px-4">
      {/* Top Level Selector & Utilities */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Einstein Lens Puzzles">
          {LENS_LEVELS.map((lv, idx) => {
            const active = idx === levelIdx;
            return (
              <button
                key={lv.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => selectLevel(idx)}
                className={
                  active
                    ? 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground shadow-sm'
                    : 'inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground hover:bg-accent'
                }
              >
                <span>
                  {lv.isSandbox ? '' : `${c.levelPrefix}${lv.index} `}
                  {locale === 'ko' ? lv.name.ko : lv.name.en}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCinemaMode((p) => !p)}
            className={
              cinemaMode
                ? 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground'
                : 'inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent'
            }
          >
            <Clapperboard className="h-4 w-4" aria-hidden="true" />
            {cinemaMode ? c.standard : c.cinema}
          </button>

          <button
            type="button"
            onClick={() => selectLevel(levelIdx)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-accent"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            {c.reset}
          </button>
        </div>
      </div>

      {/* Main Optical Chamber Viewport */}
      <div
        className={
          cinemaMode
            ? 'relative mx-auto h-160 w-full max-w-sm overflow-hidden rounded-2xl border border-border bg-foreground shadow-xl'
            : 'relative aspect-video w-full overflow-hidden rounded-2xl border border-border bg-foreground shadow-xl'
        }
      >
        {webglFailed ? (
          <div className="flex h-full w-full items-center justify-center p-6 text-center text-sm text-primary-foreground">
            {c.webglFallback}
          </div>
        ) : (
          <>
            <canvas ref={glCanvasRef} className="absolute inset-0 h-full w-full" aria-hidden="true" />
            <canvas
              ref={ovCanvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="absolute inset-0 h-full w-full cursor-grab touch-none active:cursor-grabbing"
              aria-label={locale === 'ko' ? level.name.ko : level.name.en}
            />
          </>
        )}

        {/* Top-Left Live Optical Telemetry HUD */}
        <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap gap-2">
          <div className="rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md">
            <div className="text-xs text-muted-foreground">{c.fluxLabel}</div>
            <div className="text-sm font-bold tabular-nums text-foreground">
              {trace.fluxPct}% / {level.target.requiredFluxPct}%
            </div>
          </div>

          <div
            className={
              trace.solved
                ? 'flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-sm font-bold text-primary-foreground shadow-sm'
                : 'flex items-center gap-1.5 rounded-lg bg-background/85 px-3 py-1.5 text-xs font-semibold text-foreground backdrop-blur-md'
            }
          >
            {trace.solved ? <CheckCircle2 className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
            <span>{trace.solved ? c.lockedBadge : c.aimingBadge}</span>
          </div>

          {!cinemaMode && level.stars.length > 0 && (
            <div className="hidden items-center gap-1 rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md sm:flex">
              <Star className="h-4 w-4 text-primary" aria-hidden="true" />
              <span className="text-sm font-bold tabular-nums text-foreground">
                {trace.litStarIds.length}/{level.stars.length}
              </span>
            </div>
          )}

          {!cinemaMode && trace.absorbedCount > 0 && (
            <div className="hidden rounded-lg bg-background/85 px-2.5 py-1.5 backdrop-blur-md md:block">
              <div className="text-xs text-muted-foreground">{c.absorbedLabel}</div>
              <div className="text-sm font-bold tabular-nums text-foreground">{trace.absorbedCount} rays</div>
            </div>
          )}
        </div>

        {/* Bottom-Right Drag Hint */}
        <div className="pointer-events-none absolute right-3 bottom-3 rounded-full bg-background/80 px-3 py-1 text-xs font-medium text-foreground backdrop-blur-md">
          {c.dragHint}
        </div>
      </div>

      {/* Control Deck (Flat Single Surface — OIYO 결) */}
      <div className="mt-4 rounded-xl border border-border bg-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium text-foreground">
            {locale === 'ko' ? level.subtitle.ko : level.subtitle.en}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            {!level.isSandbox && Object.keys(level.hintPositions).length > 0 && (
              <button
                type="button"
                onClick={handleApplyHint}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-sm font-medium text-foreground hover:bg-accent"
              >
                <Lightbulb className="h-4 w-4" aria-hidden="true" />
                {c.showHint}
              </button>
            )}

            {level.isSandbox && (
              <>
                <button
                  type="button"
                  onClick={() => handleAddLens('blackhole')}
                  className="inline-flex h-10 items-center gap-1 rounded-lg border border-border bg-background px-3 text-sm font-medium text-foreground hover:bg-accent"
                >
                  <Plus className="h-4 w-4" />
                  {c.addBlackHole}
                </button>
                <button
                  type="button"
                  onClick={() => handleAddLens('cluster')}
                  className="inline-flex h-10 items-center gap-1 rounded-lg border border-border bg-background px-3 text-sm font-medium text-foreground hover:bg-accent"
                >
                  <Plus className="h-4 w-4" />
                  {c.addCluster}
                </button>
              </>
            )}

            {trace.solved && levelIdx < LENS_LEVELS.length - 1 && (
              <button
                type="button"
                onClick={() => selectLevel(levelIdx + 1)}
                className="inline-flex h-10 items-center gap-1 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm"
              >
                {c.nextLevel}
                <ChevronRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Selected Lens Mass Slider (Available in Sandbox or fine tuning) */}
        {selectedLens && level.isSandbox && (
          <label className="block max-w-md space-y-1.5 pt-1">
            <div className="flex justify-between text-xs font-medium text-foreground">
              <span>{c.massLabel}</span>
              <span className="tabular-nums text-muted-foreground">{selectedLens.mass.toFixed(2)} M</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={4.0}
              step={0.05}
              value={selectedLens.mass}
              onChange={(e) => {
                const nextM = Number(e.target.value);
                setLenses((prev) => prev.map((l) => (l.id === selectedLens.id ? { ...l, mass: nextM } : l)));
              }}
              className="h-2 w-full cursor-pointer accent-primary"
            />
          </label>
        )}
      </div>

      {/* Physics Explainer Strip */}
      <ul className="mt-5 grid gap-3 sm:grid-cols-3">
        {c.notes.map((note, idx) => (
          <li key={idx} className="rounded-xl border border-border bg-card p-4 text-sm leading-relaxed text-muted-foreground">
            {note}
          </li>
        ))}
      </ul>
    </section>
  );
}
