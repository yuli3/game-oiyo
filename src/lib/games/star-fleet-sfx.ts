/**
 * Orbit Fleet synthesized Web Audio soundscape (zero external downloads).
 *
 * Art direction: orbital flagship command bridge — crisp crystal telemetry,
 * brass harmonic locks, ion-drive sweeps, tectonic belt formation shimmer,
 * and a steady deep-space bridge hum with gentle telemetry pings.
 *
 * Wired through shared AudioBank (src/lib/games/engine/audio-bank.ts) for
 * optional sample loading and BGM ducking, and verified by star-fleet-sfx.audit.test.ts.
 */
import { AudioBank, type AudioContextLike } from './engine/audio-bank';

type Ctor = new () => AudioContext;

export interface StarFleetSfx {
  select(): void;
  formation(index?: number): void;
  deploy(): void;
  /** `step`은 이번 판에서 몇 번째로 이은 칸인지. 이을수록 음이 올라간다. */
  ringLock(step?: number): void;
  overcharge(): void;
  ringComplete(): void;
  fracture(): void;
  shearHit(): void;
  zoomTick(): void;
  deny(): void;
  clear(): void;
  fail(): void;
  setAmbience(on: boolean): void;
  setMuted(muted: boolean): void;
  close(): void;
}

function defaultCtor(): Ctor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as Window & { webkitAudioContext?: Ctor };
  return window.AudioContext ?? w.webkitAudioContext;
}

