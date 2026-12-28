import React, { useEffect, useRef } from 'react';
import { Application, Container, Graphics, Text, TextStyle } from 'pixi.js';
import {
  BOARD_H, BOARD_W, alive, idx, maxHp, part, type Battle, type BattleEvent, type Mech, type PartKey,
} from '../../lib/games/scrap-knights';
import { createHitstop, createShake } from '../../lib/games/juice';

// ─── 고철 기사단 board on Pixi ─────────────────────────────────────────────
// Draws the harbour yard (asphalt, stacked shipping containers as walls, scrap piles as rubble) and every mech built
// from its five parts, so a swapped arm or broken leg shows on the board. Mechs glide to their cells; shots, hits,
// broken parts and wrecks play as tracers, sparks, floating numbers, a shake and a short freeze. Rules stay in
// lib/games/scrap-knights.ts; this only draws and turns a tap into a cell.

export interface ScrapKnightsBoardProps {
  battle: Battle;
  selectedId: string | null;
  reach: ReadonlySet<number>;
  targets: ReadonlySet<string>;
  /** cells the picked weapon can hit from where the mech stands (its dead zone stays dark) */
  rangeCells: ReadonlySet<number>;
  /** an idle enemy's 5-cell lookout, shown when it is inspected */
  watchCells: ReadonlySet<number>;
  focusCell: number;
  reducedMotion: boolean;
  ariaLabel: string;
  onTap: (x: number, y: number) => void;
  /** the parent hands the board each batch of events to animate */
  fxRef: React.MutableRefObject<((events: BattleEvent[]) => void) | null>;
}

const C = {
  ground: 0x23272e,
  groundAlt: 0x272c34,
  line: 0x343a44,
  paint: 0xc9a227,
  rubble: [0x5b4f45, 0x6e6259, 0x4a423b],
  boxes: [0xa8432d, 0x2f7f86, 0xc08a2b, 0x3f7d4f],
  player: 0xe8743b,
  playerDark: 0xb4552a,
  enemy: 0x7d8ea6,
  enemyDark: 0x56637a,
  boss: 0x9b6bd1,
  visorP: 0xfff3d6,
  visorE: 0xffd23f,
  broken: 0x3b3b3e,
  reach: 0x38bdf8,
  target: 0xef4444,
  select: 0xfde68a,
  focus: 0x60a5fa,
};

interface Spark { x: number; y: number; vx: number; vy: number; life: number; max: number; color: number; size: number }
interface Tracer { kind: string; x0: number; y0: number; x1: number; y1: number; t: number; max: number }
interface Pop { text: Text; x: number; y: number; t: number }

function hash(n: number): number {
  let h = n * 2654435761;
  h ^= h >>> 15;
  return Math.abs(h);
}

