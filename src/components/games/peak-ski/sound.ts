// Peak Ski continuous sound (2026-12-01): wind that rises with speed and the hiss of edges on snow.
// One noise buffer feeds both; short cues (gates, landings, the finish) go through game-audio.ts.

export interface SkiSound {
  update(speed: number, slip: number, onSnow: boolean, braking: boolean): void;
  setMuted(muted: boolean): void;
  resume(): void;
  close(): void;
}

export function createSkiSound(muted: boolean): SkiSound {
  let ctx: AudioContext | null = null, wind: GainNode | null = null, windTone: BiquadFilterNode | null = null, edge: GainNode | null = null, master: GainNode | null = null;
  let off = muted;
  function open() {
    if (ctx || typeof window === 'undefined') return;
    const Ctor = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    try {
      ctx = new Ctor();
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource(); noise.buffer = buffer; noise.loop = true;
      master = ctx.createGain(); master.gain.value = off ? 0 : 1; master.connect(ctx.destination);
      windTone = ctx.createBiquadFilter(); windTone.type = 'bandpass'; windTone.frequency.value = 300; windTone.Q.value = 0.5;
      wind = ctx.createGain(); wind.gain.value = 0;
      noise.connect(windTone).connect(wind).connect(master);
      const high = ctx.createBiquadFilter(); high.type = 'highpass'; high.frequency.value = 2400;
      edge = ctx.createGain(); edge.gain.value = 0;
      noise.connect(high).connect(edge).connect(master);
      noise.start();
    } catch { ctx = null; /* sound is decoration */ }
  }
  return {
    update(speed, slip, onSnow, braking) {
      if (!ctx || !wind || !windTone || !edge) return;
      const now = ctx.currentTime, k = Math.min(1, speed / 42);
      wind.gain.setTargetAtTime(0.015 + k * k * 0.2, now, 0.15);
      windTone.frequency.setTargetAtTime(260 + k * 900, now, 0.2);
      edge.gain.setTargetAtTime(onSnow ? Math.min(0.14, 0.008 * k + slip * 0.0045 + (braking ? 0.07 * k : 0)) : 0, now, 0.05);
    },
    setMuted(next) { off = next; if (ctx && master) master.gain.setTargetAtTime(next ? 0 : 1, ctx.currentTime, 0.05); },
    resume() { open(); if (ctx?.state === 'suspended') void ctx.resume(); },
    close() { try { void ctx?.close(); } catch { /* already closed */ } ctx = null; },
  };
}
