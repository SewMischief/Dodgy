import { useRef, useState, type ReactNode } from 'react';
import { HOLD_MS, isOpen, letIn, refusal } from '../lib/guests';

/**
 * Dodgy's lock (Goldy, Dec 18): big logo, one name box, Open. No name opens Dodgy; the only way in is holding the
 * logo for 10 full seconds, with no countdown or hint.
 */
export default function TeamLock({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(() => isOpen(localStorage));
  const [name, setName] = useState('');
  const [tries, setTries] = useState(-1);
  const [wrong, setWrong] = useState(false);
  const hold = useRef<number | undefined>(undefined);
  if (open) return <>{children}</>;
  const letGo = () => window.clearTimeout(hold.current);
  const press = () => {
    letGo();
    hold.current = window.setTimeout(() => {
      letIn(localStorage);
      setOpen(true);
    }, HOLD_MS);
  };
  return (
    <div className="team-lock">
      <form
        onSubmit={(e) => {
          e.preventDefault();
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
      </form>
    </div>
  );
}
