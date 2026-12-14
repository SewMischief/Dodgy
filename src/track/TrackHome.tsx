import { useEffect, useRef, useState } from 'react';
import PageTools from '../components/PageTools';
import { listLayouts, newId, type LayoutSummary } from '../lib/store';
import { Confirm, Sheet, Toast } from '../components/Sheet';
import type { Tournament, TrackPrefs } from './types';
import { isPro } from '../events/pro';
import { deleteTournament, listMatches, loadTournaments, saveTournament, type MatchSummary } from './store';
import { importAny } from './io';
import type { TrackScreen } from './screen';
import HomeButton from '../components/HomeButton';

export default function TrackHome({ title, prefs, onPrefs, go, onExit }: { title?: string; prefs: TrackPrefs; onPrefs: (p: TrackPrefs) => void; go: (s: TrackScreen) => void; onExit: () => void }) {
  const [tours, setTours] = useState<Tournament[]>([]);
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [layouts, setLayouts] = useState<LayoutSummary[]>([]);
  const [creating, setCreating] = useState(false);
  const [staffOpen, setStaffOpen] = useState(!prefs.me);
  const [toDelete, setToDelete] = useState<Tournament | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const refresh = () => {
    void loadTournaments().then(setTours);
    void listMatches().then(setMatches);
  };
  useEffect(() => {
    refresh();
    void listLayouts().then(setLayouts);
  }, []);

  const flash = (t: string) => {
    setToast(t);
    window.setTimeout(() => setToast(null), 2600);
  };

  const me = prefs.staff.find((s) => s.id === prefs.me);
  const unshared = matches.filter((m) => !m.imported && m.staff === prefs.me && (!m.sharedAt || m.sharedAt < m.updatedAt)).length;

  return (
    <div className="home">
      <header className="home-head">
        <div className="brand">
          <HomeButton />
          <div>
            <h1>{title ?? 'Matches'}</h1>
            <p className="muted">Live tracking and stats</p>
          </div>
        </div>
        <div className="row gap wrap">
          <button className="btn" onClick={() => setStaffOpen(true)}>
            {me ? 'Logging as ' + me.name : 'Who is logging?'}
          </button>
          <button className="btn" onClick={() => fileRef.current?.click()}>Import</button>
          <button className="btn accent" onClick={() => go({ name: 'stats', back: { name: 'home' } })}>Stats</button>
          <button className="btn primary" onClick={() => setCreating(true)}>+ Tournament</button>
        </div>
        <PageTools page="track-home" />
      </header>

      {unshared > 0 && (
        <p className="banner">
          {unshared} match{unshared > 1 ? 'es have' : ' has'} changes not shared yet. Open the tournament and tap Share on each match, so the other staff can combine it.
        </p>
      )}

      {tours.length === 0 ? (
        <div className="empty">
          <p>No tournaments yet.</p>
          <p className="muted">Make one for each event, pick its layout, then type in the team rosters from pbleagues.com.</p>
          <button className="btn primary big" onClick={() => setCreating(true)}>+ Tournament</button>
        </div>
      ) : (
        <>
          {/* Pro first; other divisions are kept but set aside for later (restructure plan). */}
          {[tours.filter(isPro), tours.filter((t) => !isPro(t))].map((list, i) =>
            list.length === 0 ? null : i === 0 ? (
              <ul key="pro" className="layout-list">
                {list.map((t) => {
            const lay = layouts.find((l) => l.id === t.layoutId);
            const n = matches.filter((m) => m.tournamentId === t.id).length;
            return (
              <li key={t.id}>
                <button className="layout-open" onClick={() => go({ name: 'tour', id: t.id })}>
                  <span className="layout-name">{t.name}</span>
                  <span className="muted small">
                    {t.teams.length} teams · {n} match{n === 1 ? '' : 'es'} · {lay ? lay.name : 'No layout picked'}
                  </span>
                </button>
                <button className="btn ghost danger-text" onClick={() => setToDelete(t)}>Delete</button>
              </li>
            );
          })}
</ul>
            ) : (
              <details key="other" className="other-divisions">
                <summary>Other divisions (later) · {list.length}</summary>
                <ul className="layout-list">
                  {list.map((t) => {
            const lay = layouts.find((l) => l.id === t.layoutId);
            const n = matches.filter((m) => m.tournamentId === t.id).length;
            return (
              <li key={t.id}>
                <button className="layout-open" onClick={() => go({ name: 'tour', id: t.id })}>
                  <span className="layout-name">{t.name}{t.division ? ` · ${t.division}` : ""}</span>
                  <span className="muted small">
                    {t.teams.length} teams · {n} match{n === 1 ? '' : 'es'} · {lay ? lay.name : 'No layout picked'}
                  </span>
                </button>
                <button className="btn ghost danger-text" onClick={() => setToDelete(t)}>Delete</button>
              </li>
            );
          })}
</ul>
              </details>
            ),
          )}
        </>
      )}

      <div className="row gap wrap hc-toggle">
        <label className="row gap">
          <input type="checkbox" checked={!!prefs.highContrast} onChange={(e) => onPrefs({ ...prefs, highContrast: e.target.checked })} />
          ☀️ Outdoor look (high contrast)
        </label>
        <button className="btn" onClick={() => void import('./liveActions').then((a) => a.startPractice()).then((id) => go({ name: 'match', id, back: { name: 'home' } }))}>
          🎯 Practice game
        </button>
      </div>

      {creating && (
        <NewTournament
          layouts={layouts}
          tours={tours}
          onClose={() => setCreating(false)}
          onCreate={async (t) => {
            await saveTournament(t);
            setCreating(false);
            go({ name: 'tour', id: t.id, tab: 'teams' });
          }}
        />
      )}

      {staffOpen && <StaffSheet prefs={prefs} onPrefs={onPrefs} onClose={() => setStaffOpen(false)} />}

      {toDelete && (
        <Confirm
          title="Delete tournament?"
          message={`“${toDelete.name}” and its rosters will be removed from this iPad. Its matches stay in Stats.`}
          okLabel="Delete"
          danger
          onOk={async () => {
            await deleteTournament(toDelete.id);
            setToDelete(null);
            refresh();
          }}
          onClose={() => setToDelete(null)}
        />
      )}

      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        multiple
        hidden
        onChange={async (e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          const msgs: string[] = [];
          for (const f of files) {
            try {
              msgs.push(await importAny(await f.text(), prefs.me));
            } catch (err) {
              msgs.push(err instanceof Error ? err.message : 'Could not read that file.');
            }
          }
          flash(msgs.join(' · '));
          refresh();
        }}
      />
      <Toast text={toast} />
    </div>
  );
}

