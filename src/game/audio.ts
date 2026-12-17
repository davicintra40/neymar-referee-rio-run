// All game sound, synthesized with Web Audio (no audio files).
// The rules report events; this module decides what plays.
import type { Phase, SimEvent } from "./sim";

interface Mixer {
  ctx: AudioContext;
  master: GainNode;
  music: GainNode;
  sfx: GainNode;
  crowd: GainNode;
  analyser: AnalyserNode;
  noise: AudioBuffer;
}

const MASTER_VOL = 0.8;
let mx: Mixer | null = null;
let muted = false;
let nextStep = 0;
let stepIdx = 0;

export function initAudio(): void {
  if (mx) {
    void mx.ctx.resume();
    return;
  }
  let ctx: AudioContext;
  try {
    ctx = new AudioContext();
  } catch {
    return;
  }
  const master = ctx.createGain();
  master.gain.value = muted ? 0 : MASTER_VOL;
  const limiter = ctx.createDynamicsCompressor();
  const analyser = ctx.createAnalyser();
  master.connect(limiter).connect(analyser).connect(ctx.destination);
  const bus = (v: number) => {
    const g = ctx.createGain();
    g.gain.value = v;
    g.connect(master);
    return g;
  };
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  mx = { ctx, master, music: bus(0.9), sfx: bus(1), crowd: bus(0.2), analyser, noise };

  // Crowd bed: two looping bands of noise make a stadium murmur.
  for (const [freq, q, rate, vol] of [
    [750, 0.5, 1, 1],
    [1700, 0.8, 0.7, 0.45],
  ] as const) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    src.playbackRate.value = rate;
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(f).connect(g).connect(mx.crowd);
    src.start();
  }
  void ctx.resume();
}

export function setMuted(m: boolean): void {
  muted = m;
  if (mx) mx.master.gain.setTargetAtTime(m ? 0 : MASTER_VOL, mx.ctx.currentTime, 0.03);
}

/** RMS level on the master bus (0 when silent). Used by checks; nobody can hear the sandbox. */
export function audioLevel(): number {
  if (!mx) return 0;
  const buf = new Float32Array(mx.analyser.fftSize);
  mx.analyser.getFloatTimeDomainData(buf);
  let sum = 0;
  for (const v of buf) sum += v * v;
  return Math.sqrt(sum / buf.length);
}

