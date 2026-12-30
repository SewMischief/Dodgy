import { useState } from 'react';
import { Sheet } from '../components/Sheet';
import { MAX_ATTACH_BYTES, attachKind, type GameNote } from './gameNotes';

type Where = Pick<GameNote, 'matchId' | 'pointId' | 'phase' | 'beat'>;

/** Type or paste a note, or attach a text file or a voice file from another app. It lands at this point and beat. */
export default function NoteSheet({ where, general, onSaved, onClose }: { where: Where; general?: GameNote['general']; onSaved: (n: GameNote) => void; onClose: () => void }) {
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');
  const save = async (n: Omit<GameNote, 'id' | keyof Where | 'at'>, audio?: string) => {
    const { addNote } = await import('./gameNotesStore');
    // Fixes in a general note wait to be checked, from the moment it's saved.
    onSaved(await addNote({ ...where, at: Date.now(), general, ...(general && n.text && { check: {} }), ...n }, audio));
    onClose();
  };
  const attach = async (f: File) => {
    const kind = attachKind(f);
    if (!kind) return setMsg('That file isn’t text or audio.');
    if (f.size > MAX_ATTACH_BYTES) return setMsg('That voice file is too big (over 15 MB). Trim it first.');
    if (kind === 'text') return save({ kind: 'text', text: (await f.text()).trim().slice(0, 20000) || undefined });
    const audio = await new Promise<string>((done) => {
      const r = new FileReader();
      r.onload = () => done(String(r.result));
      r.readAsDataURL(f);
    });
    await save({ kind: 'clip', mime: f.type || 'audio/mp4', bytes: f.size, text: undefined }, audio);
  };
  return (
    <Sheet title={general === 'match' ? 'Notes on the whole game' : general ? 'Notes on this point' : 'Add a note'} onClose={onClose}>
      <p className="muted small">{general === 'match' ? 'Kept with the game. Write “point 3, …” to fix something in a point.' : general ? 'Kept with this point. Fixes in it are shown to check.' : 'It lands on this point’s timeline, at this moment.'}</p>
      <textarea className="text-input note-text" rows={4} placeholder="Type or paste a note" value={text} onChange={(e) => setText(e.target.value)} />
      <label className="btn file-btn">
        Attach a text or voice file
        <input type="file" accept="text/*,audio/*,.txt,.m4a,.mp3,.wav,.aac,.webm,.ogg" hidden onChange={(e) => e.target.files?.[0] && void attach(e.target.files[0])} />
      </label>
      {msg && <p className="error small">{msg}</p>}
      <div className="sheet-actions">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" disabled={!text.trim()} onClick={() => void save({ kind: 'text', text: text.trim() })}>Save note</button>
      </div>
    </Sheet>
  );
}
