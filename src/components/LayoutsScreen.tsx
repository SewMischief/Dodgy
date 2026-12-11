import { useEffect, useRef, useState } from 'react';
import type { EventInfo, Layout } from '../lib/types';
import PageTools from './PageTools';
import { deleteLayout, listLayouts, loadLayout, newId, saveLayout, type LayoutSummary } from '../lib/store';
import { codeToLayout, shareLayoutFile } from '../lib/share';
import { Confirm, Sheet, TextPrompt } from './Sheet';
import { formatDates } from '../lib/marks';
import HomeButton from './HomeButton';
import { loadTemplates } from '../library/store';
import type { EventTemplate } from '../library/types';
import { blankEvent, deleteEvent, forgetLayout, loadAllEvents, moveLayout, nameWithYear, saveEventInfo } from '../events/store';
import type { DodgyEvent, EventStatus } from '../events/types';
import { NAMES } from '../lib/names';

const STATUS: Record<EventStatus, string> = { setup: 'Setting up', live: 'Live', closed: 'Closed' };

const DAY = 24 * 60 * 60 * 1000;

/**
 * When a layout was saved, in plain words (Goldy): Today, Yesterday, 4 days ago, A week ago, 2 weeks ago, 3 weeks ago.
 * After a month it shows the tournament's first day instead, or the saved date when that isn't known.
 */
