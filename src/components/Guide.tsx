import { useLayoutEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { GUIDES, SECTION_NAMES, SETUP, type GuidePage, type GuideSpot } from '../lib/guide';
import { guideId } from '../lib/renames';

// ---- Which page is showing -------------------------------------------------------------
// Every page's header says which guide it uses. The newest one on screen wins (so the 3D view,
// which opens on top of the 2D field, shows its own guide), and closing it falls back.

let stack: { id: number; page: GuidePage }[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());

export function useGuidePage(page: GuidePage) {
  const [id] = useState(() => nextId++);
  useLayoutEffect(() => {
    stack = [...stack.filter((s) => s.id !== id), { id, page }];
    emit();
    return () => {
      stack = stack.filter((s) => s.id !== id);
      emit();
    };
  }, [id, page]);
}

function currentPage(): GuidePage {
  return stack.length ? stack[stack.length - 1].page : 'home';
}

function useCurrentPage() {
  return useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    currentPage,
  );
}

// ---- Fix notes (saved on this iPad) ----------------------------------------------------

export interface FixNote {
  id: string;
  page: GuidePage;
  spot?: string;
  text: string;
  at: number;
  done?: boolean;
}

const NOTES_KEY = 'dodgy:fixnotes';
const SETUP_KEY = 'dodgy:setupdone';

function loadNotes(): FixNote[] {
  try {
    // Fix notes written before Study was renamed Review keep pointing at the same page.
    return (JSON.parse(localStorage.getItem(NOTES_KEY) ?? '[]') as FixNote[]).map((n) => ({ ...n, page: guideId(n.page) as GuidePage }));
  } catch {
    return [];
  }
}
function saveNotes(n: FixNote[]) {
  localStorage.setItem(NOTES_KEY, JSON.stringify(n));
}

/** All open notes as plain text, grouped by page, ready to paste into a chat. */
export function fixListText(notes: FixNote[]): string {
  const open = notes.filter((n) => !n.done);
  if (!open.length) return '';
  const pages = [...new Set(open.map((n) => n.page))];
  const lines = ['Dodgy fix list (' + new Date().toLocaleDateString() + ')', ''];
  for (const p of pages) {
    lines.push('▸ ' + (GUIDES[p]?.title ?? p));
    for (const n of open.filter((x) => x.page === p)) lines.push('  • ' + (n.spot ? n.spot + ': ' : '') + n.text);
    lines.push('');
  }
  return lines.join('\n').trim();
}

// ---- Finding things on screen ----------------------------------------------------------

function norm(s: string) {
  return s.replace(/\s+/g, ' ').trim();
}

/** Is this element really showing (on screen and not covered by something else)? */
function showing(el: Element): boolean {
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  if (r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth) return false;
  const x = Math.min(innerWidth - 2, Math.max(1, r.left + r.width / 2));
  const y = Math.min(innerHeight - 2, Math.max(1, r.top + r.height / 2));
  for (const top of document.elementsFromPoint(x, y)) {
    if (top.closest('.guide-layer')) continue;
    return el === top || el.contains(top) || top.contains(el);
  }
  return false;
}

/** Everything on screen that matches, best match first (exact words before "starts with"). */
function findAll(f: string): Element[] {
  if (f.startsWith('btn:')) {
    const want = f.slice(4);
    const exact: Element[] = [];
    const starts: Element[] = [];
    for (const el of document.querySelectorAll('button, [role="tab"], select, .tab, .chip')) {
      if (el.closest('.guide-layer')) continue;
      const t = norm((el as HTMLElement).innerText ?? el.textContent ?? '');
      if (t === want) exact.push(el);
      else if (t.startsWith(want)) starts.push(el);
    }
    return [...exact, ...starts].filter(showing);
  }
  try {
    return [...document.querySelectorAll(f)].filter((el) => !el.closest('.guide-layer') && showing(el));
  } catch {
    return [];
  }
}

/** Where a spot is on screen, skipping things another spot already points at. */
function locate(s: GuideSpot, taken: Set<Element>): Element | null {
  for (const f of Array.isArray(s.find) ? s.find : [s.find]) {
    const el = findAll(f).find((e) => !taken.has(e));
    if (el) return el;
  }
  return null;
}

