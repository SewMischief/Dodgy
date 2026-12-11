import { useEffect, useMemo, useRef, useState } from 'react';
import PageTools from '../components/PageTools';
import HomeButton from '../components/HomeButton';
import { Confirm, Sheet, Toast } from '../components/Sheet';
import { listLayouts, newId, type LayoutSummary } from '../lib/store';
import { loadTournaments, saveTournament } from './store';
import { parsePbLeagues } from './pbleagues';
import { POSITIONS, playedGames, type Bracket, type Player, type Team, type Tournament } from './types';
import './track.css';
import './rosters.css';
import { ScheduleEditor, SchedulePasteSheet, newGame } from './ScheduleView';
import { Avatar, TeamBadge, norm } from './badges';

/**
 * Build › Rosters. Coaches set up every team before the tournament (divisions can have any number of teams), so nobody
 * has to come back here mid-event. Track uses the same rosters (same tournament data).
 */

const MAX_TEAMS = 128;
const K_TOUR = 'dodgy:rosters:tour';
const K_VIEW = 'dodgy:rosters:view';

type View = 'list' | 'tiles' | 'schedule';

/** Shrinks a picked photo so 24 rosters still fit easily on the iPad. */
function readPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = 192;
      const c = document.createElement('canvas');
      c.width = s;
      c.height = s;
      const ctx = c.getContext('2d');
      if (!ctx) return reject(new Error('no canvas'));
      // Square crop from the middle (a bit high, where faces usually are).
      const side = Math.min(img.width, img.height);
      const sx = (img.width - side) / 2;
      const sy = Math.max(0, (img.height - side) * 0.3);
      ctx.drawImage(img, sx, sy, side, side, 0, 0, s, s);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => reject(new Error('Could not open that picture.'));
    img.src = url;
  });
}

function PhotoButton({ p, size, onPhoto }: { p: Player; size: number; onPhoto: (url: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <button className="ro-photo" onClick={() => ref.current?.click()} aria-label={`Photo of ${p.name || 'player'}`}>
      <Avatar p={p} size={size} />
      <span className="ro-cam" aria-hidden="true">📷</span>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onPhoto(await readPhoto(f));
        }}
      />
    </button>
  );
}

// ---------------------------------------------------------------------------

