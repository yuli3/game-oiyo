import { useEffect, useRef, useState, type ReactNode } from 'react';
import { FREECELL_SUITS, getSourceCards, type FreeCellCard, type FreeCellDestination, type FreeCellSource, type FreeCellState, type FreeCellSuit } from '../../lib/games/freecell';
import { JUICE, createBurstField, createHitstop, createShake } from '../../lib/games/juice';
import {
  freeCellCardRect,
  freeCellHitTest,
  freeCellLayout,
  slotToSource,
  slotX,
  type FreeCellLayout,
  type FreeCellSlot,
} from '../../lib/games/freecell-table';

// Canvas FreeCell table (2026-12-07, indie bar 1 and 3).
// Art direction: "a lamplit baize table" — green felt warmed by a brass lamp at the top,
// ivory cards with ink and vermilion pips, brass corners on the free cells.
// Cards tween by id from wherever they are drawn to wherever the state puts them, so every
// move, auto-collect, undo and new deal animates without extra bookkeeping.

export type FreeCellTableProps = {
  state: FreeCellState;
  /** A keyboard selection waiting for its destination. */
  selected: FreeCellSource | null;
  hint: { source: FreeCellSource; destination: FreeCellDestination } | null;
  /** Keyboard focus: slot 0-7 top row, 8-15 columns; null when the pointer is in use. */
  focus: number | null;
  /** A new serial replays the deal-in. */
  dealSerial: number;
  /** A new serial shakes the cards of `source` (an illegal move). */
  invalid: { source: FreeCellSource | null; serial: number } | null;
  /** A new serial plays the win: hit-stop, then the cards fan out from the foundations. */
  winSerial: number;
  dimmed: boolean;
  reducedMotion: boolean;
  onTap: (slot: FreeCellSlot) => void;
  onDrop: (source: FreeCellSource, slot: FreeCellSlot) => void;
  onDragStart: () => void;
  children?: ReactNode;
};

const C = {
  feltHi: '#3c7d5c',
  felt: '#22553e',
  feltEdge: '#0f2d21',
  brass: '#c9a24a',
  brassDark: '#7d6224',
  ivory: '#fbf6e8',
  ivoryEdge: '#e9dfc5',
  ink: '#1e1c1a',
  red: '#b3261e',
  hint: '#ffd76a',
  focus: '#8fd3ff',
};

const MOVE_MS = 170;
const DEAL_MS = 420;

type Tween = { fx: number; fy: number; tx: number; ty: number; start: number; dur: number };

