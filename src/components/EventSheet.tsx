import { useEffect, useState } from 'react';
import { loadAllEvents } from '../events/store';
import { listTrips, notHere, offered, whyNot, type TeamTrip } from '../events/teamTrip';
import type { DodgyEvent, EventStatus } from '../events/types';
import { listsFrom, loadTemplates } from '../library/store';
import type { EventTemplate } from '../library/types';
import { formatDates } from '../lib/marks';
import { nameWithYear } from '../lib/names';
import { usesTeam } from '../plans/gate';
import { Sheet } from './Sheet';
import { Ic } from '../lib/lineIcons';

export const STATUS: Record<EventStatus, string> = { setup: 'Setting up', live: 'Live', closed: 'Closed' };

/** An event's details and its status. Status only ever changes with these buttons, never by date. */
export default function EventSheet({
  event,
  isNew,
  onSave,
  onDelete,
  onTeam,
  onClose,
}: {
  event: DodgyEvent;
  isNew: boolean;
  onSave: (e: DodgyEvent) => void;
  /** Not offered for a new event. */
  onDelete?: (e: DodgyEvent) => void;
  /** Team, to sign in. */
  onTeam: () => void;
  onClose: () => void;
}) {
  const [e, setE] = useState(event);
  const set = (patch: Partial<DodgyEvent>) => setE({ ...e, ...patch });
  const status = (s: EventStatus) => onSave({ ...e, status: s, liveAt: s === 'live' ? Date.now() : e.liveAt, closedAt: s === 'closed' ? Date.now() : e.closedAt });
  const shown = e.name.trim() ? nameWithYear(e.name, e.start) : '';
  // A new event can start from a Library template: its to-do and packing lists fill in.
  const [templates, setTemplates] = useState<EventTemplate[]>([]);
  const [tpl, setTpl] = useState('');
  useEffect(() => {
    if (!isNew) return;
    void loadTemplates().then((t) => {
      setTemplates(t);
      if (t[0]) applyTemplate(t[0]);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isNew]);
  // Or from one of the team's trips that isn't here yet. Only a device that uses the team's app asks for them.
  const [trips, setTrips] = useState<TeamTrip[] | undefined>(() => (isNew && usesTeam() ? undefined : []));
  /** Why there's none to pick. A teammate isn't told of trips that aren't theirs to see yet. */
  const [why, setWhy] = useState(isNew && !usesTeam() ? 'sign in' : '');
  const [making, setMaking] = useState(false);
  useEffect(() => {
    if (trips) return;
    void Promise.all([listTrips(), loadAllEvents()]).then(([a, events]) => {
      const list = a.ok ? notHere(offered(a.value), events) : [];
      setTrips(list);
      if (!a.ok) setWhy(a.status === 401 ? 'sign in' : whyNot(a));
      else if (!list.length && a.value.canSend) setWhy(a.value.trips.length ? 'Every trip is here already.' : 'There’s nothing on Team › Trip yet.');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const fromTrip = async (t: TeamTrip) => {
    setMaking(true);
    onSave(await (await import('../events/fromTrip')).eventFromTrip(t, e));
  };
  function applyTemplate(t: EventTemplate | undefined) {
    setTpl(t?.id ?? '');
    setE((cur) => ({ ...cur, ...listsFrom(t) }));
  }
  return (
    <Sheet title={isNew ? 'New event' : 'Event info'} onClose={onClose}>
      {(trips?.length !== 0 || why) && (
        <div className="event-pick from-trip">
          <span className="field-label">From Team › Trip</span>
          {/* Its place is kept while asking, so the form doesn't move under a finger. */}
          {!trips && <button className="btn big" disabled>Looking…</button>}
          {why && (why === 'sign in' ? <button className="btn big" onClick={onTeam}>Open Team to sign in</button> : <p className="muted small">{why}</p>)}
          {trips?.map((t) => (
            <button key={t.id} className="btn big" disabled={making} onClick={() => void fromTrip(t)}>
              {t.name}
              <span className="event-line">{[formatDates(t.start || undefined, t.end || undefined), t.teams.length > 0 && `${t.teams.length} teams`].filter(Boolean).join(' · ')}</span>
            </button>
          ))}
        </div>
      )}
      <div className="form-grid">
        {isNew && templates.length > 0 && (
          <>
            <label className="field-label">Start from</label>
            <select className="text-input" value={tpl} onChange={(x) => applyTemplate(templates.find((t) => t.id === x.target.value))}>
              {templates.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.checklist.length} to-dos, {t.packing.length} to pack)</option>)}
              <option value="">Nothing, an empty event</option>
            </select>
          </>
        )}
        <label className="field-label">Event name</label>
        <input className="text-input" autoFocus={isNew} placeholder="e.g. Season Opener 2027" value={e.name} onChange={(x) => set({ name: x.target.value })} />
        {shown && shown !== e.name.trim() && <p className="muted small">Saved as “{shown}”: events are always told apart by year.</p>}
        <label className="field-label">Place</label>
        <input className="text-input" placeholder="e.g. Kissimmee, FL" value={e.place ?? ''} onChange={(x) => set({ place: x.target.value })} />
        <label className="field-label">First day</label>
        <input className="text-input" type="date" value={e.start ?? ''} onChange={(x) => set({ start: x.target.value || undefined })} />
        <label className="field-label">Last day</label>
        <input className="text-input" type="date" value={e.end ?? ''} onChange={(x) => set({ end: x.target.value || undefined })} />
        <label className="field-label">Notes</label>
        <textarea className="text-input" rows={3} value={e.notes ?? ''} onChange={(x) => set({ notes: x.target.value })} />
      </div>
      {!isNew && (
        <div className="event-status">
          <span className="field-label">Status: <b>{STATUS[e.status]}</b></span>
          <div className="row gap wrap">
            {e.status !== 'live' && <button className="btn" onClick={() => status('live')}><Ic n="dot" /> Go live</button>}
            {e.status !== 'setup' && <button className="btn" onClick={() => status('setup')}>Back to setup</button>}
            {e.status !== 'closed' && <button className="btn" onClick={() => status('closed')}><Ic n="check" /> Close out</button>}
            {onDelete && e.layoutIds.length === 0 && <button className="btn danger-text" onClick={() => onDelete(e)}>Delete event</button>}
          </div>
          <p className="muted small">The status never changes by date, only when you tap one of these. After its last day, an event stops being next up.</p>
        </div>
      )}
      <div className="sheet-actions">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" disabled={!e.name.trim() || making} onClick={() => onSave(e)}>{isNew ? 'Create event' : 'Save'}</button>
      </div>
    </Sheet>
  );
}
