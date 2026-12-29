// 「라면 지키기」 소리(2026-12-29). Web Audio로 그때그때 만들어 내려받을 파일이 없다.
//   pick     버튼을 누르는 작은 딸깍
//   rupture  지진이 나는 순간: 낮은 두둥에 자갈 구르는 소리
//   pArrive  P파가 닿을 때 식탁 위 젓가락이 달그락
//   lid      뚜껑 덮는 소리. 딱 맞출수록 맑은 종이 한 음씩 높아진다
//   soggy    너무 일찍 덮었을 때의 김빠지는 소리
//   sSafe    뚜껑 덮인 컵 위로 S파가 지나가는 우르릉
//   spill    국물이 쏟아지는 철퍽
//   clear    한 단계 통과, finish 한 판 끝
// 배경: 물 끓는 소리와 낮은 땅울림. 진행할수록 땅울림이 커진다.
// 소리는 장식이라 오류가 나도 게임은 계속된다.

type Ctor = new () => AudioContext;

export interface QuakeCatchSfx {
  pick(): void;
  rupture(): void;
  pArrive(): void;
  lid(quality: number, combo: number): void;
  soggy(): void;
  sSafe(force: number): void;
  spill(): void;
  clear(): void;
  finish(won: boolean): void;
  setAmbience(on: boolean, tension?: number): void;
  setMuted(muted: boolean): void;
  /** 창이 가려지면 소리를 통째로 멈춘다. */
  setPaused(paused: boolean): void;
  close(): void;
}

function defaultCtor(): Ctor | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as Window & { webkitAudioContext?: Ctor };
  return window.AudioContext ?? w.webkitAudioContext;
}

