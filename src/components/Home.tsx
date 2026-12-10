import { useEffect, useRef, useState } from 'react';
import type { Layout, ViewStyle } from '../lib/types';
import LookButton from './LookButton';
import { deleteLayout, listLayouts, loadLayout, newId, saveLayout, type LayoutSummary } from '../lib/store';
import { codeToLayout } from '../lib/share';
import { Confirm, Sheet, TextPrompt } from './Sheet';

export default function Home({
  onOpen,
  onLibrary,
  onTrack,
  onRules,
  viewStyle,
  onViewStyle,
}: {
  onOpen: (id: string) => void;
  onLibrary: () => void;
  onTrack?: () => void;
  onRules: () => void;
  viewStyle?: ViewStyle;
  onViewStyle: (v: ViewStyle) => void;
}) {
  const [items, setItems] = useState<LayoutSummary[]>([]);
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [toDelete, setToDelete] = useState<LayoutSummary | null>(null);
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
          <img src={import.meta.env.BASE_URL + 'favicon.svg'} alt="" width={40} height={40} />
          <div>
            <h1>Dodgy</h1>
            <p className="muted">Field layouts</p>
          </div>
        </div>
        <div className="row gap">
          {onTrack && <button className="btn accent" onClick={onTrack}>Matches &amp; stats</button>}
          <LookButton value={viewStyle} onChange={onViewStyle} />
          <button className="btn" onClick={onRules}>Rulebook</button>
          <button className="btn" onClick={onLibrary}>Bunker library</button>
          <button className="btn" onClick={() => setImporting(true)}>Import</button>
          <button className="btn primary" onClick={() => setCreating(true)}>+ New layout</button>
        </div>
      </header>

      {items.length === 0 ? (
        <div className="empty">
          <p>No layouts yet.</p>
          <p className="muted">Start one for each tournament. Everything is saved on this iPad, so it works with no signal.</p>
          <button className="btn primary big" onClick={() => setCreating(true)}>+ New layout</button>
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
              <button className="btn ghost" onClick={() => void duplicate(s)}>Copy</button>
              <button className="btn ghost danger-text" onClick={() => setToDelete(s)}>Delete</button>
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
