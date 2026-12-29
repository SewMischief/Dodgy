import { useRef, useState } from 'react';
import type { Layout, LayoutNote } from '../lib/types';
import { mergeNotes, notesFile, notesFromText, shareFiles } from '../lib/share';
import TeamCodeBox from '../components/TeamCodeBox';
import { STATUS_TEXT, onlineReady, teamCodeOk, type SyncStatus } from '../lib/teamSync';

interface Props {
  layout: Layout;
  /** Applies a change to the layout's notes (saved with the layout). */
  onNotes: (fn: (notes: LayoutNote[]) => LayoutNote[]) => void;
  flash: (text: string) => void;
  /** Online mode: team notes sync by themselves when there's internet. */
  online: boolean;
  team?: string;
  syncStatus: SyncStatus;
  onOnline: (online: boolean, team?: string) => void;
}

/**
 * Sending and adding a layout's team notes, folded at the end of its notes list. Team notes go out in a small file
 * (AirDrop, Messages or Files) and show up for everyone like any other note, with a tiny author tag.
 */
export default function NoteFiles({ layout, onNotes, flash, online, team, syncStatus, onOnline }: Props) {
  const notes = layout.notes ?? [];
  const fileRef = useRef<HTMLInputElement>(null);
  const [codeOpen, setCodeOpen] = useState(false);
  const live = online && teamCodeOk(team);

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
    <details className="ss-more">
      <summary>Send or add team notes</summary>
      <div className="row gap-s wrap notes-share">
        <button className="btn" onClick={() => void sendTeam()}>Send team notes</button>
        <button className="btn" onClick={() => fileRef.current?.click()}>Add team notes from a file</button>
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
            <span className="dot" /> Online {online ? 'on' : 'off'}
          </button>
          {onlineReady() && (
            <span className={'small sync-status ' + (live ? syncStatus : 'off')}>{online && !teamCodeOk(team) ? 'Needs a team code' : STATUS_TEXT[live ? syncStatus : 'off']}</span>
          )}
        </div>
        {!onlineReady() && <p className="muted small">Online is saved for later. Share team notes with the file buttons above.</p>}
        {onlineReady() && !codeOpen && teamCodeOk(team) && (
          <div className="row gap-s wrap">
            <span className="small">Team code: <b className="team-code">{team}</b></span>
            <button className="btn ghost small" onClick={() => setCodeOpen(true)}>Change</button>
          </div>
        )}
        {onlineReady() && codeOpen && (
          <TeamCodeBox
            team={team}
            action="Use this code and go online"
            onBack={() => setCodeOpen(false)}
            onUse={(c) => {
              onOnline(true, c);
              setCodeOpen(false);
              flash('Online is on. Team notes sync by themselves.');
            }}
          />
        )}
      </div>
      <p className="muted small">
        {live
          ? 'Team notes sync by themselves for everyone with the same team code and the same layout name. With no internet they wait and go out later. The file buttons still work as a backup. "Just me" notes never leave this device.'
          : 'Team notes go out as a small file by AirDrop, Messages or Files. Whoever opens it here sees them as normal notes. "Just me" notes never leave this device.'}
      </p>
    </details>
  );
}
