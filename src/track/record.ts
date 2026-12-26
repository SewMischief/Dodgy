import { SPEECH_BPS, pickMime } from './gameNotes';

/** Starts the mic. Throws if it's blocked. `stop` turns the mic off and gives back the sound. */
export async function record(): Promise<{ stop: () => Promise<Blob> }> {
  const mime = typeof MediaRecorder !== 'undefined' ? pickMime((m) => MediaRecorder.isTypeSupported(m)) : undefined;
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const micOff = () => stream.getTracks().forEach((t) => t.stop());
  const chunks: Blob[] = [];
  try {
    const rec = new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: SPEECH_BPS });
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const ended = new Promise<void>((done) => (rec.onstop = () => done()));
    rec.start();
    return {
      stop: async () => {
        // A phone call can end the recording first.
        if (rec.state !== 'inactive') rec.stop();
        await ended;
        micOff();
        return new Blob(chunks, { type: rec.mimeType || mime || 'audio/mp4' });
      },
    };
  } catch (e) {
    micOff();
    throw e;
  }
}