export function createQuakeCatchSfx(resolveCtor: () => Ctor | undefined = defaultCtor): QuakeCatchSfx {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let muted = false;
  let air: { nodes: AudioScheduledSourceNode[]; gain: GainNode; hum: GainNode; hum2: GainNode } | null = null;
  let airWanted = false;
  let airTension = 0;

  const ensure = (): AudioContext | null => {
    try {
      if (!ctx) {
        // Browsers block sound before the first touch, and opening an AudioContext during load costs time on slow phones.
        const activation = typeof navigator === "undefined" ? undefined : (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
        if (activation && !activation.hasBeenActive) return null;
        const C = resolveCtor();
        if (!C) return null;
        ctx = new C();
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -18;
        comp.ratio.value = 4;
        master = ctx.createGain();
        master.gain.value = 0.85;
        master.connect(comp).connect(ctx.destination);
        const len = Math.floor(ctx.sampleRate * 1.2);
        noise = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = noise.getChannelData(0);
        for (let i = 0; i < len; i += 1) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === "suspended") void ctx.resume();
      return ctx;
    } catch {
      return null;
    }
  };

  const tone = (type: OscillatorType, from: number, to: number, start: number, dur: number, vol: number, attack = 0.004) => {
    const c = ensure();
    if (!c || !master || muted) return;
    try {
      const t = c.currentTime + start, o = c.createOscillator(), g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(from, t);
      if (to !== from) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(attack, dur / 3));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(master);
      o.start(t);
      o.stop(t + dur + 0.02);
    } catch { /* decoration */ }
  };

  const burst = (start: number, dur: number, vol: number, hz: number, q: number, type: BiquadFilterType, sweepTo?: number, attack = 0.003) => {
    const c = ensure();
    if (!c || !master || !noise || muted) return;
    try {
      const t = c.currentTime + start, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = noise;
      f.type = type;
      f.frequency.setValueAtTime(hz, t);
      if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
      f.Q.value = q;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + Math.min(attack, dur / 2));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(g).connect(master);
      s.start(t, Math.random() * 0.4);
      s.stop(t + dur + 0.02);
    } catch { /* decoration */ }
  };

  const stopAir = () => {
    if (!air || !ctx) return;
    const a = air;
    air = null;
    try {
      const t = ctx.currentTime;
      a.gain.gain.cancelScheduledValues(t);
      a.gain.gain.setValueAtTime(Math.max(0.0001, a.gain.gain.value), t);
      a.gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      a.nodes.forEach((n) => n.stop(t + 0.55));
    } catch { /* decoration */ }
  };
  const startAir = () => {
    const c = ensure();
    if (!c || !master || !noise || air || muted) return;
    try {
      const gain = c.createGain();
      gain.gain.setValueAtTime(0.0001, c.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.05 + 0.03 * airTension, c.currentTime + 1);
      gain.connect(master);
      // 끓는 물: 잡음 띠를 빠르게 흔든다.
      const pot = c.createBufferSource(), band = c.createBiquadFilter(), bub = c.createOscillator(), bubDepth = c.createGain();
      pot.buffer = noise;
      pot.loop = true;
      band.type = "bandpass";
      band.frequency.value = 760;
      band.Q.value = 1.6;
      bub.frequency.value = 5.3;
      bubDepth.gain.value = 260;
      bub.connect(bubDepth).connect(band.frequency);
      pot.connect(band).connect(gain);
      // 땅울림: 전화기 스피커에도 들리게 200Hz 위 배음을 함께 둔다.
      const hum = c.createOscillator(), humGain = c.createGain(), hum2 = c.createOscillator(), hum2Gain = c.createGain();
      hum.type = "triangle";
      hum.frequency.value = 98;
      humGain.gain.value = 0.06 + 0.08 * airTension;
      hum2.type = "sine";
      hum2.frequency.value = 294.5;
      hum2Gain.gain.value = 0.05 + 0.07 * airTension;
      hum.connect(humGain).connect(gain);
      hum2.connect(hum2Gain).connect(gain);
      [pot, bub, hum, hum2].forEach((n) => n.start());
      air = { nodes: [pot, bub, hum, hum2], gain, hum: humGain, hum2: hum2Gain };
    } catch { /* decoration */ }
  };

  return {
    pick() {
      burst(0, 0.04, 0.12, 2100, 2.5, "bandpass");
      tone("triangle", 680, 600, 0, 0.06, 0.06);
    },
    rupture() {
      tone("triangle", 330, 150, 0, 0.34, 0.2, 0.012);
      tone("sine", 120, 52, 0, 0.42, 0.1, 0.012);
      burst(0.02, 0.5, 0.2, 620, 0.7, "bandpass", 240, 0.03);
    },
    pArrive() {
      [0, 0.06, 0.11, 0.19].forEach((t, i) => {
        tone("triangle", 1500 + i * 130, 1380 + i * 130, t, 0.045, 0.08);
        burst(t, 0.03, 0.07, 3200, 2, "bandpass");
      });
    },
    lid(quality, combo) {
      burst(0, 0.05, 0.2, 1500, 1.4, "bandpass", 800);
      tone("triangle", 420, 300, 0, 0.07, 0.1);
      const q = Math.max(0, Math.min(1, quality));
      if (q < 0.4) return;
      const f = 659.25 * 2 ** ([0, 2, 4, 7, 9, 12][Math.max(0, Math.min(5, combo))] / 12);
      tone("sine", f, f, 0.05, 0.45, 0.05 + 0.05 * q);
      tone("sine", f * 2.01, f * 2, 0.05, 0.22, 0.03 * q);
      if (q > 0.9) tone("sine", f * 1.5, f * 1.5, 0.13, 0.5, 0.06);
    },
    soggy() {
      burst(0, 0.34, 0.1, 1800, 0.9, "bandpass", 420, 0.03);
      tone("triangle", 392, 262, 0.04, 0.32, 0.08, 0.02);
    },
    sSafe(force) {
      const k = Math.max(0, Math.min(1, force));
      burst(0, 0.55, 0.14 + 0.12 * k, 430, 0.8, "bandpass", 220, 0.03);
      [0, 0.09, 0.18, 0.27].forEach((t) => tone("triangle", 250, 215, t, 0.08, 0.08 + 0.06 * k, 0.012));
    },
    spill() {
      burst(0, 0.12, 0.26, 900, 0.7, "bandpass", 380, 0.006);
      burst(0.08, 0.5, 0.13, 2600, 0.8, "bandpass", 900, 0.02);
      [0.16, 0.27, 0.41].forEach((t, i) => tone("sine", 900 - i * 160, 520 - i * 90, t, 0.07, 0.07));
      tone("triangle", 260, 190, 0, 0.18, 0.12, 0.01);
    },
    clear() {
      [523.25, 659.25, 783.99].forEach((f, i) => tone("triangle", f, f, i * 0.08, 0.3, 0.08));
    },
    finish(won) {
      const run = won ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [440, 392, 311.13];
      run.forEach((f, i) => {
        tone("triangle", f, won ? f : f * 0.97, i * (won ? 0.11 : 0.22), won ? 0.5 : 0.36, 0.09);
        if (won) tone("sine", f * 2, f * 2, i * 0.11, 0.3, 0.03);
      });
    },
    setAmbience(on, tension = 0) {
      airWanted = on;
      airTension = tension;
      if (on && air && ctx) {
        // 단계가 오를수록 땅울림을 천천히 키운다.
        const t = ctx.currentTime;
        air.hum.gain.setTargetAtTime(0.06 + 0.08 * tension, t, 0.6);
        air.hum2.gain.setTargetAtTime(0.05 + 0.07 * tension, t, 0.6);
      }
      if (on) startAir();
      else stopAir();
    },
    setMuted(m) {
      muted = m;
      if (m) stopAir();
      else if (airWanted) startAir();
    },
    setPaused(p) {
      try { void (p ? ctx?.suspend() : ctx?.resume()); } catch { /* decoration */ }
    },
    close() {
      stopAir();
      const c = ctx;
      ctx = null;
      master = null;
      noise = null;
      try { void c?.close(); } catch { /* decoration */ }
    },
  };
}
