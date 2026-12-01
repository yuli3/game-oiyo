import { navigateTo, showShareSheet } from '@devvit/web/client';
import {
  DIRS,
  applyMove,
  encodeLevel,
  formatTime,
  fullMask,
  parseLevel,
  shareText,
  solve,
  stars,
} from '../shared/floe.js';
import {
  boardGeom,
  cellCenter,
  drawFish,
  drawFloe,
  drawPenguin,
  drawPieces,
  drawSky,
  drawStatic,
  drawTrails,
} from './draw.js';

const $ = (id) => document.getElementById(id);
const screens = ['home', 'game', 'result', 'carve'];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DPR = Math.min(2, window.devicePixelRatio || 1);

let data; // /api/init payload
let levels = []; // parsed levels with par + name
let levelIndex = 0;
let solutions = [];
let startedAt = 0;
let finished; // result payload
let clockTimer;

function show(name) {
  for (const s of screens) $(s).hidden = s !== name;
  if (name === 'game') resizeBoard();
  if (name === 'carve') resizeCarve();
}

let toastTimer;
function toast(msg, ms = 2600) {
  const el = $('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), ms);
}

async function api(path, body) {
  const res = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json.error || `http-${res.status}`), { code: json.error, status: res.status, data: json });
  return json;
}

function store(key, value) {
  try {
    if (value === undefined) return JSON.parse(localStorage.getItem(key) ?? 'null');
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage can be blocked inside the Reddit web view; the game works without it */
  }
  return null;
}

// ---------- sound ----------
let actx;
let muted = store('floe-muted') === true;
function tone(freq, dur, type = 'sine', vol = 0.08, slideTo) {
  if (muted) return;
  try {
    actx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    const o = actx.createOscillator();
    const g = actx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, actx.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, actx.currentTime + dur);
    g.gain.setValueAtTime(vol, actx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
    o.connect(g).connect(actx.destination);
    o.start();
    o.stop(actx.currentTime + dur);
  } catch {
    /* no audio available */
  }
}
const sfx = {
  slide: () => tone(520, 0.16, 'triangle', 0.05, 240),
  bump: () => tone(130, 0.09, 'square', 0.05, 70),
  snow: () => tone(300, 0.12, 'sine', 0.06, 180),
  fish: (n) => tone(660 + n * 110, 0.14, 'sine', 0.09, 990 + n * 110),
  win: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.08), i * 90)),
  tap: () => tone(440, 0.05, 'sine', 0.04),
};

// ---------- sky ----------
const sky = $('sky');
const skyCtx = sky.getContext('2d');
function resizeSky() {
  sky.width = Math.round(innerWidth * Math.min(DPR, 1.5));
  sky.height = Math.round(innerHeight * Math.min(DPR, 1.5));
}

// ---------- game state ----------
const board = $('board');
const bctx = board.getContext('2d');
let level; // current parsed level
let geom;
let state; // { pos, mask }
let history = []; // [{pos, mask, trailsLen}]
let moveStr = '';
let trails = [];
let particles = [];
let anim = null; // active slide animation
let queued = null;
let facing = 'D';
let squash = 1;
let shake = 0;
let happyUntil = 0;
let levelDone = false;
let hintShown = false;

function resizeBoard() {
  const wrap = $('board-wrap');
  const w = wrap.clientWidth;
  const h = wrap.clientHeight;
  if (!w || !h || !level) return;
  const side = Math.min(w, h, 560);
  board.style.width = `${side}px`;
  board.style.height = `${side}px`;
  board.width = Math.round(side * DPR);
  board.height = Math.round(side * DPR);
  geom = boardGeom(level, board.width, board.height);
}

