import { useEffect, useMemo, useRef, useState } from 'react';
import { startTeam } from './startTeam';
import PageHead, { PagePick, PageUp } from '../components/PageHead';
import { Ic, LINE_ICON } from '../lib/lineIcons';
import type Konva from 'konva';
import type { BunkerType, Layout } from '../lib/types';
import { loadLayout } from '../lib/store';
import { typeById, displayName } from '../lib/library';
import { Toast } from '../components/Sheet';
import type { Breakout, Fact, Match, Phase, Point, Side, Tournament, TrackEvent, TrackPrefs } from './types';
import { PENALTY_LABEL, PHASES, playedGames } from './types';
import ScheduleView from './ScheduleView';
import { PRACTICE_ID } from './liveGame';
import { listMatches, loadBreakouts, loadMatch, loadMatches, loadTournaments } from './store';
import { withNames } from './takenOff';
import { combineSaved, fieldOn } from './combineSaved';
import { countFacts, type FactTotal } from './factStats';
import { FACT_INFO } from './voiceWords';
import type { Combined } from './merge';
import { toSettle } from '../review/settle';
import PctTile from './PctTile';
import { enough } from './watch';
import { computeStats, kd, lifeLabel, lifeOf, lifeOver, lifeText, pct, teamIdOf, type Filter, type HeatPt, type PlayerRow } from './stats';
import HeatField from './HeatField';
import Replay from './Replay';
import { TEAM_COLOR, TEAM_COLOR_HC, sortEvents } from './logic';
import { isOwn, onField, timeOf } from './ownSteps';
import { WAY } from './useRunDrags';
import { seasonOf } from './season';
import { loadTeams } from '../library/store';
import { csv, exportMatches, safeName, shareDataUrl, shareFile } from './io';
import type { TrackScreen } from './screen';
import { norm } from '../lib/names';
import TeamsGrid from './TeamsGrid';
import './rosters.css';

type Tab = 'teams' | 'results' | 'schedule' | 'players' | 'team' | 'little' | 'heat' | 'replay' | 'combine' | 'export';
type HeatKind = 'breakout' | 'looking' | 'shootingFrom' | 'shotAt';
const HEAT_LABEL: Record<HeatKind, string> = {
  breakout: 'Where they go off the break',
  looking: 'Where they look from their first bunker',
  shootingFrom: 'Where they shoot from',
  shotAt: 'Where players get shot',
};

/** What the way back is called. */
const UP: Record<TrackScreen['name'], string> = { home: 'Scout', tour: 'Matches', match: 'Game', breakout: 'Breakout', stats: 'Stats', combined: 'Combined game', team: 'Team' };

interface Props {
  library: BunkerType[];
  prefs: TrackPrefs;
  startMatch?: string;
  onBack: () => void;
  go: (s: TrackScreen) => void;
  startTab?: 'teams' | 'schedule' | 'combine';
  /** Open with this tournament picked. */
  startTour?: string;
  /** This page, so a team page can come back to it. */
  self?: TrackScreen;
}

