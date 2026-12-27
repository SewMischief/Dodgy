// A recording as WAV, the one kind every phone, mail app, and computer opens. Browsers record in their own kinds, and an
// iPhone can't open some of them (Android's WebM, for one).

const RATE = 16000; // clear speech, about 2 MB a minute, and what the speech-to-words model uses

/** 16-bit, one-channel WAV from sound samples between -1 and 1. */
export function wav(samples: Float32Array, rate = RATE): Blob {
  const v = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const word = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  word(0, 'RIFF');
  v.setUint32(4, 36 + samples.length * 2, true);
  word(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // plain samples
  v.setUint16(22, 1, true); // one channel
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  word(36, 'data');
  v.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 0x7fff, true));
  return new Blob([v.buffer], { type: 'audio/wav' });
}

/** The recording as WAV, or as it was if this device can't read it back. */
export async function toWav(sound: Blob): Promise<Blob> {
  try {
    const heard = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await sound.arrayBuffer());
    return wav(heard.getChannelData(0)); // a mic puts the same voice in every channel
  } catch {
    return sound;
  }
}
