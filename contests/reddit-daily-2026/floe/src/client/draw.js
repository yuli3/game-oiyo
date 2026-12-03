// Floe drawing: everything is painted on canvas, no image files.

const TAU = Math.PI * 2;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Stable per-cell pseudo random, so rocks and ice sheen do not flicker between frames.
function hash(i, salt = 0) {
  let h = (i + 1) * 374761393 + salt * 668265263;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// ---------- night sky with aurora ----------
export function drawSky(ctx, w, h, t) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#061427');
  g.addColorStop(0.55, '#0b2c4a');
  g.addColorStop(1, '#0d4560');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // stars
  for (let i = 0; i < 60; i++) {
    const x = hash(i, 1) * w;
    const y = hash(i, 2) * h * 0.6;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.8 + i));
    ctx.globalAlpha = tw * 0.8;
    ctx.fillStyle = '#fff';
    ctx.fillRect(x, y, hash(i, 3) < 0.2 ? 2 : 1, hash(i, 3) < 0.2 ? 2 : 1);
  }
  // aurora ribbons
  ctx.globalCompositeOperation = 'lighter';
  const cols = ['rgba(90,255,190,', 'rgba(110,170,255,', 'rgba(190,120,255,'];
  for (let b = 0; b < 3; b++) {
    ctx.beginPath();
    const base = h * (0.12 + b * 0.07);
    ctx.moveTo(0, base);
    for (let x = 0; x <= w; x += 16) {
      const y = base + Math.sin(x * 0.008 + t * 0.25 + b * 1.7) * 18 + Math.sin(x * 0.021 - t * 0.18 + b) * 9;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, base + 90);
    ctx.lineTo(0, base + 90);
    ctx.closePath();
    const ag = ctx.createLinearGradient(0, base - 20, 0, base + 90);
    ag.addColorStop(0, cols[b] + '0.20)');
    ag.addColorStop(1, cols[b] + '0)');
    ctx.fillStyle = ag;
    ctx.globalAlpha = 1;
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}

// ---------- pieces ----------
function drawRock(ctx, cx, cy, cs, i) {
  const r = cs * 0.4;
  ctx.fillStyle = 'rgba(10,40,70,0.28)';
  ctx.beginPath();
  ctx.ellipse(cx + cs * 0.04, cy + cs * 0.24, r * 1.05, r * 0.42, 0, 0, TAU);
  ctx.fill();
  const pts = 7;
  ctx.beginPath();
  for (let k = 0; k < pts; k++) {
    const a = (k / pts) * TAU - Math.PI / 2;
    const rad = r * (0.82 + hash(i, k + 10) * 0.3);
    const x = cx + Math.cos(a) * rad;
    const y = cy + Math.sin(a) * rad * 0.86 + cs * 0.03;
    if (k) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.closePath();
  const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  g.addColorStop(0, '#8fa3b8');
  g.addColorStop(1, '#4b5d75');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, cs * 0.035);
  ctx.strokeStyle = '#2c3a50';
  ctx.stroke();
  // snow cap
  ctx.fillStyle = '#f4fbff';
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.08, cy - r * 0.42, r * 0.62, r * 0.3, -0.15, 0, TAU);
  ctx.fill();
}

function drawSnow(ctx, cx, cy, cs, i) {
  ctx.fillStyle = 'rgba(40,90,140,0.18)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + cs * 0.08, cs * 0.42, cs * 0.3, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * TAU + hash(i, 40) * 2;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * cs * 0.2, cy + Math.sin(a) * cs * 0.13, cs * 0.2, 0, TAU);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, cs * 0.24, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(150,200,235,0.55)';
  for (let k = 0; k < 4; k++) {
    ctx.beginPath();
    ctx.arc(cx + (hash(i, 50 + k) - 0.5) * cs * 0.5, cy + (hash(i, 60 + k) - 0.5) * cs * 0.3, cs * 0.025, 0, TAU);
    ctx.fill();
  }
}

