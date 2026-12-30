// A soft click when a bunker's turn lands on a 45° mark, made in code (no sound file to download). Remembered on or off.
const KEY = 'dodgy:play:sound';

export function soundOn(): boolean {
  return localStorage.getItem(KEY) !== 'off';
}
export function setSoundOn(on: boolean) {
  localStorage.setItem(KEY, on ? 'on' : 'off');
}

let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;

function make() {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
    noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.05), ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
  }
}

export function click() {
  if (!soundOn()) return;
  try {
    make();
    if (!ctx) return;
    if (ctx.state !== 'running') void ctx.resume().catch(() => {}); // an iPhone's can be "interrupted" too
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
    /* no sound on this device */
  }
}
