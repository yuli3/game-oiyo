window.__pid = 5;
let lastAct = 0, lastKey = null;
const tap = (s, x, y) => { __ptr('pointerdown', x / s.sw, y / s.sh); __ptr('pointerup', x / s.sw, y / s.sh); };
window.__bot = function (s, p) {
  if (!window.__go) return;
  if (s.s === 'Ready') { if (!window.__started) { window.__started = 1; tap(s, s.sw / 2, s.sh * 0.97); } return; }
  if (s.s !== 'Playing' || !s.next) return;
  const now = performance.now();
  // wait for the game's move counter (window.__key, default taps) to change, or 1.5 s if it doesn't
  const k = s[window.__key || 'taps'];
  if (k === lastKey && now - lastAct < 1500) return;
  if (now - lastAct < (window.__pace || 120)) return;
  lastAct = now; lastKey = k;
  tap(s, s.next[0], s.next[1]);
};