export function drawFish(ctx, cx, cy, cs, t, i) {
  const bob = Math.sin(t * 3 + i * 1.3) * cs * 0.04;
  const wag = Math.sin(t * 7 + i) * 0.35;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.rotate(-0.25 + Math.sin(t * 2 + i) * 0.08);
  const L = cs * 0.3;
  ctx.fillStyle = 'rgba(10,40,70,0.22)';
  ctx.beginPath();
  ctx.ellipse(0, cs * 0.2 - bob, L * 0.9, L * 0.28, 0, 0, TAU);
  ctx.fill();
  // tail
  ctx.fillStyle = '#ff8a2a';
  ctx.beginPath();
  ctx.moveTo(-L * 0.75, 0);
  ctx.lineTo(-L * 1.35, -L * 0.5 + wag * L * 0.3);
  ctx.lineTo(-L * 1.35, L * 0.5 + wag * L * 0.3);
  ctx.closePath();
  ctx.fill();
  // body
  const g = ctx.createLinearGradient(0, -L * 0.5, 0, L * 0.5);
  g.addColorStop(0, '#ffc24a');
  g.addColorStop(1, '#ff7a1f');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, 0, L, L * 0.56, 0, 0, TAU);
  ctx.fill();
  ctx.lineWidth = Math.max(1.2, cs * 0.03);
  ctx.strokeStyle = '#a4470a';
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(L * 0.5, -L * 0.12, L * 0.17, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#231302';
  ctx.beginPath();
  ctx.arc(L * 0.55, -L * 0.12, L * 0.09, 0, TAU);
  ctx.fill();
  ctx.restore();
}

