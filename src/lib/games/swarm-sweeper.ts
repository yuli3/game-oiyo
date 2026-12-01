/**
 * Swarm Sweeper (와르르 슈터) — an OIYO original bullet-heaven shooter (2026-12-01).
 *
 * A little ship at the bottom of the screen fires on its own; you only slide it around with one thumb. Swarms of
 * hundreds pour down from the top, every kill drops a gem, gems fill the level bar, and every level offers three
 * cards: more shots, orbiting blades, homing missiles, chain lightning, a nova ring, a column laser or wing drones.
 * When the stage timer runs out a boss comes in; beat it and the whole swarm left on screen goes up in one chain of
 * explosions. Coins earned in every run, cleared or not, buy permanent upgrades, so a stage that beat you gets
 * easier each time you come back.
 *
 * 30 stages in 6 chapters, each chapter adding one new kind of enemy with its own rule.
 *
 * Pure and deterministic: fixed 1/60 s ticks and a seeded random generator, so the autopilot in the tests plays
 * exactly the game a player gets.
 */

export const SWARM_SLUG = "swarm-sweeper";
export const STAGE_COUNT = 30;
export const STAGES_PER_CHAPTER = 5;
export const DT = 1 / 60;
export const W = 360;
export const H = 640;
/** the ship may roam the lower part of the screen only */
export const SHIP_TOP = 300;
export const SHIP_R = 6;
export const MAX_ENEMIES = 700;
export const MAX_SHOTS = 420;
export const MAX_FOE_SHOTS = 70;
export const MAX_GEMS = 260;
export const BASE_HEARTS = 5;

// ─── Random ────────────────────────────────────────────────────────────────

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ─── Enemies ───────────────────────────────────────────────────────────────

export type EnemyKind = "blob" | "rock" | "pebble" | "bee" | "shell" | "bomber" | "wisp" | "boss";

export interface KindDef {
  r: number;
  hp: number;
  speed: number;
  xp: number;
}

export const KINDS: Record<Exclude<EnemyKind, "boss">, KindDef> = {
  blob: { r: 7, hp: 1, speed: 40, xp: 1 },
  pebble: { r: 6, hp: 1, speed: 58, xp: 1 },
  rock: { r: 10, hp: 5, speed: 30, xp: 2 },
  bee: { r: 7, hp: 2, speed: 46, xp: 1 },
  shell: { r: 11, hp: 14, speed: 22, xp: 4 },
  bomber: { r: 9, hp: 4, speed: 30, xp: 2 },
  wisp: { r: 7, hp: 3, speed: 44, xp: 2 },
};

/** The kind each chapter introduces (index = chapter). */
export const CHAPTER_KIND: readonly Exclude<EnemyKind, "boss" | "pebble">[] = ["blob", "rock", "bee", "shell", "bomber", "wisp"];

export interface StageSpec {
  /** 0-based */
  stage: number;
  chapter: number;
  /** seconds before the boss comes in */
  duration: number;
  /** enemies a second from the top, at the start and at the end of the timer */
  rate0: number;
  rate1: number;
  /** a formation every this many seconds */
  waveEvery: number;
  /** enemies in a formation */
  waveSize: number;
  hpScale: number;
  speedScale: number;
  /** weights for each kind in the rain */
  mix: Partial<Record<Exclude<EnemyKind, "boss">, number>>;
  bossHp: number;
  /** the last stage of a chapter has the big boss */
  bigBoss: boolean;
}

function mixFor(chapter: number, k: number): StageSpec["mix"] {
  const mix: StageSpec["mix"] = { blob: 6 };
  if (chapter >= 1) mix.rock = 1.6 + k * 0.2;
  if (chapter >= 2) mix.bee = 1.8 + k * 0.2;
  if (chapter >= 3) mix.shell = 0.7 + k * 0.1;
  if (chapter >= 4) mix.bomber = 1.6 + k * 0.2;
  if (chapter >= 5) mix.wisp = 1.8 + k * 0.2;
  // the newest kind is the star of its chapter
  const fresh = CHAPTER_KIND[chapter];
  if (chapter > 0) mix[fresh] = (mix[fresh] ?? 0) + 1.5;
  return mix;
}

export const SWARM_STAGES: readonly StageSpec[] = Array.from({ length: STAGE_COUNT }, (_, i) => {
  const chapter = Math.floor(i / STAGES_PER_CHAPTER);
  const k = i % STAGES_PER_CHAPTER;
  const hpScale = 1 + i * 0.16;
  return {
    stage: i,
    chapter,
    duration: Math.round(38 + i * 1.2),
    rate0: 11 + i * 0.5,
    rate1: 24 + i * 1.0,
    waveEvery: Math.max(4, 7 - chapter * 0.5),
    waveSize: 14 + Math.floor(i / 2),
    hpScale,
    speedScale: 1 + chapter * 0.05 + k * 0.01,
    mix: mixFor(chapter, k),
    bossHp: Math.round((k === 4 ? 260 : 100) * hpScale),
    bigBoss: k === 4,
  } satisfies StageSpec;
});

export interface Enemy {
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hp: number;
  maxHp: number;
  /** a per-enemy timer (bees hover then dive; shooters reload) */
  t: number;
  phase: number;
  /** a bee's state: 0 descending, 1 hovering, 2 diving */
  mode: number;
  /** seconds of white hit flash left */
  flash: number;
  /** seconds until orbit blades may hit it again */
  bladeCd: number;
  dead: boolean;
}

// ─── Weapons and cards ─────────────────────────────────────────────────────

