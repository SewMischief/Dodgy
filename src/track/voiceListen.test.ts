// Runs the real voice model (public/voice) in Node on recorded sample calls: the same code the phone runs.
// The samples are computer voices (espeak-ng), so they're harder to hear than a person.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import * as ort from 'onnxruntime-web';
import type { Model, Ort } from './listen/engine.ts';

// The app's own files import each other without ".ts"; let Node find them the way Vite does.
register(
  'data:text/javascript,' +
    encodeURIComponent(`export async function resolve(s, c, next) {
  try { return await next(s, c); } catch (e) { if (s.startsWith('.') && !/\\.[a-z]+$/.test(s)) return next(s + '.ts', c); throw e; }
}`),
);
let Vocab: typeof import('./listen/whisper.ts').Vocab;
let transcribe: typeof import('./listen/engine.ts').transcribe;
let callsFrom: typeof import('./voice.ts').callsFrom;
before(async () => {
  ({ Vocab } = await import('./listen/whisper.ts'));
  ({ transcribe } = await import('./listen/engine.ts'));
  ({ callsFrom } = await import('./voice.ts'));
});

const dir = new URL('../../public/voice/', import.meta.url);
const fx = (f: string) => new URL('./listen/fixtures/' + f, import.meta.url);

function wav16k(path: URL): Float32Array {
  const b = readFileSync(path);
  let o = 12;
  while (o < b.length) {
    const id = b.toString('ascii', o, o + 4);
    const size = b.readUInt32LE(o + 4);
    if (id === 'data') {
      const d = b.subarray(o + 8, o + 8 + size);
      const x = new Float32Array(d.length / 2);
      for (let i = 0; i < x.length; i++) x[i] = d.readInt16LE(i * 2) / 32768;
      return x;
    }
    o += 8 + size + (size & 1);
  }
  throw new Error('no data');
}

let model: Promise<Model> | undefined;
const load = () =>
  (model ??= (async () => {
    ort.env.wasm.numThreads = 1;
    const meta = JSON.parse(readFileSync(new URL('meta.json', dir), 'utf8'));
    const enc = await ort.InferenceSession.create(readFileSync(new URL('encoder.onnx', dir)));
    const dec = await ort.InferenceSession.create(readFileSync(new URL('decoder.onnx', dir)), { extra: { session: { disable_quant_qdq: '1' } } });
    const vocab = new Vocab(readFileSync(new URL('tokens.txt', dir), 'utf8').trim().split('\n'));
    return { ort: ort as unknown as Ort, enc, dec, meta, vocab } as unknown as Model;
  })());

const ctx = {
  players: [
    { team: 'A' as const, player: 'a1', number: '21', name: 'Ben Challenger', alive: true, side: 'left' as const },
    { team: 'A' as const, player: 'a2', number: '9', name: 'Cole Scott', alive: true, side: 'left' as const },
  ],
  places: [{ name: 'snake 1', base: 'snake', side: 'left' as const, x: 40, y: 10 }],
  teamNames: { A: 'Seattle Uprising', B: 'New Jersey Leverage' },
};

test('hears a spoken call and it becomes a move', { timeout: 120_000 }, async () => {
  const m = await load();
  const h = await transcribe(m, wav16k(fx('challenger-to-snake-one.wav')), ['Ben Challenger', 'Cole Scott', 'Snake']);
  assert.match(h.text, /challenger/i);
  assert.match(h.text, /snake (1|one)/i);
  const [call] = callsFrom(h.text, ctx);
  assert.equal(call.why, undefined);
  assert.equal(call.cmds[0].kind, 'move');
});

test('wind and hiss give no words, not a made-up line', { timeout: 120_000 }, async () => {
  const h = await transcribe(await load(), wav16k(fx('wind-noise.wav')));
  assert.equal(h.text, '');
});

test('silence gives no words', { timeout: 120_000 }, async () => {
  const h = await transcribe(await load(), new Float32Array(16000 * 2));
  assert.equal(h.text, '');
});

test('48 kHz phone sound comes down to 16 kHz, and the model still hears it', { timeout: 120_000 }, async () => {
  const { resample } = await import('./listen/whisper.ts');
  const a16 = wav16k(fx('challenger-to-snake-one.wav'));
  // Up to 48 kHz by repeating samples, then back down.
  const a48 = new Float32Array(a16.length * 3).map((_, i) => a16[Math.floor(i / 3)]);
  const back = resample(a48, 48000);
  assert.equal(back.length, a16.length);
  const h = await transcribe(await load(), back, ['Ben Challenger', 'Snake']);
  assert.match(h.text, /challenger/i);
  // A sine at 1 kHz keeps its level.
  const sine = new Float32Array(44100).map((_, i) => Math.sin((2 * Math.PI * 1000 * i) / 44100));
  const r = resample(sine, 44100);
  assert.equal(r.length, 16000);
  assert.ok(Math.max(...r) > 0.9);
});
