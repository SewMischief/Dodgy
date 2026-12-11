import { useEffect, useRef, useState } from 'react';
import type { Layout } from '../lib/types';
import PageTools from './PageTools';
import { deleteLayout, listLayouts, loadLayout, newId, saveLayout, type LayoutSummary } from '../lib/store';
import { codeToLayout } from '../lib/share';
import { Confirm, Sheet, TextPrompt } from './Sheet';
import HomeButton from './HomeButton';

/**
 * The layout list. Build opens a layout in the editor; Plan and Study open it in the field walk.
 * The bunker library lives here too (it's seldom used, so it's not on the home page).
 */
export default function LayoutsScreen({
  mode,
  onOpen,
  onLibrary,
  onRosters,
  onTeams,
  onHome,
}: {
  mode: 'build' | 'plan' | 'study';
  onOpen: (id: string) => void;
  onLibrary: () => void;
  onRosters?: () => void;
  onTeams?: () => void;
  onHome: () => void;
}) {
  const study = mode !== 'build';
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

  const duplicate = async (s: LayoutSummary) => {
    const l = await loadLayout(s.id);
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
            <h1>{mode === 'plan' ? 'Plan' : study ? 'Study' : 'Build'}</h1>
            <p className="muted">{mode === 'plan' ? 'Pick a layout to plan: draw lanes, bounces and breakouts' : study ? 'Pick a layout to study: view only, with the player and 3D' : 'Layouts and team rosters for each tournament'}</p>
          </div>
        </div>
        <span className="home-tools">
          <PageTools page={`${mode}-list`} />
        </span>
        {!study && (
          <div className="row gap">
            {onRosters && <button className="btn blue" onClick={onRosters}>👥 Rosters</button>}
            {onTeams && mode === 'build' && <button className="btn blue" onClick={onTeams}>🛡️ Team pages</button>}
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
          <p className="muted">{study ? 'Build a layout first, then come back here.' : 'Start one for each tournament. Everything is saved on this iPad, so it works with no signal.'}</p>
          {!study && <button className="btn primary big" onClick={() => setCreating(true)}>+ New layout</button>}
        </div>
      ) : (
        <ul className="layout-list">
          {items.map((s) => (
            <li key={s.id}>
              <button className="layout-open" onClick={() => onOpen(s.id)}>
                <span className="layout-name">{s.name}</span>
                {s.event && <span className="small layout-event">{s.event}</span>}
                <span className="muted small">
                  {s.count} bunkers · {s.savedAt ? 'Saved ' + new Date(s.savedAt).toLocaleDateString() : 'Not saved yet'}
                </span>
              </button>
              {!study && <button className="btn ghost" onClick={() => void duplicate(s)}>Copy</button>}
              {!study && <button className="btn ghost danger-text" onClick={() => void removeLayout(s)}>Delete</button>}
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
