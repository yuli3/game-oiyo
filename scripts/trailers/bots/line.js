// draws the plan's line once: press at its first point, move through it in small steps (one per ~60 ms, so every frame
// sees a point), then lift
window.__pid = 5;
let drawing = false;
const ptr = (s, type, x, y) => __ptr(type, x / s.sw, y / s.sh);
window.__bot = function (s, p) {
  if (!window.__go) return;
  if (s.s === 'Ready') { if (!window.__started) { window.__started = 1; ptr(s, 'pointerdown', s.sw / 2, s.sh * 0.97); ptr(s, 'pointerup', s.sw / 2, s.sh * 0.97); } return; }
  if (s.s !== 'Playing' || !s.next || drawing || s.drawn) return;
  drawing = true;
  const n = s.next;
  const pts = [];
  for (let k = 0; k + 2 < n.length; k += 2) {
    const [ax, ay, bx, by] = [n[k], n[k + 1], n[k + 2], n[k + 3]];
    const m = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 10));
    for (let j = k === 0 ? 0 : 1; j <= m; j++) pts.push([ax + ((bx - ax) * j) / m, ay + ((by - ay) * j) / m]);
  }
  ptr(s, 'pointerdown', pts[0][0], pts[0][1]);
  pts.slice(1).forEach(([x, y], i) => setTimeout(() => ptr(s, 'pointermove', x, y), 60 * (i + 1)));
  const last = pts[pts.length - 1];
  setTimeout(() => ptr(s, 'pointerup', last[0], last[1]), 60 * pts.length + 80);
  window.__acts.push([pts.length]);
};
