// Your profile › This device (Plan B step 2): Import for any Dodgy file, the storage meter, and the Ready check.
// The Ready check is a button you tap before a weekend, never a reminder. Without sync a device can't see the
// others, so it shows its own version in large type for the staff to compare by eye.
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Confirm, Sheet } from './Sheet';
import { cleanupPlan, clipBytes, type GameNote } from '../track/gameNotes';
import { APP_VERSION } from '../lib/version';
import { loadSettings } from '../lib/store';
import { allSaved, OFFLINE_MB, saveAll } from '../lib/offline';
import { Ic } from '../lib/lineIcons';
import { storageSize } from '../lib/storageSize';

// Scan (Plan B step 8): the camera QR reader loads only when it opens.
const ScanSheet = lazy(() => import('../watch/ScanSheet'));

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
  const saved = await allSaved().catch(() => false);
  const s = await loadSettings().catch(() => null);
  return [
    { name: 'Data kept safe', ok: !!persisted, note: persisted ? 'This device won’t clear Dodgy’s data to save space.' : 'Add Dodgy to the Home Screen and open it from there; the device may clear data otherwise.' },
    { name: 'Works with no signal', ok: offline, note: offline ? 'Dodgy is stored for offline use.' : 'Open Dodgy once with signal, then reopen it.' },
    { name: 'Voice and physics deck saved', ok: saved, note: saved ? 'Both work with no signal.' : 'Tap Save everything for offline on Your profile.' },
    { name: 'Microphone allowed', ok: mic, note: mic === null ? 'This browser can’t say until the mic is first used. Try voice entry once in Scout.' : mic ? 'Voice entry can listen.' : 'Allow the microphone for Dodgy in Settings.' },
    { name: 'Starting data in place', ok: !!s?.seeded?.includes('events-v1'), note: s?.seeded?.includes('events-v1') ? 'Events and the Library are set up.' : 'Reopen Dodgy so it can finish setting up.' },
  ];
}

