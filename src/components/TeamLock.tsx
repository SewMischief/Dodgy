import { useState, type ReactNode } from 'react';
import { signIn, signedIn } from '../lib/guests';

/** Dodgy's guest list (Goldy's pick Name-A): your name, once per device, before anything else opens. */
export default function TeamLock({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(() => !!signedIn(localStorage));
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);
  if (open) return <>{children}</>;
  const submit = async () => {
    setBusy(true);
    const g = await signIn(name, localStorage).catch(() => null);
    setBusy(false);
    setWrong(!g);
    if (g) setOpen(true);
  };
  return (
    <div className="team-lock">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <img src={import.meta.env.BASE_URL + 'app-icon.svg'} alt="" width={72} height={72} />
        <h1>Dodgy</h1>
        <p className="muted">Type your name to open Dodgy on this device.</p>
        <input
          className="text-input"
          autoComplete="name"
          autoCapitalize="words"
          aria-label="Your name"
          placeholder="First and last name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setWrong(false);
          }}
          autoFocus
        />
        {wrong && <p className="error" role="alert">That name isn't on the list yet. Ask Goldy to add you.</p>}
        <button className="btn primary" type="submit" disabled={busy || !name.trim()}>{busy ? 'Checking…' : 'Open Dodgy'}</button>
      </form>
    </div>
  );
}
