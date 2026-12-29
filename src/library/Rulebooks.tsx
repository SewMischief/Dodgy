import { useEffect, useRef, useState } from 'react';
import { Confirm, Sheet, TextPrompt } from '../components/Sheet';
import { Ic } from '../lib/lineIcons';
import { BOOKS, LAST_BOOK } from '../rules/books';
import { addOwn, loadOwn, removeOwn, renameOwn, type OwnBook } from '../rules/own';
import type { ReadBook } from '../rules/upload';

/** Library › Rulebooks: the NXL's, and any a coach, owner, or captain adds from a PDF. A tap opens one in Rules. */
export default function Rulebooks({ onRules }: { onRules: () => void }) {
  const [own, setOwn] = useState<OwnBook[]>([]);
  const [busy, setBusy] = useState(false);
  const [say, setSay] = useState('');
  const [found, setFound] = useState<(ReadBook & { name: string }) | null>(null);
  const [change, setChange] = useState<{ what: 'name' | 'delete'; book: OwnBook } | null>(null);
  const pick = useRef<HTMLInputElement>(null);
  const refresh = () => loadOwn().then(setOwn);
  useEffect(() => void refresh(), []);

  const open = (id: string) => {
    localStorage.setItem(LAST_BOOK, id);
    onRules();
  };
  const read = async (file: File) => {
    setBusy(true);
    setSay('');
    try {
      const reader = await import('../rules/upload').catch(() => {
        throw new Error('Adding a rulebook needs a signal the first time. Try again when you have one.');
      });
      const name = file.name.replace(/\.pdf$/i, '').replace(/[-_]+/g, ' ').trim();
      setFound({ ...(await reader.readPdf(file, crypto.randomUUID())), name });
    } catch (e) {
      setSay((e as Error).message);
    }
    setBusy(false);
  };
  const add = async () => {
    if (!found) return;
    const { book, has, name } = found;
    try {
      await addOwn({ id: book.id, name: name.trim(), added: Date.now(), has }, book);
    } catch {
      setSay('It didn’t fit on this device. Make some room, and add it again.');
    }
    setFound(null);
    void refresh();
  };

  return (
    <div className="lib-panel">
      <div className="row gap">
        <span className="spacer" />
        <button className="btn primary" disabled={busy} onClick={() => pick.current?.click()}>{busy ? 'Reading the PDF…' : '+ Add rulebook'}</button>
        <input ref={pick} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void read(f); }} />
      </div>
      {say && <p className="error" role="alert">{say}</p>}
      {BOOKS.map((b) => (
        <button key={b.id} className="lib-tab lib-book" onClick={() => open(b.id)}><span>{b.title}</span><b>›</b></button>
      ))}
      {own.map((b) => (
        <div key={b.id} className="row lib-own">
          <button className="lib-tab lib-book" onClick={() => open(b.id)}><span>{b.name}<small className="muted">{b.has}</small></span><b>›</b></button>
          <button className="btn ghost icon" aria-label={`Rename ${b.name}`} onClick={() => setChange({ what: 'name', book: b })}><Ic n="edit" /></button>
          <button className="btn ghost icon danger-text" aria-label={`Delete ${b.name}`} onClick={() => setChange({ what: 'delete', book: b })}><Ic n="trash" /></button>
        </div>
      ))}
      <p className="muted small">Added rulebooks stay on this device.</p>

      {found && (
        <Sheet title="Add rulebook" onClose={() => setFound(null)}>
          <label className="field-label" htmlFor="book-name">Name</label>
          <input id="book-name" className="text-input" value={found.name} maxLength={60} onChange={(e) => setFound({ ...found, name: e.target.value })} />
          <p>Found {found.has}.</p>
          {found.book.byPage && <p className="muted small">Its rules aren’t numbered in a way Dodgy knows, so it’s split by page. Search still works.</p>}
          {found.pictures > 0 && <p className="muted small">{found.pictures === 1 ? '1 page is only a picture, and comes' : `${found.pictures} pages are only pictures, and come`} in empty.</p>}
          <div className="sheet-actions">
            <button className="btn" onClick={() => setFound(null)}>Cancel</button>
            <button className="btn primary" disabled={!found.name.trim()} onClick={() => void add()}>Add</button>
          </div>
        </Sheet>
      )}
      {change?.what === 'name' && (
        <TextPrompt title="Rename rulebook" initial={change.book.name} okLabel="Save" onClose={() => setChange(null)} onOk={(name) => {
          setChange(null);
          if (name.trim()) void renameOwn(change.book.id, name.trim()).then(refresh);
        }} />
      )}
      {change?.what === 'delete' && (
        <Confirm title="Delete rulebook?" message={`“${change.book.name}” leaves this device, with your highlights and notes on it.`} okLabel="Delete" danger onClose={() => setChange(null)} onOk={() => {
          setChange(null);
          void removeOwn(change.book.id).then(refresh);
        }} />
      )}
    </div>
  );
}
