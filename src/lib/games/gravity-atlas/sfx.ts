// Gravity Atlas sound. Synthesised with Web Audio, nothing to download.
// Art direction "night observatory: black glass, brass dials and a reactor far below the floor".
//   tick      the aim moves a notch: a brass dial detent
//   select    a panel is touched: a fingertip on glass
//   deny      a control that cannot be used: a dull knock on the console
//   ignite    the engine fires: a pressure thump and a roar that falls away
//   objective a waypoint is met: two glass notes rising
//   gate      a gate is threaded: a quick bright ping with a tail of air
//   warp      the clock changes speed: a short ratchet
//   slow      mission control eases the clock: a falling pair
//   crash     the ship is lost on a surface: a thud and scattering debris
//   lost      the flight is called off: a reed sinking
//   clear     mission complete: a brass-and-glass arpeggio, then starlight
//   spawn     a new world is set down (sandbox): a round drop
//   merge     two bodies become one (sandbox): a deep bloom
// Ambience: the reactor's low fifth, air in the dome, and a far sonar ping now and then.
// One AudioContext per board; sound is decoration, so every call swallows audio errors.

import { AudioBank, type AudioContextLike } from '../engine/audio-bank';

type Ctor = new () => AudioContext;

export interface AtlasSfx {
  tick(): void;
  select(): void;
  deny(): void;
  ignite(power?: number): void;
  objective(): void;
  gate(): void;
  warp(up?: boolean): void;
  slow(): void;
  crash(): void;
  lost(): void;
  clear(): void;
  spawn(): void;
  merge(): void;
  setAmbience(on: boolean): void;
  setMuted(muted: boolean): void;
  registerSample?(key: string, buffer: AudioBuffer): void;
  close(): void;
}

function defaultCtor(): Ctor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as Window & { webkitAudioContext?: Ctor };
  return window.AudioContext ?? w.webkitAudioContext;
}