function loadLevel(i) {
  levelIndex = i;
  level = levels[i];
  state = { pos: level.start, mask: 0 };
  history = [];
  moveStr = '';
  trails = [];
  particles = [];
  anim = null;
  queued = null;
  facing = 'D';
  levelDone = false;
  $('level-name').textContent = levels.length > 1 ? `${level.name} · ${i + 1}/${levels.length}` : level.name;
  $('par').textContent = level.par;
  $('dots').innerHTML = levels.length > 1 ? levels.map((_, k) => `<i class="${k < i ? 'done' : k === i ? 'on' : ''}"></i>`).join('') : '';
  updateHud();
  resizeBoard();
}

function updateHud() {
  $('moves').textContent = moveStr.length;
  $('moves').parentElement.classList.toggle('over', moveStr.length > level.par);
  $('undo').classList.toggle('off', !history.length);
}

function burst(x, y, n, color, speed = 1) {
  if (reduceMotion) n = Math.min(n, 4);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (0.5 + Math.random()) * geom.cs * 2.2 * speed;
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - geom.cs, life: 0.5 + Math.random() * 0.4, age: 0, color, r: geom.cs * (0.03 + Math.random() * 0.05) });
  }
}

function tryMove(dir) {
  if (levelDone || !level) return;
  if (anim) {
    queued = dir;
    return;
  }
  const next = applyMove(level, state, dir);
  facing = dir;
  if (!next) {
    squash = 0.86;
    shake = 0.25;
    sfx.bump();
    return;
  }
  history.push({ pos: state.pos, mask: state.mask, trails: trails.length });
  moveStr += dir;
  const cells = [state.pos, ...next.path];
  anim = { dir, cells, t: 0, dur: Math.min(0.42, 0.09 + next.path.length * 0.055), from: state.pos, to: next.pos, maskBefore: state.mask, maskAfter: next.mask, eaten: state.mask };
  sfx.slide();
  hintShown = true;
  updateHud();
}

function finishSlide() {
  const a = anim;
  anim = null;
  state = { pos: a.to, mask: a.maskAfter };
  trails.push({ from: a.from, to: a.to });
  const [x, y] = cellCenter(level, geom, a.to);
  squash = 0.8;
  shake = 0.35;
  if (level.cells[a.to] === 's') {
    sfx.snow();
    burst(x, y, 12, '#ffffff', 0.6);
  } else {
    sfx.bump();
    burst(x + DIRS[a.dir][0] * geom.cs * 0.35, y + DIRS[a.dir][1] * geom.cs * 0.35, 8, '#dff4ff', 0.7);
  }
  if (state.mask === fullMask(level)) return completeLevel();
  if (queued) {
    const q = queued;
    queued = null;
    tryMove(q);
  }
}

function undo() {
  if (anim || levelDone || !history.length) return;
  const h = history.pop();
  state = { pos: h.pos, mask: h.mask };
  trails.length = h.trails;
  moveStr = moveStr.slice(0, -1);
  sfx.tap();
  updateHud();
}

function restart() {
  if (levelDone) return;
  sfx.tap();
  loadLevel(levelIndex);
}

function completeLevel() {
  levelDone = true;
  queued = null;
  happyUntil = performance.now() + 1400;
  const n = moveStr.length;
  const st = stars(n, level.par);
  solutions[levelIndex] = moveStr;
  store(progressKey(), { solutions, startedAt });
  sfx.win();
  const [x, y] = cellCenter(level, geom, state.pos);
  burst(x, y, 40, '#ffd36b', 1.3);
  burst(x, y, 30, '#ffffff', 1);
  const banner = $('banner');
  const label = n <= level.par ? 'Perfect!' : n <= level.par + 2 ? 'Nice sliding' : 'Fish dinner';
  banner.innerHTML = `${'⭐'.repeat(st)}<small>${label} · ${n} slides, par ${level.par}</small>`;
  banner.hidden = false;
  setTimeout(() => {
    banner.hidden = true;
    if (levelIndex + 1 < levels.length) loadLevel(levelIndex + 1);
    else finishAll();
  }, 1500);
}

function progressKey() {
  return `floe-progress-${data.puzzle.id}`;
}