export default function RostersScreen({ onBack }: { onBack: () => void }) {
  const [tours, setTours] = useState<Tournament[] | null>(null);
  const [tourId, setTourId] = useState<string | null>(() => localStorage.getItem(K_TOUR));
  const [view, setView] = useState<View>(() => { const v = localStorage.getItem(K_VIEW); return v === 'tiles' || v === 'schedule' ? v : 'list'; });
  const [pastingGames, setPastingGames] = useState(false);
  const [filter, setFilter] = useState<string>('all');
  const [teamId, setTeamId] = useState<string | null>(null);
  const [tileOpen, setTileOpen] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [bracketsOpen, setBracketsOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [toDelete, setToDelete] = useState<Team | null>(null);
  const [editPlayer, setEditPlayer] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [layouts, setLayouts] = useState<LayoutSummary[]>([]);

  useEffect(() => {
    void loadTournaments().then(setTours);
    void listLayouts().then(setLayouts);
  }, []);
  useEffect(() => localStorage.setItem(K_VIEW, view), [view]);

  const tour = tours?.find((t) => t.id === tourId) ?? tours?.[0] ?? null;
  useEffect(() => {
    if (tour) localStorage.setItem(K_TOUR, tour.id);
  }, [tour?.id]);

  const flash = (t: string) => {
    setToast(t);
    window.setTimeout(() => setToast(null), 2600);
  };

  const saveTour = (next: Tournament) => {
    const t = { ...next, updatedAt: Date.now() };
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

  if (!tours) return <div className="loading">Loading…</div>;

  const team = tour?.teams.find((t) => t.id === teamId) ?? (view === 'list' ? teams[0] : undefined);
  const bracketsOf = (t: Team) => brackets.filter((b) => b.teamIds.includes(t.id));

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
      onTeam={setTeam}
      onOurs={() => setTeams(tour.teams.map((x) => ({ ...x, ours: x.id === team.id ? !team.ours : false })))}
      onDelete={() => setToDelete(team)}
      onEditPlayer={setEditPlayer}
      onClose={view === 'tiles' ? () => setTileOpen(false) : undefined}
    />
  );

  return (
    <div className="ro-page">
      <header className="ro-head">
        <HomeButton />
        <button className="btn" onClick={onBack}>‹ Build</button>
        <div className="ro-title">
          <span className="muted small">Build › Rosters</span>
          {tour ? (
            <h1>
              {tour.name}
              {tour.division ? <span className="ro-div"> · {tour.division}</span> : null}
            </h1>
          ) : (
            <h1>Rosters</h1>
          )}
        </div>
        <span className="spacer" />
        {tours.length > 0 && (
          <select className="ro-tour-pick" value={tour?.id ?? ''} onChange={(e) => (setTourId(e.target.value), setTeamId(null), setFilter('all'))} aria-label="Tournament">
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
          </select>
        )}
        <button className="btn" onClick={() => setCreating(true)}>+ Tournament</button>
        <PageTools page="track" />
      </header>

      {!tour ? (
        <div className="empty">
          <p>No tournaments yet.</p>
          <p className="muted">Make one for each event, then add the teams from pbleagues.com. Track uses these rosters during the tournament.</p>
          <button className="btn primary big" onClick={() => setCreating(true)}>+ Tournament</button>
        </div>
      ) : (
        <>
          <div className="ro-bar">
            <div className="ro-seg" role="group" aria-label="View">
              <button className={'btn seg' + (view === 'list' ? ' on' : '')} onClick={() => setView('list')}>☰ List</button>
              <button className={'btn seg' + (view === 'tiles' ? ' on' : '')} onClick={() => (setView('tiles'), setTileOpen(false))}>▦ Tiles</button>
              <button className={'btn seg' + (view === 'schedule' ? ' on' : '')} onClick={() => setView('schedule')}>📅 Schedule</button>
            </div>
            {view !== 'schedule' && <div className="ro-filters">
              <button className={'ro-chip' + (filter === 'all' ? ' on' : '')} onClick={() => setFilter('all')}>
                All teams ({tour.teams.length})
              </button>
              {brackets.map((b) => (
                <button key={b.id} className={'ro-chip' + (filter === b.id ? ' on' : '') + (b.kind === 'sunday' ? ' sunday' : '')} onClick={() => setFilter(b.id)}>
                  {b.kind === 'sunday' ? '🏆 ' : ''}
                  {b.name} ({b.teamIds.length})
                </button>
              ))}
            </div>}
            <span className="spacer" />
            {view === 'schedule' ? (
              <>
                <button className="btn" onClick={() => setPastingGames(true)} disabled={!tour.teams.length}>📋 Paste schedule from PBLeagues</button>
                <button className="btn" onClick={() => setBracketsOpen(true)}>Brackets</button>
                <button className="btn blue" onClick={() => saveTour({ ...tour, games: [...(tour.games ?? []), newGame(tour)] })} disabled={tour.teams.length < 2}>+ Game</button>
              </>
            ) : (
              <>
                <button className="btn" onClick={() => setPasting(true)}>📋 Paste from PBLeagues</button>
                <button className="btn" onClick={() => setBracketsOpen(true)}>Brackets</button>
                <button className="btn blue" onClick={addTeam} disabled={tour.teams.length >= MAX_TEAMS}>+ Team</button>
              </>
            )}
          </div>

          {view === 'schedule' && tour.teams.length > 0 ? (
            <ScheduleEditor tour={tour} onTour={saveTour} onPaste={() => setPastingGames(true)} />
          ) : tour.teams.length === 0 ? (
            <div className="empty">
              <p>No teams yet.</p>
              <p className="muted">Paste a team's roster page from pbleagues.com, or add a team and type it in. Up to {MAX_TEAMS} teams.</p>
              <div className="row gap" style={{ justifyContent: 'center' }}>
                <button className="btn primary big" onClick={() => setPasting(true)}>📋 Paste from PBLeagues</button>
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
                    <span className={'small ' + (t.players.length ? 'muted' : 'ro-needs')}>{t.players.length ? `${t.players.length} players` : 'needs roster'}</span>
                  </button>
                ))}
                {teams.length === 0 && <p className="muted pad">No teams in this bracket yet. Tap Brackets to add some.</p>}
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
                    {t.ours ? <span className="ro-ours">Our team</span> : <span className={'small ' + (t.players.length ? 'muted' : 'ro-needs')}>{t.players.length ? `${t.players.length} players` : 'tap to add'}</span>}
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
            setTeam({ ...team, players: team.players.filter((x) => x.id !== editPlayer) });
            setEditPlayer(null);
          }}
          onClose={() => setEditPlayer(null)}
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
  return [...m.entries()];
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
  onTeam,
  onOurs,
  onDelete,
  onEditPlayer,
  onClose,
}: {
  team: Team;
  brackets: Bracket[];
  games: TeamGame[];
  cards: boolean;
  onTeam: (t: Team) => void;
  onOurs: () => void;
  onDelete: () => void;
  onEditPlayer: (id: string) => void;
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
        <button className={'btn' + (team.ours ? ' blue' : '')} onClick={onOurs}>{team.ours ? '★ Our team' : '☆ Ours?'}</button>
        <button className="btn blue" onClick={addPlayer}>+ Player</button>
        <button className="btn ghost danger-text" onClick={onDelete}>Delete</button>
        {onClose && (
          <button className="btn ro-x" onClick={onClose} aria-label="Close">✕</button>
        )}
      </div>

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
            <span className="ro-plus">＋</span>
            <span className="small">Add player</span>
          </button>
        </div>
      ) : (
        <div className="ro-rows">
          {team.players.map((p) => (
            <PlayerRow key={p.id} p={p} onChange={setPlayer} onMore={() => onEditPlayer(p.id)} />
          ))}
          {team.players.length === 0 && <p className="muted small">No players yet. Tap + Player, or use Paste from PBLeagues at the top.</p>}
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

function PositionPicker({ value, onChange }: { value?: string; onChange: (v?: string) => void }) {
  return (
    <span className="ro-pos">
      {POSITIONS.map((pos) => (
        <button key={pos} className={'ro-chip' + (value === pos ? ' on' : '')} onClick={() => onChange(value === pos ? undefined : pos)}>
          {pos}
        </button>
      ))}
    </span>
  );
}

function HandPicker({ value, onChange }: { value?: 'L' | 'R'; onChange: (v?: 'L' | 'R') => void }) {
  return (
    <span className="ro-pos" aria-label="Shooting hand">
      {(['L', 'R'] as const).map((h) => (
        <button key={h} className={'ro-chip hand' + (value === h ? ' on' : '')} onClick={() => onChange(value === h ? undefined : h)}>
          {h}
        </button>
      ))}
    </span>
  );
}

function PlayerRow({ p, onChange, onMore }: { p: Player; onChange: (p: Player) => void; onMore: () => void }) {
  return (
    <div className="ro-row">
      <PhotoButton p={p} size={44} onPhoto={(photo) => onChange({ ...p, photo })} />
      <input className="ro-num" inputMode="numeric" value={p.number} placeholder="#" onChange={(e) => onChange({ ...p, number: e.target.value })} aria-label="Number" />
      <input className="ro-pname" value={p.name} placeholder="Player name" onChange={(e) => onChange({ ...p, name: e.target.value })} autoFocus={!p.name} />
      <PositionPicker value={p.position} onChange={(position) => onChange({ ...p, position })} />
      <HandPicker value={p.hand} onChange={(hand) => onChange({ ...p, hand })} />
      <button className={'btn ro-more' + (p.notes ? ' has-note' : '')} onClick={onMore} aria-label="Notes, photo and more" title={p.notes || 'Notes, photo, delete'}>
        {p.notes ? '📝' : '⋯'}
      </button>
    </div>
  );
}

function PlayerSheet({ player: p, onChange, onDelete, onClose }: { player: Player; onChange: (p: Player) => void; onDelete: () => void; onClose: () => void }) {
  return (
    <Sheet title={p.name || 'New player'} onClose={onClose}>
      <div className="row gap">
        <PhotoButton p={p} size={84} onPhoto={(photo) => onChange({ ...p, photo })} />
        <div style={{ flex: 1 }}>
          <label className="field-label">Name</label>
          <input className="text-input" value={p.name} placeholder="Player name" onChange={(e) => onChange({ ...p, name: e.target.value })} autoFocus={!p.name} />
        </div>
        <div style={{ width: 96 }}>
          <label className="field-label">Number</label>
          <input className="text-input" inputMode="numeric" value={p.number} placeholder="#" onChange={(e) => onChange({ ...p, number: e.target.value })} />
        </div>
      </div>
      <label className="field-label">Position</label>
      <PositionPicker value={p.position} onChange={(position) => onChange({ ...p, position })} />
      <label className="field-label">Shooting hand</label>
      <HandPicker value={p.hand} onChange={(hand) => onChange({ ...p, hand })} />
      <label className="field-label">Notes</label>
      <textarea className="text-input" rows={2} value={p.notes ?? ''} onChange={(e) => onChange({ ...p, notes: e.target.value })} />
      <div className="sheet-actions">
        {p.photo && <button className="btn ghost" onClick={() => onChange({ ...p, photo: undefined })}>Remove photo</button>}
        <button className="btn ghost danger-text" onClick={onDelete}>Delete player</button>
        <span className="spacer" />
        <button className="btn primary" onClick={onClose}>Done</button>
      </div>
    </Sheet>
  );
}

function People({ title, names, onChange }: { title: string; names: string[]; onChange: (n: string[]) => void }) {
  const [adding, setAdding] = useState('');
  return (
    <div>
      <div className="ro-sec">{title}</div>
      <div className="ro-names">
        {names.map((n, i) => (
          <span key={n + i} className="ro-name-chip">
            {n}
            <button onClick={() => onChange(names.filter((_, j) => j !== i))} aria-label={`Remove ${n}`}>✕</button>
          </span>
        ))}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (adding.trim()) onChange([...names, adding.trim()]);
            setAdding('');
          }}
        >
          <input className="ro-add-name" value={adding} placeholder={`+ Add ${title === 'Coaches' ? 'coach' : 'staff'}`} onChange={(e) => setAdding(e.target.value)} onBlur={() => {
            if (adding.trim()) onChange([...names, adding.trim()]);
            setAdding('');
          }} />
        </form>
      </div>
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
                <span className="ro-check">{skip.has(p.key) ? '' : '✓'}</span>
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

function BracketsSheet({ tour, onChange, onClose }: { tour: Tournament; onChange: (b: Bracket[]) => void; onClose: () => void }) {
  const list = tour.brackets ?? [];
  const prelims = list.filter((b) => b.kind === 'prelim');
  const sunday = list.filter((b) => b.kind === 'sunday');
  const set = (b: Bracket) => onChange(list.map((x) => (x.id === b.id ? b : x)));

  const add = (kind: Bracket['kind']) => {
    const name =
      kind === 'prelim'
        ? 'Bracket ' + String.fromCharCode(65 + prelims.length)
        : SUNDAY_NAMES.find((n) => !sunday.some((b) => b.name === n)) ?? `Sunday round ${sunday.length + 1}`;
    onChange([...list, { id: newId(), name, kind, teamIds: [] }]);
  };

  const toggle = (b: Bracket, teamId: string) => {
    const on = b.teamIds.includes(teamId);
    // A team plays in one prelim bracket, so picking it here takes it out of the other one.
    onChange(
      list.map((x) => {
        if (x.id === b.id) return { ...x, teamIds: on ? x.teamIds.filter((t) => t !== teamId) : [...x.teamIds, teamId] };
        if (!on && b.kind === 'prelim' && x.kind === 'prelim') return { ...x, teamIds: x.teamIds.filter((t) => t !== teamId) };
        return x;
      }),
    );
  };

  const group = (title: string, hint: string, items: Bracket[], kind: Bracket['kind']) => (
    <div className="ro-bgroup">
      <div className="row gap">
        <div className="spacer">
          <div className="ro-sec">{title}</div>
          <p className="muted small" style={{ margin: 0 }}>{hint}</p>
        </div>
        <button className="btn blue" onClick={() => add(kind)}>+ {kind === 'prelim' ? 'Bracket' : 'Sunday round'}</button>
      </div>
      {items.map((b) => (
        <div key={b.id} className="ro-bcard">
          <div className="row gap">
            <input className="ro-bname" value={b.name} onChange={(e) => set({ ...b, name: e.target.value })} aria-label="Bracket name" />
            <span className="muted small spacer">{b.teamIds.length} teams</span>
            <button className="btn ghost danger-text" onClick={() => onChange(list.filter((x) => x.id !== b.id))}>Delete</button>
          </div>
          <div className="ro-bteams">
            {tour.teams.map((t) => {
              const other = kind === 'prelim' ? prelims.find((x) => x.id !== b.id && x.teamIds.includes(t.id)) : undefined;
              const on = b.teamIds.includes(t.id);
              return (
                <button key={t.id} className={'ro-chip' + (on ? ' on' : '') + (other ? ' dim' : '')} onClick={() => toggle(b, t.id)}>
                  {t.name || 'New team'}
                  {other ? ` (${other.name.replace(/^Bracket /, '')})` : ''}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <Sheet title="Brackets" onClose={onClose}>
      {tour.teams.length === 0 && <p className="muted">Add teams first, then put them into brackets here.</p>}
      {group('Prelims', 'Name each bracket and tap the teams in it. A team can be in one prelim bracket.', prelims, 'prelim')}
      {group('Sunday', 'Playoff rounds. Add the teams that made it as you find out.', sunday, 'sunday')}
      <div className="sheet-actions">
        <button className="btn primary" onClick={onClose}>Done</button>
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------

function NewTournament({ tours, layouts, onCreate, onClose }: { tours: Tournament[]; layouts: LayoutSummary[]; onCreate: (t: Tournament) => void; onClose: () => void }) {
  const [name, setName] = useState('');
  const [division, setDivision] = useState('Pro X-Ball');
  const [layoutId, setLayoutId] = useState(layouts[0]?.id ?? '');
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