export function createAtlasSfx(resolveCtor: () => Ctor | undefined = defaultCtor): AtlasSfx {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let bank: AudioBank | null = null;
  let noise: AudioBuffer | null = null;
  let muted = false;
  let ambienceWanted = false;
  let room: { nodes: AudioScheduledSourceNode[]; gain: GainNode; timer: ReturnType<typeof setTimeout> | null } | null = null;

  const ensure = (): AudioContext | null => {
    try {
      if (!ctx) {
        // No sound before the player has touched the page: browsers block it, and opening an
        // AudioContext during load costs main-thread time on slow phones.
        const activation = typeof navigator === 'undefined' ? undefined : (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
        if (activation && !activation.hasBeenActive) return null;
        const C = resolveCtor();
        if (!C) return null;
        ctx = new C();
        master = ctx.createGain();
        master.gain.value = 0.9;
        master.connect(ctx.destination);
        // Wire shared OIYO Engine v1.0 AudioBank for optional sample playback and BGM ducking.
        bank = new AudioBank(ctx as unknown as AudioContextLike);
        bank.setMuted(muted);
        const len = Math.floor(ctx.sampleRate * 0.9);
        noise = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = noise.getChannelData(0);
        for (let i = 0; i < len; i += 1) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === 'suspended') void ctx.resume();
      return ctx;
    } catch {
      return null;
    }
  };

  const tone = (type: OscillatorType, from: number, to: number, start: number, dur: number, vol: number, attack = 0.004) => {
    const c = ensure();
    if (!c || !master || muted) return;
    try {
      const t = c.currentTime + start;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(from, t);
      if (to !== from) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(attack, dur / 4));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(master);
      o.start(t);
      o.stop(t + dur + 0.02);
    } catch { /* decoration */ }
  };

  const hiss = (start: number, dur: number, vol: number, filterHz: number, q = 1, type: BiquadFilterType = 'bandpass', sweepTo?: number) => {
    const c = ensure();
    if (!c || !master || !noise || muted) return;
    try {
      const t = c.currentTime + start;
      const s = c.createBufferSource();
      s.buffer = noise;
      const f = c.createBiquadFilter();
      f.type = type;
      f.frequency.setValueAtTime(filterHz, t);
      if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
      f.Q.value = q;
      const g = c.createGain();
      // A 3 ms attack: a noise burst that starts at full level clicks on phone speakers (sfx audit).
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.003, dur / 4));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(g).connect(master);
      s.start(t, Math.random() * 0.4);
      s.stop(t + dur + 0.02);
    } catch { /* decoration */ }
  };

  // A struck glass: a clear partial with a faint inharmonic ring above it.
  const glass = (start: number, f: number, vol: number, dur = 0.6) => {
    tone('sine', f, f, start, dur, vol);
    tone('sine', f * 2.76, f * 2.76, start, dur * 0.3, vol * 0.28);
  };
  // A brass note: a soft saw with a slow attack and its octave under it.
  const brass = (start: number, f: number, vol: number, dur: number) => {
    tone('sawtooth', f, f, start, dur, vol * 0.45, 0.03);
    tone('triangle', f / 2, f / 2, start, dur, vol, 0.03);
  };

  const ping = () => {
    if (!room) return;
    // A far sonar ping, as if the dome were listening.
    tone('sine', 1244.5, 1244.5, 0, 0.9, 0.006, 0.01);
    tone('sine', 1864.7, 1864.7, 0.02, 0.5, 0.002, 0.01);
    room.timer = setTimeout(ping, 5200);
  };

  const startRoom = () => {
    const c = ensure();
    if (!c || !master || !noise || room || muted) return;
    try {
      const gain = c.createGain();
      gain.gain.value = 0.0001;
      gain.gain.exponentialRampToValueAtTime(0.014, c.currentTime + 1.8);
      gain.connect(master);
      const air = c.createBufferSource();
      air.buffer = noise;
      air.loop = true;
      const band = c.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 620;
      band.Q.value = 0.5;
      const airGain = c.createGain();
      airGain.gain.value = 0.5;
      air.connect(band).connect(airGain).connect(gain);
      air.start();
      const nodes: AudioScheduledSourceNode[] = [air];
      // The reactor: a low fifth with a slow beat between two close voices.
      for (const [f, v] of [[220, 0.05], [220.7, 0.04], [329.63, 0.028], [440.4, 0.012]] as const) {
        const o = c.createOscillator();
        o.type = 'sine';
        o.frequency.value = f;
        const g = c.createGain();
        g.gain.value = v;
        o.connect(g).connect(gain);
        o.start();
        nodes.push(o);
      }
      room = { nodes, gain, timer: null };
      room.timer = setTimeout(ping, 2400);
    } catch { /* decoration */ }
  };

  const stopRoom = () => {
    if (!room || !ctx) return;
    const h = room;
    room = null;
    if (h.timer) clearTimeout(h.timer);
    try {
      h.gain.gain.cancelScheduledValues(ctx.currentTime);
      h.gain.gain.setValueAtTime(Math.max(0.0001, h.gain.gain.value), ctx.currentTime);
      h.gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
      h.nodes.forEach((n) => n.stop(ctx!.currentTime + 0.65));
    } catch { /* decoration */ }
  };

  return {
    tick() {
      hiss(0, 0.02, 0.5, 4200, 3);
      tone('triangle', 2400, 2100, 0, 0.026, 0.1);
    },
    select() {
      glass(0, 1568, 0.07, 0.2);
      hiss(0, 0.02, 0.05, 5600, 2);
    },
    deny() {
      tone('triangle', 500, 400, 0, 0.07, 0.15);
      hiss(0, 0.035, 0.09, 1200, 2);
    },
    ignite(power = 1) {
      const p = Math.max(0.35, Math.min(1, power));
      bank?.duckBgm(0.3, 0.35);
      tone('sine', 320, 210, 0, 0.3, 0.2 * p, 0.006);
      hiss(0, 0.5 + 0.35 * p, 0.3 * p, 2000, 0.7, 'lowpass', 500);
      hiss(0.02, 0.24, 0.12 * p, 3400, 1.2, 'bandpass', 1300);
    },
    objective() {
      glass(0, 880, 0.06, 0.5);
      glass(0.13, 1318.5, 0.06, 0.7);
    },
    gate() {
      glass(0, 2093, 0.05, 0.25);
      hiss(0.01, 0.3, 0.1, 5200, 1.4, 'bandpass', 1500);
    },
    warp(up = true) {
      for (let i = 0; i < 3; i += 1) tone('square', up ? 620 + i * 210 : 1040 - i * 210, up ? 640 + i * 210 : 1020 - i * 210, i * 0.045, 0.035, 0.035);
    },
    slow() {
      tone('sine', 987.8, 987.8, 0, 0.16, 0.06, 0.01);
      tone('sine', 740, 740, 0.14, 0.26, 0.06, 0.01);
    },
    crash() {
      bank?.duckBgm(0.45, 0.4);
      tone('triangle', 240, 100, 0, 0.4, 0.2, 0.004);
      hiss(0, 0.22, 0.34, 800, 0.8, 'bandpass', 260);
      for (let i = 0; i < 6; i += 1) hiss(0.05 + i * 0.06, 0.07, 0.07, 2600 + ((i * 7) % 5) * 520, 2.5);
    },
    lost() {
      tone('sawtooth', 392, 196, 0, 1, 0.03, 0.04);
      tone('sine', 415.3, 207.65, 0.06, 0.95, 0.045, 0.04);
    },
    clear() {
      bank?.duckBgm(0.4, 0.6);
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => brass(i * 0.13, f, 0.05, 0.5));
      [1568, 2093, 2637].forEach((f, i) => glass(0.56 + i * 0.1, f, 0.035, 0.9));
      for (let i = 0; i < 6; i += 1) hiss(0.9 + i * 0.08, 0.05, 0.025, 3200 + i * 420, 1.6);
    },
    spawn() {
      tone('sine', 300, 620, 0, 0.14, 0.14, 0.01);
      hiss(0, 0.06, 0.06, 1800, 1.5);
    },
    merge() {
      tone('sine', 300, 200, 0, 0.8, 0.2, 0.02);
      tone('triangle', 400, 250, 0.02, 0.6, 0.07, 0.03);
      hiss(0, 0.7, 0.14, 1400, 0.7, 'lowpass', 400);
    },
    setAmbience(on) {
      ambienceWanted = on;
      if (on && !muted) startRoom();
      else stopRoom();
    },
    setMuted(value) {
      muted = value;
      bank?.setMuted(value);
      if (muted) stopRoom();
      else if (ambienceWanted) startRoom();
    },
    registerSample(key, buffer) {
      if (ensure()) bank?.registerSample(key, buffer);
    },
    close() {
      stopRoom();
      try { bank?.dispose(); } catch { /* decoration */ }
      try { void ctx?.close(); } catch { /* decoration */ }
      bank = null;
      ctx = null;
      master = null;
    },
  };
}
