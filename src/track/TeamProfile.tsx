import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import PageHead, { PageUp } from '../components/PageHead';
import { DM_ICON, useDodgyItems } from '../components/DodgyMenu';
import { LINE_ICON, Ic } from '../lib/lineIcons';
import { Confirm, TextPrompt, Toast } from '../components/Sheet';
import { newId } from '../lib/store';
import { Avatar, TeamBadge, builtInAltLogo } from './badges';
import { norm } from '../lib/names';
import { combineSaved } from './combineSaved';
import { listMatches, loadMatches, loadTournaments, saveTournament } from './store';
import { teamColorsFor } from './colors';
import { findPlayer, findTeam, keepTeamFile, latestRoster, loadTeamFile, moveTeamFile, pastName, playerKey as pkey, playerScout, recordOf, teamDirectory, type TeamEntry, type TeamFile, type TeamGameRow, type TeamNote } from './teams';
import { People, PlayerSheet, readPhoto } from './rosterParts';
import { iconName } from './iconShape';
import { useNotesHere } from '../notes/box';
import { asQuick, fileWithNote } from '../notes/teamNotes';
import { kd, lifeLabel, lifeText } from './stats';
import PctTile from './PctTile';
import PbStats from './PbStats';
import Inbox from '../watch/Inbox';
import type { Match, Player, Team, Tournament, TrackPrefs } from './types';
import './rosters.css';

// The heat maps (and the field drawing they need) load only when a player's Scouting tab shows them.
const PlayerHeat = lazy(() => import('./PlayerHeat'));

/**
 * Plan B step 6a: team and player pages each have Info (who they are) and Scouting (how they play). The tab is
 * remembered while Dodgy is open. Printing shows both, so a team's page works on paper with a dead battery.
 */
type Tab = 'info' | 'scout';
let lastTab: Tab = 'scout';
function useTab(): [Tab, (t: Tab) => void] {
  const [tab, setTab] = useState(lastTab);
  return [tab, (t) => setTab((lastTab = t))];
}
function Tabs({ tab, onTab }: { tab: Tab; onTab: (t: Tab) => void }) {
  return (
    <div className="tp-tabs no-print" role="tablist" aria-label="Page">
      {(['info', 'scout'] as const).map((t) => (
        <button key={t} role="tab" aria-selected={tab === t} className={'chip' + (tab === t ? ' on' : '')} onClick={() => onTab(t)}>
          {t === 'info' ? 'Info' : 'Scouting'}
        </button>
      ))}
    </div>
  );
}
/** One tab's content. The other tab's stays in the page, hidden, so printing shows everything. */
const pane = (on: boolean, name: string) => 'tp-cols tp-pane' + (on ? '' : ' tp-off') + ' tp-' + name;

/**
 * A team's page, and its players' pages. In Build everything can be changed (names, photos, roster, coaches, staff,
 * even scores). In Stats it's locked so the focus stays on tracking, but notes can still be added.
 */
export interface TeamProfileProps {
  teamKey: string;
  player?: string;
  editable: boolean;
  prefs?: TrackPrefs;
  onBack: () => void;
  onTeam: (key: string) => void;
  onPlayer: (key?: string) => void;
  /** Stats only: open a tracked match's replay. */
  onReplay?: (matchId: string) => void;
}

