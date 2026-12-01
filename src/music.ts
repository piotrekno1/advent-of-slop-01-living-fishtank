// Elevator music, synthesised live: a lazy ii-V-I loop with electric piano, vibes, bass and a shaker.
// Nothing is downloaded. It starts only after a click, as browsers require.

import { mulberry32 } from './paint';

const BPM = 92;
const EIGHTH = 60 / BPM / 2;
const SWING = 0.12; // a little lilt on the off-beats

interface Chord { bass: number; voicing: number[] }
const C = (bass: number, voicing: number[]): Chord => ({ bass, voicing });
// | Cmaj7 | Am7 | Dm7 | G7 | Em7 | A7 | Dm7 | G7 |
const PROGRESSION: Chord[] = [
  C(48, [55, 59, 62, 64]),
  C(45, [55, 59, 60, 64]),
  C(50, [53, 57, 60, 64]),
  C(43, [53, 57, 59, 64]),
  C(40, [55, 59, 62, 66]),
  C(45, [55, 59, 61, 66]),
  C(50, [53, 57, 60, 64]),
  C(43, [53, 57, 59, 64]),
];
// Electric piano hits per bar, in eighths: a bossa-ish push.
const COMP = [0, 3, 6];
// Bass per bar: [eighth, interval above the root].
const BASS: [number, number][] = [
  [0, 0],
  [3, 7],
  [4, 7],
  [7, 0],
];

const freq = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

/** One melody for the whole loop, composed once so it is hummable. */
function compose(): ({ note: number; len: number } | null)[] {
  const rnd = mulberry32(1201);
  const out: ({ note: number; len: number } | null)[] = new Array(PROGRESSION.length * 8).fill(null);
  const rhythm: [number, number][] = [];
  // Four bars of rhythm, used twice.
  for (let i = 0; i < 32; ) {
    if (rnd() < 0.42) {
      i += 1;
      continue;
    }
    const len = rnd() < 0.5 ? 1 : rnd() < 0.6 ? 2 : 3;
    rhythm.push([i, len]);
    i += len;
  }
  let prev = 72;
  for (const half of [0, 32]) {
    for (const [at, len] of rhythm) {
      const step = half + at;
      if (step >= out.length) continue;
      const chord = PROGRESSION[Math.floor(step / 8)]!;
      const pool = chord.voicing.flatMap((n) => [n + 12, n + 24]).filter((n) => n >= 67 && n <= 84);
      pool.sort((a, b) => Math.abs(a - prev) - Math.abs(b - prev));
      const note = pool[rnd() < 0.7 ? Math.min(1, pool.length - 1) : Math.floor(rnd() * pool.length)]!;
      out[step] = { note, len };
      prev = note;
    }
  }
  return out;
}

export class ElevatorMusic {
  private ctx: AudioContext | null = null;
  private bus: GainNode | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private timer = 0;
  private step = 0;
  private nextTime = 0;
  private readonly melody = compose();
  playing = false;