async function finishAll() {
  clearInterval(clockTimer);
  const ms = Date.now() - startedAt;
  let payload;
  try {
    payload = await api('/api/finish', { solutions, ms });
  } catch (err) {
    console.error(err);
    // Offline or server hiccup: still show the player their own result.
    const results = levels.map((lv, i) => ({ moves: solutions[i].length, par: lv.par, stars: stars(solutions[i].length, lv.par) }));
    payload = { saved: false, result: { results, moves: results.reduce((a, r) => a + r.moves, 0), par: results.reduce((a, r) => a + r.par, 0), ms }, board: data.board, offline: true };
  }
  finished = payload;
  if (payload.streak) data.streak = payload.streak;
  data.mine = payload.result;
  data.board = payload.board;
  showResult();
}

// ---------- result ----------
function showResult() {
  const r = data.mine;
  const b = data.board ?? { total: 0, top: [], hist: {} };
  $('res-title').textContent = data.puzzle.kind === 'daily' ? `${data.puzzle.title} · ${data.puzzle.date}` : data.puzzle.title;
  $('res-stars').innerHTML = r.results
    .map((x, i) => `<span><b>${'★'.repeat(x.stars)}<i>${'★'.repeat(3 - x.stars)}</i></b>${levels[i]?.name ?? ''} ${x.moves}/${x.par}</span>`)
    .join('');
  $('res-moves').textContent = r.moves;
  const diff = r.moves - r.par;
  const pill = $('res-diff');
  pill.textContent = diff <= 0 ? 'perfect' : `+${diff} over par`;
  pill.classList.toggle('warn', diff > 0);
  $('res-time').textContent = formatTime(r.ms);

  const rank = $('res-rank');
  if (b.rank) {
    const beat = b.total > 1 ? Math.round(((b.total - b.rank) / (b.total - 1)) * 100) : 100;
    rank.textContent = `#${b.rank} of ${b.total} penguin${b.total === 1 ? '' : 's'}${b.total > 1 ? ` · ahead of ${beat}%` : ' · first one in!'}`;
  } else if (!data.username) {
    rank.textContent = 'Log in to Reddit to join the leaderboard';
  } else if (finished?.offline) {
    rank.textContent = 'Could not reach the leaderboard';
  } else rank.textContent = `${b.total} penguin${b.total === 1 ? '' : 's'} finished`;

  // histogram of "over par" across the community
  const keys = Object.keys(b.hist ?? {}).map(Number);
  const hist = $('hist');
  if (keys.length) {
    const lo = Math.min(0, ...keys);
    const hi = Math.min(Math.max(6, ...keys, diff), lo + 11);
    const max = Math.max(...Object.values(b.hist));
    let html = '';
    for (let k = lo; k <= hi; k++) {
      let c = b.hist[k] ?? 0;
      if (k === hi) for (const kk of keys) if (kk > hi) c += b.hist[kk];
      const mine = Math.min(diff, hi) === k;
      html += `<div class="${mine ? 'me' : ''}"><i style="height:${Math.round((c / max) * 100)}%"></i>${k === hi && keys.some((x) => x > hi) ? `${k}+` : k === 0 ? 'par' : `+${k}`}</div>`;
    }
    hist.innerHTML = html;
    hist.hidden = false;
  } else hist.hidden = true;

  $('top').innerHTML = (b.top ?? [])
    .map((t, i) => `<li class="${t.name === data.username ? 'me' : ''}"><span>${i + 1}</span><span>u/${escapeHtml(t.name)}</span><span>${t.moves}</span><span>${formatTime(t.ms)}</span></li>`)
    .join('');

  const s = data.streak ?? { cur: 0, best: 0 };
  const notes = [];
  if (data.puzzle.kind === 'daily' && s.cur > 0) notes.push(`🔥 ${s.cur}-day streak (best ${s.best})`);
  if (finished?.already) notes.push('Your first finish is the one that counts');
  if (data.puzzle.kind === 'daily' && data.puzzle.isToday) notes.push('New floes at 00:00 UTC');
  $('res-note').textContent = notes.join(' · ') || ' ';
  $('share').disabled = false;
  $('share').textContent = data.username ? 'Post my result' : 'Share result';
  show('result');
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

async function share() {
  sfx.tap();
  const r = data.mine;
  const text = shareText(data.puzzle.title, r.results, r.moves, r.par, r.ms);
  $('share').disabled = true;
  try {
    if (data.username) {
      const out = await api('/api/share', {});
      if (out.posted) return toast('Posted to the comments 🐧');
      if (out.already) return toast('You already posted your result here');
    }
  } catch (err) {
    console.error(err);
  }
  $('share').disabled = false;
  try {
    await showShareSheet({ title: data.puzzle.title, text });
  } catch {
    try {
      await navigator.clipboard.writeText(text);
      toast('Result copied. Paste it in the comments!');
    } catch {
      toast(text.replaceAll('\n', ' · '), 6000);
    }
  }
}

// ---------- home ----------
function showHome() {
  const p = data.puzzle;
  $('home-sub').textContent = p.kind === 'daily' ? `#${p.day} · ${p.date}${p.isToday ? '' : ' · archive'}` : `“${p.title}”${p.by ? ` carved by u/${p.by}` : ''} · par ${p.levels[0].par}`;
  const total = data.board?.total ?? 0;
  const bits = [];
  if (total) bits.push(`${total} penguin${total === 1 ? '' : 's'} finished`);
  if (data.streak?.cur) bits.push(`🔥 ${data.streak.cur}-day streak`);
  if (!data.username) bits.push('Log in to rank');
  $('home-meta').textContent = bits.join(' · ') || 'Be the first penguin in!';
  $('play').textContent = data.mine ? 'See my result' : store(progressKey())?.solutions?.length ? 'Continue' : 'Play';
  drawStatic($('preview'), levels[0], 0);
  show('home');
}

async function play() {
  sfx.tap();
  if (data.mine) return showResult();
  const saved = store(progressKey());
  solutions = Array.isArray(saved?.solutions) ? saved.solutions.slice(0, levels.length) : [];
  startedAt = saved?.startedAt || Date.now();
  try {
    const s = await api('/api/start', {});
    if (s.startedAt) startedAt = Math.min(startedAt, s.startedAt) || s.startedAt;
  } catch (err) {
    console.error(err);
  }
  store(progressKey(), { solutions, startedAt });
  show('game');
  loadLevel(Math.min(solutions.length, levels.length - 1));
  clearInterval(clockTimer);
  const tick = () => ($('clock').textContent = formatTime(Date.now() - startedAt));
  tick();
  clockTimer = setInterval(tick, 500);
}

// ---------- frame loop ----------
let last = performance.now();
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  const t = nowMs / 1000;
  drawSky(skyCtx, sky.width, sky.height, reduceMotion ? 0 : t);
  if (!$('game').hidden && level && geom) drawGame(t, dt);
  if (!$('home').hidden && levels[0] && !reduceMotion) drawStatic($('preview'), levels[0], t);
  if (!$('carve').hidden) drawCarve(t);
  requestAnimationFrame(frame);
}

