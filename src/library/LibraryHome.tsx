import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import EyeButton, { EyeOff, useHidden } from '../components/EyeButton';
import { teamKey } from '../track/teams';
import { hiddenCount, visible } from '../lib/hidden';
import HomeButton from '../components/HomeButton';
import PageTools from '../components/PageTools';
import { Confirm } from '../components/Sheet';
import { Avatar, TeamBadge } from '../track/badges';
import { norm } from '../lib/names';
import { PblField, People, PlayerSheet } from '../track/rosterParts';
import { pblMatch, samePlayers, sameTeams } from '../lib/pbl';
import MergeSheet, { sameIds, sameName, type Same } from './MergeSheet';
import { loadPrefs, loadTournaments, savePrefs } from '../track/store';
import type { Player, Tournament, TrackPrefs } from '../track/types';
import { loadAllEvents } from '../events/store';
import type { DodgyEvent } from '../events/types';
import { formatDates } from '../lib/marks';
import type { BunkerType } from '../lib/types';
import { parsePbLeagues } from '../track/pbleagues';
import { Sheet } from '../components/Sheet';
import { DEFAULT_TEMPLATES, DIVISIONS, divisionOf, deleteTeam, loadTeams, loadTemplates, newId, saveTeam, saveTemplates } from './store';
import type { EventTemplate, LibraryTeam } from './types';
import { NXL_2026 } from '../lib/fieldMaps';
import { NxlLayouts, SavedFields } from '../components/FieldPics';
import '../track/track.css';
import '../track/rosters.css';

// The physics deck page and its pictures load only when its tab opens.
const DeckPage = lazy(() => import('./DeckPage'));

/**
 * The Library (docs/restructure-plan.md, Phase 3): the things every event uses, kept current once.
 * Teams and rosters, bunker kits, rules, history, staff, and event templates.
 */

type Tab = 'teams' | 'kits' | 'maps' | 'history' | 'staff' | 'templates' | 'deck';
const TABS: { id: Tab; icon: string; name: string }[] = [
  { id: 'teams', icon: '👥', name: 'Teams and rosters' },
  { id: 'kits', icon: '🧱', name: 'Bunker kits' },
  { id: 'maps', icon: '🗺', name: 'Field layouts' },
  { id: 'history', icon: '🏆', name: 'History' },
  { id: 'staff', icon: '🧑‍🏫', name: 'Staff' },
  { id: 'templates', icon: '🗂', name: 'Templates' },
  { id: 'deck', icon: '🎯', name: 'Physics deck' },
];

