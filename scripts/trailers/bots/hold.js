// frame-exact hold bot: presses when the game's plan says "down", lifts on "up" (the game waits for it)
window.__pid = 5;
let held = false;
const ptr = (s, type) => __ptr(type, 0.5, 0.6);
window.__bot = function (s, p) {
  if (!window.__go) return;
  if (s.s === 'Ready') { if (!window.__started) { window.__started = 1; __ptr('pointerdown', 0.5, 0.97); __ptr('pointerup', 0.5, 0.97); } return; }
  if (s.s !== 'Playing' || !s.next) return;
  if (s.next === 'down' && !held) { held = true; ptr(s, 'pointerdown'); window.__acts.push(['d', s.t]); }
  else if (s.next === 'up' && held) { held = false; ptr(s, 'pointerup'); window.__acts.push(['u', s.t]); }
};