function drawGame(t, dt) {
  const ctx = bctx;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, board.width, board.height);
  shake = Math.max(0, shake - dt * 2.4);
  squash += (1 - squash) * Math.min(1, dt * 12);
  if (shake > 0 && !reduceMotion) ctx.translate((Math.random() - 0.5) * shake * geom.cs * 0.12, (Math.random() - 0.5) * shake * geom.cs * 0.12);

  drawFloe(ctx, level, geom, t);
  drawTrails(ctx, level, geom, trails);

  let px;
  let py;
  let stretch = squash;
  let mask = state.mask;
  if (anim) {
    anim.t += dt / anim.dur;
    const k = Math.min(1, anim.t);
    const e = 1 - (1 - k) * (1 - k); // ease-out
    const [x0, y0] = cellCenter(level, geom, anim.from);
    const [x1, y1] = cellCenter(level, geom, anim.to);
    px = x0 + (x1 - x0) * e;
    py = y0 + (y1 - y0) * e;
    stretch = 1 + 0.16 * Math.sin(k * Math.PI);
    // eat fish the moment the penguin reaches them
    const progress = e * (anim.cells.length - 1);
    mask = anim.eaten;
    for (let i = 1; i <= Math.floor(progress + 0.35) && i < anim.cells.length; i++) {
      const fi = level.fish.indexOf(anim.cells[i]);
      if (fi >= 0 && !(mask & (1 << fi))) {
        mask |= 1 << fi;
        const [fx, fy] = cellCenter(level, geom, anim.cells[i]);
        burst(fx, fy, 14, '#ffb23e', 0.9);
        let n = 0;
        for (let m = mask; m; m >>= 1) n += m & 1;
        sfx.fish(n);
      }
    }
    anim.eaten = mask;
    // live skate mark
    drawTrails(ctx, level, geom, [{ from: anim.from, to: anim.from }]);
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = geom.cs * 0.035;
    ctx.beginPath();
    ctx.moveTo(x0, y0 + geom.cs * 0.26);
    ctx.lineTo(px, py + geom.cs * 0.26);
    ctx.stroke();
    if (Math.random() < 0.7 && !reduceMotion) particles.push({ x: px, y: py + geom.cs * 0.25, vx: (Math.random() - 0.5) * geom.cs, vy: -Math.random() * geom.cs * 0.6, life: 0.3, age: 0, color: '#ffffff', r: geom.cs * 0.03 });
  } else {
    [px, py] = cellCenter(level, geom, state.pos);
  }

  drawPieces(ctx, level, geom, t, mask);
  drawPenguin(ctx, px, py - (performance.now() < happyUntil ? Math.abs(Math.sin(t * 9)) * geom.cs * 0.14 : 0), geom.cs, facing, stretch, t, performance.now() < happyUntil);

  // particles
  for (const p of particles) {
    p.age += dt;
    p.vy += geom.cs * 6 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  particles = particles.filter((p) => p.age < p.life);

  // first-move hint: arrows around the penguin
  if (!hintShown && !anim && levelIndex === 0 && !moveStr) {
    ctx.fillStyle = `rgba(255,255,255,${0.55 + 0.35 * Math.sin(t * 4)})`;
    for (const [d, [dx, dy]] of Object.entries(DIRS)) {
      if (!applyMove(level, state, d)) continue;
      const ax = px + dx * geom.cs * 0.72;
      const ay = py + dy * geom.cs * 0.72;
      const s = geom.cs * 0.13;
      ctx.beginPath();
      ctx.moveTo(ax + dx * s, ay + dy * s);
      ctx.lineTo(ax - dx * s + dy * s, ay - dy * s + dx * s);
      ctx.lineTo(ax - dx * s - dy * s, ay - dy * s - dx * s);
      ctx.closePath();
      ctx.fill();
    }
  }

  if (anim && anim.t >= 1) finishSlide();
}

