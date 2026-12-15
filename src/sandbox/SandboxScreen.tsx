import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import HomeButton from '../components/HomeButton';
import PageTools from '../components/PageTools';
import { Confirm, Sheet, TextPrompt } from '../components/Sheet';
import { savedWhen } from '../components/LayoutsScreen';
import { deleteLayout, loadLayout, newId, saveLayout, type LayoutSummary } from '../lib/store';
import { codeToLayout, shareLayoutFile } from '../lib/share';
import { loadAllEvents, moveLayout } from '../events/store';
import type { DodgyEvent } from '../events/types';
import type { BunkerType, Settings } from '../lib/types';
import FieldThumb from './FieldThumb';
import { copyToSandbox, lastField, listEventFields, listSandbox, newField, rememberField, type EventField, type SandboxMode } from './store';
import ShoePrints from '../components/ShoePrints';

const Editor = lazy(() => import('../components/Editor'));

/** How an event's field opens from Fields: Build (the editor), Plan, or Walk. */
export type EventFieldMode = 'build' | 'plan' | 'walk';

/**
 * Fields (Goldy, Dec 15: "make the field layout its own thing"): every layout in one home. Free fields open here
 * (Goldy's pick, A and C together): it opens straight into the last field (C). The other fields, New, and
 * "All fields ›" (the shelf, A) are in the field's name chip, top left (Goldy's pick B, Dec 13). Make, Walk, and Plan only.
 */
export default function SandboxScreen({
  library,
  settings,
  onSettings,
  start,
  onEventField,
}: {
  library: BunkerType[];
  settings: Settings;
  onSettings: (p: Partial<Settings>) => void;
  /** 'last' = the last field (or the shelf if there is none), 'shelf', or a field to open. */
  start: 'last' | 'shelf' | { id: string; mode: SandboxMode };
  /** An event's field: it opens in the full editor, with its event details and notes. */
  onEventField: (id: string, mode: EventFieldMode) => void;
}) {
  const [fields, setFields] = useState<LayoutSummary[] | null>(null);
  const [open, setOpen] = useState<{ id: string; mode: SandboxMode } | null>(() =>
    start === 'shelf' ? null : start === 'last' ? lastField() : start,
  );
  const refresh = () => void listSandbox().then(setFields);
  useEffect(refresh, []);
  // A remembered field that was deleted or moved to an event: show the shelf instead.
  useEffect(() => {
    if (fields && open && !fields.some((f) => f.id === open.id)) setOpen(null);
  }, [fields, open]);

  const go = (id: string, mode: SandboxMode) => {
    rememberField(id, mode);
    // Load the list first, so a brand-new field is in it before it opens.
    void listSandbox().then((f) => {
      setFields(f);
      setOpen({ id, mode });
    });
  };

  if (!fields) return <div className="home" />;
  if (!open) return <Shelf fields={fields} onOpen={go} onEventField={onEventField} refresh={refresh} />;

  return (
    <div className="sandbox">
      <div className="sb-field">
        <Suspense fallback={<div className="loading">Loading…</div>}>
          <Editor
            key={open.id}
            layoutId={open.id}
            library={library}
            settings={settings}
            onSettings={onSettings}
            onBack={() => setOpen(null)}
            walk={open.mode !== 'make'}
            review={open.mode === 'walk'}
            onSection={(walk) => go(open.id, walk ? 'plan' : 'make')}
            onReview={(on) => go(open.id, on ? 'walk' : open.mode === 'make' ? 'make' : 'plan')}
            sandbox={{
              fields,
              onPick: (id) => id !== open.id && go(id, 'walk'),
              onNew: () => void newField().then((id) => go(id, 'make')),
              onAll: () => setOpen(null),
            }}
          />
        </Suspense>
      </div>
    </div>
  );
}

const STATUS: Record<EventField['status'], string> = { setup: 'Setting up', live: 'Live', closed: 'Closed' };