function suitPath(ctx: CanvasRenderingContext2D, suit: FreeCellSuit, cx: number, cy: number, s: number) {
  // Each suit drawn in a box of size s centred on (cx, cy).
  const h = s / 2;
  ctx.beginPath();
  if (suit === 'hearts') {
    ctx.moveTo(cx, cy + h * 0.85);
    ctx.bezierCurveTo(cx - h * 1.2, cy + h * 0.05, cx - h * 0.95, cy - h * 0.95, cx, cy - h * 0.35);
    ctx.bezierCurveTo(cx + h * 0.95, cy - h * 0.95, cx + h * 1.2, cy + h * 0.05, cx, cy + h * 0.85);
  } else if (suit === 'diamonds') {
    ctx.moveTo(cx, cy - h);
    ctx.quadraticCurveTo(cx + h * 0.35, cy - h * 0.3, cx + h * 0.72, cy);
    ctx.quadraticCurveTo(cx + h * 0.35, cy + h * 0.3, cx, cy + h);
    ctx.quadraticCurveTo(cx - h * 0.35, cy + h * 0.3, cx - h * 0.72, cy);
    ctx.quadraticCurveTo(cx - h * 0.35, cy - h * 0.3, cx, cy - h);
  } else if (suit === 'spades') {
    ctx.moveTo(cx, cy - h * 0.95);
    ctx.bezierCurveTo(cx + h * 1.25, cy - h * 0.05, cx + h * 0.8, cy + h * 0.85, cx + h * 0.08, cy + h * 0.38);
    ctx.lineTo(cx + h * 0.3, cy + h * 0.95);
    ctx.lineTo(cx - h * 0.3, cy + h * 0.95);
    ctx.lineTo(cx - h * 0.08, cy + h * 0.38);
    ctx.bezierCurveTo(cx - h * 0.8, cy + h * 0.85, cx - h * 1.25, cy - h * 0.05, cx, cy - h * 0.95);
  } else {
    const r = h * 0.42;
    ctx.arc(cx, cy - h * 0.42, r, 0, Math.PI * 2);
    ctx.moveTo(cx - h * 0.42 + r, cy + h * 0.12);
    ctx.arc(cx - h * 0.42, cy + h * 0.12, r, 0, Math.PI * 2);
    ctx.moveTo(cx + h * 0.42 + r, cy + h * 0.12);
    ctx.arc(cx + h * 0.42, cy + h * 0.12, r, 0, Math.PI * 2);
    ctx.moveTo(cx - h * 0.12, cy + h * 0.1);
    ctx.lineTo(cx - h * 0.3, cy + h * 0.95);
    ctx.lineTo(cx + h * 0.3, cy + h * 0.95);
    ctx.lineTo(cx + h * 0.12, cy + h * 0.1);
  }
  ctx.fill();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCardFace(ctx: CanvasRenderingContext2D, card: FreeCellCard, w: number, h: number) {
  const r = Math.max(3, w * 0.09);
  const paper = ctx.createLinearGradient(0, 0, w * 0.4, h);
  paper.addColorStop(0, '#fffdf6');
  paper.addColorStop(0.6, C.ivory);
  paper.addColorStop(1, C.ivoryEdge);
  ctx.fillStyle = paper;
  roundRect(ctx, 0.5, 0.5, w - 1, h - 1, r);
  ctx.fill();
  ctx.strokeStyle = 'rgba(70, 50, 25, 0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();
  const ink = card.isRed ? C.red : C.ink;
  ctx.fillStyle = ink;
  // Corner index: rank over suit, big enough to read when fanned.
  const rankSize = Math.round(w * (card.value === '10' ? 0.3 : 0.34));
  ctx.font = `700 ${rankSize}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(card.value, w * 0.08, h * 0.04);
  suitPath(ctx, card.suit, w * 0.8, h * 0.11, w * 0.26);
  if (card.power > 10) {
    // Court cards: a brass frame with the letter and a large suit.
    const fx = w * 0.16;
    const fy = h * 0.3;
    const fw = w * 0.68;
    const fh = h * 0.6;
    ctx.strokeStyle = C.brass;
    ctx.lineWidth = Math.max(1, w * 0.03);
    roundRect(ctx, fx, fy, fw, fh, r * 0.6);
    ctx.stroke();
    ctx.fillStyle = card.isRed ? 'rgba(179, 38, 30, 0.1)' : 'rgba(30, 28, 26, 0.08)';
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.font = `700 ${Math.round(w * 0.36)}px Georgia, 'Times New Roman', serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(card.value, w * 0.5, fy + fh * 0.36);
    suitPath(ctx, card.suit, w * 0.5, fy + fh * 0.74, w * 0.26);
  } else {
    suitPath(ctx, card.suit, w * 0.5, h * 0.62, w * (card.power === 1 ? 0.56 : 0.46));
  }
}