// ---------- input ----------
let touch;
function onDown(e) {
  touch = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
}
function onUp(e) {
  if (!touch || touch.id !== e.pointerId) return;
  const dx = e.clientX - touch.x;
  const dy = e.clientY - touch.y;
  touch = null;
  const dist = Math.hypot(dx, dy);
  if (dist < 18) {
    // tap: slide toward the tapped side of the penguin
    if (!geom || !level) return;
    const r = board.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
    const [px, py] = cellCenter(level, geom, state.pos);
    const tx = (e.clientX - r.left) * DPR - px;
    const ty = (e.clientY - r.top) * DPR - py;
    if (Math.hypot(tx, ty) < geom.cs * 0.45) return;
    return tryMove(Math.abs(tx) > Math.abs(ty) ? (tx > 0 ? 'R' : 'L') : ty > 0 ? 'D' : 'U');
  }
  tryMove(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : dy > 0 ? 'D' : 'U');
}
$('board-wrap').addEventListener('pointerdown', onDown);
$('board-wrap').addEventListener('pointerup', onUp);
$('board-wrap').addEventListener('pointercancel', () => (touch = null));
addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) return;
  if ($('game').hidden) {
    if (!$('home').hidden && (e.key === 'Enter' || e.key === ' ')) play();
    return;
  }
  const map = { ArrowUp: 'U', ArrowDown: 'D', ArrowLeft: 'L', ArrowRight: 'R', w: 'U', s: 'D', a: 'L', d: 'R', W: 'U', S: 'D', A: 'L', D: 'R' };
  if (map[e.key]) {
    e.preventDefault();
    tryMove(map[e.key]);
  } else if (e.key === 'z' || e.key === 'u' || e.key === 'Backspace') undo();
  else if (e.key === 'r') restart();
});
$('undo').onclick = undo;
$('restart').onclick = restart;
$('mute').onclick = () => {
  muted = !muted;
  store('floe-muted', muted);
  $('mute').classList.toggle('off', muted);
  if (!muted) sfx.tap();
};
$('mute').classList.toggle('off', muted);
$('play').onclick = play;
$('share').onclick = share;