export default function LibraryHome({ bunkers, onBunkers, onRules, onArchive, onTeamPage }: { bunkers: BunkerType[]; onBunkers: () => void; onRules: () => void; onArchive: () => void; onTeamPage: (key: string) => void }) {
  const [tab, setTab] = useState<Tab>('teams');
  const [teams, setTeams] = useState<LibraryTeam[]>([]);
  const [tours, setTours] = useState<Tournament[]>([]);
  const [events, setEvents] = useState<DodgyEvent[]>([]);
  const [prefs, setPrefs] = useState<TrackPrefs | null>(null);
  const [templates, setTemplates] = useState<EventTemplate[]>([]);
  const refresh = () => {
    void loadTeams().then(setTeams);
    void loadTournaments().then(setTours);
    void loadAllEvents().then(setEvents);
  };
  useEffect(() => {
    refresh();
    void loadPrefs().then(setPrefs);
    void loadTemplates().then(setTemplates);
  }, []);
  const [open, setOpen] = useState<LibraryTeam | null>(null);
  // Plan B step 5: teams or people that share a PBLeagues number with the one just saved, asked one at a time.
  const [same, setSame] = useState<Same[]>([]);
  const [msg, setMsg] = useState('');
  const save = async (t: LibraryTeam) => {
    await saveTeam(t);
    setOpen({ ...t, key: norm(t.name) });
    refresh();
    const { loadApart } = await import('../lib/pblRun');
    const [all, apart] = await Promise.all([loadTeams(), loadApart()]);
    const me = all.find((x) => x.id === t.id) ?? t;
    setSame([...sameTeams(all, me, apart).map((b): Same => ({ kind: 'team', a: me, b })), ...samePlayers(all, me, apart).map(({ mine, other }): Same => ({ kind: 'player', a: mine, b: other }))]);
  };
  const answer = async (keep: 'a' | 'b' | 'apart' | 'later') => {
    const s = same[0];
    const run = await import('../lib/pblRun');
    const [a, b] = sameIds(s);
    if (keep === 'apart') await run.keepApart(a, b);
    else if (keep !== 'later') {
      const [k, d] = keep === 'a' ? [a, b] : [b, a];
      const what = `${sameName(s, keep)} and ${sameName(s, keep === 'a' ? 'b' : 'a')}`;
      await run.merge(s.kind, k, d, what);
      setMsg(`Merged ${what}. Undo it in Your profile › Undo a data move.`);
      const all = await loadTeams();
      // The open team may be the one that folded away; show the one that was kept.
      setOpen((o) => (o ? all.find((x) => x.id === o.id) ?? (s.kind === 'team' ? all.find((x) => x.id === k) ?? null : null) : o));
      refresh();
      // Later questions may be about the people just merged; ask again from fresh data next save.
      setSame([]);
      return;
    }
    setSame(keep === 'later' ? [] : same.slice(1));
  };

  return (
    <div className="home library-home">
      <header className="home-head">
        <div className="brand">
          <HomeButton />
          <div>
            <h1>Library</h1>
            <p className="muted">The things every event uses. Keep them current once.</p>
          </div>
        </div>
        <span className="home-tools">
          <PageTools page="library-home" />
        </span>
      </header>

      <div className="lib-body">
        <nav className="lib-nav" aria-label="Library">
          {TABS.map((t) => (
            <button key={t.id} className={'lib-tab' + (tab === t.id ? ' on' : '')} onClick={() => { setTab(t.id); setOpen(null); }}>
              <span>{t.icon} {t.name}</span>
              <b>{t.id === 'teams' ? teams.length : t.id === 'kits' ? 1 : t.id === 'maps' ? NXL_2026.length : t.id === 'history' ? events.length : t.id === 'staff' ? (prefs?.staff.length ?? 0) : t.id === 'deck' ? '›' : templates.length}</b>
            </button>
          ))}
          <button className="lib-tab" onClick={onRules}><span>📗 Rules</span><b>›</b></button>
          {/* Old events and old scouting live in the Archive (Goldy, Dec 17). */}
          <button className="lib-tab" onClick={onArchive}><span>🗄 Archive</span><b>›</b></button>
        </nav>

        <section className="lib-main">
          {tab === 'teams' && (open ? (
            <TeamEditor
              team={open}
              key={open.id + open.updatedAt}
              onSave={save}
              onDelete={async () => { await deleteTeam(open.id); setOpen(null); refresh(); }}
              onBack={() => setOpen(null)}
              onTeamPage={() => onTeamPage(open.key)}
            />
          ) : (
            <TeamList teams={teams} tours={tours} events={events} onOpen={setOpen} onAdd={(division) => setOpen({ id: newId(), key: '', name: '', division, players: [], updatedAt: Date.now() })} />
          ))}

          {tab === 'teams' && msg && <p className="small lib-msg" role="status">{msg}</p>}
          {tab === 'teams' && same[0] && <MergeSheet same={same[0]} left={same.length} onKeep={(k) => void answer(k)} onApart={() => void answer('apart')} onClose={() => void answer('later')} />}

          {tab === 'kits' && (
            <div className="lib-panel">
              <div className="lib-kit">
                <div>
                  <b>2026 kit</b>
                  <p className="muted">{bunkers.length} bunker shapes, real-world sizes from your STL files. Every layout uses it.</p>
                </div>
                <button className="btn primary" onClick={onBunkers}>Bunker sizes ›</button>
              </div>
              <p className="muted small">A second kit (for a new season’s bunkers) can be added when the league changes them. Layouts keep the kit they were built with.</p>
            </div>
          )}

          {tab === 'maps' && <FieldMaps />}
          {tab === 'deck' && <Suspense fallback={null}><DeckPage /></Suspense>}

          {tab === 'history' && <History events={events} tours={tours} />}

          {tab === 'staff' && prefs && (
            <div className="lib-panel">
              <p className="muted">Everyone who tracks or coaches. The same list Scout uses for “Who is logging?”.</p>
              <People
                title="Staff"
                names={prefs.staff.map((s) => s.name)}
                onChange={(names) => {
                  const staff = names.map((name) => prefs.staff.find((s) => s.name === name) ?? { id: newId(), name });
                  const next = { ...prefs, staff };
                  setPrefs(next);
                  void savePrefs(next);
                }}
              />
            </div>
          )}

          {tab === 'templates' && (
            <Templates
              list={templates}
              onChange={(t) => {
                setTemplates(t);
                void saveTemplates(t);
              }}
            />
          )}
        </section>
      </div>
    </div>
  );
}