export type WeaponId = "blaster" | "orbit" | "missile" | "chain" | "nova" | "laser" | "wing";
export type PassiveId = "power" | "rapid" | "magnet" | "heal";
export type CardId = WeaponId | PassiveId | "coins";

export const WEAPONS: readonly WeaponId[] = ["blaster", "orbit", "missile", "chain", "nova", "laser", "wing"];
export const WEAPON_MAX: Record<WeaponId, number> = { blaster: 8, orbit: 5, missile: 5, chain: 5, nova: 5, laser: 5, wing: 5 };
export const PASSIVE_MAX: Record<PassiveId, number> = { power: 6, rapid: 5, magnet: 3, heal: 4 };

export interface Card {
  id: CardId;
  /** the level the card takes it to */
  level: number;
}

// ─── Permanent upgrades ────────────────────────────────────────────────────

export type MetaId = "power" | "rapid" | "hull" | "magnet" | "start" | "luck";
export const META_IDS: readonly MetaId[] = ["power", "rapid", "hull", "magnet", "start", "luck"];
export const META_MAX: Record<MetaId, number> = { power: 10, rapid: 8, hull: 5, magnet: 5, start: 5, luck: 5 };
const META_BASE: Record<MetaId, number> = { power: 40, rapid: 50, hull: 80, magnet: 30, start: 90, luck: 60 };

export interface Meta {
  coins: number;
  levels: Record<MetaId, number>;
}

export function emptyMeta(): Meta {
  return { coins: 0, levels: { power: 0, rapid: 0, hull: 0, magnet: 0, start: 0, luck: 0 } };
}

export function metaCost(id: MetaId, level: number): number {
  return Math.round(META_BASE[id] * Math.pow(1.55, level));
}

/** Buys one level if affordable; returns a new Meta, or the same one if not. */
export function buyMeta(meta: Meta, id: MetaId): Meta {
  const lv = meta.levels[id];
  if (lv >= META_MAX[id]) return meta;
  const cost = metaCost(id, lv);
  if (meta.coins < cost) return meta;
  return { coins: meta.coins - cost, levels: { ...meta.levels, [id]: lv + 1 } };
}

export const META_KEY = "oiyo:swarm-sweeper:meta:v1";

export function parseMeta(raw: string | null): Meta {
  const base = emptyMeta();
  if (!raw) return base;
  try {
    const v = JSON.parse(raw) as Partial<Meta>;
    const coins = typeof v.coins === "number" && Number.isFinite(v.coins) && v.coins >= 0 ? Math.floor(v.coins) : 0;
    const levels = { ...base.levels };
    for (const id of META_IDS) {
      const n = v.levels?.[id];
      if (typeof n === "number" && Number.isFinite(n)) levels[id] = Math.max(0, Math.min(META_MAX[id], Math.floor(n)));
    }
    return { coins, levels };
  } catch {
    return base;
  }
}

// ─── Run state ─────────────────────────────────────────────────────────────

export interface Shot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  pierce: number;
  /** 0 blaster/wing, 1 missile */
  type: number;
  target: Enemy | null;
  life: number;
  dead: boolean;
}

export interface FoeShot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dead: boolean;
}

export interface Gem {
  x: number;
  y: number;
  value: number;
  /** seconds on screen; after GEM_SELF_PULL it flies to the ship by itself */
  age: number;
  pulled: boolean;
  dead: boolean;
}

export type SwarmEvent =
  | { type: "kill"; x: number; y: number; kind: EnemyKind }
  | { type: "boom"; x: number; y: number; r: number; tone: number }
  | { type: "zap"; points: number[] }
  | { type: "hurt" }
  | { type: "level" }
  | { type: "boss" }
  | { type: "clear" };

export interface Run {
  spec: StageSpec;
  rand: () => number;
  tick: number;
  /** seconds since start */
  time: number;
  x: number;
  y: number;
  hearts: number;
  maxHearts: number;
  inv: number;
  hits: number;
  level: number;
  xp: number;
  /** level-ups waiting for a card */
  pendingLevels: number;
  cards: Card[] | null;
  weapons: Record<WeaponId, number>;
  passives: Record<PassiveId, number>;
  powerMul: number;
  rateMul: number;
  magnet: number;
  /** seconds before a gem flies to the ship on its own */
  selfPull: number;
  coinMul: number;
  enemies: Enemy[];
  shots: Shot[];
  foeShots: FoeShot[];
  gems: Gem[];
  /** weapon reload timers */
  cd: Record<WeaponId, number>;
  /** the column laser: seconds left firing */
  laserOn: number;
  orbitAngle: number;
  /** the nova ring: radius growing, 0 when idle */
  nova: number;
  novaMax: number;
  spawnAcc: number;
  waveAcc: number;
  boss: Enemy | null;
  bossSpawned: boolean;
  kills: number;
  coins: number;
  peakEnemies: number;
  over: boolean;
  won: boolean;
  /** seconds since the boss fell, for the clear fanfare */
  clearT: number;
  events: SwarmEvent[];
}

export function xpForLevel(level: number): number {
  return Math.round(4 + level * 2.4 + level * level * 0.2);
}

