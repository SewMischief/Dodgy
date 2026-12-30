import { useEffect, useRef, useState } from 'react';
import type { EventInfo, Layout } from '../lib/types';
import { deleteLayout, listLayouts, loadLayout, newId, saveLayout, type LayoutSummary } from '../lib/store';
import { addSentBreakouts, codeToLayout, shareLayoutFile } from '../lib/share';
import { Confirm, Sheet, TextPrompt, useToast } from './Sheet';
import { formatDates } from '../lib/marks';
import PageHead from './PageHead';
import { useDodgyItems } from './DodgyMenu';
import { Ic, LINE_ICON } from '../lib/lineIcons';
import { blankEvent, deleteEvent, forgetLayout, loadAllEvents, moveLayout, saveEventInfo } from '../events/store';
import { pickEvent } from '../events/pick';
import type { DodgyEvent } from '../events/types';
import EventSheet, { STATUS } from './EventSheet';
import { NAMES } from '../lib/names';
import { failWords } from '../lib/notSaved';
import { copyBreakouts } from '../track/store';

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
 * Event setup (Fields step 4, Dec 15): each event with its layouts, new events, and event details. A layout opens in
 * Fields. The bunker library lives here too (it's seldom used, so it's not on the home page).
 */
export default function LayoutsScreen({
  onOpen,
  onLibrary,
  onTeam,
}: {
  /** In Build while it's empty, and in Plan once it has bunkers. */
  onOpen: (id: string, empty: boolean) => void;
  onLibrary: () => void;
  onTeam: () => void;
}) {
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
  const [menuFor, setMenuFor] = useState<LayoutSummary | null>(null);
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
  const [eventMenu, setEventMenu] = useState<DodgyEvent | null>(null);

  const [toast, say] = useToast();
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
    onOpen(l.id, true);
  };
  const startNew = (eventId = '') => {
    setNewIn(eventId);
    setCreating(true);
  };

  useDodgyItems([
    { key: 'layout', label: 'New layout', icon: LINE_ICON.plus, onClick: () => startNew(), page: true },
    { key: 'import', label: 'Import', icon: LINE_ICON.import, onClick: () => { setImportError(''); setImporting(true); }, page: true },
    { key: 'bunkers', label: 'Bunkers', icon: LINE_ICON.bricks, onClick: onLibrary },
  ]);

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
    if (!clean) await copyBreakouts(s.id, copy.id);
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
      await addSentBreakouts(l.id, text);
      setImporting(false);
      onOpen(l.id, !l.bunkers.length);
    } catch (e) {
      setImportError(failWords(e, 'Could not read that layout.'));
    }
  };

  return (
    <div className="home">
      <PageHead page="build-list" title="Events" add={{ label: 'New event', onClick: () => setEventSheet(blankEvent()) }} />

      {items.length === 0 && events.length === 0 ? (
        <div className="empty">
          <p>No layouts yet.</p>
          <p className="muted">Start one for each tournament. Everything is saved on this device, so it works with no signal.</p>
          <button className="btn primary big" onClick={() => startNew()}>+ New layout</button>
        </div>
      ) : (
        <div className="event-groups">
          {groups.map((g) => (
            <section key={g.event?.id ?? 'sandbox'} className={'event-group' + (g.event ? ' status-' + g.event.status : ' sandbox')}>
              <div className="event-head">
                <div className="event-title">
                  <h2>{g.event ? g.event.name : NAMES.sandbox}</h2>
                  <span className="muted small">
                    {g.event ? [formatDates(g.event.start, g.event.end), g.event.place].filter(Boolean).join(' · ') || 'No dates yet' : 'Layouts with no event: drills, ideas, and lanes'}
                  </span>
                </div>
                {g.event && <span className={'event-chip ' + g.event.status}>{STATUS[g.event.status]}</span>}
                {g.event && <button className="btn ghost event-more" aria-label={'More for ' + g.event.name} onClick={() => setEventMenu(g.event!)}><Ic n="dots" /></button>}
              </div>
              {g.layouts.length === 0 ? (
                <p className="muted small event-empty">{g.event ? 'No layouts in this event yet.' : 'Nothing here.'}</p>
              ) : (
          <ul className="layout-list">
            {g.layouts.map((s) => (
              <li key={s.id}>
                <button className="layout-open" onClick={() => onOpen(s.id, !s.count)}>
                  <span className="layout-name">{s.name}</span>
                  {s.event && <span className="small layout-event">{s.event}</span>}
                  <span className="muted small">
                    {s.count} bunkers · {savedWhen(s)}
                  </span>
                </button>
                <button className="btn ghost layout-more" aria-label={'More for ' + s.name} onClick={() => setMenuFor(s)}>
                  <Ic n="dots" />
                </button>
              </li>
            ))}
          </ul>
              )}
            </section>
          ))}
        </div>
      )}

      {menuFor && (
        <Sheet title={menuFor.name} onClose={() => setMenuFor(null)}>
          <div className="menu-list">
            <button className="btn" onClick={pick(() => void openInfo(menuFor))}>{inEvents.has(menuFor.id) ? 'Event info' : 'Edit info'}</button>
            <button className="btn" onClick={pick(() => setRenaming(menuFor))}>Rename</button>
            <button className="btn" onClick={pick(() => void duplicate(menuFor))}>Copy</button>
            <button className="btn" onClick={pick(() => setDupRenaming(menuFor))}>Duplicate &amp; rename</button>
            <button className="btn" onClick={pick(() => setCleaning(menuFor))}>Clean copy</button>
            <button className="btn" onClick={pick(() => void share(menuFor))}>Share file</button>
            {events.length > 0 && <button className="btn" onClick={pick(() => setMoving(menuFor))}>Move to an event</button>}
            {inEvents.has(menuFor.id) && <button className="btn" onClick={pick(() => void moveLayout(menuFor.id, null).then(refresh))}>Move to {NAMES.sandbox}</button>}
            <button className="btn danger-text" onClick={pick(() => void removeLayout(menuFor))}>Delete</button>
          </div>
        </Sheet>
      )}

      {creating && (
        <NewLayoutSheet events={events} initialEvent={newIn} onCreate={(name, ev) => void create(name, ev)} onClose={() => setCreating(false)} />
      )}

      {eventMenu && (
        <Sheet title={eventMenu.name} onClose={() => setEventMenu(null)}>
          <div className="menu-list">
            <button className="btn" onClick={() => { setEventMenu(null); setEventSheet(eventMenu); }}>Edit event</button>
            <button className="btn" onClick={() => { setEventMenu(null); startNew(eventMenu.id); }}>Add a layout</button>
          </div>
        </Sheet>
      )}

      {moving && (
        <Sheet title={`Move “${moving.name}”`} onClose={() => setMoving(null)}>
          <div className="event-pick">
            {events.map((e) => (
              <button key={e.id} className="btn big" disabled={e.layoutIds.includes(moving.id)} onClick={() => void moveLayout(moving.id, e.id).then(() => { setMoving(null); refresh(); })}>
                {e.name}
              </button>
            ))}
            <button className="btn big" onClick={() => void moveLayout(moving.id, null).then(() => { setMoving(null); refresh(); })}>{NAMES.sandbox}</button>
          </div>
        </Sheet>
      )}

      {toast}
      {eventSheet && (
        <EventSheet
          event={eventSheet}
          isNew={!events.some((e) => e.id === eventSheet.id)}
          onSave={async (e) => {
            const before = events.find((x) => x.id === e.id)?.status;
            await saveEventInfo(e);
            // Like a new one on Next up, Home and Prep lead with it.
            if (before === undefined) pickEvent(e);
            if (before !== undefined && before !== e.status) await (await import('../archive/store')).statusChanged(e.id, before, e.status).catch((err: Error) => say(err.message));
            setEventSheet(null);
            refresh();
          }}
          onDelete={async (e) => {
            await deleteEvent(e.id);
            setEventSheet(null);
            refresh();
          }}
          onTeam={onTeam}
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
          message={`“${toDelete.name}” will be removed from this device.`}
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