/** A: the shelf of every field: free fields first (Make, Walk, Plan), then each event's fields, with three ways to start. */
function Shelf({ fields, onOpen, onEventField, refresh }: { fields: LayoutSummary[]; onOpen: (id: string, mode: SandboxMode) => void; onEventField: (id: string, mode: EventFieldMode) => void; refresh: () => void }) {
  const [eventFields, setEventFields] = useState<EventField[]>([]);
  useEffect(() => void listEventFields().then(setEventFields), []);
  const tryCopy = (id: string) => void copyToSandbox(id).then((copy) => copy && onOpen(copy, 'make'));
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [copying, setCopying] = useState<Array<LayoutSummary & { eventName: string }> | null>(null);
  const [moving, setMoving] = useState<{ f: LayoutSummary; events: DodgyEvent[] } | null>(null);
  const [renaming, setRenaming] = useState<LayoutSummary | null>(null);
  const [toDelete, setToDelete] = useState<LayoutSummary | null>(null);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState('');
  const pasteRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const pick = (fn: () => void) => () => {
    setMenuFor(null);
    fn();
  };
  const duplicate = async (f: LayoutSummary) => {
    const l = await loadLayout(f.id);
    if (!l) return;
    const now = Date.now();
    await saveLayout({ ...l, id: newId(), name: l.name + ' (copy)', createdAt: now, updatedAt: now, savedAt: undefined });
    refresh();
  };
  const finishImport = async (text: string) => {
    try {
      const l = codeToLayout(text);
      await saveLayout(l);
      setImporting(false);
      onOpen(l.id, 'walk');
    } catch (e) {
      setImportError(e instanceof Error ? e.message : 'Could not read that field.');
    }
  };

  return (
    <div className="home sb-shelf">
      <header className="home-head">
        <div className="brand">
          <HomeButton />
          <div>
            <h1>Fields</h1>
            <p className="muted">Every layout in one place. Free fields touch nothing else; everything saves by itself.</p>
          </div>
        </div>
        <span className="home-tools">
          <PageTools page="sandbox-shelf" />
        </span>
        <div className="row gap">
          <span className="spacer" />
          <button className="btn" onClick={() => setImporting(true)}>Import</button>
        </div>
      </header>

      <div className="sb-starts">
        <button className="sb-start" onClick={() => void newField().then((id) => onOpen(id, 'make'))}>
          <span className="sb-start-icon">▢</span>
          <span><b>Blank field</b><span className="muted">Empty NXL field, start placing</span></span>
        </button>
        <button className="sb-start" onClick={() => void listEventFields().then(setCopying)}>
          <span className="sb-start-icon">⎘</span>
          <span><b>Copy an event field</b><span className="muted">A field from one of your events</span></span>
        </button>
        <button className="sb-start" onClick={() => void newField('Lanes only').then((id) => onOpen(id, 'plan'))}>
          <span className="sb-start-icon">〰</span>
          <span><b>Lanes only</b><span className="muted">No bunkers, just draw</span></span>
        </button>
      </div>

      <h2 className="sb-group">Free fields</h2>
      {fields.length === 0 ? (
        <p className="muted sb-empty">No fields yet. Start one above.</p>
      ) : (
        <div className="sb-grid">
          {fields.map((f) => (
            <div key={f.id} className="sb-card">
              <button className="sb-card-pic" onClick={() => onOpen(f.id, 'walk')} aria-label={'Open ' + f.name}>
                <FieldThumb id={f.id} />
              </button>
              <div className="sb-card-head">
                <span>
                  <b>{f.name}</b>
                  <span className="muted small">{f.count} bunkers · {savedWhen({ savedAt: f.updatedAt })}</span>
                </span>
                <button className="btn ghost" aria-label={'More for ' + f.name} onClick={() => setMenuFor(menuFor === f.id ? null : f.id)}>⋯</button>
              </div>
              {menuFor === f.id && (
                <>
                  <div className="layout-menu-catch" onPointerDown={() => setMenuFor(null)} />
                  <div className="layout-menu" role="menu">
                    <button className="btn" role="menuitem" onClick={pick(() => setRenaming(f))}>🏷️ Rename</button>
                    <button className="btn" role="menuitem" onClick={pick(() => void loadLayout(f.id).then((l) => l && shareLayoutFile(l)))}>📤 Share file</button>
                    <button className="btn" role="menuitem" onClick={pick(() => void duplicate(f))}>📄 Duplicate</button>
                    <button className="btn" role="menuitem" onClick={pick(() => void loadAllEvents().then((events) => setMoving({ f, events })))}>📦 Move to an event</button>
                    <button className="btn danger-text" role="menuitem" onClick={pick(() => setToDelete(f))}>🗑️ Delete</button>
                  </div>
                </>
              )}
              <div className="sb-card-modes">
                <button className="btn" onClick={() => onOpen(f.id, 'make')}>✎ Make</button>
                <button className="btn" onClick={() => onOpen(f.id, 'walk')}><ShoePrints /> Walk</button>
                <button className="btn" onClick={() => onOpen(f.id, 'plan')}>✏️ Plan</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {eventFields.length > 0 && <EventFields list={eventFields} onOpen={onEventField} onCopy={tryCopy} />}

      {copying && (
        <Sheet title="Copy an event field" onClose={() => setCopying(null)}>
          <p className="muted">The copy keeps the bunkers and plans. The event’s field stays as it is.</p>
          <div className="event-pick">
            {copying.length === 0 && <p className="muted">No event fields yet.</p>}
            {copying.map((f) => (
              <button key={f.id} className="btn big" onClick={() => void copyToSandbox(f.id).then((id) => { setCopying(null); if (id) onOpen(id, 'make'); })}>
                {f.name} · {f.eventName}
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {moving && (
        <Sheet title={`Move “${moving.f.name}” to an event`} onClose={() => setMoving(null)}>
          <div className="event-pick">
            {moving.events.length === 0 && <p className="muted">No events yet. Make one in Build.</p>}
            {moving.events.map((e) => (
              <button key={e.id} className="btn big" onClick={() => void moveLayout(moving.f.id, e.id).then(() => { setMoving(null); refresh(); })}>{e.name}</button>
            ))}
          </div>
        </Sheet>
      )}

      {renaming && (
        <TextPrompt
          title="Rename field"
          label="Name"
          initial={renaming.name}
          okLabel="Rename"
          onOk={(v) => {
            void loadLayout(renaming.id).then(async (l) => {
              if (l && v.trim()) await saveLayout({ ...l, name: v.trim(), updatedAt: Date.now() });
              refresh();
            });
            setRenaming(null);
          }}
          onClose={() => setRenaming(null)}
        />
      )}

      {toDelete && (
        <Confirm
          title="Delete field?"
          message={`“${toDelete.name}” will be removed from this iPad.`}
          okLabel="Delete"
          danger
          onOk={async () => {
            await deleteLayout(toDelete.id);
            setToDelete(null);
            refresh();
          }}
          onClose={() => setToDelete(null)}
        />
      )}

      {importing && (
        <Sheet title="Import a field" onClose={() => setImporting(false)}>
          <label className="field-label">Paste a layout code</label>
          <textarea ref={pasteRef} className="text-input" rows={4} placeholder="DODGY1:…" />
          {importError && <p className="error">{importError}</p>}
          <div className="sheet-actions">
            <button className="btn" onClick={() => fileRef.current?.click()}>Choose a file…</button>
            <button className="btn primary" onClick={() => void finishImport(pasteRef.current?.value ?? '')}>Import code</button>
          </div>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) await finishImport(await f.text()); }} />
        </Sheet>
      )}
    </div>
  );
}

/** Each event's fields, grouped by event, newest event first. Try on a copy makes a free field that touches nothing. */
function EventFields({ list, onOpen, onCopy }: { list: EventField[]; onOpen: (id: string, mode: EventFieldMode) => void; onCopy: (id: string) => void }) {
  const groups = new Map<string, EventField[]>();
  for (const f of list) groups.set(f.eventId, [...(groups.get(f.eventId) ?? []), f]);
  return (
    <>
      {[...groups.values()].map((fs) => (
        <section key={fs[0].eventId} className="sb-event">
          <h2 className="sb-group">
            {fs[0].eventName} <span className={'sb-tag ' + fs[0].status}>{STATUS[fs[0].status]}</span>
          </h2>
          <div className="sb-grid">
            {fs.map((f) => (
              <div key={f.id} className="sb-card">
                <button className="sb-card-pic" onClick={() => onOpen(f.id, 'walk')} aria-label={'Open ' + f.name}>
                  <FieldThumb id={f.id} />
                </button>
                <div className="sb-card-head">
                  <span>
                    <b>{f.name}</b>
                    <span className="muted small">{f.count} bunkers · {savedWhen({ savedAt: f.updatedAt })}</span>
                  </span>
                </div>
                <div className="sb-card-modes">
                  <button className="btn" onClick={() => onOpen(f.id, 'build')}>✎ Build</button>
                  <button className="btn" onClick={() => onOpen(f.id, 'walk')}><ShoePrints /> Walk</button>
                  <button className="btn" onClick={() => onOpen(f.id, 'plan')}>✏️ Plan</button>
                </div>
                <button className="btn sb-try" onClick={() => onCopy(f.id)}>⎘ Try on a copy</button>
              </div>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