export default function ScrapKnightsBoard(props: ScrapKnightsBoardProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const redrawTiles = useRef<() => void>(() => {});

  useEffect(() => {
    let alive_ = true;
    const wrap = wrapRef.current;
    if (!wrap) return;
    const app = new Application();
    const reduced = () => propsRef.current.reducedMotion;
    const shake = createShake({ reducedMotion: reduced });
    const hitstop = createHitstop({ reducedMotion: reduced });
    const root = new Container();
    const tiles = new Graphics();
    const overlay = new Graphics();
    const mechLayer = new Graphics();
    const labelLayer = new Container();
    const fxLayer = new Graphics();
    const popLayer = new Container();
    let cell = 48;
    const shown = new Map<string, { x: number; y: number }>();
    const flash = new Map<string, number>();
    const sparks: Spark[] = [];
    const tracers: Tracer[] = [];
    const pops: Pop[] = [];
    const alertMarks = new Map<string, Text>();
    const callSigns = new Map<string, Text>();

    const layout = () => {
      const w = Math.max(252, Math.min(wrap.clientWidth || 340, 440));
      // leave room under the board for the command bar on short phone screens
      const byHeight = ((window.innerHeight || 760) - 300) / BOARD_H;
      cell = Math.max(36, Math.floor(Math.min(w / BOARD_W, byHeight)));
      app.renderer.resize(cell * BOARD_W, cell * BOARD_H);
    };
    const center = (x: number, y: number) => ({ cx: x * cell + cell / 2, cy: y * cell + cell / 2 });

    const drawTiles = () => {
      if (!alive_ || !app.renderer) return;
      layout();
      const b = propsRef.current.battle;
      tiles.clear();
      for (let y = 0; y < BOARD_H; y += 1) {
        for (let x = 0; x < BOARD_W; x += 1) {
          const t = b.tiles[idx(x, y)];
          const px = x * cell, py = y * cell;
          tiles.rect(px, py, cell, cell).fill({ color: (x + y) % 2 ? C.ground : C.groundAlt });
          tiles.rect(px, py, cell, cell).stroke({ color: C.line, width: 1 });
          if (t === 'wall') {
            // a short stack of shipping containers, ribbed
            const col = C.boxes[hash(idx(x, y) + b.seed) % C.boxes.length];
            const m = cell * 0.06;
            tiles.roundRect(px + m, py + cell * 0.18, cell - m * 2, cell * 0.74, 3).fill({ color: col });
            tiles.rect(px + m, py + cell * 0.18, cell - m * 2, cell * 0.12).fill({ color: 0x000000, alpha: 0.18 });
            for (let i = 1; i < 6; i += 1) {
              const rx = px + m + ((cell - m * 2) * i) / 6;
              tiles.moveTo(rx, py + cell * 0.32).lineTo(rx, py + cell * 0.88).stroke({ color: 0x000000, alpha: 0.22, width: 1.5 });
            }
            tiles.roundRect(px + m, py + cell * 0.18, cell - m * 2, cell * 0.74, 3).stroke({ color: 0x000000, alpha: 0.35, width: 1.5 });
          } else if (t === 'rubble') {
            const h = hash(idx(x, y) * 7 + b.seed);
            for (let i = 0; i < 5; i += 1) {
              const hx = px + cell * (0.2 + ((h >> (i * 3)) % 7) / 10);
              const hy = py + cell * (0.3 + ((h >> (i * 4 + 1)) % 6) / 10);
              const r = cell * (0.07 + ((h >> i) % 3) * 0.03);
              tiles.poly([hx - r, hy + r * 0.6, hx - r * 0.2, hy - r, hx + r, hy - r * 0.2, hx + r * 0.6, hy + r]).fill({ color: C.rubble[(h + i) % 3] });
            }
          } else if ((x === 0 || x === BOARD_W - 1) && y % 2 === 0) {
            // yard paint along the edges
            tiles.rect(px + cell * 0.42, py + cell * 0.1, cell * 0.16, cell * 0.8).fill({ color: C.paint, alpha: 0.25 });
          }
        }
      }
    };
    redrawTiles.current = drawTiles;

    const drawMech = (g: Graphics, m: Mech, cx: number, cy: number) => {
      const s = cell / 48;
      const body = m.side === 'player' ? C.player : m.boss ? C.boss : C.enemy;
      const dark = m.side === 'player' ? C.playerDark : C.enemyDark;
      const visor = m.side === 'player' ? C.visorP : C.visorE;
      const hot = (k: PartKey) => (flash.get(`${m.id}:${k}`) ?? 0) > 0;
      const col = (k: PartKey, base: number) => (m.parts[k].hp <= 0 ? C.broken : hot(k) ? 0xffffff : base);
      const scale = m.boss ? 1.12 : 1;
      const S = (v: number) => v * s * scale;
      const acted = m.side === 'player' && m.acted;
      const a = acted ? 0.55 : 1;
      // shadow; enemies stand on a red ring so they never read as scenery
      g.ellipse(cx, cy + S(17), S(15), S(4)).fill({ color: 0x000000, alpha: 0.35 });
      if (m.side === 'enemy') g.ellipse(cx, cy + S(17), S(17), S(5)).stroke({ color: 0xef4444, width: Math.max(1.5, S(2)), alpha: 0.9 });
      // legs: hover pad, tank treads or two legs
      const legs = part(m.parts.legs.id);
      const lc = col('legs', dark);
      if (legs.trait === 'hover') {
        g.ellipse(cx, cy + S(12), S(13), S(5)).fill({ color: lc, alpha: a });
        if (m.parts.legs.hp > 0) g.ellipse(cx, cy + S(15), S(9), S(2)).fill({ color: 0x7dd3fc, alpha: 0.6 * a });
      } else if ((legs.capacity ?? 0) >= 14) {
        g.roundRect(cx - S(15), cy + S(6), S(10), S(12), S(3)).fill({ color: lc, alpha: a });
        g.roundRect(cx + S(5), cy + S(6), S(10), S(12), S(3)).fill({ color: lc, alpha: a });
      } else {
        g.roundRect(cx - S(9), cy + S(5), S(6), S(13), S(2)).fill({ color: lc, alpha: a });
        g.roundRect(cx + S(3), cy + S(5), S(6), S(13), S(2)).fill({ color: lc, alpha: a });
        g.rect(cx - S(11), cy + S(16), S(9), S(3)).fill({ color: lc, alpha: a });
        g.rect(cx + S(2), cy + S(16), S(9), S(3)).fill({ color: lc, alpha: a });
      }
      // arms with their weapon's silhouette
      for (const [k, dir] of [['armL', -1], ['armR', 1]] as const) {
        const w = part(m.parts[k].id).weapon;
        const c = col(k, dark);
        const ax = cx + dir * S(14);
        g.roundRect(ax - S(3.5), cy - S(6), S(7), S(14), S(2)).fill({ color: c, alpha: a });
        if (!w) continue;
        if (w.kind === 'rivet') g.rect(ax - S(1.5), cy - S(18), S(3), S(13)).fill({ color: c, alpha: a });
        else if (w.kind === 'scatter') g.roundRect(ax - S(4.5), cy - S(12), S(9), S(7), S(2)).fill({ color: c, alpha: a });
        else if (w.kind === 'hammer') g.roundRect(ax - S(5.5), cy + S(6), S(11), S(8), S(2)).fill({ color: c, alpha: a });
        else g.roundRect(ax - S(3), cy - S(17), S(6), S(10), S(3)).fill({ color: c, alpha: a });
        if (m.parts[k].hp <= 0) g.moveTo(ax - S(4), cy - S(2)).lineTo(ax + S(4), cy + S(4)).stroke({ color: 0xf59e0b, width: Math.max(1, S(1.5)) });
      }
      // core with a tier stripe
      const core = part(m.parts.core.id);
      g.roundRect(cx - S(10), cy - S(8), S(20), S(16), S(4)).fill({ color: col('core', body), alpha: a });
      for (let i = 0; i < core.tier; i += 1) g.rect(cx - S(8) + i * S(4.2), cy + S(4), S(3), S(2)).fill({ color: 0x000000, alpha: 0.3 * a });
      if (core.armor) g.roundRect(cx - S(10), cy - S(8), S(20), S(16), S(4)).stroke({ color: 0xe5e7eb, alpha: 0.6 * a, width: Math.max(1, S(1.2)) });
      // head: visor slit, antenna for a scoped head
      const head = part(m.parts.head.id);
      const hc = col('head', body);
      g.roundRect(cx - S(6), cy - S(17), S(12), S(9), S(3)).fill({ color: hc, alpha: a });
      if (m.parts.head.hp > 0) g.rect(cx - S(4), cy - S(14), S(8), S(2.4)).fill({ color: visor, alpha: a });
      if (head.scope && m.parts.head.hp > 0) g.moveTo(cx + S(4), cy - S(17)).lineTo(cx + S(7), cy - S(23)).stroke({ color: hc, width: Math.max(1, S(1.4)), alpha: a });
      // five pips under the mech: head, core, left arm, right arm, legs (the core pip is wider)
      const keys: PartKey[] = ['head', 'core', 'armL', 'armR', 'legs'];
      let px = cx - S(14);
      for (const k of keys) {
        const w = k === 'core' ? S(8) : S(4.2);
        const f = Math.max(0, m.parts[k].hp / maxHp(m, k));
        const colr = m.parts[k].hp <= 0 ? 0x52525b : f > 0.5 ? 0x4ade80 : f > 0.25 ? 0xfacc15 : 0xef4444;
        g.rect(px, cy + S(20), w, S(3.4)).fill({ color: colr });
        px += w + S(1.4);
      }
    };

    const play = (events: BattleEvent[]) => {
      const b = propsRef.current.battle;
      const find = (id: string) => b.mechs.find((m) => m.id === id);
      for (const e of events) {
        if (e.type === 'shot') {
          const a = center(...e.from), z = center(...e.to);
          tracers.push({ kind: e.kind, x0: a.cx, y0: a.cy, x1: z.cx, y1: z.cy, t: 0, max: e.kind === 'mortar' ? 26 : 14 });
        } else if (e.type === 'hit') {
          flash.set(`${e.id}:${e.part}`, 12);
          const m = find(e.id);
          const pos = m ? shown.get(m.id) ?? { x: m.x, y: m.y } : null;
          if (!pos) continue;
          const { cx, cy } = center(pos.x, pos.y);
          burst(cx, cy, e.broke ? 18 : 7, e.broke ? [0xf59e0b, 0xfde68a, 0xef4444] : [0xfde68a, 0xffffff], e.broke ? 3.4 : 2);
          popText(`-${e.dmg}`, cx + (Math.random() - 0.5) * cell * 0.4, cy - cell * 0.3, e.part === 'core' ? '#fca5a5' : '#fde68a');
          if (e.broke) { shake.kick(5); hitstop.trigger(60); }
        } else if (e.type === 'down') {
          const m = find(e.id);
          if (!m) continue;
          const { cx, cy } = center(m.x, m.y);
          burst(cx, cy, 30, [0xf97316, 0xfacc15, 0x9ca3af, 0x111827], 4.2);
          shake.kick(9);
          hitstop.trigger(110);
        } else if (e.type === 'push') {
          if (e.crash) { shake.kick(4); const { cx, cy } = center(...e.from); burst(cx, cy, 10, [0xd1d5db, 0x9ca3af], 2.5); }
        } else if (e.type === 'repair') {
          const m = find(e.id);
          if (m) { const { cx, cy } = center(m.x, m.y); popText('+1', cx, cy - cell * 0.35, '#86efac'); }
        }
      }
    };
    props.fxRef.current = play;

    const burst = (x: number, y: number, n: number, colors: number[], speed: number) => {
      if (reduced()) return;
      for (let i = 0; i < n; i += 1) {
        const ang = Math.random() * Math.PI * 2;
        const v = speed * (0.4 + Math.random());
        sparks.push({ x, y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - 1, life: 28, max: 28, color: colors[i % colors.length], size: 1.5 + Math.random() * 2.5 });
      }
      if (sparks.length > 260) sparks.splice(0, sparks.length - 260);
    };
    const popText = (text: string, x: number, y: number, fill: string) => {
      const t = new Text({ text, style: new TextStyle({ fontFamily: 'Inter, system-ui, sans-serif', fontSize: Math.max(13, cell * 0.32), fontWeight: '900', fill, stroke: { color: '#111827', width: 3 } }) });
      t.anchor.set(0.5);
      t.position.set(x, y);
      popLayer.addChild(t);
      pops.push({ text: t, x, y, t: 0 });
    };

    const frame = () => {
      if (!alive_) return;
      const p = propsRef.current;
      const b = p.battle;
      const dt = app.ticker.deltaMS;
      const frozen = hitstop.consume(dt) === 0;
      // glide shown positions toward the real ones
      for (const m of b.mechs) {
        const cur = shown.get(m.id);
        if (!cur || p.reducedMotion) shown.set(m.id, { x: m.x, y: m.y });
        else if (!frozen) { cur.x += (m.x - cur.x) * 0.25; cur.y += (m.y - cur.y) * 0.25; }
      }
      overlay.clear();
      for (const k of p.reach) {
        const x = k % BOARD_W, y = Math.floor(k / BOARD_W);
        overlay.roundRect(x * cell + 3, y * cell + 3, cell - 6, cell - 6, 6).fill({ color: C.reach, alpha: 0.22 }).stroke({ color: C.reach, alpha: 0.55, width: 1.5 });
      }
      for (const k of p.watchCells) {
        const x = k % BOARD_W, y = Math.floor(k / BOARD_W);
        overlay.rect(x * cell + 1, y * cell + 1, cell - 2, cell - 2).fill({ color: 0xfacc15, alpha: 0.12 });
      }
      for (const k of p.rangeCells) {
        const x = k % BOARD_W, y = Math.floor(k / BOARD_W);
        overlay.rect(x * cell + 1, y * cell + 1, cell - 2, cell - 2).fill({ color: C.target, alpha: 0.2 });
      }
      if (p.focusCell >= 0) {
        const x = p.focusCell % BOARD_W, y = Math.floor(p.focusCell / BOARD_W);
        overlay.roundRect(x * cell + 1, y * cell + 1, cell - 2, cell - 2, 6).stroke({ color: C.focus, width: 3 });
      }
      mechLayer.clear();
      const live = new Set<string>();
      for (const m of b.mechs) {
        if (!alive(m)) continue;
        live.add(m.id);
        const pos = shown.get(m.id)!;
        const { cx, cy } = center(pos.x, pos.y);
        if (m.id === p.selectedId) mechLayer.circle(cx, cy, cell * 0.47).stroke({ color: C.select, width: 3 });
        if (p.targets.has(m.id)) {
          const pulse = 0.6 + 0.4 * Math.sin(performance.now() / 160);
          mechLayer.circle(cx, cy, cell * 0.46).stroke({ color: C.target, width: 3, alpha: pulse });
        }
        drawMech(mechLayer, m, cx, cy);
        // "!" over an enemy that has spotted us
        if (m.side === 'enemy') {
          let mark = alertMarks.get(m.id);
          if (!mark) {
            mark = new Text({ text: '!', style: new TextStyle({ fontFamily: 'Inter, system-ui, sans-serif', fontSize: Math.max(14, cell * 0.36), fontWeight: '900', fill: '#facc15', stroke: { color: '#111827', width: 3 } }) });
            mark.anchor.set(0.5);
            labelLayer.addChild(mark);
            alertMarks.set(m.id, mark);
          }
          mark.visible = !!m.alert;
          mark.position.set(cx + cell * 0.36, cy - cell * 0.36);
          let tag = callSigns.get(m.id);
          if (!tag) {
            tag = new Text({ text: m.name, style: new TextStyle({ fontFamily: 'Inter, system-ui, sans-serif', fontSize: Math.max(11, cell * 0.24), fontWeight: '900', fill: '#fecaca', stroke: { color: '#111827', width: 3 } }) });
            tag.anchor.set(0.5);
            labelLayer.addChild(tag);
            callSigns.set(m.id, tag);
          }
          if (tag.text !== m.name) tag.text = m.name;
          tag.visible = true;
          tag.position.set(cx - cell * 0.38, cy - cell * 0.36);
        }
      }
      for (const [id, mark] of alertMarks) if (!live.has(id)) mark.visible = false;
      for (const [id, tag] of callSigns) if (!live.has(id)) tag.visible = false;
      for (const [k, v] of flash) { if (v <= 1) flash.delete(k); else if (!frozen) flash.set(k, v - 1); }
      // tracers
      fxLayer.clear();
      for (let i = tracers.length - 1; i >= 0; i -= 1) {
        const tr = tracers[i];
        if (!frozen) tr.t += 1;
        const f = tr.t / tr.max;
        if (f >= 1) { tracers.splice(i, 1); continue; }
        if (tr.kind === 'mortar') {
          const steps = 10;
          for (let j = 0; j <= steps; j += 1) {
            const u = j / steps;
            if (u > f) break;
            const x = tr.x0 + (tr.x1 - tr.x0) * u;
            const y = tr.y0 + (tr.y1 - tr.y0) * u - Math.sin(u * Math.PI) * cell * 1.6;
            fxLayer.circle(x, y, 2.4).fill({ color: 0xfdba74, alpha: 1 - f * 0.6 });
          }
        } else if (tr.kind === 'hammer') {
          fxLayer.circle(tr.x1, tr.y1, cell * 0.2 + f * cell * 0.4).stroke({ color: 0xfde68a, width: 3, alpha: 1 - f });
        } else {
          const spread = tr.kind === 'scatter' ? [-0.25, 0, 0.25] : [0];
          for (const sp of spread) {
            const nx = -(tr.y1 - tr.y0), ny = tr.x1 - tr.x0;
            const len = Math.hypot(nx, ny) || 1;
            fxLayer.moveTo(tr.x0, tr.y0).lineTo(tr.x1 + (nx / len) * sp * cell, tr.y1 + (ny / len) * sp * cell).stroke({ color: tr.kind === 'rivet' ? 0xfef08a : 0xfdba74, width: tr.kind === 'rivet' ? 2.5 : 1.8, alpha: 1 - f });
          }
        }
      }
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const sp = sparks[i];
        if (!frozen) { sp.x += sp.vx; sp.y += sp.vy; sp.vy += 0.12; sp.life -= 1; }
        if (sp.life <= 0) { sparks.splice(i, 1); continue; }
        fxLayer.circle(sp.x, sp.y, sp.size * (sp.life / sp.max)).fill({ color: sp.color, alpha: sp.life / sp.max });
      }
      for (let i = pops.length - 1; i >= 0; i -= 1) {
        const pp = pops[i];
        pp.t += 1;
        pp.text.position.set(pp.x, pp.y - pp.t * 0.7);
        pp.text.alpha = Math.max(0, 1 - pp.t / 45);
        if (pp.t > 45) { popLayer.removeChild(pp.text); pp.text.destroy(); pops.splice(i, 1); }
      }
      const off = shake.sample(dt);
      root.position.set(off.x, off.y);
    };

    const init = async () => {
      await app.init({ width: 336, height: 432, resolution: Math.min(window.devicePixelRatio || 1, 2), autoDensity: true, antialias: true, backgroundAlpha: 0 });
      if (!alive_) { app.destroy(true); return; }
      wrap.appendChild(app.canvas);
      app.canvas.style.touchAction = 'none';
      app.canvas.style.display = 'block';
      app.canvas.style.margin = '0 auto';
      app.canvas.style.borderRadius = '14px';
      root.addChild(tiles, overlay, mechLayer, labelLayer, fxLayer, popLayer);
      app.stage.addChild(root);
      drawTiles();
      app.ticker.add(frame);
      app.canvas.addEventListener('pointerdown', (ev) => {
        const r = app.canvas.getBoundingClientRect();
        const x = Math.floor(((ev.clientX - r.left) / r.width) * BOARD_W);
        const y = Math.floor(((ev.clientY - r.top) / r.height) * BOARD_H);
        if (x >= 0 && y >= 0 && x < BOARD_W && y < BOARD_H) propsRef.current.onTap(x, y);
      });
    };
    void init();
    const ro = new ResizeObserver(() => drawTiles());
    ro.observe(wrap);
    return () => {
      alive_ = false;
      ro.disconnect();
      props.fxRef.current = null;
      try { app.destroy(true, { children: true }); } catch { /* not initialised yet */ }
    };
  }, []);

  // tiles change only when a wreck turns into scrap or a new battle starts
  const tileKey = props.battle.tiles.join('') + props.battle.seed + props.battle.stage;
  useEffect(() => { redrawTiles.current(); }, [tileKey]);

  return <div ref={wrapRef} role="img" aria-label={props.ariaLabel} className="w-full select-none" />;
}
