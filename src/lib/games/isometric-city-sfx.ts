/**
 * Isometric City v2 synthesized audio engine (Web Audio API, zero external files).
 *
 * 10 distinct architectural / urban cues + living city ambience, engineered to pass
 * the studio's offline sound audit (`sfx-audit.ts`): phone-speaker clarity (>200 Hz),
 * click-free envelopes, headroom under -1 dBFS, and unmistakable cue separation.
 */

type AudioCtxCtor = new () => AudioContext;

export interface IsometricCitySfx {
  select(): void;
  placeRoad(): void;
  placeBuilding(): void;
  placePark(): void;
  upgrade(): void;
  bulldoze(): void;
  deny(): void;
  milestone(): void;
  /** 좋은 이웃이 이어질수록 한 음씩 올라간다. */
  combo(step: number): void;
  visitor(): void;
  visitorGone(): void;
  stageClear(): void;
  stageFail(): void;
  setAmbience(on: boolean, weather?: "clear" | "rain" | "fog"): void;
  setMuted(muted: boolean): void;
  close(): void;
}

function defaultCtor(): AudioCtxCtor | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as Window & { webkitAudioContext?: AudioCtxCtor };
  return window.AudioContext ?? w.webkitAudioContext;
}

export function createIsometricCitySfx(
  resolveCtor: () => AudioCtxCtor | undefined = defaultCtor,
): IsometricCitySfx {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noiseBuf: AudioBuffer | null = null;
  let muted = false;
  let ambienceWanted = false;
  let currentWeather: "clear" | "rain" | "fog" = "clear";
  let ambienceHandle: {
    nodes: AudioScheduledSourceNode[];
    gain: GainNode;
    filter: BiquadFilterNode;
    timer: ReturnType<typeof setTimeout> | null;
  } | null = null;

  const ensure = (): AudioContext | null => {
    try {
      if (!ctx) {
        const activation =
          typeof navigator === "undefined"
            ? undefined
            : (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
        if (activation && !activation.hasBeenActive) return null;
        const C = resolveCtor();
        if (!C) return null;
        ctx = new C();
        master = ctx.createGain();
        master.gain.value = 0.88;
        master.connect(ctx.destination);
        const len = Math.floor(ctx.sampleRate * 1.0);
        noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i += 1) {
          data[i] = Math.random() * 2 - 1;
        }
      }
      if (ctx.state === "suspended") void ctx.resume();
      return ctx;
    } catch {
      return null;
    }
  };

  const tone = (
    type: OscillatorType,
    fromHz: number,
    toHz: number,
    start: number,
    dur: number,
    vol: number,
    attack = 0.008,
  ) => {
    const c = ensure();
    if (!c || !master || muted) return;
    try {
      const t = c.currentTime + start;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(fromHz, t);
      if (toHz !== fromHz) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, toHz), t + dur);
      }
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(attack, dur * 0.3));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g).connect(master);
      osc.start(t);
      osc.stop(t + dur + 0.025);
    } catch {
      // Decorative audio never interrupts gameplay.
    }
  };

  const noiseBurst = (
    start: number,
    dur: number,
    vol: number,
    filterHz: number,
    q = 1.2,
    type: BiquadFilterType = "bandpass",
    sweepToHz?: number,
    attack = 0.008,
  ) => {
    const c = ensure();
    if (!c || !master || !noiseBuf || muted) return;
    try {
      const t = c.currentTime + start;
      const src = c.createBufferSource();
      src.buffer = noiseBuf;
      const filter = c.createBiquadFilter();
      filter.type = type;
      filter.frequency.setValueAtTime(filterHz, t);
      if (sweepToHz) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(80, sweepToHz), t + dur);
      }
      filter.Q.value = q;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(attack, dur * 0.35));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(filter).connect(g).connect(master);
      src.start(t, Math.random() * 0.25);
      src.stop(t + dur + 0.025);
    } catch {
      // Decorative audio.
    }
  };

  const chime = (start: number, hz: number, vol: number, dur = 0.45) => {
    tone("sine", hz, hz, start, dur, vol, 0.01);
    tone("triangle", hz * 2.0, hz * 2.0, start, dur * 0.42, vol * 0.24, 0.01);
  };

  const scheduleCitySwell = () => {
    if (!ambienceHandle) return;
    // Distant traffic wash or soft rain pulse.
    if (currentWeather === "rain") {
      noiseBurst(0, 1.4, 0.022, 2200, 0.7, "bandpass", 1500, 0.4);
    } else {
      noiseBurst(0, 1.5, 0.016, 780, 0.8, "bandpass", 520, 0.45);
    }
    ambienceHandle.timer = setTimeout(scheduleCitySwell, 2100);
  };

  const startAmbience = () => {
    const c = ensure();
    if (!c || !master || !noiseBuf || ambienceHandle || muted) return;
    try {
      const gain = c.createGain();
      gain.gain.setValueAtTime(0.0001, c.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.016, c.currentTime + 1.2);
      gain.connect(master);

      const src = c.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;

      const hp = c.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 260;

      const filter = c.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = currentWeather === "rain" ? 2600 : 1200;

      src.connect(hp).connect(filter).connect(gain);
      src.start();

      ambienceHandle = { nodes: [src], gain, filter, timer: null };
      scheduleCitySwell();
    } catch {
      // Decorative audio.
    }
  };

  const stopAmbience = () => {
    if (!ambienceHandle || !ctx) return;
    const h = ambienceHandle;
    ambienceHandle = null;
    if (h.timer) clearTimeout(h.timer);
    try {
      const now = ctx.currentTime;
      h.gain.gain.cancelScheduledValues(now);
      h.gain.gain.setValueAtTime(Math.max(0.0001, h.gain.gain.value), now);
      h.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
      h.nodes.forEach((n) => n.stop(now + 0.5));
    } catch {
      // Decorative audio.
    }
  };

  return {
    select() {
      // Crisp blueprint / ruler tap.
      tone("sine", 1480, 1320, 0, 0.075, 0.09, 0.006);
      noiseBurst(0, 0.045, 0.055, 3900, 2.2, "bandpass", undefined, 0.006);
    },
    placeRoad() {
      // Gravel pour & asphalt tamp.
      noiseBurst(0, 0.19, 0.16, 1700, 1.1, "bandpass", 680, 0.012);
      tone("triangle", 310, 220, 0.02, 0.14, 0.13, 0.01);
    },
    placeBuilding() {
      // Foundation set-down + bright architectural fifth.
      tone("triangle", 340, 240, 0, 0.14, 0.14, 0.008);
      noiseBurst(0, 0.08, 0.08, 1300, 1.3, "bandpass", 800, 0.008);
      chime(0.05, 523.25, 0.09, 0.24);
      chime(0.11, 783.99, 0.075, 0.24);
    },
    placePark() {
      // Leaf rustle + airy woodblock marimba double-pluck.
      noiseBurst(0, 0.24, 0.09, 2500, 0.9, "bandpass", 3700, 0.03);
      tone("sine", 659.25, 659.25, 0.04, 0.16, 0.09, 0.008);
      tone("sine", 987.77, 987.77, 0.13, 0.21, 0.08, 0.008);
    },
    upgrade() {
      // Rising steel-and-glass chord arpeggio.
      const notes = [587.33, 739.99, 880, 1174.66];
      notes.forEach((hz, idx) => {
        chime(idx * 0.075, hz, 0.085, 0.24);
      });
    },
    bulldoze() {
      // Masonry crumble + low rumble (kept audible above 200 Hz for phone speakers).
      tone("sawtooth", 290, 210, 0, 0.22, 0.09, 0.012);
      noiseBurst(0, 0.22, 0.22, 1450, 1.0, "bandpass", 520, 0.01);
      noiseBurst(0.12, 0.22, 0.14, 980, 1.1, "bandpass", 420, 0.015);
    },
    deny() {
      // Soft double wooden knock.
      tone("triangle", 430, 360, 0, 0.065, 0.12, 0.007);
      tone("triangle", 320, 260, 0.08, 0.075, 0.11, 0.007);
    },
    milestone() {
      // Civic clocktower double-chime.
      chime(0, 880, 0.09, 0.34);
      chime(0.14, 1318.51, 0.085, 0.38);
      tone("sine", 1760, 1760, 0.16, 0.26, 0.035, 0.012);
    },
    combo(step) {
      const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];
      const hz = scale[Math.max(0, Math.min(scale.length - 1, step - 2))]!;
      chime(0.05, hz, 0.1, 0.22);
      chime(0.13, hz * 1.5, 0.06, 0.24);
    },
    visitor() {
      // 엉뚱한 손님: 미끄러지는 두 음과 통통 튀는 끝소리.
      tone("triangle", 392, 740, 0, 0.18, 0.13, 0.01);
      tone("triangle", 740, 494, 0.19, 0.16, 0.12, 0.01);
      tone("sine", 988, 1319, 0.38, 0.09, 0.1, 0.006);
      tone("sine", 1319, 1760, 0.49, 0.1, 0.08, 0.006);
    },
    visitorGone() {
      [659.25, 830.61, 987.77, 1318.51, 1661.22].forEach((hz, idx) => chime(idx * 0.06, hz, 0.08, 0.3));
      tone("triangle", 494, 988, 0, 0.3, 0.07, 0.015);
    },
    stageClear() {
      // Warm ascending city fanfare + sparkling finish.
      const fanfare = [523.25, 659.25, 783.99, 1046.5];
      fanfare.forEach((hz, idx) => {
        chime(idx * 0.11, hz, 0.095, 0.45);
        tone("triangle", hz * 0.5, hz * 0.5, idx * 0.11, 0.35, 0.04, 0.012);
      });
      chime(0.48, 1318.51, 0.08, 0.65);
      chime(0.56, 1567.98, 0.07, 0.65);
    },
    stageFail() {
      // Dusk minor descent: clear but calm.
      const descent = [587.33, 523.25, 440, 349.23];
      descent.forEach((hz, idx) => {
        tone("triangle", hz, hz * 0.985, idx * 0.17, 0.36, 0.08, 0.02);
        tone("sine", hz * 0.5, hz * 0.495, idx * 0.17, 0.32, 0.04, 0.02);
      });
    },
    setAmbience(on, weather) {
      if (weather) {
        currentWeather = weather;
        if (ambienceHandle && ctx) {
          try {
            ambienceHandle.filter.frequency.setValueAtTime(
              weather === "rain" ? 2600 : 1200,
              ctx.currentTime,
            );
          } catch {
            // Decorative.
          }
        }
      }
      ambienceWanted = on;
      if (on && !muted) startAmbience();
      else stopAmbience();
    },
    setMuted(value) {
      muted = value;
      if (muted) stopAmbience();
      else if (ambienceWanted) startAmbience();
    },
    close() {
      stopAmbience();
      try {
        void ctx?.close();
      } catch {
        // Decorative.
      }
      ctx = null;
      master = null;
    },
  };
}
