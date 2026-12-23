import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import HomeButton from '../components/HomeButton';
import PageTools from '../components/PageTools';
import { Sheet, TextPrompt } from '../components/Sheet';
import { savedWhen } from '../components/LayoutsScreen';
import { deleteLayout, loadLayout, newId, saveLayout, type LayoutSummary } from '../lib/store';
import { codeToLayout, shareLayoutFile } from '../lib/share';
import { textToSpot, type Spot } from '../slides/spot';
import { fieldFor, openFiles } from '../slides/open';
import { loadAllEvents, moveLayout } from '../events/store';
import type { DodgyEvent } from '../events/types';
import type { BunkerType, Settings } from '../lib/types';
import { defaultIn, setDefaultLayout, stopDefault, useDefaultLayoutId } from '../lib/defaultLayout';
import { TEAM_DEFAULT } from '../lib/teamDefault';
import FieldThumb from './FieldThumb';
import { copyToSandbox, lastField, listEventFields, listSandbox, newField, rememberField, type EventField, type SandboxMode } from './store';
import RemoveConfirm from './RemoveConfirm';
import { removeWords } from './removeWords';
import ShoePrints from '../components/ShoePrints';
import { MODE_ICON } from './FieldChips';
import { forgetFieldView, loadFieldView } from './fieldView';
import { GuideButton } from '../components/Guide';
import { SOLO } from '../lib/solo';

/** Dodgy's team default. Field Day is for anyone, so only a person's own pick counts there. */
const TEAM = SOLO ? null : TEAM_DEFAULT;

const Editor = lazy(() => import('../components/Editor'));

/** Field Day's built-in example layouts (src/field/examples.ts): they start over instead of being deleted. */
export interface Examples {
  has: (id: string) => boolean;
  reset: (id: string) => Promise<void>;
}

/** How an event's field opens from Fields: Build (the editor), Plan, or Walk. */
export type EventFieldMode = 'build' | 'plan' | 'walk';

/**
 * Fields (Goldy, Dec 15: "make the field layout its own thing"): every layout in one home. Free fields open here
 * (Goldy's pick, A and C together): it opens straight into the last field (C). The other fields, New, and
 * All fields (the shelf: your last field big, Goldy's pick Home-B, Dec 17) are in the one field menu, top left
 * (Goldy's pick Menu-D, Dec 17). Build, Walk, and Plan only.
 */
