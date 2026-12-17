// Offline speech to words (Goldy's pick Voice-C): OpenAI's Whisper, run on the phone itself with
// onnxruntime-web, so it works with no signal at the field and costs nothing. Pure parts only (sound to mel
// picture, the word-by-word loop, and tokens back to text); src/track/listen/worker.ts loads the model files.
//
// The model files come from k2-fsa/sherpa-onnx's export of Whisper base.en (Apache-2.0; Whisper weights MIT,
// OpenAI). scripts/voice-model.py squeezes the decoder's word table to 8-bit, so the one-time download is about 81 MB.

export const SAMPLE_RATE = 16000;
const N_FFT = 400;
const HOP = 160;
const N_MELS = 80;
/** Whisper always looks at 30 seconds: 3000 mel columns. */
export const CHUNK_SAMPLES = 30 * SAMPLE_RATE;
const N_FRAMES = 3000;

// Special tokens (English-only Whisper models).
export const EOT = 50256;
export const SOT = 50257;
export const SOT_PREV = 50360;
export const NO_SPEECH = 50361;
export const NO_TIMESTAMPS = 50362;
const BLANK = 220;

let melBank: Float32Array | null = null;
let win: Float32Array | null = null;
let cosT: Float32Array | null = null;
let sinT: Float32Array | null = null;

const hzToMel = (f: number) => (f < 1000 ? f / (200 / 3) : 15 + Math.log(f / 1000) / (Math.log(6.4) / 27));
const melToHz = (m: number) => (m < 15 ? (200 / 3) * m : 1000 * Math.exp((Math.log(6.4) / 27) * (m - 15)));

/** librosa.filters.mel(sr=16000, n_fft=400, n_mels=80): Slaney scale and area norm, as Whisper was trained. */
function melFilters(): Float32Array {
  if (melBank) return melBank;
  const bins = N_FFT / 2 + 1;
  const fft = Array.from({ length: bins }, (_, i) => (i * SAMPLE_RATE) / N_FFT);
  const lo = hzToMel(0);
  const hi = hzToMel(SAMPLE_RATE / 2);
  const pts = Array.from({ length: N_MELS + 2 }, (_, i) => melToHz(lo + ((hi - lo) * i) / (N_MELS + 1)));
  const w = new Float32Array(N_MELS * bins);
  for (let m = 0; m < N_MELS; m++) {
    const enorm = 2 / (pts[m + 2] - pts[m]);
    for (let k = 0; k < bins; k++) {
      const lower = (fft[k] - pts[m]) / (pts[m + 1] - pts[m]);
      const upper = (pts[m + 2] - fft[k]) / (pts[m + 2] - pts[m + 1]);
      w[m * bins + k] = Math.max(0, Math.min(lower, upper)) * enorm;
    }
  }
  return (melBank = w);
}

function tables() {
  if (win && cosT && sinT) return;
  win = new Float32Array(N_FFT);
  for (let i = 0; i < N_FFT; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N_FFT); // periodic Hann
  const bins = N_FFT / 2 + 1;
  cosT = new Float32Array(bins * N_FFT);
  sinT = new Float32Array(bins * N_FFT);
  for (let k = 0; k < bins; k++)
    for (let n = 0; n < N_FFT; n++) {
      const a = (2 * Math.PI * ((k * n) % N_FFT)) / N_FFT;
      cosT[k * N_FFT + n] = Math.cos(a);
      sinT[k * N_FFT + n] = Math.sin(a);
    }
}

/**
 * Whisper's log-mel picture of up to 30 s of 16 kHz sound, as [80 x 3000] (row = mel band). Columns past the end of
 * the sound are silence, so they're filled without any math.
 */
