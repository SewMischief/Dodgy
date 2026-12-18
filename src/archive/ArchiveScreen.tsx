import { useEffect, useRef, useState } from 'react';
import HomeButton from '../components/HomeButton';
import PageTools from '../components/PageTools';
import { Confirm } from '../components/Sheet';
import FieldThumb from '../sandbox/FieldThumb';
import { formatDates } from '../lib/marks';
import { loadTemplates } from '../library/store';
import { isPro } from '../events/pro';
import { deleteTournament, listMatches, loadTournaments, type MatchSummary } from '../track/store';
import { splitScout } from '../track/matchList';
import { leadTourId } from '../track/scoutNow';
import type { Tournament } from '../track/types';
import { copyAsNew, importPack, listArchive, loadPack, packClosedEvents, packText, reopen, type ArchivePack, type ArchiveRow } from './store';

/** Archive: closed events, each packed into one small text file. Results still count in Stats. */
export default function ArchiveScreen({ onEvent, onTour }: { onEvent: (id: string) => void; onTour: (id: string) => void }) {
  // Old scouting (Goldy, Dec 17): Scout covers one tournament at a time, so older tournaments open from here.
  const [old, setOld] = useState<Tournament[]>([]);
  const [oldMatches, setOldMatches] = useState<MatchSummary[]>([]);
  const [toDelete, setToDelete] = useState<Tournament | null>(null);
  const loadOld = async () => {
    const [tours, lead] = await Promise.all([loadTournaments(), leadTourId().catch(() => undefined)]);
    setOld(splitScout(tours, lead, isPro).old.sort((a, b) => b.name.localeCompare(a.name, undefined, { numeric: true })));
    setOldMatches(await listMatches());
  };
  useEffect(() => void loadOld().catch(() => {}), []);
  const [rows, setRows] = useState<ArchiveRow[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [pack, setPack] = useState<ArchivePack | null>(null);
  const [ask, setAsk] = useState<'reopen' | null>(null);
  const [msg, setMsg] = useState('');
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
    const text = await packText(row.id);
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
      setMsg(e instanceof Error ? e.message : 'That file could not be read.');
    }
  }

  return (
    <div className="home library-home archive-home">
      <header className="home-head">
        <div className="brand">
          <HomeButton />
          <div>
            <h1>Archive</h1>
            <p className="muted">Closed events, packed small as text. Results still count in Stats.</p>
          </div>
        </div>
        <span className="home-tools">
          <button className="btn" onClick={() => file.current?.click()}>Import archive file</button>
          <input ref={file} type="file" accept=".json,.txt,application/json,text/plain" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importFile(f); e.target.value = ''; }} />
          <PageTools page="archive" />
        </span>
      </header>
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
                        <button className="btn ghost quiet-del" onClick={(e) => { e.stopPropagation(); setToDelete(t); }} aria-label={'Delete ' + t.name}>🗑</button>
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
          <p className="muted">When an event is over, tap ✓ Close out on it (on Home, or in Build › Event info). It moves here, packed into one small file, and its results stay in Stats.</p>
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
                <li>✓ {row.layouts ? `${row.layouts === 1 ? 'Layout' : `${row.layouts} layouts`}, layers, and breakouts, read only` : 'No layout'}</li>
                <li>✓ {row.games} scores{row.matches ? ` and ${row.matches} tracked matches` : ''}</li>
                <li>✓ {row.teams} rosters as they were that weekend</li>
                {pack?.event.notes && <li className="muted arc-notes">{pack.event.notes}</li>}
              </ul>
              <p className="muted small">Packed {new Date(row.packedAt).toLocaleDateString()} · {size(row.size)} of text. Field photos stay on this iPad and aren’t in the shared file.</p>
              <div className="row gap wrap">
                <button className="btn" onClick={() => setAsk('reopen')}>↩ Reopen</button>
                <button
                  className="btn"
                  onClick={async () => {
                    const t = (await loadTemplates())[0];
                    const ev = await copyAsNew(row.id, t?.checklist ?? []);
                    if (ev) onEvent(ev.id);
                  }}
                >
                  ⧉ Copy as new event
                </button>
                <button className="btn primary" onClick={() => void share()}>⬆ Share file</button>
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
          message="Its layouts come back to Build, and it goes back to Setting up. Nothing is lost."
          okLabel="Reopen"
          onOk={async () => {
            setAsk(null);
            const ev = await reopen(row.id);
            setOpenId(null);
            if (ev) onEvent(ev.id);
          }}
          onClose={() => setAsk(null)}
        />
      )}
    </div>
  );
}

function kept(r: ArchiveRow): string {
  const parts = [r.layouts ? (r.layouts === 1 ? 'Layout' : `${r.layouts} layouts`) : '', r.teams ? `${r.teams} rosters` : '', r.games ? `${r.games} scores` : '', r.matches ? `${r.matches} tracked matches` : ''];
  return parts.filter(Boolean).join(', ') || '—';
}

const size = (n: number) => (n < 1024 ? `${n} B` : `${Math.max(1, Math.round(n / 1024))} KB`);
