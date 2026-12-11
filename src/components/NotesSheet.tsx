import { useRef, useState } from 'react';
import type { Layout, LayoutNote, NoteAuthor } from '../lib/types';
import { newId } from '../lib/store';
import { mergeNotes, notesFile, notesFromText, shareFiles } from '../lib/share';
import { Sheet } from './Sheet';
import { STATUS_TEXT, cleanTeamCode, makeTeamCode, onlineReady, teamCodeOk, type SyncStatus } from '../lib/teamSync';

/** The tiny "who wrote it" tag: initials plus #number for players, initials plus Staff for staff. */
export function authorTag(by?: NoteAuthor): string {
  if (!by?.initials) return '';
  return by.staff ? `${by.initials} · Staff` : by.number ? `${by.initials} #${by.number}` : by.initials;
}

interface Props {
  layout: Layout;
  me?: NoteAuthor;
  onMe: (me: NoteAuthor) => void;
  /** Applies a change to the layout's notes (saved with the layout). */
  onNotes: (fn: (notes: LayoutNote[]) => LayoutNote[]) => void;
  onClose: () => void;
  flash: (text: string) => void;
  /** Online mode: team notes sync by themselves when there's internet. */
  online: boolean;
  team?: string;
  syncStatus: SyncStatus;
  onOnline: (online: boolean, team?: string) => void;
}

/**
 * Notes for a layout. Personal notes stay on this iPad. Team notes go out in a small file
 * (AirDrop, Messages or Files) and show up for everyone like any other note, with a tiny author tag.
 */