export default function TeamProfile({ teamKey, player: playerKey, editable, prefs, onBack, onTeam, onPlayer, onReplay }: TeamProfileProps) {
  const [tours, setTours] = useState<Tournament[] | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [file, setFile] = useState<TeamFile | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [delPlayer, setDelPlayer] = useState<Player | null>(null);
  const [tab, setTab] = useTab();
  const saveTimer = useRef<number | undefined>(undefined);
  const me = prefs?.staff.find((s) => s.id === prefs.me)?.name;

  useEffect(() => {
    void (async () => {
      const t = await loadTournaments();
      setTours(t);
      const idx = await listMatches();
      setMatches((await combineSaved(await loadMatches(idx.map((m) => m.id)), t)).map((c) => c.match));
    })();
  }, [teamKey]);

  // Found by permanent ID, or by name for older links (Plan B step 4); its page and notes live under its key.
  const entry = useMemo(() => (tours ? findTeam(teamDirectory(tours, matches), teamKey) ?? null : undefined), [tours, matches, teamKey]);
  const fileKey = entry?.key ?? teamKey;
  useEffect(() => {
    if (entry !== undefined) void loadTeamFile(fileKey).then(setFile);
  }, [fileKey, entry === undefined]); // eslint-disable-line react-hooks/exhaustive-deps
  const names = useMemo(() => {
    const n = new Map<string, string>();
    for (const t of tours ?? []) for (const tm of [...(t.past ?? []), ...t.teams]) n.set(tm.id, tm.name);
    return n;
  }, [tours]);

  // Notes save a moment after typing stops, and right away when leaving the page. With no room they wait (unsaved.ts).
  const pending = useRef<TeamFile | null>(null);
  const flush = () => {
    window.clearTimeout(saveTimer.current);
    const f = pending.current;
    pending.current = null;
    return f ? keepTeamFile(f) : Promise.resolve(true);
  };
  /** Ahead of `file` until the next render, so two changes in a row both count. */
  const newestFile = useRef<TeamFile | null>(null);
  newestFile.current = file;
  /** With `now`, says whether it's in. */
  const update = (f: TeamFile, now = false): Promise<boolean> => {
    setFile(f);
    newestFile.current = f;
    pending.current = f;
    if (now) return flush();
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(flush, 500);
    return Promise.resolve(false);
  };
  useEffect(() => () => void flush(), []);

  const flash = (t: string) => {
    setToast(t);
    window.setTimeout(() => setToast(null), 2000);
  };

  /** Build only: change a tournament (roster, coaches, scores) and save it. */
  const changeTour = (id: string, fn: (t: Tournament) => Tournament) => {
    if (!tours) return;
    const t = tours.find((x) => x.id === id);
    if (!t) return;
    const next = { ...fn(t), updatedAt: Date.now() };
    setTours(tours.map((x) => (x.id === id ? next : x)));
    void saveTournament(next);
  };
  const changeTeam = (tourId: string, teamId: string, fn: (t: Team) => Team) =>
    changeTour(tourId, (t) => ({ ...t, teams: t.teams.map((tm) => (tm.id === teamId ? fn(tm) : tm)) }));

  useDodgyItems(
    entry
      ? [
          { key: 'print', label: 'Print or PDF', icon: LINE_ICON.printer, onClick: () => window.setTimeout(() => window.print(), 300) },
          ...(editable && !playerKey ? [{ key: 'name', label: 'Rename', icon: DM_ICON.edit, onClick: () => setRenaming(true), page: true }] : []),
        ]
      : null,
  );
  // A quick note on this page is about the team, or the player that's open.
  const about = entry && playerKey ? findPlayer(latestRoster(entry), playerKey) : undefined;
  // Someone who left the roster still has their notes.
  const gone = !about && playerKey && file?.players?.[playerKey] ? playerKey : undefined;
  const notesOf = about ? pkey(about) : gone;
  useNotesHere(() =>
    entry && file && file.key === fileKey
      ? {
          place: { team: fileKey, player: notesOf },
          name: about?.name || (gone && pastName(entry, gone)) || entry.name,
          notes: asQuick((notesOf ? file.players?.[notesOf]?.notes : file.notes) ?? []),
          put: (n, player) => update(fileWithNote(newestFile.current ?? file, player, n), true),
          says: (a) => a.name,
        }
      : null,
  );
  if (entry === undefined || !file || !tours) return <div className="loading">Loading team…</div>;

  const head = (
    <PageHead page={editable ? 'team-page' : 'stats-team'} title={<>{entry?.ours && !playerKey && <><Ic n="starOn" /> </>}{entry?.name ?? 'Team'}</>} sub={<PageUp to={playerKey ? (entry?.name ?? 'Team') : 'Back'} onClick={onBack} />} />
  );
  if (!entry) {
    return (
      <div className="stats-page">
        {head}
        <p className="muted pad">This team isn't in any tournament on this device anymore.</p>
      </div>
    );
  }

  const vsUs = entry.games.filter((g) => g.vsUs);
  const rosterSeen = entry.seen.find((s) => s.team.players.length) ?? entry.seen[0];
  const roster = latestRoster(entry);
  const latest = entry.seen[0];
  const tracked = entry.tracked.map((m) => trackedRow(m, entry, names));
  const setPlayer = (p: Player) => changeTeam(rosterSeen.tour.id, rosterSeen.team.id, (t) => ({ ...t, players: t.players.map((x) => (x.id === p.id ? p : x)) }));

  const player = playerKey ? findPlayer(roster, playerKey) : undefined;
  if (player && playerKey) {
    const pk = pkey(player);
    const pnotes = file.players?.[pk]?.notes ?? [];
    const setP = (notes: TeamNote[], now?: boolean) => update({ ...file, players: { ...(file.players ?? {}), [pk]: { notes } } }, now);
    return (
      <div className="stats-page team-profile">
        {head}
        <PlayerPage
          p={player}
          team={entry}
          teamPhoto={file.photo}
          notes={pnotes}
          me={me}
          editable={editable}
          onNotes={setP}
          onTeam={() => onPlayer(undefined)}
          onChange={(p) => {
            // A player with a permanent ID keeps their notes through a rename; before IDs, notes follow the name.
            const nk = pkey(p);
            if (nk && nk !== pk && file.players?.[pk]) {
              const { [pk]: moved, ...rest } = file.players;
              update({ ...file, players: { ...rest, [nk]: moved } }, true);
            }
            setPlayer(p);
            if (nk && nk !== pk) onPlayer(nk);
          }}
          onDelete={() => setDelPlayer(player)}
          flash={flash}
        />
        {delPlayer && (
          <Confirm
            title={`Delete ${delPlayer.name || 'this player'}?`}
            message={`They come off the ${rosterSeen.tour.name} roster. Their notes stay saved.`}
            okLabel="Delete"
            danger
            onOk={() => {
              changeTeam(rosterSeen.tour.id, rosterSeen.team.id, (t) => ({ ...t, players: t.players.filter((x) => x.id !== delPlayer.id) }));
              setDelPlayer(null);
              onPlayer(undefined);
            }}
            onClose={() => setDelPlayer(null)}
          />
        )}
        <Toast text={toast} />
      </div>
    );
  }

  // Scores: the newest tournament open, older ones folded away.
  const byTour = entry.seen.map((s) => ({ tour: s.tour, games: entry.games.filter((g) => g.tourId === s.tour.id) }));
  const [newest, ...older] = byTour;
  const altLogo = builtInAltLogo(entry.name);

  return (
    <div className="stats-page team-profile">
      {head}
      <div className="tp-hero">
        {editable ? (
          <TeamPhotoButton name={entry.name} photo={file.photo} onPhoto={(photo) => update({ ...file, photo }, true)} />
        ) : (
          <TeamBadge name={entry.name} size={84} photo={file.photo} />
        )}
        <div className="tp-hero-text">
          <h2 className="tp-print-name">{entry.name}</h2>
          {editable ? (
            <input className="ro-home-in" value={latest.team.home ?? ''} placeholder="Home town" onChange={(e) => changeTeam(latest.tour.id, latest.team.id, (t) => ({ ...t, home: e.target.value }))} />
          ) : (
            <div className="muted">{[latest.team.home, latest.team.coaches?.length ? 'Coach ' + latest.team.coaches.join(', ') : ''].filter(Boolean).join(' · ') || 'No home town yet'}</div>
          )}
          <div className="row gap-s wrap tp-colors">
            {(['primary', 'secondary', 'accent'] as const).map((k) => {
              const eff = teamColorsFor(entry.name, file.colors);
              return (
                <label key={k} className="tp-color">
                  <input type="color" value={eff?.[k] ?? (k === 'primary' ? '#3a9dff' : '#ffffff')} onChange={(e) => update({ ...file, colors: { ...eff, [k]: e.target.value } })} />
                  {k[0].toUpperCase() + k.slice(1)}
                  {eff?.[k] ? '' : ' (not set)'}
                </label>
              );
            })}
            {file.colors && (
              <button className="link-btn small" onClick={() => update({ ...file, colors: undefined }, true)}>Reset colors</button>
            )}
          </div>
          <div className="row gap-s wrap tp-seen">
            {entry.seen.map((s) => (
              <span key={s.tour.id} className="ro-tag">{s.tour.name}</span>
            ))}
          </div>
        </div>
        {altLogo && <img className="tp-alt-logo" src={altLogo} alt={`${entry.name} alternate logo`} loading="lazy" decoding="async" width={120} height={115} />}
      </div>

      <Tabs tab={tab} onTab={setTab} />
      <div className={pane(tab === 'scout', 'scout')}>
        <section className="tp-col">
          <div className="ro-sec">Game plan against them</div>
          <textarea
            className="tp-plan"
            value={file.plan ?? ''}
            placeholder="The short version: who to watch, where they go off the break, what beats them…"
            onChange={(e) => update({ ...file, plan: e.target.value })}
            onBlur={() => update(file, true)}
          />
          <Inbox names={[entry.name, ...entry.seen.map((s) => s.team.name)]} onKeep={(text, by, at) => update({ ...file, notes: [{ id: newId(), text, at, by: 'Watcher: ' + by }, ...file.notes] }, true)} />
          <div className="ro-sec">Notes ({file.notes.length})</div>
          <NotesBox notes={file.notes} me={me} empty="No notes yet. Anything you write here stays with this team for every tournament." onChange={(notes, now) => update({ ...file, notes }, now)} onSaved={() => flash('Note saved')} />
        </section>
        <section className="tp-col">
          <div className="tiles tp-tiles">
            {!entry.ours && (
              <div className="tile">
                <span className="tile-num">{vsUs.length ? recordOf(vsUs.map((g) => ({ ...g, result: flip(g.result) }))) : '—'}</span>
                <span className="muted small">Our record vs them</span>
              </div>
            )}
            <div className="tile">
              <span className="tile-num">{newest?.games.length ? recordOf(newest.games) : '—'}</span>
              <span className="muted small">Their record, {newest?.tour.name ?? 'newest event'}</span>
            </div>
            <div className="tile">
              <span className="tile-num">{tracked.length}</span>
              <span className="muted small">Matches we tracked</span>
            </div>
          </div>
          {tracked.length > 0 && onReplay && (
            <>
              <div className="ro-sec">Matches we tracked</div>
              <div className="ro-games">
                {tracked.map((t) => (
                  <button key={t.id} className={'ro-game tp-tracked ' + t.result} onClick={() => onReplay(t.id)}>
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

          {newest && (
            <>
              <div className="ro-sec">
                Scores · {newest.tour.name} ({newest.games.length ? recordOf(newest.games) : 'none yet'})
              </div>
              <Scores games={newest.games} editable={editable} onTeam={onTeam} onScore={(g, us, them) => changeTour(g.tourId, (t) => ({ ...t, games: (t.games ?? []).map((x, i) => (i === g.index ? { ...x, sa: g.mine ? us : them, sb: g.mine ? them : us } : x)) }))} />
            </>
          )}
          {older.map((o) => (
            <details key={o.tour.id} className="tp-older">
              <summary>
                <span>{o.tour.name}</span>
                <span className="muted small">{o.games.length ? `${recordOf(o.games)} · ${o.games.length} games` : 'no scores'}</span>
              </summary>
              <Scores games={o.games} editable={editable} onTeam={onTeam} onScore={(g, us, them) => changeTour(g.tourId, (t) => ({ ...t, games: (t.games ?? []).map((x, i) => (i === g.index ? { ...x, sa: g.mine ? us : them, sb: g.mine ? them : us } : x)) }))} />
            </details>
          ))}

        </section>
      </div>
      <div className={pane(tab === 'info', 'info')}>
        <section className="tp-col">
          <div className="ro-sec">
            Roster ({roster.length}) · {rosterSeen.tour.name}
            {editable && (
              <button
                className="btn small-btn tp-edit-btn"
                onClick={() => {
                  const id = newId();
                  const p: Player = { id, pid: rosterSeen.team.lib ? id : undefined, number: '', name: 'New player ' + (roster.length + 1) };
                  changeTeam(rosterSeen.tour.id, rosterSeen.team.id, (t) => ({ ...t, players: [...t.players, p] }));
                  onPlayer(pkey(p));
                }}
              >
                + Player
              </button>
            )}
          </div>
          <div className="tp-roster">
            {roster.map((p) => (
              <button key={p.id} className="tp-player" onClick={() => p.name && onPlayer(pkey(p))}>
                <Avatar p={p} size={44} />
                <div>
                  <div className="tp-player-name">
                    {p.number ? <b>#{p.number} </b> : null}
                    {p.name || 'Unnamed'}
                  </div>
                  <div className="muted small">{p.position}</div>
                </div>
                {(file.players?.[pkey(p)]?.notes.length ?? 0) > 0 && <span className="tp-card-notes"><Ic n="note" /> {file.players![pkey(p)].notes.length}</span>}
              </button>
            ))}
            {roster.length === 0 && <p className="muted small">No players yet.{editable ? ' Tap + Player.' : ' Add them in Build.'}</p>}
          </div>
        </section>
        <section className="tp-col">
          {editable && (
            <div className="ro-people">
              <People title="Coaches" names={latest.team.coaches ?? []} onChange={(coaches) => changeTeam(latest.tour.id, latest.team.id, (t) => ({ ...t, coaches }))} />
              <People title="Staff" names={latest.team.staff ?? []} onChange={(staff) => changeTeam(latest.tour.id, latest.team.id, (t) => ({ ...t, staff }))} />
            </div>
          )}
          {!editable && (latest.team.staff?.length ?? 0) > 0 && (
            <>
              <div className="ro-sec">Staff</div>
              <p className="muted small">{latest.team.staff!.join(', ')}</p>
            </>
          )}
          {!editable && !latest.team.coaches?.length && !latest.team.staff?.length && <p className="muted small">No coaches or staff yet.</p>}
        </section>
      </div>

      {renaming && (
        <TextPrompt
          title="Rename team"
          label="The new name is used in every tournament on this device."
          initial={entry.name}
          okLabel="Rename"
          onOk={async (v) => {
            const name = v.trim();
            setRenaming(false);
            if (!name || name === entry.name) return;
            for (const s of entry.seen) changeTeam(s.tour.id, s.team.id, (t) => ({ ...t, name }));
            const lib = entry.seen.find((s) => s.team.lib)?.team.lib;
            if (lib) {
              // A team with a permanent ID keeps its page; the Library's name changes too, so it's renamed in one place.
              const { loadTeams, saveTeam } = await import('../library/store');
              const lt = (await loadTeams()).find((t) => t.id === lib);
              if (lt) await saveTeam({ ...lt, name });
              onTeam(entry.key);
            } else {
              await moveTeamFile(entry.key, norm(name));
              onTeam(norm(name));
            }
          }}
          onClose={() => setRenaming(false)}
        />
      )}
      <Toast text={toast} />
    </div>
  );
}

function TeamPhotoButton({ name, photo, onPhoto }: { name: string; photo?: string; onPhoto: (url?: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <span className="tp-photo-wrap">
      <button className="ro-photo" onClick={() => ref.current?.click()} aria-label="Team photo or logo">
        <TeamBadge name={name} size={84} photo={photo} />
        <span className="ro-cam" aria-hidden="true">{LINE_ICON.camera}</span>
      </button>
      {photo && <button className="link-btn small" onClick={() => onPhoto(undefined)}>Remove</button>}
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
    </span>
  );
}

function Scores({ games, editable, onTeam, onScore }: { games: TeamGameRow[]; editable: boolean; onTeam: (key: string) => void; onScore: (g: TeamGameRow, us: number, them: number) => void }) {
  const [edit, setEdit] = useState<{ g: TeamGameRow; us: string; them: string } | null>(null);
  const [sure, setSure] = useState(false);
  return (
    <div className="ro-games">
      {games.map((g) => (
        <div key={g.tourId + g.index} className={'ro-game ' + g.result + (g.vsUs ? ' vs-us' : '')}>
          <span className="ro-game-round">{g.round}</span>
          <span className="ro-game-opp">
            vs {g.opponentKey ? <button className="link-btn tp-opp" onClick={() => onTeam(g.opponentKey)}>{g.opponent}</button> : g.opponent}
            {g.vsUs && <span className="tp-us-tag">US</span>}
          </span>
          {edit?.g === g ? (
            <span className="tp-score-edit">
              <input inputMode="numeric" value={edit.us} onChange={(e) => setEdit({ ...edit, us: e.target.value.replace(/\D/g, '') })} aria-label="Their score" />
              –
              <input inputMode="numeric" value={edit.them} onChange={(e) => setEdit({ ...edit, them: e.target.value.replace(/\D/g, '') })} aria-label="Opponent score" />
              <button className="btn blue small-btn" onClick={() => setSure(true)}>Save</button>
              <button className="btn small-btn" onClick={() => setEdit(null)}>Cancel</button>
            </span>
          ) : (
            <span className="ro-game-score">
              <b>{g.result === 'win' ? 'W' : g.result === 'loss' ? 'L' : 'T'}</b> {g.us}–{g.them}
              {editable && (
                <button className="link-btn small" onClick={() => setEdit({ g, us: String(g.us), them: String(g.them) })} aria-label="Change score"><Ic n="edit" /></button>
              )}
            </span>
          )}
        </div>
      ))}
      {games.length === 0 && <p className="muted small">No scores typed in for this tournament yet.</p>}
      {sure && edit && (
        <Confirm
          title="Change this score?"
          message={`${edit.g.round} vs ${edit.g.opponent}: ${edit.g.us}–${edit.g.them} becomes ${Number(edit.us || 0)}–${Number(edit.them || 0)}. Are you sure?`}
          okLabel="Yes, change it"
          danger
          onOk={() => {
            onScore(edit.g, Number(edit.us || 0), Number(edit.them || 0));
            setSure(false);
            setEdit(null);
          }}
          onClose={() => setSure(false)}
        />
      )}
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

function NotesBox({ notes, me, empty, onChange, onSaved }: { notes: TeamNote[]; me?: string; empty: string; onChange: (n: TeamNote[], now?: boolean) => Promise<boolean>; onSaved: () => void }) {
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [del, setDel] = useState<string | null>(null);
  const add = () => {
    const text = draft.trim();
    if (!text) return;
    void onChange([{ id: newId(), text, at: Date.now(), by: me }, ...notes], true).then((ok) => ok && onSaved());
    setDraft('');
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
              {n.mine && <span>· Just me</span>}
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

function PlayerPage({ p, team, teamPhoto, notes, me, editable, onNotes, onTeam, onChange, onDelete, flash }: { p: Player; team: TeamEntry; teamPhoto?: string; notes: TeamNote[]; me?: string; editable: boolean; onNotes: (n: TeamNote[], now?: boolean) => Promise<boolean>; onTeam: () => void; onChange: (p: Player) => void; onDelete: () => void; flash: (t: string) => void }) {
  const scout = useMemo(() => playerScout(team, pkey(p)), [team, p]);
  const r = scout.row;
  // Viewing stays clean: every edit (and Delete) lives in the Edit sheet.
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useTab();
  return (
    <>
      <div className="tp-hero">
        <Avatar p={p} size={84} />
        <div className="tp-hero-text">
          <h2>{p.number ? `#${p.number} ` : ''}{p.name}</h2>
          <div className="muted">{p.position || 'No position yet'}</div>
          <div className="row gap-s wrap tp-seen">
            <button className="btn" onClick={onTeam}>
              <TeamBadge name={team.name} size={26} photo={teamPhoto} /> {team.name}
            </button>
          </div>
        </div>
        {editable && (
          <button className="btn tp-edit-player" onClick={() => setEditing(true)}>
            Edit
          </button>
        )}
      </div>
      {editing && <PlayerSheet player={p} onChange={onChange} onDelete={() => { setEditing(false); onDelete(); }} onClose={() => setEditing(false)} />}
      <Tabs tab={tab} onTab={setTab} />
      <div className={pane(tab === 'scout', 'scout')}>
        <section className="tp-col">
          <div className="ro-sec">Notes on {p.name.split(' ')[0]} ({notes.length})</div>
          <NotesBox notes={notes} me={me} empty="No notes yet. These stay with this player for every tournament." onChange={onNotes} onSaved={() => flash('Note saved')} />
        </section>
        <section className="tp-col">
          <div className="ro-sec">Stats from matches we tracked</div>
          {r ? (
            <div className="tiles">
              <div className="tile"><span className="tile-num">{kd(r).toFixed(2)}</span><span className="muted small">K/D ({r.kills} / {r.deaths})</span></div>
              <PctTile n={r.played} of={r.teamPoints} games={r.games} label="Points played" />
              <div className="tile"><span className="tile-num">{r.survived}–{r.died}</span><span className="muted small">Points survived–died</span></div>
              <div className="tile"><span className="tile-num">{lifeText(r)}</span><span className="muted small">{lifeLabel(r)}</span></div>
              <PctTile n={r.survivedBreakout} of={r.played} games={r.games} label="Lived past the breakout" />
              <div className="tile"><span className="tile-num">{r.penalties}</span><span className="muted small">Penalties</span></div>
            </div>
          ) : (
            <p className="muted small">No tracked points with this player yet. Track a match against {team.name} and their numbers show up here.</p>
          )}
          {(scout.breakout.length > 0 || scout.shotAt.length > 0) && (
            <Suspense fallback={null}>
              <PlayerHeat breakout={scout.breakout} shotAt={scout.shotAt} layoutId={scout.layoutId} />
            </Suspense>
          )}
          <PbStats playerId={p.id} />
        </section>
      </div>
      <div className={pane(tab === 'info', 'info')}>
        <section className="tp-col">
          <div className="ro-sec">About</div>
          <dl className="tp-facts">
            <dt>Name</dt><dd>{p.name}</dd>
            <dt>Number</dt><dd>{p.number || '—'}</dd>
            <dt>Name on the field</dt><dd>{p.display || iconName(p.name)}</dd>
            <dt>Position</dt><dd>{p.position || '—'}</dd>
            <dt>Team</dt><dd>{team.name}</dd>
            {p.pbl && <><dt>PBLeagues</dt><dd>{p.pbl}</dd></>}
          </dl>
          {p.notes && <div className="ro-sec">Roster note</div>}
          {p.notes && <div className="tp-note"><div className="tp-note-text">{p.notes}</div></div>}
        </section>
      </div>
    </>
  );
}

