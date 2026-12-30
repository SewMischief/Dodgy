import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ensureTournament, listEvents, loadEvent, saveEvent } from '../events/store';
import type { TeamTrip, TripList } from '../events/teamTrip';
import type { ChecklistItem, DodgyEvent, EventSummary } from '../events/types';
import { formatDates } from '../lib/marks';
import { listLayouts, loadLayout, type LayoutSummary } from '../lib/store';
import type { Game, Tournament } from '../track/types';
import { homeIconSvg, type HomeIcon } from '../lib/homeIcons';
import FieldThumb from '../sandbox/FieldThumb';
import { setOutdoor, useOutdoor } from '../track/outdoor';
import { isOver, leadEvent, localDay, pickEvent } from '../events/pick';
import { thingsLeft, type Fix, type Left } from '../events/thingsLeft';
import { Ic } from '../lib/lineIcons';
import { usesTeam } from '../plans/gate';
import { useToast } from './Sheet';
import TeamDefault from './TeamDefault';

/**
 * Home follows the current event (docs/restructure-plan.md, section 5): a season strip of events, then either the
 * setting-up view (to-do list and field tools) or, once live, the next game and one big Start tracking button.
 * Nothing here moves by date: only the Go live, Back to setup, and Close out buttons change an event.
 */

// Watchers in the stands (Plan B step 8): its QR maker loads only when the sheet opens.
const WatchersSheet = lazy(() => import('../watch/WatchersSheet'));

const SendToTeam = lazy(() => import('./SendToTeam'));

const STATUS = { setup: 'Setting up', live: 'Live', closed: 'Closed' } as const;
const newId = () => Math.random().toString(36).slice(2, 10);

export type LayoutMode = 'build' | 'plan' | 'review';

export interface EventHomeProps {
  theme: string;
  onLayout: (id: string, mode: LayoutMode) => void;
  onTrack: (tourId?: string) => void;
  onTeam: (key: string) => void;
  onBuild: () => void;
  onNew: () => void;
  /** What the page is about: the event that's next up, a finished one, or with neither, just events. */
  onTitle: (title: string) => void;
  onEvent: (id: string) => void;
  onStats: (tourId?: string, tab?: 'schedule' | 'teams') => void;
  onSandbox: (open?: { id: string; mode: 'make' | 'walk' | 'plan' } | 'shelf') => void;
  /** Live › Field: the layout, view only. */
  onField: (id: string) => void;
  /** Opens a game (or the practice game) in Track. */
  onMatch: (id: string) => void;
  onRules: () => void;
  /** Prep: Rosters (and its Schedule view) for this event's tournament. */
  onRosters: () => void;
  /** Team › Trip. */
  onTrip: () => void;
}

interface Live {
  tour?: Tournament;
  ours?: string;
  next?: Game;
  last?: Game;
  today: Game[];
  /** Today's games finished in Scout, with no score typed in yet. */
  over: Game[];
  plan?: string;
  oppKey?: string;
}

