import { useEffect, useMemo, useState } from 'react';
import PageTools from '../components/PageTools';
import { listLayouts, loadLayout, newId, type LayoutSummary } from '../lib/store';
import type { Layout } from '../lib/types';
import { defaultIn } from '../lib/defaultLayout';
import { Confirm, Sheet, Toast } from '../components/Sheet';
import type { Breakout, Match, Player, Side, Team, TeamKey, Tournament, TrackPrefs } from './types';
import { isPlanBreakout } from './store';
import { UPRISING, breakoutTeam, isUprising, sameTeam } from './logic';
import { TeamBadge, TeamLogo } from './badges';
import { deleteMatch, listMatches, loadBreakouts, loadMatch, loadTournaments, saveBreakouts, saveMatch, saveTournament, type MatchSummary } from './store';
import { exportMatch, exportTournament } from './io';
import { matchKey, newPoint } from './logic';
import type { TrackScreen } from './screen';
import HomeButton from '../components/HomeButton';
import FieldThumb from '../sandbox/FieldThumb';
import { GuideButton } from '../components/Guide';
import { byDay, groupCopies, inProgress, playingNext, scheduledMatch, upNext, type MatchGroup } from './matchList';
import type { Game } from './types';

type Tab = 'matches' | 'teams' | 'breakouts';