export default function SandboxScreen({
  library,
  settings,
  onSettings,
  start,
  onEventField,
  examples,
}: {
  library: BunkerType[];
  settings: Settings;
  onSettings: (p: Partial<Settings>) => void;
  /** 'last' = the last field (or the shelf if there is none), 'shelf', or a field to open. */
  start: 'last' | 'shelf' | { id: string; mode: SandboxMode };
  /** An event's field: it opens in the full editor, with its event details and notes. */
  onEventField: (id: string, mode: EventFieldMode) => void;
  examples?: Examples;
}) {
  const [fields, setFields] = useState<LayoutSummary[] | null>(null);
  const [open, setOpen] = useState<{ id: string; mode: SandboxMode; spot?: Spot } | null>(() =>
    textToSpot(location.hash) ? null : start === 'shelf' ? null : start === 'last' ? lastField() : start,
  );
  /** A slide's link opened the app (its QR code scanned): what to tell you if its layout isn't here. */
  const [linkNote, setLinkNote] = useState('');
  const refresh = () => void listSandbox().then(setFields);
  useEffect(refresh, []);
  // A remembered field that was deleted or moved to an event: show the shelf instead.
  useEffect(() => {
    if (fields && open && !fields.some((f) => f.id === open.id)) setOpen(null);
  }, [fields, open]);

  const go = (id: string, mode: SandboxMode, spot?: Spot) => {
    rememberField(id, mode);
    // Load the list first, so a brand-new field is in it before it opens.
    void listSandbox().then((f) => {
      setFields(f);
      setOpen({ id, mode, spot });
    });
  };

  /** Deletes a field and its 3D picture; an example goes back to how it came. */
  const remove = async (id: string) => {
    await deleteLayout(id);
    await forgetFieldView(id);
    if (examples?.has(id)) await examples.reset(id);
  };
  /** From Build's menu: close the field first (closing the 3D view keeps a picture of it), then delete. */
  const removeOpen = (id: string) => {
    flushSync(() => setOpen(null));
    void remove(id).then(() => (examples?.has(id) ? go(id, 'make') : refresh()));
  };

  // Opened from a slide's QR code (Slide-A): stand on its spot in the field it shows.
  useEffect(() => {
    const spot = textToSpot(location.hash);
    if (!spot) return;
    history.replaceState(null, '', location.pathname + location.search);
    void fieldFor(spot.key).then((id) => {
      if (id) go(id, 'walk', spot);
      else setLinkNote("That slide's layout isn't on this device yet. Tap New field, then Import, and pick the pack's files.");
    });
    // Once, at startup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!fields) return <div className="home" />;
  if (!open)
    return (
      <>
        <Shelf fields={fields} onOpen={go} onEventField={onEventField} refresh={refresh} onRemove={remove} examples={examples} />
        {linkNote && (
          <Sheet title="Open a slide" onClose={() => setLinkNote('')}>
            <p>{linkNote}</p>
            <div className="sheet-actions">
              <button className="btn primary" onClick={() => setLinkNote('')}>OK</button>
            </div>
          </Sheet>
        )}
      </>
    );

  return (
    <div className="sandbox">
      <div className="sb-field">
        <Suspense fallback={<div className="loading">Loading…</div>}>
          <Editor
            key={open.id + (open.spot ? ':slide' : '')}
            layoutId={open.id}
            spot={open.spot}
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
              onRemove: () => removeOpen(open.id),
              example: !!examples?.has(open.id),
            }}
          />
        </Suspense>
      </div>
    </div>
  );
}

/** Fields leads with the default layout if one is picked, else your last field (Goldy's pick Home-B), else the newest. */
function pickHero(fields: LayoutSummary[]): LayoutSummary | undefined {
  const last = lastField();
  return fields.find((f) => f.id === last?.id) ?? [...fields].sort((a, b) => b.updatedAt - a.updatedAt)[0];
}

/** The field's last 3D view, or the drawn field until it has one. */
function HeroPicture({ id }: { id: string }) {
  const [src, setSrc] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let on = true;
    void loadFieldView(id).then((v) => on && setSrc(v ?? null)).catch(() => on && setSrc(null));
    return () => {
      on = false;
    };
  }, [id]);
  if (src === undefined) return <span className="fh-hero-img" />;
  return src ? <img className="fh-hero-img" src={src} alt="" /> : <FieldThumb id={id} className="fh-hero-img" />;
}

const STATUS: Record<EventField['status'], string> = { setup: 'Setting up', live: 'Live', closed: 'Closed' };

