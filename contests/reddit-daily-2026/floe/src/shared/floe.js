// Floe: shared puzzle rules. Pure functions, used by the client (play), the server (verify) and tests.
//
// A level is a grid of cells:
//   '.' ice   '#' rock   's' snow (you stop on it)   'f' fish   'P' start
// The penguin slides in a straight line until the next cell is a rock or the edge of the floe,
// or until it lands on snow. Every fish it passes over is collected. Collect them all in the
// fewest slides.

export const DIRS = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0] };
export const DIR_KEYS = ['U', 'R', 'D', 'L'];
export const MAX_SIZE = 8;
export const MIN_SIZE = 4;
export const MAX_FISH = 6;
export const EPOCH_UTC = Date.UTC(2026, 11, 1); // Floe #1 = 1 Dec 2026 (UTC)

export function dayNumber(now = Date.now()) {
  return Math.floor((now - EPOCH_UTC) / 86400000) + 1;
}

export function dayLabel(day) {
  const d = new Date(EPOCH_UTC + (day - 1) * 86400000);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

// ---------- seeded random ----------
export function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- level parse / encode ----------
export function parseLevel(code) {
  if (typeof code !== 'string' || code.length > 100) return null;
  const rows = code.split('/');
  const h = rows.length;
  const w = rows[0]?.length ?? 0;
  if (h < MIN_SIZE || h > MAX_SIZE || w < MIN_SIZE || w > MAX_SIZE) return null;
  const cells = [];
  const fish = [];
  let start = -1;
  for (let y = 0; y < h; y++) {
    if (rows[y].length !== w) return null;
    for (let x = 0; x < w; x++) {
      const c = rows[y][x];
      const i = y * w + x;
      if (c === 'P') {
        if (start !== -1) return null;
        start = i;
        cells.push('.');
      } else if (c === 'f') {
        fish.push(i);
        cells.push('.');
      } else if (c === '.' || c === '#' || c === 's') {
        cells.push(c);
      } else return null;
    }
  }
  if (start === -1 || fish.length < 1 || fish.length > MAX_FISH) return null;
  return { w, h, cells, fish, start, code };
}

export function encodeLevel(w, h, cells, fish, start) {
  const rows = [];
  for (let y = 0; y < h; y++) {
    let r = '';
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      r += i === start ? 'P' : fish.includes(i) ? 'f' : cells[i];
    }
    rows.push(r);
  }
  return rows.join('/');
}

// ---------- rules ----------
// Slide from `pos` in direction `dir`. Returns the cells travelled (not including pos).
export function slidePath(level, pos, dir) {
  const [dx, dy] = DIRS[dir];
  const { w, h, cells } = level;
  let x = pos % w;
  let y = (pos - x) / w;
  const path = [];
  for (;;) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) break;
    const ni = ny * w + nx;
    if (cells[ni] === '#') break;
    x = nx;
    y = ny;
    path.push(ni);
    if (cells[ni] === 's') break;
  }
  return path;
}

export function fullMask(level) {
  return (1 << level.fish.length) - 1;
}

export function applyMove(level, state, dir) {
  const path = slidePath(level, state.pos, dir);
  if (!path.length) return null;
  let mask = state.mask;
  for (const c of path) {
    const fi = level.fish.indexOf(c);
    if (fi >= 0) mask |= 1 << fi;
  }
  return { pos: path[path.length - 1], mask, path };
}

// Replays a move string like "URDL". Returns { ok, moves } where ok means every fish was collected
// exactly at the end of the string (no extra moves after finishing, no dead moves).
export function verifySolution(level, moves) {
  if (typeof moves !== 'string' || moves.length < 1 || moves.length > 200) return { ok: false, moves: 0 };
  let state = { pos: level.start, mask: 0 };
  const full = fullMask(level);
  for (let i = 0; i < moves.length; i++) {
    if (state.mask === full) return { ok: false, moves: i };
    if (!DIRS[moves[i]]) return { ok: false, moves: i };
    const next = applyMove(level, state, moves[i]);
    if (!next) return { ok: false, moves: i };
    state = next;
  }
  return { ok: state.mask === full, moves: moves.length };
}

