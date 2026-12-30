// Your profile › Back up everything, Restore, Undo last restore, and the app version with Update now. In Dodgy and Field Day.
import { useEffect, useRef, useState } from 'react';
import { Confirm } from './Sheet';
import { APP_NAME, SOLO } from '../lib/solo';
import { APP_VERSION } from '../lib/version';
import { updateHeld, updateNow, useUpdateWaiting } from '../lib/update';
import { anyUnsaved, NOT_YET } from '../lib/wouldLose';

export type Restore = { text: string; at: number; items: number; undo?: boolean };

/** One file with everything on this iPad (Goldy, Dec 11): back up in one tap, restore from the same file. */
export default function BackupPanel({ restore, setRestore }: { restore: Restore | null; setRestore: (r: Restore | null) => void }) {
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const pick = useRef<HTMLInputElement>(null);
  useEffect(() => {
    void import('../lib/backup').then((b) => b.beforeRestore()).then((x) => setCanUndo(!!x));
  }, []);
  const [clips, setClips] = useState(true);
  const backup = async () => {
    setBusy(true);
    try {
      const { backupFile } = await import('../lib/backup');
      const { shareFiles } = await import('../lib/share');
      const late = SOLO ? [] : await (await import('../track/unsaved')).lateEntries();
      const f = await backupFile({ clips, field: SOLO, late });
      const r = await shareFiles([f], APP_NAME + ' backup');
      setMsg(r === 'cancelled' ? '' : `Backup made (${(f.size / 1024 / 1024).toFixed(1)} MB). Keep it in Files or iCloud Drive.`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'The backup didn’t finish.');
    }
    setBusy(false);
  };
  const choose = async (f: File) => {
    try {
      const text = await f.text();
      const { readBackup } = await import('../lib/backup');
      const r = readBackup(text, SOLO);
      setRestore({ text, at: r.at, items: r.items });
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'That file could not be read.');
    }
  };
  return (
    <section className="lib-panel arc-backup">
      <div className="ev-kicker">Back up everything</div>
      <p className="muted small">One file with all your {SOLO ? 'fields, photos,' : 'layouts, events, rosters, matches, notes, photos,'} and settings. Save it to Files or iCloud Drive. Restoring puts this device back exactly as the file was.</p>
      <div className="row gap wrap">
        <button className="btn primary" disabled={busy} onClick={() => void backup()}>Back up everything</button>
        {!SOLO && (
          <label className="row gap small">
            <input type="checkbox" checked={clips} onChange={(e) => setClips(e.target.checked)} /> With voice clips
          </label>
        )}
        <button className="btn" onClick={() => pick.current?.click()}>Restore from a backup…</button>
        {canUndo && (
          <button
            className="btn"
            onClick={async () => {
              const b = await (await import('../lib/backup')).beforeRestore();
              if (b) setRestore({ text: JSON.stringify(b), at: b.at, items: b.idb.length, undo: true });
            }}
          >
            Undo last restore
          </button>
        )}
        <input ref={pick} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void choose(f); e.target.value = ''; }} />
      </div>
      {msg && <p className="small">{msg}</p>}
      <VersionLine />
      {restore && (
        <Confirm
          title={restore.undo ? 'Undo the last restore?' : 'Restore this backup?'}
          message={`Made ${new Date(restore.at).toLocaleString()}. Everything on this device goes back to how it was then. What's here now is kept, so you can undo this.`}
          okLabel="Restore"
          danger
          onOk={async () => {
            const b = await import('../lib/backup');
            try {
              await b.restoreBackup(b.readBackup(restore.text, SOLO).file);
              location.reload();
            } catch (e) {
              setRestore(null);
              setMsg((e as Error).message);
            }
          }}
          onClose={() => setRestore(null)}
        />
      )}
    </section>
  );
}

/** Which Dodgy this device runs (every saved copy carries it), and Update now when a new one is waiting. */
function VersionLine() {
  const waiting = useUpdateWaiting();
  return (
    <p className="small arc-version">
      <span>This device runs {APP_NAME} <b>{APP_VERSION}</b>.</span>
      {waiting && (
        <>
          <span className="muted">{anyUnsaved() ? NOT_YET : updateHeld() ? 'A new version is waiting until the Live event is closed.' : 'A new version goes in the next time you switch away from ' + APP_NAME + '.'}</span>
          <button className="btn" onClick={updateNow}>Update now</button>
        </>
      )}
    </p>
  );
}
