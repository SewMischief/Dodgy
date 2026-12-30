import { useContext, useEffect, useState, type ReactNode } from 'react';
import { closeDodgyMenu, DodgyNavContext } from '../components/DodgyMenu';
import { Sheet } from '../components/Sheet';
import { loadLibrary } from '../lib/store';
import type { LayoutNote, NoteAuthor } from '../lib/types';
import { editNote, openNote, samePlace, setNoteDots, useHere, useNoteDots, useWriting } from './box';
import { findNotes, type NoteRow } from './all';
import { dropDraft, loadGeneral, saveNote } from './save';

/** The tiny "who wrote it" tag: initials plus #number for players, initials plus Staff for staff. */
export function authorTag(by?: NoteAuthor): string {
  if (!by?.initials) return '';
  return by.staff ? `${by.initials} · Staff` : by.number ? `${by.initials} #${by.number}` : by.initials;
}

/**
 * The notes list. It opens on Here: the page's own notes, or the general ones on a page with none. All has every note on
 * this device, with one search. Tapping a note opens it where it was made, with what it's about picked.
 */
export default function NotesSheet({ files, onClose }: { /** Sending and adding team notes, on a layout. */ files?: ReactNode; onClose: () => void }) {
  const nav = useContext(DodgyNavContext);
  const here = useHere();
  const dots = useNoteDots();
  const writing = useWriting();
  const [all, setAll] = useState(false);
  const [rows, setRows] = useState<NoteRow[]>();
  const [general, setGeneral] = useState<LayoutNote[]>();
  const [q, setQ] = useState('');
  /** Notes deleted since this opened: Undo brings back the last one first. */
  const [gone, setGone] = useState<NoteRow[]>([]);
  const reload = () => {
    if (all) void Promise.all([import('./all'), loadLibrary()]).then(([a, lib]) => a.allNotes(lib)).then(setRows);
    else if (!here) void loadGeneral().then(setGeneral);
  };
  useEffect(reload, [all, !here, writing]); // eslint-disable-line react-hooks/exhaustive-deps

  const mine = (here ? here.notes : (general ?? [])).map((note): NoteRow => ({ note, where: note.about && here ? here.says(note.about) : (here?.name ?? 'General'), to: here?.place })).sort((a, b) => b.note.at - a.note.at);
  const shown = all ? findNotes(rows ?? [], q) : mine;
  const open = ({ note, to }: NoteRow) => {
    onClose();
    closeDodgyMenu();
    if (to && 'match' in to) return nav?.openNote?.(to);
    if (to && !samePlace(to, here?.place)) nav?.openNote?.(to);
    editNote(note, to);
  };
  const put = (r: NoteRow, note: LayoutNote) => {
    if (r.to && 'match' in r.to) return;
    void saveNote(note, r.to).then(reload);
  };
  const add = () => {
    onClose();
    closeDodgyMenu();
    openNote();
  };
  return (
    <Sheet title="Notes" onClose={onClose}>
      <div className="nt-tabs">
        <button className={'btn seg' + (all ? '' : ' on')} aria-pressed={!all} onClick={() => setAll(false)}>Here</button>
        <button className={'btn seg' + (all ? ' on' : '')} aria-pressed={all} onClick={() => setAll(true)}>All</button>
        <span className="spacer" />
        <button className="btn" onClick={add}>+ Note</button>
      </div>
      {all && <input className="text-input" type="search" placeholder="Search notes" aria-label="Search notes" value={q} onChange={(e) => setQ(e.target.value)} />}
      {gone.length > 0 && (
        <div className="nt-undo" role="status">
          <span>{gone.length > 1 ? `${gone.length} notes deleted` : 'Note deleted'}</span>
          <button className="btn small" onClick={() => { const r = gone.at(-1)!; put(r, { ...r.note, edited: Date.now() }); setGone(gone.slice(0, -1)); }}>Undo</button>
        </div>
      )}
      <div className="notes-list">
        {writing > 0 && <p className="muted small" role="status">Writing it down…</p>}
        {!writing && shown.length === 0 && <p className="muted small">{all ? (!rows ? 'Loading…' : q ? 'No notes match.' : 'No notes yet.') : 'No notes here yet.'}</p>}
        {shown.map((r) => {
          const n = r.note;
          const game = !!r.to && 'match' in r.to;
          return (
            <div key={n.id} className={'note-row' + (n.done ? ' done' : '')}>
              {r.to && 'layout' in r.to && (
                <button className={'btn toggle small' + (n.done ? ' on' : '')} onClick={() => put(r, { ...n, done: !n.done || undefined, edited: Date.now() })} aria-label="Done" aria-pressed={!!n.done}>
                  <span className="dot" />
                </button>
              )}
              <button className="nt-open" onClick={() => open(r)}>
                <span className="note-text">{n.text}</span>
                <small>
                  {r.where} · {new Date(n.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                  {n.team && <span className="note-tag team">{authorTag(n.by) || 'Team'}</span>}
                </small>
              </button>
              {!game && <button className="btn ghost danger-text small" onClick={() => { dropDraft(n); put(r, { ...n, text: '' }); setGone([...gone, r]); }}>Delete</button>}
            </div>
          );
        })}
      </div>
      <label className="dm-row">
        <span>Dots on the field</span>
        <input type="checkbox" className="dm-switch" checked={dots} onChange={(e) => setNoteDots(e.target.checked)} />
      </label>
      {!all && files}
    </Sheet>
  );
}
