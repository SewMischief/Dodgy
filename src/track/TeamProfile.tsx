import { useEffect, useRef, useState } from 'react';
import HomeButton from '../components/HomeButton';
import PageTools from '../components/PageTools';
import { Confirm, Toast } from '../components/Sheet';
import { newId } from '../lib/store';
import { Avatar, TeamBadge } from './badges';
import { combineAll } from './merge';
import { listMatches, loadMatches, loadTournaments } from './store';
import { latestRoster, loadTeamFile, playerTotals, recordOf, saveTeamFile, teamDirectory, type TeamEntry, type TeamFile, type TeamNote } from './teams';
import { norm } from './badges';
import { kd, lifeBeats, pct } from './stats';
import type { Match, Player, TrackPrefs } from './types';
import type { TrackScreen } from './screen';
import './rosters.css';

/** Stats › tap a team: everything we know about them, plus notes for the next time we play them. */
export default function TeamProfile({ teamKey, prefs, go, self, onBack }: { teamKey: string; prefs: TrackPrefs; go: (s: TrackScreen) => void; self: TrackScreen; onBack: () => void }) {
  const [entry, setEntry] = useState<TeamEntry | null | undefined>(undefined);
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [file, setFile] = useState<TeamFile | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const saveTimer = useRef<number | undefined>(undefined);
  const me = prefs.staff.find((s) => s.id === prefs.me)?.name;

  useEffect(() => {
    void (async () => {
      const tours = await loadTournaments();
      const idx = await listMatches();
      const matches = combineAll(await loadMatches(idx.map((m) => m.id))).map((c) => c.match);
      const dir = teamDirectory(tours, matches);
      const n = new Map<string, string>();
      for (const t of tours) for (const tm of t.teams) n.set(tm.id, tm.name);
      setNames(n);
      setEntry(dir.find((e) => e.key === teamKey) ?? null);
      setFile(await loadTeamFile(teamKey));
    })();
  }, [teamKey]);

  // Saves a moment after typing stops, and right away when leaving the page.
  const pending = useRef<TeamFile | null>(null);
  const update = (f: TeamFile, now = false) => {
    setFile(f);
    pending.current = f;
    window.clearTimeout(saveTimer.current);
    const flush = () => {
      if (pending.current) void saveTeamFile(pending.current);
      pending.current = null;
    };
    if (now) flush();
    else saveTimer.current = window.setTimeout(flush, 500);
  };
  useEffect(
    () => () => {
      window.clearTimeout(saveTimer.current);
      if (pending.current) void saveTeamFile(pending.current);
    },
    [],
  );

  const flash = (t: string) => {
    setToast(t);
    window.setTimeout(() => setToast(null), 2000);
  };

  if (entry === undefined || !file) return <div className="loading">Loading team…</div>;

  const head = (
    <header className="topbar">
      <HomeButton />
      <button className="btn" onClick={onBack}>‹ Back</button>
      <h1>{entry?.name ?? 'Team'}</h1>
      <PageTools page="track" />
    </header>
  );
  if (!entry) {
    return (
      <div className="review">
        {head}
        <p className="muted pad">This team isn't in any tournament on this iPad anymore.</p>
      </div>
    );
  }

  const vsUs = entry.games.filter((g) => g.vsUs);
  const roster = latestRoster(entry);
  const latest = entry.seen[0]?.team;
  const tracked = entry.tracked.map((m) => trackedRow(m, entry, names));

  const playerKey = self.name === 'team' ? self.player : undefined;
  const player = playerKey ? roster.find((p) => norm(p.name) === playerKey) : undefined;
  if (player && playerKey) {
    const pnotes = file.players?.[playerKey]?.notes ?? [];
    const setP = (notes: TeamNote[], now?: boolean) => update({ ...file, players: { ...(file.players ?? {}), [playerKey]: { notes } } }, now);
    return (
      <div className="review team-profile">
        {head}
        <PlayerPage p={player} team={entry} notes={pnotes} me={me} onNotes={setP} onTeam={() => go({ ...self, player: undefined } as TrackScreen)} flash={flash} />
        <Toast text={toast} />
      </div>
    );
  }

  return (
    <div className="review team-profile">
      {head}
      <div className="tp-hero">
        <TeamBadge name={entry.name} size={84} />
        <div className="tp-hero-text">
          <h2>
            {entry.ours && <span className="tp-ours">★ </span>}
            {entry.name}
          </h2>
          <div className="muted">
            {[entry.home, latest?.coaches?.length ? 'Coach ' + latest.coaches.join(', ') : ''].filter(Boolean).join(' · ') || 'No home town yet'}
          </div>
          <div className="row gap-s wrap tp-seen">
            {entry.seen.map((s) => (
              <span key={s.tour.id} className="ro-tag">{s.tour.name}</span>
            ))}
          </div>
        </div>
        <div className="tiles tp-tiles">
          {!entry.ours && (
            <div className="tile">
              <span className="tile-num">{vsUs.length ? recordOf(vsUs.map((g) => ({ ...g, result: flip(g.result) }))) : '—'}</span>
              <span className="muted small">Our record vs them</span>
            </div>
          )}
          <div className="tile">
            <span className="tile-num">{entry.games.length ? recordOf(entry.games) : '—'}</span>
            <span className="muted small">Their record, all games</span>
          </div>
          <div className="tile">
            <span className="tile-num">{tracked.length}</span>
            <span className="muted small">Matches we tracked</span>
          </div>
        </div>
      </div>

      <div className="tp-cols">
        <section className="tp-col">
          <div className="ro-sec">Game plan against them</div>
          <textarea
            className="tp-plan"
            value={file.plan ?? ''}
            placeholder="The short version: who to watch, where they go off the break, what beats them…"
            onChange={(e) => update({ ...file, plan: e.target.value })}
            onBlur={() => update(file, true)}
          />

          <div className="ro-sec">Notes ({file.notes.length})</div>
          <NotesBox notes={file.notes} me={me} empty="No notes yet. Anything you write here stays with this team for every tournament." onChange={(notes, now) => update({ ...file, notes }, now)} onSaved={() => flash('Note saved')} />
        </section>

        <section className="tp-col">
          {tracked.length > 0 && (
            <>
              <div className="ro-sec">Matches we tracked</div>
              <div className="ro-games">
                {tracked.map((t) => (
                  <button key={t.id} className={'ro-game tp-tracked ' + t.result} onClick={() => go({ name: 'review', matchId: t.id, back: self })}>
                    <span className="ro-game-round">{t.tour}</span>
                    <span className="ro-game-opp">vs {t.opponent}</span>
                    <span className="ro-game-score">
                      <b>{t.result === 'win' ? 'W' : t.result === 'loss' ? 'L' : 'T'}</b> {t.us}–{t.them}
                    </span>
                    <span className="tp-replay">Replay ›</span>
                  </button>
                ))}
              </div>
            </>
          )}

          <div className="ro-sec">Scores ({entry.games.length ? recordOf(entry.games) : 'none yet'})</div>
          <div className="ro-games">
            {entry.games.map((g, i) => (
              <div key={i} className={'ro-game ' + g.result + (g.vsUs ? ' vs-us' : '')}>
                <span className="ro-game-round">
                  {g.round}
                  <span className="tp-tour">{g.tour}</span>
                </span>
                <span className="ro-game-opp">
                  vs {g.opponentKey ? <button className="link-btn tp-opp" onClick={() => go({ name: 'team', team: g.opponentKey, back: self })}>{g.opponent}</button> : g.opponent}
                  {g.vsUs && <span className="tp-us-tag">US</span>}
                </span>
                <span className="ro-game-score">
                  <b>{g.result === 'win' ? 'W' : g.result === 'loss' ? 'L' : 'T'}</b> {g.us}–{g.them}
                </span>
              </div>
            ))}
            {entry.games.length === 0 && <p className="muted small">No scores typed in for this team yet.</p>}
          </div>

          <div className="ro-sec">
            Roster ({roster.length}){entry.seen.find((s) => s.team.players.length) ? ` · ${entry.seen.find((s) => s.team.players.length)!.tour.name}` : ''}
          </div>
          <div className="tp-roster">
            {roster.map((p) => (
              <button key={p.id} className="tp-player" onClick={() => p.name && go({ ...self, player: norm(p.name) } as TrackScreen)}>
                <Avatar p={p} size={44} />
                <div>
                  <div className="tp-player-name">
                    {p.number ? <b>#{p.number} </b> : null}
                    {p.name || 'Unnamed'}
                  </div>
                  <div className="muted small">{[p.position, p.hand ? (p.hand === 'L' ? 'Lefty' : 'Righty') : ''].filter(Boolean).join(' · ')}</div>
                </div>
                {(file.players?.[norm(p.name)]?.notes.length ?? 0) > 0 && <span className="tp-card-notes">📝 {file.players![norm(p.name)].notes.length}</span>}
              </button>
            ))}
            {roster.length === 0 && <p className="muted small">No players yet. Add them in Build › Rosters.</p>}
          </div>
        </section>
      </div>

      <Toast text={toast} />
    </div>
  );
}

const flip = (r: 'win' | 'loss' | 'tie') => (r === 'win' ? 'loss' : r === 'loss' ? 'win' : 'tie');

/** A tracked match from this team's side. */
function trackedRow(m: Match, e: TeamEntry, names: Map<string, string>) {
  const ids = new Set(e.seen.map((s) => s.team.id));
  const meA = ids.has(m.teamA);
  let a = 0;
  let b = 0;
  for (const p of m.points) {
    if (p.winner === 'A') a++;
    if (p.winner === 'B') b++;
  }
  const us = meA ? a : b;
  const them = meA ? b : a;
  const tour = e.seen.find((s) => s.tour.id === m.tournamentId)?.tour.name ?? '';
  return {
    id: m.id,
    tour: m.label ? `${tour} · ${m.label}` : tour,
    opponent: names.get(meA ? m.teamB : m.teamA) ?? '?',
    us,
    them,
    result: (us > them ? 'win' : us < them ? 'loss' : 'tie') as 'win' | 'loss' | 'tie',
  };
}

function NotesBox({ notes, me, empty, onChange, onSaved }: { notes: TeamNote[]; me?: string; empty: string; onChange: (n: TeamNote[], now?: boolean) => void; onSaved: () => void }) {
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [del, setDel] = useState<string | null>(null);
  const add = () => {
    const text = draft.trim();
    if (!text) return;
    onChange([{ id: newId(), text, at: Date.now(), by: me }, ...notes], true);
    setDraft('');
    onSaved();
  };
  return (
    <>
      <div className="tp-add">
        <textarea value={draft} placeholder="Add a note (tap the mic on the keyboard to talk)" onChange={(e) => setDraft(e.target.value)} />
        <button className="btn blue" disabled={!draft.trim()} onClick={add}>Save note</button>
      </div>
      <div className="tp-notes">
        {notes.map((n) => (
          <div key={n.id} className="tp-note">
            <div className="tp-note-meta">
              <span>{new Date(n.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</span>
              {n.by && <span>· {n.by}</span>}
              <span className="spacer" />
              <button className="link-btn small" onClick={() => setEditing(editing === n.id ? null : n.id)}>{editing === n.id ? 'Done' : 'Edit'}</button>
              <button className="link-btn small danger-text" onClick={() => setDel(n.id)}>Delete</button>
            </div>
            {editing === n.id ? (
              <textarea autoFocus value={n.text} onChange={(e) => onChange(notes.map((x) => (x.id === n.id ? { ...x, text: e.target.value } : x)))} onBlur={() => onChange(notes, true)} />
            ) : (
              <div className="tp-note-text">{n.text}</div>
            )}
          </div>
        ))}
        {notes.length === 0 && <p className="muted small">{empty}</p>}
      </div>
      {del && (
        <Confirm
          title="Delete this note?"
          message="It can't be brought back."
          okLabel="Delete"
          danger
          onOk={() => {
            onChange(notes.filter((n) => n.id !== del), true);
            setDel(null);
          }}
          onClose={() => setDel(null)}
        />
      )}
    </>
  );
}

function PlayerPage({ p, team, notes, me, onNotes, onTeam, flash }: { p: Player; team: TeamEntry; notes: TeamNote[]; me?: string; onNotes: (n: TeamNote[], now?: boolean) => void; onTeam: () => void; flash: (t: string) => void }) {
  const r = playerTotals(team, norm(p.name));
  return (
    <>
      <div className="tp-hero">
        <Avatar p={p} size={84} />
        <div className="tp-hero-text">
          <h2>{p.number ? `#${p.number} ` : ''}{p.name}</h2>
          <div className="muted">{[p.position, p.hand ? (p.hand === 'L' ? 'Shoots left' : 'Shoots right') : ''].filter(Boolean).join(' · ') || 'No position yet'}</div>
          <div className="row gap-s wrap tp-seen">
            <button className="btn" onClick={onTeam}>
              <TeamBadge name={team.name} size={26} /> {team.name}
            </button>
          </div>
        </div>
      </div>
      <div className="tp-cols">
        <section className="tp-col">
          {p.notes && (
            <>
              <div className="ro-sec">From the roster</div>
              <div className="tp-note"><div className="tp-note-text">{p.notes}</div></div>
            </>
          )}
          <div className="ro-sec">Notes on {p.name.split(' ')[0]} ({notes.length})</div>
          <NotesBox notes={notes} me={me} empty="No notes yet. These stay with this player for every tournament." onChange={onNotes} onSaved={() => flash('Note saved')} />
        </section>
        <section className="tp-col">
          <div className="ro-sec">Stats from matches we tracked</div>
          {r ? (
            <div className="tiles">
              <div className="tile"><span className="tile-num">{kd(r).toFixed(2)}</span><span className="muted small">K/D ({r.kills} / {r.deaths})</span></div>
              <div className="tile"><span className="tile-num">{pct(r.played, r.teamPoints)}%</span><span className="muted small">Points played ({r.played} of {r.teamPoints})</span></div>
              <div className="tile"><span className="tile-num">{r.survived}–{r.died}</span><span className="muted small">Points survived–died</span></div>
              <div className="tile"><span className="tile-num">{lifeBeats(r).toFixed(1)}</span><span className="muted small">Beats lived on average</span></div>
              <div className="tile"><span className="tile-num">{pct(r.survivedBreakout, r.played)}%</span><span className="muted small">Lived past the breakout</span></div>
              <div className="tile"><span className="tile-num">{r.penalties}</span><span className="muted small">Penalties</span></div>
            </div>
          ) : (
            <p className="muted small">No tracked points with this player yet. Track a match against {team.name} and their numbers show up here.</p>
          )}
        </section>
      </div>
    </>
  );
}