export function newRun(spec: StageSpec, meta: Meta = emptyMeta(), seed = 1): Run {
  const m = meta.levels;
  const run: Run = {
    spec,
    rand: rng(seed * 7919 + spec.stage * 104729 + 17),
    tick: 0,
    time: 0,
    x: W / 2,
    y: H - 90,
    hearts: BASE_HEARTS + m.hull,
    maxHearts: BASE_HEARTS + m.hull,
    inv: 0,
    hits: 0,
    level: 1,
    xp: 0,
    pendingLevels: 0,
    cards: null,
    weapons: { blaster: 1, orbit: 0, missile: 0, chain: 0, nova: 0, laser: 0, wing: 0 },
    passives: { power: 0, rapid: 0, magnet: 0, heal: 0 },
    powerMul: 1 + m.power * 0.1,
    rateMul: 1 + m.rapid * 0.07,
    magnet: 46 * (1 + m.magnet * 0.15),
    selfPull: Math.max(0.5, 1.4 - m.magnet * 0.12),
    coinMul: 1 + m.luck * 0.15,
    enemies: [],
    shots: [],
    foeShots: [],
    gems: [],
    cd: { blaster: 0, orbit: 0, missile: 0.8, chain: 0.5, nova: 1.5, laser: 2, wing: 0.2 },
    laserOn: 0,
    orbitAngle: 0,
    nova: 0,
    novaMax: 0,
    spawnAcc: 0,
    waveAcc: 2,
    boss: null,
    bossSpawned: false,
    kills: 0,
    coins: 0,
    peakEnemies: 0,
    over: false,
    won: false,
    clearT: 0,
    events: [],
  };
  // the head start: free weapon levels before the first enemy
  const order: WeaponId[] = ["orbit", "wing", "missile", "chain", "nova"];
  for (let k = 0; k < m.start; k += 1) run.weapons[order[k % order.length]] += 1;
  return run;
}

// ─── Cards ─────────────────────────────────────────────────────────────────

export function cardOptions(run: Run): Card[] {
  const pool: Array<{ card: Card; w: number }> = [];
  for (const id of WEAPONS) {
    const lv = run.weapons[id];
    if (lv < WEAPON_MAX[id]) pool.push({ card: { id, level: lv + 1 }, w: lv > 0 ? 2.2 : 1.6 });
  }
  for (const id of Object.keys(PASSIVE_MAX) as PassiveId[]) {
    const lv = run.passives[id];
    if (lv >= PASSIVE_MAX[id]) continue;
    if (id === "heal" && run.hearts >= run.maxHearts && lv > 0) continue;
    pool.push({ card: { id, level: lv + 1 }, w: id === "heal" ? (run.hearts < run.maxHearts ? 1.4 : 0.5) : 1 });
  }
  const out: Card[] = [];
  while (out.length < 3 && pool.length) {
    const total = pool.reduce((s, p) => s + p.w, 0);
    let pick = run.rand() * total;
    let idx = 0;
    for (; idx < pool.length - 1; idx += 1) {
      pick -= pool[idx].w;
      if (pick <= 0) break;
    }
    out.push(pool[idx].card);
    pool.splice(idx, 1);
  }
  while (out.length < 3) out.push({ id: "coins", level: 1 });
  return out;
}

export function chooseCard(run: Run, index: number): void {
  if (!run.cards) return;
  const card = run.cards[Math.max(0, Math.min(run.cards.length - 1, index))];
  applyCard(run, card);
  run.pendingLevels -= 1;
  run.cards = run.pendingLevels > 0 ? cardOptions(run) : null;
}

export function applyCard(run: Run, card: Card): void {
  if (card.id === "coins") {
    run.coins += Math.round(15 * run.coinMul);
    return;
  }
  if ((WEAPONS as readonly string[]).includes(card.id)) {
    const id = card.id as WeaponId;
    run.weapons[id] = Math.min(WEAPON_MAX[id], run.weapons[id] + 1);
    return;
  }
  const id = card.id as PassiveId;
  run.passives[id] += 1;
  if (id === "power") run.powerMul += 0.2;
  if (id === "rapid") run.rateMul += 0.12;
  if (id === "magnet") {
    run.magnet *= 1.5;
    run.selfPull = Math.max(0.3, run.selfPull - 0.3);
  }
  if (id === "heal") {
    run.maxHearts += 1;
    run.hearts = Math.min(run.maxHearts, run.hearts + 2);
  }
}

// ─── Spawning ──────────────────────────────────────────────────────────────

function makeEnemy(run: Run, kind: Exclude<EnemyKind, "boss">, x: number, y: number, vx = 0, vy?: number): Enemy | null {
  if (run.enemies.length >= MAX_ENEMIES) return null;
  const d = KINDS[kind];
  const hp = Math.max(1, Math.round(d.hp * run.spec.hpScale * 10) / 10);
  const e: Enemy = {
    kind,
    x,
    y,
    vx,
    vy: vy ?? d.speed * run.spec.speedScale * (0.85 + run.rand() * 0.3),
    r: d.r,
    hp,
    maxHp: hp,
    t: run.rand() * 2,
    phase: run.rand() * Math.PI * 2,
    mode: 0,
    flash: 0,
    bladeCd: 0,
    dead: false,
  };
  run.enemies.push(e);
  return e;
}

function pickKind(run: Run): Exclude<EnemyKind, "boss"> {
  const entries = Object.entries(run.spec.mix) as Array<[Exclude<EnemyKind, "boss">, number]>;
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let p = run.rand() * total;
  for (const [k, w] of entries) {
    p -= w;
    if (p <= 0) return k;
  }
  return entries[entries.length - 1][0];
}