// ---- Teams --------------------------------------------------------------------------------------

/** The same key team pages and Stats use, so a team hidden here is hidden in Stats too. */
const hideKey = (t: LibraryTeam) => teamKey({ name: t.name, lib: t.id });

function TeamList({ teams, tours, events, onOpen, onAdd }: { teams: LibraryTeam[]; tours: Tournament[]; events: DodgyEvent[]; onOpen: (t: LibraryTeam) => void; onAdd: (division: string) => void }) {
  const [q, setQ] = useState('');
  const [div, setDiv] = useState(DIVISIONS[0].id);
  const [picking, setPicking] = useState(false);
  const { hidden, toggle } = useHidden('teams');
  // Our last game against each team, newest tournament first.
  const lastVsUs = useMemo(() => {
    const m = new Map<string, string>();
    for (const t of [...tours].sort((a, b) => b.createdAt - a.createdAt)) {
      const ours = t.teams.find((x) => x.ours)?.id;
      if (!ours) continue;
      for (const g of [...(t.games ?? [])].reverse()) {
        if (g.upcoming || (g.a !== ours && g.b !== ours)) continue;
        const opp = t.teams.find((x) => x.id === (g.a === ours ? g.b : g.a));
        if (!opp || m.has(norm(opp.name))) continue;
        const us = g.a === ours ? g.sa : g.sb;
        const them = g.a === ours ? g.sb : g.sa;
        m.set(norm(opp.name), `${us > them ? 'W' : 'L'} ${us}–${them} · ${t.event ?? t.name}`);
      }
    }
    return m;
  }, [tours]);
  const eventsOf = (t: LibraryTeam) => events.filter((e) => e.entries?.some((x) => x.teamId === t.id)).length;
  const hit = (name: string, pbl?: string) => name.toLowerCase().includes(q.toLowerCase()) || pblMatch(pbl, q);
  const inDiv = teams.filter((t) => divisionOf(t) === div);
  const found = inDiv.filter((t) => !q.trim() || hit(t.name, t.pbl) || t.players.some((p) => hit(p.name, p.pbl)));
  const shown = visible(found, hideKey, hidden, picking, !!q.trim());
  const nHidden = hiddenCount(inDiv, hideKey, hidden);
  return (
    <div className="lib-panel">
      <div className="row gap">
        <input className="text-input" placeholder="Search teams, players, or PBLeagues numbers" value={q} onChange={(e) => setQ(e.target.value)} />
        <EyeButton picking={picking} count={nHidden} onClick={() => setPicking(!picking)} />
        <button className="btn primary" onClick={() => onAdd(div)}>+ Add team</button>
      </div>
      {picking && <p className="muted small eye-hint">Tap teams to hide them on this device. Tap again to bring one back. Nothing is deleted.</p>}
      <div className="lib-divs" role="tablist" aria-label="Division">
        {DIVISIONS.map((d) => (
          <button key={d.id} role="tab" aria-selected={div === d.id} className={'chip' + (div === d.id ? ' on' : '')} onClick={() => setDiv(d.id)}>
            {d.short} <b>{teams.filter((t) => divisionOf(t) === d.id && (picking || !hidden.has(hideKey(t)))).length}</b>
          </button>
        ))}
      </div>
      <div className="table-scroll">
        <table className="stats lib-table">
          <thead>
            <tr><th /><th>Team</th><th>Roster</th><th>Events</th><th>Last played us</th></tr>
          </thead>
          <tbody>
            {shown.map((t) => (
              <tr key={t.id} onClick={() => (picking ? toggle(hideKey(t)) : onOpen(t))} className={'lib-row' + (hidden.has(hideKey(t)) ? ' is-hidden' : '')}>
                <td>{hidden.has(hideKey(t)) ? <span className="eye-mark" title="Hidden on this device"><EyeOff /></span> : <TeamBadge name={t.name} size={36} />}</td>
                <td><b>{t.ours ? '★ ' : ''}{t.name}</b>{(t.ours || t.pbl) && <div className="muted small">{[t.ours && 'Our team', t.pbl && `PBLeagues ${t.pbl}`].filter(Boolean).join(' · ')}</div>}</td>
                <td>{t.players.length ? `${t.players.length} players` : <span className="muted">Not pasted in yet</span>}</td>
                <td>{eventsOf(t)}</td>
                <td className="muted">{t.ours ? '—' : lastVsUs.get(t.key) ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">{nHidden > 0 && !picking ? `${nHidden} hidden on this device (tap the glowing eye to see them). ` : ''}{div === DIVISIONS[0].id ? 'A Pro roster change here reaches every open event. Closed events keep the roster they were played with.' : 'Teams from World Cup 2026. PBLeagues only shows these rosters when you’re signed in: open a team and tap Paste from PBLeagues.'}</p>
    </div>
  );
}

function TeamEditor({ team, onSave, onDelete, onBack, onTeamPage }: { team: LibraryTeam; onSave: (t: LibraryTeam) => void; onDelete: () => void; onBack: () => void; onTeamPage: () => void }) {
  const [t, setT] = useState(team);
  const [player, setPlayer] = useState<Player | null>(null);
  const [del, setDel] = useState(false);
  const [paste, setPaste] = useState(false);
  const dirty = JSON.stringify(t) !== JSON.stringify(team);
  const putPlayer = (p: Player) => {
    setPlayer(p);
    setT({ ...t, players: t.players.some((x) => x.id === p.id) ? t.players.map((x) => (x.id === p.id ? p : x)) : [...t.players, p] });
  };
  return (
    <div className="lib-panel">
      <div className="row gap wrap">
        <button className="btn" onClick={onBack}>‹ All teams</button>
        <span className="spacer" />
        <button className="btn" onClick={() => setPaste(true)}>📋 Paste from PBLeagues</button>
        {team.key && <button className="btn" onClick={onTeamPage}>🛡️ Team page and notes</button>}
        <button className="btn primary" disabled={!dirty || !t.name.trim()} onClick={() => onSave(t)}>{dirty ? 'Save' : 'Saved'}</button>
      </div>
      <div className="row gap">
        <TeamBadge name={t.name || '?'} size={56} />
        <div style={{ flex: 1 }}>
          <label className="field-label">Team name</label>
          <input className="text-input" value={t.name} placeholder="e.g. Seattle Uprising" onChange={(e) => setT({ ...t, name: e.target.value })} />
        </div>
        <label className="row gap"><input type="checkbox" checked={!!t.ours} onChange={(e) => setT({ ...t, ours: e.target.checked })} /> Our team</label>
      </div>
      <label className="field-label">Division</label>
      <select className="text-input" value={divisionOf(t)} onChange={(e) => setT({ ...t, division: e.target.value })}>
        {DIVISIONS.map((d) => <option key={d.id} value={d.id}>{d.id}</option>)}
      </select>
      <PblField kind="team" value={t.pbl} onChange={(pbl) => setT({ ...t, pbl })} />
      <label className="field-label">Home</label>
      <input className="text-input" value={t.home ?? ''} placeholder="City" onChange={(e) => setT({ ...t, home: e.target.value || undefined })} />
      <div className="row"><b>Roster · {t.players.length}</b><span className="spacer" /><button className="btn" onClick={() => putPlayer({ id: newId(), number: '', name: '' })}>+ Player</button></div>
      <ul className="lib-players">
        {[...t.players].sort((a, b) => (parseInt(a.number) || 999) - (parseInt(b.number) || 999)).map((p) => (
          <li key={p.id}>
            <button onClick={() => setPlayer(p)}>
              <Avatar p={p} size={40} />
              <b>#{p.number || '–'}</b>
              <span>{p.name || 'No name'}</span>
              <span className="muted small">{[p.position, p.pbl && `PBL ${p.pbl}`].filter(Boolean).join(' · ')}</span>
            </button>
          </li>
        ))}
      </ul>
      <People title="Coaches" names={t.coaches ?? []} onChange={(coaches) => setT({ ...t, coaches })} />
      <People title="Staff" names={t.staff ?? []} onChange={(staff) => setT({ ...t, staff })} />
      {team.key && <button className="btn ghost danger-text" onClick={() => setDel(true)}>Delete team from the Library</button>}
      {player && <PlayerSheet player={player} pbl onChange={putPlayer} onDelete={() => { setT({ ...t, players: t.players.filter((x) => x.id !== player.id) }); setPlayer(null); }} onClose={() => setPlayer(null)} />}
      {paste && <PasteSheet onClose={() => setPaste(false)} onPaste={(text) => {
        const r = parsePbLeagues(text);
        const have = new Set(t.players.map((p) => norm(p.name)));
        const merge = (a: string[] = [], b: string[]) => [...a, ...b.filter((n) => !a.some((x) => norm(x) === norm(n)))];
        setT({
          ...t,
          name: t.name || r.team,
          home: t.home || r.home || undefined,
          players: [...t.players, ...r.players.filter((p) => !have.has(norm(p.name))).map((p) => ({ id: newId(), ...p }))],
          coaches: merge(t.coaches, r.coaches),
          staff: merge(t.staff, r.staff),
        });
        setPaste(false);
      }} />}
      {del && <Confirm title="Delete team?" message={`“${team.name}” leaves the Library. Its past events, games, and team page stay.`} okLabel="Delete" danger onOk={onDelete} onClose={() => setDel(false)} />}
    </div>
  );
}

function PasteSheet({ onPaste, onClose }: { onPaste: (text: string) => void; onClose: () => void }) {
  const [text, setText] = useState('');
  const r = useMemo(() => parsePbLeagues(text), [text]);
  return (
    <Sheet title="Paste from PBLeagues" onClose={onClose}>
      <p className="muted">On PBLeagues (signed in), open the team’s roster page, tap Select all, then Copy, and paste it here. New names are added; nothing already here is lost.</p>
      <textarea className="text-input" rows={8} value={text} autoFocus onChange={(e) => setText(e.target.value)} placeholder="Paste the roster page here" />
      {text.trim() && <p className="muted small">Found {r.players.length} players, {r.coaches.length} coaches, and {r.staff.length} staff.</p>}
      <div className="sheet-actions">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" disabled={!r.players.length && !r.coaches.length} onClick={() => onPaste(text)}>Add them</button>
      </div>
    </Sheet>
  );
}

// ---- History ------------------------------------------------------------------------------------

function History({ events, tours }: { events: DodgyEvent[]; tours: Tournament[] }) {
  const rows = [...events].sort((a, b) => (b.start ?? '').localeCompare(a.start ?? '')).map((e) => {
    const t = tours.find((x) => x.id === e.tournamentId);
    const ours = t?.teams.find((x) => x.ours)?.id;
    const games = (t?.games ?? []).filter((g) => !g.upcoming && (g.a === ours || g.b === ours));
    const won = games.filter((g) => (g.a === ours ? g.sa > g.sb : g.sb > g.sa)).length;
    return { e, record: games.length ? `${won}–${games.length - won}` : '—', teams: t?.teams.length ?? 0 };
  });
  return (
    <div className="lib-panel">
      <div className="table-scroll">
        <table className="stats lib-table">
          <thead><tr><th>Event</th><th>When</th><th>Status</th><th>Teams</th><th>Our record</th></tr></thead>
          <tbody>
            {rows.map(({ e, record, teams }) => (
              <tr key={e.id}>
                <td><b>{e.name}</b></td>
                <td className="muted">{formatDates(e.start, e.end) || '—'}</td>
                <td><span className={'event-chip ' + e.status}>{e.status === 'setup' ? 'Setting up' : e.status === 'live' ? 'Live' : 'Closed'}</span></td>
                <td>{teams}</td>
                <td><b>{record}</b></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">Closed events still count here and in Stats.</p>
    </div>
  );
}

// ---- Templates ----------------------------------------------------------------------------------

function Templates({ list, onChange }: { list: EventTemplate[]; onChange: (t: EventTemplate[]) => void }) {
  const set = (id: string, patch: Partial<EventTemplate>) => onChange(list.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  return (
    <div className="lib-panel">
      <p className="muted">A new event can start from one of these: its to-do list and packing list fill in by themselves.</p>
      {list.map((t) => (
        <div key={t.id} className="lib-template">
          <input className="text-input lib-tname" value={t.name} onChange={(e) => set(t.id, { name: e.target.value })} />
          <div className="lib-tcols">
            <label>
              <span className="field-label">To-do list (one per line)</span>
              <textarea className="text-input" rows={6} value={t.checklist.join('\n')} onChange={(e) => set(t.id, { checklist: e.target.value.split('\n') })} onBlur={() => set(t.id, { checklist: t.checklist.map((x) => x.trim()).filter(Boolean) })} />
            </label>
            <label>
              <span className="field-label">Packing list (one per line)</span>
              <textarea className="text-input" rows={6} value={t.packing.join('\n')} onChange={(e) => set(t.id, { packing: e.target.value.split('\n') })} onBlur={() => set(t.id, { packing: t.packing.map((x) => x.trim()).filter(Boolean) })} />
            </label>
          </div>
          <button className="btn ghost danger-text" onClick={() => onChange(list.filter((x) => x.id !== t.id))}>Remove template</button>
        </div>
      ))}
      <div className="row gap">
        <button className="btn" onClick={() => onChange([...list, { id: newId(), name: 'New template', checklist: [], packing: [] }])}>+ Template</button>
        <button className="btn ghost" onClick={() => onChange(DEFAULT_TEMPLATES)}>Back to the starters</button>
      </div>
    </div>
  );
}

// ---- Field layouts ------------------------------------------------------------------------------

function FieldMaps() {
  return (
    <div className="lib-panel">
      <h3 className="lib-h">🗺 NXL layouts</h3>
      <p className="muted small">Under any layout in Build or Fields, ⋯ › Field photo › NXL layouts puts one exactly on the field.</p>
      <NxlLayouts library />
      <h3 className="lib-h">📁 Saved fields</h3>
      <p className="muted small">Photos uploaded and set under a layout, kept by the layout's name with where they sat. They stay here after the layout deletes its underlay.</p>
      <SavedFields library />
    </div>
  );
}