export default function FreeCellTableCanvas(props: FreeCellTableProps) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const [size, setSize] = useState({ w: 0, h: 0 });
  const engine = useRef<{ wake: () => void; deal: () => void; invalid: (source: FreeCellSource | null) => void; win: () => void } | null>(null);
  const seen = useRef({ deal: props.dealSerial, invalid: props.invalid?.serial ?? 0, win: props.winSerial });

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const measure = () => setSize({ w: Math.round(box.clientWidth), h: Math.round(box.clientHeight) });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || size.w < 40 || size.h < 40) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    view.width = Math.round(size.w * dpr);
    view.height = Math.round(size.h * dpr);
    const ctx = view.getContext('2d');
    if (!ctx) return;
    const layout: FreeCellLayout = freeCellLayout(size.w, size.h);
    const reduced = () => propsRef.current.reducedMotion;
    const shake = createShake({ reducedMotion: reduced });
    const hitstop = createHitstop({ reducedMotion: reduced });
    const burst = createBurstField(160);

    // Pre-rendered pieces: the felt, 52 card faces, the empty slots.
    const makeCanvas = (w: number, h: number) => {
      const c = document.createElement('canvas');
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      const x = c.getContext('2d')!;
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { c, x };
    };
    const felt = makeCanvas(size.w, size.h);
    {
      const x = felt.x;
      const g = x.createRadialGradient(size.w / 2, -size.h * 0.05, size.w * 0.05, size.w / 2, size.h * 0.35, Math.max(size.w, size.h) * 0.9);
      g.addColorStop(0, C.feltHi);
      g.addColorStop(0.55, C.felt);
      g.addColorStop(1, C.feltEdge);
      x.fillStyle = g;
      x.fillRect(0, 0, size.w, size.h);
      // baize nap: tiny light and dark flecks
      let seed = 7;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < size.w * size.h * 0.02; i += 1) {
        x.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
        x.fillRect(rnd() * size.w, rnd() * size.h, 1, 1);
      }
      // slots
      const { cardW: w, cardH: h } = layout;
      const r = Math.max(3, w * 0.09);
      for (let i = 0; i < 8; i += 1) {
        const sx = slotX(layout, i);
        x.fillStyle = 'rgba(0, 0, 0, 0.22)';
        roundRect(x, sx, layout.topY, w, h, r);
        x.fill();
        x.strokeStyle = i < 4 ? 'rgba(201, 162, 74, 0.55)' : 'rgba(255, 255, 255, 0.18)';
        x.lineWidth = 1;
        x.stroke();
        if (i < 4) {
          // brass corners on the free cells
          x.strokeStyle = C.brass;
          x.lineWidth = Math.max(1.5, w * 0.04);
          const k = w * 0.18;
          for (const [cx, cy, dx, dy] of [[sx, layout.topY, 1, 1], [sx + w, layout.topY, -1, 1], [sx, layout.topY + h, 1, -1], [sx + w, layout.topY + h, -1, -1]] as const) {
            x.beginPath();
            x.moveTo(cx + dx * 2, cy + dy * (k + 2));
            x.lineTo(cx + dx * 2, cy + dy * 2);
            x.lineTo(cx + dx * (k + 2), cy + dy * 2);
            x.stroke();
          }
        } else {
          const suit = FREECELL_SUITS[i - 4];
          x.fillStyle = suit === 'hearts' || suit === 'diamonds' ? 'rgba(220, 120, 110, 0.35)' : 'rgba(255, 255, 255, 0.22)';
          suitPath(x, suit, sx + w / 2, layout.topY + h * 0.45, w * 0.5);
          x.font = `700 ${Math.round(w * 0.24)}px Georgia, serif`;
          x.textAlign = 'center';
          x.textBaseline = 'middle';
          x.fillText('A', sx + w / 2, layout.topY + h * 0.82);
        }
      }
      for (let i = 0; i < 8; i += 1) {
        x.strokeStyle = 'rgba(255, 255, 255, 0.1)';
        x.setLineDash([4, 4]);
        roundRect(x, slotX(layout, i), layout.tableauY, w, h, r);
        x.stroke();
        x.setLineDash([]);
      }
      // lamp vignette
      const v = x.createRadialGradient(size.w / 2, size.h * 0.4, Math.min(size.w, size.h) * 0.4, size.w / 2, size.h * 0.4, Math.max(size.w, size.h) * 0.8);
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(1, 'rgba(0,0,0,0.35)');
      x.fillStyle = v;
      x.fillRect(0, 0, size.w, size.h);
    }
    const faces = new Map<string, HTMLCanvasElement>();
    const face = (card: FreeCellCard) => {
      let c = faces.get(card.id);
      if (!c) {
        const made = makeCanvas(layout.cardW, layout.cardH);
        drawCardFace(made.x, card, layout.cardW, layout.cardH);
        c = made.c;
        faces.set(card.id, c);
      }
      return c;
    };

    // Where each card is now, and where it is heading.
    const drawn = new Map<string, { x: number; y: number }>();
    const tweens = new Map<string, Tween>();
    const wiggle = new Map<string, number>();
    let winFan: { start: number } | null = null;
    let drag: { source: FreeCellSource; ids: Set<string>; dx: number; dy: number; px: number; py: number } | null = null;
    let clock = 0;
    let raf = 0;
    let last = 0;
    let disposed = false;

    const targetsFor = (state: FreeCellState) => {
      const out = new Map<string, { x: number; y: number; z: number }>();
      state.freeCells.forEach((card, index) => {
        if (card) {
          const r = freeCellCardRect(layout, { type: 'free', index });
          out.set(card.id, { x: r.x, y: r.y, z: 0 });
        }
      });
      state.foundation.forEach((pile, index) => {
        pile.forEach((card, k) => {
          const r = freeCellCardRect(layout, { type: 'foundation', index });
          out.set(card.id, { x: r.x, y: r.y, z: k });
        });
      });
      state.tableau.forEach((pile, index) => {
        pile.forEach((card, cardIndex) => {
          const r = freeCellCardRect(layout, { type: 'tableau', index, cardIndex }, pile.length);
          out.set(card.id, { x: r.x, y: r.y, z: 20 + cardIndex });
        });
      });
      return out;
    };

    const ease = (t: number) => 1 - (1 - t) ** 3;
    let targets = targetsFor(propsRef.current.state);
    const sync = (instant: boolean) => {
      targets = targetsFor(propsRef.current.state);
      targets.forEach((t, id) => {
        const cur = drawn.get(id);
        if (!cur || instant || reduced()) {
          drawn.set(id, { x: t.x, y: t.y });
          tweens.delete(id);
          return;
        }
        const tw = tweens.get(id);
        if (tw && tw.tx === t.x && tw.ty === t.y) return;
        if (!tw && cur.x === t.x && cur.y === t.y) return;
        tweens.set(id, { fx: cur.x, fy: cur.y, tx: t.x, ty: t.y, start: clock, dur: MOVE_MS });
      });
    };
    sync(true);

    const dealIn = () => {
      targets = targetsFor(propsRef.current.state);
      if (reduced()) {
        sync(true);
        return;
      }
      const ox = size.w / 2 - layout.cardW / 2;
      const oy = size.h - layout.cardH * 0.6;
      let i = 0;
      // Deal in rows, left to right, as a dealer would.
      const order = [...targets.entries()].sort((a, b) => a[1].z - b[1].z || a[1].x - b[1].x);
      for (const [id, t] of order) {
        drawn.set(id, { x: ox, y: oy });
        tweens.set(id, { fx: ox, fy: oy, tx: t.x, ty: t.y, start: clock + i * 14, dur: DEAL_MS });
        i += 1;
      }
    };

    const homeSparks = (card: FreeCellCard, x: number, y: number) => {
      if (reduced()) return;
      burst.emit('sparks', x + layout.cardW / 2, y + layout.cardH / 2, [C.brass, C.hint, '#fff3c4'], { count: 12, scale: Math.max(0.4, layout.cardW / 90) });
      void card;
    };

    const frame = (now: number) => {
      raf = 0;
      if (disposed) return;
      const dt = last ? Math.min(50, now - last) : 16;
      last = now;
      const step = hitstop.consume(dt);
      clock += step;
      const p = propsRef.current;
      const off = shake.sample(dt);
      burst.step(step);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size.w, size.h);
      ctx.drawImage(felt.c, 0, 0, size.w, size.h);
      ctx.setTransform(dpr, 0, 0, dpr, off.x * dpr, off.y * dpr);

      // advance tweens
      let moving = false;
      tweens.forEach((tw, id) => {
        const t = (clock - tw.start) / tw.dur;
        if (t < 0) {
          moving = true;
          return;
        }
        if (t >= 1) {
          drawn.set(id, { x: tw.tx, y: tw.ty });
          tweens.delete(id);
          return;
        }
        const k = ease(t);
        drawn.set(id, { x: tw.fx + (tw.tx - tw.fx) * k, y: tw.fy + (tw.ty - tw.fy) * k });
        moving = true;
      });

      // win fan: cards circle out from the foundations behind the result card
      if (winFan) {
        const t = clock - winFan.start;
        const all = p.state.foundation.flat();
        all.forEach((card, i) => {
          const local = Math.max(0, Math.min(1, (t - i * 28) / 520));
          const home = freeCellCardRect(layout, { type: 'foundation', index: FREECELL_SUITS.indexOf(card.suit) });
          const angle = (i / all.length) * Math.PI * 2 - Math.PI / 2;
          const rad = Math.min(size.w, size.h) * 0.36;
          const tx = size.w / 2 + Math.cos(angle) * rad - layout.cardW / 2;
          const ty = size.h * 0.55 + Math.sin(angle) * rad * 0.8 - layout.cardH / 2;
          const k = ease(local);
          drawn.set(card.id, { x: home.x + (tx - home.x) * k, y: home.y + (ty - home.y) * k });
        });
        if (t < all.length * 28 + 600) moving = true;
      }

      // draw cards: foundations and cells first, then columns top to bottom, dragged and moving cards last
      const order = [...targets.entries()].sort((a, b) => a[1].z - b[1].z);
      const late: string[] = [];
      const cardById = new Map<string, FreeCellCard>();
      p.state.tableau.flat().concat(p.state.freeCells.filter((c): c is FreeCellCard => !!c), p.state.foundation.flat()).forEach((c) => cardById.set(c.id, c));
      const selectedIds = new Set(p.selected ? getSourceCards(p.state, p.selected).map((c) => c.id) : []);
      const hintIds = new Set(p.hint ? getSourceCards(p.state, p.hint.source).map((c) => c.id) : []);
      const pulse = 0.55 + 0.45 * Math.sin(clock / 160);
      const drawCard = (id: string) => {
        const card = cardById.get(id);
        const at = drawn.get(id);
        if (!card || !at) return;
        let x = at.x;
        let y = at.y;
        if (drag?.ids.has(id)) {
          x += drag.dx;
          y += drag.dy;
        }
        const w0 = wiggle.get(id);
        if (w0 !== undefined) {
          const t = clock - w0;
          if (t > 260) wiggle.delete(id);
          else {
            x += Math.sin(t / 26) * 4 * (1 - t / 260);
            moving = true;
          }
        }
        const lifted = drag?.ids.has(id) || selectedIds.has(id);
        if (lifted) y -= 3;
        // shadow
        ctx.fillStyle = lifted ? 'rgba(0,0,0,0.35)' : 'rgba(0,0,0,0.22)';
        roundRect(ctx, x + (lifted ? 3 : 1), y + (lifted ? 5 : 2), layout.cardW, layout.cardH, layout.cardW * 0.09);
        ctx.fill();
        ctx.drawImage(face(card), x, y, layout.cardW, layout.cardH);
        if (selectedIds.has(id) || hintIds.has(id)) {
          ctx.strokeStyle = hintIds.has(id) ? C.hint : C.focus;
          ctx.globalAlpha = hintIds.has(id) ? pulse : 1;
          ctx.lineWidth = 2.5;
          roundRect(ctx, x - 1.5, y - 1.5, layout.cardW + 3, layout.cardH + 3, layout.cardW * 0.1);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      };
      for (const [id] of order) {
        if (tweens.has(id) || drag?.ids.has(id)) late.push(id);
        else drawCard(id);
      }
      late.sort((a, b) => (targets.get(a)?.z ?? 0) - (targets.get(b)?.z ?? 0)).forEach(drawCard);

      // hint destination
      if (p.hint) {
        const d = p.hint.destination;
        const pile = d.type === 'tableau' ? p.state.tableau[d.index] : [];
        const r = d.type === 'tableau'
          ? freeCellCardRect(layout, { type: 'tableau', index: d.index, cardIndex: Math.max(0, pile.length - 1) }, pile.length)
          : freeCellCardRect(layout, d);
        ctx.strokeStyle = C.hint;
        ctx.globalAlpha = pulse;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 4]);
        roundRect(ctx, r.x - 3, r.y - 3, r.w + 6, r.h + 6, layout.cardW * 0.12);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
        moving = true;
      }
      // keyboard focus
      if (p.focus !== null) {
        const i = p.focus;
        const x = slotX(layout, i % 8);
        const pile = i >= 8 ? p.state.tableau[i - 8] : [];
        const y = i < 8 ? layout.topY : layout.tableauY;
        const bottom = i < 8 ? layout.topY + layout.cardH : freeCellCardRect(layout, { type: 'tableau', index: i - 8, cardIndex: Math.max(0, pile.length - 1) }, pile.length).y + layout.cardH;
        ctx.strokeStyle = C.focus;
        ctx.lineWidth = 3;
        roundRect(ctx, x - 4, y - 4, layout.cardW + 8, bottom - y + 8, layout.cardW * 0.14);
        ctx.stroke();
      }
      // particles
      burst.forEach((pt, progress) => {
        ctx.globalAlpha = 1 - progress;
        ctx.fillStyle = pt.color;
        if (pt.shape === 'ring') {
          ctx.strokeStyle = pt.color;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size + progress * layout.cardW * 0.9, 0, Math.PI * 2);
          ctx.stroke();
        } else if (pt.shape === 'card') {
          ctx.save();
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.rot);
          ctx.fillStyle = C.ivory;
          ctx.fillRect(-pt.size * 0.35, -pt.size * 0.5, pt.size * 0.7, pt.size);
          ctx.restore();
        } else {
          ctx.fillRect(pt.x - pt.size / 4, pt.y - pt.size / 4, pt.size / 2, pt.size / 2);
        }
        ctx.globalAlpha = 1;
      });
      if (burst.live > 0) moving = true;
      if (p.dimmed) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(0, 0, size.w, size.h);
      }
      if (moving || shake.active || hitstop.frozen || drag || p.hint) wake();
      else last = 0;
    };
    const wake = () => {
      if (!raf && !disposed) raf = requestAnimationFrame(frame);
    };

    // Watch for cards arriving home (sparks + rising bell are the component's job; sparks here).
    let lastHome = propsRef.current.state.foundation.map((pile) => pile.length);
    const onState = () => {
      const now = propsRef.current.state.foundation.map((pile) => pile.length);
      now.forEach((n, i) => {
        if (n > lastHome[i]) {
          const card = propsRef.current.state.foundation[i][n - 1];
          const r = freeCellCardRect(layout, { type: 'foundation', index: i });
          homeSparks(card, r.x, r.y);
        }
      });
      lastHome = now;
      winFan = null;
      sync(false);
      wake();
    };

    engine.current = {
      wake: onState,
      deal: () => {
        winFan = null;
        dealIn();
        lastHome = propsRef.current.state.foundation.map((pile) => pile.length);
        wake();
      },
      invalid: (source) => {
        if (reduced()) return;
        const ids = source ? getSourceCards(propsRef.current.state, source).map((c) => c.id) : [];
        ids.forEach((id) => wiggle.set(id, clock));
        shake.kick(JUICE.shake.light, JUICE.shake.failMs);
        wake();
      },
      win: () => {
        if (!reduced()) {
          hitstop.trigger(JUICE.hitstop.boss);
          shake.kick(JUICE.shake.heavy, JUICE.shake.durationMs);
          burst.emit('cards', size.w / 2, size.h * 0.5, [C.ivory], { count: 22, scale: Math.max(0.5, layout.cardW / 70) });
          burst.emit('stardust', size.w / 2, layout.topY + layout.cardH / 2, [C.brass, C.hint], { count: 40 });
        }
        winFan = { start: clock + (reduced() ? -10_000 : 120) };
        wake();
      },
    };

    // Pointer: tap = the one-tap move, drag = move to where it is dropped.
    const toLocal = (e: PointerEvent) => {
      const r = view.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * size.w, y: ((e.clientY - r.top) / r.height) * size.h };
    };
    let down: { x: number; y: number; slot: FreeCellSlot | null; id: number } | null = null;
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const pt = toLocal(e);
      down = { ...pt, slot: freeCellHitTest(layout, propsRef.current.state, pt.x, pt.y), id: e.pointerId };
      view.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!down || e.pointerId !== down.id) return;
      const pt = toLocal(e);
      if (!drag) {
        if (Math.hypot(pt.x - down.x, pt.y - down.y) < 8 || !down.slot) return;
        const source = slotToSource(propsRef.current.state, down.slot);
        if (!source || source.type === 'foundation') return;
        const ids = new Set(getSourceCards(propsRef.current.state, source).map((c) => c.id));
        drag = { source, ids, dx: 0, dy: 0, px: down.x, py: down.y };
        propsRef.current.onDragStart();
      }
      drag.dx = pt.x - drag.px;
      drag.dy = pt.y - drag.py;
      wake();
    };
    const onUp = (e: PointerEvent) => {
      if (!down || e.pointerId !== down.id) return;
      const pt = toLocal(e);
      const was = down;
      down = null;
      if (drag) {
        const d = drag;
        drag = null;
        // Hit-test at the centre of the dragged card, which is what the eye follows.
        const first = [...d.ids][0];
        const at = drawn.get(first);
        const cx = at ? at.x + d.dx + layout.cardW / 2 : pt.x;
        const cy = at ? at.y + d.dy + layout.cardH / 2 : pt.y;
        const slot = freeCellHitTest(layout, propsRef.current.state, cx, cy) ?? freeCellHitTest(layout, propsRef.current.state, pt.x, pt.y);
        // Cards snap back from where they were dropped if the move is refused.
        d.ids.forEach((id) => {
          const cur = drawn.get(id);
          if (cur) drawn.set(id, { x: cur.x + d.dx, y: cur.y + d.dy });
        });
        if (slot) propsRef.current.onDrop(d.source, slot);
        sync(false);
        wake();
        return;
      }
      if (was.slot) propsRef.current.onTap(was.slot);
    };
    const onCancel = () => {
      down = null;
      if (drag) {
        drag = null;
        wake();
      }
    };
    view.addEventListener('pointerdown', onDown);
    view.addEventListener('pointermove', onMove);
    view.addEventListener('pointerup', onUp);
    view.addEventListener('pointercancel', onCancel);
    wake();
    return () => {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      view.removeEventListener('pointerdown', onDown);
      view.removeEventListener('pointermove', onMove);
      view.removeEventListener('pointerup', onUp);
      view.removeEventListener('pointercancel', onCancel);
      engine.current = null;
    };
  }, [size]);

  useEffect(() => {
    const e = engine.current;
    if (!e) return;
    if (props.dealSerial !== seen.current.deal) {
      seen.current.deal = props.dealSerial;
      e.deal();
    } else e.wake();
    if (props.invalid && props.invalid.serial !== seen.current.invalid) {
      seen.current.invalid = props.invalid.serial;
      e.invalid(props.invalid.source);
    }
    if (props.winSerial !== seen.current.win) {
      seen.current.win = props.winSerial;
      e.win();
    }
  }, [props.state, props.selected, props.hint, props.focus, props.dealSerial, props.invalid, props.winSerial, props.dimmed]);

  return (
    <div ref={boxRef} data-juice="off" className="freecell-table relative -mx-3 touch-none select-none overflow-hidden rounded-xl bg-freecell-felt shadow-2xl sm:mx-auto">
      <canvas ref={viewRef} aria-hidden="true" className="absolute inset-0 size-full" />
      {props.children}
    </div>
  );
}