export default function StatsScreen({ library, prefs, startMatch, startTab, startTour, onBack, go, self }: Props) {
  /** Every tournament as it's saved, also what's left of deleted ones. */
  const [all, setAll] = useState<Tournament[]>([]);
  const tours = useMemo(() => all.filter((x) => !x.gone), [all]);
  /** The same with everyone their games name, also teams and players taken off since. */
  const [named, setNamed] = useState<Tournament[]>([]);
  const [layouts, setLayouts] = useState<Record<string, Layout>>({});
  const [breakouts, setBreakouts] = useState<Breakout[]>([]);
  const [tourId, setTourId] = useState<string>(startTour ?? '');
  const [matchKey, setMatchKey] = useState<string>('');
  const [teamId, setTeamId] = useState<string>('');
  const [oppId, setOppId] = useState<string>('');
  const [playerId, setPlayerId] = useState<string>('');
  /** Every game, each put together from its scouts' copies. Null = still loading. */
  const [games, setGames] = useState<Combined[] | null>(null);
  const combined = games ?? [];
  /** The Library's teams: they tell which are the same one across events. */
  const [known, setKnown] = useState<Awaited<ReturnType<typeof loadTeams>>>([]);
  const [phase, setPhase] = useState<Phase | ''>('');
  const [side, setSide] = useState<Side | ''>('');
  const [tab, setTab] = useState<Tab>(startMatch ? 'replay' : startTab ?? 'teams');
  const [heatKind, setHeatKind] = useState<HeatKind>('breakout');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const heatStage = useRef<Konva.Stage>(null);
  const replayStage = useRef<Konva.Stage>(null);
  const colors = prefs.highContrast ? TEAM_COLOR_HC : TEAM_COLOR;

  const reload = async () => {
    // A practice game shows its own review; real stats never include practice.
    const practice = !!startMatch && (await loadMatch(startMatch))?.tournamentId === PRACTICE_ID;
    const idx = await listMatches(practice);
    const ms = await loadMatches(idx.map((m) => m.id));
    const all = await loadTournaments(practice, true);
    setAll(all);
    const named = all.map((x) => withNames(x, ms));
    setNamed(named);
    setKnown(await loadTeams());
    const joined = await combineSaved(ms, all);
    const lids = new Set<string>();
    ms.forEach((m) => {
      const lid = m.layoutId ?? all.find((x) => x.id === m.tournamentId)?.layoutId;
      if (lid) lids.add(lid);
    });
    const lays: Record<string, Layout> = {};
    const bos: Breakout[] = [];
    for (const id of lids) {
      const l = await loadLayout(id);
      if (l) lays[id] = l;
      bos.push(...(await loadBreakouts(id)));
    }
    setLayouts(lays);
    setBreakouts(bos);
    return { t: all.filter((x) => !x.gone), named, ms, joined };
  };

  useEffect(() => {
    void reload().then(({ t, named, ms, joined }) => {
      const sm = ms.find((m) => m.id === startMatch);
      if (sm) {
        setTourId(sm.tournamentId);
        // The joined game can go by another scout's name for it.
        setMatchKey(joined.find((c) => c.copies.some((m) => m.id === sm.id))?.key ?? sm.key);
      }
      // Opened from an event (Review): that one, not the newest.
      const tour = (sm ? named.find((x) => x.id === sm.tournamentId) : t.find((x) => x.id === startTour)) ?? t[0];
      if (!sm && tour) setTourId(tour.id);
      setTeamId(startTeam(tour, ms, sm));
      // Last, once an event is picked: the season isn't worked out on the way.
      setGames(joined);
    });
  }, []);

  const tour = named.find((t) => t.id === tourId);
  // Worked out only once someone looks at every tournament.
  const season = useMemo(() => (tourId || !games ? undefined : seasonOf(all, known, games.flatMap((c) => c.copies))), [tourId, all, games, known]);
  // Teams by id, across tournaments (season view uses every tournament).
  const teamsById = useMemo(() => {
    const m = new Map<string, { name: string; players: Tournament['teams'][number]['players']; ours?: boolean }>();
    for (const t of named) for (const tm of t.teams) if (!m.has(tm.id)) m.set(tm.id, tm);
    for (const tm of season?.teams ?? []) m.set(tm.id, tm);
    return m;
  }, [named, season]);
  const inScope = combined.filter((c) => (!tourId || c.match.tournamentId === tourId) && (!matchKey || c.key === matchKey));
  const ctx = inScope.map((c) => ({ match: season ? season.match(c.match) : c.match, tour: (season?.tours ?? named).find((t) => t.id === c.match.tournamentId) }));
  const filter: Filter = { teamId: teamId || undefined, opponentId: oppId || undefined, playerId: playerId || undefined, phase: phase === '' ? undefined : phase, side: side || undefined };
  const stats = useMemo(() => computeStats(ctx, filter), [inScope, named, teamId, oppId, playerId, phase, side]);

  /** The bunker at a spot in a game, by name. */
  const placeOf = useMemo(() => {
    const fields = new Map<string, ReturnType<typeof fieldOn>>();
    return (c: { match: Match; tour?: Tournament }, x: number, y: number) => {
      const l = layouts[c.match.layoutId ?? c.tour?.layoutId ?? ''];
      if (l && !fields.has(l.id)) fields.set(l.id, fieldOn(l, library));
      return l && fields.get(l.id)!.name(x, y);
    };
  }, [layouts, library]);
  const facts = useMemo(() => countFacts(ctx, filter, placeOf), [stats, placeOf]);

  const openTeam = (key: string) => go({ name: 'team', team: key, back: { name: 'stats', tab: 'teams', back: self?.name === 'stats' ? self.back : undefined } });

  const pickTour = (id: string) => {
    setTourId(id);
    // Another event has its own games, teams, and players.
    setMatchKey('');
    setTeamId(startTeam(tours.find((t) => t.id === id), combined.map((c) => c.match)));
    setOppId('');
    setPlayerId('');
  };
  const back = self?.name === 'stats' ? self.back : undefined;

  const flash = (t: string) => {
    setToast(t);
    window.setTimeout(() => setToast(null), 2400);
  };

  if (!games) return <div className="loading">Loading stats…</div>;

  const teamChoices = tour ? tour.teams : season?.teams ?? [];
  const team = teamId ? teamsById.get(teamId) : undefined;
  const matchChoices = combined.filter((c) => !tourId || c.match.tournamentId === tourId);
  const tName = (id: string) => teamsById.get(id)?.name ?? '?';
  const selected = matchKey ? combined.find((c) => c.key === matchKey) : undefined;
  const layoutFor = (m?: Match) => {
    const lid = m?.layoutId ?? named.find((x) => x.id === m?.tournamentId)?.layoutId;
    return lid ? layouts[lid] : undefined;
  };
  const heatLayout = layoutFor(selected?.match ?? inScope[0]?.match);
  const unsettled = inScope.reduce((n, c) => n + toSettle(c).length, 0);
  const TABS: Array<[Tab, string]> = [
    ['teams', 'Teams'],
    ['results', 'Results'],
    ['schedule', 'Schedule'],
    ['players', 'Players'],
    ['team', 'Team'],
    ['little', 'Little things'],
    ['heat', 'Heat maps'],
    ['replay', 'Replay'],
    ['combine', `Combine staff logs${unsettled ? ` (${unsettled})` : ''}`],
    ['export', 'Export'],
  ];
  // What the folded filters are set to: the match, else the team, and how many more are on.
  const main = selected ? `${tName(selected.match.teamA)} v ${tName(selected.match.teamB)}` : team?.name ?? 'Filters';
  const more = [selected && teamId, oppId, playerId, phase !== '', side].filter(Boolean).length;
  const filterNote = main + (more ? ` +${more}` : '');
  const boName = (id: string) => (id ? breakouts.find((b) => b.id === id)?.name ?? 'Deleted breakout' : 'Tracked live / none');

  return (
    <div className="stats-page">
      <PageHead
        page="stats"
        title="Stats"
        sub={
          <>
          {back && <PageUp to={UP[back.name]} onClick={onBack} />}
          <PagePick label="Event" text={tour ? [tour.event ?? tour.name, tour.division].filter(Boolean).join(', ') : 'All tournaments'} value={tourId} onChange={pickTour}>
            <option value="">All tournaments (season)</option>
            {tours.map((t) => (
              <option key={t.id} value={t.id}>{t.division ? `${t.event ?? t.name} · ${t.division}` : t.name}</option>
            ))}
          </PagePick>
          </>
        }
      />

      {/* The page itself comes first: its name picks another, and the filters fold behind one button (Rep-B; Goldy, Dec 26). */}
      <div className="st-bar">
        <PagePick filter label="Stats page" text={TABS.find(([k]) => k === tab)![1]} value={tab} onChange={(v) => setTab(v as Tab)}>
          {TABS.map(([k, label]) => (
            <option key={k} value={k}>{label}</option>
          ))}
        </PagePick>
        <button className={'pg-filter' + (filtersOpen ? ' on' : '')} onClick={() => setFiltersOpen(!filtersOpen)} aria-expanded={filtersOpen}>
          <span>{filterNote}</span>
          {LINE_ICON.down}
        </button>
      </div>
      <div className={'filters' + (filtersOpen ? ' open' : '')}>
        <select value={matchKey} onChange={(e) => setMatchKey(e.target.value)}>
          <option value="">All matches</option>
          {matchChoices.map((c) => (
            <option key={c.key} value={c.key}>
              {tName(c.match.teamA)} v {tName(c.match.teamB)}
              {c.match.label ? ` (${c.match.label})` : ''}
            </option>
          ))}
        </select>
        <select value={teamId} onChange={(e) => { setTeamId(e.target.value); setPlayerId(''); }}>
          <option value="">All teams</option>
          {teamChoices.map((t) => (
            <option key={t.id} value={t.id}>{t.name}{t.ours ? ' (us)' : ''}</option>
          ))}
        </select>
        <select value={oppId} onChange={(e) => setOppId(e.target.value)}>
          <option value="">Against anyone</option>
          {teamChoices.filter((t) => t.id !== teamId).map((t) => (
            <option key={t.id} value={t.id}>Against {t.name}</option>
          ))}
        </select>
        {team && (
          <select value={playerId} onChange={(e) => setPlayerId(e.target.value)}>
            <option value="">All players</option>
            {team.players.map((p) => (
              <option key={p.id} value={p.id}>#{p.number} {p.name}</option>
            ))}
          </select>
        )}
        <select value={phase} onChange={(e) => setPhase(e.target.value === '' ? '' : (Number(e.target.value) as Phase))}>
          <option value="">All phases</option>
          {PHASES.map((p, i) => (
            <option key={p} value={i}>{p}</option>
          ))}
        </select>
        <select value={side} onChange={(e) => setSide(e.target.value as Side | '')}>
          <option value="">Either starting side</option>
          <option value="left">Started left</option>
          <option value="right">Started right</option>
        </select>
      </div>

      <div className="stats-body">
        {tab === 'teams' && <TeamsGrid tours={tours} tourId={tourId} matches={combined.map((c) => c.match)} onOpen={openTeam} />}
        {tab === 'schedule' && <ScheduleView tours={tour ? [tour] : tours} />}
        {tab === 'results' && <Results tours={tour ? [tour] : season?.tours ?? tours} teamId={teamId} onTeam={(id) => { setTeamId(id); setPlayerId(''); }} />}
        {tab === 'players' && playerId && stats.players[0] && (
          <PlayerProfile
            r={stats.players[0]}
            heat={stats.heat}
            facts={facts}
            layout={heatLayout}
            library={library}
            onTeam={() => {
              setPlayerId('');
              setTab('team');
            }}
            onAll={() => setPlayerId('')}
          />
        )}
        {tab === 'players' && (
          <PlayersTable
            rows={stats.players}
            onTeam={(name) => openTeam(norm(name))}
            onPick={(r) => {
              setTeamId(r.teamId);
              setPlayerId(r.playerId);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {tab === 'team' &&
          (!stats.team ? (
            <p className="muted pad">Pick a team in the filters above to see team stats.</p>
          ) : (
            <TeamPanel t={stats.team} boName={boName} matches={stats.matches} />
          ))}

        {tab === 'little' && <LittleThings facts={facts} />}

        {tab === 'heat' && (
          <div className="heat-tab">
            <div className="row gap wrap">
              {(Object.keys(HEAT_LABEL) as HeatKind[]).map((k) => (
                <button key={k} className={'btn seg small-btn' + (heatKind === k ? ' on' : '')} onClick={() => setHeatKind(k)}>
                  {HEAT_LABEL[k]}
                </button>
              ))}
              <span className="spacer" />
              <button
                className="btn"
                onClick={() => {
                  const url = heatStage.current?.toDataURL({ pixelRatio: 2 });
                  if (url) void shareDataUrl(`heatmap-${safeName(HEAT_LABEL[heatKind])}.png`, url);
                }}
              >
                Save picture
              </button>
            </div>
            <p className="muted small">
              {stats.heat[heatKind].length} spots from {stats.matches} match{stats.matches === 1 ? '' : 'es'}
              {team ? ` · ${team.name}` : ' · all teams'}. Drawn as if the team started on the left end.
              {heatKind === 'breakout' && ' White dots were shooting while moving.'}
            </p>
            <HeatField stageRef={heatStage} pts={stats.heat[heatKind]} layout={heatLayout} library={library} dots={heatKind === 'breakout'} />
            {heatKind === 'breakout' && heatLayout && <FavoriteBunkers pts={stats.heat.breakout} layout={heatLayout} library={library} />}
          </div>
        )}

        {tab === 'replay' &&
          (selected ? (
            <>
              <div className="row gap">
                <span className="spacer muted small">
                  {selected.copies.length > 1 ? `Combined from ${selected.copies.length} staff logs.` : ''}
                </span>
                <button
                  className="btn"
                  onClick={() => {
                    const url = replayStage.current?.toDataURL({ pixelRatio: 2 });
                    if (url) void shareDataUrl('replay-frame.png', url);
                  }}
                >
                  Save this frame
                </button>
              </div>
              <Replay ref={replayStage} match={selected.match} tour={named.find((t) => t.id === selected.match.tournamentId)} layout={layoutFor(selected.match)} library={library} colors={colors} names={!prefs.hideNames} />
            </>
          ) : (
            <p className="muted pad">Pick one match in the filters above to replay it.</p>
          ))}

        {tab === 'combine' && (
          <CombinePanel
            list={inScope}
            tName={tName}
            onOpen={(key) => go({ name: 'combined', key, back: { name: 'stats', tab: 'combine', tourId, back: self?.name === 'stats' ? self.back : undefined } })}
          />
        )}

        {tab === 'export' && (
          <div className="menu-list export-list">
            <p className="muted small">Everything below uses the filters above.</p>
            <button
              className="btn"
              onClick={async () => {
                const rows = [['Team', 'Number', 'Player', 'Points played', 'Team points', '% points played', 'Credited eliminations', 'Times out', 'K/D', 'Survived', 'Died', 'Avg seconds lived', 'Points timed', 'Avg moments lived (older games)', 'Penalties']];
                for (const r of stats.players) rows.push([r.team, r.number, r.name, String(r.played), String(r.teamPoints), String(pct(r.played, r.teamPoints)), String(r.kills), String(r.deaths), kd(r).toFixed(2), String(r.survived), String(r.died), r.timedPoints ? (r.secsLived / r.timedPoints).toFixed(1) : '', String(r.timedPoints), r.beatPoints ? (r.beatsLived / r.beatPoints).toFixed(1) : '', String(r.penalties)]);
                await shareFile('dodgy-player-stats.csv', csv(rows), 'text/csv');
              }}
            >
              Player stats spreadsheet (.csv)
            </button>
            <button
              className="btn"
              onClick={async () => {
                const rows: Array<Array<string | number | undefined>> = [['Tournament', 'Match', 'Point', 'Winner', 'Phase', 'Moment', 'Player’s step', 'Seconds in', 'Team', 'Number', 'Player', 'Action', 'X ft', 'Y ft', 'Aim X', 'Aim Y', 'Shot by', 'How', 'Penalty', 'Logged by', 'Bunker', 'Note']];
                for (const { match: m, tour: t } of ctx) {
                  const name = (tid: string, pid?: string) => {
                    const p = teamsById.get(tid)?.players.find((x) => x.id === pid);
                    return p ? [p.number, p.name] : ['', ''];
                  };
                  m.points.forEach((p, i) => {
                    // With steps of their own, players are listed one after another: the rows say no order between them.
                    const own = isOwn(p);
                    const evs = own ? onField(p).flatMap((w) => sortEvents(p.events.filter((e) => e.team === w.team && e.player === w.player))) : sortEvents(p.events);
                    for (const e of evs) {
                      const tid = teamIdOf(m, e.team);
                      const [num, nm] = name(tid, e.player);
                      const by = e.by ? name(teamIdOf(m, e.by.team), e.by.player).join(' ') : '';
                      rows.push([t?.name, `${tName(m.teamA)} v ${tName(m.teamB)}`, i + 1, p.winner === 'none' ? 'No point' : p.winner ? tName(teamIdOf(m, p.winner)) : p.tied ? 'Scouts disagree' : '', PHASES[e.phase], own ? '' : e.beat, own ? e.beat : '', secsIn(p, e), tName(tid), num, nm, e.kind + (e.shooting ? ' (shooting)' : e.shot?.way ? ` (${WAY[e.shot.way]})` : ''), e.spotUnknown ? '' : e.x.toFixed(1), e.spotUnknown ? '' : e.y.toFixed(1), e.tx?.toFixed(1), e.ty?.toFixed(1), by, e.cause, e.level ? PENALTY_LABEL[e.level] : '', prefs.staff.find((s) => s.id === e.staff)?.name ?? '', e.spotUnknown ? '' : placeOf({ match: m, tour: t }, e.x, e.y), e.kind === 'note' ? e.text : '']);
                    }
                  });
                }
                await shareFile('dodgy-actions.csv', csv(rows), 'text/csv');
              }}
            >
              Every logged action (.csv)
            </button>
            <button
              className="btn"
              onClick={async () => {
                const mine = inScope.flatMap((c) => c.copies.filter((x) => !x.imported));
                if (!mine.length) {
                  flash('No matches logged on this device in this view.');
                  return;
                }
                const r = await exportMatches(mine, all);
                if (r !== 'cancelled') flash(`${mine.length} match file${mine.length > 1 ? 's' : ''} ready to send`);
                setGames((await reload()).joined);
              }}
            >
              Share my match logs with the other staff
            </button>
            <p className="muted small">Heat map pictures: open Heat maps and tap Save picture.</p>
          </div>
        )}
      </div>
      <Toast text={toast} />
    </div>
  );
}

// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------

/** Longest life first: real time, then moments, then not known. */
const lifeRank = (r: PlayerRow) => {
  const l = lifeOf(r);
  return !l ? -1 : l.by === 'time' ? 1e6 + l.n : l.n;
};
/** When an action was tapped, in seconds since the point began, if that's known. */
const secsIn = (p: Point, e: TrackEvent) => {
  const t = timeOf(p, e);
  return typeof t === 'number' ? (t / 1000).toFixed(1) : '';
};

function PlayersTable({ rows, onPick, onTeam }: { rows: PlayerRow[]; onPick: (r: PlayerRow) => void; onTeam: (name: string) => void }) {
  const [sort, setSort] = useState<'played' | 'kd' | 'pct' | 'life'>('played');
  const sorted = [...rows].sort((a, b) =>
    sort === 'kd' ? kd(b) - kd(a) : sort === 'pct' ? pct(b.played, b.teamPoints) - pct(a.played, a.teamPoints) : sort === 'life' ? lifeRank(b) - lifeRank(a) : b.played - a.played,
  );
  if (!rows.length) return <p className="muted pad">No finished points match these filters yet.</p>;
  const th = (k: typeof sort, label: string) => (
    <th>
      <button className={'th-btn' + (sort === k ? ' on' : '')} onClick={() => setSort(k)}>
        {label}
      </button>
    </th>
  );
  return (
    <div className="table-wrap">
      <div className="table-scroll">
        <table className="stats">
          <thead>
            <tr>
              <th>Player</th>
              <th>Team</th>
              {th('kd', 'K/D')}
              {th('pct', '% points played')}
              {th('played', 'Points')}
              <th>Elims (credited)</th>
              <th>Times out</th>
              <th>Survived / died</th>
              {th('life', 'Life')}
              <th>Lived past breakout</th>
              <th>Penalties</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <tr key={r.teamId + r.playerId}>
                <td>
                  <button className="link-btn" onClick={() => onPick(r)}>
                    <b>#{r.number}</b> {r.name}
                  </button>
                </td>
                <td>
                  <button className="link-btn muted" onClick={() => onTeam(r.team)}>{r.team}</button>
                </td>
                <td className="num-cell big-num">{kd(r).toFixed(2)}</td>
                <td className="num-cell">
                  {enough(r.teamPoints, r.games) ? (
                    <>
                      <div className="mini-bar">
                        <span style={{ width: pct(r.played, r.teamPoints) + '%' }} />
                      </div>
                      {pct(r.played, r.teamPoints)}%
                    </>
                  ) : (
                    <span className="muted">{r.played} of {r.teamPoints}</span>
                  )}
                </td>
                <td className="num-cell">{r.played}</td>
                <td className="num-cell">{r.kills}</td>
                <td className="num-cell">{r.deaths}</td>
                <td className="num-cell">
                  {r.survived} / {r.died}
                </td>
                <td className="num-cell" title={lifeLabel(r)}>{lifeText(r)}{lifeOf(r)?.by === 'moments' && <span className="muted small"> mom.</span>}{lifeOver(r) && <span className="muted small life-over">{lifeOver(r)} pts</span>}</td>
                <td className="num-cell">{enough(r.played, r.games) ? `${pct(r.survivedBreakout, r.played)}%` : <span className="muted">{r.survivedBreakout} of {r.played}</span>}</td>
                <td className="num-cell">{r.penalties}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small pad">
        K/D counts only eliminations where a shooter was credited. Life is how long a player lasted on average, in minutes and seconds. Games scouted before v3.89 count moments instead (mom.), and games scouted from video can’t say, so they show a dash. “1 of 3 pts” means only 1 of their 3 points says, and the rest aren’t in it.
      </p>
    </div>
  );
}

function PlayerProfile({ r, heat, facts, layout, library, onTeam, onAll }: { r: PlayerRow; facts: Partial<Record<Fact, FactTotal>>; heat: ReturnType<typeof computeStats>['heat']; layout?: Layout; library: BunkerType[]; onTeam: () => void; onAll: () => void }) {
  return (
    <div className="profile">
      <div className="row gap wrap">
        <h2 className="spacer">
          #{r.number} {r.name} <span className="muted small">· {r.team}</span>
        </h2>
        <button className="btn" onClick={onTeam}>Team page</button>
        <button className="btn" onClick={onAll}>All players</button>
      </div>
      <div className="tiles">
        <div className="tile">
          <span className="tile-num">{kd(r).toFixed(2)}</span>
          <span className="muted small">K/D ({r.kills} credited / {r.deaths} out)</span>
        </div>
        <PctTile n={r.played} of={r.teamPoints} games={r.games} label="Points played" />
        <div className="tile">
          <span className="tile-num">{r.survived}–{r.died}</span>
          <span className="muted small">Points survived–died</span>
        </div>
        <div className="tile">
          <span className="tile-num">{lifeText(r)}</span>
          <span className="muted small">{lifeLabel(r)}</span>
        </div>
        <div className="tile">
          <span className="tile-num">{r.penalties}</span>
          <span className="muted small">Penalties</span>
        </div>
        {FACTS.map(([k, { total }]) => facts[k] && (
          <div key={k} className="tile">
            <span className="tile-num">{facts[k].n}</span>
            <span className="muted small">{total}</span>
          </div>
        ))}
      </div>
      {!!facts.top?.places.length && <Bars title="Shoots over the top from" rows={facts.top.places} />}
      <div className="profile-maps">
        <div>
          <h4>Where they go off the break ({heat.breakout.length})</h4>
          <HeatField pts={heat.breakout} layout={layout} library={library} dots small />
        </div>
        <div>
          <h4>Where they get shot ({heat.shotAt.length})</h4>
          <HeatField pts={heat.shotAt} layout={layout} library={library} small />
        </div>
      </div>
    </div>
  );
}

const FACTS = Object.entries(FACT_INFO) as Array<[Fact, { total: string }]>;

/** What scouts said by voice, ranked every way it can be. Only what someone said has a card. */
function LittleThings({ facts }: { facts: Partial<Record<Fact, FactTotal>> }) {
  const said = FACTS.flatMap(([k, { total }]) => (facts[k] ? [{ k, total, t: facts[k] }] : []));
  if (!said.length)
    return <p className="muted pad">Nothing called out in these games yet. In Scout, hold to talk and say “Moran pops the top”, “Moran is shooting soup”, or “Moran checked, called clean”.</p>;
  return (
    <>
      {said.map(({ k, total, t }) => (
        <div key={k} className="charts">
          {!!t.players.length && <Bars title={`${total}, by player`} rows={t.players.slice(0, 10)} />}
          {!!t.places.length && <Bars title={`${total}, by bunker`} rows={t.places.slice(0, 10)} note={t.nowhere ? `${t.nowhere} with no known spot` : undefined} />}
          {t.teams.length > 1 && <Bars title={`${total}, by team`} rows={t.teams.slice(0, 10)} />}
        </div>
      ))}
      <p className="muted small">Only what a scout said, top 10 each. A player who isn’t here may still have done it.</p>
    </>
  );
}

function Bars({ title, rows, unit = '', note }: { title: string; rows: Array<{ label: string; value: number; note?: string }>; unit?: string; note?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="chart-card">
      <h4>{title}</h4>
      {rows.map((r) => (
        <div key={r.label} className="bar-row" title={`${r.label}: ${r.value}${unit}`}>
          <span className="bar-label">{r.label}</span>
          <span className="bar-track">
            <span className="bar-fill" style={{ width: (r.value / max) * 100 + '%' }} />
          </span>
          <span className="bar-val">
            {Number.isInteger(r.value) ? r.value : r.value.toFixed(1)}
            {unit}
            {r.note && <span className="muted small"> {r.note}</span>}
          </span>
        </div>
      ))}
      {note && <p className="muted small">{note}</p>}
    </div>
  );
}

function TeamPanel({ t, boName, matches }: { t: NonNullable<ReturnType<typeof computeStats>['team']>; boName: (id: string) => string; matches: number }) {
  return (
    <div className="team-panel">
      <div className="tiles">
        <div className="tile">
          <span className="tile-num">{t.won}–{t.lost}</span>
          <span className="muted small">Points won–lost{t.none ? ` (${t.none} no point)` : ''}{t.tied ? ` (${t.tied} to settle)` : ''}</span>
        </div>
        <div className="tile">
          <span className="tile-num">{pct(t.won, t.points)}%</span>
          <span className="muted small">Points won, {matches} match{matches === 1 ? '' : 'es'}</span>
        </div>
      </div>
      <div className="charts">
        <Bars
          title="Points won by starting side"
          unit="%"
          rows={(['left', 'right'] as Side[]).map((s) => ({ label: s === 'left' ? 'Started left' : 'Started right', value: pct(t.bySide[s].won, t.bySide[s].played), note: `of ${t.bySide[s].played}` }))}
        />
        <Bars title="Points won by breakout" unit="%" rows={Object.entries(t.byBreakout).map(([id, v]) => ({ label: boName(id), value: pct(v.won, v.played), note: `of ${v.played}` }))} />
        <Bars title="Players lost, by phase" rows={PHASES.map((p, i) => ({ label: p, value: t.lostByPhase[i] }))} />
        <Bars title="Opponents eliminated, by phase" rows={PHASES.map((p, i) => ({ label: p, value: t.killedByPhase[i] }))} />
        <Bars title="Players alive at the start of each phase (average)" rows={PHASES.map((p, i) => ({ label: p, value: t.aliveAtPhase[i].n ? t.aliveAtPhase[i].sum / t.aliveAtPhase[i].n : 0, note: t.aliveAtPhase[i].n ? `${t.aliveAtPhase[i].n} pts` : 'not used' }))} />
        <Bars title="Penalties by type" rows={(['minor', 'major', 'gross'] as const).map((k) => ({ label: PENALTY_LABEL[k], value: t.penalties[k] }))} />
        {Object.keys(t.causes).length > 0 && <Bars title="How points ended" rows={Object.entries(t.causes).map(([k, v]) => ({ label: k, value: v }))} />}
      </div>
    </div>
  );
}


function FavoriteBunkers({ pts, layout, library }: { pts: HeatPt[]; layout: Layout; library: BunkerType[] }) {
  const counts = new Map<string, number>();
  for (const p of pts) {
    let best = '';
    let bd = 12;
    for (const b of layout.bunkers) {
      const t = typeById(library, b.typeId);
      if (!t || t.shape === 'startbase') continue;
      const d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d < bd) {
        bd = d;
        best = displayName(b, t) + (b.name ? '' : b.y < 60 ? ' (top)' : ' (bottom)') + (b.x < 75 ? ', own half' : ', far half');
      }
    }
    const k = best || 'Open ground';
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const rows = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  if (!rows.length) return null;
  return <Bars title="Favorite first bunkers (top 5)" rows={rows.map(([label, value]) => ({ label, value }))} />;
}

/** Every game more than one scout logged. Each opens the combined game, where what they disagree on is settled. */
function CombinePanel({ list, tName, onOpen }: { list: Combined[]; tName: (id: string) => string; onOpen: (key: string) => void }) {
  const multi = list.filter((c) => c.copies.length > 1);
  if (!multi.length)
    return (
      <div className="pad">
        <p>No match here has logs from more than one staff member yet.</p>
        <p className="muted small">
          How it works: each staff member logs on their own iPad and taps Share on the match (AirDrop, Messages or Files). On another iPad, tap Import on the Matches screen. Logs of the same game line up by when it was played, or by its name, and
          the logs fill each other’s gaps. More than half wins, and a tie is left out until you pick. Nothing gets overwritten.
        </p>
      </div>
    );
  return (
    <div className="combine">
      {multi.map((c) => {
        const left = toSettle(c).length;
        return (
          <button key={c.key} className="rv-line" onClick={() => onOpen(c.key)}>
            <span className="rv-names">
              {tName(c.match.teamA)} v {tName(c.match.teamB)} {c.match.label ? `(${c.match.label})` : ''}
              <small>{[c.copies.map((x) => x.staffName || 'Someone').join(', '), left ? `${left} to settle` : 'Nothing to settle'].join(' · ')}</small>
            </span>
            <span aria-hidden>›</span>
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------

interface ResultRow {
  id: string;
  name: string;
  ours?: boolean;
  bracket: string;
  played: number;
  won: number;
  lost: number;
  tied: number;
  pf: number;
  pa: number;
}

/** Standings and game scores from the final scores loaded with a tournament (not from tracked points). */
function Results({ tours, teamId, onTeam }: { tours: Tournament[]; teamId: string; onTeam: (id: string) => void }) {
  const [sort, setSort] = useState<'pct' | 'diff' | 'pf' | 'bracket'>('pct');
  const withGames = tours.filter((t) => playedGames(t.games).length);
  if (!withGames.length) {
    return <p className="muted pad">No final scores loaded for this tournament. Results come from the scores that came with it (like World Cup 2021 and 2026); tracked matches show under Players and Team.</p>;
  }
  return (
    <>
      {withGames.map((t) => (
        <ResultsFor key={t.id} tour={t} label={withGames.length > 1 ? (t.division ? `${t.event ?? t.name} · ${t.division}` : t.name) : ''} teamId={teamId} onTeam={onTeam} sort={sort} setSort={setSort} />
      ))}
    </>
  );
}

function ResultsFor({ tour, label, teamId, onTeam, sort, setSort }: { tour: Tournament; label: string; teamId: string; onTeam: (id: string) => void; sort: 'pct' | 'diff' | 'pf' | 'bracket'; setSort: (s: 'pct' | 'diff' | 'pf' | 'bracket') => void }) {
  const rows = useMemo(() => {
    const prelim = (tour.brackets ?? []).filter((b) => b.kind === 'prelim');
    const m = new Map<string, ResultRow>();
    for (const t of tour.teams) m.set(t.id, { id: t.id, name: t.name, ours: t.ours, bracket: prelim.find((b) => b.teamIds.includes(t.id))?.name.replace(/^Bracket /, '') ?? '', played: 0, won: 0, lost: 0, tied: 0, pf: 0, pa: 0 });
    for (const g of playedGames(tour.games)) {
      for (const [id, us, them] of [[g.a, g.sa, g.sb], [g.b, g.sb, g.sa]] as Array<[string, number, number]>) {
        const r = m.get(id);
        if (!r) continue;
        r.played++;
        r.pf += us;
        r.pa += them;
        if (us > them) r.won++;
        else if (us < them) r.lost++;
        else r.tied++;
      }
    }
    return [...m.values()].filter((r) => r.played > 0);
  }, [tour]);
  const pct = (r: ResultRow) => (r.played ? (r.won + r.tied / 2) / r.played : 0);
  const sorted = [...rows].sort((a, b) =>
    sort === 'bracket' ? a.bracket.localeCompare(b.bracket) || pct(b) - pct(a) : sort === 'diff' ? b.pf - b.pa - (a.pf - a.pa) : sort === 'pf' ? b.pf - a.pf : pct(b) - pct(a) || b.pf - b.pa - (a.pf - a.pa),
  );
  const name = (id: string) => tour.teams.find((t) => t.id === id)?.name ?? 'Unknown team';
  const mine = playedGames(tour.games).filter((g) => g.a === teamId || g.b === teamId);
  const picked = tour.teams.find((t) => t.id === teamId);
  const th = (k: typeof sort, text: string) => (
    <th>
      <button className={'th-btn' + (sort === k ? ' on' : '')} onClick={() => setSort(k)}>{text}</button>
    </th>
  );
  return (
    <div className="results">
      {label && <h3>{label}</h3>}
      <p className="muted small">From the final scores loaded with this tournament ({playedGames(tour.games).length} games). Points are game points won and lost.</p>
      {picked && mine.length > 0 && (
        <div className="results-team">
          <h3>{picked.name}</h3>
          <div className="ro-games">
            {mine.map((g, i) => {
              const us = g.a === teamId ? g.sa : g.sb;
              const them = g.a === teamId ? g.sb : g.sa;
              const res = us > them ? 'win' : us < them ? 'loss' : 'tie';
              return (
                <div key={i} className={'ro-game ' + res}>
                  <span className="ro-game-round">{g.round}</span>
                  <span className="ro-game-opp">vs {name(g.a === teamId ? g.b : g.a)}</span>
                  <span className="ro-game-score"><b>{res === 'win' ? 'W' : res === 'loss' ? 'L' : 'T'}</b> {us}–{them}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
      <div className="table-wrap">
        <div className="table-scroll">
          <table className="stats">
            <thead>
              <tr>
                <th>Team</th>
                {th('bracket', 'Bracket')}
                <th>Games</th>
                {th('pct', 'W-L-T')}
                <th>Win %</th>
                {th('pf', 'Points won')}
                <th>Points lost</th>
                {th('diff', '+/-')}
              </tr>
            </thead>
            <tbody>
              {sorted.map((r) => (
                <tr key={r.id} className={r.id === teamId ? 'on' : ''}>
                  <td>
                    <button className="link-btn" onClick={() => onTeam(r.id)}>{r.ours ? <><Ic n="starOn" /> </> : ''}{r.name}</button>
                  </td>
                  <td className="muted">{r.bracket}</td>
                  <td className="num-cell">{r.played}</td>
                  <td className="num-cell big-num">{r.won}-{r.lost}{r.tied ? '-' + r.tied : ''}</td>
                  <td className="num-cell">{Math.round(pct(r) * 100)}%</td>
                  <td className="num-cell">{r.pf}</td>
                  <td className="num-cell">{r.pa}</td>
                  <td className="num-cell">{r.pf - r.pa > 0 ? '+' : ''}{r.pf - r.pa}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
