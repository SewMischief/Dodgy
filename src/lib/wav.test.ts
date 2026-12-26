import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toWav, wav } from './wav.ts';

test('sound samples become a plain 16-bit WAV', async () => {
  const blob = wav(new Float32Array([0, 1, -1, 2]), 16000);
  const v = new DataView(await blob.arrayBuffer());
  const word = (at: number) => String.fromCharCode(...new Uint8Array(v.buffer, at, 4));
  assert.equal(blob.type, 'audio/wav');
  assert.deepEqual([word(0), word(8), word(36)], ['RIFF', 'WAVE', 'data']);
  assert.deepEqual([v.byteLength, v.getUint32(4, true), v.getUint32(24, true), v.getUint32(40, true)], [52, 44, 16000, 8]);
  assert.deepEqual([44, 46, 48, 50].map((at) => v.getInt16(at, true)), [0, 32767, -32767, 32767]);
});

test('a recording this device cannot read back still goes out as it was', async () => {
  const sound = new Blob(['x'], { type: 'audio/webm' });
  assert.equal(await toWav(sound), sound);
});