// ---- The ? button and the guide --------------------------------------------------------

/** The ? button. Sits top left on every page, next to the house (or the logo on the home page). */
export function GuideButton({ big = false }: { big?: boolean }) {
  const [open, setOpen] = useState(false);
  const page = useCurrentPage();
  const count = useOpenNoteCount(page, open);
  return (
    <>
      <button className={'btn guide-btn' + (big ? ' big-sq' : '')} onClick={() => setOpen(true)} aria-label="Guide and notes for this page" title="Guide">
        <span className="guide-q">?</span>
        {big && <span className="sq-label">Guide</span>}
        {count > 0 && <span className="guide-count">{count}</span>}
      </button>
      {open && <GuideSheet page={page} onClose={() => setOpen(false)} />}
    </>
  );
}

function useOpenNoteCount(page: GuidePage, open: boolean) {
  // Re-read whenever the guide closes, so the little number stays right.
  return useMemo(() => (open ? 0 : loadNotes().filter((n) => n.page === page && !n.done).length), [page, open]);
}

type Tab = 'page' | 'setup' | 'notes';

export function GuideSheet({ page, onClose }: { page: GuidePage; onClose: () => void }) {
  const g = GUIDES[page];
  const [tab, setTab] = useState<Tab>('page');
  const [notes, setNotesState] = useState<FixNote[]>(loadNotes);
  const setNotes = (n: FixNote[]) => {
    setNotesState(n);
    saveNotes(n);
  };
  // Only the things that are on screen right now, in the guide's order.
  const [spots, setSpots] = useState<{ spot: GuideSpot; el: Element }[]>([]);
  useLayoutEffect(() => {
    const found: { spot: GuideSpot; el: Element }[] = [];
    const seen = new Set<Element>();
    for (const s of g.spots) {
      const el = locate(s, seen);
      if (el) {
        seen.add(el);
        found.push({ spot: s, el });
      }
    }
    setSpots(found);
  }, [g]);
  const [tour, setTour] = useState<number | null>(null);
  const [setupAll, setSetupAll] = useState(loadSetup);
  const toggleSetup = (section: string, i: number) => {
    const cur = setupAll[section] ?? [];
    const next = { ...setupAll, [section]: cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i] };
    setSetupAll(next);
    localStorage.setItem(SETUP_KEY, JSON.stringify(next));
  };
  const [draft, setDraft] = useState('');
  const [draftSpot, setDraftSpot] = useState<string | undefined>();
  const [toast, setToast] = useState<string | null>(null);
  const flash = (t: string) => {
    setToast(t);
    window.setTimeout(() => setToast(null), 2500);
  };

  const pageNotes = notes.filter((n) => n.page === page);
  const openCount = notes.filter((n) => !n.done).length;

  const addNote = () => {
    const text = draft.trim();
    if (!text) return;
    setNotes([...notes, { id: Math.random().toString(36).slice(2), page, spot: draftSpot, text, at: Date.now() }]);
    setDraft('');
    setDraftSpot(undefined);
    flash('Note saved');
  };

  const sendList = async () => {
    const text = fixListText(notes);
    if (!text) return flash('No open notes to send');
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Dodgy fix list', text });
        return;
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
    }
    await copyList();
  };
  const copyList = async () => {
    const text = fixListText(notes);
    if (!text) return flash('No open notes to copy');
    try {
      await navigator.clipboard.writeText(text);
      flash('Copied. Paste it into the chat.');
    } catch {
      flash('Couldn’t copy on this iPad');
    }
  };

  const noteAbout = (name: string) => {
    setDraftSpot(name);
    setTour(null);
    setTab('notes');
  };

  if (tour !== null && spots[tour]) {
    return <Tour spots={spots} at={tour} onAt={setTour} onList={() => setTour(null)} onClose={onClose} onNote={noteAbout} />;
  }

  const setupDone = setupAll[g.section] ?? [];
  const steps = SETUP[g.section];

  return (
    <div className="guide-layer" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="guide-panel" role="dialog" aria-label="Guide">
        <div className="guide-head">
          <div>
            <div className="guide-where">{SECTION_NAMES[g.section]}</div>
            <h2>{g.title}</h2>
          </div>
          <button className="btn ghost" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="guide-tabs">
          <button className={'guide-tab' + (tab === 'page' ? ' on' : '')} onClick={() => setTab('page')}>This page</button>
          <button className={'guide-tab' + (tab === 'setup' ? ' on' : '')} onClick={() => setTab('setup')}>First-time setup</button>
          <button className={'guide-tab' + (tab === 'notes' ? ' on' : '')} onClick={() => setTab('notes')}>
            My notes{pageNotes.filter((n) => !n.done).length > 0 && <b className="guide-tab-count">{pageNotes.filter((n) => !n.done).length}</b>}
          </button>
        </div>

        {tab === 'page' && (
          <div className="guide-body">
            <p className="guide-about">{g.about}</p>
            {spots.length > 0 && (
              <button className="btn primary guide-walk" onClick={() => setTour(0)}>▶ Walk me through this page ({spots.length})</button>
            )}
            <ol className="guide-spots">
              {spots.map((s, i) => (
                <li key={s.spot.name + i}>
                  <button className="guide-spot" onClick={() => setTour(i)}>
                    <span className="guide-num">{i + 1}</span>
                    <span>
                      <b>{s.spot.name}</b>
                      <span>{s.spot.text}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
            <p className="guide-hint">Tap any line to see where it is on the page.</p>
            {page === 'build-list' && <EventsSafety />}
          </div>
        )}

        {tab === 'setup' && (
          <div className="guide-body">
            <p className="guide-about">Doing {SECTION_NAMES[g.section] === 'Getting started' ? 'this' : SECTION_NAMES[g.section]} for the first time? Follow these in order and tick them off.</p>
            <ol className="guide-setup">
              {steps.map((s, i) => {
                const done = setupDone.includes(i);
                return (
                  <li key={i}>
                    <button className={'guide-step' + (done ? ' done' : '')} onClick={() => toggleSetup(g.section, i)}>
                      <span className="guide-check">{done ? '✓' : i + 1}</span>
                      <span>{s}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        )}

        {tab === 'notes' && (
          <div className="guide-body">
            <p className="guide-about">Jot down anything on this page to fix or change. Notes stay on this iPad.</p>
            {draftSpot && (
              <div className="guide-about-chip">
                About: <b>{draftSpot}</b> <button className="link-btn" onClick={() => setDraftSpot(undefined)}>✕</button>
              </div>
            )}
            <textarea className="text-input guide-note-in" rows={3} value={draft} placeholder="What should change? (tap the mic on the keyboard to talk)" onChange={(e) => setDraft(e.target.value)} />
            <div className="guide-row">
              <button className="btn primary" disabled={!draft.trim()} onClick={addNote}>Save note</button>
            </div>
            <ul className="guide-notes">
              {pageNotes.length === 0 && <li className="muted small">No notes on this page yet.</li>}
              {pageNotes.map((n) => (
                <li key={n.id} className={n.done ? 'done' : ''}>
                  <button className="guide-tick" onClick={() => setNotes(notes.map((x) => (x.id === n.id ? { ...x, done: !x.done } : x)))} aria-label={n.done ? 'Mark not fixed' : 'Mark fixed'}>
                    {n.done ? '✓' : ''}
                  </button>
                  <span className="guide-note-text">
                    {n.spot && <b>{n.spot}: </b>}
                    {n.text}
                  </span>
                  <button className="link-btn danger-text" onClick={() => setNotes(notes.filter((x) => x.id !== n.id))}>Delete</button>
                </li>
              ))}
            </ul>
            <div className="guide-send">
              <div className="small muted">{openCount} open note{openCount === 1 ? '' : 's'} on all pages</div>
              <div className="guide-row">
                <button className="btn" onClick={() => void copyList()}>Copy all</button>
                <button className="btn blue" onClick={() => void sendList()}>📤 Send my fix list</button>
              </div>
            </div>
          </div>
        )}
        {toast && <div className="guide-toast">{toast}</div>}
      </aside>
    </div>
  );
}

// Setup ticks, saved on this iPad.
function loadSetup(): Record<string, number[]> {
  try {
    const saved = JSON.parse(localStorage.getItem(SETUP_KEY) ?? '{}') as Record<string, number[]>;
    return Object.fromEntries(Object.entries(saved).map(([k, v]) => [guideId(k), v]));
  } catch {
    return {};
  }
}
/** Walk-through: dims the page and rings one thing at a time, with a bubble that says what it is. */
function Tour({ spots, at, onAt, onList, onClose, onNote }: { spots: { spot: GuideSpot; el: Element }[]; at: number; onAt: (i: number) => void; onList: () => void; onClose: () => void; onNote: (name: string) => void }) {
  const cur = spots[at];
  const [r, setR] = useState<DOMRect>(() => cur.el.getBoundingClientRect());
  useLayoutEffect(() => {
    setR(cur.el.getBoundingClientRect());
  }, [cur]);
  const pad = 6;
  const ring = {
    left: Math.max(2, r.left - pad),
    top: Math.max(2, r.top - pad),
    width: Math.min(innerWidth - 4, r.width + pad * 2),
    height: Math.min(innerHeight - 4, r.height + pad * 2),
  };
  // Bubble goes below the ring if there's room, otherwise above, otherwise in the middle.
  const bw = Math.min(380, innerWidth - 24);
  const bh = 190;
  let top: number;
  if (ring.top + ring.height + 12 + bh < innerHeight) top = ring.top + ring.height + 12;
  else if (ring.top - 12 - bh > 0) top = ring.top - 12 - bh;
  else top = innerHeight / 2 - bh / 2;
  const left = Math.min(innerWidth - bw - 12, Math.max(12, ring.left + ring.width / 2 - bw / 2));
  const last = at === spots.length - 1;
  return (
    <div className="guide-layer tour">
      <div className="guide-ring" style={ring} />
      <div className="guide-bubble" style={{ top, left, width: bw }} role="dialog" aria-label={cur.spot.name}>
        <div className="guide-bubble-head">
          <span className="guide-num">{at + 1}</span>
          <b>{cur.spot.name}</b>
          <span className="spacer" />
          <span className="small muted">
            {at + 1} of {spots.length}
          </span>
        </div>
        <p>{cur.spot.text}</p>
        <div className="guide-row">
          <button className="btn ghost-text" onClick={onList}>☰ List</button>
          <button className="btn ghost-text" onClick={() => onNote(cur.spot.name)}>📝 Note</button>
          <span className="spacer" />
          <button className="btn" disabled={at === 0} onClick={() => onAt(at - 1)}>‹</button>
          {last ? (
            <button className="btn primary" onClick={onClose}>Done</button>
          ) : (
            <button className="btn primary" onClick={() => onAt(at + 1)}>Next ›</button>
          )}
        </div>
      </div>
    </div>
  );
}


/** Build › ? : the safety copy made before the move to events, and a way to take the move back out. */
function EventsSafety() {
  const [msg, setMsg] = useState('');
  const download = async () => {
    const { get } = await import('idb-keyval');
    const b = await get('backup:pre-events-v1');
    if (!b) return setMsg('No backup on this iPad yet.');
    const file = new File([JSON.stringify(b)], 'dodgy-backup-before-events.json', { type: 'application/json' });
    const { shareFiles } = await import('../lib/share');
    const r = await shareFiles([file], 'Dodgy backup');
    setMsg(r === 'cancelled' ? '' : 'Backup saved.');
  };
  return (
    <div className="guide-safety">
      <h3>Events safety</h3>
      <p className="muted small">Before your layouts were sorted into events, a backup was made (without pictures). You can keep a copy, or undo the sort.</p>
      <div className="row gap wrap">
        <button className="btn" onClick={() => void download()}>⬇️ Download backup</button>
        <button className="btn" onClick={() => location.assign(location.pathname + '?undo-events')}>↩ Undo the event sort</button>
        <button className="btn" onClick={() => location.assign(location.pathname + '?redo-events')}>↪ Sort into events again</button>
      </div>
      {msg && <p className="small">{msg}</p>}
    </div>
  );
}