export function logMel(audio: Float32Array): Float32Array {
  tables();
  const bank = melFilters();
  const bins = N_FFT / 2 + 1;
  const pad = N_FFT / 2;
  const n = Math.min(audio.length, CHUNK_SAMPLES);
  // Reflect-pad like torch.stft(center=True), on the 30 s zero-padded clip.
  const at = (i: number) => {
    const L = CHUNK_SAMPLES;
    let j = i - pad;
    if (j < 0) j = -j;
    else if (j >= L) j = 2 * (L - 1) - j;
    return j < n ? audio[j] : 0;
  };
  const used = Math.min(N_FRAMES, Math.ceil((n + pad) / HOP) + 1);
  const out = new Float32Array(N_MELS * N_FRAMES);
  const frame = new Float32Array(N_FFT);
  const power = new Float32Array(bins);
  let max = -Infinity;
  for (let t = 0; t < used; t++) {
    for (let i = 0; i < N_FFT; i++) frame[i] = at(t * HOP + i) * win![i];
    for (let k = 0; k < bins; k++) {
      let re = 0;
      let im = 0;
      const o = k * N_FFT;
      for (let i = 0; i < N_FFT; i++) {
        re += frame[i] * cosT![o + i];
        im -= frame[i] * sinT![o + i];
      }
      power[k] = re * re + im * im;
    }
    for (let m = 0; m < N_MELS; m++) {
      let s = 0;
      const o = m * bins;
      for (let k = 0; k < bins; k++) s += bank[o + k] * power[k];
      const v = Math.log10(Math.max(s, 1e-10));
      out[m * N_FRAMES + t] = v;
      if (v > max) max = v;
    }
  }
  const floor = -10; // log10(1e-10): what silent columns hold
  if (used < N_FRAMES && floor > max) max = floor;
  const lowest = max - 8;
  for (let m = 0; m < N_MELS; m++)
    for (let t = 0; t < N_FRAMES; t++) {
      const v = t < used ? out[m * N_FRAMES + t] : floor;
      out[m * N_FRAMES + t] = (Math.max(v, lowest) + 4) / 4;
    }
  return out;
}

/**
 * Any sample rate down to 16 kHz (phones record at 44.1 or 48 kHz). Each output sample averages the input samples
 * it covers, which keeps out the hiss that plain skipping would fold in. Done here, not by the browser, because
 * Safari's offline audio can refuse 16 kHz.
 */
export function resample(x: Float32Array, rate: number): Float32Array {
  if (rate === SAMPLE_RATE) return x;
  const step = rate / SAMPLE_RATE;
  const n = Math.floor(x.length / step);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = i * step;
    const b = a + step;
    let s = 0;
    let w = 0;
    for (let j = Math.floor(a); j < Math.min(x.length, Math.ceil(b)); j++) {
      const k = Math.min(b, j + 1) - Math.max(a, j); // how much of input sample j this output covers
      s += x[j] * k;
      w += k;
    }
    out[i] = w ? s / w : 0;
  }
  return out;
}

/** Splits long sound into pieces of at most 30 s, cutting in the quietest half second near each end. */
export function chunks(audio: Float32Array): Float32Array[] {
  const out: Float32Array[] = [];
  let s = 0;
  const step = SAMPLE_RATE / 10;
  while (audio.length - s > CHUNK_SAMPLES) {
    let best = s + CHUNK_SAMPLES;
    let bestE = Infinity;
    for (let c = s + CHUNK_SAMPLES - 6 * SAMPLE_RATE; c + step <= s + CHUNK_SAMPLES; c += step) {
      let e = 0;
      for (let i = c; i < c + step; i++) e += audio[i] * audio[i];
      if (e < bestE) (bestE = e), (best = c + step / 2);
    }
    out.push(audio.subarray(s, best));
    s = best;
  }
  if (audio.length - s > SAMPLE_RATE / 5) out.push(audio.subarray(s));
  return out;
}

/** Loud enough to hold speech? Root-mean-square over the loudest tenth of a second. */
export function hasSound(audio: Float32Array): boolean {
  const step = SAMPLE_RATE / 10;
  let best = 0;
  for (let s = 0; s + step <= audio.length; s += step) {
    let e = 0;
    for (let i = s; i < s + step; i++) e += audio[i] * audio[i];
    best = Math.max(best, Math.sqrt(e / step));
  }
  return best > 0.01;
}

