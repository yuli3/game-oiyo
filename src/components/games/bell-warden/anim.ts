// Key poses in radians. Bones hang along -y and the right side is -x; joints that are missing fall back to rest.
import { MOVES, type Family, type Swing } from '../../../lib/games/bell-warden/weapons';
import type { Boss, Foe, Player } from '../../../lib/games/bell-warden/sim';
import type { Rig } from './model';

type V3 = [number, number, number];
export type Pose = Record<string, V3>;
/** pose, how fast the body gets there, extra turn of the whole body */
export type Shot = [Pose, number, number?];
const Z: V3 = [0, 0, 0];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const S = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t));
const O = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : 1 - (1 - t) ** 3);
const I = (t: number) => t * t;
export const mixPose = (A: Pose, B: Pose, t: number): Pose => {
  const o: Pose = {};
  for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) { const a = A[k] ?? Z, b = B[k] ?? Z; o[k] = [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
  return o;
};
const add = (A: Pose, B: Pose): Pose => { const o = { ...A }; for (const k in B) { const a = o[k] ?? Z, b = B[k]; o[k] = [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; } return o; };
type Key = [number, Pose, ((t: number) => number)?];
const seq = (t: number, ks: Key[]): Pose => {
  for (let i = 0; i < ks.length - 1; i += 1) if (t < ks[i + 1][0]) return mixPose(ks[i][1], ks[i + 1][1], (ks[i + 1][2] ?? S)((t - ks[i][0]) / (ks[i + 1][0] - ks[i][0])));
  return ks[ks.length - 1][1];
};

// ── the bell-keeper ──
const K: Pose = { chest: [0.12, -0.18, 0], head: [-0.05, 0.16, 0], uR: [-0.25, -0.1, -0.32], fR: [-0.75, 0, 0], hR: [0.55, 0, 0], uL: [-0.55, 0.1, 0.3], fL: [-0.95, 0, 0], hL: [1.45, 0, 0], tL: [-0.22, 0, 0.08], sL: [0.32, 0, 0], tR: [0.12, 0, -0.1], sR: [0.3, 0, 0], hips: [0, 0.12, 0], pos: [0, -0.045, 0] };
const kn = (o: Pose): Pose => ({ ...K, ...o });
const SWING: Record<Swing, [Pose, Pose]> = {
  right: [kn({ hips: [0, -0.5, 0], chest: [0.1, -0.75, 0], head: [0, 0.8, 0], uR: [-1.35, -1.05, -0.5], fR: [-0.7, 0, 0], hR: [0.9, 0, 0], tL: [-0.5, 0, 0.1], sL: [0.5, 0, 0], tR: [0.35, 0, -0.1], sR: [0.25, 0, 0], pos: [0, -0.08, 0] }),
    kn({ hips: [0, 0.35, 0], chest: [0.3, 0.75, 0], head: [-0.1, -0.6, 0], uR: [-1.25, 1, 0.1], fR: [-0.12, 0, 0], hR: [1.45, 0, 0], uL: [0.3, 0.2, 0.75], tL: [-0.75, 0, 0.05], sL: [0.75, 0, 0], tR: [0.55, 0, -0.05], sR: [0.2, 0, 0], pos: [0, -0.16, 0.1] })],
  left: [kn({ hips: [0, 0.45, 0], chest: [0.15, 0.85, 0], head: [0, -0.8, 0], uR: [-1.5, 1.25, 0.2], fR: [-0.9, 0, 0], hR: [1, 0, 0], tL: [-0.5, 0, 0.05], sL: [0.6, 0, 0], tR: [0.4, 0, -0.05], pos: [0, -0.1, 0] }),
    kn({ hips: [0, -0.35, 0], chest: [0.22, -0.7, -0.1], head: [-0.1, 0.6, 0], uR: [-1.2, -1.25, -0.4], fR: [-0.1, 0, 0], hR: [1.4, 0, 0], uL: [-0.9, 0.3, 0.5], tL: [0.4, 0, 0.05], sL: [0.2, 0, 0], tR: [-0.75, 0, -0.05], sR: [0.75, 0, 0], pos: [0, -0.14, 0.1] })],
  over: [kn({ hips: [0, 0, 0], chest: [-0.4, -0.1, 0], head: [0.3, 0.1, 0], uR: [-2.75, 0, -0.25], fR: [-0.8, 0, 0], hR: [0.5, 0, 0], uL: [-2, 0.2, 0.3], fL: [-0.5, 0, 0], tL: [-0.6, 0, 0.05], sL: [0.7, 0, 0], tR: [0.3, 0, -0.05], pos: [0, 0.02, 0] }),
    kn({ hips: [0.25, 0, 0], chest: [0.6, 0.1, 0], head: [-0.35, -0.1, 0], uR: [-0.95, 0.25, -0.05], fR: [-0.1, 0, 0], hR: [1.35, 0, 0], uL: [0.5, 0, 0.7], tL: [-1.15, 0, 0.1], sL: [1.2, 0, 0], tR: [0.75, 0, -0.1], sR: [0.5, 0, 0], pos: [0, -0.32, 0.15] })],
  thrust: [kn({ hips: [0, -0.4, 0], chest: [0.05, -0.65, 0], head: [0, 0.85, 0], uR: [0.55, -0.1, -0.35], fR: [-1.75, 0, 0], hR: [1.05, 0.5, 0], uL: [-0.9, 0.1, 0.35], tL: [-0.45, 0, 0.1], sL: [0.6, 0, 0], tR: [0.35, 0, -0.1], sR: [0.5, 0, 0], pos: [0, -0.14, -0.08] }),
    kn({ hips: [0.12, 0.25, 0], chest: [0.32, 0.5, 0], head: [-0.25, -0.5, 0], uR: [-1.5, -0.3, -0.02], fR: [-0.05, 0, 0], hR: [1.42, 0, 0], uL: [0.55, 0, 0.6], tL: [-1.1, 0, 0.05], sL: [0.95, 0, 0], tR: [0.75, 0, -0.05], sR: [0.2, 0, 0], pos: [0, -0.26, 0.2] })],
  spin: [kn({ hips: [0.05, -0.5, 0], chest: [0.2, -0.7, 0], head: [0, 0.7, 0], uR: [-1.3, -1.05, -0.5], fR: [-0.4, 0, 0], hR: [1.2, 0, 0], tL: [-0.7, 0, 0.12], sL: [0.95, 0, 0], tR: [0.2, 0, -0.12], sR: [0.8, 0, 0], pos: [0, -0.24, 0] }),
    kn({ hips: [0.08, 0, 0], chest: [0.25, 0.35, 0], head: [-0.1, -0.2, 0], uR: [-1.35, -0.5, -0.75], fR: [-0.05, 0, 0], hR: [1.42, 0, 0], uL: [-1.2, 0.4, 0.9], fL: [-0.4, 0, 0], tL: [-0.55, 0, 0.2], sL: [0.7, 0, 0], tR: [0.4, 0, -0.2], sR: [0.55, 0, 0], pos: [0, -0.2, 0] })],
  rise: [kn({ hips: [0.3, -0.3, 0], chest: [0.5, -0.4, 0], head: [-0.5, 0.5, 0], uR: [0.35, -0.3, -0.3], fR: [-0.35, 0, 0], hR: [0.95, 0, 0], tL: [-0.95, 0, 0.1], sL: [1.2, 0, 0], tR: [0.1, 0, -0.1], sR: [1, 0, 0], pos: [0, -0.34, 0] }),
    kn({ hips: [-0.05, 0.2, 0], chest: [-0.25, 0.4, 0], head: [0.05, -0.3, 0], uR: [-2.3, 0.25, -0.15], fR: [-0.15, 0, 0], hR: [1.25, 0, 0], uL: [0.4, 0, 0.7], tL: [-0.35, 0, 0.05], sL: [0.3, 0, 0], tR: [0.45, 0, -0.05], sR: [0.15, 0, 0], pos: [0, 0.03, 0.1] })],
};
const runPose = (w: number, lean = 0): Pose => { const s = Math.sin(w), c = Math.cos(w); return kn({ hips: [0.16 + lean, s * 0.14, 0], chest: [0.24, -s * 0.2, 0], head: [-0.22 - lean, s * 0.08, 0], tL: [-0.18 - s * 0.78, 0, 0.05], sL: [0.35 + Math.max(0, c) * 1.05, 0, 0], tR: [-0.18 + s * 0.78, 0, -0.05], sR: [0.35 + Math.max(0, -c) * 1.05, 0, 0], uR: [0.15 - s * 0.35, 0, -0.35], fR: [-0.85, 0, 0], hR: [0.2, 0, 0], uL: [-0.75 + s * 0.15, 0.1, 0.3], fL: [-0.85, 0, 0], hL: [1.4 + s * 0.12, 0, 0], pos: [0, -0.06 + Math.abs(c) * 0.05, 0] }); };
const ROLL = kn({ hips: [0.75, 0, 0], chest: [0.35, 0, 0], head: [-0.7, 0, 0], uR: [0.9, 0, -0.5], fR: [-0.3, 0, 0], hR: [1.1, 0, 0], uL: [0.2, 0, 0.5], fL: [-0.6, 0, 0], hL: [0.6, 0, 0], tL: [-1.35, 0, 0.1], sL: [1.3, 0, 0], tR: [0.55, 0, -0.1], sR: [0.9, 0, 0], pos: [0, -0.38, 0] });
const FLINCH = kn({ chest: [-0.4, 0.35, 0], head: [-0.35, 0, 0], uR: [0.3, 0, -0.8], uL: [0.2, 0, 0.8], tL: [0.3, 0, 0.1], tR: [-0.4, 0, -0.1], pos: [0, -0.08, -0.05] });
const HOLDUP = kn({ chest: [-0.25, 0.3, 0], head: [-0.4, 0, 0], uL: [-2.95, 0, 0.15], fL: [-0.15, 0, 0], hL: [3, 0, 0], uR: [0.35, 0, -0.7], tL: [-0.3, 0, 0.1], tR: [0.35, 0, -0.12], pos: [0, 0, 0] });
const KNEEL = kn({ hips: [0.1, 0, 0], chest: [0.5, 0, 0], head: [0.5, 0, 0], uR: [-0.2, 0, -0.2], fR: [-0.2, 0, 0], uL: [-0.2, 0, 0.3], fL: [-0.2, 0, 0], hL: [0.4, 0, 0], tL: [-1.45, 0, 0.1], sL: [2.4, 0, 0], tR: [-0.1, 0, -0.1], sR: [1.6, 0, 0], pos: [0, -0.5, 0] });
const FALLEN = kn({ hips: [1.45, 0.2, 0], chest: [0.15, 0, 0], head: [0.1, 0.6, 0], uR: [-2.4, 0, -0.4], fR: [-0.3, 0, 0], uL: [-1.6, 0, 0.6], fL: [-0.2, 0, 0], hL: [0.2, 0, 0], tL: [0, 0, 0.1], sL: [0.2, 0, 0], tR: [0.05, 0, -0.1], sR: [0.3, 0, 0], pos: [0, -0.84, 0.2] });
const spinOf = (sw: Swing, u: number) => (sw === 'spin' ? (u < 0 ? 0 : S(u) * Math.PI * 2) : 0);

export function knightPose(p: Player, t: number, run: { ph: number; k: number }, fam: Family, speed = 1): Shot {
  let P = add(K, { chest: [Math.sin(t * 1.9) * 0.02, 0, 0], uL: [Math.sin(t * 1.9) * 0.03, 0, 0] });
  if (fam === 'spear' || fam === 'scythe' || fam === 'great') P = add(P, { hR: [-0.35, 0, 0], uR: [0.1, 0, -0.08] });
  if (run.k > 0.02) P = mixPose(P, runPose(run.ph), run.k);
  if (p.st === 'atk') {
    const m = MOVES[fam], b = m[Math.min(p.c, m.length - 1)], [A, B] = SWING[b.sw], tt = p.t * speed;
    return [seq(tt, [[0, P], [b.hit * 0.55, A], [b.hit + 0.035, B, O], [b.t * 0.72, B], [b.t + 0.12, K]]), 60, spinOf(b.sw, (tt - b.hit * 0.45) / (b.t * 0.62))];
  }
  if (p.st === 'dash') return [ROLL, 34];
  if (p.st === 'hit') return [FLINCH, 30];
  if (p.st === 'flare') return [HOLDUP, 22];
  if (p.st === 'dead') return [seq(p.t, [[0, K], [0.5, KNEEL], [1.5, FALLEN]]), 40];
  return [P, 14];
}

// ── ash folk ──
const H: Pose = { hips: [0.25, 0, 0], chest: [0.25, 0, 0], head: [-0.35, 0, 0.15], uL: [-0.55, 0, 0.2], fL: [-0.8, 0, 0], uR: [-0.35, 0, -0.2], fR: [-0.6, 0, 0], tL: [-0.35, 0, 0.05], sL: [0.6, 0, 0], tR: [-0.1, 0, -0.05], sR: [0.45, 0, 0], pos: [0, -0.07, 0] };
export function foePose(h: Foe, t: number): Shot {
  const run = h.kind === 'runner', w = t * (h.mv || 2) * 2.6 + h.id, s = Math.sin(w), c = Math.cos(w), wob = Math.sin(t * 3 + h.id);
  let P = add(run ? { ...H, hips: [0.55, 0, 0], head: [-0.75, 0, 0.1], uL: [0.35, 0, 0.45], uR: [0.35, 0, -0.45], pos: [0, -0.16, 0] } : H, { tL: [-s * (run ? 0.85 : 0.6), 0, 0], tR: [s * (run ? 0.85 : 0.6), 0, 0], sL: [Math.max(0, c) * 0.7, 0, 0], sR: [Math.max(0, -c) * 0.7, 0, 0], chest: [0, s * 0.18, s * 0.08], head: [wob * 0.1, 0, Math.sin(t * 2.3 + h.id) * 0.2], uL: [s * 0.2, 0, 0], uR: [-s * 0.2, 0, 0], pos: [0, Math.abs(c) * 0.05, 0] });
  if (h.kind === 'snuffer') P = { ...P, uR: [-0.7, -0.1, -0.15], fR: [-0.9, 0, 0] };
  if (h.kind === 'caster') P = { ...P, hips: [0.1, 0, 0], uL: [-1 + wob * 0.1, -0.2, 0.3], fL: [-1, 0, 0], uR: [-1 - wob * 0.1, 0.2, -0.3], fR: [-1, 0, 0] };
  if (h.st === 'rise') return [mixPose({ ...H, hips: [1.3, 0, 0], chest: [0.6, 0, 0], head: [0.5, 0, 0], uL: [-2.4, 0, 0.4], uR: [-2.2, 0, -0.4], pos: [0, -1.25, 0] }, P, S(h.t / 0.9)), 60];
  if (h.st === 'snuff') return [{ ...H, hips: [0.3, 0, 0], chest: [0.3, 0.2, 0], head: [-0.3, -0.2, 0], uR: [-1.7, 0, -0.05], fR: [-0.25 + Math.sin(t * 9) * 0.05, 0, 0], uL: [-1.4, -0.3, 0.1], fL: [-0.6, 0, 0], tL: [-0.7, 0, 0.1], tR: [0.4, 0, -0.1] }, 12];
  if (h.st === 'wind') {
    if (h.kind === 'caster') return [{ ...H, hips: [-0.1, 0, 0], chest: [-0.3, 0, 0], head: [-0.25, 0, 0], uR: [-2.5, 0.45, -0.3], fR: [-0.5, 0, 0], uL: [-2.5, -0.45, 0.3], fL: [-0.5, 0, 0], pos: [0, 0.02, 0] }, 10];
    if (run) return [{ ...H, hips: [0.6, -0.2, 0], chest: [0.35, -0.2, 0], head: [-0.9, 0.2, 0], uR: [0.95, 0, -0.7], fR: [-0.9, 0, 0], uL: [0.95, 0, 0.7], fL: [-0.9, 0, 0], tL: [-1.1, 0, 0.1], sL: [1.3, 0, 0], pos: [0, -0.32, -0.1] }, 16];
    return [{ ...H, hips: [-0.05, -0.3, 0], chest: [-0.35, -0.5, 0], head: [-0.2, 0.6, 0], uR: [-2.7, -0.2, -0.5], fR: [-0.6, 0, 0], uL: [-2.2, 0.2, 0.5], fL: [-0.9, 0, 0], tL: [-0.5, 0, 0.1], tR: [0.35, 0, -0.1], pos: [0, -0.12, -0.08] }, 13];
  }
  if (h.st === 'lunge') return [{ ...H, hips: [0.5, 0.3, 0], chest: [0.55, 0.45, 0], head: [-0.7, -0.4, 0], uR: [-1.05, 0.4, 0.1], fR: [-0.1, 0, 0], uL: [-1, -0.3, 0], fL: [-0.15, 0, 0], tL: [-1, 0, 0.1], sL: [0.9, 0, 0], tR: [0.6, 0, -0.1], sR: [0.5, 0, 0], pos: [0, -0.26, 0.1] }, 32];
  if (h.st === 'stun') return [{ ...H, hips: [-0.35, 0, 0], chest: [-0.5, 0.4, 0], head: [-0.7, 0.3, 0], uR: [0.4, 0, -1], uL: [0.3, 0, 1], tL: [-0.4, 0, 0.1], tR: [0.2, 0, -0.1], pos: [0, -0.05, -0.1] }, 30];
  if (h.st === 'die') return [mixPose(P, { ...H, hips: [-1.4, 0.4, 0], chest: [-0.35, 0, 0], head: [-0.6, 0.5, 0], uR: [-1.6, 0, -1.1], uL: [-1.9, 0, 1.1], tL: [0.2, 0, 0.2], sL: [0.5, 0, 0], tR: [-0.3, 0, -0.2], sR: [0.9, 0, 0], pos: [0, -0.72, -0.2] }, S(h.t / 0.55)), 60];
  return [P, 12];
}

// ── the bell-warden ──
const B: Pose = { hips: [0.08, 0, 0], chest: [0.14, 0, 0], head: [-0.06, 0, 0], uR: [-0.35, 0, -0.42], fR: [-0.5, 0, 0], hR: [0.1, 0, 0], uL: [-0.15, 0, 0.42], fL: [-0.6, 0, 0], tL: [-0.18, 0, 0.08], sL: [0.3, 0, 0], tR: [-0.12, 0, -0.08], sR: [0.3, 0, 0], pos: [0, -0.06, 0] };
const bb = (o: Pose): Pose => ({ ...B, ...o });
const UP = bb({ chest: [-0.42, -0.12, 0], head: [0.35, 0, 0], uR: [-2.75, 0.1, -0.25], fR: [-0.55, 0, 0], hR: [0.9, 0, 0], uL: [-2.5, -0.2, 0.25], fL: [-0.8, 0, 0], tL: [-0.35, 0, 0.12], pos: [0, 0.02, -0.1] });
const DOWN = bb({ hips: [0.4, 0, 0], chest: [0.62, 0.05, 0], head: [-0.5, 0, 0], uR: [-1, 0.25, -0.05], fR: [-0.12, 0, 0], hR: [1.45, 0, 0], uL: [-0.9, -0.3, 0.1], fL: [-0.3, 0, 0], tL: [-0.95, 0, 0.1], sL: [1.05, 0, 0], tR: [0.2, 0, -0.1], sR: [0.6, 0, 0], pos: [0, -0.4, 0.25] });
const SA = bb({ hips: [0, -0.35, 0], chest: [0.2, -0.85, 0], head: [0, 0.85, 0], uR: [-1.15, -1.1, -0.4], fR: [-0.35, 0, 0], hR: [1.2, 0, 0], uL: [-0.9, 0.2, 0.4], pos: [0, -0.12, 0] });
const SB = bb({ hips: [0, 0.4, 0], chest: [0.3, 0.95, 0], head: [-0.05, -0.7, 0], uR: [-1.15, 1.15, 0.1], fR: [-0.1, 0, 0], hR: [1.5, 0, 0], uL: [0.4, 0, 0.9], tL: [-0.6, 0, 0.1], sL: [0.7, 0, 0], tR: [0.35, 0, -0.1], pos: [0, -0.2, 0.1] });
const RING = bb({ chest: [-0.3, 0, 0], head: [-0.25, 0, 0.25], uL: [-2.35, -0.5, 0.35], fL: [-1.2, 0, 0], uR: [0.2, 0, -0.7], pos: [0, -0.05, 0] });
const RING2 = bb({ chest: [0.28, -0.1, 0], head: [0.25, 0, -0.35], uL: [-2.2, -1.15, 0.1], fL: [-1.75, 0, 0], uR: [0.1, 0, -0.8], pos: [0, -0.2, 0] });
function wardenPose(b: Boss, t: number, mv: number): Shot {
  const w = t * 3.1, s = Math.sin(w), c = Math.cos(w), T = b.t;
  let P = add(B, { chest: [Math.sin(t * 1.4) * 0.035, 0, 0], uL: [0, 0, Math.sin(t * 1.4) * 0.03] });
  if (mv > 0.05) P = add(P, { tL: [-s * 0.5 * mv, 0, 0], tR: [s * 0.5 * mv, 0, 0], sL: [Math.max(0, c) * 0.6 * mv, 0, 0], sR: [Math.max(0, -c) * 0.6 * mv, 0, 0], hips: [0, s * 0.12 * mv, c * 0.05 * mv], chest: [0, -s * 0.16 * mv, -c * 0.05 * mv], uL: [s * 0.3 * mv, 0, 0], uR: [-s * 0.12 * mv, 0, 0], pos: [0, Math.abs(c) * 0.09 * mv, 0] });
  const shake = (k: number, f: number) => Math.sin(t * f) * k;
  const roar = bb({ chest: [-0.45, 0, shake(0.03, 24)], head: [-0.45, 0, shake(0.07, 27)], uR: [-0.3, 0, -1.2], uL: [-0.3, 0, 1.2] });
  const kneel = bb({ hips: [0.25, 0, 0], chest: [0.6 + Math.sin(t * 2.6) * 0.04, 0, 0.08], head: [0.4, 0.1, 0.2], uR: [-0.75, 0, -0.2], fR: [-0.2, 0, 0], hR: [1.1, 0, 0], uL: [-1.05, 0, 0.2], fL: [-0.15, 0, 0], tL: [-1.5, 0, 0.15], sL: [1.75, 0, 0], tR: [-0.15, 0, -0.1], sR: [1.85, 0, 0], pos: [0, -0.82, 0] });
  const reel = bb({ chest: [-0.6, 0.3, 0], head: [-0.6, 0, 0.4], uR: [0.3, 0, -1.2], uL: [0.2, 0, 1.2] });
  switch (b.st) {
    case 'enter': return T < 1.3 ? [P, 7] : [seq(T - 1.3, [[0, P], [0.35, roar], [1.1, roar], [1.6, B]]), 30];
    case 'roar': return [seq(T, [[0, P], [0.45, bb({ chest: [0.5, 0, 0], head: [0.3, 0, 0], uR: [-0.8, 0, -0.2], uL: [-0.8, 0, 0.2], pos: [0, -0.35, 0] })], [0.62, roar, O], [1.2, roar], [1.5, B]]), 30];
    case 'slam': return [seq(T, [[0, P], [0.62, UP], [0.9, add(UP, { chest: [-0.08, 0, 0] })], [1, DOWN, I], [1.35, DOWN], [1.7, B]]), 40];
    case 'sweep': return [seq(T, [[0, P], [0.5, SA], [0.76, add(SA, { chest: [0, -0.12, 0] })], [0.95, SB, O], [1.2, SB], [1.55, B]]), 40];
    case 'toll': { const n = b.f, u = T - (1.15 + (n - 1) * 0.62); return [T < 1 ? seq(T, [[0, P], [0.75, RING], [1, add(RING, { uL: [0, 0.25, 0] })]]) : n === 0 ? seq(T - 1, [[0, RING], [0.15, RING2, O]]) : u < 0.3 ? mixPose(RING2, add(RING, { head: [shake(0.05, 40), 0, shake(0.12, 33)] }), S(u / 0.3)) : seq(u, [[0.3, RING], [0.5, RING], [0.62, RING2, O]]), 40]; }
    case 'charge': {
      if (T < 0.95) return [seq(T, [[0, P], [0.6, bb({ hips: [0.35, 0, 0], chest: [0.6, 0.4, 0], head: [-0.7, -0.2, 0], uR: [0.5, 0, -0.5], uL: [-1.3, -0.3, 0.2], fL: [-1.5, 0, 0], tL: [-0.9, 0, 0.1], sL: [1.1, 0, 0], tR: [0.5, 0, -0.1], sR: [0.6, 0, 0], pos: [0, -0.35, -0.2] })]]), 26];
      const q = t * 11, x = Math.sin(q), y = Math.cos(q);
      return [bb({ hips: [0.45, x * 0.15, 0], chest: [0.5, 0.35, 0], head: [-0.7, -0.2, 0], uR: [0.6, 0, -0.6], uL: [-1.4, -0.35, 0.15], fL: [-1.5, 0, 0], tL: [-0.3 - x * 0.8, 0, 0.1], sL: [0.4 + Math.max(0, y) * 0.9, 0, 0], tR: [-0.3 + x * 0.8, 0, -0.1], sR: [0.4 + Math.max(0, -y) * 0.9, 0, 0], pos: [0, -0.2 + Math.abs(y) * 0.12, 0.1] }), 26];
    }
    case 'snuff': return [T < 1.6 ? seq(T, [[0, P], [0.7, bb({ chest: [-0.35, 0, 0], head: [-0.3, 0, 0], uR: [-1.2, -0.7, -0.6], uL: [-1.2, 0.7, 0.6], fL: [-0.5, 0, 0] })], [1.6, bb({ chest: [-0.5, 0, shake(0.03, 16)], head: [-0.4, 0, shake(0.05, 19)], uR: [-1.3, -0.9, -0.6], uL: [-1.3, 0.9, 0.6], pos: [0, 0.06, 0] })]]) : seq(T - 1.6, [[0, UP], [0.12, bb({ chest: [0.5, 0, 0], uR: [-0.9, 0.3, 0], uL: [-0.9, -0.3, 0], pos: [0, -0.3, 0] }), O], [0.6, B]]), 26];
    case 'call': return [seq(T, [[0, P], [0.55, UP], [0.78, add(DOWN, { pos: [0, 0.15, 0] }), I], [1.1, DOWN], [1.45, B]]), 36];
    case 'daze': return [bb({ chest: [0.35, Math.sin(t * 4) * 0.15, 0], head: [0.25, Math.sin(t * 4) * 0.3, 0.2], uR: [-0.3, 0, -0.3], uL: [-0.6, 0, 0.3], pos: [0, -0.2, 0] }), 10];
    case 'broken': return [T < 0.35 ? seq(T, [[0, P], [0.18, reel, O], [0.35, kneel]]) : T > 2.85 ? mixPose(kneel, B, S((T - 2.85) / 0.45)) : kneel, 24];
    case 'die': return [seq(T, [[0, B], [0.4, reel, O], [1.3, kneel], [2.2, add(kneel, { chest: [0.15, 0, 0] })], [3.1, { ...kneel, hips: [1.25, 0, 0.1], chest: [0.3, 0, 0], head: [0.3, 0, 0.3], uR: [-1.8, 0, -0.5], uL: [-1.8, 0, 0.5], tL: [-0.3, 0, 0.2], sL: [0.8, 0, 0], tR: [0, 0, -0.2], sR: [0.6, 0, 0], pos: [0, -1.15, 0.6] }, I]]), 30];
    default: return [P, 7];
  }
}

// ── the unlit knight ── moves like the player, only taller and slower to start
const COLD = kn({ hips: [0.05, 0.35, 0], chest: [0.15, 0.1, 0], head: [-0.05, -0.4, 0], uR: [0.1, 0, -0.4], fR: [-0.55, 0, 0], hR: [0.75, 0, 0], uL: [-0.35, 0, 0.35], fL: [-0.6, 0, 0], hL: [0, 0, 0], pos: [0, -0.07, 0] });
const GUARD = kn({ hips: [0, 0.4, 0], chest: [0.1, 0.35, 0], head: [0, -0.7, 0], uR: [-1.2, 0.5, 0], fR: [-1.3, 0, 0], hR: [0.3, 0.9, 0], uL: [-1.1, -0.4, 0.1], fL: [-1.2, 0, 0], hL: [0, 0, 0], tL: [-0.55, 0, 0.12], sL: [0.7, 0, 0], tR: [0.4, 0, -0.12], sR: [0.35, 0, 0], pos: [0, -0.16, 0] });
function unlitPose(b: Boss, t: number, mv: number): Shot {
  const T = b.t, breathe = Math.sin(t * 1.6) * 0.03;
  let P = add(COLD, { chest: [breathe, 0, 0] });
  if (mv > 0.05) P = mixPose(P, { ...runPose(t * 7.5), uR: [0.25, 0, -0.45], fR: [-0.4, 0, 0], hR: [0.9, 0, 0], hL: [0, 0, 0] }, Math.min(1, mv));
  const spread = kn({ chest: [-0.4, 0, 0], head: [-0.5, 0, 0], uR: [-0.4, 0, -1.2], fR: [-0.2, 0, 0], uL: [-0.4, 0, 1.2], fL: [-0.2, 0, 0], hL: [0, 0, 0], pos: [0, 0, 0] });
  switch (b.st) {
    case 'enter': case 'roar': return T < (b.st === 'enter' ? 1.3 : 0.3) ? [P, 9] : [seq(T - (b.st === 'enter' ? 1.3 : 0.3), [[0, P], [0.35, spread], [1, spread], [1.4, COLD]]), 18];
    case 'combo': { const m = MOVES[b.w?.fam ?? 'sword'], k = m[b.c % m.length], [A, C] = SWING[k.sw], hit = b.tx || 0.6; return [seq(T, [[0, P], [hit * 0.62, A], [hit * 0.86, add(A, { chest: [0, 0, 0] })], [hit + 0.05, C, O], [hit + 0.35, C], [hit + 0.75, COLD]]), 46, spinOf(k.sw, (T - hit * 0.8) / 0.42)]; }
    case 'lunge': return [T < 0.62 ? seq(T, [[0, P], [0.4, SWING.thrust[0]]]) : add(SWING.thrust[1], { hips: [0.2, 0, 0], pos: [0, -0.12, 0] }), 34];
    case 'guard': return b.f ? [seq(T - 2, [[0, GUARD], [0.24, SWING.spin[0]], [0.5, SWING.spin[1], O], [0.9, COLD]]), 40, spinOf('spin', (T - 2.22) / 0.4)] : [add(GUARD, { chest: [breathe, 0, 0] }), 18];
    case 'fan': { const u = (T - 0.8 + 0.55) % 0.55; return [T < 0.62 ? seq(T, [[0, P], [0.5, SWING.over[0]]]) : T < 0.8 + b.f * 0.55 - 0.3 || b.f === 0 ? SWING.over[0] : seq(u, [[0, SWING.over[0]], [0.08, SWING.over[1], O], [0.34, SWING.over[1]], [0.54, SWING.over[0]]]), 40]; }
    case 'snuff': return [seq(T, [[0, P], [0.7, HOLDUP], [1.25, HOLDUP], [1.36, SWING.over[1], O], [1.8, COLD]]), 24];
    case 'rest': case 'daze': return [add(KNEEL, { pos: [0, 0.22, 0], hL: [-0.4, 0, 0], tL: [0.6, 0, 0], sL: [-1, 0, 0] }), 9];
    case 'broken': return [T > 2.85 ? mixPose(KNEEL, COLD, S((T - 2.85) / 0.45)) : seq(T, [[0, FLINCH], [0.35, KNEEL]]), 24];
    case 'die': return [seq(T, [[0, FLINCH], [0.7, KNEEL], [2.2, KNEEL], [3.1, FALLEN, I]]), 30];
    default: return [P, 12];
  }
}

// ── the wax saint ── hangs in the air; the gown trails behind whatever the body does
function saintPose(b: Boss, t: number, mv: number): Shot {
  const bob = Math.sin(t * 1.5) * 0.09, sway = Math.sin(t * 0.9) * 0.06, T = b.t;
  const E: Pose = { hips: [0.06 + mv * 0.16, 0, sway], chest: [-0.05 - mv * 0.05, 0, -sway], head: [0.12, Math.sin(t * 0.7) * 0.15, sway * 1.5], uL: [-0.35, 0, 0.55 + bob], fL: [-0.7, 0, 0], uR: [-0.35, 0, -0.55 - bob], fR: [-0.7, 0, 0], pos: [0, 0.18 + bob, 0] };
  const e = (o: Pose): Pose => ({ ...E, ...o }), tremble = Math.sin(t * 23) * 0.03;
  const lift = e({ chest: [-0.3, 0, 0], head: [-0.35, 0, 0], uL: [-2.6, -0.3, 0.45], fL: [-0.35, 0, 0], uR: [-2.6, 0.3, -0.45], fR: [-0.35, 0, 0], pos: [0, 0.4 + bob, 0] });
  const cross = e({ chest: [-0.15, 0, 0], head: [-0.3, 0, 0], uL: [-0.1, 0, 1.5 + tremble], fL: [-0.1, 0, 0], uR: [-0.1, 0, -1.5 - tremble], fR: [-0.1, 0, 0], pos: [0, 0.5 + bob, 0] });
  const pour = e({ chest: [0.25, 0, 0], head: [0.2, 0, 0], uL: [-1.3, -0.25, 0.1], fL: [-0.2, 0, 0], uR: [-1.3, 0.25, -0.1], fR: [-0.2, 0, 0] });
  const fold = e({ hips: [0.2, 0, 0], chest: [0.7, 0, 0], head: [0.6, 0, 0], uL: [-1, -0.8, 0.1], fL: [-1.6, 0, 0], uR: [-1, 0.8, -0.1], fR: [-1.6, 0, 0], pos: [0, -0.3, 0] });
  switch (b.st) {
    case 'enter': case 'roar': return T < (b.st === 'enter' ? 1.3 : 0.3) ? [E, 6] : [seq(T - (b.st === 'enter' ? 1.3 : 0.3), [[0, E], [0.4, cross], [1.1, cross], [1.5, E]]), 14];
    case 'candles': return [seq(T, [[0, E], [0.5, lift], [1.9, lift], [2.3, E]]), 14];
    case 'beam': return [seq(T, [[0, E], [0.8, cross], [3.7, cross], [4.2, E]]), 12];
    case 'drip': { const u = (T - 0.75) % 0.6; return [T < 0.75 ? seq(T, [[0, E], [0.6, fold]]) : seq(u, [[0, cross], [0.25, cross], [0.55, pour]]), 22]; }
    case 'blink': return [T < 0.55 ? seq(T, [[0, E], [0.45, fold]]) : seq(T - 1, [[0, fold], [0.5, lift], [0.7, cross, O], [1.1, cross], [1.4, E]]), 22];
    case 'call': return [seq(T, [[0, E], [0.6, lift], [0.82, pour, I], [1.4, E]]), 18];
    case 'daze': case 'broken': return [e({ hips: [0.5, 0, 0.15], chest: [0.65 + Math.sin(t * 2.4) * 0.05, 0, 0.1], head: [0.6, 0.2, 0.25], uL: [-0.9, 0, 0.15], fL: [-0.1, 0, 0], uR: [-0.9, 0, -0.15], fR: [-0.1, 0, 0], pos: [0, -0.62, 0] }), 12];
    case 'die': return [seq(T, [[0, lift], [0.8, lift], [2.8, fold]]), 16];
    default: return [E, 6];
  }
}

// ── the chained hound ──
const D: Pose = { chest: [0.05, 0, 0], neck: [0.15, 0, 0], head: [0.12, 0, 0], jaw: [0.12, 0, 0], uL: [0.12, 0, 0.04], fL: [-0.2, 0, 0], uR: [0.12, 0, -0.04], fR: [-0.2, 0, 0], tL: [0.1, 0, 0], sL: [0, 0, 0], tR: [0.1, 0, 0], sR: [0, 0, 0], tail: [0, 0, 0], pos: [0, -0.06, 0] };
const dd = (o: Pose): Pose => ({ ...D, ...o });
const gait = (w: number, k: number, gallop: boolean): Pose => {
  const s = Math.sin(w), c = Math.cos(w), s2 = gallop ? Math.sin(w + 0.5) : -s, c2 = gallop ? Math.cos(w + 0.5) : -c, h = gallop ? Math.sin(w + Math.PI * 0.85) : -s, h2 = gallop ? Math.sin(w + Math.PI * 0.85 + 0.5) : s, a = (gallop ? 0.95 : 0.5) * k;
  return add(D, { chest: [gallop ? c * 0.16 * k : 0, s * 0.05 * k, 0], back: [gallop ? -c * 0.2 * k : 0, -s * 0.05 * k, 0], neck: [gallop ? -c * 0.14 * k : s * 0.03, 0, 0], uL: [s * a, 0, 0], fL: [-Math.max(0, c) * 1.1 * k, 0, 0], uR: [s2 * a, 0, 0], fR: [-Math.max(0, c2) * 1.1 * k, 0, 0], tL: [h * a, 0, 0], sL: [Math.max(0, Math.cos(w + 2.7)) * 0.7 * k, 0, 0], tR: [h2 * a, 0, 0], sR: [Math.max(0, Math.cos(w + 3.2)) * 0.7 * k, 0, 0], tail: [0.1, s * 0.25, 0], pos: [0, (gallop ? Math.abs(s) * 0.16 : Math.abs(c) * 0.05) * k, 0] });
};
function houndPose(b: Boss, t: number, mv: number): Shot {
  const T = b.t, pant = Math.sin(t * 5) * 0.05, P = mv > 0.05 ? gait(t * 8, Math.min(1, mv), false) : add(D, { chest: [Math.sin(t * 2) * 0.02, 0, 0], jaw: [pant + 0.08, 0, 0], tail: [0, Math.sin(t * 1.7) * 0.3, 0] });
  const crouch = dd({ chest: [0.28, 0, 0], neck: [-0.35, 0, 0], head: [0.05, 0, 0], jaw: [0.45, 0, 0], uL: [-0.75, 0, 0.12], fL: [-1.15, 0, 0], uR: [-0.75, 0, -0.12], fR: [-1.15, 0, 0], back: [-0.12, 0, 0], tL: [-0.35, 0, 0.1], sL: [0.45, 0, 0], tR: [-0.35, 0, -0.1], sR: [0.45, 0, 0], tail: [0.5, 0, 0], pos: [0, -0.42, -0.15] });
  const flying = dd({ hips: [-0.22, 0, 0], chest: [-0.12, 0, 0], neck: [0.2, 0, 0], jaw: [0.75, 0, 0], uL: [-1.35, 0, 0.1], fL: [-0.25, 0, 0], uR: [-1.35, 0, -0.1], fR: [-0.25, 0, 0], tL: [0.95, 0, 0], sL: [0.35, 0, 0], tR: [0.95, 0, 0], sR: [0.35, 0, 0], tail: [0.35, 0, 0], pos: [0, 0.35, 0] });
  const howl = dd({ chest: [-0.12, 0, 0], neck: [-0.75, 0, 0], head: [-0.45, 0, Math.sin(t * 19) * 0.03], jaw: [0.6, 0, 0], uL: [-0.12, 0, 0.08], uR: [-0.12, 0, -0.08], back: [0.12, 0, 0], pos: [0, 0, 0] });
  const lying = dd({ hips: [0, 0, 0.12], chest: [0.2, 0, 0.1], neck: [0.55, 0, 0], head: [0.2, 0, 0.2], jaw: [0.3 + pant * 2, 0, 0], uL: [-1.1, 0, 0.3], fL: [-1.25, 0, 0], uR: [-1.1, 0, -0.3], fR: [-1.25, 0, 0], tL: [-0.9, 0, 0.25], sL: [1.1, 0, 0], tR: [-0.9, 0, -0.25], sR: [1.1, 0, 0], pos: [0, -0.8, 0] });
  switch (b.st) {
    case 'enter': case 'roar': return T < (b.st === 'enter' ? 1.3 : 0.25) ? [gait(t * 7, 0.8, false), 12] : [seq(T - (b.st === 'enter' ? 1.3 : 0.25), [[0, crouch], [0.3, howl], [1, howl], [1.5, D]]), 18];
    case 'pounce': return [T < 0.5 ? seq(T, [[0, P], [0.3, crouch]]) : seq(T - 0.5, [[0, crouch], [0.1, flying, O], [0.28, flying], [0.38, crouch], [0.8, D]]), 30];
    case 'bite': { const n = T > 0.6 ? T - 0.42 : T, k = T > 0.6 ? 1 : -1; return [seq(n, [[0, P], [0.36, dd({ chest: [-0.05, 0.3 * k, 0], neck: [-0.5, 0.45 * k, 0], head: [-0.1, 0.2 * k, 0], jaw: [0.95, 0, 0], pos: [0, -0.1, -0.35] })], [0.56, dd({ chest: [0.2, -0.3 * k, 0], neck: [0.35, -0.45 * k, 0], jaw: [0, 0, 0], uL: [-0.5, 0, 0.1], uR: [-0.5, 0, -0.1], pos: [0, -0.24, 0.5] }), O], [0.8, D]]), 34]; }
    case 'rush': return T < 0.6 ? [add(crouch, { uR: [Math.sin(T * 26) * 0.3, 0, 0] }), 18] : [add(gait(t * 17, 1, true), { neck: [0.25, 0, 0], jaw: [0.4, 0, 0] }), 40];
    case 'whirl': return [T < 0.9 ? seq(T, [[0, P], [0.6, add(crouch, { tail: [0, 0.8, 0] })]]) : dd({ chest: [0.1, 0.2, 0], back: [0, 0.3, 0], jaw: [0.5, 0, 0], tail: [0.15, -0.5, 0], uL: [-0.4, 0, 0.3], uR: [-0.4, 0, -0.3], pos: [0, -0.25, 0] }), 30, T < 0.72 ? 0 : S((T - 0.72) / 0.55) * Math.PI * 2];
    case 'howl': return [seq(T, [[0, P], [0.55, howl], [1.25, howl], [1.6, D]]), 16];
    case 'rest': return [add(D, { neck: [0.3, 0, 0], jaw: [0.3 + pant * 3, 0, 0], pos: [0, -0.14 + pant * 0.4, 0] }), 10];
    case 'daze': case 'broken': return [T > 2.85 ? mixPose(lying, D, S((T - 2.85) / 0.45)) : lying, 16];
    case 'die': return [seq(T, [[0, howl], [0.6, howl], [1.5, lying], [3, add(lying, { neck: [0.25, 0, 0.3], jaw: [-0.2, 0, 0], pos: [0, -0.1, 0] })]]), 16];
    default: return [P, 12];
  }
}
export function bossPose(b: Boss, t: number, mv: number): Shot { return b.kind === 'warden' ? wardenPose(b, t, mv) : b.kind === 'knight' ? unlitPose(b, t, mv) : b.kind === 'saint' ? saintPose(b, t, mv) : houndPose(b, t, mv); }

export function applyPose(R: Rig, [P, rate]: Shot, dt: number, snap = false): void {
  const k = snap ? 1 : 1 - Math.exp(-rate * dt);
  for (const n in R.J) { if (n === 'root') continue; const o = R.J[n], a = P[n] ?? Z; o.rotation.x += (a[0] - o.rotation.x) * k; o.rotation.y += (a[1] - o.rotation.y) * k; o.rotation.z += (a[2] - o.rotation.z) * k; }
  const h = R.J.hips, rs = h.userData.rest as V3, q = P.pos ?? Z;
  h.position.x += (rs[0] + q[0] - h.position.x) * k; h.position.y += (rs[1] + q[1] - h.position.y) * k; h.position.z += (rs[2] + q[2] - h.position.z) * k;
}
