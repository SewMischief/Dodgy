// Runs the Whisper model on one recording. Shared by the phone's worker (src/track/listen/voiceWorker.ts) and the
// tests, which pass in onnxruntime's Node build instead of the web one.

import { SAMPLE_RATE, Vocab, chunks, decode, hasSound, hintText, logMel, type Heard } from './whisper';

export interface VoiceMeta {
  model: string;
  layers: number;
  width: number;
  nonSpeech: number[];
  files: Record<string, number>;
}

/* The bits of onnxruntime this uses (the web and Node builds share them). */
type Tensor = { data: unknown };
type TensorCtor = new (type: string, data: ArrayLike<number | bigint> | Float32Array | BigInt64Array, dims: number[]) => Tensor;
type Session = { run: (feeds: Record<string, Tensor>) => Promise<Record<string, Tensor>> };
export interface Ort {
  Tensor: TensorCtor;
}

export interface Model {
  ort: Ort;
  enc: Session;
  dec: Session;
  meta: VoiceMeta;
  vocab: Vocab;
}

const VOCAB = 51864;

/** Whisper's own "this was no speech" score above which we say nothing was heard. */
export const NO_SPEECH_CUT = 0.6;

/**
 * Words from 16 kHz mono sound. `hint` is names that may be said (players, bunkers), which helps spelling but is
 * never added to what was heard. Empty text means nothing was heard: never a made-up line.
 */
export async function transcribe(m: Model, audio: Float32Array, hint: string[] = []): Promise<Heard> {
  if (!hasSound(audio)) return { text: '', noSpeech: 1, sure: 0 };
  const { ort, enc, dec, meta, vocab } = m;
  const L = meta.layers;
  const D = meta.width;
  const nonSpeech = new Set(meta.nonSpeech);
  const prompt = hint.length ? vocab.encode(hintText(hint)) : [];
  const texts: string[] = [];
  let noSpeech = 1;
  let sure = 0;
  for (const piece of chunks(audio)) {
    const full = logMel(piece);
    // Only look at the part with sound (plus a little), not the whole 30 s: about 4x faster for a short call.
    const frames = Math.ceil(piece.length / 160);
    const T = Math.min(3000, Math.ceil((frames + 400) / 500) * 500);
    const mel = new Float32Array(80 * T);
    for (let r = 0; r < 80; r++) mel.set(full.subarray(r * 3000, r * 3000 + T), r * T);
    const e = await enc.run({ mel: new ort.Tensor('float32', mel, [1, 80, T]) });
    let kc = new ort.Tensor('float32', new Float32Array(L * 448 * D), [L, 1, 448, D]);
    let vc = new ort.Tensor('float32', new Float32Array(L * 448 * D), [L, 1, 448, D]);
    const step = async (tokens: number[], offset: number) => {
      const r = await dec.run({
        tokens: new ort.Tensor('int64', BigInt64Array.from(tokens.map(BigInt)), [1, tokens.length]),
        in_n_layer_self_k_cache: kc,
        in_n_layer_self_v_cache: vc,
        n_layer_cross_k: e.n_layer_cross_k,
        n_layer_cross_v: e.n_layer_cross_v,
        offset: new ort.Tensor('int64', BigInt64Array.from([BigInt(offset)]), [1]),
      });
      kc = r.out_n_layer_self_k_cache;
      vc = r.out_n_layer_self_v_cache;
      const l = r.logits.data as Float32Array;
      return tokens.map((_, i) => l.subarray(i * VOCAB, (i + 1) * VOCAB));
    };
    const secs = piece.length / SAMPLE_RATE;
    const d = await decode(step, nonSpeech, prompt, Math.ceil(12 + secs * 6));
    noSpeech = Math.min(noSpeech, d.noSpeech);
    if (d.noSpeech > NO_SPEECH_CUT && d.sure < -0.7) continue; // silence or wind: Whisper would make up "you" or "thank you"
    const t = vocab.decode(d.ids);
    if (t) texts.push(t), (sure += d.sure);
  }
  return { text: texts.join(' ').trim(), noSpeech, sure: texts.length ? sure / texts.length : 0 };
}
