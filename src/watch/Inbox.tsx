// A team's scouting notes inbox (Plan B steps 6a and 8): notes from watchers about this team (tendencies, habits,
// plans overheard) wait here marked new. Keep adds one to the team's notes (where it can be edited); Dismiss
// sets it aside. Both are remembered.
import { useEffect, useState } from 'react';
import { norm } from '../lib/names';
import type { WatchCopy } from './copy';
import { listCopies, loadHandled, noteId, setHandled } from './store';

interface New {
  id: string;
  by: string;
  text: string;
  at: number;
}

export default function Inbox({ names, onKeep }: { names: string[]; onKeep: (text: string, by: string, at: number) => void }) {
  const [list, setList] = useState<New[] | null>(null);
  const keys = names.map(norm).join('|');
  useEffect(() => {
    void (async () => {
      const [copies, handled] = await Promise.all([listCopies(), loadHandled()]);
      const want = new Set(keys.split('|'));
      setList(
        copies
          .flatMap((c: WatchCopy) => c.notes.filter((n) => want.has(norm(n.team))).map((n) => ({ id: noteId(c.dev, n.at), by: c.by.trim() || 'A watcher', text: n.text, at: n.at })))
          .filter((n) => !handled.includes(n.id))
          .sort((a, b) => b.at - a.at),
      );
    })();
  }, [keys]);
  if (!list?.length) return null;
  const done = async (n: New, keep: boolean) => {
    if (keep) onKeep(n.text, n.by, n.at);
    await setHandled(n.id);
    setList(list.filter((x) => x.id !== n.id));
  };
  return (
    <div className="wi-box">
      <div className="ro-sec">New from watchers ({list.length})</div>
      {list.map((n) => (
        <div key={n.id} className="tp-note wi-note">
          <div className="tp-note-meta"><span className="wi-new">New</span> {n.by} · {new Date(n.at).toLocaleDateString([], { month: 'short', day: 'numeric' })}</div>
          <div className="tp-note-text">{n.text}</div>
          <div className="row gap">
            <button className="btn" onClick={() => void done(n, true)}>Keep</button>
            <button className="btn ghost" onClick={() => void done(n, false)}>Dismiss</button>
          </div>
        </div>
      ))}
    </div>
  );
}
