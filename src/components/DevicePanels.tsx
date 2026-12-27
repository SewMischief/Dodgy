// "This device" (Plan B steps 1 and 2): Back up everything, Restore, Undo last restore, the app version with
// Update now, Save everything for offline, Import, the storage meter, the Ready check, and Undo a data move. They live on Your profile,
// which the logo opens from every screen and every mode, so they're reachable while an event is Live.
import { useEffect, useState } from 'react';
import { Confirm, Sheet } from './Sheet';
import ThisDevice, { OfflinePanel } from './ThisDevice';
import BackupPanel, { type Restore } from './BackupPanel';
import type { DataMove, MoveRow } from '../lib/dataMoves';
import { Ic } from '../lib/lineIcons';

export default function DevicePanels() {
  // A backup brought in by Import asks the same "Restore?" question as Restore from a backup.
  const [restore, setRestore] = useState<Restore | null>(null);
  return (
    <>
      <BackupPanel restore={restore} setRestore={setRestore} />
      <OfflinePanel />
      <ThisDevice onRestore={setRestore} />
      <DataMovesPanel />
    </>
  );
}

/** Undo or redo the two big data moves; these were hidden web addresses before Plan B step 1. */
function DataMovesPanel() {
  const [moves, setMoves] = useState<MoveRow[]>([]);
  const [ask, setAsk] = useState<null | { move: DataMove; name: string; undo: boolean }>(null);
  const [msg, setMsg] = useState('');
  useEffect(() => void import('../lib/dataMoves').then((d) => d.dataMoves()).then(setMoves), []);
  const keep = async (move: DataMove) => {
    const d = await import('../lib/dataMoves');
    const f = await d.moveBackupFile(move);
    if (!f) return setMsg('No safety copy on this device.');
    const r = await (await import('../lib/share')).shareFiles([f], 'Dodgy backup');
    setMsg(r === 'cancelled' ? '' : 'Safety copy saved.');
  };
  return (
    <details className="lib-panel arc-moves">
      <summary className="ev-kicker">Undo a data move</summary>
      <p className="muted small">Each move made a safety copy before it ran. Undoing one puts things back as they were; redoing lets it run again the next time Dodgy opens.</p>
      {moves.map((m) => (
        <div key={m.move} className="row gap wrap arc-move">
          <b>{m.name}</b>
          <span className="muted small">{m.on ? 'In place' : 'Undone'}</span>
          <button className="btn" onClick={() => setAsk({ move: m.move, name: m.name, undo: m.on })}>{m.on ? 'Undo' : 'Redo'}</button>
          {m.backup && <button className="btn" onClick={() => void keep(m.move)}>Safety copy</button>}
        </div>
      ))}
      <LastMerge />
      <IdCheck />
      {msg && <p className="small">{msg}</p>}
      {ask && (
        <Confirm
          title={`${ask.undo ? 'Undo' : 'Redo'}: ${ask.name}?`}
          message={ask.undo ? 'Things go back to how they were before this move. You can redo it later.' : 'It runs again as Dodgy reopens.'}
          okLabel={ask.undo ? 'Undo' : 'Redo'}
          danger={ask.undo}
          onOk={async () => {
            const d = await import('../lib/dataMoves');
            await (ask.undo ? d.undoMove(ask.move) : d.redoMove(ask.move));
            location.reload();
          }}
          onClose={() => setAsk(null)}
        />
      )}
    </details>
  );
}

/**
 * Plan B step 4's dry run: what giving every team and player a permanent ID would do on this device. It changes
 * nothing, and the report can be copied into a chat.
 */
function IdCheck() {
  const [report, setReport] = useState<string[] | null>(null);
  const [copied, setCopied] = useState(false);
  const run = async () => {
    const [{ dryRun }, { idReport }] = await Promise.all([import('../lib/idMoveRun'), import('../lib/idMove')]);
    setReport(idReport(await dryRun()));
  };
  return (
    <div className="id-check">
      <div className="row gap wrap arc-move">
        <b>Permanent IDs: what the move does on this device</b>
        <button className="btn" onClick={() => void run()}>Check the ID move</button>
      </div>
      {report && (
        <Sheet title="ID move: dry run" onClose={() => setReport(null)}>
          <ul className="id-report">
            {report.map((r) => <li key={r}>{r}</li>)}
          </ul>
          <div className="sheet-actions">
            <button className="btn" onClick={() => void navigator.clipboard?.writeText(report.join('\n')).then(() => setCopied(true))}>{copied ? <><Ic n="check" /> Copied</> : 'Copy the report'}</button>
            <button className="btn primary" onClick={() => setReport(null)}>Done</button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

/** Plan B step 5: the last time two teams or people with the same PBLeagues number were merged, with its undo. */
function LastMerge() {
  const [last, setLast] = useState<{ at: number; what: string } | undefined>();
  const [ask, setAsk] = useState(false);
  useEffect(() => {
    void import('../lib/pblRun').then((r) => r.lastMerge()).then(setLast);
  }, []);
  if (!last) return null;
  return (
    <div className="row gap wrap arc-move">
      <b>Merged {last.what}</b>
      <span className="muted small">{new Date(last.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span>
      <button className="btn" onClick={() => setAsk(true)}>Undo</button>
      {ask && (
        <Confirm
          title={`Undo: merged ${last.what}?`}
          message="The Library, tournaments, and team pages go back to just before the merge. Changes to them since then go back too."
          okLabel="Undo"
          danger
          onOk={async () => {
            await (await import('../lib/pblRun')).undoMerge();
            location.reload();
          }}
          onClose={() => setAsk(false)}
        />
      )}
    </div>
  );
}