/** The word table: token id -> its bytes. */
export class Vocab {
  private bytes: Uint8Array[];
  private byText = new Map<string, number>();
  private longest = 0;
  constructor(lines: string[]) {
    this.bytes = lines.map((b64) => {
      const s = atob(b64);
      const u = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
      return u;
    });
    const dec = new TextDecoder('utf-8', { fatal: true });
    this.bytes.forEach((u, id) => {
      if (id >= EOT) return;
      try {
        const t = dec.decode(u);
        if (!this.byText.has(t)) this.byText.set(t, id);
        this.longest = Math.max(this.longest, t.length);
      } catch {
        /* part of a multi-byte letter */
      }
    });
  }
  decode(ids: number[]): string {
    const parts = ids.filter((i) => i < EOT).map((i) => this.bytes[i]);
    const all = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
    let o = 0;
    for (const p of parts) all.set(p, o), (o += p.length);
    return new TextDecoder().decode(all).trim();
  }
  /** Longest-match split of text into tokens (close enough to Whisper's own for a hint of names). */
  encode(text: string): number[] {
    const out: number[] = [];
    let i = 0;
    while (i < text.length) {
      let hit = -1;
      let len = 0;
      for (let l = Math.min(this.longest, text.length - i); l > 0; l--) {
        const id = this.byText.get(text.slice(i, i + l));
        if (id !== undefined) {
          hit = id;
          len = l;
          break;
        }
      }
      if (hit < 0) {
        i++; // a letter the table can't spell alone: skip it
        continue;
      }
      out.push(hit);
      i += len;
    }
    return out;
  }
}

/** What the decoder needs from onnxruntime (kept small so tests can pass a fake). */
export interface Step {
  /** Runs the decoder on these tokens from position `offset`; returns logits for each token. */
  (tokens: number[], offset: number): Promise<Float32Array[]>;
}

export interface Heard {
  text: string;
  /** Chance it was no speech at all (Whisper's own guess). */
  noSpeech: number;
  /** Average log chance of the words it chose: near 0 is sure, below about -1 is shaky. */
  sure: number;
}

/** Greedy word-by-word loop for one 30 s piece. `prompt` is a hint (player and bunker names) said "before". */
export async function decode(step: Step, nonSpeech: Set<number>, prompt: number[] = [], maxTokens = 120): Promise<{ ids: number[]; noSpeech: number; sure: number }> {
  const hint = prompt.length ? [SOT_PREV, ...prompt.slice(-200)] : [];
  const start = [...hint, SOT, NO_TIMESTAMPS];
  const first = await step(start, 0);
  const sotLogits = first[hint.length];
  const noSpeech = softmaxAt(sotLogits, NO_SPEECH);
  let logits = first[first.length - 1];
  const ids: number[] = [];
  let lp = 0;
  let offset = start.length;
  for (let n = 0; n < maxTokens; n++) {
    let best = -1;
    let bestV = -Infinity;
    for (let i = 0; i < logits.length; i++) {
      if (i > EOT || nonSpeech.has(i)) continue; // no special tokens, no music notes or brackets
      if (n === 0 && (i === EOT || i === BLANK)) continue;
      if (logits[i] > bestV) (bestV = logits[i]), (best = i);
    }
    lp += logProb(logits, best);
    if (best === EOT) break;
    ids.push(best);
    // Stuck repeating the same few tokens: stop.
    if (ids.length >= 12) {
      const tail = ids.slice(-4).join(',');
      if (ids.slice(-8, -4).join(',') === tail && ids.slice(-12, -8).join(',') === tail) {
        ids.length -= 8;
        break;
      }
    }
    logits = (await step([best], offset))[0];
    offset++;
    if (offset >= 447) break;
  }
  return { ids, noSpeech, sure: lp / Math.max(1, ids.length + 1) };
}

function softmaxAt(l: Float32Array, i: number): number {
  let max = -Infinity;
  for (let k = 0; k < l.length; k++) if (l[k] > max) max = l[k];
  let s = 0;
  for (let k = 0; k < l.length; k++) s += Math.exp(l[k] - max);
  return Math.exp(l[i] - max) / s;
}

function logProb(l: Float32Array, i: number): number {
  let max = -Infinity;
  for (let k = 0; k <= EOT; k++) if (l[k] > max) max = l[k];
  let s = 0;
  for (let k = 0; k <= EOT; k++) s += Math.exp(l[k] - max);
  return l[i] - max - Math.log(s);
}

/** The words for names on the field, as a hint: "Nick Last, Snake 1, Dorito, out, shot by." */
export function hintText(words: string[]): string {
  const uniq = [...new Set(words.map((w) => w.trim()).filter(Boolean))];
  return ' ' + uniq.slice(0, 60).join(', ') + '.';
}
