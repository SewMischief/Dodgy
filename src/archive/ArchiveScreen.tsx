import { useEffect, useRef, useState } from 'react';
import PageHead from '../components/PageHead';
import { useDodgyItems } from '../components/DodgyMenu';
import { Ic, LINE_ICON } from '../lib/lineIcons';
import { Confirm, useToast } from '../components/Sheet';
import FieldThumb from '../sandbox/FieldThumb';
import { formatDates } from '../lib/marks';
import { failWords } from '../lib/notSaved';
import { loadTemplates } from '../library/store';
import { isPro } from '../events/pro';
import { deleteTournament, listMatches, loadTournaments, type MatchSummary } from '../track/store';
import { splitScout } from '../track/matchList';
import { scoutNow } from '../track/scoutNow';
import type { Tournament } from '../track/types';
import { copyAsNew, importPack, listArchive, loadPack, packClosedEvents, packToShare, reopen, type ArchivePack, type ArchiveRow } from './store';

/** Archive: closed events, each packed into one small text file. Results still count in Stats. */
export default function ArchiveScreen({ onEvent, onTour }: { onEvent: (id: string) => void; onTour: (id: string) => void }) {
  // Old scouting (Goldy, Dec 17): Scout covers one tournament at a time, so older tournaments open from here.
  const [old, setOld] = useState<Tournament[]>([]);
  const [oldMatches, setOldMatches] = useState<MatchSummary[]>([]);
  const [toDelete, setToDelete] = useState<Tournament | null>(null);
  const loadOld = async () => {
    const [tours, on] = await Promise.all([loadTournaments(), scoutNow()]);
    setOld(splitScout(tours, on.tour, isPro, on.done).old.sort((a, b) => b.name.localeCompare(a.name, undefined, { numeric: true })));
    setOldMatches(await listMatches());
  };
  useEffect(() => void loadOld().catch(() => {}), []);
  const [rows, setRows] = useState<ArchiveRow[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [pack, setPack] = useState<ArchivePack | null>(null);
  const [ask, setAsk] = useState<'reopen' | null>(null);
  const [msg, setMsg] = useState('');
  const [toast, say] = useToast();
  const file = useRef<HTMLInputElement>(null);

  const refresh = async () => {
    await packClosedEvents().catch((e) => console.warn('Packing closed events did not finish', e));
    const list = await listArchive();
    setRows(list);
    if (!openId && list[0]) setOpenId(list[0].id);
  };
  useEffect(() => void refresh(), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => void (openId ? loadPack(openId).then((p) => setPack(p ?? null)) : setPack(null)), [openId]);
  const row = rows?.find((r) => r.id === openId);

  async function share() {
    if (!row) return;
    const text = await packToShare(row.id);
    if (!text) return;
    const name = `Dodgy archive - ${row.name}.json`;
    const f = new File([text], name, { type: 'application/json' });
    const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
    if (nav.canShare?.({ files: [f] })) {
      try {
        await navigator.share({ files: [f], title: name });
        return;
      } catch {
        /* fall back to download */
      }
    }
    const url = URL.createObjectURL(f);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  async function importFile(f: File) {
    try {
      const r = await importPack(await f.text());
      setMsg(`${r.name} added to the Archive.`);
      setOpenId(r.id);
      await refresh();
    } catch (e) {
      setMsg(failWords(e, 'That file could not be read.'));
    }
  }

  useDodgyItems([{ key: 'import', label: 'Import file', icon: LINE_ICON.import, onClick: () => file.current?.click() }]);

  return (
    <div className="home library-home archive-home">
      <PageHead page="archive" title="Archive" />
      {toast}
      <input ref={file} type="file" accept=".json,.txt,application/json,text/plain" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importFile(f); e.target.value = ''; }} />
      {msg && <p className="arc-msg">{msg}</p>}

      {old.length > 0 && (
        <section className="lib-panel arc-old">
          <h3 className="lib-h">Old scouting</h3>
          <div className="table-scroll">
            <table className="stats lib-table">
              <tbody>
                {old.map((t) => {
                  const n = oldMatches.filter((m) => m.tournamentId === t.id).length;
                  return (
                    <tr key={t.id} className="lib-row" onClick={() => onTour(t.id)}>
                      <td>
                        <b>{t.name}{t.division && !isPro(t) ? ` · ${t.division}` : ''}</b>
                        <div className="muted small">{t.teams.length} teams · {n} match{n === 1 ? '' : 'es'}</div>
                      </td>
                      <td className="arc-del">
                        <button className="btn ghost quiet-del" onClick={(e) => { e.stopPropagation(); setToDelete(t); }} aria-label={'Delete ' + t.name}>{LINE_ICON.trash}</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {rows && rows.length === 0 ? (
        <div className="lib-panel">
          <p><b>Nothing here yet.</b></p>
          <p className="muted">When an event is over, tap <Ic n="check" /> Close out on it (on its own page, or in Events). It’s kept here as one small file, its layouts stay in Fields, and its results stay in Stats.</p>
        </div>
      ) : (
        <div className="arc-body">
          <section className="lib-panel">
            <div className="table-scroll">
              <table className="stats lib-table">
                <thead>
                  <tr><th>Event</th><th>Our record</th><th>Kept</th><th>Size</th></tr>
                </thead>
                <tbody>
                  {rows?.map((r) => (
                    <tr key={r.id} className={'lib-row' + (r.id === openId ? ' on' : '')} onClick={() => setOpenId(r.id)}>
                      <td><b>{r.name}</b><div className="muted small">{[formatDates(r.start, r.end), r.place].filter(Boolean).join(' · ')}</div></td>
                      <td><b>{r.record || '—'}</b></td>
                      <td className="small">{kept(r)}</td>
                      <td className="muted">{size(r.size)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {row && (
            <section className="lib-panel arc-open">
              <div className="ev-kicker">Opened: {row.name}</div>
              {pack?.layouts[0] ? <FieldThumb id={pack.layouts[0].id} layout={pack.layouts[0]} className="arc-thumb" /> : <div className="arc-thumb arc-nofield muted">No field drawn for this event</div>}
              <ul className="arc-kept">
                <li><Ic n="check" /> {row.layouts ? `${row.layouts === 1 ? 'Layout' : `${row.layouts} layouts`}, layers, and breakouts, also in Fields` : 'No layout'}</li>
                <li><Ic n="check" /> {[some(row.games, 'score') || 'No scores', some(row.matches, 'tracked match', 'tracked matches')].filter(Boolean).join(' and ')}</li>
                <li><Ic n="check" /> {some(row.teams, 'roster') || 'No rosters'} from that weekend</li>
                {pack?.event.notes && <li className="muted arc-notes">{pack.event.notes}</li>}
              </ul>
              <p className="muted small">Packed {new Date(row.packedAt).toLocaleDateString()} · {size(row.size)} of text. The shared file leaves out field photos, recordings, to-dos, and any notes that aren’t the team’s.</p>
              <div className="row gap wrap">
                <button className="btn" onClick={() => setAsk('reopen')}>Reopen</button>
                <button
                  className="btn"
                  onClick={async () => {
                    const t = (await loadTemplates())[0];
                    const ev = await copyAsNew(row.id, t?.checklist ?? []);
                    if (ev) onEvent(ev.id);
                  }}
                >
                  Copy as new event
                </button>
                <button className="btn primary" onClick={() => void share()}>Share file</button>
              </div>
            </section>
          )}
        </div>
      )}
      {toDelete && (
        <Confirm
          title="Delete tournament?"
          message={`“${toDelete.name}” and its rosters will be removed from this device. Its matches stay in Stats.`}
          okLabel="Delete"
          danger
          onOk={async () => {
            await deleteTournament(toDelete.id);
            setToDelete(null);
            await loadOld();
          }}
          onClose={() => setToDelete(null)}
        />
      )}
      {ask === 'reopen' && row && (
        <Confirm
          title={`Reopen ${row.name}?`}
          message="It goes back to Setting up, with everything in it. Close it out again any time."
          okLabel="Reopen"
          onOk={async () => {
            setAsk(null);
            try {
              const ev = await reopen(row.id);
              setOpenId(null);
              if (ev) onEvent(ev.id);
            } catch (e) {
              say((e as Error).message);
            }
          }}
          onClose={() => setAsk(null)}
        />
      )}
    </div>
  );
}

const some = (n: number, one: string, many = one + 's') => (n ? `${n} ${n === 1 ? one : many}` : '');

const kept = (r: ArchiveRow) =>
  [r.layouts === 1 ? 'Layout' : some(r.layouts, 'layout'), some(r.teams, 'roster'), some(r.games, 'score'), some(r.matches, 'tracked match', 'tracked matches')].filter(Boolean).join(', ') || '—';

const size = (n: number) => (n < 1024 ? `${n} B` : `${Math.max(1, Math.round(n / 1024))} KB`);