function NewTournament({ layouts, tours, onCreate, onClose }: { layouts: LayoutSummary[]; tours: Tournament[]; onCreate: (t: Tournament) => void; onClose: () => void }) {
  const [name, setName] = useState('');
  const [layoutId, setLayoutId] = useState(layouts[0]?.id ?? '');
  const [copyFrom, setCopyFrom] = useState('');
  return (
    <Sheet title="New tournament" onClose={onClose}>
      <label className="field-label">Tournament name</label>
      <input className="text-input" value={name} placeholder="e.g. World Cup 2026" onChange={(e) => setName(e.target.value)} autoFocus />
      <label className="field-label">Field layout</label>
      <select className="text-input" value={layoutId} onChange={(e) => setLayoutId(e.target.value)}>
        <option value="">None yet</option>
        {layouts.map((l) => (
          <option key={l.id} value={l.id}>{l.name}</option>
        ))}
      </select>
      {tours.length > 0 && (
        <>
          <label className="field-label">Start with the teams from</label>
          <select className="text-input" value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)}>
            <option value="">Nothing (type them in)</option>
            {tours.map((t) => (
              <option key={t.id} value={t.id}>{t.name} ({t.teams.length} teams)</option>
            ))}
          </select>
        </>
      )}
      <div className="sheet-actions">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button
          className="btn primary"
          onClick={() => {
            const now = Date.now();
            const src = tours.find((t) => t.id === copyFrom);
            onCreate({
              id: newId(),
              name: name.trim() || 'New tournament',
              layoutId: layoutId || undefined,
              teams: src ? src.teams.map((t) => ({ ...t, players: t.players.map((p) => ({ ...p })) })) : [],
              createdAt: now,
              updatedAt: now,
            });
          }}
        >
          Create
        </button>
      </div>
    </Sheet>
  );
}

export function StaffSheet({ prefs, onPrefs, onClose }: { prefs: TrackPrefs; onPrefs: (p: TrackPrefs) => void; onClose: () => void }) {
  const [name, setName] = useState('');
  const add = () => {
    const n = name.trim();
    if (!n) return;
    const s = { id: newId(), name: n };
    onPrefs({ ...prefs, staff: [...prefs.staff, s], me: s.id });
    setName('');
  };
  return (
    <Sheet title="Who is logging on this iPad?" onClose={onClose}>
      <p className="muted small">Every entry is labeled with your name, so logs from several staff can be combined later. No password.</p>
      <div className="chips">
        {prefs.staff.map((s) => (
          <button key={s.id} className={'chip' + (s.id === prefs.me ? ' on' : '')} onClick={() => onPrefs({ ...prefs, me: s.id })}>
            {s.name}
          </button>
        ))}
      </div>
      <form
        className="row gap"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input className="text-input slim" placeholder="Add a name" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn" type="submit">Add</button>
      </form>
      <div className="sheet-actions">
        <button className="btn primary" onClick={onClose} disabled={!prefs.me}>Done</button>
      </div>
    </Sheet>
  );
}
