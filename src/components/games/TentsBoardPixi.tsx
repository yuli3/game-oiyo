import React, { useEffect, useRef } from 'react';
import { Application, Assets, ColorMatrixFilter, Container, Graphics, Sprite, Text, TextStyle, type Texture } from 'pixi.js';
import type { CellMark } from '../../lib/games/tents-save';
import { TENTS_AND_TREES_UI_SPRITES } from '../../lib/games/sprites';
import { createHitstop, createShake } from '../../lib/games/juice';
import { createTonePlayer, type TonePlayer } from '../../lib/games/tone';
import { createHaptics, readHapticsEnabled } from '../../lib/games/haptics';

// ─── Tents & Trees board on Pixi ───────────────────────────────────────────
// Draws the meadow, the row/column hints and every cell (tree, tent, grass, banned) on a Pixi canvas and turns a
// tap into (row, column). The rules stay in lib/games/tents.ts and the parent component; this only renders and gives
// feedback. The parent keeps a visually hidden role="grid" of buttons for the keyboard and screen readers, and
// passes its active cell so a keyboard focus ring shows here.
//
// Feel (studio 01 F1-F5, juice.ts numbers): a tent pops in with leaves and a two-note chime, grass puffs, a broken
// rule shakes the board with a short hit-stop and a low buzz, a row or column that comes out right flashes with a
// rising note, and a solved board freezes for a beat, then bursts and plays an arpeggio.

export type HintStatus = 'open' | 'satisfied' | 'exceeded' | string;

export interface TentsBoardPixiProps {
  size: number;
  trees: ReadonlySet<string>;
  marks: CellMark[][];
  banned: ReadonlySet<string>;
  rowLabels: readonly string[];
  colLabels: readonly string[];
  rowStatus: readonly HintStatus[];
  colStatus: readonly HintStatus[];
  hintCells: ReadonlySet<string>;
  focusCells: ReadonlySet<string>;
  verdicts: Readonly<Record<string, 'legal' | 'illegal'>> | null;
  activeCell: number;
  showFocus: boolean;
  error: boolean;
  complete: boolean;
  disabled: boolean;
  muted: boolean;
  /** Hue turn for the tent sprite: the skin earned in Stage mode (lib/games/tents-skins.ts). */
  tentHue: number;
  reducedMotion: boolean;
  ariaLabel: string;
  onTap: (r: number, c: number) => void;
}

const HINT = 24;
const PAD = 6;
const NIGHT = { ground: 0x1c2b3a, meadow: 0x2f4a45, meadowDark: 0x294039, lamp: 0xffc861, hint: 0xf4e3b8, treeTint: 0x8fa6b8 };
const COLORS = {
  meadow: 0x9bd08a,
  meadowDark: 0x86c276,
  cellLine: 0x6aa95c,
  grass: 0xc9e4b8,
  tentGlow: 0xffe08a,
  banned: 0xa8a29e,
  hintText: '#2f5132',
  hintOk: '#15803d',
  hintBad: '#dc2626',
  hint: 0xfbbf24,
  focus: 0x2563eb,
  legal: 0x059669,
  illegal: 0x57534e,
};

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: number }

