import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Ic } from '../lib/lineIcons';
import { loadSettings, newId } from '../lib/store';
import type { LayoutNote, NoteAuthor, Settings } from '../lib/types';
import { useUnsaved } from '../track/unsaved';
import { closeNote, notesHere, samePlace, setAbout, useHere, useNoteBox, type NotePlace } from './box';
import { addWords, dropDraft, keepDraft, loadGeneral, saveNote } from './save';

// Marked pure so Field Day, which has no notes, leaves the files out.
const NoteMic = /* @__PURE__ */ lazy(() => import('./NoteMic'));
const PlayerPick = /* @__PURE__ */ lazy(() => import('./PlayerPick'));

/** Who a shared note says it's from: the tag set in Your profile, or the name's initials. */
function author(s: Settings): NoteAuthor | undefined {
  if (s.me?.initials) return s.me;
  const initials = (s.myName ?? '').trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 3).toUpperCase();
  return initials ? { initials } : undefined;
}

/**
 * The quick note box. Typing starts at once and saves by itself, and it says "Saved" only once it is. It says what the
 * note is about, which a tap takes off, and always starts as Just me; sharing is its own tap. The page stays in use
 * around it, so a tap on the field says what the note is about.
 */
export default function NoteForm({ onList }: { onList: () => void }) {
  const box = useNoteBox();
  const here = useHere();
  const [text, setText] = useState('');
  /** Whether what's typed is in, once that's known. */
  const [saved, setSaved] = useState<boolean>();
  const unsaved = useUnsaved();
  const [place, setPlace] = useState<NotePlace | undefined>(box.edit ? box.edit.place : here?.place);
  /** The name of a player picked from the list, whose page isn't the open one. */
  const [who, setWho] = useState<string>();
  const [picking, setPicking] = useState(false);
  const [team, setTeam] = useState(false);
  const [ready, setReady] = useState(!box.edit);
  const input = useRef<HTMLTextAreaElement>(null);
  /** The note as it should be saved, newer than what's on screen. `at` is where its last save went. */
  const cur = useRef<{ note: LayoutNote; place?: NotePlace; at?: { place?: NotePlace }; dirty: boolean }>({ note: { id: box.edit?.id ?? newId(), text: '', at: Date.now(), about: box.about }, place, dirty: false });
  const timer = useRef(0);

  const flush = () => {
    window.clearTimeout(timer.current);
    const c = cur.current;
    if (!c.dirty) return;
    c.dirty = false;
    // Nothing typed yet, or it was all deleted.
    if (!c.note.text.trim() && !c.at) return;
    const note = { ...c.note, edited: Date.now() };
    if (c.at && !samePlace(c.at.place, c.place)) void saveNote({ ...note, text: '' }, c.at.place);
    const save = saveNote(note, c.place).then((ok) => {
      if (ok) dropDraft(note);
      if (!c.dirty) setSaved(c.at && ok);
      return ok;
    });
    c.at = note.text.trim() ? { place: c.place } : undefined;
    return save;
  };
  const change = (patch: Partial<LayoutNote>, soon = false) => {
    cur.current.note = { ...cur.current.note, ...patch };
    cur.current.dirty = true;
    keepDraft(cur.current.note, cur.current.place);
    if (!soon) return flush();
    setSaved(undefined);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 300);
  };
  const type = (t: string) => {
    setText(t);
    change({ text: t }, true);
  };
  const move = (to?: NotePlace, name?: string) => {
    setWho(name);
    cur.current.place = to;
    setPlace(to);
    // Only a layout's notes can be shared.
    const share = team && !!to && 'layout' in to;
    setTeam(share);
    change({ team: share || undefined, by: share ? cur.current.note.by : undefined });
  };

  // An older note: its words, once the page it's on is open.
  useEffect(() => {
    if (ready || !box.edit) return;
    const { id, place: p } = box.edit;
    const show = (list: LayoutNote[]) => {
      const n = list.find((x) => x.id === id);
      if (!n) return closeNote();
      cur.current = { note: n, place: p, at: { place: p }, dirty: false };
      setText(n.text);
      setTeam(!!n.team);
      setSaved(true);
      setReady(true);
    };
    if (!p) void loadGeneral().then(show);
    else if (here && samePlace(here.place, p)) show(here.notes);
  }, [ready, here, box.edit]);

  // The page it's on never opened: don't leave Note looking open.
  useEffect(() => {
    if (ready || !box.edit) return;
    const t = window.setTimeout(closeNote, Math.max(0, box.edit.until - Date.now()));
    return () => window.clearTimeout(t);
  }, [ready, box.edit]);

  // The page changed to another field or player: this note is done.
  useEffect(() => {
    if (ready && place && !who && here && !samePlace(here.place, place)) closeNote();
  }, [ready, place, who, here]);

  // Something was tapped on the field, or the tag was taken off.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) return void (first.current = false);
    if (box.about && (who || !cur.current.place)) move(notesHere()?.place);
    change({ about: box.about });
  }, [box.about]);

  useEffect(() => {
    const hidden = () => document.visibilityState === 'hidden' && flush();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && closeNote();
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('pagehide', flush);
    window.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('keydown', esc);
      flush();
    };
  }, []);

  // In the tap itself, or an iPhone won't bring up its keyboard.
  useLayoutEffect(() => {
    if (ready) input.current?.focus();
  }, [ready]);
  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight + 4, 132) + 'px';
  }, [text, ready]);

  if (!ready) return null;
  const onLayout = !!place && 'layout' in place;
  const tag = !place ? 'General' : who ? who : box.about ? (here?.says(box.about) ?? box.about.name) : (here?.name ?? 'This page');
  const untag = () => {
    if (!place) move(here?.place);
    else if (box.about) setAbout(undefined);
    else move(undefined);
  };
  const share = async (on: boolean) => {
    setTeam(on);
    const by = on ? author(await loadSettings()) : undefined;
    change({ team: on || undefined, by });
  };
  const words = (said: string) => {
    const t = addWords(cur.current.note.text, said);
    setText(t);
    return change({ text: t });
  };
  return (
    <div className="nt-box" role="dialog" aria-label="Quick note">
      <div className="nt-row">
        <textarea ref={input} rows={1} maxLength={4000} value={text} onChange={(e) => type(e.target.value)} placeholder="Type a note" aria-label="Your note" />
        <Suspense fallback={<span className="nt-mic" />}>
          <NoteMic names={hints(here?.name, box.about?.name)} note={() => ({ note: cur.current.note, place: cur.current.place })} onWords={words} />
        </Suspense>
      </div>
      <div className="nt-row wrap">
        <button className={'nt-chip' + (place ? ' on' : '')} onClick={untag} disabled={!place && !here} aria-label={place ? `About ${tag}. Tap to take off.` : 'About nothing in particular'}>
          {tag}
          {place && <Ic n="cross" />}
        </button>
        <button className="nt-link" aria-expanded={picking} onClick={() => setPicking(!picking)}>Player</button>
        {onLayout && !box.about && <span className="nt-hint">or tap what it’s about</span>}
        {/* One that waited for room says so once it's in. A field saves its own, and says when it can't. */}
        <span className="nt-status" role="status">{saved === undefined ? '' : saved || (!onLayout && !unsaved) ? 'Saved' : 'Not saved'}</span>
      </div>
      {picking && (
        <Suspense fallback={null}>
          <PlayerPick
            team={here && 'team' in here.place ? here.place.team : undefined}
            onPick={(to, name) => {
              setPicking(false);
              setAbout(undefined);
              move(to, name);
              input.current?.focus();
            }}
          />
        </Suspense>
      )}
      <div className="nt-row wrap">
        <span className="nt-who">
          {team ? 'Team, when you send' : <><Ic n="lock" /> Just me</>}
        </span>
        {onLayout && (team || !here?.mineOnly) && (
          <button className="nt-link" disabled={!text.trim()} onClick={() => void share(!team)}>
            {team ? 'Make it just me' : 'Share with team'}
          </button>
        )}
        <span className="nt-end">
          <button
            className="nt-link"
            onClick={() => {
              closeNote();
              (here?.onList ?? onList)();
            }}
          >
            Notes ›
          </button>
          <button className="nt-done" onClick={closeNote}>Done</button>
        </span>
      </div>
    </div>
  );
}

const hints = (...names: Array<string | undefined>) => names.filter((n): n is string => !!n);
