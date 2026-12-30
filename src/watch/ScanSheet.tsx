// Scan (Plan B step 8): reads a watcher's series of QR codes with the camera, in any order, until the copy is
// whole, then brings it in like Import. The free reader (jsQR, Apache-2.0) loads only when this opens. A photo of
// each code works too, for when the camera isn't allowed.
import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Sheet } from '../components/Sheet';
import { failWords } from '../lib/notSaved';
import { unpackText } from './link';
import { Parts } from './qrParts';

function read(img: CanvasImageSource, w: number, h: number, canvas: HTMLCanvasElement): string | null {
  const scale = Math.min(1, 800 / Math.max(w, h));
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const d = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(d.data, d.width, d.height, { inversionAttempts: 'dontInvert' })?.data ?? null;
}

export default function ScanSheet({ onClose }: { onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(document.createElement('canvas'));
  const parts = useRef(new Parts());
  const [got, setGot] = useState({ n: 0, of: 0 });
  const [msg, setMsg] = useState('');
  const [cam, setCam] = useState<'starting' | 'on' | 'off'>('starting');
  const finished = useRef(false);

  const take = async (text: string | null) => {
    if (!text || finished.current || !parts.current.add(text)) return;
    setGot({ n: parts.current.got.size, of: parts.current.total });
    const whole = parts.current.joined();
    if (!whole) return;
    finished.current = true;
    try {
      const { bringIn } = await import('../lib/bringIn');
      const r = await bringIn(await unpackText(whole));
      setMsg('message' in r ? r.message : 'Brought in.');
    } catch (e) {
      setMsg(failWords(e, 'That code couldn’t be read.'));
    }
  };

  // The camera runs only while this sheet is open, reading about 8 times a second.
  useEffect(() => {
    let stream: MediaStream | undefined;
    let timer = 0;
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
        setCam('on');
        timer = window.setInterval(() => {
          if (v.videoWidth && !finished.current) void take(read(v, v.videoWidth, v.videoHeight, canvas.current));
        }, 125);
      } catch {
        setCam('off');
      }
    })();
    return () => {
      window.clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const photos = async (files: FileList | null) => {
    for (const f of files ?? []) {
      const bmp = await createImageBitmap(f);
      await take(read(bmp, bmp.width, bmp.height, canvas.current));
      bmp.close();
    }
  };

  return (
    <Sheet title="Scan watcher QR codes" onClose={onClose}>
      {!msg && <video ref={video} className="scan-video" playsInline muted hidden={cam !== 'on'} />}
      {cam === 'off' && !msg && <p className="muted">The camera isn’t available. Allow it in Settings, or take a photo of each code below.</p>}
      {cam === 'starting' && <p className="muted">Starting the camera…</p>}
      <p className="scan-progress" role="status">
        {msg ? msg : got.of ? <b>{got.n} of {got.of} parts</b> : 'Hold the watcher’s phone up to the camera.'}
      </p>
      {!msg && (
        <label className="btn">
          Read from photos
          <input type="file" accept="image/*" multiple hidden onChange={(e) => void photos(e.target.files)} />
        </label>
      )}
      <div className="sheet-actions">
        <button className="btn primary" onClick={onClose}>{msg ? 'Done' : 'Cancel'}</button>
      </div>
    </Sheet>
  );
}