/** The shelf (Home-B): the default layout or your last field big with Build, Walk, and Plan, the rest in a row, New field, and each event's fields folded. */
function Shelf({ fields, onOpen, onEventField, refresh, onRemove, examples }: { fields: LayoutSummary[]; onOpen: (id: string, mode: SandboxMode, spot?: Spot) => void; onEventField: (id: string, mode: EventFieldMode) => void; refresh: () => void; onRemove: (id: string) => Promise<void>; examples?: Examples }) {
  const isExample = (id: string) => !!examples?.has(id);
  const [eventFields, setEventFields] = useState<EventField[] | null>(SOLO ? [] : null);
  useEffect(() => {
    if (!SOLO) void listEventFields().then(setEventFields);
  }, []);
  const tryCopy = (id: string) => void copyToSandbox(id).then((copy) => copy && onOpen(copy, 'make'));
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [copying, setCopying] = useState<Array<LayoutSummary & { eventName: string }> | null>(null);
  const [moving, setMoving] = useState<{ f: LayoutSummary; events: DodgyEvent[] } | null>(null);
  const [renaming, setRenaming] = useState<LayoutSummary | null>(null);
  const [toDelete, setToDelete] = useState<LayoutSummary | null>(null);
  const [importing, setImporting] = useState(false);
  const [starting, setStarting] = useState(false);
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

  // The default layout leads, an event's field included.
  const defId = useDefaultLayoutId();
  const def = defaultIn([...fields, ...(eventFields ?? [])], defId, TEAM);
  // Its event's fields are still loading: hold the big picture rather than flash another field.
  const waiting = !!(defId ?? TEAM) && !def && !eventFields;
  const hero = def ?? pickHero(fields);
  const heroInEvent = !!hero && !fields.some((f) => f.id === hero.id);
  const openHero = (mode: SandboxMode) => hero && (heroInEvent ? onEventField(hero.id, mode === 'make' ? 'build' : mode) : onOpen(hero.id, mode));
  const others = fields.filter((f) => f.id !== hero?.id);
  const start = (fn: () => void) => () => {
    setStarting(false);
    fn();
  };

  return (
    <div className="home sb-shelf fh">
      <header className="home-head">
        <div className="brand">
          {/* The public field program has no Home: Fields is the whole program. */}
          {SOLO ? <GuideButton /> : <HomeButton />}
          <div>
            <h1>{SOLO ? 'Field Day' : 'Fields'}</h1>
          </div>
        </div>
        <span className="home-tools">
          <PageTools page="sandbox-shelf" />
        </span>
      </header>

      {waiting ? null : hero ? (
        <section className="fh-hero">
          <button className="fh-hero-pic" onClick={() => openHero('walk')} aria-label={'Walk ' + hero.name}>
            <HeroPicture id={hero.id} />
            <span className="fh-hero-text">
              <b>{hero.name}</b>
              <small>{hero === def ? '★ Default layout' : `${hero.count} bunkers · ${savedWhen({ savedAt: hero.updatedAt })}`}</small>
            </span>
          </button>
          {!heroInEvent && <button className="fh-hero-dots" aria-label={'More for ' + hero.name} onClick={() => setMenuFor(hero.id)}>⋯</button>}
          <div className="fh-modes">
            <button className="btn" onClick={() => openHero('make')}>{MODE_ICON.make} Build</button>
            <button className="btn primary" onClick={() => openHero('walk')}>{MODE_ICON.walk} Walk</button>
            <button className="btn" onClick={() => openHero('plan')}>{MODE_ICON.plan} Plan</button>
          </div>
        </section>
      ) : (
        <button className="fh-first" onClick={() => setStarting(true)}>
          <b>Start your first field</b>
          <span className="muted">{SOLO ? 'A blank NXL field, lanes only, or one someone sent you.' : 'A blank NXL field, lanes only, a copy of an event field, or one someone sent you.'}</span>
        </button>
      )}

      {(fields.length > 0 || heroInEvent) && (<>
      <h2 className="fh-head">Your fields</h2>
      <div className="fh-row">
        {others.map((f) => (
          <div key={f.id} className="fh-card">
            <button className="fh-card-pic" onClick={() => onOpen(f.id, 'walk')} aria-label={'Open ' + f.name}>
              <FieldThumb id={f.id} />
            </button>
            <div className="fh-card-head">
              <span>
                <b>{f.name}</b>
                <span className="muted small">{f.count} bunkers</span>
              </span>
              <button className="btn ghost" aria-label={'More for ' + f.name} onClick={() => setMenuFor(menuFor === f.id ? null : f.id)}>⋯</button>
            </div>
          </div>
        ))}
        <button className="fh-card fh-add" onClick={() => setStarting(true)} aria-label="New field">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          <span>New field</span>
        </button>
      </div>
      </>)}

      {menuFor && (() => {
        const f = fields.find((x) => x.id === menuFor);
        if (!f) return null;
        return (
          <Sheet title={f.name} onClose={() => setMenuFor(null)}>
            <div className="menu-list">
              <button className="btn" onClick={pick(() => f.id === def?.id ? stopDefault(f.id, TEAM) : setDefaultLayout(f.id))}>{defaultWords(f.id === def?.id)}</button>
              <button className="btn" onClick={pick(() => setRenaming(f))}>🏷️ Rename</button>
              <button className="btn" onClick={pick(() => void loadLayout(f.id).then((l) => l && shareLayoutFile(l)))}>📤 Share file</button>
              <button className="btn" onClick={pick(() => void duplicate(f))}>📄 Duplicate</button>
              {!SOLO && <button className="btn" onClick={pick(() => void loadAllEvents().then((events) => setMoving({ f, events })))}>📦 Move to an event</button>}
              <button className="btn danger-text" onClick={pick(() => setToDelete(f))}>{isExample(f.id) ? '↺ ' : '🗑️ '}{removeWords(f.name, isExample(f.id)).ok}</button>
            </div>
          </Sheet>
        );
      })()}

      {!SOLO && !!eventFields?.length && (
        <details className="fh-events">
          <summary>Event fields <span className="muted small">{eventFields.length}</span></summary>
          <EventFields list={eventFields} def={def?.id} onOpen={onEventField} onCopy={tryCopy} />
        </details>
      )}

      {starting && (
        <Sheet title="New field" onClose={() => setStarting(false)}>
          <div className="fh-starts">
            <button className="sb-start" onClick={start(() => void newField().then((id) => onOpen(id, 'make')))}>
              <span className="sb-start-icon">▢</span>
              <span><b>Blank field</b><span className="muted">Empty NXL field, start placing</span></span>
            </button>
            <button className="sb-start" onClick={start(() => void newField('Lanes only').then((id) => onOpen(id, 'plan')))}>
              <span className="sb-start-icon">〰</span>
              <span><b>Lanes only</b><span className="muted">No bunkers, just draw</span></span>
            </button>
            {!SOLO && (
              <button className="sb-start" onClick={start(() => void listEventFields().then(setCopying))}>
                <span className="sb-start-icon">⎘</span>
                <span><b>Copy an event field</b><span className="muted">A field from one of your events</span></span>
              </button>
            )}
            <button className="sb-start" onClick={start(() => setImporting(true))}>
              <span className="sb-start-icon">⤓</span>
              <span><b>Import</b><span className="muted">A pack, slide, or layout someone sent you</span></span>
            </button>
          </div>
        </Sheet>
      )}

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
        <RemoveConfirm
          name={toDelete.name}
          example={isExample(toDelete.id)}
          onOk={async () => {
            await onRemove(toDelete.id);
            setToDelete(null);
            refresh();
          }}
          onClose={() => setToDelete(null)}
        />
      )}

      {importing && (
        <Sheet title="Import" onClose={() => setImporting(false)}>
          <button className="btn primary sb-choose" onClick={() => fileRef.current?.click()}>Choose files…</button>
          <p className="muted small">A whole pack (slides and the layout file), one slide, or a layout file. A slide opens right where it was taken.</p>
          {importError && <p className="error">{importError}</p>}
          <details className="ss-more">
            <summary>Paste a layout code</summary>
            <textarea ref={pasteRef} className="text-input" rows={4} placeholder="DODGY1:…" />
            <div className="sheet-actions">
              <button className="btn" onClick={() => void finishImport(pasteRef.current?.value ?? '')}>Import code</button>
            </div>
          </details>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json,image/*"
            multiple
            hidden
            onChange={async (e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = '';
              if (!files.length) return;
              const r = await openFiles(files);
              if (r.id) {
                setImporting(false);
                onOpen(r.id, 'walk', r.spot);
              } else setImportError(r.error ?? 'Could not open that.');
            }}
          />
        </Sheet>
      )}
    </div>
  );
}

const defaultWords = (on: boolean) => (on ? '★ Default layout (tap to stop)' : '☆ Make it the default');

/** Each event's fields, grouped by event, newest event first. Try on a copy makes a free field that touches nothing. */
function EventFields({ list, def, onOpen, onCopy }: { list: EventField[]; def?: string; onOpen: (id: string, mode: EventFieldMode) => void; onCopy: (id: string) => void }) {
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
                <button className="btn sb-try" onClick={() => (f.id === def ? stopDefault(f.id) : setDefaultLayout(f.id))}>{defaultWords(f.id === def)}</button>
                <button className="btn sb-try" onClick={() => onCopy(f.id)}>⎘ Try on a copy</button>
              </div>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
