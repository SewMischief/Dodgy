import { useState } from 'react';
import { fmtStreamTime, parseStreamTime, videoAt } from './broadcast';
import { Ic } from '../lib/lineIcons';

/**
 * Broadcast time (Plan B step 3, optional): the game's video link and where this point starts in it, typed or
 * pasted (1:23:45, or a YouTube link with its time). Review then opens the video at that moment.
 */
export default function BroadcastFields({
  video,
  stream,
  streamEnd,
  onVideo,
  onStream,
  onStreamEnd,
}: {
  video?: string;
  stream?: number;
  streamEnd?: number;
  onVideo: (v?: string) => void;
  onStream: (s?: number) => void;
  onStreamEnd: (s?: number) => void;
}) {
  const [time, setTime] = useState(stream === undefined ? '' : fmtStreamTime(stream));
  const [end, setEnd] = useState(streamEnd === undefined ? '' : fmtStreamTime(streamEnd));
  const badEnd = end.trim() !== '' && parseStreamTime(end) === undefined;
  const endFirst = !badEnd && end.trim() !== '' && stream !== undefined && (parseStreamTime(end) ?? 0) <= stream;
  const [link, setLink] = useState(video ?? '');
  const bad = time.trim() !== '' && parseStreamTime(time) === undefined;
  const badLink = link.trim() !== '' && !videoAt(link, 0);
  return (
    <div className="broadcast">
      <label className="field-label">Game video link (optional)</label>
      <input
        className="text-input"
        inputMode="url"
        placeholder="https://youtube.com/…"
        value={link}
        onChange={(e) => setLink(e.target.value)}
        onBlur={() => {
          // A pasted link that carries a time fills in this point's time too.
          const v = link.trim();
          if (badLink) return;
          onVideo(v || undefined);
          const t = /[?&#]t=/.test(v) ? parseStreamTime(v) : undefined;
          if (t !== undefined && !time.trim()) {
            setTime(fmtStreamTime(t));
            onStream(t);
          }
        }}
      />
      {badLink && <p className="error small">That link can’t be opened. Paste the whole web address.</p>}
      <label className="field-label">This point starts at (stream time)</label>
      <input
        className="text-input"
        inputMode="numeric"
        placeholder="1:23:45"
        value={time}
        onChange={(e) => setTime(e.target.value)}
        onBlur={() => !bad && onStream(parseStreamTime(time))}
      />
      {bad && <p className="error small">Type it like 1:23:45 or 83:45.</p>}
      <label className="field-label">This point ends at (stream time)</label>
      <input
        className="text-input"
        inputMode="numeric"
        placeholder="1:24:30"
        value={end}
        onChange={(e) => setEnd(e.target.value)}
        onBlur={() => !badEnd && onStreamEnd(parseStreamTime(end))}
      />
      {badEnd && <p className="error small">Type it like 1:23:45 or 83:45.</p>}
      {endFirst && <p className="error small">That's before the start, so this point won't be timed.</p>}
      <p className="muted small">With both, the point's real length counts toward time in bunkers.</p>
    </div>
  );
}

/** Review's link to the video at a point's stream time, if both are set. */
export function WatchAt({ video, stream }: { video?: string; stream?: number }) {
  const href = video && stream !== undefined ? videoAt(video, stream) : undefined;
  if (!href) return null;
  return (
    <a className="btn" href={href} target="_blank" rel="noopener noreferrer">
      <Ic n="tv" /> Watch at {fmtStreamTime(stream!)}
    </a>
  );
}
