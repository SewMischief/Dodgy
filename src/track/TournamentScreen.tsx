import { useEffect, useMemo, useState, type ReactNode } from 'react';
import PageHead, { PagePick, PageUp } from '../components/PageHead';
import { useDodgyItems } from '../components/DodgyMenu';
import { LINE_ICON, Ic } from '../lib/lineIcons';
import { listLayouts, loadLayout, newId, type LayoutSummary } from '../lib/store';
import type { Layout } from '../lib/types';
import { defaultIn } from '../lib/defaultLayout';
import { Confirm, Sheet, Toast } from '../components/Sheet';
import { shortTeam } from './shortTeam';
import type { Breakout, Match, Player, Side, Team, TeamKey, Tournament, TrackPrefs } from './types';
import { isPlanBreakout } from './store';
import { UPRISING, breakoutTeam, isUprising, sameTeam } from './logic';
import { routeOf } from './breakoutPlay';
import { TeamBadge, TeamLogo } from './badges';
import { deleteMatch, listMatches, loadBreakouts, loadMatch, loadTournaments, saveBreakouts, saveMatch, saveTournament, type MatchSummary } from './store';
import { deleteGameNotes } from './gameNotesStore';
import { exportMatch, exportTournament } from './io';
import { withHad } from '../events/fromFile';
import { matchKey, newPoint } from './logic';
import { stampSchedule } from './mixSchedules';
import { askPlayer, askTeam, keepPast, teamIn, withoutTeam } from './takenOff';
import { addPasted, parseRoster } from './pbleagues';
import type { TrackScreen } from './screen';
import { eventOfTour } from '../events/store';
import type { DodgyEvent } from '../events/types';
import FieldThumb from '../sandbox/FieldThumb';
import { byDay, dayLabel, groupCopies, inProgress, playingNext, scheduledMatch, upNext, type MatchGroup } from './matchList';
import type { Game } from './types';

type Tab = 'matches' | 'teams' | 'breakouts';
const TABS: Record<Tab, string> = { matches: 'Matches', teams: 'Teams', breakouts: 'Breakouts' };
type Head = (add?: { label: string; onClick: () => void; disabled?: boolean }) => ReactNode;