export default function ThisDevice({ onRestore }: { onRestore: (b: { text: string; at: number; items: number }) => void }) {
  const [msg, setMsg] = useState('');
  const [used, setUsed] = useState<{ used: number; quota: number } | null>(null);
  const [checks, setChecks] = useState<Check[] | null>(null);
  const pick = useRef<HTMLInputElement>(null);
  const [scan, setScan] = useState(false);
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
      <p className="muted small">Import takes any Dodgy file from AirDrop, Messages, or Files (a match, tournament, layout, archive, backup, or a watcher’s scouting) and puts it where it belongs.</p>
      <div className="row gap wrap">
        <button className="btn primary" onClick={() => pick.current?.click()}>Import a file…</button>
        <button className="btn" onClick={() => setScan(true)}>Scan watcher QR codes</button>
        <button className="btn" onClick={() => void readyChecks().then(setChecks)}><Ic n="check" /> Ready check</button>
        <input ref={pick} type="file" multiple hidden onChange={(e) => { const fs = [...(e.target.files ?? [])]; if (fs.length) void bring(fs); e.target.value = ''; }} />
      </div>
      {msg && <p className="small td-msg" role="status">{msg}</p>}
      {used && (
        <div className="storage-meter" aria-label="Storage used">
          <span className="small">Dodgy uses <b>{storageSize(used.used)}</b>{used.quota ? ` of ${storageSize(used.quota)} this device allows` : ''}.</span>
          {used.quota > 0 && <span className="meter"><i style={{ width: `${Math.min(100, Math.max(1, (used.used / used.quota) * 100))}%` }} /></span>}
        </div>
      )}
      <VoiceClips />
      {scan && (
        <Suspense fallback={null}>
          <ScanSheet onClose={() => setScan(false)} />
        </Suspense>
      )}
      {checks && (
        <Sheet title="Ready check" onClose={() => setChecks(null)}>
          <p className="ready-version">Dodgy {APP_VERSION}</p>
          <p className="muted small">Every staff device should show the same version. If one is older, open it with signal and tap Update now.</p>
          <ul className="ready-list">
            {checks.map((c) => (
              <li key={c.name} className={c.ok === true ? 'pass' : c.ok === false ? 'fail' : 'unknown'}>
                <b>{c.ok === true ? <><Ic n="check" /> Pass</> : c.ok === false ? <><Ic n="cross" /> Fail</> : '? Can’t tell'}</b> {c.name}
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

/** Is this the Home Screen app? On an iPhone or iPad it keeps its own copy, apart from Safari's. */
const onHomeScreen = () => window.matchMedia('(display-mode: standalone)').matches;

/** Save everything for offline (Goldy, Dec 23): the app is always stored; this adds the two big downloads. */
export function OfflinePanel() {
  const [state, setState] = useState<'checking' | 'ask' | 'saving' | 'saved' | 'failed'>('checking');
  const [percent, setPercent] = useState(0);
  useEffect(() => {
    void allSaved().catch(() => false).then((ok) => setState(ok ? 'saved' : 'ask'));
  }, []);
  const save = async () => {
    setPercent(0);
    setState('saving');
    try {
      await saveAll(setPercent);
      setState('saved');
    } catch {
      setState('failed');
    }
  };
  return (
    <section className="lib-panel offline-panel">
      <div className="ev-kicker">No internet</div>
      {!onHomeScreen() && <p className="muted small">Do this in the Home Screen app. It keeps its own copy, apart from Safari’s.</p>}
      {state === 'saved' ? (
        <p className="small" role="status"><Ic n="check" /> Everything is saved for offline.</p>
      ) : (
        <>
          <p className="muted small">Dodgy already opens with no internet. This adds voice scouting and the physics deck.</p>
          <button className="btn primary" disabled={state === 'saving' || state === 'checking'} onClick={() => void save()}>
            {state === 'saving' ? `Saving… ${percent}%` : `Save everything for offline (${OFFLINE_MB} MB)`}
          </button>
          {state === 'saving' && <p className="muted small">Keep Dodgy open until it’s done.</p>}
          {state === 'failed' && <p className="small" role="alert">It didn’t finish. Check the internet and tap again; it carries on from where it stopped.</p>}
        </>
      )}
    </section>
  );
}

/**
 * Old audio cleanup (Plan B step 3a): clips already packed in a Close out clear in one tap; any other clip asks
 * first, so a Close out never loses one. Kept (📌) clips always stay.
 */
function VoiceClips() {
  const [notes, setNotes] = useState<GameNote[] | null>(null);
  const [ask, setAsk] = useState(false);
  const store = () => import('../track/gameNotesStore');
  const reload = () => void store().then((s) => s.listNotes()).then(setNotes);
  useEffect(reload, []);
  if (!notes || !notes.some((n) => n.kind === 'clip' && !n.cleared)) return null;
  const plan = cleanupPlan(notes);
  const size = (l: GameNote[]) => mb(clipBytes(l));
  const clear = async (l: GameNote[]) => {
    await (await store()).clearAudio(l.map((n) => n.id));
    setAsk(false);
    reload();
  };
  return (
    <div className="voice-clips">
      <span className="small">Voice clips use <b>{size(notes)}</b>.</span>
      {plan.free.length > 0 && <button className="btn" onClick={() => void clear(plan.free)}>Clear {plan.free.length} already in a Close out ({size(plan.free)})</button>}
      {plan.ask.length > 0 && <button className="btn" onClick={() => setAsk(true)}>Clear {plan.ask.length} not closed out yet…</button>}
      {ask && (
        <Confirm
          title="Clear these clips?"
          message={`${plan.ask.length} clips (${size(plan.ask)}) aren’t in a Close out yet, so their audio would be gone for good. Their words stay. Kept clips stay.`}
          okLabel="Clear them"
          danger
          onOk={() => void clear(plan.ask)}
          onClose={() => setAsk(false)}
        />
      )}
    </div>
  );
}
