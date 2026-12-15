// The watcher page's "Send by QR codes": the copy, packed and split into a short series of QR codes that play one
// after another, for the coach to scan with Dodgy's Scan button. Works with no signal.
import { useEffect, useState } from 'react';
import type { WatchCopy } from './copy';
import { packText } from './link';
import Qr from './Qr';
import { toParts } from './qrParts';

export default function QrSend({ copy, onBack }: { copy: WatchCopy; onBack: () => void }) {
  const [parts, setParts] = useState<string[] | null>(null);
  const [i, setI] = useState(0);
  const [play, setPlay] = useState(true);
  useEffect(() => void packText(JSON.stringify(copy)).then((p) => setParts(toParts(p))), [copy]);
  useEffect(() => {
    if (!parts || parts.length < 2 || !play) return;
    const t = window.setInterval(() => setI((x) => (x + 1) % parts.length), 1200);
    return () => window.clearInterval(t);
  }, [parts, play]);
  if (!parts) return null;
  return (
    <div className="w-page">
      <button className="w-back" onClick={onBack}>‹ Games</button>
      <h1>Send by QR codes</h1>
      <p className="w-small">Show this to the coach. They tap Scan in Dodgy and hold it up until every part is in. Turn your screen brightness up.</p>
      <Qr text={parts[i]} label={`QR code, part ${i + 1} of ${parts.length}`} />
      <p className="w-center"><b>Part {i + 1} of {parts.length}</b></p>
      {parts.length > 1 && (
        <div className="w-row">
          <button className="w-btn" onClick={() => { setPlay(false); setI((i + parts.length - 1) % parts.length); }}>‹ Back</button>
          <button className="w-btn" onClick={() => setPlay(!play)}>{play ? 'Pause' : 'Play'}</button>
          <button className="w-btn" onClick={() => { setPlay(false); setI((i + 1) % parts.length); }}>Next ›</button>
        </div>
      )}
    </div>
  );
}