// ---------- carve (level editor) ----------
const carve = { size: 6, cells: [], fish: [], start: -1, tool: '#', par: null };
const cboard = $('carve-board');
const cctx = cboard.getContext('2d');
let cgeom;

function carveLevel() {
  return { w: carve.size, h: carve.size, cells: carve.cells, fish: carve.fish, start: carve.start };
}
function resetCarve(size) {
  carve.size = size;
  carve.cells = new Array(size * size).fill('.');
  carve.fish = [];
  carve.start = Math.floor(size / 2) * size + Math.floor(size / 2);
  $('carve-size').textContent = `${size}×${size}`;
  checkCarve();
  resizeCarve();
}
function resizeCarve() {
  const wrap = $('carve-wrap');
  const side = Math.min(wrap.clientWidth, wrap.clientHeight, 480);
  if (!side) return;
  cboard.style.width = `${side}px`;
  cboard.style.height = `${side}px`;
  cboard.width = Math.round(side * DPR);
  cboard.height = Math.round(side * DPR);
  cgeom = boardGeom(carveLevel(), cboard.width, cboard.height);
}
function checkCarve() {
  const pill = $('carve-par');
  const post = $('carve-post');
  carve.par = null;
  if (!carve.fish.length) {
    pill.textContent = 'add a fish';
    pill.classList.add('warn');
    post.disabled = true;
    return;
  }
  const solved = solve(carveLevel());
  if (!solved) {
    pill.textContent = 'not solvable yet';
    pill.classList.add('warn');
    post.disabled = true;
  } else if (solved.par < 3) {
    pill.textContent = `par ${solved.par} · too easy`;
    pill.classList.add('warn');
    post.disabled = true;
  } else {
    carve.par = solved.par;
    pill.textContent = `par ${solved.par} · ready`;
    pill.classList.remove('warn');
    post.disabled = !data?.username;
  }
}
function paint(e) {
  if (!cgeom) return;
  const r = cboard.getBoundingClientRect();
  const x = Math.floor(((e.clientX - r.left) * DPR - cgeom.ox) / cgeom.cs);
  const y = Math.floor(((e.clientY - r.top) * DPR - cgeom.oy) / cgeom.cs);
  if (x < 0 || y < 0 || x >= carve.size || y >= carve.size) return;
  const i = y * carve.size + x;
  if (i === carve.lastPainted && e.type === 'pointermove') return;
  carve.lastPainted = i;
  const t = carve.tool;
  const clear = () => {
    carve.cells[i] = '.';
    carve.fish = carve.fish.filter((f) => f !== i);
  };
  if (t === 'P') {
    clear();
    carve.start = i;
  } else if (i === carve.start) {
    return toast('Move the penguin with the 🐧 brush');
  } else if (t === 'f') {
    const had = carve.fish.includes(i);
    clear();
    if (!had) {
      if (carve.fish.length >= 6) return toast('Six fish is plenty');
      carve.fish.push(i);
    }
  } else if (t === '.') clear();
  else {
    const same = carve.cells[i] === t;
    clear();
    if (!same || e.type === 'pointermove') carve.cells[i] = t;
  }
  sfx.tap();
  checkCarve();
}
let painting = false;
cboard.addEventListener('pointerdown', (e) => {
  painting = true;
  carve.lastPainted = -1;
  paint(e);
});
cboard.addEventListener('pointermove', (e) => painting && (carve.tool === '#' || carve.tool === '.') && paint(e));
addEventListener('pointerup', () => (painting = false));

