import { lazy, Suspense, useContext, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import PageHead from '../components/PageHead';
import { Ic, LINE_ICON } from '../lib/lineIcons';
import { SECTION_ICON } from '../lib/sectionIcons';
import { Sheet, TextPrompt } from '../components/Sheet';
import { savedWhen } from '../components/LayoutsScreen';
import { loadLayout, newId, saveLayout, type LayoutSummary } from '../lib/store';
import { addSentBreakouts, codeToLayout, shareLayoutFile } from '../lib/share';
import { textToSpot, type Spot } from '../slides/spot';
import { fieldFor, openFiles, openSent } from '../slides/open';
import { loadAllEvents, moveLayout } from '../events/store';
import type { DodgyEvent } from '../events/types';
import type { BunkerType, Layout, Settings } from '../lib/types';
import { showDrawn } from '../lib/marks';
import { defaultIn, setDefaultLayout, stopDefault, useDefaultLayoutId } from '../lib/defaultLayout';
import { TEAM_DEFAULT } from '../lib/teamDefault';
import FieldThumb from './FieldThumb';
import { copyToSandbox, deleteField, lastField, listFields, newField, rememberField, type EventField, type SandboxMode } from './store';
import RemoveConfirm from './RemoveConfirm';
import { removeWords } from './removeWords';
import PlayIcon from '../components/PlayIcon';
import ShoePrints from '../components/ShoePrints';
import { MODE_ICON, type FieldList } from './FieldChips';
import { loadFieldView } from './fieldView';
import { SOLO } from '../lib/solo';
import { failWords } from '../lib/notSaved';
import { used } from '../lib/usage';
import { isTeamCopy } from '../lib/teamCopy';
import { copyBreakouts } from '../track/store';
import FieldHome from '../field/FieldHome';
import { closeDodgyMenu, DodgyNavContext } from '../components/DodgyMenu';
import PlayGame from '../play/PlayGame';
import type { GoTo } from '../play/setup';

/** Dodgy's team default. Field Day is for anyone, so only a person's own pick counts there. */
const TEAM = SOLO ? null : TEAM_DEFAULT;

/** Whose plan a team copy is, and whether it's the newest. Dodgy's own, so Field Day never ships it. */
const PlanBar = import.meta.env.MODE === 'field' ? null : lazy(() => import('../plans/PlanBar'));

const editor = () => import('../components/Editor');
const Editor = lazy(editor);

/**
 * Play, opened straight from a list: only the game loads. The field's own screen waits until you leave the game for it, so
 * it doesn't hold the game up, or sit in a phone's memory behind it. Its files come in once the game is open, as before.
 */
function PlayFirst({ id, library, settings, onLeave }: { id: string; library: BunkerType[]; settings: Settings; onLeave: (to?: GoTo) => void }) {
  const [layout, setLayout] = useState<Layout>();
  useEffect(() => {
    void loadLayout(id).then((l) => (l ? setLayout(l) : onLeave('home')));
    // Once: another field is another PlayFirst.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!layout) return <div className="play-game" />;
  return <PlayGame layout={layout} library={library} settings={settings} onClose={onLeave} onOpen={() => void editor().catch(() => {})} />;
}

/** Field Day's built-in example layouts (src/field/examples.ts): they start over instead of being deleted. */
export interface Examples {
  /** In the order they're shown. The first is the big one until another field has been opened or picked. */
  ids: string[];
  has: (id: string) => boolean;
  reset: (id: string) => Promise<void>;
}

/** The layout picked on Field Day's Home, or opened last, since the app opened. */
let picked: string | undefined;

/**
 * Fields (Goldy, Dec 15: "make the field layout its own thing"): every layout in one home, free or an event's, on the
 * same screen as Field Day (Goldy, Dec 24: "the exact same"). It opens straight into the last field. The other fields,
 * New, and All fields (the shelf: your last field big, Goldy's pick Home-B, Dec 17) are in the one field menu, top left
 * (Goldy's pick Menu-D, Dec 17).
 */
export default function SandboxScreen({
  library,
  settings,
  onSettings,
  start,
  examples,
  up,
  onPlans,
  onHome,
}: {
  library: BunkerType[];
  settings: Settings;
  onSettings: (p: Partial<Settings>) => void;
  /** 'last' = the last field (or the shelf if there is none), 'shelf', or a field to open. */
  start: 'last' | 'shelf' | { id: string; mode: SandboxMode };
  examples?: Examples;
  /** The page that opened the field: the green way back in its menu. */
  up?: FieldList['up'];
  /** Opens Team plans for a layout. Not in Field Day. */
  onPlans?: (from: { id: string; name: string }) => void;
  /** Field Day: whether its Home is showing, not a field. */
  onHome?: (home: boolean) => void;
}) {
  const [lists, setLists] = useState<Awaited<ReturnType<typeof listFields>> | null>(null);
  const [open, setOpen] = useState<{ id: string; mode: SandboxMode; spot?: Spot; play?: boolean } | null>(() =>
    textToSpot(location.hash) ? null : start === 'shelf' ? null : start === 'last' ? lastField() : start,
  );
  /** A slide's link opened the app (its QR code scanned): what to tell you if its layout isn't here. */
  const [linkNote, setLinkNote] = useState('');
  /** The team copy this person may change; any other opens only to look. */
  const [myCopy, setMyCopy] = useState<string>();
  /** The team copy that is safe to read: Team plans leaves it alone while it's open. */
  const [ready, setReady] = useState<string>();
  const refresh = () => void listFields().then(setLists);
  useEffect(refresh, []);
  const isEvent = (id: string) => !!lists?.inEvents.some((f) => f.id === id);
  // A remembered field that was deleted: show the shelf instead.
  useEffect(() => {
    if (lists && open && ![...lists.free, ...lists.inEvents, ...lists.team].some((f) => f.id === open.id)) setOpen(null);
  }, [lists, open]);

  const nav = useContext(DodgyNavContext);
  const home = !open;
  useEffect(() => onHome?.(home), [home]);
  const mode = open?.mode;
  useEffect(() => {
    if (!SOLO) used(mode === 'make' ? 'Build' : mode === 'walk' ? 'Walk' : mode === 'plan' ? 'Plan' : 'Fields');
  }, [mode]);

  const go: OpenField = (id, mode, spot, play) => {
    // Load the list first, so a brand-new field is in it before it opens.
    picked = id;
    void listFields().then((f) => {
      // An event's field never reopens in Build: it's locked, so Fields would open on the unlock question.
      rememberField(id, mode === 'make' && f.inEvents.some((x) => x.id === id) ? 'walk' : mode);
      setLists(f);
      setOpen({ id, mode, spot, play });
    });
  };

  /** Opens a layout someone sent, with everything drawn on it showing. */
  const goSent = async (id: string, spot?: Spot) => {
    const l = await loadLayout(id);
    if (l) onSettings(showDrawn(l, settings));
    go(id, 'walk', spot);
  };

  /** Deletes a field; an example goes back to how it came. */
  const remove = async (id: string) => {
    await deleteField(id);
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

  if (!lists) return <div className="home" />;
  if (!open)
    return (
      <>
        <Shelf fields={lists.free} eventFields={lists.inEvents} onOpen={go} onSent={(id, spot) => void goSent(id, spot)} refresh={refresh} onRemove={remove} examples={examples} />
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

  if (open.play) return <PlayFirst key={open.id} id={open.id} library={library} settings={settings} onLeave={(to) => (to === 'home' ? nav?.go('start') : go(open.id, to ?? 'walk'))} />;

  const team = isTeamCopy(open.id);
  const toPlans = onPlans && (() => onPlans({ id: open.id, name: [...lists.free, ...lists.inEvents, ...lists.team].find((f) => f.id === open.id)?.name ?? 'Field' }));
  return (
    <div className="sandbox">
      {team && PlanBar && toPlans && (
        <Suspense fallback={null}>
          <PlanBar
            key={open.id}
            local={open.id}
            onReady={() => setReady(open.id)}
            onAccess={(can) => {
              setMyCopy(can ? open.id : undefined);
              if (!can && open.mode !== 'walk') go(open.id, 'walk');
            }}
            onOpen={toPlans}
          />
        </Suspense>
      )}
      <div className="sb-field">
        {team && ready !== open.id ? <div className="loading">Loading…</div> : <Suspense fallback={<div className="loading">Loading…</div>}>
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
            onMode={(m) => go(open.id, m)}
            sandbox={{
              up,
              fields: lists.free,
              onPick: (id) => id !== open.id && go(id, 'walk'),
              onNew: () => void newField().then((id) => go(id, 'make')),
              onAll: () => setOpen(null),
              // An event's field is deleted from its event, never from here.
              onRemove: isEvent(open.id) || team ? undefined : () => removeOpen(open.id),
              onPlans: toPlans,
              copyFirst: team && myCopy !== open.id ? toPlans : undefined,
              example: !!examples?.has(open.id),
              event: isEvent(open.id),
            }}
          />
        </Suspense>}
      </div>
    </div>
  );
}

type OpenField = (id: string, mode: SandboxMode, spot?: Spot, play?: boolean) => void;

/** Fields leads with the default layout if one is picked, else your last field (Goldy's pick Home-B), else the newest. */
function pickHero(fields: LayoutSummary[], first?: string): LayoutSummary | undefined {
  const last = lastField();
  return fields.find((f) => f.id === last?.id) ?? fields.find((f) => f.id === first) ?? [...fields].sort((a, b) => b.updatedAt - a.updatedAt)[0];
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
function Shelf({ fields, eventFields, onOpen, onSent, refresh, onRemove, examples }: { fields: LayoutSummary[]; eventFields: EventField[]; onOpen: OpenField; onSent: (id: string, spot?: Spot) => void; refresh: () => void; onRemove: (id: string) => Promise<void>; examples?: Examples }) {
  const isExample = (id: string) => !!examples?.has(id);
  const tryCopy = (id: string) => void copyToSandbox(id).then((copy) => copy && onOpen(copy, 'make'));
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [copying, setCopying] = useState(false);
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
  /** Shows what changed: Field Day's options open in its menu, which would cover it. */
  const done = () => {
    closeDodgyMenu();
    refresh();
  };
  const duplicate = async (f: LayoutSummary) => {
    const l = await loadLayout(f.id);
    if (!l) return;
    const now = Date.now();
    const id = newId();
    await saveLayout({ ...l, id, name: l.name + ' (copy)', createdAt: now, updatedAt: now, savedAt: undefined });
    await copyBreakouts(f.id, id);
    done();
  };
  const finishImport = async (text: string) => {
    try {
      const id = await openSent(codeToLayout(text));
      await addSentBreakouts(id, text);
      setImporting(false);
      onSent(id);
    } catch (e) {
      setImportError(failWords(e, 'Could not read that field.'));
    }
  };

  // The default layout leads, an event's field included.
  const defId = useDefaultLayoutId();
  const def = defaultIn([...fields, ...eventFields], defId, TEAM);
  const [here, setHere] = useState(examples && picked);
  const hero = fields.find((f) => f.id === here) ?? def ?? pickHero(fields, examples?.ids[0]);
  const heroInEvent = !!hero && !fields.some((f) => f.id === hero.id);
  const openHero = (mode: SandboxMode, play?: boolean) => hero && onOpen(hero.id, mode, undefined, play);
  const rest = fields.filter((f) => f.id !== hero?.id);
  /** Field Day's: the ones somebody made, last changed first, then the ones it comes with. */
  const all = examples && [
    ...fields.filter((f) => !isExample(f.id)).sort((a, b) => b.updatedAt - a.updatedAt),
    ...examples.ids.flatMap((id) => fields.filter((f) => f.id === id)),
  ];
  // A closed tournament's layouts are for fun now, so they're out in the open; the rest stay folded.
  const past = eventFields.filter((f) => f.status === 'closed');
  const current = eventFields.filter((f) => f.status !== 'closed');
  const start = (fn: () => void) => () => {
    setStarting(false);
    fn();
  };

  const row = (title: string, list: LayoutSummary[]) => list.length > 0 && (<>
    <h2 className="fh-head">{title}</h2>
    <div className="fh-row">
      {list.map((f) => (
        <div key={f.id} className="fh-card">
          <button className="fh-card-pic" onClick={() => onOpen(f.id, 'walk')} aria-label={'Open ' + f.name}>
            <FieldThumb id={f.id} />
          </button>
          <div className="fh-card-head">
            <span>
              <b>{f.name}</b>
              <span className="muted small">{f.count} bunkers</span>
            </span>
            <button className="btn ghost" aria-label={'More for ' + f.name} onClick={() => setMenuFor(menuFor === f.id ? null : f.id)}><Ic n="dots" /></button>
          </div>
        </div>
      ))}
    </div>
  </>);

  return (
    <div className={all && hero ? 'field-home' : 'home sb-shelf fh'}>
      {all && hero ? (
        <FieldHome
          layouts={all}
          now={hero}
          onPick={(id) => setHere((picked = id))}
          onOpen={openHero}
          onNew={() => setStarting(true)}
          onMore={setMenuFor}
        />
      ) : (<>
      <PageHead page="sandbox-shelf" title={SOLO ? 'Field Day' : 'Fields'} add={{ label: 'New field', onClick: () => setStarting(true) }} />

      {hero ? (
        <section className="fh-hero">
          <button className="fh-hero-pic" onClick={() => openHero('walk')} aria-label={'Walk ' + hero.name}>
            <HeroPicture id={hero.id} />
            <span className="fh-hero-text">
              <b>{hero.name}</b>
              <small>{hero === def ? <><Ic n="starOn" /> Default layout</> : `${hero.count} bunkers · ${savedWhen({ savedAt: hero.updatedAt })}`}</small>
            </span>
          </button>
          <button className="fh-hero-dots" aria-label={'More for ' + hero.name} onClick={() => setMenuFor(hero.id)}><Ic n="dots" /></button>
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

      {row('Your fields', rest)}
      </>)}

      {menuFor && (() => {
        const inEvent = eventFields.some((x) => x.id === menuFor);
        const f = (inEvent ? eventFields : fields).find((x) => x.id === menuFor);
        if (!f) return null;
        return (
          <Sheet title={f.name} onClose={() => setMenuFor(null)}>
            <div className="menu-list">
              <button className="btn" onClick={pick(() => { f.id === def?.id ? stopDefault(f.id, TEAM) : setDefaultLayout(f.id); closeDodgyMenu(); })}>{defaultWords(f.id === def?.id)}</button>
              {!inEvent && <button className="btn" onClick={pick(() => setRenaming(f))}>Rename</button>}
              <button className="btn" onClick={pick(() => void loadLayout(f.id).then((l) => l && shareLayoutFile(l)))}>Share file</button>
              {/* An event's own field is renamed, moved, and deleted from its event. */}
              {inEvent ? <button className="btn" onClick={pick(() => tryCopy(f.id))}>Try on a copy</button> : <button className="btn" onClick={pick(() => void duplicate(f))}>Duplicate</button>}
              {!SOLO && !inEvent && <button className="btn" onClick={pick(() => void loadAllEvents().then((events) => setMoving({ f, events })))}>Move to an event</button>}
              {!inEvent && <button className="btn danger-text" onClick={pick(() => setToDelete(f))}>{removeWords(f.name, isExample(f.id)).ok}</button>}
            </div>
          </Sheet>
        );
      })()}

      {past.length > 0 && (<>
      <h2 className="fh-head">Closed tournaments</h2>
      <div className="fh-row fh-past">
        {past.map((f) => (
          <div key={f.id} className="fh-card">
            <button className="fh-card-pic" onClick={() => onOpen(f.id, 'walk')} aria-label={'Open ' + f.name}>
              <FieldThumb id={f.id} />
            </button>
            <div className="fh-card-head">
              <span>
                <b>{f.name}</b>
                {f.name !== f.eventName && <span className="muted small">{f.eventName}</span>}
              </span>
              <button className="btn ghost" aria-label={'More for ' + f.name} onClick={() => setMenuFor(f.id)}><Ic n="dots" /></button>
            </div>
            <button className="btn primary fh-play" aria-label={'Play ' + f.name} onClick={() => onOpen(f.id, 'walk', undefined, true)}><PlayIcon size={18} /> Play</button>
          </div>
        ))}
      </div>
      </>)}

      {!SOLO && current.length > 0 && (
        <details className="fh-events">
          <summary>Event fields <span className="muted small">{current.length}</span></summary>
          <EventFields list={current} def={def?.id} onOpen={onOpen} onCopy={tryCopy} />
        </details>
      )}

      {starting && (
        <Sheet title="New field" onClose={() => setStarting(false)}>
          <div className="fh-starts">
            <button className="sb-start" onClick={start(() => void newField().then((id) => onOpen(id, 'make')))}>
              <span className="sb-start-icon">{SECTION_ICON.plan}</span>
              <span><b>Blank field</b><span className="muted">Empty NXL field, start placing</span></span>
            </button>
            <button className="sb-start" onClick={start(() => void newField('Lanes only').then((id) => onOpen(id, 'plan')))}>
              <span className="sb-start-icon">{LINE_ICON.lanes}</span>
              <span><b>Lanes only</b><span className="muted">No bunkers, just draw</span></span>
            </button>
            {!SOLO && (
              <button className="sb-start" onClick={start(() => setCopying(true))}>
                <span className="sb-start-icon">{LINE_ICON.copy}</span>
                <span><b>Copy an event field</b><span className="muted">A field from one of your events</span></span>
              </button>
            )}
            <button className="sb-start" onClick={start(() => { setImportError(''); setImporting(true); })}>
              <span className="sb-start-icon">{LINE_ICON.import}</span>
              <span><b>Import</b><span className="muted">A pack, slide, or layout someone sent you</span></span>
            </button>
          </div>
        </Sheet>
      )}

      {copying && (
        <Sheet title="Copy an event field" onClose={() => setCopying(false)}>
          <p className="muted">The copy keeps the bunkers and plans. The event’s field stays as it is.</p>
          <div className="event-pick">
            {eventFields.length === 0 && <p className="muted">No event fields yet.</p>}
            {eventFields.map((f) => (
              <button key={f.id} className="btn big" onClick={() => void copyToSandbox(f.id).then((id) => { setCopying(false); if (id) onOpen(id, 'make'); })}>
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
              done();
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
            done();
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
                onSent(r.id, r.spot);
              } else setImportError(r.error ?? 'Could not open that.');
            }}
          />
        </Sheet>
      )}
    </div>
  );
}

const defaultWords = (on: boolean) => (on ? <><Ic n="starOn" /> Default layout (tap to stop)</> : <><Ic n="star" /> Make it the default</>);

/** Each event's fields, grouped by event, newest event first. Try on a copy makes a free field that touches nothing. */
function EventFields({ list, def, onOpen, onCopy }: { list: EventField[]; def?: string; onOpen: (id: string, mode: SandboxMode) => void; onCopy: (id: string) => void }) {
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
                  <button className="btn" onClick={() => onOpen(f.id, 'make')}><Ic n="edit" /> Build</button>
                  <button className="btn" onClick={() => onOpen(f.id, 'walk')}><ShoePrints /> Walk</button>
                  <button className="btn" onClick={() => onOpen(f.id, 'plan')}>Plan</button>
                </div>
                <button className="btn sb-try" onClick={() => (f.id === def ? stopDefault(f.id) : setDefaultLayout(f.id))}>{defaultWords(f.id === def)}</button>
                <button className="btn sb-try" onClick={() => onCopy(f.id)}>Try on a copy</button>
              </div>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
