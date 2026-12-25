// A soft marker "click" per shot, made in code (no sound file to download). Quiet, and remembered on/off.
const KEY = 'dodgy:play:sound';

export function soundOn(): boolean {
  return localStorage.getItem(KEY) !== 'off';
}
export function setSoundOn(on: boolean) {
  localStorage.setItem(KEY, on ? 'on' : 'off');
}

let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;

/** Wakes the sound up from a tap (iPads only allow sound after one). */
export function primeSound() {
  if (!soundOn()) return;
  try {
    make();
    if (ctx && ctx.state === 'suspended') void ctx.resume();
  } catch {
    /* no sound here */
  }
}

function make() {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
    noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.05), ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
  }
}

/** A short, airy burst: `freq` is how high, `pan` is -1 (left ear) to 1 (right ear), and `wait` is seconds from now. */
function burst(freq: number, gain: number, rate: number, pan = 0, wait = 0) {
  if (!ctx) return;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.playbackRate.value = rate;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = freq;
  band.Q.value = 2;
  const out = ctx.createGain();
  out.gain.value = gain;
  const side = ctx.createStereoPanner();
  side.pan.value = pan;
  src.connect(band).connect(out).connect(side).connect(ctx.destination);
  src.start(ctx.currentTime + wait);
}

function quietly(play: () => void) {
  if (!soundOn()) return;
  try {
    make();
    if (ctx?.state === 'running') play();
  } catch {
    /* no sound on this device: keep playing quietly */
  }
}

/** An opponent's ball going past your head: a short hiss, twice as long as a shot's snap, in the ear it passes. */
export const whizz = (pan: number) => quietly(() => burst(2600, 0.35, 0.5, pan));

/** A pod pouring in over `secs`: the lid, then paint rattling down. */
export const pour = (secs: number) =>
  quietly(() => {
    burst(2400, 0.25, 1);
    for (let t = secs * 0.3; t < secs * 0.8; t += 0.045) burst(1500 + Math.random() * 900, 0.1, 1.5, 0, t);
  });

export function click() {
  if (!soundOn()) return;
  try {
    make();
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume();
    const t = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.value = 0.12; // low
    out.connect(ctx.destination);
    // A short muffled snap...
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const band = ctx.createBiquadFilter();
    band.type = 'lowpass';
    band.frequency.value = 1400;
    src.connect(band).connect(out);
    src.start(t);
    // ...over a tiny low thump.
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(60, t + 0.05);
    og.gain.setValueAtTime(0.6, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(og).connect(out);
    osc.start(t);
    osc.stop(t + 0.07);
  } catch {
    /* no sound on this device: keep playing quietly */
  }
}