export default function TournamentScreen({ id, tab: startTab, prefs, go }: { id: string; tab: Tab; prefs: TrackPrefs; go: (s: TrackScreen) => void }) {
  const [tour, setTour] = useState<Tournament | null>(null);
  const [tab, setTab] = useState<Tab>(startTab);
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [layouts, setLayouts] = useState<LayoutSummary[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const phone = document.documentElement.classList.contains('phone');

  const refresh = () => void listMatches(true).then((all) => setMatches(all.filter((m) => m.tournamentId === id)));
  useEffect(() => {
    void loadTournaments(true).then((all) => setTour(all.find((t) => t.id === id) ?? null));
    void listLayouts().then(setLayouts);
    refresh();
  }, [id]);

  const flash = (t: string) => {
    setToast(t);
    window.setTimeout(() => setToast(null), 2600);
  };

  const update = (patch: Partial<Tournament>) => {
    setTour((t) => {
      if (!t) return t;
      const next = { ...t, ...patch, updatedAt: Date.now() };
      void saveTournament(next);
      return next;
    });
  };

  if (!tour) return <div className="loading">Loading…</div>;
  const back: TrackScreen = { name: 'tour', id, tab };

  // A tournament with no layout of its own uses the default one (Goldy, Dec 22), without being attached to it.
  const fallback = tour.layoutId ? undefined : defaultIn(layouts);
  const layoutId = tour.layoutId ?? fallback?.id;

  const layoutPick = (
    <select className="inline-select" value={tour.layoutId ?? ''} onChange={(e) => update({ layoutId: e.target.value || undefined })}>
      <option value="">{fallback ? `Default layout: ${fallback.name}` : 'No layout picked'}</option>
      {layouts.map((l) => (
        <option key={l.id} value={l.id}>Layout: {l.name}</option>
      ))}
    </select>
  );
  const shareRosters = async () => {
    const r = await exportTournament(tour);
    if (r !== 'cancelled') flash('Tournament file ready to send to the other staff');
  };
  const ready = <ReadyCheck tour={tour} prefs={prefs} hasLayout={!!layouts.find((l) => l.id === layoutId)} compact={phone} />;

  return (
    <div className={'home' + (phone ? ' tour-phone' : '')}>
      {phone ? (
        /* Phone (Scout-C): one header row, everything else in the ⋯ sheet. */
        <header className="tour-phone-head">
          <button className="btn icon-sq" onClick={() => go({ name: 'home' })} aria-label="Back">‹</button>
          <div className="spacer tour-phone-title">
            <h1>{tour.name}</h1>
            {layoutPick}
          </div>
          <button className="btn icon-sq" onClick={() => setMenu(true)} aria-label="More">⋯</button>
          <PageTools page="track-tour" noTheme />
        </header>
      ) : (
      <header className="home-head">
        <div className="brand">
          <HomeButton />
          <button className="btn" onClick={() => go({ name: 'home' })}>‹ Back</button>
          <div>
            <h1>{tour.name}</h1>
            {layoutPick}
          </div>
        </div>
        <div className="row gap">
          <button className="btn" onClick={() => void shareRosters()}>
            Share rosters
          </button>
        </div>
        <PageTools page="track-tour" />
      </header>
      )}

      {ready}
      {menu && (
        <Sheet title={tour.name} onClose={() => setMenu(false)}>
          <div className="sheet-list">
            <button className="btn" onClick={() => { setMenu(false); void shareRosters(); }}>Share rosters</button>
            <span className="row gap"><GuideButton /> Guide and notes for this page</span>
          </div>
        </Sheet>
      )}

      <div className={phone ? 'tabs seg-tabs' : 'tabs'}>
        {(['matches', 'teams', 'breakouts'] as Tab[]).map((t) => (
          <button key={t} className={'tab' + (phone ? ' seg-tab' : '') + (tab === t ? ' on' : '')} onClick={() => setTab(t)}>
            {t === 'matches' ? 'Matches' : t === 'teams' ? (phone ? `Teams ${tour.teams.length}` : `Teams (${tour.teams.length})`) : 'Breakouts'}
          </button>
        ))}
      </div>

      {tab === 'matches' && <MatchesTab tour={tour} layoutId={layoutId} matches={matches} prefs={prefs} go={go} back={back} refresh={refresh} flash={flash} phone={phone} />}
      {tab === 'teams' && <TeamsTab tour={tour} onTeams={(teams) => update({ teams })} phone={phone} />}
      {tab === 'breakouts' && <BreakoutsTab tour={tour} layoutId={layoutId} go={go} back={back} phone={phone} />}
      <Toast text={toast} />
    </div>
  );
}

// ---------------------------------------------------------------------------

function MatchesTab({ tour, layoutId, matches, prefs, go, back, refresh, flash, phone }: { tour: Tournament; layoutId?: string; matches: MatchSummary[]; prefs: TrackPrefs; go: (s: TrackScreen) => void; back: TrackScreen; refresh: () => void; flash: (t: string) => void; phone: boolean }) {
  const [creating, setCreating] = useState<{ game?: Game } | null>(null);
  const [toDelete, setToDelete] = useState<MatchSummary | null>(null);
  const [rowMenu, setRowMenu] = useState<MatchGroup | null>(null);
  const teamName = (tid: string) => tour.teams.find((t) => t.id === tid)?.name ?? 'Unknown team';
  const shortName = (tid: string) => shortTeam(teamName(tid));

  // Group copies of the same match from different staff.
  const groups = useMemo(() => groupCopies(matches), [matches]);
  const next = useMemo(() => (phone ? upNext(tour, matches) : undefined), [phone, tour, matches]);

  const share = async (mine: MatchSummary) => {
    const m = await loadMatch(mine.id);
    if (!m) return;
    const r = await exportMatch(m, tour);
    if (r !== 'cancelled') flash('Match file ready to send');
    refresh();
  };
  const open = (mine: MatchSummary) => go({ name: 'match', id: mine.id, back });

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
          message="This removes this device's log of the match. Copies on other devices are not touched."
          okLabel="Delete"
          danger
          onOk={async () => {
            await deleteMatch(toDelete.id);
            setToDelete(null);
            refresh();
          }}
          onClose={() => setToDelete(null)}
        />
      )}
    </>
  );

  if (phone) {
    // Phone (Goldy, Dec 17): the present only. Scouted matches (Game over tapped) stay on the iPad list and in Stats.
    const live = groups.filter(inProgress);
    const nm = next && scheduledMatch(tour, next);
    return (
      <>
        {tour.teams.length < 2 && <p className="muted pad">Add at least two teams first (Teams tab).</p>}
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
            <ul className="match-rows">
              {gs.map((g) => (
                <li key={g.mine.key}>
                  <button className="match-open" onClick={() => open(g.mine)}>
                    <b>
                      <TeamLogo name={teamName(g.mine.teamA)} size={24} /> {shortName(g.mine.teamA)} <span className="score">{g.mine.scoreA}–{g.mine.scoreB}</span> <TeamLogo name={teamName(g.mine.teamB)} size={24} /> {shortName(g.mine.teamB)}
                    </b>
                    <small className="muted">
                      {g.mine.points} point{g.mine.points === 1 ? '' : 's'}{!g.mine.dayOnly && ` · ${new Date(g.mine.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`}
                      {g.copies.length > 1 && ` · ${g.copies.length} staff logs`}
                    </small>
                  </button>
                  <button className="btn ghost row-more" onClick={() => setRowMenu(g)} aria-label="More for this match">⋯</button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {!live.length && <p className="muted pad small">No match being scouted. Scouted matches are on the iPad list and in Stats.</p>}
        <div className="thumb-cta">
          <button className={'btn big' + (next ? '' : ' primary')} onClick={() => setCreating({})} disabled={tour.teams.length < 2}>
            {next ? '+ Other match' : '+ New match'}
          </button>
        </div>
        {sheets}
      </>
    );
  }

  return (
    <>
      <div className="row gap section-head">
        <p className="muted small spacer">Each staff member logs on their own iPad, then taps Share. Import the files on any iPad and Stats combines them.</p>
        <button className="btn primary" onClick={() => setCreating({})} disabled={tour.teams.length < 2}>+ New match</button>
      </div>
      {tour.teams.length < 2 && <p className="muted pad">Add at least two teams first (Teams tab).</p>}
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
              <button className="btn ghost quiet-del" onClick={() => setToDelete(mine)} aria-label="Delete">🗑</button>
            </li>
          );
        })}
      </ul>
      {sheets}
    </>
  );
}

