import { useEffect, useMemo, useRef, useState } from 'react';
import PageHead, { PagePick } from '../components/PageHead';
import { closeDodgyMenu, useDodgyItems, type PageItem } from '../components/DodgyMenu';
import { Ic, LINE_ICON } from '../lib/lineIcons';
import { SECTION_ICON } from '../lib/sectionIcons';
import { Confirm, Sheet, Toast } from '../components/Sheet';
import { listLayouts, newId, type LayoutSummary } from '../lib/store';
import { defaultIn } from '../lib/defaultLayout';
import { stampSchedule } from './mixSchedules';
import { loadTournaments, saveTournament } from './store';
import { isPro } from '../events/pro';
import { DIVISIONS, PRO, divisionOf, loadTeams } from '../library/store';
import { MAX_TEAMS, eitherOf, fromLibrary, needsLink, teamsNamed, withTeams } from '../library/roster';
import type { LibraryTeam } from '../library/types';
import { parsePbLeagues } from './pbleagues';
import { POSITIONS, playedGames, type Bracket, type Player, type Team, type Tournament } from './types';
import './track.css';
import './rosters.css';
import { ScheduleEditor, SchedulePasteSheet, newGame } from './ScheduleView';
import { Avatar, TeamBadge } from './badges';
import { norm } from '../lib/names';
import { moveTeamFile, teamKey } from './teams';
import { People, PhotoButton, PlayerSheet, PositionPicker } from './rosterParts';

/**
 * Build › Rosters. Coaches set up every team before the tournament (divisions can have any number of teams), so nobody
 * has to come back here mid-event. Track uses the same rosters (same tournament data).
 */

const K_TOUR = 'dodgy:rosters:tour';
const K_VIEW = 'dodgy:rosters:view';

type View = 'list' | 'tiles' | 'schedule';

// ---------------------------------------------------------------------------

