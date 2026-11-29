// hold a finger down and keep it over where the game says to steer
window.__pid = 5;
let down = false;
const ptr = (s, type, x, y) => __ptr(type, x / s.sw, y / s.sh);
window.__bot = function (s, p) {
  if (!window.__go) return;
  if (s.s === 'Ready') { if (!window.__started) { window.__started = 1; ptr(s, 'pointerdown', s.sw / 2, s.sh * 0.97); ptr(s, 'pointerup', s.sw / 2, s.sh * 0.97); } return; }
  if (s.s !== 'Playing' || !s.next) { if (down && s.s !== 'Playing') { ptr(s, 'pointerup', s.sw / 2, s.sh / 2); down = false; } return; }
  if (!down) { ptr(s, 'pointerdown', s.next[0], s.next[1]); down = true; }
  else ptr(s, 'pointermove', s.next[0], s.next[1]);
};
