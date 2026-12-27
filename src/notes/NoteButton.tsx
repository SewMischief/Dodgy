import { lazy, Suspense, useEffect, useState } from 'react';
import type { Offset } from '../lib/logoPos';
import { Ic } from '../lib/lineIcons';
import NoteForm from './NoteForm';
import { closeNote, openNote, useNoteBox, useOnlyButton } from './box';
import './notes.css';

// Marked pure so Field Day, which has no notes, leaves the files out.
const NotesSheet = /* @__PURE__ */ lazy(() => import('./NotesSheet'));

/**
 * The Note button beside the Dodgy face, on every page (Goldy, Dec 26: "a notes button always off of dodgy (to side),
 * then it drops down the notes menu"). It goes where the face is dragged, and steps aside while the menu is open.
 */
export default function NoteButton({ at }: { at: Offset }) {
  const box = useNoteBox();
  const only = useOnlyButton();
  const [list, setList] = useState(false);
  // Pages leave room for it beside their titles.
  useEffect(() => void (document.documentElement.dataset.notes = ''), []);
  if (!only) return null;
  // By the right edge it goes on the face's other side.
  const x = at.x + (at.x + 136 > window.innerWidth ? -64 : 64);
  return (
    <>
      <button
        className={'nt-btn' + (box.open ? ' on' : '')}
        style={{ transform: `translate(${x}px, ${at.y}px)` }}
        onClick={() => (box.open ? closeNote() : openNote())}
        aria-expanded={box.open}
        aria-label={box.open ? 'Close the note' : 'New note'}
      >
        <Ic n="edit" />
        <small>Note</small>
      </button>
      {box.open && <NoteForm key={box.n} onList={() => setList(true)} />}
      {list && (
        <Suspense fallback={null}>
          <NotesSheet onClose={() => setList(false)} />
        </Suspense>
      )}
    </>
  );
}
