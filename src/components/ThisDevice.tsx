// Your profile › This device (Plan B step 2): Import for any Dodgy file, the storage meter, and the Ready check.
// The Ready check is a button you tap before a weekend, never a reminder. Without sync a device can't see the
// others, so it shows its own version in large type for the staff to compare by eye.
import { useEffect, useRef, useState } from 'react';
import { Sheet } from './Sheet';
import { APP_VERSION } from '../lib/version';
import { loadSettings } from '../lib/store';

const mb = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

export interface Check {
  name: string;
  ok: boolean | null;
  note: string;
}

/** The Ready check: what this device can confirm about itself. null = this browser can't tell. */
async function readyChecks(): Promise<Check[]> {
  const persisted = await navigator.storage?.persisted?.().catch(() => false);
  const offline = !!navigator.serviceWorker?.controller;
  let mic: boolean | null = null;
  try {
    const p = await navigator.permissions.query({ name: 'microphone' as PermissionName });
    mic = p.state === 'granted' ? true : p.state === 'denied' ? false : null;
  } catch {
    mic = null;
  }
  const s = await loadSettings().catch(() => null);
  return [
    { name: 'Data kept safe', ok: !!persisted, note: persisted ? 'This device won’t clear Dodgy’s data to save space.' : 'Add Dodgy to the Home Screen and open it from there; the device may clear data otherwise.' },
    { name: 'Works with no signal', ok: offline, note: offline ? 'Dodgy is stored for offline use.' : 'Open Dodgy once with signal, then reopen it.' },
    { name: 'Microphone allowed', ok: mic, note: mic === null ? 'This browser can’t say until the mic is first used. Try voice entry once in Track.' : mic ? 'Voice entry can listen.' : 'Allow the microphone for Dodgy in Settings.' },
    { name: 'Starting data in place', ok: !!s?.seeded?.includes('events-v1'), note: s?.seeded?.includes('events-v1') ? 'Events and the Library are set up.' : 'Reopen Dodgy so it can finish setting up.' },
  ];
}

export default function ThisDevice({ onRestore }: { onRestore: (b: { text: string; at: number; items: number }) => void }) {
  const [msg, setMsg] = useState('');
  const [used, setUsed] = useState<{ used: number; quota: number } | null>(null);
  const [checks, setChecks] = useState<Check[] | null>(null);
  const pick = useRef<HTMLInputElement>(null);
  useEffect(() => {
    void navigator.storage?.estimate?.().then((e) => setUsed({ used: e.usage ?? 0, quota: e.quota ?? 0 }));
  }, []);

  const bring = async (files: File[]) => {
    const out: string[] = [];
    const me = (await import('../track/store')).loadPrefs().then((p) => p.me).catch(() => undefined);
    for (const f of files) {
      try {
        const r = await (await import('../lib/bringIn')).bringIn(await f.text(), await me);
        if ('backup' in r) onRestore(r.backup);
        else out.push(r.message);
      } catch (e) {
        out.push(`${f.name}: ${e instanceof Error ? e.message : 'could not be read.'}`);
      }
    }
    setMsg(out.join(' · '));
  };

  return (
    <section className="lib-panel this-device">
      <div className="ev-kicker">Bring in and check</div>
      <p className="muted small">Import takes any Dodgy file from AirDrop, Messages, or Files (a match, tournament, layout, archive, or backup) and puts it where it belongs.</p>
      <div className="row gap wrap">
        <button className="btn primary" onClick={() => pick.current?.click()}>📥 Import a file…</button>
        <button className="btn" onClick={() => void readyChecks().then(setChecks)}>✓ Ready check</button>
        <input ref={pick} type="file" multiple hidden onChange={(e) => { const fs = [...(e.target.files ?? [])]; if (fs.length) void bring(fs); e.target.value = ''; }} />
      </div>
      {msg && <p className="small td-msg" role="status">{msg}</p>}
      {used && (
        <div className="storage-meter" aria-label="Storage used">
          <span className="small">Dodgy uses <b>{mb(used.used)}</b>{used.quota ? ` of ${mb(used.quota)} this device allows` : ''}.</span>
          {used.quota > 0 && <span className="meter"><i style={{ width: `${Math.min(100, Math.max(1, (used.used / used.quota) * 100))}%` }} /></span>}
        </div>
      )}
      {checks && (
        <Sheet title="Ready check" onClose={() => setChecks(null)}>
          <p className="ready-version">Dodgy {APP_VERSION}</p>
          <p className="muted small">Every staff device should show the same version. If one is older, open it with signal and tap Update now.</p>
          <ul className="ready-list">
            {checks.map((c) => (
              <li key={c.name} className={c.ok === true ? 'pass' : c.ok === false ? 'fail' : 'unknown'}>
                <b>{c.ok === true ? '✓ Pass' : c.ok === false ? '✗ Fail' : '? Can’t tell'}</b> {c.name}
                <span className="muted small">{c.note}</span>
              </li>
            ))}
          </ul>
          <div className="sheet-actions">
            <button className="btn primary" onClick={() => setChecks(null)}>Done</button>
          </div>
        </Sheet>
      )}
    </section>
  );
}
