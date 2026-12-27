/**
 * Shared Web Audio sample bank + procedural fallback + BGM ducking bus for OIYO games.
 *
 * Supports loading royalty-free real recordings (e.g. Kenney CC0 / Sonniss mixed assets
 * served at runtime) while gracefully falling back to clean synthesized SFX when a sample
 * is not loaded. Keeps pitch/gain variation natural so repeated hits never sound robotic.
 */

export interface AudioParamLike {
  value: number;
  setValueAtTime?(value: number, time: number): void;
  linearRampToValueAtTime?(value: number, time: number): void;
  exponentialRampToValueAtTime?(value: number, time: number): void;
}

export interface GainNodeLike {
  gain: AudioParamLike;
  connect(dest: unknown): void;
}

export interface BufferSourceLike {
  buffer: unknown;
  playbackRate: AudioParamLike;
  connect(dest: unknown): void;
  start(when?: number): void;
}

export interface OscillatorLike {
  type: string;
  frequency: AudioParamLike;
  connect(dest: unknown): void;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface AudioContextLike {
  readonly currentTime: number;
  readonly state: string;
  readonly destination: unknown;
  resume?(): Promise<void>;
  createGain(): GainNodeLike;
  createBufferSource(): BufferSourceLike;
  createOscillator(): OscillatorLike;
  decodeAudioData?(data: ArrayBuffer): Promise<unknown>;
  close?(): Promise<void>;
}

export interface PlaySfxOptions {
  gain?: number;
  pitchJitter?: number; // +/- fraction, e.g. 0.08 => [0.92, 1.08]
  fallbackHz?: number;
  fallbackSec?: number;
  duckBgm?: boolean;
  random?: () => number;
}

export class AudioBank {
  private readonly samples = new Map<string, unknown>();
  private readonly master: GainNodeLike;
  private readonly sfxBus: GainNodeLike;
  private readonly bgmBus: GainNodeLike;
  private muted = false;
  private bgmBaseGain = 0.5;

  constructor(private readonly ctx: AudioContextLike) {
    this.master = ctx.createGain();
    this.sfxBus = ctx.createGain();
    this.bgmBus = ctx.createGain();
    this.master.gain.value = 1;
    this.sfxBus.gain.value = 1;
    this.bgmBus.gain.value = this.bgmBaseGain;
    this.sfxBus.connect(this.master);
    this.bgmBus.connect(this.master);
    this.master.connect(ctx.destination);
  }

  registerSample(key: string, decodedBuffer: unknown): void {
    this.samples.set(key, decodedBuffer);
  }

  hasSample(key: string): boolean {
    return this.samples.has(key);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.master.gain.value = muted ? 0 : 1;
  }

  get isMuted(): boolean {
    return this.muted;
  }

  setBgmGain(gain: number): void {
    this.bgmBaseGain = Math.max(0, Math.min(1, gain));
    this.bgmBus.gain.value = this.bgmBaseGain;
  }

  /** Ducks BGM briefly when a major impact/fanfare plays, then restores smoothly. */
  duckBgm(amount = 0.35, holdSec = 0.25): void {
    const now = this.ctx.currentTime;
    const target = Math.max(0.05, this.bgmBaseGain * (1 - Math.max(0, Math.min(0.9, amount))));
    if (this.bgmBus.gain.setValueAtTime && this.bgmBus.gain.linearRampToValueAtTime) {
      this.bgmBus.gain.setValueAtTime(this.bgmBus.gain.value, now);
      this.bgmBus.gain.linearRampToValueAtTime(target, now + 0.03);
      this.bgmBus.gain.linearRampToValueAtTime(this.bgmBaseGain, now + 0.03 + Math.max(0.05, holdSec));
    } else {
      this.bgmBus.gain.value = target;
    }
  }

  /** Plays a registered sample with natural pitch variation, or a clean procedural tone fallback. */
  play(key: string, options: PlaySfxOptions = {}): 'sample' | 'procedural' | 'muted' {
    if (this.muted) return 'muted';
    if (this.ctx.state === 'suspended') void this.ctx.resume?.();

    const gainVal = Math.max(0, Math.min(1.5, options.gain ?? 0.8));
    const jitter = Math.max(0, Math.min(0.35, options.pitchJitter ?? 0.06));
    const rand = options.random ?? Math.random;
    const rate = 1 + (rand() * 2 - 1) * jitter;

    if (options.duckBgm) this.duckBgm();

    const env = this.ctx.createGain();
    env.gain.value = gainVal;
    env.connect(this.sfxBus);

    const sample = this.samples.get(key);
    if (sample) {
      const src = this.ctx.createBufferSource();
      src.buffer = sample;
      src.playbackRate.value = rate;
      src.connect(env);
      src.start(this.ctx.currentTime);
      return 'sample';
    }

    const now = this.ctx.currentTime;
    const dur = Math.max(0.03, options.fallbackSec ?? 0.09);
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = Math.max(60, (options.fallbackHz ?? 420) * rate);
    if (env.gain.setValueAtTime && env.gain.exponentialRampToValueAtTime) {
      env.gain.setValueAtTime(Math.max(0.001, gainVal), now);
      env.gain.exponentialRampToValueAtTime(0.001, now + dur);
    }
    osc.connect(env);
    osc.start(now);
    osc.stop(now + dur);
    return 'procedural';
  }

  dispose(): void {
    this.samples.clear();
    void this.ctx.close?.();
  }
}
