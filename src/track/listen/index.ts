// The app's side of offline voice: start the worker on first use, get the model once, and turn a recording into words.
// Nothing here loads until the mic is first used (Goldy: keep the app lean).

import type { FromWorker, ToWorker } from './voiceWorker';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { VOICE_CACHE } from '../../lib/offlineCaches';
import { resample } from './whisper';

export interface Heard {
  text: string;
  noSpeech: number;
  sure: number;
  /** Time the phone took to listen, in ms. */
  ms: number;
  /** Listening went wrong, so no words doesn't mean that nothing was said. */
  failed?: true;
}

const base = () => new URL('voice/', document.baseURI).href;
let worker: Worker | null = null;
let ready: Promise<void> | null = null;
let nextId = 1;
const waiting = new Map<number, (h: Heard) => void>();
const progressFns = new Set<(got: number, total: number) => void>();
let failFn: ((msg: string) => void) | null = null;

/** Is everything listening needs already on this phone (so voice works offline)? A download cut short leaves some out. */
export async function voiceOnPhone(): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  const cache = await caches.open(VOICE_CACHE);
  const need = [...['meta.json', 'encoder.onnx', 'decoder.onnx', 'tokens.txt'].map((f) => base() + f), new URL(wasmUrl, document.baseURI).href];
  return (await Promise.all(need.map((u) => cache.match(u)))).every(Boolean);
}

/** Download size in MB, for the ask before the first download. */
export async function voiceSizeMb(): Promise<number> {
  try {
    const meta = await (await fetch(base() + 'meta.json')).json();
    return Math.round((Object.values(meta.files as Record<string, number>).reduce((a, b) => a + b, 0) + 15_000_000) / 1e6);
  } catch {
    return 96;
  }
}

/** Starts the worker and gets the model (from the cache when it's on the phone). */
export function loadVoice(onProgress?: (got: number, total: number) => void): Promise<void> {
  if (onProgress) progressFns.add(onProgress);
  if (ready) return ready;
  worker = new Worker(new URL('./voiceWorker.ts', import.meta.url), { type: 'module' });
  ready = new Promise<void>((done, fail) => {
    failFn = (msg) => fail(new Error(msg));
    worker!.onmessage = (e: MessageEvent<FromWorker>) => {
      const m = e.data;
      if (m.type === 'progress') progressFns.forEach((f) => f(m.got, m.total));
      else if (m.type === 'ready') done();
      else if (m.type === 'failed') failFn?.(m.error);
      else if (m.type === 'heard') {
        waiting.get(m.id)?.({ text: m.text, noSpeech: m.noSpeech, sure: m.sure, ms: m.ms, failed: m.failed });
        waiting.delete(m.id);
      }
    };
  });
  ready.catch(() => {
    worker?.terminate();
    worker = null;
    ready = null;
  });
  if (typeof navigator !== 'undefined' && navigator.storage?.persist) void navigator.storage.persist();
  worker.postMessage({ type: 'load', base: base() } satisfies ToWorker);
  return ready;
}

/** Downloads what listening needs without starting it (Your profile › Save everything for offline). */
export function saveVoice(onProgress: (got: number, total: number) => void): Promise<void> {
  const w = new Worker(new URL('./voiceWorker.ts', import.meta.url), { type: 'module' });
  return new Promise<void>((done, fail) => {
    w.onerror = () => fail(new Error('Voice did not load'));
    w.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      if (data.type === 'progress') onProgress(data.got, data.total);
      else if (data.type === 'ready') done();
      else if (data.type === 'failed') fail(new Error(data.error));
    };
    w.postMessage({ type: 'save', base: base() } satisfies ToWorker);
  }).finally(() => w.terminate());
}

/** A recording (any type the phone made) as 16 kHz mono, which is what Whisper hears. */
export async function toPcm(blob: Blob): Promise<Float32Array> {
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AC();
  try {
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
    const mono = new Float32Array(buf.length);
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < d.length; i++) mono[i] += d[i] / buf.numberOfChannels;
    }
    return resample(mono, buf.sampleRate);
  } finally {
    void ctx.close();
  }
}

/** Words from a recording. `hint`: names that may be said. Empty text = nothing heard. */
export async function hear(blob: Blob, hint: string[]): Promise<Heard> {
  await loadVoice();
  const pcm = await toPcm(blob);
  const id = nextId++;
  return new Promise<Heard>((done) => {
    waiting.set(id, done);
    worker!.postMessage({ type: 'hear', id, pcm, hint } satisfies ToWorker, [pcm.buffer]);
  });
}