function spawnWave(run: Run): void {
  const n = run.spec.waveSize;
  const kind = run.spec.chapter > 0 && run.rand() < 0.45 ? CHAPTER_KIND[run.spec.chapter] : "blob";
  const shape = Math.floor(run.rand() * 4);
  if (shape === 0) {
    // a wall across the screen, two rows deep
    for (let k = 0; k < n; k += 1) {
      const row = k % 2;
      const col = Math.floor(k / 2);
      const cols = Math.ceil(n / 2);
      makeEnemy(run, kind, 20 + ((W - 40) * (col + 0.5 * row)) / Math.max(1, cols - 0.5), -16 - row * 22);
    }
  } else if (shape === 1) {
    // a V pointing down
    for (let k = 0; k < n; k += 1) {
      const side = k % 2 === 0 ? -1 : 1;
      const step = Math.floor((k + 1) / 2);
      makeEnemy(run, kind, W / 2 + side * step * 14, -16 - step * 14);
    }
  } else if (shape === 2) {
    // a stream curling in from one side
    const left = run.rand() < 0.5;
    for (let k = 0; k < n; k += 1) {
      const speed = KINDS[kind].speed * run.spec.speedScale;
      makeEnemy(run, kind, left ? -14 - k * 12 : W + 14 + k * 12, 40 + k * 4, left ? speed * 1.6 : -speed * 1.6, speed * 0.7);
    }
  } else {
    // a ring that opens up as it comes down
    const cx = 60 + run.rand() * (W - 120);
    for (let k = 0; k < n; k += 1) {
      const a = (k / n) * Math.PI * 2;
      makeEnemy(run, kind, cx + Math.cos(a) * 30, -50 + Math.sin(a) * 30, Math.cos(a) * 14);
    }
  }
}

function spawnBoss(run: Run): void {
  const big = run.spec.bigBoss;
  const hp = run.spec.bossHp;
  run.boss = {
    kind: "boss",
    x: W / 2,
    y: -60,
    vx: 0,
    vy: 40,
    r: big ? 34 : 26,
    hp,
    maxHp: hp,
    t: 1.2,
    phase: 0,
    mode: 0,
    flash: 0,
    bladeCd: 0,
    dead: false,
  };
  run.bossSpawned = true;
  run.events.push({ type: "boss" });
}

// ─── Damage ────────────────────────────────────────────────────────────────

function hurt(run: Run, e: Enemy, dmg: number): void {
  if (e.dead) return;
  e.hp -= dmg;
  e.flash = 0.08;
  if (e.hp <= 0) kill(run, e);
}

function kill(run: Run, e: Enemy): void {
  e.dead = true;
  run.kills += 1;
  run.events.push({ type: "kill", x: e.x, y: e.y, kind: e.kind });
  if (e.kind === "boss") return;
  const xp = KINDS[e.kind as Exclude<EnemyKind, "boss">].xp;
  dropGem(run, e.x, e.y, xp);
  if (run.rand() < 0.12) run.coins += run.coinMul;
  if (e.kind === "rock") {
    // a rock breaks into two quick pebbles
    for (const side of [-1, 1]) makeEnemy(run, "pebble", e.x + side * 5, e.y, side * 40);
  }
  if (e.kind === "bomber") {
    // a bomber's blast takes its neighbours with it, so a crowd of them goes off in a chain
    run.events.push({ type: "boom", x: e.x, y: e.y, r: 46, tone: 1 });
    blast(run, e.x, e.y, 46, 8 * run.spec.hpScale, e);
  }
}

function blast(run: Run, x: number, y: number, r: number, dmg: number, skip: Enemy | null = null): void {
  const r2 = r * r;
  for (let k = 0; k < run.enemies.length; k += 1) {
    const o = run.enemies[k];
    if (o.dead || o === skip) continue;
    const dx = o.x - x;
    const dy = o.y - y;
    if (dx * dx + dy * dy <= r2 + o.r * o.r * 2) hurt(run, o, dmg);
  }
  const b = run.boss;
  if (b && !b.dead && Math.hypot(b.x - x, b.y - y) <= r + b.r) hurt(run, b, dmg);
}

function dropGem(run: Run, x: number, y: number, value: number): void {
  if (run.gems.length >= MAX_GEMS) {
    // too many gems on screen: fold this one into the nearest
    let best: Gem | null = null;
    let bd = Infinity;
    for (const g of run.gems) {
      const d = Math.abs(g.x - x) + Math.abs(g.y - y);
      if (d < bd) {
        bd = d;
        best = g;
      }
    }
    if (best) best.value += value;
    return;
  }
  run.gems.push({ x, y, value, age: 0, pulled: false, dead: false });
}

// ─── Spatial grid ──────────────────────────────────────────────────────────

const CELL = 32;
const GX = Math.ceil(W / CELL) + 2;
const GY = Math.ceil((H + 120) / CELL) + 2;
const head = new Int32Array(GX * GY);
let next = new Int32Array(MAX_ENEMIES * 2);

function cellOf(x: number, y: number): number {
  const cx = Math.max(0, Math.min(GX - 1, Math.floor(x / CELL) + 1));
  const cy = Math.max(0, Math.min(GY - 1, Math.floor((y + 80) / CELL) + 1));
  return cy * GX + cx;
}

function buildGrid(enemies: Enemy[]): void {
  head.fill(-1);
  if (next.length < enemies.length) next = new Int32Array(enemies.length * 2);
  for (let k = 0; k < enemies.length; k += 1) {
    const c = cellOf(enemies[k].x, enemies[k].y);
    next[k] = head[c];
    head[c] = k;
  }
}

/** Calls fn for every live enemy within r of (x, y), until fn returns true. */
function query(run: Run, x: number, y: number, r: number, fn: (e: Enemy) => boolean | void): void {
  const cx0 = Math.max(0, Math.floor((x - r - 12) / CELL) + 1);
  const cx1 = Math.min(GX - 1, Math.floor((x + r + 12) / CELL) + 1);
  const cy0 = Math.max(0, Math.floor((y - r - 12 + 80) / CELL) + 1);
  const cy1 = Math.min(GY - 1, Math.floor((y + r + 12 + 80) / CELL) + 1);
  for (let cy = cy0; cy <= cy1; cy += 1) {
    for (let cx = cx0; cx <= cx1; cx += 1) {
      for (let k = head[cy * GX + cx]; k !== -1; k = next[k]) {
        const e = run.enemies[k];
        if (e.dead) continue;
        const dx = e.x - x;
        const dy = e.y - y;
        const rr = r + e.r;
        if (dx * dx + dy * dy <= rr * rr && fn(e)) return;
      }
    }
  }
}

