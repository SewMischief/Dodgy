import { useEffect, useRef, useState } from 'react';
import { Confirm, Sheet, TextPrompt } from '../components/Sheet';
import { Ic, LINE_ICON } from '../lib/lineIcons';
import { BOOKS, LAST_BOOK } from '../rules/books';
import { addOwn, loadOwn, NO_SIGNAL, removeOwn, renameOwn, type OwnBook } from '../rules/own';
import { canShare, checkTeam, removeForTeam, share } from '../rules/team';
import type { ReadBook } from '../rules/upload';

/**
 * Library › Rulebooks: the NXL's, and any a coach, owner, or captain adds from a PDF. A tap opens one in Rules.
 * Whoever has the Game plan level in the team's app can add one for the whole team.
 */
export default function Rulebooks({ onRules }: { onRules: () => void }) {
  const [own, setOwn] = useState<OwnBook[]>([]);
  const [busy, setBusy] = useState('');
  const [say, setSay] = useState('');
  const [found, setFound] = useState<(ReadBook & { name: string }) | null>(null);
  const [change, setChange] = useState<{ what: 'name' | 'delete'; book: OwnBook } | null>(null);
  const pick = useRef<HTMLInputElement>(null);
  const refresh = () => loadOwn().then(setOwn);
  useEffect(() => {
    void refresh();
    // Whether this person may send comes with the list, so it's drawn again either way.
    void checkTeam().then(refresh).catch(() => {});
  }, []);
  const send = async (b: OwnBook) => {
    setBusy('Sending to the team…');
    setSay((await share(b)) ?? '');
    setBusy('');
    void refresh();
  };

  const open = (id: string) => {
    localStorage.setItem(LAST_BOOK, id);
    onRules();
  };
  const read = async (file: File) => {
    setBusy('Reading the PDF…');
    setSay('');
    try {
      const reader = await import('../rules/upload').catch(() => {
        throw new Error(NO_SIGNAL);
      });
      const name = file.name.replace(/\.pdf$/i, '').replace(/[-_]+/g, ' ').trim();
      setFound({ ...(await reader.readPdf(file, crypto.randomUUID())), name });
    } catch (e) {
      setSay((e as Error).message);
    }
    setBusy('');
  };
  const add = async (team: boolean) => {
    if (!found) return;
    const { book, has, name } = found;
    const b: OwnBook = { id: book.id, name: name.trim(), added: Date.now(), has };
    setFound(null);
    setSay('');
    try {
      await addOwn(b, book);
      if (team) await send(b);
    } catch {
      setSay('It didn’t fit on this device. Make some room, and add it again.');
    }
    void refresh();
  };

  return (
    <div className="lib-panel">
      <div className="row gap">
        <span className="spacer" />
        <button className="btn primary" disabled={!!busy} onClick={() => pick.current?.click()}>{busy || '+ Add rulebook'}</button>
        <input ref={pick} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void read(f); }} />
      </div>
      {say && <p className="error" role="alert">{say}</p>}
      {BOOKS.map((b) => (
        <button key={b.id} className="lib-tab lib-book" onClick={() => open(b.id)}><span>{b.title}</span><b>›</b></button>
      ))}
      {own.filter((b) => !b.broken || b.team?.mine).map((b) => (
        <div key={b.id} className="row lib-own">
          <button className="lib-tab lib-book" disabled={b.broken} onClick={() => open(b.id)}><span>{b.name}<small className="muted">{b.broken ? `Can’t be read · Team, from ${b.team?.by}` : b.team ? `${b.has} · Team, from ${b.team.by}` : b.removed ? `${b.has} · Not the team’s anymore` : b.has}</small></span>{!b.broken && <b>›</b>}</button>
          {!b.team && !b.removed && canShare() && <button className="btn ghost icon" aria-label={`Send ${b.name} to the team`} disabled={!!busy} onClick={() => void send(b)}>{LINE_ICON.share}</button>}
          {!b.team && <button className="btn ghost icon" aria-label={`Rename ${b.name}`} onClick={() => setChange({ what: 'name', book: b })}><Ic n="edit" /></button>}
          {(!b.team || b.team.mine) && <button className="btn ghost icon danger-text" aria-label={`Delete ${b.name}`} onClick={() => setChange({ what: 'delete', book: b })}><Ic n="trash" /></button>}
        </div>
      ))}
      {!canShare() && own.some((b) => !b.team) && <p className="muted small">Rulebooks you add stay on this device.</p>}

      {found && (
        <Sheet title="Add rulebook" onClose={() => setFound(null)}>
          <label className="field-label" htmlFor="book-name">Name</label>
          <input id="book-name" className="text-input" value={found.name} maxLength={60} onChange={(e) => setFound({ ...found, name: e.target.value })} />
          <p>Found {found.has}.</p>
          {found.book.byPage && <p className="muted small">Its rules aren’t numbered in a way Dodgy knows, so it’s split by page. Search still works.</p>}
          {found.pictures > 0 && <p className="muted small">{found.pictures === 1 ? '1 page is only a picture, and comes' : `${found.pictures} pages are only pictures, and come`} in empty.</p>}
          <div className="sheet-actions">
            <button className="btn" onClick={() => setFound(null)}>Cancel</button>
            {canShare() ? (
              <>
                <button className="btn" disabled={!found.name.trim()} onClick={() => void add(false)}>Just me</button>
                <button className="btn primary" disabled={!found.name.trim()} onClick={() => void add(true)}>Whole team</button>
              </>
            ) : (
              <button className="btn primary" disabled={!found.name.trim()} onClick={() => void add(false)}>Add</button>
            )}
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
        <Confirm title={change.book.team ? 'Delete it for the whole team?' : 'Delete rulebook?'} message={change.book.team ? `“${change.book.name}” goes away for everyone, and there’s no undo. Whoever added it keeps a copy, and so does anyone with highlights or notes on it.` : `“${change.book.name}” leaves this device, with your highlights and notes on it.`} okLabel={change.book.team ? 'Delete for everyone' : 'Delete'} danger onClose={() => setChange(null)} onOk={() => {
          setChange(null);
          const { id, team } = change.book;
          void (team ? removeForTeam(id) : removeOwn(id)).then((no) => setSay(no || '')).then(refresh);
        }} />
      )}
    </div>
  );
}
