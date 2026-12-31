// The sea, wind, bell, horn and thunder are synthesised at run time. The tune is a file.
export class Sound {
  constructor() { this.on = true; }
  init() {
    if (this.c) return this.wake();
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {} // iPhone: play even when the ringer switch is on silent
    const c = (this.c = new (window.AudioContext || window.webkitAudioContext)());
    if (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform))) { // older iPhones follow the ringer switch unless a media element is playing
      const n = 8000, v = new DataView(new ArrayBuffer(44 + n)), w = (o, t) => [...t].forEach((q, i) => v.setUint8(o + i, q.charCodeAt(0)));
      w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true); for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
      const e = (this.el = new Audio(URL.createObjectURL(new Blob([v.buffer], { type: 'audio/wav' })))); e.loop = true; e.setAttribute('playsinline', ''); e.play().catch(() => {});
    }
    for (const ev of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(ev, () => this.wake(), { passive: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { c.suspend(); this.el?.pause(); } else this.wake(); });
    this.wake();
    this.m = c.createGain(); this.m.gain.value = this.on ? 0.8 : 0; const lim = c.createDynamicsCompressor(); this.m.connect(lim).connect(c.destination);
    const n = c.sampleRate * 4, b = (this.noise = c.createBuffer(1, n, c.sampleRate)), d = b.getChannelData(0); let x = 0;
    for (let i = 0; i < n; i++) { x = x * 0.985 + (Math.random() * 2 - 1) * 0.12; d[i] = x; }
    const rv = (this.rev = c.createConvolver()), ir = c.createBuffer(2, c.sampleRate * 3, c.sampleRate);
    for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / q.length, 3); }
    rv.buffer = ir; const rg = c.createGain(); rg.gain.value = 0.35; rv.connect(rg).connect(this.m);
    this.sea = this.loop(420, 0.5, 0.11); this.wind = this.loop(700, 0.15, 0); this.next = c.currentTime + 1; this.i = 0;
  }
  loop(f, lf, g) {
    const c = this.c, s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = f; const a = c.createGain(); a.gain.value = g;
    const o = c.createOscillator(), og = c.createGain(); o.frequency.value = lf * 0.25; og.gain.value = f * 0.45; o.connect(og).connect(fl.frequency); o.start(); s.connect(fl).connect(a).connect(this.m); s.start(); return a;
  }
  wake() { if (!this.c || document.hidden) return; if (this.c.state !== 'running') this.c.resume().catch(() => {}); if (this.el?.paused) this.el.play().catch(() => {}); }
  toggle() { this.on = !this.on; if (this.c) this.m.gain.setTargetAtTime(this.on ? 0.8 : 0, this.c.currentTime, 0.05); return this.on; }
  storm(v) { if (this.c) { this.wind.gain.setTargetAtTime(v * 0.3, this.c.currentTime, 1.5); this.sea.gain.setTargetAtTime(0.11 + v * 0.14, this.c.currentTime, 1.5); } }
  tone(f, t, len, vol, type = 'sine', wet = 1) {
    const c = this.c, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g); g.connect(this.m); if (wet) g.connect(this.rev); o.start(t); o.stop(t + len + 0.05); return o;
  }
  // "Lantern Night", made with Google Flow Music. It plays through, rests a few seconds, then starts again. The storm muffles it.
  load() { if (this.want) return; this.want = 1; fetch('m/night.mp3').then((r) => r.arrayBuffer()).then((d) => this.c.decodeAudioData(d)).then((b) => { this.tune = b; }).catch(() => {}); }
  music(hour) {
    if (!this.c) return; this.load(); if (!this.tune) return; const c = this.c, t = c.currentTime;
    if (!this.mg) { this.mg = c.createGain(); this.mf = c.createBiquadFilter(); this.mf.type = 'lowpass'; this.mf.frequency.value = 14000; this.mg.gain.value = 0; this.mf.connect(this.mg).connect(this.m); this.free = 0; }
    if (t > this.free) { const s = c.createBufferSource(); s.buffer = this.tune; s.connect(this.mf); s.start(t + 0.05); this.free = t + this.tune.duration + 5; }
    if (hour !== this.mh) { this.mh = hour; this.mg.gain.setTargetAtTime(hour === 3 ? 0.3 : 0.42, t, 1.2); this.mf.frequency.setTargetAtTime(hour === 3 ? 1100 : 14000, t, 1.2); }
  }
  bell() { if (!this.c) return; const t = this.c.currentTime; for (const [m, v] of [[1, 0.12], [2.01, 0.06], [2.76, 0.05], [5.4, 0.02]]) { this.tone(659 * m, t, 2.4 / Math.sqrt(m), v); this.tone(880 * m, t + 0.18, 2.4 / Math.sqrt(m), v); } }
  horn() {
    if (!this.c) return; const c = this.c, t = c.currentTime; for (const f of [92, 116, 138.5]) { const o = c.createOscillator(), g = c.createGain(), l = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 0.94, t); o.frequency.linearRampToValueAtTime(f, t + 0.25); l.type = 'lowpass'; l.frequency.value = 620; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.13, t + 0.15); g.gain.setValueAtTime(0.13, t + 1.3); g.gain.linearRampToValueAtTime(0, t + 1.9); o.connect(l).connect(g); g.connect(this.m); g.connect(this.rev); o.start(t); o.stop(t + 2); }
  }
  hit(f, len, vol, delay = 0) { if (!this.c) return; const c = this.c, t = c.currentTime + delay, s = c.createBufferSource(), l = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; l.type = 'lowpass'; l.frequency.setValueAtTime(f, t); l.frequency.exponentialRampToValueAtTime(60, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(l).connect(g); g.connect(this.m); g.connect(this.rev); s.start(t, Math.random() * 2); s.stop(t + len); }
  wreck() { this.hit(1400, 0.9, 1.3); this.hit(300, 1.6, 1, 0.08); }
  thunder() { this.hit(900, 3.2, 1.4, 0.5); }
  oil() { if (this.c) { const t = this.c.currentTime;[330, 440, 554].forEach((f, i) => this.tone(f, t + i * 0.09, 0.6, 0.09, 'triangle')); } }
  gull() { if (!this.c) return; const t = this.c.currentTime; for (let i = 0; i < 3; i++) { const o = this.tone(1100, t + i * 0.28, 0.24, 0.035, 'sawtooth'); o.frequency.setValueAtTime(1000, t + i * 0.28); o.frequency.linearRampToValueAtTime(1500, t + i * 0.28 + 0.07); o.frequency.linearRampToValueAtTime(850, t + i * 0.28 + 0.24); } }
}