/** "Seattle Uprising" -> "Uprising": the last word of a team's name, or the last two for short last words. */
function shortTeam(name: string): string {
  const w = name.trim().split(/\s+/);
  if (w.length <= 1) return name;
  const last = w[w.length - 1];
  return last.length <= 4 && w.length > 2 ? w.slice(-2).join(' ') : last;
}

function NewMatch({ tour, layoutId, existing, prefs, game, onCreate, onClose }: { tour: Tournament; layoutId?: string; existing: MatchSummary[]; prefs: TrackPrefs; game?: Game; onCreate: (m: Match) => void; onClose: () => void }) {
  const ours = tour.teams.find((t) => t.ours);
  const preset = game && scheduledMatch(tour, game);
  const [a, setA] = useState(preset?.teamA ?? ours?.id ?? tour.teams[0]?.id ?? '');
  const [b, setB] = useState(preset?.teamB ?? tour.teams.find((t) => t.id !== (ours?.id ?? tour.teams[0]?.id))?.id ?? '');
  const [pitA, setPitA] = useState<Side>('left');
  const [label, setLabel] = useState(preset?.label ?? '');
  const [watching, setWatching] = useState<TeamKey | 'both'>('both');
  const key = matchKey(tour.id, a, b, label);
  const dup = existing.some((m) => m.key === key && !m.imported);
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
      {dup && <p className="error">You already have this match. Give it a different name (like Prelim 2).</p>}
      <div className="sheet-actions">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button
          className="btn primary"
          disabled={a === b || !a || !b || dup}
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

function TeamsTab({ tour, onTeams, phone }: { tour: Tournament; onTeams: (t: Team[]) => void; phone: boolean }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [allOpen, setAllOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Team | null>(null);
  const teams = tour.teams;
  // Seattle Uprising is always ours (Goldy, Dec 17: "We know our team"), so nobody marks it.
  const setTeam = (t: Team) => onTeams(teams.map((x) => (x.id === t.id ? { ...t, ours: isUprising(t.name) } : x)));
  const addTeam = () => {
    const t: Team = { id: newId(), name: '', players: [] };
    onTeams([...teams, t]);
    setOpenId(t.id);
    setEditId(t.id);
    setAllOpen(true);
  };

  const editor = (t: Team) => (
    <>
      <input className="name-input" value={t.name} placeholder="Team name" onChange={(e) => setTeam({ ...t, name: e.target.value })} autoFocus={!t.name} />
      <RosterEditor team={t} onChange={setTeam} onDone={() => setEditId(null)} onDelete={() => setToDelete(t)} />
    </>
  );
  const confirm = toDelete && (
    <Confirm
      title="Delete team?"
      message={`Remove “${toDelete.name || 'this team'}” from this tournament?`}
      okLabel="Delete"
      danger
      onOk={() => {
        onTeams(teams.filter((x) => x.id !== toDelete.id));
        setToDelete(null);
        setOpenId(null);
        setEditId(null);
      }}
      onClose={() => setToDelete(null)}
    />
  );

  if (phone) {
    // Phone (Goldy's pick Scout-G): Playing next open on top, All teams folded, a team unfolds its roster in place.
    const next = playingNext(tour).map((n) => ({ ...n, team: teams.find((t) => t.id === n.teamId) })).filter((n) => n.team);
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
        {!editId && (
          <div className="thumb-cta">
            <button className="btn big primary" disabled={teams.length >= 128} onClick={addTeam}>+ Team</button>
          </div>
        )}
        {confirm}
      </>
    );
  }

  return (
    <>
      <div className="row gap section-head">
        <p className="muted small spacer">Type them in from the pbleagues.com rosters.</p>
        <button className="btn primary" disabled={teams.length >= 128} onClick={addTeam}>
          + Team
        </button>
      </div>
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

/** "Red Legion" -> "RL", for the team's square in the phone list. */
/** Read lines like "12 John Smith" or "#12, John Smith" or "John Smith 12". */
export function parseRoster(text: string): Array<Pick<Player, 'number' | 'name'>> {
  const out: Array<Pick<Player, 'number' | 'name'>> = [];
  for (const raw of text.split(/\n|;/)) {
    const line = raw.replace(/\t/g, ' ').trim();
    if (!line) continue;
    let m = line.match(/^#?\s*(\d{1,3})[\s,.:-]+(.+)$/);
    if (m) {
      out.push({ number: m[1], name: m[2].trim() });
      continue;
    }
    m = line.match(/^(.+?)[\s,#-]+(\d{1,3})$/);
    if (m) {
      out.push({ number: m[2], name: m[1].trim() });
      continue;
    }
    out.push({ number: '', name: line });
  }
  return out;
}

function RosterEditor({ team, onChange, onDone, onDelete }: { team: Team; onChange: (t: Team) => void; onDone: () => void; onDelete: () => void }) {
  const [paste, setPaste] = useState('');
  const setPlayer = (p: Player) => onChange({ ...team, players: team.players.map((x) => (x.id === p.id ? p : x)) });
  return (
    <div className="roster">
      {team.players.map((p) => (
        <div key={p.id} className="row gap-s roster-row">
          <input className="text-input num-in" inputMode="numeric" value={p.number} placeholder="#" onChange={(e) => setPlayer({ ...p, number: e.target.value })} />
          <input className="text-input slim" value={p.name} placeholder="Player name" onChange={(e) => setPlayer({ ...p, name: e.target.value })} />
          <button className="btn ghost danger-text" onClick={() => onChange({ ...team, players: team.players.filter((x) => x.id !== p.id) })} aria-label="Remove player">✕</button>
        </div>
      ))}
      <button className="btn" onClick={() => onChange({ ...team, players: [...team.players, { id: newId(), number: '', name: '' }] })}>+ Player</button>
      <label className="field-label">Or paste a list, one player per line (like “12 John Smith”)</label>
      <textarea className="text-input" rows={3} value={paste} onChange={(e) => setPaste(e.target.value)} />
      <div className="row gap">
        <button
          className="btn"
          disabled={!paste.trim()}
          onClick={() => {
            const add = parseRoster(paste).map((p) => ({ id: newId(), ...p }));
            onChange({ ...team, players: [...team.players, ...add] });
            setPaste('');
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

function BreakoutsTab({ tour, layoutId, go, back, phone }: { tour: Tournament; layoutId?: string; go: (s: TrackScreen) => void; back: TrackScreen; phone: boolean }) {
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
  if (!layoutId) return <p className="muted pad">Pick this tournament's layout first (under the name at the top), or a default layout in Home's menu. Breakouts are saved with the layout.</p>;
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
    const chips = [ourName, ...playingNext(tour).map((n) => tour.teams.find((t) => t.id === n.teamId)?.name.trim() ?? '').filter((n) => n && !sameTeam(n, ourName))];
    if (!chips.some((n) => sameTeam(n, team))) chips.push(team);
    const short = (n: string) => (sameTeam(n, ourName) ? 'Uprising' : n);
    return (
      <>
        <div className="team-chips">
          {[...new Set(chips)].map((n) => (
            <button key={n} className={'chip' + (sameTeam(n, team) ? ' on' : '')} onClick={() => setTeam(n)}>{short(n)}</button>
          ))}
          <select className="chip chip-select" value="" onChange={(e) => e.target.value && setTeam(e.target.value)} aria-label="All teams">
            <option value="">All ▾</option>
            {names.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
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
              {!isPlanBreakout(b) && <button className="btn ghost bo-del" onClick={() => setToDelete(b)} aria-label={'Delete ' + b.name}>✕</button>}
            </li>
          ))}
        </ul>
        <div className="thumb-cta">
          <button className="btn big primary" onClick={() => void add()}>+ Breakout for {short(team)}</button>
        </div>
        {confirm}
      </>
    );
  }

  return (
    <>
      <div className="row gap section-head">
        <select className="text-input" style={{ width: 'auto', maxWidth: '22rem' }} value={team} onChange={(e) => setTeam(e.target.value)} aria-label="Whose breakouts">
          {names.map((n) => (
            <option key={n} value={n}>{n}{sameTeam(n, ourName) ? ' (ours)' : ''}</option>
          ))}
        </select>
        <span className="spacer" />
        <button className="btn primary" onClick={() => void add()}>
          + Breakout
        </button>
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
            {pts.length > 1 && <polyline points={pts.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke={RUNNER[i % 5]} strokeWidth={1.4} strokeLinejoin="round" />}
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
    [hasLayout, hasLayout ? 'Layout on this iPad' : 'No layout picked'],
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
        ⚠ {bad.length === 1 ? '1 thing' : `${bad.length} things`} before no signal: {bad.map(([, t]) => t.replace(/ \(.*\)$/, '').toLowerCase()).join(', ')} ›
      </button>
    );
  }
  return (
    <div className={'ready' + (ok ? ' ok' : '')}>
      <b>{ok ? '✓ Ready for no signal' : 'Ready for no signal?'}</b>
      {items.map(([g, t]) => (
        <span key={t} className={'pill ' + (g ? 'good' : 'warn')}>
          {g ? '✓' : '!'} {t}
        </span>
      ))}
    </div>
  );
}