export default function TournamentScreen({ id, tab: startTab, prefs, go }: { id: string; tab: Tab; prefs: TrackPrefs; go: (s: TrackScreen) => void }) {
  const [tour, setTour] = useState<Tournament | null>(null);
  const [tab, setTab] = useState<Tab>(startTab);
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [layouts, setLayouts] = useState<LayoutSummary[]>([]);
  const [event, setEvent] = useState<DodgyEvent | undefined>();
  const [toast, setToast] = useState<string | null>(null);
  const phone = document.documentElement.classList.contains('phone');

  const refresh = () => void listMatches(true).then((all) => setMatches(all.filter((m) => m.tournamentId === id)));
  useEffect(() => {
    void Promise.all([loadTournaments(true), eventOfTour(id)]).then(([all, e]) => {
      setEvent(e);
      setTour(all.find((t) => t.id === id) ?? null);
    });
    void listLayouts().then(setLayouts);
    refresh();
  }, [id]);

  const flash = (t: string) => {
    setToast(t);
    window.setTimeout(() => setToast(null), Math.max(2600, t.length * 60));
  };

  const update = (patch: Partial<Tournament>) => {
    setTour((t) => {
      if (!t) return t;
      const now = stampSchedule(t, { ...t, ...patch, updatedAt: Date.now() }, Date.now());
      const next = { ...now, past: keepPast(t, now, matches) };
      void saveTournament(next);
      return next;
    });
  };

  const shareEvent = async () => {
    if (!tour) return;
    const r = await exportTournament(tour);
    if (r === 'cancelled') return;
    setTour((t) => t && withHad(t));
    flash('The file has the teams, schedule, layout, breakouts, place, and dates. Your notes, to-dos, and packing stay here.');
  };
  useDodgyItems([{ key: 'share', label: 'Share event', icon: LINE_ICON.share, onClick: () => void shareEvent() }]);

  if (!tour) return <div className="loading">Loading…</div>;
  const back: TrackScreen = { name: 'tour', id, tab };

  // A tournament with no layout of its own uses the default one (Goldy, Dec 22), without being attached to it. An event's
  // uses the event's or none, so nothing scouted or drawn for it lands on another tournament's field.
  const fallback = tour.layoutId ? undefined : event ? layouts.find((l) => l.id === event.layoutIds[0]) : defaultIn(layouts);
  const layoutId = tour.layoutId ?? fallback?.id;

  /** The page's top, the same on every tab but for what + adds. */
  const head: Head = (add) => (
    <>
      <PageHead
        page="track-tour"
        title={tour.name}
        add={add}
        sub={
          <>
            <PageUp to="Scout" onClick={() => go({ name: 'home' })} />
            <PagePick label="Layout" text={layouts.find((l) => l.id === layoutId)?.name ?? 'No layout picked'} value={tour.layoutId ?? ''} onChange={(v) => update({ layoutId: v || undefined })}>
              <option value="">{fallback ? `${event ? 'The event’s' : 'Default'} layout: ${fallback.name}` : 'No layout picked'}</option>
              {layouts.map((l) => (
                <option key={l.id} value={l.id}>Layout: {l.name}</option>
              ))}
            </PagePick>
          </>
        }
      />
      <ReadyCheck tour={tour} prefs={prefs} hasLayout={!!layouts.find((l) => l.id === layoutId)} compact={phone} />
      <PagePick filter label="Tournament page" text={TABS[tab]} value={tab} onChange={(v) => setTab(v as Tab)}>
        {(Object.keys(TABS) as Tab[]).map((t) => (
          <option key={t} value={t}>{t === 'teams' ? `Teams (${tour.teams.length})` : TABS[t]}</option>
        ))}
      </PagePick>
    </>
  );

  return (
    <div className={'home' + (phone ? ' tour-phone' : '')}>
      {tab === 'matches' && <MatchesTab head={head} tour={tour} start={event?.start} layoutId={layoutId} matches={matches} prefs={prefs} go={go} back={back} refresh={refresh} flash={flash} phone={phone} />}
      {tab === 'teams' && <TeamsTab head={head} tour={tour} start={event?.start} matches={matches} onTour={update} phone={phone} />}
      {tab === 'breakouts' && <BreakoutsTab head={head} tour={tour} start={event?.start} layoutId={layoutId} go={go} back={back} phone={phone} />}
      <Toast text={toast} />
    </div>
  );
}

// ---------------------------------------------------------------------------