  private setup(): AudioContext {
    if (this.ctx) return this.ctx;
    const ctx = new AudioContext();
    // Small ceiling speaker: no deep lows, no sparkle.
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 70;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 6500;
    const master = ctx.createGain();
    master.gain.value = 0;
    const bus = ctx.createGain();
    bus.gain.value = 1;
    // A soft room.
    const verb = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 1.8);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    verb.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.28;
    bus.connect(hp);
    bus.connect(verb);
    verb.connect(wet);
    wet.connect(hp);
    hp.connect(lp);
    lp.connect(master);
    master.connect(ctx.destination);
    const nb = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate);
    const nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.ctx = ctx;
    this.bus = bus;
    this.master = master;
    this.noise = nb;
    document.addEventListener('visibilitychange', () => {
      if (!this.playing || !this.ctx) return;
      if (document.hidden) void this.ctx.suspend();
      else void this.ctx.resume();
    });
    return ctx;
  }

  async start(): Promise<void> {
    const ctx = this.setup();
    await ctx.resume();
    if (this.playing) return;
    this.playing = true;
    this.master!.gain.cancelScheduledValues(ctx.currentTime);
    this.master!.gain.setTargetAtTime(1.0, ctx.currentTime, 0.3);
    this.nextTime = ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 25);
  }

  stop(): void {
    if (!this.ctx || !this.playing) return;
    this.playing = false;
    window.clearInterval(this.timer);
    this.master!.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
  }

  /** The elevator has arrived. Someone is no longer in the tank. */
  ding(): void {
    if (!this.playing || !this.ctx) return;
    const t = this.ctx.currentTime + 0.05;
    this.bell(freq(81), t, 0.18, 2.2);
    this.bell(freq(77), t + 0.32, 0.18, 2.6);
  }

  private schedule(): void {
    const ctx = this.ctx!;
    while (this.nextTime < ctx.currentTime + 0.15) {
      const s = this.step % (PROGRESSION.length * 8);
      const inBar = s % 8;
      const t = this.nextTime + (inBar % 2 === 1 ? SWING * EIGHTH : 0);
      const chord = PROGRESSION[Math.floor(s / 8)]!;
      if (COMP.includes(inBar)) {
        const dur = inBar === 0 ? EIGHTH * 2.6 : EIGHTH * 1.6;
        for (const n of chord.voicing) this.piano(freq(n), t + Math.random() * 0.012, dur, inBar === 0 ? 0.05 : 0.035);
      }
      for (const [at, iv] of BASS) {
        if (at === inBar) {
          const n = chord.bass + iv > 52 ? chord.bass + iv - 12 : chord.bass + iv;
          this.bass(freq(n), t, EIGHTH * 1.7);
        }
      }
      const m = this.melody[s];
      if (m) this.vibes(freq(m.note), t, EIGHTH * m.len + 0.4);
      this.shaker(t, inBar % 2 === 1 ? 0.05 : 0.025);
      this.nextTime += EIGHTH;
      this.step++;
    }
  }

  private env(t: number, peak: number, attack: number, decayTo: number, end: number): GainNode {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, decayTo), end);
    g.gain.exponentialRampToValueAtTime(0.0001, end + 0.25);
    g.connect(this.bus!);
    return g;
  }

  private osc(type: OscillatorType, f: number, t: number, end: number, out: AudioNode, gain = 1): void {
    const o = this.ctx!.createOscillator();
    o.type = type;
    o.frequency.value = f;
    let node: AudioNode = o;
    if (gain !== 1) {
      const g = this.ctx!.createGain();
      g.gain.value = gain;
      o.connect(g);
      node = g;
    }
    node.connect(out);
    o.start(t);
    o.stop(end + 0.3);
  }

  private piano(f: number, t: number, dur: number, vol: number): void {
    const g = this.env(t, vol, 0.008, vol * 0.25, t + dur);
    this.osc('sine', f, t, t + dur, g);
    this.osc('sine', f * 2, t, t + dur, g, 0.18);
    this.osc('triangle', f * 1.002, t, t + dur, g, 0.25);
  }

  private bass(f: number, t: number, dur: number): void {
    const g = this.env(t, 0.16, 0.012, 0.06, t + dur);
    const lp = this.ctx!.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    lp.connect(g);
    this.osc('triangle', f, t, t + dur, lp);
    this.osc('sine', f, t, t + dur, lp, 0.8);
  }

  private vibes(f: number, t: number, dur: number): void {
    const g = this.env(t, 0.055, 0.005, 0.012, t + dur);
    const trem = this.ctx!.createGain();
    trem.gain.value = 0.75;
    const lfo = this.ctx!.createOscillator();
    lfo.frequency.value = 5.2;
    const depth = this.ctx!.createGain();
    depth.gain.value = 0.25;
    lfo.connect(depth);
    depth.connect(trem.gain);
    lfo.start(t);
    lfo.stop(t + dur + 0.3);
    trem.connect(g);
    this.osc('sine', f, t, t + dur, trem);
    this.osc('sine', f * 4, t, t + 0.15, trem, 0.12);
  }

  private bell(f: number, t: number, vol: number, dur: number): void {
    const g = this.env(t, vol, 0.004, 0.0002, t + dur);
    this.osc('sine', f, t, t + dur, g);
    this.osc('sine', f * 2.76, t, t + dur * 0.4, g, 0.25);
    this.osc('sine', f * 5.4, t, t + dur * 0.15, g, 0.08);
  }

  private shaker(t: number, vol: number): void {
    const src = this.ctx!.createBufferSource();
    src.buffer = this.noise;
    const bp = this.ctx!.createBiquadFilter();
    bp.type = 'highpass';
    bp.frequency.value = 3200;
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.bus!);
    src.start(t);
    src.stop(t + 0.1);
  }
}