export default function EventHome({ theme, onLayout, onTrack, onTeam, onBuild, onNew, onTitle, onEvent, onStats, onSandbox, onField, onMatch, onRules, onRosters, onTrip }: EventHomeProps) {
  const [list, setList] = useState<EventSummary[] | null>(null);
  const [toast, say] = useToast();
  const [showClosed, setShowClosed] = useState(false);
  const [cur, setCur] = useState<DodgyEvent | null>(null);
  const [main, setMain] = useState<LayoutSummary | null>(null);
  const [live, setLive] = useState<Live | null>(null);
  const [adding, setAdding] = useState('');
  // Prep: what's left, from the event's real data, and the event's layouts.
  const [left, setLeft] = useState<Left[] | null>(null);
  const [layouts, setLayouts] = useState<LayoutSummary[]>([]);
  const [prepTour, setPrepTour] = useState<Tournament | undefined>();
  const [watchers, setWatchers] = useState(false);
  const [sending, setSending] = useState<'send' | 'default'>();

  const load = async (pick?: string) => {
    const l = await listEvents();
    setList(l);
    const c = (pick && l.find((e) => e.id === pick)) || leadEvent(l);
    const e = c ? ((await loadEvent(c.id)) ?? null) : null;
    setCur(e);
    if (e?.layoutIds[0]) {
      setMain((await listLayouts()).find((x) => x.id === e.layoutIds[0]) ?? null);
    } else setMain(null);
  };
  useEffect(() => void load(), []);
  const over = !!cur && isOver(cur);
  const title = !cur ? 'Events' : over ? 'Finished' : 'Next up';
  useEffect(() => onTitle(title), [title]);

  // The team's trips that aren't events here yet, for whoever sends them. Only a device that uses the team's app asks. It
  // also brings what the default button below needs.
  const [theirs, setTheirs] = useState<TripList>();
  const [trips, setTrips] = useState<TeamTrip[]>([]);
  const [bringing, setBringing] = useState(false);
  useEffect(() => {
    if (usesTeam()) void import('../events/teamTournament').then((m) => m.askTeam()).then((a) => a.ok && setTheirs(a.value));
  }, []);
  // Again whenever an event changes: one can be sent as a trip, or renamed.
  const stillToAdd = async () => {
    if (!theirs) return;
    const [{ toAdd }, { loadAllEvents }] = await Promise.all([import('../events/teamTrip'), import('../events/store')]);
    const now = toAdd(theirs, await loadAllEvents(), localDay());
    setTrips((was) => (String(was.map((t) => t.id)) === String(now.map((t) => t.id)) ? was : now));
  };
  useEffect(() => void stillToAdd(), [theirs, list]);
  const addTrip = async (t: TeamTrip) => {
    setBringing(true);
    const [{ eventFromTrip }, { listsFrom, loadTemplates }, { blankEvent }] = await Promise.all([import('../events/fromTrip'), import('../library/store'), import('../events/store')]);
    const e = await eventFromTrip(t, { ...blankEvent(), ...listsFrom((await loadTemplates())[0]) });
    pickEvent(e);
    await load(e.id);
    await stillToAdd();
    setBringing(false);
  };
  // The list starts at the oldest event, so it opens on the trip to add, else on the picked event, else at its end.
  const row = useRef<HTMLDivElement>(null);
  const offers = cur?.status === 'live' ? [] : trips;
  useEffect(() => {
    const [r, card] = [row.current, row.current?.querySelector<HTMLElement>('.add') ?? row.current?.querySelector<HTMLElement>('.on') ?? row.current?.querySelector<HTMLElement>('.ev-card:last-child')];
    if (r && card) r.scrollLeft += card.getBoundingClientRect().right - r.getBoundingClientRect().right + 2;
  }, [!!list, !!cur, cur?.status === 'closed', trips]);

  // Live: the next game for our team from the event's schedule, the last result, and our plan for that opponent.
  useEffect(() => {
    if (!cur || cur.status !== 'live' || !cur.tournamentId) return setLive(null);
    void (async () => {
      const [{ listMatches, loadTournaments }, { loadTeamFile, teamKey }, { scoutedOut }] = await Promise.all([import('../track/store'), import('../track/teams'), import('../track/liveGame')]);
      const tour = (await loadTournaments()).find((t) => t.id === cur.tournamentId);
      const ours = tour?.teams.find((t) => t.ours)?.id;
      const mine = (tour?.games ?? []).filter((g) => g.a === ours || g.b === ours);
      const logs = tour ? await listMatches() : [];
      const over = mine.filter((g) => g.upcoming && scoutedOut(logs, tour!, g));
      const next = mine.find((g) => g.upcoming && !over.includes(g));
      const last = [...mine].reverse().find((g) => !g.upcoming);
      const day = next?.day;
      const today = mine.filter((g) => (day ? g.day === day : g.upcoming)).slice(0, 6);
      const opp = next && tour?.teams.find((t) => t.id === (next.a === ours ? next.b : next.a));
      const oppKey = opp && teamKey(opp);
      const plan = oppKey ? (await loadTeamFile(oppKey)).plan : undefined;
      setLive({ tour, ours, next, last, today, over, plan, oppKey });
    })();
  }, [cur]);

  useEffect(() => {
    if (!cur || cur.status === 'live') return setLeft(null);
    void (async () => {
      const [{ loadTournaments }, { loadTeams }, { eitherOf, needsLink }] = await Promise.all([import('../track/store'), import('../library/store'), import('../library/roster')]);
      const lay = cur.layoutIds[0] ? await loadLayout(cur.layoutIds[0]) : undefined;
      const tour = cur.tournamentId ? (await loadTournaments()).find((t) => t.id === cur.tournamentId) : undefined;
      setPrepTour(tour);
      setLeft(thingsLeft({ main: lay && { bunkers: lay.bunkers.length, breakouts: (lay.marks ?? []).filter((m) => m.layer === 'breakout').length }, tour, either: tour?.teams.some(needsLink) ? eitherOf(tour, await loadTeams()) : [] }));
      const all = await listLayouts();
      setLayouts(cur.layoutIds.map((id) => all.find((l) => l.id === id)).filter((l): l is LayoutSummary => !!l));
    })();
  }, [cur]);
  const fix = async (f: Fix) => {
    if (!cur) return;
    if (f === 'add-layout') return onBuild();
    if (f === 'build' || f === 'plan') return main && onLayout(main.id, f);
    // Rosters and Schedule open on this event's tournament (made now if the event has none yet).
    const e = await ensureTournament(cur);
    localStorage.setItem('dodgy:rosters:tour', e.tournamentId!);
    localStorage.setItem('dodgy:rosters:view', f === 'schedule' ? 'schedule' : 'list');
    onRosters();
  };
  const share = async (id: string) => {
    const { shareLayoutFile } = await import('../lib/share');
    const l = await loadLayout(id);
    if (l) await shareLayoutFile(l);
  };

  const trackNext = async () => {
    const { trackGame } = await import('../track/liveActions');
    const id = cur?.tournamentId && live?.next ? await trackGame(cur.tournamentId, live.next) : undefined;
    if (id) onMatch(id);
    else onTrack(cur?.tournamentId);
  };
  // A pretend game on this event's layout: nothing in it reaches stats, the Library, or Close out.
  const practice = async () => onMatch(await (await import('../track/liveActions')).startPractice(cur?.layoutIds[0]));

  const save = async (e: DodgyEvent) => {
    let next = { ...e, updatedAt: Date.now() };
    // Going live: the event needs its tournament, so Track and the live Home have games to show.
    if (next.status === 'live') next = await ensureTournament(next);
    const before = (await loadEvent(e.id))?.status;
    await saveEvent(next);
    if (before !== next.status) {
      try {
        await (await import('../archive/store')).statusChanged(next.id, before, next.status);
      } catch (err) {
        say((err as Error).message);
        next = (await loadEvent(e.id)) ?? next;
      }
      if (next.status === 'closed' && before !== 'closed' && next.layoutIds.length) say('Closed. Its layouts stay in Fields.');
    }
    setCur(next);
    setList(await listEvents());
  };
  const choose = (e: EventSummary) => {
    pickEvent(e);
    void load(e.id);
  };
  /** A send can finish after another event was picked. */
  const sent = (e: DodgyEvent) => {
    setCur((c) => (c?.id === e.id ? e : c));
    void listEvents().then(setList);
  };
  const setStatus = (status: DodgyEvent['status']) =>
    cur && void save({ ...cur, status, liveAt: status === 'live' ? Date.now() : cur.liveAt, closedAt: status === 'closed' ? Date.now() : cur.closedAt });
  const tick = (item: ChecklistItem) =>
    cur && void save({ ...cur, checklist: cur.checklist.map((c) => (c.id === item.id ? { ...c, done: !c.done, doneAt: c.done ? undefined : Date.now() } : c)) });
  const add = () => {
    if (!cur || !adding.trim()) return;
    void save({ ...cur, checklist: [...cur.checklist, { id: newId(), text: adding.trim() }] });
    setAdding('');
  };

  const pin = (kind: string) => {
    if (!cur) return;
    const main = cur.layoutIds[0];
    if (kind === 'walk3d' && main) (cur.status === 'live' ? onField(main) : onLayout(main, 'review'));
    else if (kind === 'breakout' && main) onLayout(main, 'plan');
    else if (kind === 'layout' && main) onLayout(main, 'build');
    else if (kind === 'schedule') onStats(cur.tournamentId, 'schedule');
    else if (kind === 'stats') onStats(cur.tournamentId);
    else if (kind === 'team' && live?.oppKey) onTeam(live.oppKey);
    else onEvent(cur.id);
  };
  const Icon = ({ icon }: { icon: HomeIcon }) => <span className="ev-icon" aria-hidden dangerouslySetInnerHTML={{ __html: homeIconSvg(icon, theme) }} />;
  const team = (id?: string) => live?.tour?.teams.find((t) => t.id === id)?.name ?? '?';
  const vs = (g?: Game) => (g ? team(g.a === live?.ours ? g.b : g.a) : '');
  const score = (g: Game) => {
    const us = g.a === live?.ours ? g.sa : g.sb;
    const them = g.a === live?.ours ? g.sb : g.sa;
    return { text: `${us}–${them}`, won: us > them };
  };
  const done = cur ? cur.checklist.filter((c) => c.done).length : 0;
  const strip = useMemo(() => (list ?? []).filter((e) => e.status !== 'closed'), [list]);
  const closed = useMemo(() => (list ?? []).filter((e) => e.status === 'closed').reverse(), [list]);
  if (!list) return <div className="ev-home" />;
  const card = (e: EventSummary) => (
    <button key={e.id} role="listitem" className={'ev-card' + (e.id === cur?.id ? ' on' : '') + ' ' + e.status} onClick={() => choose(e)}>
      <b>{e.name}</b>
      <span>{formatDates(e.start, e.end) || 'No dates yet'}</span>
      <em className={'event-chip ' + e.status}>{e.status === 'setup' && isOver(e) ? 'Finished' : STATUS[e.status]}</em>
    </button>
  );

  return (
    <div className="ev-home">
      {toast}
      {strip.length + offers.length > 0 && (
        <div className="ev-strip" ref={row} role="list" aria-label="Events">
          {strip.map(card)}
          {offers.map((t) => (
            <button key={t.id} role="listitem" className="ev-card add" disabled={bringing} onClick={() => void addTrip(t)}>
              <b>{t.name}</b>
              <span>{formatDates(t.start || undefined, t.end || undefined) || 'From Team › Trip'}</span>
              <em className="event-chip"><Ic n="plus" /> Add it here</em>
            </button>
          ))}
        </div>
      )}
      {closed.length > 0 && (
        <details className="ev-closed" open={showClosed || cur?.status === 'closed'} onToggle={(x) => setShowClosed(x.currentTarget.open)}>
          <summary>Closed <span className="muted small">{closed.length}</span></summary>
          <div className="ev-strip" role="list" aria-label="Closed events">{closed.map(card)}</div>
        </details>
      )}

      {cur && (cur.shortcuts?.pins?.length ?? 0) > 0 && (
        <div className="ev-pins" aria-label="Pinned">
          {cur.shortcuts!.pins.map((p) => (
            <button key={p.kind} className="btn ev-pin" onClick={() => pin(p.kind)}>{p.label.replace(/^\W+/, '')}</button>
          ))}
        </div>
      )}

      {!cur ? (
        <div className="ev-main">
        <div className="ev-panel ev-none">
          <h2>{list.length ? 'Nothing coming up' : 'No event yet'}</h2>
          <p className="muted">{list.length ? 'Finished events are above. Tap one to open it, or start the next one.' : 'Start one with +: name it, add its layout, and it shows up here with its to-do list.'}</p>
          <button className="btn primary big" onClick={onNew}>+ New event</button>
        </div>
          <SandboxPanel theme={theme} onSandbox={onSandbox} />
        </div>
      ) : cur.status === 'live' ? (
        <div className="ev-main">
          <section className="ev-panel ev-event">
            <div className="ev-kicker"><Ic n="dot" /> Live · {cur.name}</div>
            {live?.next ? (
              <>
                <h2 className="ev-title">Next: vs {vs(live.next)}</h2>
                <p className="muted">{[live.next.day, live.next.time, live.next.field, live.next.round].filter(Boolean).join(' · ')}</p>
              </>
            ) : (
              <h2 className="ev-title">{live?.tour ? 'No games left on the schedule' : 'No schedule for this event yet'}</h2>
            )}
            {live?.last && (
              <p>
                Last game: vs {vs(live.last)} <em className={score(live.last).won ? 'qi-w' : 'qi-l'}>{score(live.last).won ? 'W' : 'L'} {score(live.last).text}</em>
              </p>
            )}
            {live?.plan && (
              <div className="ev-plan">
                <span className="ev-kicker">Our plan</span>
                <p>{live.plan}</p>
              </div>
            )}
            {/* One tap: this device's copy of the next game, with both teams filled in (or a new one). */}
            <button className="btn primary big ev-go" onClick={() => void trackNext()}>{live?.next ? <><Ic n="play" /> Track this game: vs {vs(live.next)}</> : <><Ic n="play" /> Start tracking</>}</button>
            <div className="row gap wrap ev-live-tools">
              {main && <button className="btn" onClick={() => onField(main.id)}>Field view</button>}
              <button className="btn" onClick={onRules}>Rule help</button>
              <button className="btn" onClick={() => void practice()}>Practice game</button>
              {(live?.tour?.games?.length ?? 0) > 0 && <button className="btn" onClick={() => setWatchers(true)}>Watchers</button>}
              <OutdoorSwitch />
            </div>
            <div className="row gap wrap">
              {live?.next && live.oppKey && <button className="btn" onClick={() => onTeam(live.oppKey!)}>{vs(live.next)}’s page</button>}
              <button className="btn" onClick={() => setStatus('setup')}>Back to setup</button>
              {live?.tour && !live.next && <button className="btn" onClick={() => setStatus('closed')}><Ic n="check" /> Close out</button>}
            </div>
            <div className="ev-today">
              <span className="ev-kicker">Today’s games</span>
              {live?.today.length ? (
                <ul className="ev-games">
                  {live.today.map((g, i) => (
                    <li key={i}>
                      <span className="muted">{[g.time, g.field].filter(Boolean).join(' · ') || g.round}</span>
                      <b>vs {vs(g)}</b>
                      {live.over.includes(g) ? <em className="muted">Done</em> : g.upcoming ? <em className="qi-next">Next</em> : <em className={score(g).won ? 'qi-w' : 'qi-l'}>{score(g).won ? 'W' : 'L'} {score(g).text}</em>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted small">Add the schedule in Build › Rosters › Schedule.</p>
              )}
            </div>
          </section>
          <SandboxPanel theme={theme} onSandbox={onSandbox} />
        </div>
      ) : (
        <div className="ev-main">
          <section className="ev-panel ev-event">
            <div className="row">
              <div className="ev-kicker">{cur.status === 'closed' ? 'Closed' : over ? 'Finished' : 'Setting up · you’re filling it in'}</div>
              <span className="spacer" />
              {cur.checklist.length > 0 && <span className="event-chip">{done} of {cur.checklist.length} ready</span>}
            </div>
            <h2 className="ev-title">{cur.name}</h2>
            <p className="muted">{[formatDates(cur.start, cur.end), cur.place].filter(Boolean).join(' · ') || 'No dates yet'}</p>
            {cur.status !== 'closed' && left && (
              <div className={'ev-left' + (left.length ? '' : ' ready')}>
                <b>{left.length ? `${left.length} ${left.length === 1 ? 'thing' : 'things'} left` : <><Ic n="check" /> Layout, rosters, and schedule are set</>}</b>
                {left.map((x) => (
                  <button key={x.id} className="ev-left-item" onClick={() => void fix(x.fix)}>
                    <span>{x.text}{x.detail && <span className="muted small"> · {x.detail}</span>}</span>
                    <span aria-hidden>›</span>
                  </button>
                ))}
              </div>
            )}
            <div className="ev-kicker">To-do list</div>
            <ul className="ev-todo">
              {cur.checklist.filter((c) => !c.done).map((c) => (
                <li key={c.id}>
                  <button className="ev-check" onClick={() => tick(c)} aria-label={'Done: ' + c.text}>{c.done ? <Ic n="check" /> : ''}</button>
                  <span>{c.text}</span>
                </li>
              ))}
              {cur.checklist.length > 0 && done === cur.checklist.length && <li className="muted">Everything’s ready.</li>}
              {cur.checklist.length === 0 && <li className="muted">Nothing on the list yet. Add what this event needs.</li>}
            </ul>
            <div className="row gap">
              <input className="text-input" placeholder="Add a to-do" value={adding} onChange={(e) => setAdding(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
              <button className="btn" disabled={!adding.trim()} onClick={add}>Add</button>
            </div>
            {done > 0 && (
              <details className="ev-done">
                <summary>Done ({done})</summary>
                <ul className="ev-todo">
                  {cur.checklist.filter((c) => c.done).map((c) => (
                    <li key={c.id} className="done">
                      <button className="ev-check on" onClick={() => tick(c)} aria-label={'Not done: ' + c.text}><Ic n="check" /></button>
                      <span>{c.text}</span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <div className="ev-kicker">Layouts</div>
            {layouts.length ? (
              <ul className="ev-layouts">
                {layouts.map((l, i) => (
                  <li key={l.id}>
                    <b>{l.name}{i === 0 && <span className="muted small"> · main field</span>}</b>
                    <span className="ev-ltools">
                      <button className="btn" onClick={() => onLayout(l.id, 'build')}><Icon icon="build" /> Build</button>
                      <button className="btn" onClick={() => onLayout(l.id, 'plan')}><Icon icon="play" /> Plan</button>
                      <button className="btn" onClick={() => onLayout(l.id, 'review')}><Icon icon="review" /> 3D walk</button>
                      <button className="btn" onClick={() => void share(l.id)}><Ic n="share" /> Share</button>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="ev-tools"><button className="btn" onClick={onBuild}><Icon icon="build" /> Add the layout</button></div>
            )}
            {cur.status !== 'closed' && (prepTour?.games?.length ?? 0) > 0 && (
              <button className="btn" onClick={() => setWatchers(true)}>Watchers in the stands: QR codes and links</button>
            )}
            {cur.status !== 'closed' && (
              <>
                <button className="btn" onClick={() => setSending('send')}><Ic n="share" /> Send to team</button>
                <TeamDefault event={cur} onLook={() => setSending('default')} say={say} />
              </>
            )}
            <div className="row gap ev-actions">
              <button className="btn" onClick={() => onEvent(cur.id)}>Open the event ›</button>
              {cur.status === 'closed' ? (
                <button className="btn primary" onClick={() => setStatus('setup')}>Reopen</button>
              ) : (
                <>
                  <button className="btn" onClick={() => setStatus('closed')}><Ic n="check" /> Close out</button>
                  <button className="btn primary go-live" onClick={() => setStatus('live')}><Ic n="dot" /> Go live for the weekend</button>
                </>
              )}
            </div>
          </section>
          <SandboxPanel theme={theme} onSandbox={onSandbox} />
        </div>
      )}
      {sending && cur && (
        <Suspense fallback={null}>
          <SendToTeam event={cur} asDefault={sending === 'default'} onEvent={sent} onTrip={onTrip} onClose={() => setSending(undefined)} />
        </Suspense>
      )}
      {watchers && (live?.tour ?? prepTour) && (
        <Suspense fallback={null}>
          <WatchersSheet tour={(live?.tour ?? prepTour)!} onClose={() => setWatchers(false)} />
        </Suspense>
      )}
    </div>
  );
}


/** The Sandbox's own section on Home: your last fields, + New field, and Open the Sandbox. */
function SandboxPanel({ theme, onSandbox }: { theme: string; onSandbox: EventHomeProps['onSandbox'] }) {
  const [fields, setFields] = useState<LayoutSummary[] | null>(null);
  useEffect(() => void import('../sandbox/store').then(({ listFields }) => listFields().then((l) => setFields(l.free))), []);
  const newOne = () => void import('../sandbox/store').then(({ newField }) => newField().then((id) => onSandbox({ id, mode: 'make' })));
  return (
    <section className="ev-panel sb-panel">
      <button className="sb-panel-head" onClick={() => onSandbox()}>
        <span className="ev-icon" aria-hidden dangerouslySetInnerHTML={{ __html: homeIconSvg('sandbox', theme) }} />
        <span>
          <b>Fields</b>
          <span className="muted">Just play: make a field, walk it, plan on it</span>
        </span>
      </button>
      <span className="ev-kicker">Your last fields</span>
      <div className="sb-recent">
        {(fields ?? []).slice(0, 2).map((f) => (
          <button key={f.id} className="sb-recent-card" onClick={() => onSandbox({ id: f.id, mode: 'walk' })}>
            <FieldThumb id={f.id} />
            <b>{f.name}</b>
          </button>
        ))}
        <button className="sb-recent-card add" onClick={newOne}>+ New field</button>
      </div>
      <div className="row gap">
        <button className="btn primary" onClick={newOne}>+ New field</button>
        <button className="btn" onClick={() => onSandbox()}>Open Fields ›</button>
      </div>
    </section>
  );
}


/** The outdoor look: high contrast for bright sun, on Live, Track, and Stats (one switch, remembered). */
function OutdoorSwitch() {
  const on = useOutdoor();
  return (
    <button className={'btn' + (on ? ' on' : '')} aria-pressed={on} onClick={() => void setOutdoor(!on)}>
      Outdoor look{on ? ': on' : ''}
    </button>
  );
}
