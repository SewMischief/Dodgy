import { useEffect, useState } from 'react';
import PageHead, { PagePick, PageUp } from './PageHead';
import { useDodgyItems } from './DodgyMenu';
import { SECTION_ICON } from '../lib/sectionIcons';
import { DEFAULT_SHORTCUTS, ensureTournament, loadEvent, saveEvent, saveEventInfo } from '../events/store';
import type { DodgyEvent, EventShortcuts } from '../events/types';
import { formatDates } from '../lib/marks';
import { listLayouts, type LayoutSummary } from '../lib/store';
import { LOOKS } from '../lib/look';
import type { ViewStyle } from '../lib/types';
import type { LayoutMode } from './EventHome';
import { Ic } from '../lib/lineIcons';
import { useToast } from './Sheet';

/**
 * One event's own page (docs/restructure-plan.md, section 3): Overview, Layouts, Teams, Schedule, Track, Stats,
 * Notes, and Shortcuts. Teams, Schedule, Track, and Stats open the screens that already do those jobs, for this
 * event's tournament.
 */

type Tab = 'overview' | 'layouts' | 'notes' | 'shortcuts';
/** The pages kept here; Teams, Schedule, Scout, and Stats are in the Dodgy menu. */
const PAGES: Record<Tab, string> = { overview: 'Overview', layouts: 'Layouts', notes: 'Notes', shortcuts: 'Shortcuts' };
const STATUS = { setup: 'Setting up', live: 'Live', closed: 'Closed' } as const;

const OPEN_TO: { id: EventShortcuts['openTo']; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'event', label: 'This event’s page' },
  { id: 'track-next', label: 'Track, ready for the next game' },
  { id: 'walk3d', label: 'Walk the main field' },
  { id: 'schedule', label: 'The schedule' },
];

/** Pages that can be pinned to Home while this event is current (up to 4). */
export const PIN_CHOICES: EventShortcuts['pins'] = [
  { kind: 'walk3d', label: 'Walk the field' },
  { kind: 'breakout', label: 'Plan breakouts' },
  { kind: 'schedule', label: 'Schedule' },
  { kind: 'stats', label: 'Stats' },
  { kind: 'team', label: 'Next opponent' },
  { kind: 'layout', label: 'Edit the layout' },
];

export interface EventScreenProps {
  eventId: string;
  onLayout: (id: string, mode: LayoutMode) => void;
  onTrack: (tourId?: string) => void;
  onStats: (tourId?: string, tab?: 'schedule' | 'teams') => void;
  onRosters: () => void;
  onBuild: () => void;
  onBack: () => void;
}

