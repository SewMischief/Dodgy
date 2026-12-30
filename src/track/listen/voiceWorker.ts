// The voice model's own thread, so the field never stutters while it listens. Loaded only when the mic is first used.
// Model files are kept in their own cache ("dodgy-voice"), so after one download it works with no signal.

import * as ort from 'onnxruntime-web/wasm';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { Vocab } from './whisper';
import { transcribe, type Model, type Ort, type VoiceMeta } from './engine';
import { VOICE_CACHE } from '../../lib/offlineCaches';

export type ToWorker = { type: 'load' | 'save'; base: string } | { type: 'hear'; id: number; pcm: Float32Array; hint: string[] };
export type FromWorker =
  | { type: 'progress'; got: number; total: number }
  | { type: 'ready'; loadMs: number }
  | { type: 'failed'; error: string }
  | { type: 'heard'; id: number; text: string; noSpeech: number; sure: number; ms: number; failed?: true };

const post = (m: FromWorker, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(m, transfer);
let model: Promise<Model> | null = null;

/** Fetches a file once, then from the cache forever (works offline). Counts bytes for the progress bar. */
async function getFile(url: string, onBytes: (n: number) => void): Promise<ArrayBuffer> {
  const cache = await caches.open(VOICE_CACHE);
  const hit = await cache.match(url);
  if (hit) {
    const b = await hit.arrayBuffer();
    onBytes(b.byteLength);
    return b;
  }
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`${res.status} for ${url.split('/').pop()}`);
  const parts: Uint8Array[] = [];
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    onBytes(value.byteLength);
  }
  const blob = new Blob(parts as BlobPart[]);
  await cache.put(url, new Response(blob));
  return blob.arrayBuffer();
}

/** Every file listening needs, from the phone when it's there. */
async function getAll(base: string) {
  const meta = (await (await fetch(base + 'meta.json', { cache: 'no-cache' }).catch(() => caches.match(base + 'meta.json')))?.json()) as VoiceMeta;
  await (await caches.open(VOICE_CACHE)).put(base + 'meta.json', new Response(JSON.stringify(meta)));
  const wasmSize = 15_000_000;
  const total = Object.values(meta.files).reduce((a, b) => a + b, 0) + wasmSize;
  let got = 0;
  let last = 0;
  const tick = (n: number) => {
    got += n;
    if (got - last > 500_000 || got >= total) (last = got), post({ type: 'progress', got, total });
  };
  const wasm = await getFile(wasmUrl, tick);
  const [encB, decB, tok] = await Promise.all(['encoder.onnx', 'decoder.onnx', 'tokens.txt'].map((f) => getFile(base + f, tick)));
  return { meta, wasm, encB, decB, tok };
}

async function load(base: string): Promise<Model> {
  const t0 = performance.now();
  const { meta, wasm, encB, decB, tok } = await getAll(base);
  ort.env.wasm.numThreads = 1; // GitHub Pages can't turn on shared memory, so one thread
  ort.env.wasm.wasmBinary = wasm;
  const enc = await ort.InferenceSession.create(new Uint8Array(encB));
  // Unpack the 8-bit word table once at load, not on every word.
  const dec = await ort.InferenceSession.create(new Uint8Array(decB), { extra: { session: { disable_quant_qdq: '1' } } });
  const vocab = new Vocab(new TextDecoder().decode(tok).trim().split('\n'));
  post({ type: 'ready', loadMs: Math.round(performance.now() - t0) });
  return { ort: ort as unknown as Ort, enc, dec, meta, vocab } as unknown as Model;
}

self.onmessage = async (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  if (m.type === 'load') {
    model ??= load(m.base);
    model.catch((err) => {
      model = null;
      post({ type: 'failed', error: String(err?.message ?? err) });
    });
    return;
  }
  if (m.type === 'save') {
    await getAll(m.base).then(
      () => post({ type: 'ready', loadMs: 0 }),
      (err) => post({ type: 'failed', error: String(err?.message ?? err) }),
    );
    return;
  }
  if (m.type === 'hear') {
    try {
      if (!model) throw new Error('Voice model not loaded');
      const t0 = performance.now();
      const h = await transcribe(await model, m.pcm, m.hint);
      post({ type: 'heard', id: m.id, ...h, ms: Math.round(performance.now() - t0) });
    } catch (err) {
      post({ type: 'failed', error: String((err as Error)?.message ?? err) });
      post({ type: 'heard', id: m.id, text: '', noSpeech: 1, sure: 0, ms: 0, failed: true });
    }
  }
};
