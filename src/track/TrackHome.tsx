import { useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import PageHead from '../components/PageHead';
import { DodgyNavContext, useDodgyItems } from '../components/DodgyMenu';
import { Ic, LINE_ICON } from '../lib/lineIcons';
import { SECTION_ICON } from '../lib/sectionIcons';
import { listLayouts, newId, type LayoutSummary } from '../lib/store';
import { defaultIn } from '../lib/defaultLayout';
import { failWords } from '../lib/notSaved';
import { Confirm, Sheet, Toast } from '../components/Sheet';
import type { Tournament, TrackPrefs } from './types';
import { isPro } from '../events/pro';
import { deleteTournament, listMatches, loadTournaments, saveTournament, type MatchSummary } from './store';
import { importAny } from './io';
import type { TrackScreen } from './screen';
import { splitScout } from './matchList';
import { scoutNow, type ScoutNow } from './scoutNow';
import { isOver } from '../events/pick';

export default function TrackHome({ title, prefs, onPrefs, go, onExit }: { title?: string; prefs: TrackPrefs; onPrefs: (p: TrackPrefs) => void; go: (s: TrackScreen) => void; onExit: () => void }) {
  const [tours, setTours] = useState<Tournament[]>([]);
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [layouts, setLayouts] = useState<LayoutSummary[]>([]);
  const [creating, setCreating] = useState(false);
  // Opens only from its button (review R3, Dec 16): it used to pop up every visit until a name was picked.
  const [staffOpen, setStaffOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Tournament | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // Phones (Goldy's pick Scout-M, Dec 17): the event on now as one card, everything else folded, extras in ⋯.
  const phone = document.documentElement.classList.contains('phone');
  const [on, setOn] = useState<ScoutNow>();
  const nav = useContext(DodgyNavContext);
  const [rowMenu, setRowMenu] = useState<Tournament | null>(null);

  const refresh = () => {
    // Together, so an old tournament never shows for a moment before Scout knows it's over.
    void Promise.all([loadTournaments(), scoutNow().catch(() => ({ done: [] }))]).then(([t, o]) => {
      setTours(t);
      setOn(o);
    });
    void listMatches().then(setMatches);
    void listLayouts().then(setLayouts);
  };
  useEffect(refresh, []);

  const flash = (t: string) => {
    setToast(t);
    window.setTimeout(() => setToast(null), Math.max(2600, t.length * 60));
  };

  const me = prefs.staff.find((s) => s.id === prefs.me);
  const practice = () => void import('./liveActions').then((a) => a.startPractice()).then((id) => go({ name: 'match', id, back: { name: 'home' } }));
  useDodgyItems([
    { key: 'stats', label: 'Stats', icon: SECTION_ICON.stats, onClick: () => go({ name: 'stats', back: { name: 'home' } }) },
    { key: 'import', label: 'Import file', icon: LINE_ICON.import, onClick: () => fileRef.current?.click() },
    { key: 'practice', label: 'Practice game', icon: LINE_ICON.target, onClick: practice },
    { key: 'staff', label: me ? 'Logging as ' + me.name : 'Who is logging?', icon: SECTION_ICON.profile, onClick: () => setStaffOpen(true), page: true, as: 'row' },
    { key: 'outdoor', label: 'Outdoor look' + (prefs.highContrast ? ': on' : ''), icon: LINE_ICON.sun, onClick: () => onPrefs({ ...prefs, highContrast: !prefs.highContrast }), as: 'row', on: !!prefs.highContrast },
  ]);
  const facts = (t: Tournament) => {
    const lay = layouts.find((l) => l.id === t.layoutId);
    const n = matches.filter((m) => m.tournamentId === t.id).length;
    return `${t.teams.length} teams · ${n} match${n === 1 ? '' : 'es'} · ${lay ? lay.name : 'No layout picked'}`;
  };

  // One tournament at a time (Goldy, Dec 17): Scout shows the event on now and its other divisions. Older
  // tournaments live in the Archive (Library › Archive), where they still open.
  const { now, current } = splitScout(tours, on?.tour, isPro, on?.done);
  const next = on?.ev && !isOver(on.ev) ? on.ev : undefined;
  let body: ReactNode;
  if (!on) body = null;
  else if (tours.length > 0 && !now)
    body = (
      <div className="empty">
        <p>{next ? `${next.name} has no teams yet.` : 'Nothing on now or coming up.'}</p>
        <p className="muted">{next && 'Add them in Prep, under Rosters. '}Finished tournaments and their games are in the Archive.</p>
        <button className="btn big" onClick={() => nav?.go('archive')}>Old scouting ›</button>
      </div>
    );
  else if (phone) {
    const divisions = current.filter((t) => t !== now);
    const fold = (label: string, list: Tournament[]) =>
      list.length === 0 ? null : (
        <details className="fold">
          <summary>
            {label} <span className="fold-count">{list.length}</span>
          </summary>
          <ul className="match-rows">
            {list.map((t) => (
              <li key={t.id}>
                <button className="match-open" onClick={() => go({ name: 'tour', id: t.id })}>
                  <b>{t.name}{t.division && !isPro(t) ? ` · ${t.division}` : ''}</b>
                  <small className="muted">{facts(t)}</small>
                </button>
                <button className="btn ghost row-more" onClick={() => setRowMenu(t)} aria-label={'More for ' + t.name}><Ic n="dots" /></button>
              </li>
            ))}
          </ul>
        </details>
      );
    body = (
      <>
        {now ? (
          <button className="now-card" onClick={() => go({ name: 'tour', id: now.id })}>
            <small>{on.ev?.tournamentId === now.id && isOver(on.ev) ? 'FINISHED' : 'NOW'}</small>
            <b>{now.name}</b>
            <span>{facts(now)}</span>
          </button>
        ) : (
          <div className="empty">
            <p>No tournaments yet.</p>
            <button className="btn primary big" onClick={() => setCreating(true)}>+ Tournament</button>
          </div>
        )}
        {fold('Other divisions', divisions)}
        {rowMenu && (
          <Sheet title={rowMenu.name} onClose={() => setRowMenu(null)}>
            <div className="sheet-list">
              <button className="btn danger-text" onClick={() => { setToDelete(rowMenu); setRowMenu(null); }}>Delete tournament</button>
            </div>
          </Sheet>
        )}
      </>
    );
  } else
    body = (
      <>


      {tours.length === 0 ? (
        <div className="empty">
          <p>No tournaments yet.</p>
          <p className="muted">Make one for each event, pick its layout, then type in the team rosters from pbleagues.com.</p>
          <button className="btn primary big" onClick={() => setCreating(true)}>+ Tournament</button>
        </div>
      ) : (
        <>
          {/* Pro first; other divisions are kept but set aside for later (restructure plan). */}
          {[current.filter(isPro), current.filter((t) => !isPro(t))].map((list, i) =>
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
                <button className="btn ghost quiet-del" onClick={() => setToDelete(t)} aria-label="Delete">{LINE_ICON.trash}</button>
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
                <button className="btn ghost quiet-del" onClick={() => setToDelete(t)} aria-label="Delete">{LINE_ICON.trash}</button>
              </li>
            );
          })}
</ul>
              </details>
            ),
          )}
        </>
      )}

      </>
    );

  return (
    <div className="home">
      <PageHead page="track-home" title={title ?? 'Scout'} add={{ label: 'New tournament', onClick: () => setCreating(true) }} />
      {body}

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
          message={`“${toDelete.name}” and its rosters will be removed from this device. Its matches stay in Stats.`}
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
              msgs.push(await importAny(await f.text()));
            } catch (err) {
              msgs.push(failWords(err, 'Could not read that file.'));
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
  const [layoutId, setLayoutId] = useState((defaultIn(layouts) ?? layouts[0])?.id ?? '');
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
    <Sheet title="Who is logging on this device?" onClose={onClose}>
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