function MatchesTab({ head, tour, start, layoutId, matches, prefs, go, back, refresh, flash, phone }: { head: Head; tour: Tournament; start?: string; layoutId?: string; matches: MatchSummary[]; prefs: TrackPrefs; go: (s: TrackScreen) => void; back: TrackScreen; refresh: () => void; flash: (t: string) => void; phone: boolean }) {
  const [creating, setCreating] = useState<{ game?: Game } | null>(null);
  const [toDelete, setToDelete] = useState<MatchSummary | null>(null);
  const [rowMenu, setRowMenu] = useState<MatchGroup | null>(null);
  const teamName = (tid: string) => teamIn(tour, tid)?.name ?? 'Unknown team';
  const shortName = (tid: string) => shortTeam(teamName(tid));

  // Group copies of the same match from different staff.
  const groups = useMemo(() => groupCopies(matches), [matches]);
  const next = phone ? upNext(tour, matches, start) : undefined;

  const share = async (mine: MatchSummary) => {
    const m = await loadMatch(mine.id);
    if (!m) return;
    const r = await exportMatch(m, tour);
    if (r !== 'cancelled') flash('Match file ready to send');
    refresh();
  };
  const open = (mine: MatchSummary) => go({ name: 'match', id: mine.id, back });

  const header = head({ label: 'New match', onClick: () => setCreating({}), disabled: tour.teams.length < 2 });
  const sheets = (
    <>
      {creating && (
        <NewMatch
          layoutId={layoutId}
          tour={tour}
          existing={matches}
          prefs={prefs}
          game={creating.game}
          onClose={() => setCreating(null)}
          onCreate={async (m) => {
            await saveMatch(m);
            setCreating(null);
            go({ name: 'match', id: m.id, back });
          }}
          onOpen={open}
        />
      )}
      {rowMenu && (
        <Sheet title={`${shortName(rowMenu.mine.teamA)} ${rowMenu.mine.scoreA}–${rowMenu.mine.scoreB} ${shortName(rowMenu.mine.teamB)}`} onClose={() => setRowMenu(null)}>
          <div className="sheet-list">
            <button className="btn" onClick={() => go({ name: 'stats', matchId: rowMenu.mine.id, back })}>Stats</button>
            {!rowMenu.mine.imported && (
              <button className="btn" onClick={() => { const m = rowMenu.mine; setRowMenu(null); void share(m); }}>Share with staff</button>
            )}
            <button className="btn danger-text" onClick={() => { setToDelete(rowMenu.mine); setRowMenu(null); }}>Delete this phone's log</button>
          </div>
        </Sheet>
      )}
      {toDelete && (
        <Confirm
          title="Delete match?"
          message="This removes this device's log of the match, with its notes and recordings. Copies on other devices are not touched."
          okLabel="Delete"
          danger
          onOk={async () => {
            await deleteMatch(toDelete.id);
            await deleteGameNotes([toDelete.id]);
            setToDelete(null);
            refresh();
          }}
          onClose={() => setToDelete(null)}
        />
      )}
    </>
  );

  if (phone) {
    // Phone (Goldy, Dec 17): the present only. Scouted matches (Game over tapped) fold away under it, to open and fix.
    const live = groups.filter(inProgress);
    const done = groups.filter((g) => !inProgress(g));
    const nm = next && scheduledMatch(tour, next);
    const row = (g: MatchGroup, over = false) => (
      <li key={g.mine.key}>
        <button className="match-open" onClick={() => open(g.mine)}>
          <b>
            <TeamLogo name={teamName(g.mine.teamA)} size={24} /> {shortName(g.mine.teamA)} <span className="score">{g.mine.scoreA}–{g.mine.scoreB}</span> <TeamLogo name={teamName(g.mine.teamB)} size={24} /> {shortName(g.mine.teamB)}
          </b>
          <small className="muted">
            {g.mine.points} point{g.mine.points === 1 ? '' : 's'}{over ? ` · ${dayLabel(g.mine.createdAt, Date.now())}` : !g.mine.dayOnly && ` · ${new Date(g.mine.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`}
            {g.copies.length > 1 && ` · ${g.copies.length} staff logs`}
          </small>
        </button>
        <button className="btn ghost row-more" onClick={() => setRowMenu(g)} aria-label="More for this match"><Ic n="dots" /></button>
      </li>
    );
    return (
      <>
        {header}
        {tour.teams.length < 2 && <p className="muted pad">Add at least two teams first (pick Teams above).</p>}
        {next && nm && (
          <div className="up-next">
            <small>UP NEXT{[next.field, next.day, next.time].filter(Boolean).map((x) => ' · ' + x).join('')}</small>
            <b><TeamLogo name={teamName(nm.teamA)} size={28} /> {shortName(nm.teamA)} vs <TeamLogo name={teamName(nm.teamB)} size={28} /> {shortName(nm.teamB)}</b>
            <button className="btn" onClick={() => setCreating({ game: next })}>Start scouting</button>
          </div>
        )}
        {byDay(live, Date.now()).map(({ day, groups: gs }) => (
          <section key={day}>
            <h3 className="day-head">{day}</h3>
            <ul className="match-rows">{gs.map((g) => row(g))}</ul>
          </section>
        ))}
        {!live.length && <p className="muted pad small">No match being scouted.</p>}
        {done.length > 0 && (
          <details className="fold">
            <summary>Finished<span className="fold-count">{done.length}</span></summary>
            <ul className="match-rows">{done.map((g) => row(g, true))}</ul>
          </details>
        )}
        {sheets}
      </>
    );
  }

  return (
    <>
      {header}
      <p className="muted small">Each staff member logs on their own iPad, then taps Share. Import the files on any iPad and Stats combines them.</p>
      {tour.teams.length < 2 && <p className="muted pad">Add at least two teams first (pick Teams above).</p>}
      <ul className="layout-list">
        {groups.map(({ mine, copies }) => {
          const notShared = !mine.imported && (!mine.sharedAt || mine.sharedAt < mine.updatedAt);
          return (
            <li key={mine.key} className="match-row">
              <button className="layout-open" onClick={() => open(mine)}>
                <span className="layout-name">
                  <TeamLogo name={teamName(mine.teamA)} size={28} /> {teamName(mine.teamA)} {mine.scoreA} – {mine.scoreB} <TeamLogo name={teamName(mine.teamB)} size={28} /> {teamName(mine.teamB)}
                </span>
                <span className="muted small">
                  {mine.points} point{mine.points === 1 ? '' : 's'} · {new Date(mine.createdAt).toLocaleString([], { month: 'short', day: 'numeric', ...(mine.dayOnly ? {} : { hour: 'numeric', minute: '2-digit' }) })}
                  {copies.length > 1 && ` · ${copies.length} staff logs`}
                  {mine.imported && ' · from another iPad'}
                  {notShared && ' · not shared yet'}
                </span>
              </button>
              <button className="btn ghost" onClick={() => go({ name: 'stats', matchId: mine.id, back })}>Stats</button>
              {!mine.imported && (
                <button className="btn ghost" onClick={() => void share(mine)}>
                  Share
                </button>
              )}
              <button className="btn ghost quiet-del" onClick={() => setToDelete(mine)} aria-label="Delete">{LINE_ICON.trash}</button>
            </li>
          );
        })}
      </ul>
      {sheets}
    </>
  );
}