// dir: 'U' | 'D' | 'L' | 'R'. stretch > 1 while sliding, < 1 right after a bump.
export function drawPenguin(ctx, cx, cy, cs, dir, stretch = 1, t = 0, happy = false) {
  const r = cs * 0.36;
  const horiz = dir === 'L' || dir === 'R';
  const sx = horiz ? stretch : 2 - stretch;
  const sy = horiz ? 2 - stretch : stretch;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = 'rgba(10,40,70,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.82, r * 0.95 * sx, r * 0.3, 0, 0, TAU);
  ctx.fill();
  ctx.scale(sx, sy);
  const flip = dir === 'L' ? -1 : 1;
  // flippers
  const flap = happy ? Math.sin(t * 14) * 0.6 : Math.sin(t * 3) * 0.08;
  ctx.fillStyle = '#16212f';
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.translate(s * r * 0.82, r * 0.05);
    ctx.rotate(s * (0.5 + flap));
    ctx.beginPath();
    ctx.ellipse(0, r * 0.2, r * 0.2, r * 0.48, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  // feet
  ctx.fillStyle = '#ff9d2e';
  ctx.beginPath();
  ctx.ellipse(-r * 0.36, r * 0.88, r * 0.26, r * 0.13, 0, 0, TAU);
  ctx.ellipse(r * 0.36, r * 0.88, r * 0.26, r * 0.13, 0, 0, TAU);
  ctx.fill();
  // body
  const g = ctx.createLinearGradient(0, -r, 0, r);
  g.addColorStop(0, '#2b3a4f');
  g.addColorStop(1, '#131c29');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.86, r, 0, 0, TAU);
  ctx.fill();
  if (dir !== 'U') {
    // belly
    ctx.fillStyle = '#f7fbff';
    ctx.beginPath();
    ctx.ellipse(flip * (horiz ? r * 0.14 : 0), r * 0.2, r * 0.58, r * 0.72, 0, 0, TAU);
    ctx.fill();
    // eyes
    const ex = flip * (horiz ? r * 0.22 : 0);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(ex - r * 0.26, -r * 0.36, r * 0.17, 0, TAU);
    ctx.arc(ex + r * 0.26, -r * 0.36, r * 0.17, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#0b1220';
    const look = horiz ? flip * r * 0.05 : 0;
    const lookY = dir === 'D' ? r * 0.04 : 0;
    if (happy) {
      ctx.lineWidth = r * 0.08;
      ctx.strokeStyle = '#0b1220';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(ex + s * r * 0.26, -r * 0.32, r * 0.11, Math.PI, TAU);
        ctx.stroke();
      }
    } else {
      ctx.beginPath();
      ctx.arc(ex - r * 0.26 + look, -r * 0.36 + lookY, r * 0.09, 0, TAU);
      ctx.arc(ex + r * 0.26 + look, -r * 0.36 + lookY, r * 0.09, 0, TAU);
      ctx.fill();
    }
    // beak
    ctx.fillStyle = '#ffab2e';
    ctx.beginPath();
    ctx.moveTo(ex - r * 0.16, -r * 0.16);
    ctx.lineTo(ex + r * 0.16, -r * 0.16);
    ctx.lineTo(ex + (horiz ? flip * r * 0.12 : 0), r * 0.06);
    ctx.closePath();
    ctx.fill();
    // cheeks
    ctx.fillStyle = 'rgba(255,130,130,0.5)';
    ctx.beginPath();
    ctx.arc(ex - r * 0.45, -r * 0.12, r * 0.1, 0, TAU);
    ctx.arc(ex + r * 0.45, -r * 0.12, r * 0.1, 0, TAU);
    ctx.fill();
  } else {
    // seen from behind: a small tail
    ctx.fillStyle = '#0d141f';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.78, r * 0.2, r * 0.14, 0, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

// ---------- board ----------
// geom: { ox, oy, cs } pixel origin and cell size.
export function boardGeom(level, pxW, pxH) {
  const pad = Math.max(10, Math.min(pxW, pxH) * 0.05);
  const cs = Math.floor(Math.min((pxW - pad * 2) / level.w, (pxH - pad * 2) / level.h));
  return { cs, ox: Math.round((pxW - cs * level.w) / 2), oy: Math.round((pxH - cs * level.h) / 2) };
}

export function drawFloe(ctx, level, geom, t) {
  const { cs, ox, oy } = geom;
  const W = cs * level.w;
  const H = cs * level.h;
  const m = cs * 0.16;
  // water glow + floe side
  ctx.fillStyle = 'rgba(120,220,255,0.10)';
  rr(ctx, ox - m * 1.8, oy - m * 1.8, W + m * 3.6, H + m * 3.6 + cs * 0.1, cs * 0.5);
  ctx.fill();
  ctx.fillStyle = '#5fa9d6';
  rr(ctx, ox - m, oy - m + cs * 0.14, W + m * 2, H + m * 2, cs * 0.34);
  ctx.fill();
  // top
  const g = ctx.createLinearGradient(ox, oy, ox + W, oy + H);
  g.addColorStop(0, '#f2fbff');
  g.addColorStop(1, '#c9e9fb');
  ctx.fillStyle = g;
  rr(ctx, ox - m, oy - m, W + m * 2, H + m * 2, cs * 0.34);
  ctx.fill();
  // tiles
  for (let y = 0; y < level.h; y++) {
    for (let x = 0; x < level.w; x++) {
      const i = y * level.w + x;
      const px = ox + x * cs;
      const py = oy + y * cs;
      ctx.fillStyle = (x + y) % 2 ? 'rgba(120,190,235,0.16)' : 'rgba(255,255,255,0.28)';
      rr(ctx, px + 1.5, py + 1.5, cs - 3, cs - 3, cs * 0.14);
      ctx.fill();
      // sheen
      if (hash(i, 5) < 0.4) {
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = Math.max(1, cs * 0.03);
        ctx.lineCap = 'round';
        const sx = px + cs * (0.2 + hash(i, 6) * 0.3);
        const sy = py + cs * (0.25 + hash(i, 7) * 0.4);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + cs * 0.22, sy - cs * 0.12);
        ctx.stroke();
      }
    }
  }
  void t;
}

export function drawPieces(ctx, level, geom, t, takenMask = 0) {
  const { cs, ox, oy } = geom;
  for (let i = 0; i < level.cells.length; i++) {
    const x = i % level.w;
    const y = (i - x) / level.w;
    const cx = ox + x * cs + cs / 2;
    const cy = oy + y * cs + cs / 2;
    if (level.cells[i] === '#') drawRock(ctx, cx, cy, cs, i);
    else if (level.cells[i] === 's') drawSnow(ctx, cx, cy, cs, i);
  }
  level.fish.forEach((c, fi) => {
    if (takenMask & (1 << fi)) return;
    const x = c % level.w;
    const y = (c - x) / level.w;
    drawFish(ctx, ox + x * cs + cs / 2, oy + y * cs + cs / 2, cs, t, fi);
  });
}

export function cellCenter(level, geom, cell) {
  const x = cell % level.w;
  const y = (cell - x) / level.w;
  return [geom.ox + x * geom.cs + geom.cs / 2, geom.oy + y * geom.cs + geom.cs / 2];
}

// Skate marks left on the ice by earlier slides.
export function drawTrails(ctx, level, geom, trails) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const tr of trails) {
    const [x0, y0] = cellCenter(level, geom, tr.from);
    const [x1, y1] = cellCenter(level, geom, tr.to);
    ctx.strokeStyle = 'rgba(70,140,190,0.30)';
    ctx.lineWidth = geom.cs * 0.11;
    ctx.beginPath();
    ctx.moveTo(x0, y0 + geom.cs * 0.26);
    ctx.lineTo(x1, y1 + geom.cs * 0.26);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = geom.cs * 0.035;
    ctx.stroke();
  }
}

export function drawStatic(canvas, level, t = 0) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const geom = boardGeom(level, w, h);
  drawFloe(ctx, level, geom, t);
  drawPieces(ctx, level, geom, t, 0);
  const [px, py] = cellCenter(level, geom, level.start);
  drawPenguin(ctx, px, py, geom.cs, 'D', 1, t);
  return geom;
}