export default function RostersScreen({ onTeamPage }: { onTeamPage?: (teamKey: string) => void }) {
  const [tours, setTours] = useState<Tournament[] | null>(null);
  const [tourId, setTourId] = useState<string | null>(() => localStorage.getItem(K_TOUR));
  const [view, setView] = useState<View>(() => { const v = localStorage.getItem(K_VIEW); return v === 'tiles' || v === 'schedule' ? v : 'list'; });
  const [pastingGames, setPastingGames] = useState(false);
  const [filter, setFilter] = useState<string>('all');
  const [teamId, setTeamId] = useState<string | null>(null);
  const [delPlayer, setDelPlayer] = useState<string | null>(null);
  const [tileOpen, setTileOpen] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [fromLib, setFromLib] = useState(false);
  const [bracketsOpen, setBracketsOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [toDelete, setToDelete] = useState<Team | null>(null);
  const [editPlayer, setEditPlayer] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [layouts, setLayouts] = useState<LayoutSummary[]>([]);
  const [library, setLibrary] = useState<LibraryTeam[]>([]);

  useEffect(() => {
    void loadTournaments().then(setTours);
    void listLayouts().then(setLayouts);
  }, []);
  useEffect(() => localStorage.setItem(K_VIEW, view), [view]);

  const tour = tours?.find((t) => t.id === tourId) ?? tours?.[0] ?? null;
  const asks = !!tour?.teams.some(needsLink);
  useEffect(() => {
    if (asks) void loadTeams().then(setLibrary);
  }, [asks]);
  useEffect(() => {
    if (tour) localStorage.setItem(K_TOUR, tour.id);
  }, [tour?.id]);

  const flash = (t: string) => {
    setToast(t);
    window.setTimeout(() => setToast(null), 2600);
  };

  const saveTour = (next: Tournament) => {
    const t = stampSchedule(tour ?? undefined, { ...next, updatedAt: Date.now() }, Date.now());
    setTours((all) => (all ? all.map((x) => (x.id === t.id ? t : x)) : all));
    void saveTournament(t);
  };
  const setTeams = (teams: Team[]) => tour && saveTour({ ...tour, teams });
  const setTeam = (t: Team) => tour && setTeams(tour.teams.map((x) => (x.id === t.id ? t : x)));

  const brackets = tour?.brackets ?? [];
  const teams = useMemo(() => {
    if (!tour) return [];
    const b = brackets.find((x) => x.id === filter);
    const list = b ? tour.teams.filter((t) => b.teamIds.includes(t.id)) : tour.teams;
    return [...list].sort((a, c) => Number(!!c.ours) - Number(!!a.ours));
  }, [tour, filter, brackets]);

  const schedule = view === 'schedule';
  useDodgyItems([
    ...(!tour
      ? []
      : ([
          { key: 'library', label: 'From Library', icon: SECTION_ICON.library, onClick: () => setFromLib(true), page: true },
          { key: 'paste', label: schedule ? 'Paste games' : 'Paste list', icon: LINE_ICON.paste, onClick: () => (schedule ? setPastingGames(true) : setPasting(true)), page: true, disabled: schedule && !tour.teams.length },
          { key: 'brackets', label: 'Brackets', icon: LINE_ICON.brackets, onClick: () => setBracketsOpen(true), page: true },
          { key: 'list', label: 'List', icon: LINE_ICON.list, onClick: () => setView('list'), as: 'view', on: view === 'list' },
          { key: 'tiles', label: 'Tiles', icon: LINE_ICON.tiles, onClick: () => (setView('tiles'), setTileOpen(false)), as: 'view', on: view === 'tiles' },
          { key: 'schedule', label: 'Schedule', icon: SECTION_ICON.events, onClick: () => setView('schedule'), as: 'view', on: schedule },
        ] satisfies PageItem[])),
    { key: 'new', label: 'New tournament', icon: LINE_ICON.plus, onClick: () => setCreating(true), page: true, as: 'row' },
  ]);
  if (!tours) return <div className="loading">Loading…</div>;
  const shown = brackets.find((b) => b.id === filter);

  const team = tour?.teams.find((t) => t.id === teamId) ?? (view === 'list' ? teams[0] : undefined);
  const bracketsOf = (t: Team) => brackets.filter((b) => b.teamIds.includes(t.id));
  const either = tour ? eitherOf(tour, library) : [];

  const addTeam = () => {
    if (!tour || tour.teams.length >= MAX_TEAMS) return;
    const t: Team = { id: newId(), name: '', players: [], ours: tour.teams.length === 0 };
    setTeams([...tour.teams, t]);
    setFilter('all');
    setTeamId(t.id);
    setTileOpen(true);
  };

  const panel = team && tour && (
    <RosterPanel
      key={team.id}
      team={team}
      brackets={bracketsOf(team)}
      games={gamesOf(tour, team.id)}
      cards={view === 'tiles'}
      library={library}
      onTeam={setTeam}
      onOurs={() => setTeams(tour.teams.map((x) => ({ ...x, ours: x.id === team.id ? !team.ours : false })))}
      onDelete={() => setToDelete(team)}
      onEditPlayer={setEditPlayer}
      onPage={onTeamPage && team.name.trim() ? () => onTeamPage(norm(team.name)) : undefined}
      onClose={view === 'tiles' ? () => setTileOpen(false) : undefined}
    />
  );

  return (
    <div className="ro-page">
      <PageHead
        page="rosters"
        title="Rosters"
        sub={
          tour && (
            <PagePick label="Tournament" text={[tour.event ?? tour.name, tour.division].filter(Boolean).join(', ')} value={tour.id} onChange={(id) => (setTourId(id), setTeamId(null), setFilter('all'))}>
              {groupByEvent(tours).map(([event, list]) =>
                list.length === 1 && !list[0].event ? (
                  <option key={list[0].id} value={list[0].id}>{list[0].name}</option>
                ) : (
                  <optgroup key={event} label={event}>
                    {list.map((t) => (
                      <option key={t.id} value={t.id}>{t.division ?? t.name}</option>
                    ))}
                  </optgroup>
                ),
              )}
            </PagePick>
          )
        }
        add={
          !tour
            ? { label: 'New tournament', onClick: () => setCreating(true) }
            : view === 'schedule'
              ? { label: 'Add a game', onClick: () => saveTour({ ...tour, games: [...(tour.games ?? []), newGame(tour)] }), disabled: tour.teams.length < 2 }
              : { label: 'Add a team', onClick: addTeam, disabled: tour.teams.length >= MAX_TEAMS }
        }
      />

      {!tour ? (
        <div className="empty">
          <p>No tournaments yet.</p>
          <p className="muted">Make one for each event, then add the teams from pbleagues.com. Scout uses these rosters during the tournament.</p>
          <button className="btn primary big" onClick={() => setCreating(true)}>+ Tournament</button>
        </div>
      ) : (
        <>
          {view !== 'schedule' && tour.teams.length > 0 && (
            <PagePick filter label="Which teams" text={shown ? `${shown.name} (${shown.teamIds.length})` : `All teams (${tour.teams.length})`} value={shown?.id ?? 'all'} onChange={setFilter}>
              <option value="all">All teams ({tour.teams.length})</option>
              {brackets.map((b) => (
                <option key={b.id} value={b.id}>{b.name} ({b.teamIds.length})</option>
              ))}
            </PagePick>
          )}

          {view === 'schedule' && tour.teams.length > 0 ? (
            <ScheduleEditor tour={tour} onTour={saveTour} onPaste={() => setPastingGames(true)} />
          ) : tour.teams.length === 0 ? (
            <div className="empty">
              <p>No teams yet.</p>
              <p className="muted">Paste a team's roster page from pbleagues.com, or add a team and type it in. Up to {MAX_TEAMS} teams.</p>
              <div className="row gap" style={{ justifyContent: 'center' }}>
                <button className="btn primary big" onClick={() => setFromLib(true)}>Add teams from Library</button>
                <button className="btn big" onClick={() => setPasting(true)}>Paste from PBLeagues</button>
                <button className="btn big" onClick={addTeam}>+ Team</button>
              </div>
            </div>
          ) : view === 'list' ? (
            <div className="ro-split">
              <div className="ro-teams">
                {teams.map((t) => (
                  <button key={t.id} className={'ro-team' + (team?.id === t.id ? ' sel' : '')} onClick={() => setTeamId(t.id)}>
                    <TeamBadge name={t.name} />
                    <span className="ro-team-text">
                      <span className="ro-team-name">{t.name || 'New team'}</span>
                      {t.ours ? <span className="ro-ours">Our team</span> : bracketsOf(t).length ? <span className="muted small">{bracketsOf(t).map((b) => b.name).join(' · ')}</span> : null}
                    </span>
                    <span className={'small ' + (t.players.length ? 'muted' : 'ro-needs')}>{t.players.length ? `${t.players.length} players` : either.includes(t.name) ? 'which one?' : 'needs roster'}</span>
                  </button>
                ))}
                {teams.length === 0 && <p className="muted pad">No teams in this bracket yet. Add some in the Dodgy menu, under Brackets.</p>}
              </div>
              <div className="ro-right">{panel}</div>
            </div>
          ) : (
            <>
              <div className="ro-grid">
                {teams.map((t) => (
                  <button
                    key={t.id}
                    className={'ro-tile' + (t.players.length ? '' : ' empty-tile') + (tileOpen && team?.id === t.id ? ' sel' : '')}
                    onClick={() => (setTeamId(t.id), setTileOpen(true))}
                  >
                    <TeamBadge name={t.name} size={46} />
                    <span className="ro-team-name">{t.name || 'New team'}</span>
                    {t.ours ? <span className="ro-ours">Our team</span> : <span className={'small ' + (t.players.length ? 'muted' : 'ro-needs')}>{t.players.length ? `${t.players.length} players` : either.includes(t.name) ? 'which one?' : 'tap to add'}</span>}
                    {bracketsOf(t).length > 0 && <span className="ro-tags">{bracketsOf(t).map((b) => <span key={b.id} className="ro-tag">{b.name}</span>)}</span>}
                  </button>
                ))}
              </div>
              {tileOpen && panel && <div className="ro-drawer">{panel}</div>}
            </>
          )}
        </>
      )}

      {creating && (
        <NewTournament
          tours={tours}
          layouts={layouts}
          onClose={() => setCreating(false)}
          onCreate={(t) => {
            void saveTournament(t);
            setTours([t, ...tours]);
            setTourId(t.id);
            setTeamId(null);
            setFilter('all');
            setCreating(false);
            closeDodgyMenu();
          }}
        />
      )}

      {fromLib && tour && (
        <LibrarySheet
          tour={tour}
          tours={tours}
          onClose={() => setFromLib(false)}
          onAdd={(add) => {
            const next = withTeams(tour, add);
            const n = next.teams.length - tour.teams.length;
            saveTour(next);
            setFromLib(false);
            closeDodgyMenu();
            setFilter('all');
            flash(n ? `${n} team${n === 1 ? '' : 's'} added from the Library` : 'Those teams are already here');
          }}
        />
      )}

      {pastingGames && tour && (
        <SchedulePasteSheet
          tour={tour}
          onClose={() => setPastingGames(false)}
          onDone={(next, msg) => {
            saveTour(next);
            setPastingGames(false);
            closeDodgyMenu();
            flash(msg);
          }}
        />
      )}

      {pasting && tour && (
        <PasteSheet
          tour={tour}
          onClose={() => setPasting(false)}
          onDone={(next, t, msg) => {
            saveTour(next);
            setPasting(false);
            closeDodgyMenu();
            setFilter('all');
            setTeamId(t);
            if (view === 'tiles') setTileOpen(true);
            flash(msg);
          }}
        />
      )}

      {bracketsOpen && tour && <BracketsSheet tour={tour} onChange={(b) => saveTour({ ...tour, brackets: b })} onClose={() => setBracketsOpen(false)} />}

      {editPlayer && team && team.players.find((p) => p.id === editPlayer) && (
        <PlayerSheet
          player={team.players.find((p) => p.id === editPlayer)!}
          onChange={(p) => setTeam({ ...team, players: team.players.map((x) => (x.id === p.id ? p : x)) })}
          onDelete={() => {
            setDelPlayer(editPlayer);
            setEditPlayer(null);
          }}
          onClose={() => setEditPlayer(null)}
        />
      )}
      {delPlayer && team && (
        <Confirm
          title={`Delete ${team.players.find((p) => p.id === delPlayer)?.name || 'this player'}?`}
          message={`They come off the ${team.name} roster in this tournament. Their notes stay saved.`}
          okLabel="Delete"
          danger
          onOk={() => {
            setTeam({ ...team, players: team.players.filter((x) => x.id !== delPlayer) });
            setDelPlayer(null);
          }}
          onClose={() => setDelPlayer(null)}
        />
      )}

      {toDelete && tour && (
        <Confirm
          title="Delete team?"
          message={`Remove “${toDelete.name || 'this team'}” and its roster from ${tour.name}?`}
          okLabel="Delete"
          danger
          onOk={() => {
            saveTour({
              ...tour,
              teams: tour.teams.filter((x) => x.id !== toDelete.id),
              brackets: brackets.map((b) => ({ ...b, teamIds: b.teamIds.filter((id) => id !== toDelete.id) })),
            });
            setToDelete(null);
            setTeamId(null);
            setTileOpen(false);
          }}
          onClose={() => setToDelete(null)}
        />
      )}
      <Toast text={toast} />
    </div>
  );
}

// ---------------------------------------------------------------------------

/** Tournaments grouped by event (divisions of one event together), newest first. */
function groupByEvent(tours: Tournament[]): Array<[string, Tournament[]]> {
  const m = new Map<string, Tournament[]>();
  for (const t of tours) {
    const key = t.event ?? t.name;
    m.set(key, [...(m.get(key) ?? []), t]);
  }
  // Pro first in each event; the other divisions are kept for later (restructure plan).
  return [...m.entries()].map(([k, list]) => [k, [...list].sort((a, b) => Number(isPro(b)) - Number(isPro(a)))] as [string, Tournament[]]);
}

interface TeamGame {
  round: string;
  opponent: string;
  us: number;
  them: number;
  result: 'win' | 'loss' | 'tie';
}

/** One team's games, from its own side. */
function gamesOf(tour: Tournament, teamId: string): TeamGame[] {
  const name = (id: string) => tour.teams.find((t) => t.id === id)?.name ?? 'Unknown team';
  return playedGames(tour.games)
    .filter((g) => g.a === teamId || g.b === teamId)
    .map((g) => {
      const mine = g.a === teamId;
      const us = mine ? g.sa : g.sb;
      const them = mine ? g.sb : g.sa;
      return { round: g.round, opponent: name(mine ? g.b : g.a), us, them, result: us > them ? 'win' : us < them ? 'loss' : 'tie' };
    });
}

function record(games: TeamGame[]): string {
  const n = (r: TeamGame['result']) => games.filter((g) => g.result === r).length;
  const t = n('tie');
  return `${n('win')}-${n('loss')}${t ? '-' + t : ''}`;
}

function RosterPanel({
  team,
  brackets,
  games,
  cards,
  library,
  onTeam,
  onOurs,
  onDelete,
  onEditPlayer,
  onPage,
  onClose,
}: {
  team: Team;
  brackets: Bracket[];
  games: TeamGame[];
  cards: boolean;
  library: LibraryTeam[];
  onTeam: (t: Team) => void;
  onOurs: () => void;
  onDelete: () => void;
  onEditPlayer: (id: string) => void;
  onPage?: () => void;
  onClose?: () => void;
}) {
  const setPlayer = (p: Player) => onTeam({ ...team, players: team.players.map((x) => (x.id === p.id ? p : x)) });
  const addPlayer = () => {
    const p: Player = { id: newId(), number: '', name: '' };
    onTeam({ ...team, players: [...team.players, p] });
    if (cards) onEditPlayer(p.id);
  };
  return (
    <div className={'ro-panel' + (cards ? ' cards' : '')}>
      <div className="ro-panel-head">
        <TeamBadge name={team.name} size={60} />
        <div className="ro-panel-names">
          <input className="ro-name-in" value={team.name} placeholder="Team name" onChange={(e) => onTeam({ ...team, name: e.target.value })} autoFocus={!team.name} />
          <div className="row gap-s wrap">
            <input className="ro-home-in" value={team.home ?? ''} placeholder="Home town" onChange={(e) => onTeam({ ...team, home: e.target.value })} />
            {brackets.map((b) => (
              <span key={b.id} className="ro-tag">{b.name}</span>
            ))}
          </div>
        </div>
        {onClose && (
          <button className="btn ro-x" onClick={onClose} aria-label="Close"><Ic n="cross" /></button>
        )}
        <div className="pg-links">
          <button onClick={addPlayer}>+ Player</button>
          {onPage && <button onClick={onPage}>Team page</button>}
          <button onClick={onOurs} aria-pressed={!!team.ours}>{team.ours ? <><Ic n="starOn" /> Ours</> : <><Ic n="star" /> Ours</>}</button>
          <button className="danger-text" onClick={onDelete}>Delete</button>
        </div>
      </div>

      {needsLink(team) && <WhichTeam team={team} library={library} onTeam={onTeam} />}
      <div className="ro-sec">Players ({team.players.length})</div>
      {cards ? (
        <div className="ro-cards">
          {team.players.map((p) => (
            <button key={p.id} className="ro-card" onClick={() => onEditPlayer(p.id)}>
              <Avatar p={p} size={58} />
              <span className="ro-card-name">{p.name || 'New player'}</span>
              <span className="ro-card-sub">{[p.number ? '#' + p.number : '# —', p.position].filter(Boolean).join(' · ')}</span>
            </button>
          ))}
          <button className="ro-card add" onClick={addPlayer}>
            <span className="ro-plus">{LINE_ICON.plus}</span>
            <span className="small">Add player</span>
          </button>
        </div>
      ) : (
        <div className="ro-rows">
          {team.players.map((p) => (
            <PlayerRow key={p.id} p={p} onChange={setPlayer} onMore={() => onEditPlayer(p.id)} />
          ))}
          {team.players.length === 0 && <p className="muted small">No players yet. Tap + Player, or use Paste list in the Dodgy menu.</p>}
        </div>
      )}

      {games.length > 0 && (
        <>
          <div className="ro-sec">Scores ({record(games)})</div>
          <div className="ro-games">
            {games.map((g, i) => (
              <div key={i} className={'ro-game ' + g.result}>
                <span className="ro-game-round">{g.round}</span>
                <span className="ro-game-opp">vs {g.opponent}</span>
                <span className="ro-game-score">
                  <b>{g.result === 'win' ? 'W' : g.result === 'loss' ? 'L' : 'T'}</b> {g.us}–{g.them}
                </span>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="ro-people">
        <People title="Coaches" names={team.coaches ?? []} onChange={(coaches) => onTeam({ ...team, coaches })} />
        <People title="Staff" names={team.staff ?? []} onChange={(staff) => onTeam({ ...team, staff })} />
      </div>
    </div>
  );
}

/** A team with no roster yet, and its name is in the Library: whose roster it gets. With two of that name it's never guessed. */
function WhichTeam({ team, library, onTeam }: { team: Team; library: LibraryTeam[]; onTeam: (t: Team) => void }) {
  const found = teamsNamed(team.name, library);
  if (!found.length) return null;
  const link = (t: LibraryTeam) => {
    const next = { ...fromLibrary(t), id: team.id, ours: team.ours };
    // Its notes were kept by its name until now.
    void moveTeamFile(teamKey(team), teamKey(next));
    onTeam(next);
  };
  return (
    <>
      <div className="ro-sec">{found.length > 1 ? 'Which one is it?' : 'In the Library'}</div>
      <div className="row gap wrap">
        {found.map((t) => (
          <button key={t.id} className="btn" onClick={() => link(t)}>
            {DIVISIONS.find((d) => d.id === divisionOf(t))?.short ?? divisionOf(t)} <span className="muted small">{t.players.length ? `${t.players.length} players` : 'no roster yet'}</span>
          </button>
        ))}
      </div>
    </>
  );
}

function PlayerRow({ p, onChange, onMore }: { p: Player; onChange: (p: Player) => void; onMore: () => void }) {
  return (
    <div className="ro-row">
      <PhotoButton p={p} size={44} onPhoto={(photo) => onChange({ ...p, photo })} />
      <input className="ro-num" inputMode="numeric" value={p.number} placeholder="#" onChange={(e) => onChange({ ...p, number: e.target.value })} aria-label="Number" />
      <input className="ro-pname" value={p.name} placeholder="Player name" onChange={(e) => onChange({ ...p, name: e.target.value })} autoFocus={!p.name} />
      <PositionPicker value={p.position} onChange={(position) => onChange({ ...p, position })} />
      <button className={'btn ro-more' + (p.notes ? ' has-note' : '')} onClick={onMore} aria-label="Notes, photo and more" title={p.notes || 'Notes, photo, delete'}>
        <Ic n="dots" />
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------

function PasteSheet({ tour, onDone, onClose }: { tour: Tournament; onDone: (t: Tournament, teamId: string, msg: string) => void; onClose: () => void }) {
  const [text, setText] = useState('');
  const [name, setName] = useState('');
  const [skip, setSkip] = useState<Set<string>>(new Set());
  const parsed = useMemo(() => parsePbLeagues(text), [text]);
  useEffect(() => {
    setName(parsed.team);
    setSkip(new Set());
  }, [parsed.team, text]);

  const people: Array<{ key: string; name: string; role: 'Player' | 'Coach' | 'Staff' }> = [
    ...parsed.players.map((p, i) => ({ key: 'p' + i, name: (p.number ? '#' + p.number + ' ' : '') + p.name, role: 'Player' as const })),
    ...parsed.coaches.map((n, i) => ({ key: 'c' + i, name: n, role: 'Coach' as const })),
    ...parsed.staff.map((n, i) => ({ key: 's' + i, name: n, role: 'Staff' as const })),
  ];
  const kept = people.filter((p) => !skip.has(p.key)).length;
  const existing = tour.teams.find((t) => name.trim() && norm(t.name) === norm(name));
  const full = !existing && tour.teams.length >= MAX_TEAMS;

  const save = () => {
    const players = parsed.players.filter((_, i) => !skip.has('p' + i));
    const coaches = parsed.coaches.filter((_, i) => !skip.has('c' + i));
    const staff = parsed.staff.filter((_, i) => !skip.has('s' + i));
    if (existing) {
      // Same team pasted again: add anyone new, keep everything already typed in (numbers, photos, notes).
      const have = new Set(existing.players.map((p) => norm(p.name)));
      const add = players.filter((p) => !have.has(norm(p.name))).map((p) => ({ id: newId(), ...p }));
      const merge = (a: string[] = [], b: string[]) => [...a, ...b.filter((n) => !a.some((x) => norm(x) === norm(n)))];
      const t: Team = { ...existing, home: existing.home || parsed.home || undefined, players: [...existing.players, ...add], coaches: merge(existing.coaches, coaches), staff: merge(existing.staff, staff) };
      onDone({ ...tour, teams: tour.teams.map((x) => (x.id === t.id ? t : x)) }, t.id, `${t.name}: ${add.length} new player${add.length === 1 ? '' : 's'} added`);
      return;
    }
    const t: Team = {
      id: newId(),
      name: name.trim() || 'New team',
      home: parsed.home || undefined,
      players: players.map((p) => ({ id: newId(), ...p })),
      coaches,
      staff,
      ours: tour.teams.length === 0 || /seattle uprising/i.test(name),
    };
    onDone({ ...tour, teams: [...tour.teams.map((x) => (t.ours ? { ...x, ours: false } : x)), t] }, t.id, `${t.name} added with ${t.players.length} players`);
  };

  return (
    <Sheet title="Add a team from PBLeagues" onClose={onClose}>
      <div className="ro-paste">
        <div>
          <ol className="ro-steps">
            <li>Open the team's roster for this event on pbleagues.com</li>
            <li>Select all, then Copy</li>
            <li>Paste it here. Dodgy picks out the names.</li>
          </ol>
          <textarea className="text-input ro-paste-box" value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste here (a plain list like “12 John Smith”, one per line, works too)" />
        </div>
        <div className="ro-found">
          <label className="field-label">Team name</label>
          <input className="text-input" value={name} placeholder="Team name" onChange={(e) => setName(e.target.value)} />
          <p className="muted small">
            {people.length
              ? `Found ${parsed.players.length} players · ${parsed.coaches.length} coaches · ${parsed.staff.length} staff. Tap anyone to leave them out.`
              : 'Names show up here after you paste.'}
            {existing ? ` ${existing.name} is already here: new names are added, nothing is erased.` : ''}
          </p>
          <div className="ro-found-list">
            {people.map((p) => (
              <button
                key={p.key}
                className={'ro-found-row' + (skip.has(p.key) ? ' off' : '')}
                onClick={() => setSkip((s) => {
                  const n = new Set(s);
                  if (n.has(p.key)) n.delete(p.key);
                  else n.add(p.key);
                  return n;
                })}
              >
                <span className="ro-check">{skip.has(p.key) ? '' : <Ic n="check" />}</span>
                <span className="ro-found-name">{p.name}</span>
                <span className={'ro-chip small-chip' + (p.role !== 'Player' ? ' on' : '')}>{p.role}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
      {full && <p className="error">This tournament already has {MAX_TEAMS} teams.</p>}
      <div className="sheet-actions">
        <button className="btn" onClick={() => setText('')} disabled={!text}>Clear</button>
        <button className="btn primary" onClick={save} disabled={!kept || full || !name.trim()}>
          {existing ? `Update ${existing.name}` : `Add ${name.trim() || 'team'}`} ({kept})
        </button>
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------

const SUNDAY_NAMES = ['Round of 16', 'Quarterfinals', 'Semifinals', 'Finals'];

/** A page in the Dodgy menu: each bracket folds, one open at a time, with its teams inside. */
function BracketsSheet({ tour, onChange, onClose }: { tour: Tournament; onChange: (b: Bracket[]) => void; onClose: () => void }) {
  const list = tour.brackets ?? [];
  const prelims = list.filter((b) => b.kind === 'prelim');
  const sunday = list.filter((b) => b.kind === 'sunday');
  const [open, setOpen] = useState<string | null>(prelims[0]?.id ?? null);
  /** What the open bracket is doing: picking teams, or getting a new name. */
  const [doing, setDoing] = useState<'add' | 'rename' | null>(null);
  const show = (id: string | null) => {
    setOpen(id);
    setDoing(null);
  };
  const set = (b: Bracket) => onChange(list.map((x) => (x.id === b.id ? b : x)));

  const add = (kind: Bracket['kind']) => {
    const name =
      kind === 'prelim'
        ? 'Bracket ' + String.fromCharCode(65 + prelims.length)
        : SUNDAY_NAMES.find((n) => !sunday.some((b) => b.name === n)) ?? `Sunday round ${sunday.length + 1}`;
    const id = newId();
    onChange([...list, { id, name, kind, teamIds: [] }]);
    setOpen(id);
    setDoing('add');
  };

  // A team plays in one prelim bracket, so putting it in this one takes it out of the other.
  const put = (b: Bracket, teamId: string) =>
    onChange(
      list.map((x) => {
        if (x.id === b.id) return { ...x, teamIds: [...x.teamIds, teamId] };
        if (b.kind === 'prelim' && x.kind === 'prelim') return { ...x, teamIds: x.teamIds.filter((t) => t !== teamId) };
        return x;
      }),
    );

  const bracket = (b: Bracket) => (
    <div key={b.id}>
      <button className="fm-fold" onClick={() => show(open === b.id ? null : b.id)} aria-expanded={open === b.id}>
        <b>
          {b.name} <small>{b.teamIds.length === 1 ? '1 team' : `${b.teamIds.length} teams`}</small>
        </b>
        <span className={open === b.id ? 'up' : ''}>{LINE_ICON.down}</span>
      </button>
      {open === b.id && (
        <div className="ro-bopen">
          {doing === 'rename' && <input className="text-input" value={b.name} autoFocus onChange={(e) => set({ ...b, name: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && setDoing(null)} aria-label="Bracket name" />}
          {tour.teams
            .filter((t) => b.teamIds.includes(t.id))
            .map((t) => (
              <div key={t.id} className="ro-brow">
                <span>{t.name || 'New team'}</span>
                <button onClick={() => set({ ...b, teamIds: b.teamIds.filter((x) => x !== t.id) })} aria-label={`Take ${t.name || 'New team'} out of ${b.name}`}>{LINE_ICON.cross}</button>
              </div>
            ))}
          {doing === 'add' && (
            <div className="ro-bteams">
              {tour.teams
                .filter((t) => !b.teamIds.includes(t.id))
                .map((t) => {
                  const other = b.kind === 'prelim' ? prelims.find((x) => x.teamIds.includes(t.id)) : undefined;
                  return (
                    <button key={t.id} className={'ro-chip' + (other ? ' dim' : '')} onClick={() => put(b, t.id)}>
                      {t.name || 'New team'}
                      {other ? ` (${other.name.replace(/^Bracket /, '')})` : ''}
                    </button>
                  );
                })}
            </div>
          )}
          <div className="pg-links">
            <button onClick={() => setDoing(doing === 'add' ? null : 'add')}>{doing === 'add' ? 'Done' : '+ Add teams'}</button>
            <button onClick={() => setDoing(doing === 'rename' ? null : 'rename')}>{doing === 'rename' ? 'Done' : 'Rename'}</button>
            <button className="danger-text" onClick={() => onChange(list.filter((x) => x.id !== b.id))}>Delete</button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <Sheet title="Brackets" onClose={onClose} action={<button className="fm-link" onClick={() => add('prelim')}>+ Bracket</button>}>
      {tour.teams.length === 0 && <p className="muted">Add teams first, then put them into brackets here.</p>}
      {prelims.map(bracket)}
      <div className="sheet-head ro-bfinals">
        <h3>Finals</h3>
        <button className="fm-link" onClick={() => add('sunday')}>+ Round</button>
      </div>
      {sunday.map(bracket)}
    </Sheet>
  );
}

// ---------------------------------------------------------------------------

function NewTournament({ tours, layouts, onCreate, onClose }: { tours: Tournament[]; layouts: LayoutSummary[]; onCreate: (t: Tournament) => void; onClose: () => void }) {
  const [name, setName] = useState('');
  const [division, setDivision] = useState('Pro X-Ball');
  const [layoutId, setLayoutId] = useState((defaultIn(layouts) ?? layouts[0])?.id ?? '');
  const [copyFrom, setCopyFrom] = useState('');
  return (
    <Sheet title="New tournament" onClose={onClose}>
      <label className="field-label">Tournament name</label>
      <input className="text-input" value={name} placeholder="e.g. World Cup 2026" onChange={(e) => setName(e.target.value)} autoFocus />
      <label className="field-label">Division</label>
      <input className="text-input" value={division} onChange={(e) => setDivision(e.target.value)} />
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
            <option value="">Nothing (add them fresh)</option>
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
              division: division.trim() || undefined,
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

/** Add teams from the Library: all of this division, the same teams as the last tournament, or one at a time. */
function LibrarySheet({ tour, tours, onAdd, onClose }: { tour: Tournament; tours: Tournament[]; onAdd: (teams: Team[]) => void; onClose: () => void }) {
  const [lib, setLib] = useState<LibraryTeam[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  useEffect(() => {
    void loadTeams().then(setLib);
  }, []);
  const have = new Set(tour.teams.map((t) => norm(t.name)));
  const div = isPro(tour) ? PRO : tour.division;
  const mine = (lib ?? []).filter((t) => divisionOf(t) === div && !have.has(t.key));
  // The last tournament of the same kind that has teams (newest first), not this one.
  const prev = tours
    .filter((t) => t.id !== tour.id && t.teams.length > 0 && isPro(t) === isPro(tour))
    .sort((a, b) => b.createdAt - a.createdAt)[0];
  const sameAsPrev = (): Team[] => {
    if (!prev) return [];
    // Newest roster from the Library when the team is there; otherwise the last tournament's copy.
    return prev.teams
      .filter((t) => t.name.trim() && !have.has(norm(t.name)))
      .map((t) => {
        const l = lib?.find((x) => x.id === t.lib) ?? lib?.find((x) => x.key === norm(t.name) && divisionOf(x) === div);
        return l ? fromLibrary(l) : { ...t, id: newId(), players: t.players.map((p) => ({ ...p })) };
      });
  };
  const toggle = (id: string) => setPicked((p) => {
    const n = new Set(p);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });
  return (
    <Sheet title="Add teams from the Library" onClose={onClose}>
      {!lib ? (
        <p className="muted">Loading…</p>
      ) : (
        <>
          <div className="row gap wrap">
            <button className="btn primary" disabled={!mine.length} onClick={() => onAdd(mine.map(fromLibrary))}>
              Add all ({mine.length})
            </button>
            <button className="btn" disabled={!prev} onClick={() => onAdd(sameAsPrev())}>
              {prev ? `Same as ${prev.name} (${prev.teams.length})` : 'Same as previous tournament'}
            </button>
          </div>
          <p className="muted small">Or tap teams to pick them. Rosters come from the Library, newest first.</p>
          {mine.length === 0 && <p className="muted">Every {div === PRO ? 'Pro ' : ''}team in the Library is already in this tournament.</p>}
          <div className="lib-pick">
            {mine.map((t) => (
              <button key={t.id} className={'btn seg' + (picked.has(t.id) ? ' on' : '')} onClick={() => toggle(t.id)}>
                {picked.has(t.id) ? <><Ic n="check" /> </> : ''}
                {t.name} <span className="muted small">{t.players.length ? `${t.players.length} players` : 'no roster yet'}</span>
              </button>
            ))}
          </div>
          <div className="sheet-actions">
            <button className="btn" onClick={onClose}>Cancel</button>
            <button className="btn primary" disabled={!picked.size} onClick={() => onAdd(mine.filter((t) => picked.has(t.id)).map(fromLibrary))}>
              Add {picked.size || ''} picked
            </button>
          </div>
        </>
      )}
    </Sheet>
  );
}