export default function EventScreen({ eventId, onLayout, onTrack, onStats, onRosters, onBuild, onBack }: EventScreenProps) {
  const [e, setE] = useState<DodgyEvent | null>(null);
  const [toast, say] = useToast();
  const [layouts, setLayouts] = useState<LayoutSummary[]>([]);
  const [tab, setTab] = useState<Tab>('overview');
  const [notes, setNotes] = useState('');
  useEffect(() => {
    void loadEvent(eventId).then((x) => {
      setE(x ?? null);
      setNotes(x?.notes ?? '');
    });
    void listLayouts().then(setLayouts);
  }, [eventId]);
  useDodgyItems(
    e && [
      {
        key: 'teams',
        label: 'Teams',
        icon: SECTION_ICON.rosters,
        onClick: () =>
          withTour((id) => {
            // Rosters opens on this event's tournament.
            if (id) localStorage.setItem('dodgy:rosters:tour', id);
            onRosters();
          }),
      },
      { key: 'schedule', label: 'Schedule', icon: SECTION_ICON.events, onClick: () => withTour((id) => onStats(id, 'schedule')) },
      { key: 'scout', label: 'Scout', icon: SECTION_ICON.scout, onClick: () => withTour((id) => onTrack(id)) },
      { key: 'stats', label: 'Stats', icon: SECTION_ICON.stats, onClick: () => withTour((id) => onStats(id)) },
    ],
  );
  if (!e) return <div className="home" />;

  const save = async (next: DodgyEvent) => {
    const before = e.status;
    if (next.status === 'live' && before !== 'live') next = await ensureTournament(next);
    setE(next);
    await saveEvent({ ...next, updatedAt: Date.now() });
    if (before !== next.status) {
      try {
        await (await import('../archive/store')).statusChanged(next.id, before, next.status);
      } catch (err) {
        say((err as Error).message);
        setE((await loadEvent(next.id)) ?? next);
      }
      void listLayouts().then(setLayouts);
    }
  };
  const sc: EventShortcuts = { ...DEFAULT_SHORTCUTS, ...e.shortcuts };
  const setSc = (patch: Partial<EventShortcuts>) => void save({ ...e, shortcuts: { ...sc, ...patch } });
  const mine = e.layoutIds.map((id) => layouts.find((l) => l.id === id)).filter((x): x is LayoutSummary => !!x);
  const done = e.checklist.filter((c) => c.done).length;
  // Teams, Schedule, Track, and Stats all work on this event's tournament: made (or found by name) on first use.
  const withTour = (go: (id: string | undefined) => void) =>
    void ensureTournament(e).then((n) => {
      setE(n);
      go(n.tournamentId);
    });
  const status = (s: DodgyEvent['status']) => void save({ ...e, status: s, liveAt: s === 'live' ? Date.now() : e.liveAt, closedAt: s === 'closed' ? Date.now() : e.closedAt });

  return (
    <div className="home event-screen">
      {toast}
      <PageHead page="event" title={e.name} sub={<PageUp to="Events" onClick={onBack} />} />
      <p className="muted ev-when">{[formatDates(e.start, e.end), e.place].filter(Boolean).join(' · ') || 'No dates yet'} <span className={'event-chip ' + e.status}>{STATUS[e.status]}</span></p>

      <PagePick filter label="Event page" text={PAGES[tab]} value={tab} onChange={(v) => setTab(v as Tab)}>
        {(Object.keys(PAGES) as Tab[]).map((k) => <option key={k} value={k}>{PAGES[k]}</option>)}
      </PagePick>


      {tab === 'overview' && (
        <div className="ev-main">
          <section className="ev-panel">
            <span className="ev-kicker">Ready check</span>
            <h2 className="ev-title">{e.checklist.length ? `${done} of ${e.checklist.length} ready` : 'No to-do list yet'}</h2>
            <ul className="ev-todo">
              {e.checklist.map((c) => (
                <li key={c.id} className={c.done ? 'done' : ''}>
                  <button className={'ev-check' + (c.done ? ' on' : '')} onClick={() => void save({ ...e, checklist: e.checklist.map((x) => (x.id === c.id ? { ...x, done: !x.done, doneAt: x.done ? undefined : Date.now() } : x)) })}>{c.done ? <Ic n="check" /> : ''}</button>
                  <span>{c.text}</span>
                  <button className="link-btn danger-text" onClick={() => void save({ ...e, checklist: e.checklist.filter((x) => x.id !== c.id) })}>Remove</button>
                </li>
              ))}
            </ul>
            <p className="muted small">Add to-dos from Home.</p>
          </section>
          <section className="ev-panel">
            <span className="ev-kicker">Status</span>
            <p>The status never changes by date, only when you tap one of these. After its last day, an event stops being next up.</p>
            <div className="row gap wrap">
              {e.status !== 'live' && <button className="btn primary" onClick={() => status('live')}><Ic n="dot" /> Go live</button>}
              {e.status !== 'setup' && <button className="btn" onClick={() => status('setup')}>Back to setup</button>}
              {e.status !== 'closed' && <button className="btn" onClick={() => status('closed')}><Ic n="check" /> Close out</button>}
            </div>
            <button className="btn" onClick={onBuild}>Name, place, and dates (in Event setup)</button>
          </section>
        </div>
      )}

      {tab === 'layouts' && (
        <div className="ev-panel">
          {mine.length === 0 && <p className="muted">No layouts in this event yet. Add one in Event setup.</p>}
          <ul className="ev-layouts">
            {mine.map((l, i) => (
              <li key={l.id}>
                <span>
                  <b>{l.name}</b> {i === 0 && <em className="event-chip">Main field</em>}
                  <span className="muted small"> · {l.count} bunkers</span>
                </span>
                <span className="row gap">
                  <button className="btn" onClick={() => onLayout(l.id, 'build')}>Edit</button>
                  <button className="btn" onClick={() => onLayout(l.id, 'plan')}>Plan</button>
                  <button className="btn" onClick={() => onLayout(l.id, 'review')}>Review</button>
                </span>
              </li>
            ))}
          </ul>
          <button className="btn" onClick={onBuild}>+ Add or move layouts (in Event setup)</button>
        </div>
      )}

      {tab === 'notes' && (
        <div className="ev-panel">
          <span className="ev-kicker">Event notes</span>
          <textarea className="text-input" rows={10} value={notes} onChange={(x) => setNotes(x.target.value)} onBlur={() => void saveEventInfo({ ...e, notes }).then(setE)} placeholder="Anything about this event: field, weather, hotel, reminders." />
          <p className="muted small">Saved when you tap away. These are the same notes as the layout’s tournament notes.</p>
        </div>
      )}

      {tab === 'shortcuts' && (
        <div className="ev-main">
          <section className="ev-panel">
            <span className="ev-kicker">While this event is live</span>
            <label className="field-label">Open the app to</label>
            <select className="text-input" value={sc.openTo} onChange={(x) => setSc({ openTo: x.target.value as EventShortcuts['openTo'] })}>
              {OPEN_TO.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
            <p className="muted small">Only when the app starts fresh. The house button always goes Home.</p>
            <label className="row gap">
              <input type="checkbox" checked={sc.field.keepAwake} onChange={(x) => setSc({ field: { ...sc.field, keepAwake: x.target.checked } })} />
              Keep the screen awake
            </label>
            <label className="field-label">Field-side theme</label>
            <select className="text-input" value={sc.field.sunTheme ?? ''} onChange={(x) => setSc({ field: { ...sc.field, sunTheme: (x.target.value || undefined) as ViewStyle | undefined } })}>
              <option value="">My own theme</option>
              {LOOKS.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
            <p className="muted small">Switches only while live, then your own theme comes back.</p>
          </section>
          <section className="ev-panel">
            <span className="ev-kicker">Pinned on Home (up to 4)</span>
            {PIN_CHOICES.map((p) => {
              const on = sc.pins.some((x) => x.kind === p.kind);
              return (
                <label key={p.kind} className="row gap">
                  <input type="checkbox" checked={on} disabled={!on && sc.pins.length >= 4} onChange={() => setSc({ pins: on ? sc.pins.filter((x) => x.kind !== p.kind) : [...sc.pins, p] })} />
                  {p.label}
                </label>
              );
            })}
          </section>
        </div>
      )}
    </div>
  );
}