export default function NotesSheet({ layout, me, onMe, onNotes, onClose, flash, online, team, syncStatus, onOnline }: Props) {
  const notes = layout.notes ?? [];
  const [text, setText] = useState('');
  const [who, setWho] = useState<NoteAuthor>(me ?? { initials: '', staff: false, number: '' });
  const [askWho, setAskWho] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [codeOpen, setCodeOpen] = useState(false);
  const [code, setCode] = useState(team ?? '');
  const live = online && teamCodeOk(team);
  const whoOk = !!who.initials.trim() && (who.staff || !!who.number?.trim());

  const add = (team: boolean, by?: NoteAuthor) => {
    const now = Date.now();
    const n: LayoutNote = { id: newId(), text: text.trim(), at: now, edited: now, ...(team ? { team: true, by } : {}) };
    onNotes((list) => [...list, n]);
    setText('');
    flash(team ? (live ? 'Team note saved. It goes to the team by itself.' : 'Team note saved. Tap Send team notes to share it.') : 'Saved, just for you');
  };

  const shareToTeam = () => {
    if (!me?.initials) {
      setAskWho(true);
      return;
    }
    add(true, me);
  };

  const sendTeam = async () => {
    if (!notes.some((n) => n.team)) {
      flash('No team notes yet');
      return;
    }
    const r = await shareFiles([notesFile(layout)], layout.name + ' team notes');
    if (r === 'downloaded') flash('Saved the team notes file');
  };

  const importFile = async (f: File) => {
    try {
      const incoming = notesFromText(await f.text());
      const added = mergeNotes(notes, incoming).added;
      onNotes((list) => mergeNotes(list, incoming).notes);
      flash(added ? `Added ${added} team note${added > 1 ? 's' : ''}` : 'You already have those notes');
    } catch {
      flash("That file doesn't have team notes in it");
    }
  };

  return (
    <Sheet title="Notes" onClose={onClose}>
      <textarea className="text-input note-input" rows={3} autoFocus placeholder="e.g. Try a lane from the snake 50 to the Dorito" value={text} onChange={(e) => setText(e.target.value)} />

      {askWho ? (
        <div className="who-box">
          <p className="small">Who are you? This shows as a tiny tag on your team notes.</p>
          <div className="row gap-s wrap">
            <input className="text-input who-initials" placeholder="Initials" maxLength={3} value={who.initials} onChange={(e) => setWho({ ...who, initials: e.target.value.toUpperCase() })} />
            <button className={'btn seg' + (!who.staff ? ' on' : '')} onClick={() => setWho({ ...who, staff: false })}>Player</button>
            <button className={'btn seg' + (who.staff ? ' on' : '')} onClick={() => setWho({ ...who, staff: true })}>Staff</button>
            {!who.staff && <input className="text-input who-number" placeholder="Jersey #" inputMode="numeric" maxLength={3} value={who.number ?? ''} onChange={(e) => setWho({ ...who, number: e.target.value.replace(/\D/g, '') })} />}
          </div>
          <div className="row gap-s">
            <button
              className="btn primary"
              disabled={!whoOk || !text.trim()}
              onClick={() => {
                const clean: NoteAuthor = who.staff ? { initials: who.initials.trim(), staff: true } : { initials: who.initials.trim(), number: who.number?.trim() };
                onMe(clean);
                setAskWho(false);
                add(true, clean);
              }}
            >
              Share to team
            </button>
            <button className="btn" onClick={() => setAskWho(false)}>Back</button>
          </div>
        </div>
      ) : (
        <div className="row gap-s wrap">
          <button className="btn" disabled={!text.trim()} onClick={() => add(false)}>🔒 Save for me</button>
          <button className="btn primary" disabled={!text.trim()} onClick={shareToTeam}>👥 Share to team</button>
          {me?.initials && (
            <button className="btn ghost small who-chip" onClick={() => { setWho(me); setAskWho(true); }} title="Change who you are">
              You: {authorTag(me)}
            </button>
          )}
        </div>
      )}

      <div className="notes-list">
        {notes.length === 0 && <p className="muted small">No notes yet.</p>}
        {[...notes].reverse().map((n) => (
          <div key={n.id} className={'note-row' + (n.done ? ' done' : '')}>
            <button className={'btn toggle small' + (n.done ? ' on' : '')} onClick={() => onNotes((l) => l.map((x) => (x.id === n.id ? { ...x, done: !x.done, edited: Date.now() } : x)))} aria-label="Done">
              <span className="dot" />
            </button>
            <span className="note-text">{n.text}</span>
            <span className={'note-tag' + (n.team ? ' team' : '')}>{n.team ? authorTag(n.by) || 'Team' : 'Just me'}</span>
            <span className="muted small">{new Date(n.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
            <button className="btn ghost danger-text small" onClick={() => onNotes((l) => l.filter((x) => x.id !== n.id))}>Delete</button>
          </div>
        ))}
      </div>

      <div className="row gap-s wrap notes-share">
        <button className="btn" onClick={() => void sendTeam()}>📤 Send team notes</button>
        <button className="btn" onClick={() => fileRef.current?.click()}>📥 Add team notes from a file</button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void importFile(f);
          }}
        />
      </div>
      <div className="online-box">
        <div className="row gap-s wrap">
          <button
            className={'btn toggle' + (online ? ' on' : '')}
            disabled={!onlineReady()}
            onClick={() => {
              if (online) return onOnline(false, team);
              if (!teamCodeOk(team)) return setCodeOpen(true);
              onOnline(true, team);
            }}
          >
            <span className="dot" /> 🌐 Online {online ? 'on' : 'off'}
          </button>
          {onlineReady() && (
            <span className={'small sync-status ' + (live ? syncStatus : 'off')}>{online && !teamCodeOk(team) ? 'Needs a team code' : STATUS_TEXT[live ? syncStatus : 'off']}</span>
          )}
        </div>
        {!onlineReady() && <p className="muted small">Online isn't set up yet. Until it is, share team notes with the file buttons above.</p>}
        {onlineReady() && !codeOpen && teamCodeOk(team) && (
          <div className="row gap-s wrap">
            <span className="small">Team code: <b className="team-code">{team}</b></span>
            <button className="btn ghost small" onClick={() => { setCode(team ?? ''); setCodeOpen(true); }}>Change</button>
          </div>
        )}
        {onlineReady() && codeOpen && (
          <div className="who-box">
            <p className="small">Everyone on the team types the same team code. Make one here, then read it out to the others.</p>
            <div className="row gap-s wrap">
              <input className="text-input team-code-input" placeholder="Team code" autoCapitalize="none" autoCorrect="off" value={code} onChange={(e) => setCode(cleanTeamCode(e.target.value))} />
              <button className="btn" onClick={() => setCode(makeTeamCode())}>Make a new code</button>
            </div>
            <div className="row gap-s">
              <button
                className="btn primary"
                disabled={!teamCodeOk(code)}
                onClick={() => {
                  onOnline(true, cleanTeamCode(code));
                  setCodeOpen(false);
                  flash('Online is on. Team notes sync by themselves.');
                }}
              >
                Use this code and go online
              </button>
              <button className="btn" onClick={() => setCodeOpen(false)}>Back</button>
            </div>
            {!teamCodeOk(code) && code && <p className="muted small">At least 8 letters or numbers.</p>}
          </div>
        )}
      </div>
      <p className="muted small">
        {live
          ? 'Team notes sync by themselves for everyone with the same team code and the same layout name. With no internet they wait and go out later. The file buttons still work as a backup. "Just me" notes never leave this iPad.'
          : 'Team notes go out as a small file by AirDrop, Messages or Files. Whoever opens it here sees them as normal notes. "Just me" notes never leave this iPad.'}
      </p>
    </Sheet>
  );
}