function drawCarve(t) {
  if (!cgeom) return;
  const lv = carveLevel();
  cctx.setTransform(1, 0, 0, 1, 0, 0);
  cctx.clearRect(0, 0, cboard.width, cboard.height);
  drawFloe(cctx, lv, cgeom, t);
  drawPieces(cctx, lv, cgeom, t, 0);
  const [px, py] = cellCenter(lv, cgeom, lv.start);
  drawPenguin(cctx, px, py, cgeom.cs, 'D', 1, t);
  void drawFish;
}
for (const b of document.querySelectorAll('.tool[data-tool]')) {
  b.onclick = () => {
    carve.tool = b.dataset.tool;
    document.querySelectorAll('.tool[data-tool]').forEach((x) => x.classList.toggle('on', x === b));
    sfx.tap();
  };
}
$('carve-size').onclick = () => resetCarve(carve.size >= 8 ? 5 : carve.size + 1);
function openCarve() {
  sfx.tap();
  show('carve');
  if (!carve.cells.length) resetCarve(6);
  else resizeCarve();
  $('carve-note').textContent = data.username ? 'Tap cells to paint. It must be solvable in 3 or more slides.' : 'Log in to Reddit to post your floe.';
}
$('carve-open').onclick = openCarve;
$('carve-open2').onclick = openCarve;
$('carve-back').onclick = () => (data.mine ? showResult() : showHome());
$('carve-post').onclick = async () => {
  const lv = carveLevel();
  const code = encodeLevel(lv.w, lv.h, lv.cells, lv.fish, lv.start);
  $('carve-post').disabled = true;
  $('carve-note').textContent = 'Posting your floe…';
  try {
    const out = await api('/api/carve', { code, title: $('carve-title').value });
    $('carve-note').textContent = `Posted! Par ${out.par}. Opening it…`;
    toast('Your floe is live 🧊');
    if (out.url) {
      try {
        navigateTo(out.url.startsWith('http') ? out.url : `https://reddit.com${out.url}`);
      } catch (err) {
        console.error(err);
      }
    }
  } catch (err) {
    const msg = { 'daily-limit': 'You can post three floes a day. Come back tomorrow!', unsolvable: 'That floe cannot be solved yet.', 'too-easy': 'Make it a little harder (3+ slides).', 'signed-out': 'Log in to Reddit to post your floe.' }[err.code];
    $('carve-note').textContent = msg ?? 'Could not post it. Try again in a moment.';
    $('carve-post').disabled = false;
  }
};

// ---------- boot ----------
addEventListener('resize', () => {
  resizeSky();
  resizeBoard();
  if (!$('carve').hidden) resizeCarve();
});

async function boot() {
  resizeSky();
  requestAnimationFrame(frame);
  try {
    data = await api('/api/init');
  } catch (err) {
    console.error(err);
    $('home-sub').textContent = 'Could not load today’s floes. Pull to refresh.';
    return;
  }
  levels = data.puzzle.levels.map((l) => ({ ...parseLevel(l.code), par: l.par, name: l.name }));
  showHome();
}
boot();