export function savedWhen(s: { savedAt?: number; start?: string }, now = Date.now()): string {
  if (!s.savedAt) return 'Not saved yet';
  const midnight = (t: number) => {
    const d = new Date(t);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  };
  const days = Math.round((midnight(now) - midnight(s.savedAt)) / DAY);
  if (days <= 0) return 'Saved today';
  if (days === 1) return 'Saved yesterday';
  if (days < 7) return `Saved ${days} days ago`;
  if (days < 14) return 'Saved a week ago';
  if (days < 30) return `Saved ${Math.floor(days / 7)} weeks ago`;
  if (s.start) return 'Tournament ' + formatDates(s.start);
  return 'Saved ' + new Date(s.savedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

/**
 * The layout list. Build opens a layout in the editor; Plan and Review open it in the field walk.
 * The bunker library lives here too (it's seldom used, so it's not on the home page).
 */
export default function LayoutsScreen({
  mode,
  onOpen,
  onLibrary,
  onRosters,
  onTeams,
  onHomeTile,
  onHome,
}: {
  mode: 'build' | 'plan' | 'review';
  onOpen: (id: string) => void;
  onLibrary: () => void;
  onRosters?: () => void;
  onTeams?: () => void;
  onHomeTile?: () => void;
  onHome: () => void;
}) {
  const viewOnly = mode !== 'build';
  const [items, setItems] = useState<LayoutSummary[]>([]);
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [toDelete, setToDelete] = useState<LayoutSummary | null>(null);
  // A layout that was never saved goes right away; a saved one asks first (Goldy).
  const removeLayout = async (s: LayoutSummary) => {
    if (s.savedAt) {
      setToDelete(s);
      return;
    }
    await deleteLayout(s.id);
    await forgetLayout(s.id);
    refresh();
  };
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<LayoutSummary | null>(null);
  const [dupRenaming, setDupRenaming] = useState<LayoutSummary | null>(null);
  const [info, setInfo] = useState<Layout | null>(null);
  const [cleaning, setCleaning] = useState<LayoutSummary | null>(null);
  const [importError, setImportError] = useState('');
  const pasteRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [events, setEvents] = useState<DodgyEvent[]>([]);
  /** The event sheet: an event being edited (or a new one). */
  const [eventSheet, setEventSheet] = useState<DodgyEvent | null>(null);
  /** New layout: its name and where it goes ('' = the Sandbox). */
  const [newIn, setNewIn] = useState<string>('');
  const [moving, setMoving] = useState<LayoutSummary | null>(null);

  const refresh = () => {
    void listLayouts().then(setItems);
    void loadAllEvents().then(setEvents);
  };
  useEffect(refresh, []);

  const create = async (name: string, eventId: string) => {
    const now = Date.now();
    const l: Layout = { id: newId(), name: name.trim() || 'New layout', createdAt: now, updatedAt: now, bunkers: [], zones: [] };
    await saveLayout(l);
    if (eventId) await moveLayout(l.id, eventId);
    onOpen(l.id);
  };
  const startNew = (eventId = '') => {
    setNewIn(eventId);
    setCreating(true);
  };

  // Layouts by event (the main field first), then the Sandbox: layouts that belong to no event.
  const byId = new Map(items.map((s) => [s.id, s]));
  const inEvents = new Set(events.flatMap((e) => e.layoutIds));
  const groups: Array<{ event?: DodgyEvent; layouts: LayoutSummary[] }> = [
    ...events.map((e) => ({ event: e, layouts: e.layoutIds.map((id) => byId.get(id)).filter((x): x is LayoutSummary => !!x) })),
    { layouts: items.filter((s) => !inEvents.has(s.id)) },
  ];

  const duplicate = async (s: LayoutSummary, name?: string, clean = false) => {
    const l = await loadLayout(s.id);
    if (!l) return;
    const now = Date.now();
    const copy: Layout = { ...l, id: newId(), name: name?.trim() || l.name + (clean ? ' (clean)' : ' (copy)'), createdAt: now, updatedAt: now, savedAt: undefined };
    if (clean) {
      // A clean copy keeps the field and tournament details but drops our plans, notes and the traced photo.
      delete copy.marks;
      delete copy.notes;
      delete copy.backdrop;
    }
    delete copy.eventId;
    await saveLayout(copy);
    // A copy stays in the same event as the original.
    if (l.eventId) await moveLayout(copy.id, l.eventId);
    refresh();
  };

  const rename = async (s: LayoutSummary, name: string) => {
    const l = await loadLayout(s.id);
    if (!l || !name.trim()) return;
    await saveLayout({ ...l, name: name.trim(), updatedAt: Date.now() });
    refresh();
  };

  // A layout in an event edits the event's details; a Sandbox layout keeps its own.
  const openInfo = async (s: LayoutSummary) => {
    const e = events.find((x) => x.layoutIds.includes(s.id));
    if (e) setEventSheet(e);
    else setInfo((await loadLayout(s.id)) ?? null);
  };
  const saveInfo = async () => {
    if (!info) return;
    await saveLayout({ ...info, name: info.name.trim() || 'Layout', updatedAt: Date.now() });
    setInfo(null);
    refresh();
  };
  const setEvent = (patch: Partial<EventInfo>) => info && setInfo({ ...info, event: { ...info.event, ...patch } });

  const share = async (s: LayoutSummary) => {
    const l = await loadLayout(s.id);
    if (l) await shareLayoutFile(l);
  };

  const pick = (fn: () => void) => () => {
    setMenuFor(null);
    fn();
  };

  const finishImport = async (text: string) => {
    try {
      const l = codeToLayout(text);
      await saveLayout(l);
      setImporting(false);
      setImportError('');
      onOpen(l.id);
    } catch (e) {
      setImportError(e instanceof Error ? e.message : 'Could not read that layout.');
    }
  };

  return (
    <div className="home">
      <header className="home-head">
        <div className="brand">
          <HomeButton />
          <div>
            <h1>{mode === 'plan' ? 'Plan' : viewOnly ? 'Review' : 'Build'}</h1>
            <p className="muted">{mode === 'plan' ? 'Pick a layout to plan: draw lanes, bounces and breakouts' : viewOnly ? 'Pick a layout to review: view only, with the player and 3D' : 'Layouts and team rosters for each tournament'}</p>
          </div>
        </div>
        <span className="home-tools">
          <PageTools page={`${mode}-list`} />
        </span>
        {!viewOnly && (
          <div className="row gap">
            {onRosters && <button className="btn blue" onClick={onRosters}>👥 Rosters</button>}
            {onTeams && mode === 'build' && <button className="btn blue" onClick={onTeams}>🛡️ Team pages</button>}
            {onHomeTile && mode === 'build' && <button className="btn blue" onClick={onHomeTile}>📅 Home tile</button>}
            <span className="spacer" />
            <button className="btn" onClick={onLibrary}>Bunker library</button>
            <button className="btn" onClick={() => setImporting(true)}>Import</button>
            <button className="btn" onClick={() => setEventSheet(blankEvent())}>+ New event</button>
            <button className="btn primary" onClick={() => startNew()}>+ New layout</button>
          </div>
        )}
      </header>

      {items.length === 0 && events.length === 0 ? (
        <div className="empty">
          <p>No layouts yet.</p>
          <p className="muted">{viewOnly ? 'Build a layout first, then come back here.' : 'Start one for each tournament. Everything is saved on this iPad, so it works with no signal.'}</p>
          {!viewOnly && <button className="btn primary big" onClick={() => startNew()}>+ New layout</button>}
        </div>
      ) : (
        <div className="event-groups">
          {groups.map((g) => (g.layouts.length > 0 || !viewOnly) && (
            <section key={g.event?.id ?? 'sandbox'} className={'event-group' + (g.event ? ' status-' + g.event.status : ' sandbox')}>
              <div className="event-head">
                <div className="event-title">
                  <h2>{g.event ? g.event.name : NAMES.sandbox}</h2>
                  <span className="muted small">
                    {g.event ? [formatDates(g.event.start, g.event.end), g.event.place].filter(Boolean).join(' · ') || 'No dates yet' : 'Layouts with no event: drills, ideas, and lanes'}
                  </span>
                </div>
                {g.event && <span className={'event-chip ' + g.event.status}>{STATUS[g.event.status]}</span>}
                {g.event && !viewOnly && <button className="btn ghost" onClick={() => setEventSheet(g.event!)}>✏️ Event</button>}
                {!viewOnly && <button className="btn ghost" onClick={() => startNew(g.event?.id ?? '')}>+ Layout</button>}
              </div>
              {g.layouts.length === 0 ? (
                <p className="muted small event-empty">{g.event ? 'No layouts in this event yet.' : 'Nothing here.'}</p>
              ) : (
          <ul className="layout-list">
            {g.layouts.map((s) => (
              <li key={s.id}>
                <button className="layout-open" onClick={() => onOpen(s.id)}>
                  <span className="layout-name">{s.name}</span>
                  {s.event && <span className="small layout-event">{s.event}</span>}
                  <span className="muted small">
                    {s.count} bunkers · {savedWhen(s)}
                  </span>
                </button>
                {!viewOnly && (
                  <button className="btn ghost layout-more" aria-label={'More for ' + s.name} aria-expanded={menuFor === s.id} onClick={() => setMenuFor(menuFor === s.id ? null : s.id)}>
                    ⋯
                  </button>
                )}
                {menuFor === s.id && (
                  <>
                    <div className="layout-menu-catch" onPointerDown={() => setMenuFor(null)} />
                    <div className="layout-menu" role="menu">
                      <button className="btn" role="menuitem" onClick={pick(() => void openInfo(s))}>{g.event ? '✏️ Event info' : '✏️ Edit info'}</button>
                      <button className="btn" role="menuitem" onClick={pick(() => setRenaming(s))}>🏷️ Rename</button>
                      <button className="btn" role="menuitem" onClick={pick(() => void duplicate(s))}>📄 Copy</button>
                      <button className="btn" role="menuitem" onClick={pick(() => setDupRenaming(s))}>📑 Duplicate &amp; rename</button>
                      <button className="btn" role="menuitem" onClick={pick(() => setCleaning(s))}>🧽 Clean copy</button>
                      <button className="btn" role="menuitem" onClick={pick(() => void share(s))}>📤 Share file</button>
                      {events.length > 0 && <button className="btn" role="menuitem" onClick={pick(() => setMoving(s))}>📦 Move to an event</button>}
                      {g.event && <button className="btn" role="menuitem" onClick={pick(() => void moveLayout(s.id, null).then(refresh))}>🧪 Move to the {NAMES.sandbox}</button>}
                      <button className="btn danger-text" role="menuitem" onClick={pick(() => void removeLayout(s))}>🗑️ Delete</button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
              )}
            </section>
          ))}
        </div>
      )}

      {creating && (
        <NewLayoutSheet events={events} initialEvent={newIn} onCreate={(name, ev) => void create(name, ev)} onClose={() => setCreating(false)} />
      )}

      {moving && (
        <Sheet title={`Move “${moving.name}”`} onClose={() => setMoving(null)}>
          <div className="event-pick">
            {events.map((e) => (
              <button key={e.id} className="btn big" disabled={e.layoutIds.includes(moving.id)} onClick={() => void moveLayout(moving.id, e.id).then(() => { setMoving(null); refresh(); })}>
                {e.name}
              </button>
            ))}
            <button className="btn big" onClick={() => void moveLayout(moving.id, null).then(() => { setMoving(null); refresh(); })}>🧪 The {NAMES.sandbox}</button>
          </div>
        </Sheet>
      )}

      {eventSheet && (
        <EventSheet
          event={eventSheet}
          isNew={!events.some((e) => e.id === eventSheet.id)}
          onSave={async (e) => {
            const before = events.find((x) => x.id === e.id)?.status;
            await saveEventInfo(e);
            if (before !== undefined && before !== e.status) await (await import('../archive/store')).statusChanged(e.id, before, e.status);
            setEventSheet(null);
            refresh();
          }}
          onDelete={async (e) => {
            await deleteEvent(e.id);
            setEventSheet(null);
            refresh();
          }}
          onClose={() => setEventSheet(null)}
        />
      )}

      {importing && (
        <Sheet title="Import a layout" onClose={() => setImporting(false)}>
          <label className="field-label">Paste a layout code</label>
          <textarea ref={pasteRef} className="text-input" rows={4} placeholder="DODGY1:…" />
          {importError && <p className="error">{importError}</p>}
          <div className="sheet-actions">
            <button className="btn" onClick={() => fileRef.current?.click()}>Choose a file…</button>
            <button className="btn primary" onClick={() => void finishImport(pasteRef.current?.value ?? '')}>Import code</button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) await finishImport(await f.text());
            }}
          />
        </Sheet>
      )}

      {renaming && (
        <TextPrompt
          title="Rename layout"
          label="Name"
          initial={renaming.name}
          okLabel="Rename"
          onOk={(v) => {
            void rename(renaming, v);
            setRenaming(null);
          }}
          onClose={() => setRenaming(null)}
        />
      )}

      {dupRenaming && (
        <TextPrompt
          title="Duplicate & rename"
          label="Name for the new copy"
          initial={dupRenaming.name + ' (copy)'}
          okLabel="Duplicate"
          onOk={(v) => {
            void duplicate(dupRenaming, v);
            setDupRenaming(null);
          }}
          onClose={() => setDupRenaming(null)}
        />
      )}

      {cleaning && (
        <Confirm
          title="Make a clean copy?"
          message={`A new copy of “${cleaning.name}” with the bunkers and tournament details only: no bounce shots, lanes, breakouts, notes, or traced photo. Good for sharing. The original stays as it is.`}
          okLabel="Make clean copy"
          onOk={() => {
            void duplicate(cleaning, undefined, true);
            setCleaning(null);
          }}
          onClose={() => setCleaning(null)}
        />
      )}

      {info && (
        <Sheet title="Edit info" onClose={() => setInfo(null)}>
          <div className="form-grid">
            <label className="field-label">Layout name</label>
            <input className="text-input" value={info.name} onChange={(e) => setInfo({ ...info, name: e.target.value })} />
            <label className="field-label">Tournament</label>
            <input className="text-input" placeholder="e.g. NXL World Cup" value={info.event?.name ?? ''} onChange={(e) => setEvent({ name: e.target.value })} />
            <label className="field-label">Place</label>
            <input className="text-input" placeholder="e.g. Kissimmee, FL" value={info.event?.place ?? ''} onChange={(e) => setEvent({ place: e.target.value })} />
            <label className="field-label">First day</label>
            <input className="text-input" type="date" value={info.event?.start ?? ''} onChange={(e) => setEvent({ start: e.target.value })} />
            <label className="field-label">Last day</label>
            <input className="text-input" type="date" value={info.event?.end ?? ''} onChange={(e) => setEvent({ end: e.target.value })} />
            <label className="field-label">Notes</label>
            <textarea className="text-input" rows={3} value={info.event?.notes ?? ''} onChange={(e) => setEvent({ notes: e.target.value })} />
          </div>
          <div className="sheet-actions">
            <button className="btn" onClick={() => setInfo(null)}>Cancel</button>
            <button className="btn primary" onClick={() => void saveInfo()}>Save</button>
          </div>
        </Sheet>
      )}

      {toDelete && (
        <Confirm
          title="Delete layout?"
          message={`“${toDelete.name}” will be removed from this iPad.`}
          okLabel="Delete"
          danger
          onOk={async () => {
            await deleteLayout(toDelete.id);
            await forgetLayout(toDelete.id);
            setToDelete(null);
            refresh();
          }}
          onClose={() => setToDelete(null)}
        />
      )}
    </div>
  );
}


/** New layout: a name, and which event it belongs to (or the Sandbox). */
function NewLayoutSheet({ events, initialEvent, onCreate, onClose }: { events: DodgyEvent[]; initialEvent: string; onCreate: (name: string, eventId: string) => void; onClose: () => void }) {
  const [name, setName] = useState('');
  const [where, setWhere] = useState(initialEvent);
  const open = events.filter((e) => e.status !== 'closed' || e.id === initialEvent);
  return (
    <Sheet title="New layout" onClose={onClose}>
      <div className="form-grid">
        <label className="field-label">Layout name</label>
        <input className="text-input" autoFocus placeholder="e.g. Main field" value={name} onChange={(e) => setName(e.target.value)} />
        <label className="field-label">Which event?</label>
        <select className="text-input" value={where} onChange={(e) => setWhere(e.target.value)}>
          {open.map((e) => (
            <option key={e.id} value={e.id}>{e.name}</option>
          ))}
          <option value="">{NAMES.sandbox} (no event)</option>
        </select>
      </div>
      <div className="sheet-actions">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" onClick={() => onCreate(name, where)}>Create</button>
      </div>
    </Sheet>
  );
}

/** An event's details and its status. Status only ever changes with these buttons, never by date. */
function EventSheet({
  event,
  isNew,
  onSave,
  onDelete,
  onClose,
}: {
  event: DodgyEvent;
  isNew: boolean;
  onSave: (e: DodgyEvent) => void;
  onDelete: (e: DodgyEvent) => void;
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
  function applyTemplate(t: EventTemplate | undefined) {
    setTpl(t?.id ?? '');
    const now = Date.now().toString(36);
    setE((cur) => ({
      ...cur,
      checklist: (t?.checklist ?? []).map((text, i) => ({ id: `${now}c${i}`, text })),
      trip: t?.packing.length ? { people: [], days: [], costs: [], packing: t.packing.map((text, i) => ({ id: `${now}p${i}`, text })), updatedAt: Date.now() } : undefined,
    }));
  }
  return (
    <Sheet title={isNew ? 'New event' : 'Event info'} onClose={onClose}>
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
            {e.status !== 'live' && <button className="btn" onClick={() => status('live')}>● Go live</button>}
            {e.status !== 'setup' && <button className="btn" onClick={() => status('setup')}>↩ Back to setup</button>}
            {e.status !== 'closed' && <button className="btn" onClick={() => status('closed')}>✓ Close out</button>}
            {e.layoutIds.length === 0 && <button className="btn danger-text" onClick={() => onDelete(e)}>🗑️ Delete event</button>}
          </div>
          <p className="muted small">Nothing changes by date. An event only moves when you tap one of these.</p>
        </div>
      )}
      <div className="sheet-actions">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" disabled={!e.name.trim()} onClick={() => onSave(e)}>{isNew ? 'Create event' : 'Save'}</button>
      </div>
    </Sheet>
  );
}
