/**
 * Ember & Tide sound — every sound is synthesised in the browser with Web Audio
 * (no recordings, so there is nothing to license):
 * - fire: a low roar, a soft hiss and random crackles/pops that follow the fuel,
 * - sea: waves whose rumble and backwash hiss follow the same swash cycle as the picture,
 * - extra layers: night crickets, rain on leaves, wind,
 * - one-shots: a log landing, a powder whoosh, a stone skip and plop, a timer bell.
 */
import { SWASH_PERIOD, swash, type SoundLayer } from "./ember-tide";

type Scene = "fire" | "sea";

function noiseBuffer(ctx: BaseAudioContext, seconds: number, kind: "white" | "pink" | "brown"): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === "white") d[i] = w;
      else if (kind === "pink") {
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      } else {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      }
    }
    // Crossfade the loop seam.
    const fade = Math.min(len >> 3, 2048);
    for (let i = 0; i < fade; i++) {
      const k = i / fade;
      d[i] = d[i] * k + d[len - fade + i] * (1 - k);
    }
  }
  return buf;
}

export class EmberTideAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private layers = new Map<SoundLayer, GainNode>();
  private fireBus: GainNode | null = null;
  private seaBus: GainNode | null = null;
  private roar: GainNode | null = null;
  private seaLow: BiquadFilterNode | null = null;
  private seaLowGain: GainNode | null = null;
  private seaHiss: GainNode | null = null;
  private white: AudioBuffer | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private scene: Scene = "fire";
  private fuel = 0.7;
  private volumes: Record<SoundLayer, number> = { main: 0.8, crickets: 0, rain: 0, wind: 0 };
  private nextCrackle = 0;
  private nextChirp = 0;
  private nextDrop = 0;
  private muted = false;
  /** performance.now() based clock the picture uses, so waves line up with the swash. */
  private clockOffset = 0;

  get started(): boolean {
    return this.ctx !== null;
  }

  /** Must be called from a user gesture. */
  start(sceneTimeNow: number): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.ctx = ctx;
    this.clockOffset = sceneTimeNow - ctx.currentTime;
    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 1;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 3;
    master.connect(comp).connect(ctx.destination);
    this.master = master;
    this.white = noiseBuffer(ctx, 3, "white");
    const pink = noiseBuffer(ctx, 4, "pink");
    const brown = noiseBuffer(ctx, 5, "brown");

    for (const name of ["main", "crickets", "rain", "wind"] as SoundLayer[]) {
      const g = ctx.createGain();
      g.gain.value = this.volumes[name];
      g.connect(master);
      this.layers.set(name, g);
    }
    const main = this.layers.get("main")!;

    // Fire bus: roar + hiss; crackles are scheduled on top.
    const fireBus = ctx.createGain();
    fireBus.gain.value = this.scene === "fire" ? 1 : 0;
    fireBus.connect(main);
    this.fireBus = fireBus;
    const roar = ctx.createGain();
    roar.gain.value = 0.5;
    const roarSrc = this.loop(brown);
    const roarLp = ctx.createBiquadFilter();
    roarLp.type = "lowpass";
    roarLp.frequency.value = 320;
    roarSrc.connect(roarLp).connect(roar).connect(fireBus);
    this.roar = roar;
    const hissSrc = this.loop(pink);
    const hissBp = ctx.createBiquadFilter();
    hissBp.type = "bandpass";
    hissBp.frequency.value = 2600;
    hissBp.Q.value = 0.6;
    const hiss = ctx.createGain();
    hiss.gain.value = 0.035;
    hissSrc.connect(hissBp).connect(hiss).connect(fireBus);

    // Sea bus: a low rumble and a hiss, both driven by the swash cycle.
    const seaBus = ctx.createGain();
    seaBus.gain.value = this.scene === "sea" ? 1 : 0;
    seaBus.connect(main);
    this.seaBus = seaBus;
    const seaSrc = this.loop(brown);
    const seaLow = ctx.createBiquadFilter();
    seaLow.type = "lowpass";
    seaLow.frequency.value = 500;
    const seaLowGain = ctx.createGain();
    seaLowGain.gain.value = 0.3;
    seaSrc.connect(seaLow).connect(seaLowGain).connect(seaBus);
    this.seaLow = seaLow;
    this.seaLowGain = seaLowGain;
    const seaHissSrc = this.loop(pink);
    const seaHp = ctx.createBiquadFilter();
    seaHp.type = "highpass";
    seaHp.frequency.value = 1400;
    const seaHiss = ctx.createGain();
    seaHiss.gain.value = 0.02;
    seaHissSrc.connect(seaHp).connect(seaHiss).connect(seaBus);
    this.seaHiss = seaHiss;
    // A distant, steady surf bed so the sea never goes silent.
    const bedSrc = this.loop(pink);
    const bedLp = ctx.createBiquadFilter();
    bedLp.type = "lowpass";
    bedLp.frequency.value = 700;
    const bed = ctx.createGain();
    bed.gain.value = 0.06;
    bedSrc.connect(bedLp).connect(bed).connect(seaBus);

    // Rain bed.
    const rainSrc = this.loop(pink);
    const rainHp = ctx.createBiquadFilter();
    rainHp.type = "highpass";
    rainHp.frequency.value = 900;
    const rainG = ctx.createGain();
    rainG.gain.value = 0.25;
    rainSrc.connect(rainHp).connect(rainG).connect(this.layers.get("rain")!);

    // Wind: band-passed noise with a slowly wandering centre.
    const windSrc = this.loop(pink);
    const windBp = ctx.createBiquadFilter();
    windBp.type = "bandpass";
    windBp.frequency.value = 500;
    windBp.Q.value = 1.4;
    const windLfo = ctx.createOscillator();
    windLfo.frequency.value = 0.07;
    const windLfoGain = ctx.createGain();
    windLfoGain.gain.value = 260;
    windLfo.connect(windLfoGain).connect(windBp.frequency);
    windLfo.start();
    const windG = ctx.createGain();
    windG.gain.value = 0.5;
    const windAm = ctx.createOscillator();
    windAm.frequency.value = 0.11;
    const windAmGain = ctx.createGain();
    windAmGain.gain.value = 0.25;
    windAm.connect(windAmGain).connect(windG.gain);
    windAm.start();
    windSrc.connect(windBp).connect(windG).connect(this.layers.get("wind")!);

    this.nextCrackle = ctx.currentTime + 0.1;
    this.nextChirp = ctx.currentTime + 0.5;
    this.nextDrop = ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 90);
  }

  private loop(buf: AudioBuffer): AudioBufferSourceNode {
    const src = this.ctx!.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.start(0, Math.random() * buf.duration);
    return src;
  }

  private burst(
    at: number,
    dest: AudioNode,
    { gain, dur, freq, q = 1, type = "bandpass" as BiquadFilterType, rate = 1 }: { gain: number; dur: number; freq: number; q?: number; type?: BiquadFilterType; rate?: number },
  ): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.white;
    src.playbackRate.value = rate;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + Math.min(0.004, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.2 - 0.6;
    src.connect(f).connect(g).connect(pan).connect(dest);
    src.start(at, Math.random() * 2);
    src.stop(at + dur + 0.02);
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;
    const now = ctx.currentTime;
    const horizon = now + 0.2;

    if (this.scene === "fire" && this.fireBus) {
      const rate = 3 + this.fuel * 9;
      while (this.nextCrackle < horizon) {
        const at = Math.max(now, this.nextCrackle);
        const r = Math.random();
        if (r < 0.08) {
          // A pop: sap bursting.
          this.burst(at, this.fireBus, { gain: 0.5 + Math.random() * 0.4, dur: 0.05 + Math.random() * 0.05, freq: 700 + Math.random() * 900, q: 1.2 });
        } else if (r < 0.2) {
          // A run of tiny ticks.
          for (let i = 0; i < 4; i++) {
            this.burst(at + i * (0.012 + Math.random() * 0.02), this.fireBus, { gain: 0.12 + Math.random() * 0.15, dur: 0.008 + Math.random() * 0.01, freq: 2500 + Math.random() * 3500, q: 0.8, type: "highpass" });
          }
        } else {
          this.burst(at, this.fireBus, { gain: 0.08 + Math.random() * 0.22 * Math.min(1, this.fuel), dur: 0.006 + Math.random() * 0.02, freq: 1500 + Math.random() * 4000, q: 0.9 });
        }
        this.nextCrackle += -Math.log(1 - Math.random()) / rate;
      }
      if (this.roar) this.roar.gain.setTargetAtTime(0.25 + this.fuel * 0.35 + Math.random() * 0.08, now, 0.4);
    } else {
      this.nextCrackle = horizon;
    }

    if (this.scene === "sea" && this.seaLow && this.seaLowGain && this.seaHiss) {
      // Follow the swash cycle: rumble rises with the run-up, hiss with the backwash.
      const t = now + 0.15 + this.clockOffset;
      // The picture rolls a breaker in over the cycle; it crashes on the rocks near 0.85.
      const { phase } = swash(t);
      const swell = phase * phase;
      const crash = Math.exp(-Math.pow((phase - 0.86) / 0.06, 2));
      const after = phase > 0.86 ? 1 - (phase - 0.86) / 0.14 : phase < 0.25 ? 1 - phase / 0.25 : 0;
      this.seaLow.frequency.setTargetAtTime(280 + swell * 500 + crash * 900, now, 0.2);
      this.seaLowGain.gain.setTargetAtTime(0.12 + swell * 0.2 + crash * 0.5, now, 0.2);
      this.seaHiss.gain.setTargetAtTime(0.02 + crash * 0.14 + Math.max(0, after) * 0.12, now, 0.3);
    }

    const crickets = this.volumes.crickets;
    if (crickets > 0.001) {
      while (this.nextChirp < horizon) {
        const at = Math.max(now, this.nextChirp);
        const freq = 4300 + Math.random() * 500;
        const pulses = 3 + Math.floor(Math.random() * 3);
        for (let i = 0; i < pulses; i++) this.chirp(at + i * 0.045, freq);
        this.nextChirp += 0.35 + Math.random() * 0.6;
      }
    } else this.nextChirp = horizon;

    const rain = this.volumes.rain;
    if (rain > 0.001) {
      while (this.nextDrop < horizon) {
        const at = Math.max(now, this.nextDrop);
        this.burst(at, this.layers.get("rain")!, { gain: 0.05 + Math.random() * 0.12, dur: 0.01 + Math.random() * 0.02, freq: 1800 + Math.random() * 5000, q: 2 });
        this.nextDrop += -Math.log(1 - Math.random()) / 40;
      }
    } else this.nextDrop = horizon;
  }

  private chirp(at: number, freq: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.05, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.035);
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.sin(freq) * 0.7;
    o.connect(g).connect(pan).connect(this.layers.get("crickets")!);
    o.start(at);
    o.stop(at + 0.05);
  }

  setScene(scene: Scene): void {
    this.scene = scene;
    const ctx = this.ctx;
    if (!ctx || !this.fireBus || !this.seaBus) return;
    this.fireBus.gain.setTargetAtTime(scene === "fire" ? 1 : 0, ctx.currentTime, 0.6);
    this.seaBus.gain.setTargetAtTime(scene === "sea" ? 1 : 0, ctx.currentTime, 0.6);
  }

  setFuel(fuel: number): void {
    this.fuel = fuel;
  }

  setVolume(layer: SoundLayer, v: number): void {
    this.volumes[layer] = v;
    const g = this.layers.get(layer);
    if (g && this.ctx) g.gain.setTargetAtTime(v, this.ctx.currentTime, 0.1);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, 0.1);
  }

  /** A log thumping into the pit, then a burst of crackles. */
  log(): void {
    const ctx = this.ctx;
    if (!ctx || !this.fireBus) return;
    const at = ctx.currentTime + 0.02;
    this.burst(at, this.fireBus, { gain: 0.9, dur: 0.25, freq: 140, q: 0.7, type: "lowpass" });
    this.burst(at + 0.01, this.fireBus, { gain: 0.3, dur: 0.12, freq: 600, q: 1 });
    for (let i = 0; i < 14; i++) {
      this.burst(at + 0.15 + Math.random() * 1.2, this.fireBus, { gain: 0.15 + Math.random() * 0.35, dur: 0.01 + Math.random() * 0.03, freq: 1500 + Math.random() * 4000, q: 0.9 });
    }
  }

  /** Poking the embers: a quick run of crackles. */
  poke(): void {
    const ctx = this.ctx;
    if (!ctx || !this.fireBus) return;
    const at = ctx.currentTime + 0.01;
    for (let i = 0; i < 9; i++) {
      this.burst(at + Math.random() * 0.6, this.fireBus, { gain: 0.12 + Math.random() * 0.3, dur: 0.01 + Math.random() * 0.03, freq: 1800 + Math.random() * 4000, q: 0.9 });
    }
  }

  /** A soft whoosh when powder hits the flames. */
  powder(): void {
    const ctx = this.ctx;
    if (!ctx || !this.fireBus) return;
    const at = ctx.currentTime + 0.01;
    const src = ctx.createBufferSource();
    src.buffer = this.white;
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = 0.8;
    f.frequency.setValueAtTime(400, at);
    f.frequency.exponentialRampToValueAtTime(3200, at + 0.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.35, at + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 1.1);
    src.connect(f).connect(g).connect(this.fireBus);
    src.start(at);
    src.stop(at + 1.2);
  }

  /** The stone kissing the water (skip) or going under (plop). `delay` in seconds. */
  stone(kind: "skip" | "plop", delay: number, distance: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.seaBus) return;
    const at = ctx.currentTime + Math.max(0, delay);
    const far = Math.max(0.15, 1 - distance / 70);
    if (kind === "skip") {
      this.burst(at, this.seaBus, { gain: 0.5 * far, dur: 0.06, freq: 1800, q: 1.5 });
      this.burst(at, this.seaBus, { gain: 0.25 * far, dur: 0.04, freq: 4200, q: 1, type: "highpass" });
    } else {
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.setValueAtTime(900, at);
      o.frequency.exponentialRampToValueAtTime(220, at + 0.12);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.4 * far, at + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.18);
      o.connect(g).connect(this.seaBus);
      o.start(at);
      o.stop(at + 0.2);
      this.burst(at, this.seaBus, { gain: 0.35 * far, dur: 0.3, freq: 1200, q: 0.6 });
    }
  }

  /** A small singing-bowl bell for the pomodoro. Plays even when the scene sound is turned down. */
  bell(times = 1): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    for (let k = 0; k < times; k++) {
      const at = ctx.currentTime + 0.05 + k * 1.1;
      for (const [ratio, amp] of [[1, 0.25], [2.76, 0.1], [5.4, 0.05], [8.93, 0.02]] as const) {
        const o = ctx.createOscillator();
        o.type = "sine";
        o.frequency.value = 528 * ratio;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(amp, at + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, at + 3.2 / Math.sqrt(ratio));
        o.connect(g).connect(this.master);
        o.start(at);
        o.stop(at + 3.4);
      }
    }
  }

  dispose(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    void this.ctx?.close();
    this.ctx = null;
    this.layers.clear();
  }
}

export { SWASH_PERIOD };