export default function TentsBoardPixi(props: TentsBoardPixiProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const redrawRef = useRef<() => void>(() => {});
  const prevRef = useRef<{ marks: CellMark[][]; rowStatus: readonly HintStatus[]; colStatus: readonly HintStatus[]; error: boolean; complete: boolean } | null>(null);
  const fxRef = useRef<{
    pops: Map<string, number>;
    flashes: { kind: 'row' | 'col'; index: number; t: number }[];
    particles: Particle[];
    shake: ReturnType<typeof createShake>;
    hitstop: ReturnType<typeof createHitstop>;
  } | null>(null);
  const burstRef = useRef<(x: number, y: number, n: number, colors: number[], speed?: number) => void>(() => {});
  const toneRef = useRef<TonePlayer | null>(null);
  const hapticsRef = useRef<ReturnType<typeof createHaptics> | null>(null);

  // the Pixi scene: built once, redrawn whenever the props change
  useEffect(() => {
    let alive = true;
    const wrap = wrapRef.current;
    if (!wrap) return;
    const app = new Application();
    const reduced = () => propsRef.current.reducedMotion;
    fxRef.current = { pops: new Map(), flashes: [], particles: [], shake: createShake({ reducedMotion: reduced }), hitstop: createHitstop({ reducedMotion: reduced }) };
    toneRef.current = createTonePlayer();
    hapticsRef.current = createHaptics({ enabled: readHapticsEnabled() });
    let textures: { tree?: Texture; tent?: Texture } = {};
    const root = new Container();
    const board = new Graphics();
    const pieces = new Container();
    const overlay = new Graphics();
    const sparks = new Graphics();
    const labels = new Container();
    let width = 320;
    let cell = 32;

    const layout = () => {
      const p = propsRef.current;
      width = Math.max(240, Math.min(wrap.clientWidth || 320, 420));
      cell = Math.floor((width - HINT - PAD * 2) / p.size);
      const height = HINT + PAD * 2 + cell * p.size;
      app.renderer.resize(width, height);
    };
    const cellXY = (r: number, c: number) => ({ x: PAD + HINT + c * cell, y: PAD + HINT + r * cell });

    const redraw = () => {
      if (!alive || !app.renderer) return;
      const p = propsRef.current;
      layout();
      board.clear();
      board.roundRect(0, 0, width, HINT + PAD * 2 + cell * p.size, 16).fill({ color: p.complete ? NIGHT.ground : 0xe8f3df });
      for (let r = 0; r < p.size; r += 1) {
        for (let c = 0; c < p.size; c += 1) {
          const { x, y } = cellXY(r, c);
          const key = `${r}:${c}`;
          const mark = p.marks[r]?.[c] ?? 'empty';
          const base = p.complete ? ((r + c) % 2 === 0 ? NIGHT.meadow : NIGHT.meadowDark) : p.banned.has(key) ? COLORS.banned : mark === 'grass' ? COLORS.grass : (r + c) % 2 === 0 ? COLORS.meadow : COLORS.meadowDark;
          board.roundRect(x + 1, y + 1, cell - 2, cell - 2, Math.max(4, cell * 0.18)).fill({ color: base });
          if (mark === 'tent' && !p.complete) board.roundRect(x + 1, y + 1, cell - 2, cell - 2, Math.max(4, cell * 0.18)).stroke({ color: COLORS.tentGlow, width: 2 });
        }
      }
      // solved: night falls on the camp and every tent is lit from inside
      if (p.complete) {
        for (let r = 0; r < p.size; r += 1) {
          for (let c = 0; c < p.size; c += 1) {
            if (p.marks[r]?.[c] !== 'tent') continue;
            const { x, y } = cellXY(r, c);
            for (let k = 5; k >= 1; k -= 1) board.circle(x + cell / 2, y + cell * 0.58, cell * 0.17 * k).fill({ color: NIGHT.lamp, alpha: 0.13 });
          }
        }
      }
      // row and column hints, coloured by how each line stands
      labels.removeChildren();
      const hintStyle = (status: HintStatus) => new TextStyle({
        fontFamily: 'Inter, system-ui, sans-serif',
        fontSize: Math.max(13, Math.min(17, cell * 0.5)),
        fontWeight: '900',
        fill: propsRef.current.complete ? NIGHT.hint : status === 'satisfied' ? COLORS.hintOk : status === 'exceeded' ? COLORS.hintBad : COLORS.hintText,
      });
      p.colLabels.forEach((label, c) => {
        const t = new Text({ text: label, style: hintStyle(p.colStatus[c]) });
        t.anchor.set(0.5);
        t.position.set(PAD + HINT + c * cell + cell / 2, PAD + HINT / 2);
        labels.addChild(t);
      });
      p.rowLabels.forEach((label, r) => {
        const t = new Text({ text: label, style: hintStyle(p.rowStatus[r]) });
        t.anchor.set(0.5);
        t.position.set(PAD + HINT / 2, PAD + HINT + r * cell + cell / 2);
        labels.addChild(t);
      });
      // trees, tents and grass
      pieces.removeChildren();
      for (let r = 0; r < p.size; r += 1) {
        for (let c = 0; c < p.size; c += 1) {
          const key = `${r}:${c}`;
          const { x, y } = cellXY(r, c);
          const mark = p.marks[r]?.[c] ?? 'empty';
          if (mark === 'grass' && !p.trees.has(key)) {
            // three blades of grass: "no tent here"
            const g = new Graphics();
            const cx = x + cell / 2, cy = y + cell * 0.66, h = cell * 0.26;
            for (const dx of [-0.16, 0, 0.16]) {
              g.moveTo(cx + dx * cell, cy).quadraticCurveTo(cx + dx * cell * 1.6, cy - h * 0.6, cx + dx * cell * 2.1, cy - h - (dx === 0 ? h * 0.25 : 0));
            }
            g.stroke({ color: 0x3f8f3a, width: Math.max(2, cell * 0.07), cap: 'round' });
            pieces.addChild(g);
            continue;
          }
          const tex = p.trees.has(key) ? textures.tree : mark === 'tent' ? textures.tent : undefined;
          if (p.banned.has(key)) {
            const g = new Graphics();
            const m = cell * 0.3;
            g.moveTo(x + m, y + m).lineTo(x + cell - m, y + cell - m).moveTo(x + cell - m, y + m).lineTo(x + m, y + cell - m).stroke({ color: 0x57534e, width: 3 });
            pieces.addChild(g);
            continue;
          }
          if (!tex) continue;
          const s = new Sprite(tex);
          s.anchor.set(0.5);
          const fit = 0.86 * cell;
          s.scale.set(fit / Math.max(tex.width, tex.height));
          s.position.set(x + cell / 2, y + cell / 2);
          s.label = key;
          if (p.complete && p.trees.has(key)) s.tint = NIGHT.treeTint;
          if (mark === 'tent' && !p.trees.has(key) && p.tentHue !== 0) {
            const f = new ColorMatrixFilter();
            f.hue(p.tentHue, false);
            s.filters = [f];
          }
          pieces.addChild(s);
        }
      }
      // hint, deduction, flashlight and keyboard rings
      overlay.clear();
      const ring = (key: string, color: number, w: number) => {
        const [r, c] = key.split(':').map(Number);
        const { x, y } = cellXY(r, c);
        overlay.roundRect(x + 2, y + 2, cell - 4, cell - 4, Math.max(4, cell * 0.16)).stroke({ color, width: w });
      };
      p.hintCells.forEach((k) => ring(k, COLORS.hint, 4));
      p.focusCells.forEach((k) => ring(k, COLORS.focus, 2));
      if (p.verdicts) Object.entries(p.verdicts).forEach(([k, v]) => ring(k, v === 'legal' ? COLORS.legal : COLORS.illegal, 3));
      if (p.showFocus && p.activeCell >= 0) ring(`${Math.floor(p.activeCell / p.size)}:${p.activeCell % p.size}`, COLORS.focus, 3);
    };
    redrawRef.current = redraw;

    const burst = (x: number, y: number, n: number, colors: number[], speed = 2.4) => {
      const fx = fxRef.current;
      if (!fx || propsRef.current.reducedMotion) return;
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
        const v = speed * (0.6 + Math.random() * 0.8);
        fx.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.2, life: 32, max: 32, size: 2 + Math.random() * 2.5, color: colors[i % colors.length] });
      }
      if (fx.particles.length > 220) fx.particles.splice(0, fx.particles.length - 220);
    };
    burstRef.current = burst;

    const init = async () => {
      await app.init({ width, height: width, resolution: Math.min(window.devicePixelRatio || 1, 2), autoDensity: true, antialias: true, backgroundAlpha: 0 });
      if (!alive) { app.destroy(true); return; }
      wrap.appendChild(app.canvas);
      app.canvas.style.touchAction = 'manipulation';
      app.canvas.style.display = 'block';
      app.canvas.style.margin = '0 auto';
      root.addChild(board, labels, pieces, overlay, sparks);
      app.stage.addChild(root);
      try {
        const [tree, tent] = await Promise.all([
          Assets.load<Texture>(TENTS_AND_TREES_UI_SPRITES.tree),
          Assets.load<Texture>(TENTS_AND_TREES_UI_SPRITES.tent),
        ]);
        textures = { tree, tent };
      } catch {
        textures = {};
      }
      if (!alive) return;
      redraw();
      app.stage.eventMode = 'static';
      app.canvas.addEventListener('pointerdown', (e) => {
        const p = propsRef.current;
        if (p.disabled) return;
        const rect = app.canvas.getBoundingClientRect();
        const x = (e.clientX - rect.left) * (width / rect.width) - PAD - HINT;
        const y = (e.clientY - rect.top) * (width / rect.width) - PAD - HINT;
        const c = Math.floor(x / cell);
        const r = Math.floor(y / cell);
        if (r < 0 || c < 0 || r >= p.size || c >= p.size) return;
        e.preventDefault();
        p.onTap(r, c);
      });
      app.ticker.add((ticker) => {
        const fx = fxRef.current;
        if (!fx) return;
        const dt = fx.hitstop.consume(ticker.deltaMS);
        const off = fx.shake.sample(ticker.deltaMS);
        root.position.set(off.x, off.y);
        const step = dt / 16.67;
        // tent pop: a quick overshoot back to rest
        fx.pops.forEach((t, key) => {
          const next = t - dt;
          const s = pieces.children.find((ch) => ch.label === key);
          if (s) {
            const k = Math.max(0, next) / 220;
            const base = (s as Sprite).texture ? (0.86 * cell) / Math.max((s as Sprite).texture.width, (s as Sprite).texture.height) : 1;
            s.scale.set(base * (1 + 0.35 * Math.sin(k * Math.PI)));
          }
          if (next <= 0) fx.pops.delete(key); else fx.pops.set(key, next);
        });
        sparks.clear();
        // line flashes
        for (let i = fx.flashes.length - 1; i >= 0; i -= 1) {
          const f = fx.flashes[i];
          f.t -= dt;
          if (f.t <= 0) { fx.flashes.splice(i, 1); continue; }
          const p = propsRef.current;
          const a = (f.t / 420) * 0.45;
          if (f.kind === 'row') sparks.rect(PAD + HINT, PAD + HINT + f.index * cell, cell * p.size, cell).fill({ color: 0xfff7c2, alpha: a });
          else sparks.rect(PAD + HINT + f.index * cell, PAD + HINT, cell, cell * p.size).fill({ color: 0xfff7c2, alpha: a });
        }
        for (let i = fx.particles.length - 1; i >= 0; i -= 1) {
          const q = fx.particles[i];
          q.x += q.vx * step; q.y += q.vy * step; q.vy += 0.12 * step; q.life -= step;
          if (q.life <= 0) { fx.particles.splice(i, 1); continue; }
          sparks.circle(q.x, q.y, q.size).fill({ color: q.color, alpha: Math.max(0, q.life / q.max) });
        }
      });
    };
    void init();
    const ro = new ResizeObserver(() => redraw());
    ro.observe(wrap);
    return () => {
      alive = false;
      ro.disconnect();
      toneRef.current?.close();
      try { app.destroy(true, { children: true }); } catch { /* not initialised yet */ }
    };
  }, []);

  // redraw and fire the feedback for what changed since the last render
  useEffect(() => {
    const p = props;
    const prev = prevRef.current;
    prevRef.current = { marks: p.marks.map((row) => [...row]), rowStatus: [...p.rowStatus], colStatus: [...p.colStatus], error: p.error, complete: p.complete };
    redrawRef.current();
    const fx = fxRef.current;
    const burst = burstRef.current;
    if (!prev || !fx || prev.marks.length !== p.marks.length) return;
    const tone = (f: number, d: number, v = 0.035, delay = 0) => {
      if (p.muted) return;
      if (delay > 0) window.setTimeout(() => toneRef.current?.play(f, d, v), delay);
      else toneRef.current?.play(f, d, v);
    };
    const wrap = wrapRef.current;
    const width = Math.max(240, Math.min(wrap?.clientWidth || 320, 420));
    const cell = Math.floor((width - HINT - PAD * 2) / p.size);
    const centre = (r: number, c: number) => ({ x: PAD + HINT + c * cell + cell / 2, y: PAD + HINT + r * cell + cell / 2 });
    for (let r = 0; r < p.size; r += 1) {
      for (let c = 0; c < p.size; c += 1) {
        const before = prev.marks[r]?.[c];
        const now = p.marks[r]?.[c];
        if (before === now) continue;
        const { x, y } = centre(r, c);
        if (now === 'tent') {
          fx.pops.set(`${r}:${c}`, 220);
          burst(x, y, 10, [0x4ade80, 0x16a34a, 0xfacc15]);
          tone(523, 0.07); tone(784, 0.09, 0.03, 60);
          hapticsRef.current?.fire('place');
        } else if (now === 'grass') {
          burst(x, y, 5, [0xbbf7d0, 0x86efac], 1.4);
          tone(392, 0.04, 0.025);
          hapticsRef.current?.fire('tap');
        } else {
          tone(294, 0.04, 0.02);
        }
      }
    }
    p.rowStatus.forEach((s, i) => { if (s === 'satisfied' && prev.rowStatus[i] !== 'satisfied') { fx.flashes.push({ kind: 'row', index: i, t: 420 }); tone(659 + i * 20, 0.08, 0.03, 40); } });
    p.colStatus.forEach((s, i) => { if (s === 'satisfied' && prev.colStatus[i] !== 'satisfied') { fx.flashes.push({ kind: 'col', index: i, t: 420 }); tone(698 + i * 20, 0.08, 0.03, 40); } });
    if (p.error && !prev.error) {
      fx.hitstop.trigger(70);
      fx.shake.kick(5, 150);
      tone(160, 0.14, 0.05); tone(120, 0.12, 0.04, 70);
      hapticsRef.current?.fire('fail');
    }
    if (p.complete && !prev.complete) {
      fx.hitstop.trigger(90);
      fx.shake.kick(8, 220);
      [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.16, 0.04, 90 + i * 90));
      hapticsRef.current?.fire('win');
      for (let r = 0; r < p.size; r += 1)
        for (let c = 0; c < p.size; c += 1)
          if (p.marks[r]?.[c] === 'tent') { const { x, y } = centre(r, c); burst(x, y, 14, [0xfacc15, 0xf97316, 0x4ade80, 0xffffff], 3.2); }
    }
  });

  // data-juice="off": this board shakes and freezes itself, so the shared default juice (juice-auto.ts) stays out
  return <div ref={wrapRef} className="w-full" role="img" aria-label={props.ariaLabel} data-juice="off" />;
}
