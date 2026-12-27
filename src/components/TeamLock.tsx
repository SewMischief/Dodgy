import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ANYONE, HOLD_MS, NAMES, isOpen, letIn, refusal, tellRefused, whoIs } from '../lib/guests';
import { lockShowing } from '../lib/update';
import { RELEASE } from '../lib/version';
import { UPRISING } from '../track/uprising';

/** Emails Goldy a name entered, let in or not (Goldy, Dec 26). It waits on this device until there's signal. */
function tell(name: string, text: string) {
  const about = `Lock screen, Dodgy ${RELEASE}\n${navigator.userAgent}`;
  void import('../lib/teamNotes').then((n) => n.sendNote({ text, name, about })).catch(() => {});
}

/**
 * Dodgy's lock (Goldy, Dec 18 and 26): big logo, one name box, Open. People type their name, or pick it from
 * Uprising's list. Whether other names get in is ANYONE in lib/guests. Holding the logo for 3 full seconds also opens it,
 * with no countdown or hint.
 */
export default function TeamLock({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(() => isOpen(localStorage));
  const [name, setName] = useState('');
  const [tries, setTries] = useState(-1);
  const [wrong, setWrong] = useState(false);
  const hold = useRef<number | undefined>(undefined);
  // Here, not in the app, so a refused name kept without signal goes out from the lock too.
  useEffect(() => void import('../lib/teamNotes').then((n) => n.watchNotes()).catch(() => {}), []);
  const idle = !name || wrong;
  useEffect(() => (open ? undefined : lockShowing(idle)), [open, idle]);
  if (open) return <>{children}</>;
  const letGo = () => window.clearTimeout(hold.current);
  const enter = (who?: string) => {
    if (who) tell(who, `${who} opened Dodgy. ${NAMES.includes(who) ? 'On' : 'Not on'} the Uprising list.`);
    letIn(localStorage, who);
    setOpen(true);
  };
  const press = () => {
    letGo();
    hold.current = window.setTimeout(() => enter(), HOLD_MS);
  };
  return (
    <div className="team-lock">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const who = whoIs(name) ?? (ANYONE ? name.trim() : undefined);
          if (who) return enter(who);
          if (tellRefused(localStorage, name)) tell(name.trim(), `“${name.trim()}” tried to open Dodgy and was refused.`);
          setTries((t) => t + 1);
          setWrong(true);
        }}
      >
        <img
          className="team-lock-logo"
          src={import.meta.env.BASE_URL + 'app-icon.svg'}
          alt="Dodgy"
          width={160}
          height={160}
          draggable={false}
          onPointerDown={press}
          onPointerUp={letGo}
          onPointerLeave={letGo}
          onPointerCancel={letGo}
          onContextMenu={(e) => e.preventDefault()}
        />
        <input
          className="text-input"
          autoComplete="name"
          autoCapitalize="words"
          maxLength={40}
          aria-label="Name"
          placeholder="Name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setWrong(false);
          }}
        />
        {wrong && <p className="error" role="alert">{refusal(tries)}</p>}
        <button className="btn primary" type="submit" disabled={!name.trim()}>Open</button>
        <select className="text-input" aria-label="Pick your name" value="" onChange={(e) => enter(e.target.value)}>
          <option value="" disabled>Or pick your name</option>
          {([['Players', UPRISING.players], ['Coaches', UPRISING.coaches], ['Staff', UPRISING.staff]] as const).map(([label, names]) => (
            <optgroup key={label} label={label}>
              {names.map((n) => <option key={n}>{n}</option>)}
            </optgroup>
          ))}
        </select>
      </form>
    </div>
  );
}
