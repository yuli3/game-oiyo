window.__key = 'moves';
// two taps per move (pick up, then put down), keyed on a counter: once per change of s[KEY], or again after 2.5 s
window.__pid = 5;
let lastAct = 0, lastKey = null;
const tap = (s, x, y) => { __ptr('pointerdown', x / s.sw, y / s.sh); __ptr('pointerup', x / s.sw, y / s.sh); };
window.__bot = function (s, p) {
  if (!window.__go) return;
  if (s.s === 'Ready') { if (!window.__started) { window.__started = 1; tap(s, s.sw / 2, s.sh * 0.97); } return; }
  if (s.s !== 'Playing' || !s.next) return;
  const key = s[window.__key];
  const now = performance.now();
  if (key === lastKey && now - lastAct < 2500) return;
  if (now - lastAct < (window.__pace || 250)) return;
  lastAct = now; lastKey = key;
  const n = s.next;
  tap(s, n[0], n[1]);
  setTimeout(() => tap(s, n[2], n[3]), 120);
  window.__acts.push([key]);
};