function NewMatch({ tour, layoutId, existing, prefs, game, onCreate, onOpen, onClose }: { tour: Tournament; layoutId?: string; existing: MatchSummary[]; prefs: TrackPrefs; game?: Game; onCreate: (m: Match) => void; onOpen: (m: MatchSummary) => void; onClose: () => void }) {
  const ours = tour.teams.find((t) => t.ours);
  const preset = game && scheduledMatch(tour, game);
  const [a, setA] = useState(preset?.teamA ?? ours?.id ?? tour.teams[0]?.id ?? '');
  const [b, setB] = useState(preset?.teamB ?? tour.teams.find((t) => t.id !== (ours?.id ?? tour.teams[0]?.id))?.id ?? '');
  const [pitA, setPitA] = useState<Side>('left');
  const [label, setLabel] = useState(preset?.label ?? '');
  const [watching, setWatching] = useState<TeamKey | 'both'>('both');
  const key = matchKey(tour.id, a, b, label);
  const dup = existing.find((m) => m.key === key && !m.imported);
  const nameOf = (id: string) => tour.teams.find((t) => t.id === id)?.name ?? '';
  return (
    <Sheet title="New match" onClose={onClose}>
      <div className="two-col">
        <div>
          <label className="field-label">Team A (blue)</label>
          <select className="text-input" value={a} onChange={(e) => setA(e.target.value)}>
            {tour.teams.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="field-label">Team B (orange)</label>
          <select className="text-input" value={b} onChange={(e) => setB(e.target.value)}>
            {tour.teams.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </div>
      </div>
      <label className="field-label">{nameOf(a) || 'Team A'}'s pit side (as the field is drawn)</label>
      <div className="row gap">
        {(['left', 'right'] as Side[]).map((s) => (
          <button key={s} className={'btn seg' + (pitA === s ? ' on' : '')} onClick={() => setPitA(s)}>
            {s === 'left' ? 'Left end' : 'Right end'}
          </button>
        ))}
      </div>
      <label className="field-label">Match name (so other staff's logs of the same match line up)</label>
      <input className="text-input" value={label} placeholder="e.g. Prelim 2, Sunday 10am" onChange={(e) => setLabel(e.target.value)} />
      <label className="field-label">I'm scouting</label>
      <div className="row gap">
        {(['A', 'B', 'both'] as const).map((w) => (
          <button key={w} className={'btn seg' + (watching === w ? ' on' : '')} onClick={() => setWatching(w)}>
            {w === 'both' ? 'Both teams' : nameOf(w === 'A' ? a : b) || 'Team ' + w}
          </button>
        ))}
      </div>
      {a === b && <p className="error">Pick two different teams.</p>}
      {dup && (
        <>
          <p className="error">You already have this match. Open it, or give this one a different name (like Prelim 2).</p>
          <button className="btn" onClick={() => onOpen(dup)}>Open it</button>
        </>
      )}
      <div className="sheet-actions">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button
          className="btn primary"
          disabled={a === b || !a || !b || !!dup}
          onClick={() => {
            const now = Date.now();
            const me = prefs.staff.find((s) => s.id === prefs.me);
            const m: Match = {
              id: newId(),
              key,
              tournamentId: tour.id,
              layoutId,
              teamA: a,
              teamB: b,
              pitA,
              points: [],
              timeoutsA: 0,
              timeoutsB: 0,
              staff: prefs.me,
              staffName: me?.name,
              watching,
              label: label.trim() || undefined,
              createdAt: now,
              updatedAt: now,
            };
            m.points.push(newPoint(m));
            onCreate(m);
          }}
        >
          Start
        </button>
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------

function TeamsTab({ head, tour, start, matches, onTour, phone }: { head: Head; tour: Tournament; start?: string; matches: MatchSummary[]; onTour: (t: Partial<Tournament>) => void; phone: boolean }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [allOpen, setAllOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Team | null>(null);
  const [off, setOff] = useState<{ t: Team; p: Player } | null>(null);
  const teams = tour.teams;
  const onTeams = (teams: Team[]) => onTour({ teams });
  // Seattle Uprising is always ours (Goldy, Dec 17: "We know our team"), so nobody marks it.
  const setTeam = (t: Team) => onTeams(teams.map((x) => (x.id === t.id ? { ...t, ours: isUprising(t.name) } : x)));
  const addTeam = () => {
    const t: Team = { id: newId(), name: '', players: [] };
    onTeams([...teams, t]);
    setOpenId(t.id);
    setEditId(t.id);
    setAllOpen(true);
  };

  const takeOff = (t: Team, p: Player) => setTeam({ ...t, players: t.players.filter((x) => x.id !== p.id) });
  const editor = (t: Team) => (
    <>
      <input className="name-input" value={t.name} placeholder="Team name" onChange={(e) => setTeam({ ...t, name: e.target.value })} autoFocus={!t.name} />
      <RosterEditor team={t} onChange={setTeam} onRemove={(p) => (p.number || p.name ? setOff({ t, p }) : takeOff(t, p))} onDone={() => setEditId(null)} onDelete={() => setToDelete(t)} />
    </>
  );
  const header = head({ label: 'New team', onClick: addTeam, disabled: teams.length >= 128 });
  const confirm = off ? (
    <Confirm
      title={`Delete ${off.p.name || 'this player'}?`}
      message={askPlayer(off.t)}
      okLabel="Delete"
      danger
      onOk={() => {
        takeOff(off.t, off.p);
        setOff(null);
      }}
      onClose={() => setOff(null)}
    />
  ) : toDelete && (
    <Confirm
      title="Delete team?"
      message={askTeam(tour, toDelete, matches)}
      okLabel="Delete"
      danger
      onOk={() => {
        onTour(withoutTeam(tour, toDelete.id));
        setToDelete(null);
        setOpenId(null);
        setEditId(null);
      }}
      onClose={() => setToDelete(null)}
    />
  );

  if (phone) {
    // Phone (Goldy's pick Scout-G): Playing next open on top, All teams folded, a team unfolds its roster in place.
    const next = playingNext(tour, start).map((n) => ({ ...n, team: teams.find((t) => t.id === n.teamId) })).filter((n) => n.team);
    const az = [...teams].sort((x, y) => (x.name || '~').localeCompare(y.name || '~'));
    const row = (t: Team, when?: string) => {
      const open = openId === t.id;
      return (
        <li key={t.id} className={'team-fold' + (open ? ' open' : '')}>
          <button className="team-fold-head" onClick={() => { setOpenId(open ? null : t.id); setEditId(null); }} aria-expanded={open}>
            <TeamBadge name={t.name} size={34} />
            <span className="spacer">
              <b>{t.name || 'New team'}</b>
              <small className="muted">{t.players.length} player{t.players.length === 1 ? '' : 's'}{when ? ` · ${when}` : ''}</small>
            </span>
            <span className="team-chev" aria-hidden>›</span>
          </button>
          {open && (editId === t.id ? (
            <div className="team-fold-body">{editor(t)}</div>
          ) : (
            <div className="team-fold-body">
              <div className="team-roster">
                {t.players.map((p) => (
                  <span key={p.id}><b>{p.number ? '#' + p.number : '–'}</b> {p.name}</span>
                ))}
                {!t.players.length && <span className="muted">No players yet.</span>}
              </div>
              <button className="btn ghost team-edit" onClick={() => setEditId(t.id)}>Edit roster</button>
            </div>
          ))}
        </li>
      );
    };
    return (
      <>
        {header}
        {next.length > 0 && (
          <details className="fold" open>
            <summary>Playing next</summary>
            <ul className="team-folds">{next.map((n) => row(n.team!, n.when))}</ul>
          </details>
        )}
        <details className="fold" open={allOpen || !next.length} onToggle={(e) => setAllOpen((e.currentTarget as HTMLDetailsElement).open)}>
          <summary>All teams<span className="fold-count">{teams.length}</span></summary>
          <ul className="team-folds">{az.map((t) => row(t))}</ul>
        </details>
        {confirm}
      </>
    );
  }

  return (
    <>
      {header}
      <p className="muted small">Type them in from the pbleagues.com rosters.</p>
      <div className="team-grid">
        {teams.map((t) => (
          <div key={t.id} className={'team-card' + (t.ours ? ' ours' : '')}>
            {editId === t.id ? (
              editor(t)
            ) : (
              <>
                <div className="row gap">
                  <TeamBadge name={t.name} size={40} />
                  <input className="name-input spacer" value={t.name} placeholder="Team name" onChange={(e) => setTeam({ ...t, name: e.target.value })} />
                </div>
                <button className="roster-peek" onClick={() => setEditId(t.id)}>
                  {t.players.length ? t.players.map((p) => `#${p.number} ${p.name}`).join(', ') : 'No players yet. Tap to add.'}
                </button>
              </>
            )}
          </div>
        ))}
      </div>
      {confirm}
    </>
  );
}

function RosterEditor({ team, onChange, onRemove, onDone, onDelete }: { team: Team; onChange: (t: Team) => void; onRemove: (p: Player) => void; onDone: () => void; onDelete: () => void }) {
  const [paste, setPaste] = useState('');
  const [said, setSaid] = useState('');
  const setPlayer = (p: Player) => onChange({ ...team, players: team.players.map((x) => (x.id === p.id ? p : x)) });
  return (
    <div className="roster">
      {team.players.map((p) => (
        <div key={p.id} className="row gap-s roster-row">
          <input className="text-input num-in" inputMode="numeric" value={p.number} placeholder="#" onChange={(e) => setPlayer({ ...p, number: e.target.value })} />
          <input className="text-input slim" value={p.name} placeholder="Player name" onChange={(e) => setPlayer({ ...p, name: e.target.value })} />
          <button className="btn ghost danger-text" onClick={() => onRemove(p)} aria-label="Remove player"><Ic n="cross" /></button>
        </div>
      ))}
      <button className="btn" onClick={() => onChange({ ...team, players: [...team.players, { id: newId(), number: '', name: '' }] })}>+ Player</button>
      <label className="field-label">Or paste a list, one player per line (like “12 John Smith”)</label>
      <textarea className="text-input" rows={3} value={paste} onChange={(e) => (setPaste(e.target.value), setSaid(''))} />
      {said && <p className="muted small" role="status">{said}</p>}
      <div className="row gap">
        <button
          className="btn"
          disabled={!paste.trim()}
          onClick={() => {
            const list = parseRoster(paste);
            const players = addPasted(team.players, list);
            const added = players.length - team.players.length;
            onChange({ ...team, players });
            setPaste('');
            setSaid(`${added} added${added < list.length ? `, ${list.length - added} already there` : ''}`);
          }}
        >
          Add these players
        </button>
        <span className="spacer" />
        <button className="btn ghost danger-text" onClick={onDelete}>Delete team</button>
        <button className="btn primary" onClick={onDone}>Done</button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function BreakoutsTab({ head, tour, start, layoutId, go, back, phone }: { head: Head; tour: Tournament; start?: string; layoutId?: string; go: (s: TrackScreen) => void; back: TrackScreen; phone: boolean }) {
  const [list, setList] = useState<Breakout[]>([]);
  const [toDelete, setToDelete] = useState<Breakout | null>(null);
  // Every team's breakouts are kept by team name. Ours first (no team = Seattle Uprising).
  const ourName = tour.teams.find((t) => t.ours)?.name || tour.teams.find((t) => isUprising(t.name))?.name || UPRISING;
  const names = [ourName, ...tour.teams.map((t) => t.name.trim()).filter((n) => n && !sameTeam(n, ourName))];
  const [team, setTeam] = useState(ourName);
  const [layout, setLayout] = useState<Layout | undefined>();
  useEffect(() => {
    if (layoutId) void loadBreakouts(layoutId).then(setList);
    if (layoutId && phone) void loadLayout(layoutId).then(setLayout);
  }, [layoutId, phone]);
  if (!layoutId) return <>{head()}<p className="muted pad">Pick this tournament's layout first, under the name at the top. Breakouts are saved with the layout.</p></>;
  const ours = sameTeam(team, ourName);
  const mine = list.filter((b) => sameTeam(breakoutTeam(b), team) || (ours && (!b.team || isUprising(breakoutTeam(b)))));
  const open = (b: Breakout) => go({ name: 'breakout', layoutId, id: b.id, back: { ...back, tab: 'breakouts' } as TrackScreen });
  const add = async () => {
    const b: Breakout = {
      id: newId(),
      layoutId,
      name: `Breakout ${mine.length + 1}`,
      team: ours ? undefined : team,
      slots: Array.from({ length: 5 }, (_, i) => ({ label: `P${i + 1}`, steps: [] })),
      updatedAt: Date.now(),
    };
    await saveBreakouts(layoutId, [...list, b]);
    go({ name: 'breakout', layoutId, id: b.id, back: { ...back, tab: 'breakouts' } as TrackScreen });
  };
  const header = head({ label: `New breakout for ${ours ? 'us' : team}`, onClick: () => void add() });
  const confirm = toDelete && (
    <Confirm
      title="Delete breakout?"
      message={`Remove “${toDelete.name}”? Points already logged keep their moves.`}
      okLabel="Delete"
      danger
      onOk={async () => {
        const next = list.filter((x) => x.id !== toDelete.id);
        await saveBreakouts(layoutId, next);
        setList(next);
        setToDelete(null);
      }}
      onClose={() => setToDelete(null)}
    />
  );

  if (phone) {
    // Phone (Goldy's pick Scout-K): one team at a time. Chips for ours and the teams playing next, All for the rest;
    // each breakout is a picture of our half with every runner's path.
    const chips = [ourName, ...playingNext(tour, start).map((n) => tour.teams.find((t) => t.id === n.teamId)?.name.trim() ?? '').filter((n) => n && !sameTeam(n, ourName))];
    if (!chips.some((n) => sameTeam(n, team))) chips.push(team);
    const short = (n: string) => (sameTeam(n, ourName) ? 'Uprising' : n);
    return (
      <>
        {header}
        <div className="team-chips">
          {[...new Set(chips)].map((n) => (
            <button key={n} className={'chip' + (sameTeam(n, team) ? ' on' : '')} onClick={() => setTeam(n)}>{short(n)}</button>
          ))}
          <PagePick label="All teams" text="All" value="" onChange={(v) => v && setTeam(v)}>
            <option value="">All</option>
            {names.map((n) => <option key={n} value={n}>{n}</option>)}
          </PagePick>
        </div>
        {mine.length === 0 && <p className="muted pad">No breakouts for {short(team)} on this layout yet.</p>}
        <ul className="bo-grid">
          {mine.map((b) => (
            <li key={b.id}>
              <button className="bo-card" onClick={() => open(b)}>
                <FieldThumb id={layoutId} layout={layout} tone="day" view={[0, 0, 80, 120]} className="bo-pic">
                  <BreakoutLines b={b} />
                </FieldThumb>
                <span>{isPlanBreakout(b) ? 'From Plan' : b.name}</span>
              </button>
              {!isPlanBreakout(b) && <button className="btn ghost bo-del" onClick={() => setToDelete(b)} aria-label={'Delete ' + b.name}><Ic n="cross" /></button>}
            </li>
          ))}
        </ul>
        {confirm}
      </>
    );
  }

  return (
    <>
      {header}
      <div className="row gap section-head">
        <select className="text-input" style={{ width: 'auto', maxWidth: '22rem' }} value={team} onChange={(e) => setTeam(e.target.value)} aria-label="Whose breakouts">
          {names.map((n) => (
            <option key={n} value={n}>{n}{sameTeam(n, ourName) ? ' (ours)' : ''}</option>
          ))}
        </select>
      </div>
      <p className="muted small">
        {ours ? 'Ours: drawn here, or in Plan’s Breakouts layer (shown as From Plan). ' : 'Theirs: draw them here, or save them from a match (Match menu › Save this point’s breakouts). '}
        Drawn from the left end; they flip on their own when the team starts on the right.
      </p>
      {mine.length === 0 && <p className="muted pad">No breakouts for {team} on this layout yet.</p>}
      <ul className="layout-list">
        {mine.map((b) => (
          <li key={b.id}>
            <button className="layout-open" onClick={() => open(b)}>
              <span className="layout-name">{b.name}</span>
              <span className="muted small">{b.slots.map((s) => `${s.label}: ${s.steps.length} move${s.steps.length === 1 ? '' : 's'}`).join(' · ')}</span>
            </button>
            {!isPlanBreakout(b) && <button className="btn ghost danger-text" onClick={() => setToDelete(b)}>Delete</button>}
          </li>
        ))}
      </ul>
      {confirm}
    </>
  );
}

const RUNNER = ['#2563eb', '#ea580c', '#16a34a', '#9333ea', '#0891b2'];

/** Each runner's path in a breakout, in field feet, with a dot where they end up. */
function BreakoutLines({ b }: { b: Breakout }) {
  return (
    <g>
      {b.slots.map((s, i) => {
        const pts = [...s.steps].sort((x, y) => x.beat - y.beat);
        if (!pts.length) return null;
        const end = pts[pts.length - 1];
        return (
          <g key={i}>
            {(pts.length > 1 || routeOf(pts[0])) && <polyline points={pts.map((p) => routeOf(p)?.join(' ') ?? `${p.x},${p.y}`).join(' ')} fill="none" stroke={RUNNER[i % 5]} strokeWidth={1.4} strokeLinejoin="round" />}
            <circle cx={end.x} cy={end.y} r={2.4} fill={RUNNER[i % 5]} stroke="#fff" strokeWidth={0.6} />
          </g>
        );
      })}
    </g>
  );
}

/** A quick check that this iPad has everything it needs at the field with no signal. */
function ReadyCheck({ tour, prefs, hasLayout, compact }: { tour: Tournament; prefs: TrackPrefs; hasLayout: boolean; compact?: boolean }) {
  const [sw, setSw] = useState<boolean | null>(null);
  const [more, setMore] = useState(false);
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return setSw(false);
    void navigator.serviceWorker.getRegistration().then((r) => setSw(!!r?.active));
  }, []);
  const thin = tour.teams.filter((t) => t.players.length < 5).length;
  const items: Array<[boolean, string]> = [
    [hasLayout, hasLayout ? 'Layout on this device' : 'No layout picked'],
    [tour.teams.length >= 2 && thin === 0, `${tour.teams.length} teams${thin ? `, ${thin} with fewer than 5 players` : ''}`],
    [!!prefs.me, prefs.me ? 'Your name is set' : 'Pick your name'],
    [!!sw, sw ? 'App saved for offline' : 'App not saved for offline yet (open it once with signal)'],
  ];
  const ok = items.every(([g]) => g);
  if (compact && !more) {
    // Phone: nothing when all is ready, else one line that opens the full list.
    const bad = items.filter(([g]) => !g);
    if (!bad.length || sw === null) return null;
    return (
      <button className="ready-line" onClick={() => setMore(true)}>
        <Ic n="warn" /> {bad.length === 1 ? '1 thing' : `${bad.length} things`} before no signal: {bad.map(([, t]) => t.replace(/ \(.*\)$/, '').toLowerCase()).join(', ')} ›
      </button>
    );
  }
  return (
    <div className={'ready' + (ok ? ' ok' : '')}>
      <b>{ok ? <><Ic n="check" /> Ready for no signal</> : 'Ready for no signal?'}</b>
      {items.map(([g, t]) => (
        <span key={t} className={'pill ' + (g ? 'good' : 'warn')}>
          {g ? <Ic n="check" /> : '!'} {t}
        </span>
      ))}
    </div>
  );
}
