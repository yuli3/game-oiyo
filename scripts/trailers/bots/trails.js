// draws the next planned trail whenever the game gives one: press on its first square, move through each square
// (one every 140 ms, so every frame sees it), then lift; once per change of s.taps (pairs joined) or s.strokes
window.__pid = 5;
let busy = false, lastKey = null;
const ptr = (s, type, x, y) => __ptr(type, x / s.sw, y / s.sh);
window.__bot = function (s, p) {
  if (!window.__go) return;
  if (s.s === 'Ready') { if (!window.__started) { window.__started = 1; ptr(s, 'pointerdown', s.sw / 2, s.sh * 0.97); ptr(s, 'pointerup', s.sw / 2, s.sh * 0.97); } return; }
  const key = s.taps + ':' + s.strokes;
  if (s.s !== 'Playing' || !s.next || busy || key === lastKey) return;
  busy = true; lastKey = key;
  const n = s.next;
  const pts = [];
  for (let k = 0; k < n.length; k += 2) pts.push([n[k], n[k + 1]]);
  ptr(s, 'pointerdown', pts[0][0], pts[0][1]);
  pts.slice(1).forEach(([x, y], i) => setTimeout(() => ptr(s, 'pointermove', x, y), 140 * (i + 1)));
  const last = pts[pts.length - 1];
  setTimeout(() => { ptr(s, 'pointerup', last[0], last[1]); }, 140 * pts.length + 100);
  setTimeout(() => { busy = false; }, 140 * pts.length + 500);
  window.__acts.push([pts.length]);
};