function tone(t: number, freq: number, dur: number, type: OscillatorType, vol: number, bus: GainNode, slide = 0) {
  if (!mx) return;
  const o = mx.ctx.createOscillator();
  const g = mx.ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.linearRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function hit(t: number, dur: number, freq: number, q: number, type: BiquadFilterType, vol: number, bus: GainNode, attack = 0.004) {
  if (!mx) return;
  const src = mx.ctx.createBufferSource();
  src.buffer = mx.noise;
  src.loop = true;
  const f = mx.ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = mx.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(bus);
  src.start(t, Math.random());
  src.stop(t + dur + 0.02);
}

function cheer(t: number, vol = 0.5, dur = 2) {
  if (!mx) return;
  hit(t, dur, 1300, 0.6, "bandpass", vol, mx.master, 0.3);
  hit(t, dur * 0.8, 2600, 0.9, "bandpass", vol * 0.4, mx.master, 0.4);
}

export function audioEvent(e: SimEvent): void {
  if (!mx) return;
  const t = mx.ctx.currentTime;
  const s = mx.sfx;
  if (e === "coin") {
    tone(t, 1320, 0.07, "square", 0.05, s);
    tone(t + 0.06, 1760, 0.12, "square", 0.05, s);
  } else if (e === "jump") tone(t, 300, 0.2, "triangle", 0.12, s, 420);
  else if (e === "roll") hit(t, 0.3, 900, 1, "bandpass", 0.25, s, 0.02);
  else if (e === "lane") hit(t, 0.08, 3000, 1, "highpass", 0.05, s);
  else if (e === "shield") {
    tone(t, 520, 0.12, "square", 0.08, s, 300);
    tone(t + 0.1, 880, 0.2, "square", 0.08, s);
    cheer(t, 0.3, 1.2);
  } else if (e === "bola" || e === "copa") {
    const notes = e === "copa" ? [523, 659, 784, 1047, 1319, 1568] : [523, 659, 784, 1047];
    notes.forEach((f, i) => tone(t + i * 0.09, f, 0.22, "square", 0.07, s));
    cheer(t, e === "copa" ? 0.7 : 0.5, e === "copa" ? 2.8 : 2);
  } else if (e === "crash") {
    // referee whistle: three sharp blasts
    for (let i = 0; i < 3; i++) {
      tone(t + i * 0.2, 2750, 0.16, "square", 0.07, s);
      tone(t + i * 0.2, 2905, 0.16, "square", 0.05, s);
    }
    tone(t, 130, 0.35, "sawtooth", 0.2, s, -80);
    hit(t + 0.1, 1.6, 420, 0.7, "bandpass", 0.5, mx.master, 0.25); // crowd "oooh"
  }
}

// ---------- Batucada ----------
const TAMBORIM = [0, 2, 4, 5, 7, 9, 11, 12, 14];
const AGOGO: Record<number, number> = { 0: 880, 3: 880, 6: 660, 8: 660, 10: 880, 12: 660, 14: 660 };
const CHORDS = [
  [261.6, 329.6, 392],
  [220, 261.6, 329.6],
  [293.7, 349.2, 440],
  [196, 246.9, 293.7],
];
const STABS = [2, 5, 8, 11, 14];
const LEAD: [number, number][][] = [
  [[0, 659], [3, 784], [6, 659], [8, 523], [12, 587]],
  [[0, 523], [3, 659], [6, 440], [10, 523]],
  [[0, 587], [3, 698], [6, 880], [8, 698], [12, 587]],
  [[0, 494], [3, 587], [6, 784], [10, 698], [14, 587]],
];

function scheduleStep(i: number, t: number) {
  if (!mx) return;
  const m = mx.music;
  const s = i % 16;
  const bar = Math.floor(i / 16) % 4;
  hit(t, 0.05, 7000, 1, "highpass", s % 4 === 0 ? 0.06 : s % 4 === 3 ? 0.045 : 0.025, m);
  if (s === 4 || s === 12) tone(t, 95, 0.34, "sine", 0.5, m, -40);
  if (s === 0 || s === 8) tone(t, 112, 0.08, "sine", 0.25, m);
  if (TAMBORIM.includes(s)) hit(t, 0.035, 2600, 3, "bandpass", 0.16, m);
  const bell = AGOGO[s];
  if (bell) tone(t, bell, 0.11, "triangle", 0.04, m);
  const chord = CHORDS[bar] ?? [];
  if (STABS.includes(s)) for (const f of chord) tone(t, f, 0.15, "triangle", 0.04, m);
  const root = chord[0];
  if (root && s === 0) tone(t, root / 2, 0.3, "triangle", 0.16, m);
  if (root && s === 10) tone(t, (root / 2) * 1.5, 0.2, "triangle", 0.12, m);
  for (const [st, f] of LEAD[bar] ?? []) if (st === s) tone(t, f, 0.17, "square", 0.03, m);
  if (s === 0) mx.crowd.gain.setTargetAtTime(0.14 + Math.random() * 0.14, t, 0.8);
}

/** Call once per frame: schedules the next slice of music. */
export function audioTick(phase: Phase, speed: number): void {
  if (!mx || mx.ctx.state !== "running" || document.hidden) return;
  const now = mx.ctx.currentTime;
  mx.music.gain.setTargetAtTime(phase === "caught" ? 0.25 : 0.9, now, 0.15);
  const bpm = phase === "run" ? 104 + (speed - 13) * 1.6 : 96;
  const stepDur = 60 / bpm / 4;
  if (nextStep < now) nextStep = now + 0.05;
  while (nextStep < now + 0.15) {
    scheduleStep(stepIdx++, nextStep);
    nextStep += stepDur;
  }
}
