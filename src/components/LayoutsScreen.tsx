import { useEffect, useRef, useState } from 'react';
import type { EventInfo, Layout } from '../lib/types';
import PageTools from './PageTools';
import { deleteLayout, listLayouts, loadLayout, newId, saveLayout, type LayoutSummary } from '../lib/store';
import { codeToLayout, shareLayoutFile } from '../lib/share';
import { Confirm, Sheet, TextPrompt } from './Sheet';
import { formatDates } from '../lib/marks';
import HomeButton from './HomeButton';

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

  const refresh = () => void listLayouts().then(setItems);
  useEffect(refresh, []);

  const create = async (name: string) => {
    const now = Date.now();
    const l: Layout = { id: newId(), name: name.trim() || 'New layout', createdAt: now, updatedAt: now, bunkers: [], zones: [] };
    await saveLayout(l);
    onOpen(l.id);
  };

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
    await saveLayout(copy);
    refresh();
  };

  const rename = async (s: LayoutSummary, name: string) => {
    const l = await loadLayout(s.id);
    if (!l || !name.trim()) return;
    await saveLayout({ ...l, name: name.trim(), updatedAt: Date.now() });
    refresh();
  };

  const openInfo = async (s: LayoutSummary) => setInfo((await loadLayout(s.id)) ?? null);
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
            <button className="btn primary" onClick={() => setCreating(true)}>+ New layout</button>
          </div>
        )}
      </header>

      {items.length === 0 ? (
        <div className="empty">
          <p>No layouts yet.</p>
          <p className="muted">{viewOnly ? 'Build a layout first, then come back here.' : 'Start one for each tournament. Everything is saved on this iPad, so it works with no signal.'}</p>
          {!viewOnly && <button className="btn primary big" onClick={() => setCreating(true)}>+ New layout</button>}
        </div>
      ) : (
        <ul className="layout-list">
          {items.map((s) => (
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
                    <button className="btn" role="menuitem" onClick={pick(() => void openInfo(s))}>✏️ Edit info</button>
                    <button className="btn" role="menuitem" onClick={pick(() => setRenaming(s))}>🏷️ Rename</button>
                    <button className="btn" role="menuitem" onClick={pick(() => void duplicate(s))}>📄 Copy</button>
                    <button className="btn" role="menuitem" onClick={pick(() => setDupRenaming(s))}>📑 Duplicate &amp; rename</button>
                    <button className="btn" role="menuitem" onClick={pick(() => setCleaning(s))}>🧽 Clean copy</button>
                    <button className="btn" role="menuitem" onClick={pick(() => void share(s))}>📤 Share file</button>
                    <button className="btn danger-text" role="menuitem" onClick={pick(() => void removeLayout(s))}>🗑️ Delete</button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      {creating && (
        <TextPrompt
          title="New layout"
          label="Tournament or layout name"
          placeholder="e.g. World Cup 2026"
          okLabel="Create"
          onOk={(v) => void create(v)}
          onClose={() => setCreating(false)}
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
            setToDelete(null);
            refresh();
          }}
          onClose={() => setToDelete(null)}
        />
      )}
    </div>
  );
}