function nearest(run: Run, x: number, y: number, maxD: number, exclude?: Set<Enemy>): Enemy | null {
  let best: Enemy | null = null;
  let bd = maxD * maxD;
  for (const e of run.enemies) {
    if (e.dead || e.y < -10 || (exclude && exclude.has(e))) continue;
    const d = (e.x - x) ** 2 + (e.y - y) ** 2;
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  const b = run.boss;
  if (b && !b.dead && b.y > 0 && !(exclude && exclude.has(b))) {
    const d = (b.x - x) ** 2 + (b.y - y) ** 2;
    if (d < bd) best = b;
  }
  return best;
}

// ─── Weapons ───────────────────────────────────────────────────────────────

export function blasterShots(level: number): number {
  return [0, 1, 2, 3, 3, 4, 5, 5, 6][Math.max(0, Math.min(8, level))];
}

function pushShot(run: Run, x: number, y: number, vx: number, vy: number, dmg: number, pierce: number, type = 0, target: Enemy | null = null): void {
  if (run.shots.length >= MAX_SHOTS) return;
  run.shots.push({ x, y, vx, vy, dmg, pierce, type, target, life: 2.2, dead: false });
}

function fireWeapons(run: Run): void {
  const p = run.powerMul;
  const w = run.weapons;
  for (const id of WEAPONS) run.cd[id] -= DT;

  if (w.blaster > 0 && run.cd.blaster <= 0) {
    const L = w.blaster;
    run.cd.blaster = (0.17 - L * 0.008) / run.rateMul;
    const n = blasterShots(L);
    const spread = Math.min(0.62, 0.11 * (n - 1));
    const pierce = L >= 7 ? 2 : L >= 4 ? 1 : 0;
    for (let k = 0; k < n; k += 1) {
      const a = n === 1 ? 0 : -spread / 2 + (spread * k) / (n - 1);
      pushShot(run, run.x + (n === 1 ? 0 : (k - (n - 1) / 2) * 3), run.y - 10, Math.sin(a) * 540, -Math.cos(a) * 540, 1 * p, pierce);
    }
  }
  if (w.wing > 0 && run.cd.wing <= 0) {
    run.cd.wing = (0.36 - w.wing * 0.035) / run.rateMul;
    for (const side of [-1, 1]) {
      const wx = run.x + side * 30;
      pushShot(run, wx, run.y - 2, 0, -500, 1.2 * p, 0);
      if (w.wing >= 3) pushShot(run, wx, run.y - 2, side * 90, -490, 1.2 * p, 0);
      if (w.wing >= 5) pushShot(run, wx, run.y - 2, -side * 60, -495, 1.2 * p, 1);
    }
  }
  if (w.missile > 0 && run.cd.missile <= 0) {
    run.cd.missile = Math.max(0.45, 1.5 - w.missile * 0.18) / run.rateMul;
    const count = Math.min(4, 1 + Math.floor(w.missile / 2));
    for (let k = 0; k < count; k += 1) {
      const side = k % 2 === 0 ? -1 : 1;
      pushShot(run, run.x + side * 8, run.y, side * 160, -120, (3 + w.missile) * p, 0, 1, null);
    }
  }
  if (w.chain > 0 && run.cd.chain <= 0) {
    const first = nearest(run, run.x, run.y, 220);
    if (first) {
      run.cd.chain = Math.max(0.45, 1.05 - w.chain * 0.1) / run.rateMul;
      const hits = new Set<Enemy>();
      const points = [run.x, run.y - 6];
      let cur: Enemy | null = first;
      const jumps = 3 + w.chain * 2;
      for (let k = 0; k < jumps && cur; k += 1) {
        hits.add(cur);
        points.push(cur.x, cur.y);
        hurt(run, cur, (2 + w.chain * 0.6) * p);
        cur = nearest(run, cur.x, cur.y, 80, hits);
      }
      run.events.push({ type: "zap", points });
    }
  }
  if (w.nova > 0 && run.cd.nova <= 0 && run.nova === 0) {
    run.cd.nova = Math.max(1.6, 3.6 - w.nova * 0.35) / run.rateMul;
    run.nova = 8;
    run.novaMax = 70 + w.nova * 18;
    run.events.push({ type: "boom", x: run.x, y: run.y, r: run.novaMax, tone: 2 });
  }
  if (run.nova > 0) {
    const before = run.nova;
    run.nova += 360 * DT;
    const ring = (e: Enemy) => {
      const d = Math.hypot(e.x - run.x, e.y - run.y);
      if (d >= before - e.r && d < run.nova + e.r) hurt(run, e, (4 + run.weapons.nova * 1.5) * p);
    };
    query(run, run.x, run.y, run.nova, (e) => {
      ring(e);
    });
    if (run.boss && !run.boss.dead) ring(run.boss);
    if (run.nova >= run.novaMax) run.nova = 0;
  }
  if (w.laser > 0) {
    if (run.laserOn <= 0 && run.cd.laser <= 0) {
      run.cd.laser = Math.max(2.4, 5.2 - w.laser * 0.5) / run.rateMul;
      run.laserOn = 0.8 + w.laser * 0.08;
    }
    if (run.laserOn > 0) {
      run.laserOn -= DT;
      const half = laserHalfWidth(w.laser);
      const dps = (22 + w.laser * 7) * p;
      for (const e of run.enemies) {
        if (!e.dead && e.y < run.y && Math.abs(e.x - run.x) < half + e.r) hurt(run, e, dps * DT);
      }
      const b = run.boss;
      if (b && !b.dead && b.y < run.y && Math.abs(b.x - run.x) < half + b.r) hurt(run, b, dps * DT);
    }
  }
  if (w.orbit > 0) {
    run.orbitAngle += DT * (3.4 + w.orbit * 0.25);
    const n = w.orbit + 1;
    const rad = orbitRadius(w.orbit);
    for (let k = 0; k < n; k += 1) {
      const a = run.orbitAngle + (k / n) * Math.PI * 2;
      const bx = run.x + Math.cos(a) * rad;
      const by = run.y + Math.sin(a) * rad;
      query(run, bx, by, 9, (e) => {
        if (e.bladeCd <= 0) {
          e.bladeCd = 0.2;
          hurt(run, e, (2 + w.orbit * 0.8) * p);
        }
      });
      const b = run.boss;
      if (b && !b.dead && b.bladeCd <= 0 && Math.hypot(b.x - bx, b.y - by) < b.r + 9) {
        b.bladeCd = 0.2;
        hurt(run, b, (2 + w.orbit * 0.8) * p);
      }
    }
  }
}

export function laserHalfWidth(level: number): number {
  return 7 + level * 3;
}

export function orbitRadius(level: number): number {
  return 40 + level * 3;
}

// ─── Step ──────────────────────────────────────────────────────────────────

/** Where the ship should go (the component sets it from the finger; tests from the autopilot). */
export function steer(run: Run, x: number, y: number): void {
  run.x = Math.max(12, Math.min(W - 12, x));
  run.y = Math.max(SHIP_TOP, Math.min(H - 24, y));
}

export function isPaused(run: Run): boolean {
  return run.cards !== null;
}

export function step(run: Run): void {
  if (run.over || run.cards) return;
  run.tick += 1;
  run.time += DT;
  const spec = run.spec;

  // the clear fanfare: everything left goes up in a chain, then the stage ends
  if (run.won) {
    run.clearT += DT;
    collectGems(run, true);
    if (run.clearT >= 1.6) run.over = true;
    return;
  }

  if (run.inv > 0) run.inv -= DT;

  // spawning
  if (!run.bossSpawned) {
    const k = Math.min(1, run.time / spec.duration);
    run.spawnAcc += (spec.rate0 + (spec.rate1 - spec.rate0) * k) * DT;
    while (run.spawnAcc >= 1) {
      run.spawnAcc -= 1;
      makeEnemy(run, pickKind(run), 12 + run.rand() * (W - 24), -14 - run.rand() * 30, (run.rand() - 0.5) * 16);
    }
    run.waveAcc -= DT;
    if (run.waveAcc <= 0) {
      run.waveAcc = spec.waveEvery;
      spawnWave(run);
    }
    if (run.time >= spec.duration) spawnBoss(run);
  } else {
    // a thinner rain keeps coming while the boss is up
    run.spawnAcc += spec.rate0 * 0.6 * DT;
    while (run.spawnAcc >= 1) {
      run.spawnAcc -= 1;
      makeEnemy(run, pickKind(run), 12 + run.rand() * (W - 24), -14, 0);
    }
  }

  moveEnemies(run);
  buildGrid(run.enemies);
  fireWeapons(run);
  moveShots(run);
  moveFoeShots(run);
  touchShip(run);
  collectGems(run, false);

  // tidy up
  run.enemies = run.enemies.filter((e) => !e.dead);
  run.shots = run.shots.filter((s) => !s.dead);
  run.foeShots = run.foeShots.filter((s) => !s.dead);
  run.gems = run.gems.filter((g) => !g.dead);
  if (run.enemies.length > run.peakEnemies) run.peakEnemies = run.enemies.length;
  if (run.events.length > 400) run.events.splice(0, run.events.length - 400);

  if (run.boss?.dead) {
    run.boss = null;
    run.won = true;
    run.events.push({ type: "clear" });
    for (const e of run.enemies) kill(run, e);
    run.enemies = [];
    run.foeShots = [];
    run.coins += Math.round((30 + spec.stage * 6) * run.coinMul);
  }
  if (run.hearts <= 0) {
    run.over = true;
    run.won = false;
  }
}

function moveEnemies(run: Run): void {
  const dt = DT;
  for (const e of run.enemies) {
    if (e.flash > 0) e.flash -= dt;
    if (e.bladeCd > 0) e.bladeCd -= dt;
    e.t += dt;
    switch (e.kind) {
      case "bee": {
        if (e.mode === 0) {
          e.y += e.vy * dt;
          if (e.y > 70 + (e.phase / (Math.PI * 2)) * 180) {
            e.mode = 1;
            e.t = 0;
          }
        } else if (e.mode === 1) {
          e.x += Math.sin(e.t * 14) * 30 * dt;
          if (e.t > 0.9) {
            e.mode = 2;
            const dx = run.x - e.x;
            const dy = run.y - e.y;
            const d = Math.max(1, Math.hypot(dx, dy));
            const s = KINDS.bee.speed * 3 * run.spec.speedScale;
            e.vx = (dx / d) * s;
            e.vy = (dy / d) * s;
          }
        } else {
          e.x += e.vx * dt;
          e.y += e.vy * dt;
        }
        break;
      }
      case "wisp": {
        e.x += Math.sin(e.t * 2.6 + e.phase) * 70 * dt;
        e.y += e.vy * dt;
        if (e.t > 3.6 && e.phase < 3.2 && e.y > 0 && e.y < H * 0.55) {
          e.t = 0;
          aimShot(run, e.x, e.y, 95);
        }
        break;
      }
      case "bomber": {
        e.x += e.vx * dt + Math.sin(e.t + e.phase) * 12 * dt;
        e.y += e.vy * dt;
        // only some bombers shoot, and slowly: the swarm is the danger, not the bullets
        if (e.t > 6.5 && e.phase < 2.4 && e.y > 0 && e.y < H * 0.5) {
          e.t = 0;
          aimShot(run, e.x, e.y, 80);
        }
        break;
      }
      default: {
        // drift down, leaning a little towards the ship
        const lean = Math.max(-14, Math.min(14, (run.x - e.x) * 0.05));
        e.vx += (lean - e.vx) * 0.6 * dt;
        e.x += e.vx * dt + Math.sin(e.t * 1.7 + e.phase) * 8 * dt;
        e.y += e.vy * dt;
      }
    }
    if (e.x < -40) e.x = -40;
    if (e.x > W + 40) e.x = W + 40;
    // fallen off the bottom: back in at the top, so the swarm never thins out by itself
    if (e.y > H + 24) {
      e.y = -20;
      e.x = 12 + run.rand() * (W - 24);
      if (e.kind === "bee") {
        e.mode = 0;
        e.vx = 0;
        e.vy = KINDS.bee.speed * run.spec.speedScale;
      }
    }
  }

  const b = run.boss;
  if (b && !b.dead) {
    if (b.flash > 0) b.flash -= dt;
    if (b.bladeCd > 0) b.bladeCd -= dt;
    b.phase += dt;
    const targetY = run.spec.bigBoss ? 120 : 105;
    if (b.y < targetY) b.y += 60 * dt;
    b.x = W / 2 + Math.sin(b.phase * 0.55) * (W / 2 - b.r - 16);
    b.t -= dt;
    if (b.t <= 0 && b.y > 40) {
      b.t = run.spec.bigBoss ? 1.5 : 1.9;
      const n = run.spec.bigBoss ? 12 : 9;
      const off = b.phase;
      for (let k = 0; k < n; k += 1) {
        const a = off + (k / n) * Math.PI * 2;
        pushFoe(run, b.x, b.y, Math.cos(a) * 80, Math.sin(a) * 80 + 25, 5);
      }
      if (run.spec.bigBoss) aimShot(run, b.x, b.y, 120);
      if (run.spec.chapter >= 2) {
        // a small escort squad
        for (const side of [-1, 1]) makeEnemy(run, CHAPTER_KIND[run.spec.chapter], b.x + side * (b.r + 10), b.y);
      }
    }
  }
}

function pushFoe(run: Run, x: number, y: number, vx: number, vy: number, r = 4): void {
  if (run.foeShots.length >= MAX_FOE_SHOTS) return;
  run.foeShots.push({ x, y, vx, vy, r, dead: false });
}

function aimShot(run: Run, x: number, y: number, speed: number): void {
  const dx = run.x - x;
  const dy = run.y - y;
  const d = Math.max(1, Math.hypot(dx, dy));
  pushFoe(run, x, y, (dx / d) * speed, (dy / d) * speed, 4);
}

function moveShots(run: Run): void {
  const dt = DT;
  const b = run.boss;
  for (const s of run.shots) {
    if (s.dead) continue;
    s.life -= dt;
    if (s.type === 1) {
      // homing missile: find a target, turn towards it
      if (!s.target || s.target.dead) s.target = nearest(run, s.x, s.y, 400);
      if (s.target) {
        const dx = s.target.x - s.x;
        const dy = s.target.y - s.y;
        const d = Math.max(1, Math.hypot(dx, dy));
        s.vx += ((dx / d) * 420 - s.vx) * 5 * dt;
        s.vy += ((dy / d) * 420 - s.vy) * 5 * dt;
      } else s.vy -= 300 * dt;
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    if (s.y < -30 || s.y > H + 30 || s.x < -30 || s.x > W + 30 || s.life <= 0) {
      s.dead = true;
      continue;
    }
    if (s.type === 1) {
      let hit = false;
      query(run, s.x, s.y, 4, () => {
        hit = true;
        return true;
      });
      if (!hit && b && !b.dead && Math.hypot(b.x - s.x, b.y - s.y) < b.r + 4) hit = true;
      if (hit) {
        s.dead = true;
        run.events.push({ type: "boom", x: s.x, y: s.y, r: 34, tone: 0 });
        blast(run, s.x, s.y, 34, s.dmg);
      }
      continue;
    }
    query(run, s.x, s.y, 3, (e) => {
      hurt(run, e, s.dmg);
      if (s.pierce > 0) {
        s.pierce -= 1;
        return false;
      }
      s.dead = true;
      return true;
    });
    if (!s.dead && b && !b.dead && Math.hypot(b.x - s.x, b.y - s.y) < b.r + 3) {
      hurt(run, b, s.dmg);
      s.dead = true;
    }
  }
}

function moveFoeShots(run: Run): void {
  for (const f of run.foeShots) {
    f.x += f.vx * DT;
    f.y += f.vy * DT;
    if (f.y < -20 || f.y > H + 20 || f.x < -20 || f.x > W + 20) f.dead = true;
  }
}

function touchShip(run: Run): void {
  if (run.inv > 0) return;
  let hit = false;
  query(run, run.x, run.y, SHIP_R, () => {
    hit = true;
    return true;
  });
  const b = run.boss;
  if (!hit && b && !b.dead && Math.hypot(b.x - run.x, b.y - run.y) < b.r + SHIP_R) hit = true;
  if (!hit) {
    for (const f of run.foeShots) {
      if (!f.dead && Math.hypot(f.x - run.x, f.y - run.y) < f.r + SHIP_R - 2) {
        f.dead = true;
        hit = true;
        break;
      }
    }
  }
  if (!hit) return;
  run.hearts -= 1;
  run.hits += 1;
  run.inv = 1.4;
  run.events.push({ type: "hurt" });
  // a mercy blast clears the space around the ship
  run.events.push({ type: "boom", x: run.x, y: run.y, r: 70, tone: 3 });
  blast(run, run.x, run.y, 70, 6 * run.spec.hpScale);
  for (const f of run.foeShots) if (Math.hypot(f.x - run.x, f.y - run.y) < 90) f.dead = true;
}

function collectGems(run: Run, all: boolean): void {
  const m2 = run.magnet * run.magnet;
  for (const g of run.gems) {
    if (g.dead) continue;
    const dx = run.x - g.x;
    const dy = run.y - g.y;
    const d2 = dx * dx + dy * dy;
    g.age += DT;
    if (all || d2 < m2 || g.age > run.selfPull) g.pulled = true;
    if (g.pulled) {
      const d = Math.max(1, Math.sqrt(d2));
      const v = Math.min(d, (all ? 900 : 520) * DT);
      g.x += (dx / d) * v;
      g.y += (dy / d) * v;
      if (d < 10) {
        g.dead = true;
        gainXp(run, g.value);
      }
    } else {
      g.y += 22 * DT; // gems drift down slowly
      if (g.y > H + 10) g.dead = true;
    }
  }
}

function gainXp(run: Run, v: number): void {
  if (run.won) return;
  run.xp += v;
  while (run.xp >= xpForLevel(run.level)) {
    run.xp -= xpForLevel(run.level);
    run.level += 1;
    run.pendingLevels += 1;
    run.events.push({ type: "level" });
  }
  if (run.pendingLevels > 0 && !run.cards) run.cards = cardOptions(run);
}

export function starsFor(run: Run): number {
  if (!run.won) return 0;
  return run.hits <= 1 ? 3 : run.hits <= 4 ? 2 : 1;
}

/** Coins the run banks, cleared or not (rounded down). */
export function bankedCoins(run: Run): number {
  return Math.floor(run.coins);
}

// ─── Autopilot (tests and balance) ─────────────────────────────────────────

const CARD_PRIORITY: CardId[] = ["blaster", "laser", "orbit", "nova", "missile", "chain", "wing", "power", "rapid", "heal", "magnet", "coins"];

/**
 * A plain human-like pilot: picks the safest column near the bottom, stays low, and takes the first
 * card it likes. `skill` 0..1 is how far ahead it looks and how fast it reacts.
 */
export function autopilot(run: Run, skill = 0.6): void {
  if (run.cards) {
    let best = 0;
    let bi = Infinity;
    run.cards.forEach((c, i) => {
      const p = c.id === "heal" && run.hearts < run.maxHearts - 1 ? -1 : CARD_PRIORITY.indexOf(c.id);
      if (p < bi) {
        bi = p;
        best = i;
      }
    });
    chooseCard(run, best);
    return;
  }
  if (run.tick % 3 !== 0) return;
  const look = 80 + skill * 140;
  const columns = 18;
  let bestX = run.x;
  let bestScore = -Infinity;
  for (let c = 0; c < columns; c += 1) {
    const cx = 14 + ((W - 28) * c) / (columns - 1);
    let danger = 0;
    for (const e of run.enemies) {
      const dy = run.y - e.y;
      if (dy < -20 || dy > look) continue;
      const dx = Math.abs(e.x - cx);
      if (dx < 26 + e.r) danger += (1 - dy / look) * 3 + 1;
    }
    for (const f of run.foeShots) {
      const dy = run.y - f.y;
      if (dy < -10 || dy > look) continue;
      const px = f.x + (f.vx * dy) / Math.max(20, f.vy);
      if (Math.abs(px - cx) < 18) danger += 4;
    }
    if (run.boss) danger += Math.abs(run.boss.x - cx) < run.boss.r ? 0 : 0.3; // likes to sit under the boss
    const travel = Math.abs(cx - run.x) / W;
    const score = -danger - travel * 2;
    if (score > bestScore) {
      bestScore = score;
      bestX = cx;
    }
  }
  const reach = 6 + skill * 10;
  const nx = run.x + Math.max(-reach, Math.min(reach, bestX - run.x));
  steer(run, nx, H - 70);
}

/** Plays a whole stage with the autopilot. */
export function simulate(spec: StageSpec, meta: Meta = emptyMeta(), seed = 1, skill = 0.6, maxSeconds = 400): Run {
  const run = newRun(spec, meta, seed);
  const limit = Math.round(maxSeconds / DT);
  for (let k = 0; k < limit && !run.over; k += 1) {
    autopilot(run, skill);
    step(run);
    run.events.length = 0;
  }
  return run;
}

/** Meta levels a regular player would have bought by the time they reach a stage (for balance tests). */
export function typicalMeta(stage: number): Meta {
  const m = emptyMeta();
  const lv = (id: MetaId, per: number) => Math.min(META_MAX[id], Math.floor(stage * per));
  m.levels = { power: lv("power", 0.34), rapid: lv("rapid", 0.25), hull: lv("hull", 0.15), magnet: lv("magnet", 0.2), start: lv("start", 0.15), luck: lv("luck", 0.15) };
  return m;
}
