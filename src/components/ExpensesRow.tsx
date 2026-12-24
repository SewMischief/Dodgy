import { useState } from 'react';
import { groupLink, savedGroup, saveGroup } from '../lib/spliit';
import { Sheet } from './Sheet';

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const RECEIPT = (
  <svg viewBox="0 0 24 24" {...S} aria-hidden="true">
    <path d="M5 3h14v18l-2.5-1.6L14 21l-2-1.6L10 21l-2.5-1.6L5 21z" />
    <path d="M14.5 8.3c-.5-.8-1.4-1.2-2.5-1.2-1.4 0-2.5.7-2.5 1.9 0 2.7 5 1.2 5 3.9 0 1.2-1.1 1.9-2.5 1.9-1.2 0-2.1-.4-2.6-1.3M12 5.7v10.6" />
  </svg>
);
const OUT = (
  <svg viewBox="0 0 24 24" {...S} aria-hidden="true">
    <path d="M9 6h9v9M18 6L6 18" />
  </svg>
);

/**
 * Expenses on the Team page (Goldy's pick E3, Dec 23): opens the team's Spliit group in the browser. The first tap
 * asks for the group's link, once on each device.
 */
export function ExpensesRow() {
  const [link, setLink] = useState(savedGroup);
  const [asking, setAsking] = useState(false);
  const name = (
    <>
      {RECEIPT}
      <span>
        <b>Expenses</b>
        <small>Who paid, and who owes</small>
      </span>
      {OUT}
    </>
  );
  return (
    <>
      {link ? (
        <div className="ex-row">
          <a className="team-row" href={link} target="_blank" rel="noopener noreferrer">{name}</a>
          <button className="fm-link" onClick={() => setAsking(true)}>Change link</button>
        </div>
      ) : (
        <button className="team-row" onClick={() => setAsking(true)}>{name}</button>
      )}
      {asking && (
        <Sheet title="Expenses" onClose={() => setAsking(false)}>
          <LinkForm
            was={link}
            onSave={(l) => {
              saveGroup(l);
              setLink(l);
              setAsking(false);
              window.open(l, '_blank', 'noopener,noreferrer');
            }}
          />
        </Sheet>
      )}
    </>
  );
}

function LinkForm({ was, onSave }: { was: string | null; onSave: (link: string) => void }) {
  const [text, setText] = useState(was ?? '');
  const [wrong, setWrong] = useState(false);
  return (
    <form
      className="ex-form"
      onSubmit={(e) => {
        e.preventDefault();
        const l = groupLink(text);
        if (l) onSave(l);
        else setWrong(true);
      }}
    >
      <p>Paste your team’s Spliit link. You only do this once on each device.</p>
      <input
        className="text-input"
        inputMode="url"
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        aria-label="Spliit link"
        placeholder="https://spliit.app/groups/…"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setWrong(false);
        }}
      />
      {wrong && <p className="error" role="alert">That isn’t a Spliit group link. Open the group in Spliit, tap Share, and copy the link.</p>}
      <button className="btn primary" type="submit" disabled={!text.trim()}>Save and open</button>
      <p className="muted small">Anyone with this link can see and change the group, so only share it with the team.</p>
    </form>
  );
}
