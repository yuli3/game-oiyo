window.__key = 'flicks';
// swipe bot keyed on a counter: one swipe per change of s[KEY], or again after 2.5 s if nothing happened
window.__pid = 5;
let lastAct = 0, lastKey = null;
const ptr = (s, type, x, y) => __ptr(type, x / s.sw, y / s.sh);
window.__bot = function (s, p) {
  if (!window.__go) return;
  if (s.s === 'Ready') { if (!window.__started) { window.__started = 1; ptr(s, 'pointerdown', s.sw / 2, s.sh * 0.97); ptr(s, 'pointerup', s.sw / 2, s.sh * 0.97); } return; }
  if (s.s !== 'Playing' || !s.next) return;
  const key = s[window.__key];
  const now = performance.now();
  if (key === lastKey && now - lastAct < 2500) return;
  if (now - lastAct < (window.__pace || 300)) return;
  lastAct = now; lastKey = key;
  const n = s.next;
  ptr(s, 'pointerdown', n[0], n[1]);
  setTimeout(() => ptr(s, 'pointermove', (n[0] + n[2]) / 2, (n[1] + n[3]) / 2), 40);
  setTimeout(() => ptr(s, 'pointermove', n[2], n[3]), 80);
  setTimeout(() => ptr(s, 'pointerup', n[2], n[3]), 120);
  window.__acts.push([key]);
};
