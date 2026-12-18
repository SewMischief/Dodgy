import { useRef, useState, type ReactNode } from 'react';
import { HOLD_MS, letIn, signIn, signedIn } from '../lib/guests';

/**
 * Dodgy's guest list (Goldy's pick Name-A, look per Goldy Dec 18): big logo, one name box, Open. Nothing else on
 * screen. Holding the logo for 10 full seconds also lets you in, with no countdown or hint.
 */
export default function TeamLock({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(() => !!signedIn(localStorage));
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);
  const hold = useRef<number | undefined>(undefined);
  if (open) return <>{children}</>;
  const submit = async () => {
    setBusy(true);
    const g = await signIn(name, localStorage).catch(() => null);
    setBusy(false);
    setWrong(!g);
    if (g) setOpen(true);
  };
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
          void submit();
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
        {wrong && <p className="error" role="alert">That name isn't on the list.</p>}
        <button className="btn primary" type="submit" disabled={busy || !name.trim()}>{busy ? 'Checking…' : 'Open'}</button>
      </form>
    </div>
  );
}