// Breadth-first search for the shortest solution. Returns { par, solution } or null if unsolvable.
export function solve(level) {
  const full = fullMask(level);
  const n = level.w * level.h;
  const key = (s) => s.mask * n + s.pos;
  const startState = { pos: level.start, mask: 0 };
  const prev = new Map([[key(startState), null]]);
  let frontier = [startState];
  while (frontier.length) {
    const next = [];
    for (const s of frontier) {
      for (const d of DIR_KEYS) {
        const t = applyMove(level, s, d);
        if (!t) continue;
        const k = key(t);
        if (prev.has(k)) continue;
        prev.set(k, { from: key(s), d });
        if (t.mask === full) {
          let sol = '';
          for (let cur = k; prev.get(cur); cur = prev.get(cur).from) sol = prev.get(cur).d + sol;
          return { par: sol.length, solution: sol };
        }
        next.push({ pos: t.pos, mask: t.mask });
      }
    }
    frontier = next;
  }
  return null;
}

export function stars(moves, par) {
  if (moves <= par) return 3;
  if (moves <= par + 2) return 2;
  return 1;
}

// ---------- generator ----------
function candidate(rand, size, fishCount) {
  const w = size;
  const h = size;
  const n = w * h;
  const cells = new Array(n).fill('.');
  const rocks = Math.round(n * (0.1 + rand() * 0.08));
  const snows = 1 + Math.floor(rand() * 3);
  const pick = () => Math.floor(rand() * n);
  for (let i = 0; i < rocks; i++) cells[pick()] = '#';
  for (let i = 0; i < snows; i++) {
    const p = pick();
    if (cells[p] === '.') cells[p] = 's';
  }
  let start = pick();
  for (let t = 0; t < 50 && cells[start] !== '.'; t++) start = pick();
  if (cells[start] !== '.') return null;

  // Cells the penguin can pass over, with the fewest slides needed to first touch them.
  const base = { w, h, cells, fish: [], start };
  const depth = new Map();
  const seen = new Set([start]);
  let frontier = [start];
  let dist = 0;
  while (frontier.length) {
    dist++;
    const next = [];
    for (const p of frontier) {
      for (const d of DIR_KEYS) {
        const path = slidePath(base, p, d);
        if (!path.length) continue;
        for (const c of path) if (!depth.has(c)) depth.set(c, dist);
        const end = path[path.length - 1];
        if (!seen.has(end)) {
          seen.add(end);
          next.push(end);
        }
      }
    }
    frontier = next;
  }
  // Prefer fish that are not handed to you on the first slide.
  const spots = [...depth.entries()].filter(([c]) => c !== start && cells[c] === '.');
  if (spots.length < fishCount + 2) return null;
  const fish = [];
  for (let t = 0; t < 200 && fish.length < fishCount; t++) {
    const [c, dpt] = spots[Math.floor(rand() * spots.length)];
    if (fish.includes(c)) continue;
    if (dpt < 2 && rand() < 0.75) continue;
    fish.push(c);
  }
  if (fish.length < fishCount) return null;
  const level = { w, h, cells, fish, start };
  const solved = solve(level);
  if (!solved) return null;
  return { ...level, par: solved.par, code: encodeLevel(w, h, cells, fish, start) };
}

// One deterministic level for (seed, size, fish count): the candidate whose par is closest to the
// target wins, so difficulty is steady from day to day.
export function generateLevel(seed, size, fishCount, targetPar) {
  const rand = rng(seed);
  let best = null;
  for (let i = 0; i < 400; i++) {
    const c = candidate(rand, size, fishCount);
    if (!c) continue;
    const miss = Math.abs(c.par - targetPar);
    if (!best || miss < best.miss) best = { ...c, miss };
    if (miss === 0) break;
  }
  return best;
}

export const DAILY_SHAPE = [
  { name: 'Pond', size: 6, fish: 3, par: 5 },
  { name: 'Lake', size: 7, fish: 4, par: 8 },
  { name: 'Glacier', size: 8, fish: 5, par: 11 },
];

// The three floes of a day. Same day => same floes for everyone.
export function dailyLevels(day) {
  return DAILY_SHAPE.map((s, i) => {
    const lv = generateLevel(day * 7919 + i * 104729 + 17, s.size, s.fish, s.par);
    return { code: lv.code, par: lv.par, name: s.name };
  });
}

// Result line people post in the comments. No spoilers: stars only.
export function shareText(title, results, totalMoves, totalPar, ms) {
  const starRow = results.map((r) => '⭐'.repeat(r.stars) + '▫️'.repeat(3 - r.stars)).join('  ');
  const diff = totalMoves - totalPar;
  const tag = diff <= 0 ? 'perfect' : `+${diff} over par`;
  return `${title}\n${starRow}\n${totalMoves} slides (${tag}) in ${formatTime(ms)} 🐧`;
}

export function formatTime(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