export function createStarFleetSfx(resolveCtor: () => Ctor | undefined = defaultCtor): StarFleetSfx {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let bank: AudioBank | null = null;
  let noise: AudioBuffer | null = null;
  let muted = false;
  let ambienceWanted = false;
  let bridge: { nodes: AudioScheduledSourceNode[]; gain: GainNode; timer: ReturnType<typeof setTimeout> | null } | null = null;

  const ensure = (): AudioContext | null => {
    try {
      if (!ctx) {
        const activation =
          typeof navigator === 'undefined'
            ? undefined
            : (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
        if (activation && !activation.hasBeenActive) return null;
        const C = resolveCtor();
        if (!C) return null;
        ctx = new C();
        master = ctx.createGain();
        master.gain.value = 0.85;
        master.connect(ctx.destination);
        bank = new AudioBank(ctx as unknown as AudioContextLike);
        bank.setMuted(muted);

        const len = Math.floor(ctx.sampleRate * 1.1);
        noise = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = noise.getChannelData(0);
        for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === 'suspended') void ctx.resume();
      return ctx;
    } catch {
      return null;
    }
  };

  const tone = (
    type: OscillatorType,
    fromHz: number,
    toHz: number,
    startOffset: number,
    dur: number,
    vol: number,
    attack = 0.006,
  ) => {
    const c = ensure();
    if (!c || !master || muted) return;
    try {
      const t = c.currentTime + startOffset;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(40, fromHz), t);
      if (toHz !== fromHz) osc.frequency.exponentialRampToValueAtTime(Math.max(40, toHz), t + dur);
      const atk = Math.min(Math.max(0.004, attack), dur * 0.35);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0005, vol), t + atk);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(master);
      osc.start(t);
      osc.stop(t + dur + 0.025);
    } catch {
      /* audio is decorative */
    }
  };

  const burst = (
    startOffset: number,
    dur: number,
    vol: number,
    fromHz: number,
    q = 1.2,
    type: BiquadFilterType = 'bandpass',
    toHz?: number,
  ) => {
    const c = ensure();
    if (!c || !master || !noise || muted) return;
    try {
      const t = c.currentTime + startOffset;
      const src = c.createBufferSource();
      src.buffer = noise;
      const filter = c.createBiquadFilter();
      filter.type = type;
      filter.frequency.setValueAtTime(Math.max(80, fromHz), t);
      if (toHz) filter.frequency.exponentialRampToValueAtTime(Math.max(80, toHz), t + dur);
      filter.Q.value = q;
      const gain = c.createGain();
      const atk = Math.min(0.006, dur * 0.25);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0005, vol), t + atk);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(filter).connect(gain).connect(master);
      src.start(t, Math.random() * 0.35);
      src.stop(t + dur + 0.025);
    } catch {
      /* audio is decorative */
    }
  };

  const chime = (offset: number, hz: number, vol: number, dur: number) => {
    tone('sine', hz, hz, offset, dur, vol, 0.006);
    tone('triangle', hz * 2, hz * 2, offset, dur * 0.45, vol * 0.32, 0.006);
  };

  const telemetryPing = () => {
    if (!bridge || muted) return;
    tone('sine', 1046.5, 1046.5, 0, 0.55, 0.007, 0.015);
    tone('sine', 1568, 1568, 0.04, 0.36, 0.003, 0.015);
    bridge.timer = setTimeout(telemetryPing, 3100);
  };

  const startBridge = () => {
    const c = ensure();
    if (!c || !master || !noise || bridge || muted) return;
    try {
      const gain = c.createGain();
      gain.gain.setValueAtTime(0.0001, c.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.018, c.currentTime + 1.1);
      gain.connect(master);

      const air = c.createBufferSource();
      air.buffer = noise;
      air.loop = true;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 540;
      bp.Q.value = 0.7;
      const airGain = c.createGain();
      airGain.gain.value = 0.55;
      air.connect(bp).connect(airGain).connect(gain);
      air.start();

      const nodes: AudioScheduledSourceNode[] = [air];
      // Warm orbital bridge fifth above 200 Hz so mobile speakers carry the ambience cleanly.
      for (const [hz, v] of [
        [246.94, 0.14],
        [247.55, 0.11],
        [369.99, 0.075],
        [493.88, 0.03],
      ] as const) {
        const osc = c.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = hz;
        const g = c.createGain();
        g.gain.value = v;
        osc.connect(g).connect(gain);
        osc.start();
        nodes.push(osc);
      }

      bridge = { nodes, gain, timer: null };
      bridge.timer = setTimeout(telemetryPing, 1400);
    } catch {
      /* audio is decorative */
    }
  };

  const stopBridge = () => {
    if (!bridge || !ctx) return;
    const active = bridge;
    bridge = null;
    if (active.timer) clearTimeout(active.timer);
    try {
      const now = ctx.currentTime;
      active.gain.gain.cancelScheduledValues(now);
      active.gain.gain.setValueAtTime(Math.max(0.0001, active.gain.gain.value), now);
      active.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
      active.nodes.forEach((n) => n.stop(now + 0.55));
    } catch {
      /* audio is decorative */
    }
  };

  return {
    select() {
      chime(0, 1480, 0.09, 0.13);
      burst(0, 0.025, 0.06, 4800, 2.5, 'bandpass');
    },
    formation(index = 0) {
      const base = [392, 493.88, 587.33][((index % 3) + 3) % 3]!;
      tone('triangle', base, base * 1.25, 0, 0.18, 0.12, 0.01);
      tone('sine', base * 1.5, base * 1.5, 0.04, 0.22, 0.07, 0.01);
      burst(0, 0.12, 0.09, 1400, 1.4, 'bandpass', 2600);
    },
    deploy() {
      bank?.duckBgm(0.25, 0.3);
      tone('sawtooth', 260, 620, 0, 0.32, 0.06, 0.015);
      tone('triangle', 330, 520, 0.02, 0.28, 0.09, 0.012);
      burst(0, 0.42, 0.22, 900, 0.9, 'bandpass', 2400);
    },
    ringLock(step = 0) {
      // 장조 5음계를 한 칸씩 올라간다.
      const k = Math.max(0, Math.min(9, Math.floor(step)));
      const up = 2 ** (([0, 2, 4, 7, 9][k % 5]! + 12 * Math.floor(k / 5)) / 12);
      chime(0, 659.25 * up, 0.1, 0.28);
      chime(0.08, 987.77 * up, 0.11, 0.38);
    },
    overcharge() {
      chime(0, 783.99, 0.09, 0.24);
      chime(0.07, 1174.66, 0.1, 0.28);
      chime(0.14, 1567.98, 0.11, 0.44);
      burst(0.08, 0.22, 0.08, 3600, 1.8, 'bandpass', 5200);
    },
    ringComplete() {
      bank?.duckBgm(0.35, 0.55);
      const chord = [329.63, 493.88, 659.25, 987.77];
      chord.forEach((hz, i) => {
        tone('triangle', hz, hz * 1.01, i * 0.06, 0.72, 0.085, 0.02);
      });
      burst(0.1, 0.55, 0.12, 1800, 1.1, 'bandpass', 3800);
    },
    fracture() {
      bank?.duckBgm(0.45, 0.7);
      // Crust fracture crack + mineral debris dispersion into satellite belt.
      tone('triangle', 340, 210, 0, 0.65, 0.15, 0.012);
      burst(0, 0.72, 0.26, 2200, 0.85, 'bandpass', 520);
      [880, 1174.66, 1396.91, 1760, 2093].forEach((hz, i) => {
        tone('sine', hz, hz * 0.94, 0.18 + i * 0.09, 0.36, 0.045, 0.01);
      });
    },
    shearHit() {
      bank?.duckBgm(0.4, 0.35);
      tone('sawtooth', 310, 205, 0, 0.24, 0.085, 0.008);
      burst(0, 0.28, 0.24, 1500, 1.0, 'bandpass', 420);
    },
    zoomTick() {
      tone('sine', 2200, 1950, 0, 0.032, 0.08, 0.005);
      burst(0, 0.02, 0.08, 5200, 3.0, 'bandpass');
    },
    deny() {
      tone('triangle', 460, 340, 0, 0.09, 0.14, 0.006);
      tone('triangle', 360, 270, 0.06, 0.09, 0.11, 0.006);
    },
    clear() {
      bank?.duckBgm(0.4, 0.7);
      const notes = [440, 554.37, 659.25, 880];
      notes.forEach((hz, i) => {
        tone('triangle', hz, hz, i * 0.11, 0.48, 0.095, 0.018);
        tone('sine', hz * 2, hz * 2, i * 0.11 + 0.02, 0.35, 0.045, 0.015);
      });
      chime(0.48, 1318.51, 0.09, 0.72);
    },
    fail() {
      tone('sawtooth', 415.3, 277.18, 0, 0.55, 0.055, 0.025);
      tone('triangle', 349.23, 233.08, 0.16, 0.68, 0.1, 0.025);
    },
    setAmbience(on) {
      ambienceWanted = on;
      if (on && !muted) startBridge();
      else stopBridge();
    },
    setMuted(value) {
      muted = value;
      bank?.setMuted(value);
      if (muted) stopBridge();
      else if (ambienceWanted) startBridge();
    },
    close() {
      stopBridge();
      try {
        bank?.dispose();
      } catch {
        /* ignore */
      }
      try {
        void ctx?.close();
      } catch {
        /* ignore */
      }
      bank = null;
      ctx = null;
      master = null;
    },
  };
}
