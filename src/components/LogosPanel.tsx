import { useEffect, useRef, useState, type ReactNode } from 'react';
import { bunkerLabel } from '../play/drill';
import { typeById, palette } from '../lib/library';
import { canShareLogos, dropOwnLogo, kitPicks, logosFull, MAX_LOGOS, NO_LOGO, pickLogo, saveOwnLogo, takesLogo, toggleLogo, type ChangePicks, type Kit, type LogoPic, type LogoPicks } from '../lib/logos';
import { finishLogo, openPicture, type Behind } from '../lib/logoUpload';
import { newId } from '../lib/store';
import { say as sayAnywhere } from '../lib/say';
import { APP_NAME, LOGO_UPLOADS } from '../lib/solo';
import type { BunkerType, PlacedBunker } from '../lib/types';
import type { MenuPage } from '../sandbox/FieldMenu';
import { Ic } from '../lib/lineIcons';
import { teamLogos } from './useLogos';

/** What's open: the list, one bunker, or a logo being added or changed. */
export type LogosAt = { at: 'list'; say?: string } | { at: 'bunker'; id: string } | { at: 'add'; picture: HTMLCanvasElement; plain: boolean; name: string } | { at: 'mine'; logo: LogoPic };

/** New picks, or a change to whatever they are by then, for one that had to wait for the team's app. */
export type PickLogos = LogoPicks | ChangePicks;

interface Props {
  open: LogosAt;
  go: (to: LogosAt | null) => void;
  picks: LogoPicks;
  /** The kit the bunkers have now, picked or from the theme. */
  kit: Kit;
  onPicks: (p: PickLogos) => void;
  /** Ours, then the ones added here. */
  pics: LogoPic[];
  /** Added logos changed: read them again. */
  onOwn: () => Promise<void>;
  bunkers: PlacedBunker[];
  library: BunkerType[];
}

function Tile({ logo, on, dim, onClick }: { logo: LogoPic; on: boolean; dim?: boolean; onClick: () => void }) {
  return (
    <button className={'lg-tile' + (on ? ' on' : '') + (dim ? ' dim' : '')} style={{ background: palette.body }} onClick={onClick} aria-pressed={on} aria-label={logo.name}>
      <img src={logo.url} alt="" draggable={false} />
      {on && <span className="lg-tick"><Ic n="check" /></span>}
    </button>
  );
}

/** Logos on the bunkers (Goldy, Dec 29): in the field's one menu, in place of the rest of it while it's open. */
export function logosPage(p: Props): MenuPage {
  const close = () => p.go(null);
  const list = () => p.go({ at: 'list' });
  if (p.open.at === 'list') return { title: 'Logos', back: 'Options', onBack: close, close, body: <List {...p} said={p.open.say} /> };
  if (p.open.at === 'bunker') {
    const id = p.open.id;
    const b = p.bunkers.find((x) => x.id === id);
    const t = b && typeById(p.library, b.typeId);
    return { title: b ? b.name || t?.name || bunkerLabel(b) : 'Bunker', back: 'Logos', onBack: list, close, body: b ? <OneBunker {...p} b={b} /> : null };
  }
  if (p.open.at === 'mine') return { title: p.open.logo.team ? p.open.logo.name : 'Your logo', back: 'Logos', onBack: list, close, body: <Mine {...p} logo={p.open.logo} /> };
  return { title: 'Add a logo', back: 'Logos', onBack: list, close, body: <Add {...p} from={p.open} /> };
}

function List({ go, picks: picked, kit, onPicks, pics, said = '' }: Props & { said?: string }) {
  const file = useRef<HTMLInputElement>(null);
  const picks = kitPicks(picked, kit);
  const [say, setSay] = useState(said);
  const [editing, setEditing] = useState(false);
  const here = useHere();
  const mine = pics.filter((p) => p.url.startsWith('data:') && p.team?.mine !== false);
  const editMine = editing && mine.length > 0;
  const has = (id: string) => pics.some((p) => p.id === id);
  const full = logosFull(picks, has);
  const open = async (f: File | undefined) => {
    if (!f) return;
    try {
      const { picture, plain } = await openPicture(f);
      if (here.current) go({ at: 'add', picture, plain, name: f.name.replace(/\.[^.]*$/, '').replace(/[-_]+/g, ' ').slice(0, 30) });
    } catch {
      setSay('That picture didn’t open. Try another one.');
    }
  };
  return (
    <>
      <Seg label="Bunkers">
        {([['normal', 'Normal'], ['dbs', 'Worn DBS']] as const).map(([k, name]) => (
          <button key={k} className={'fs-chip' + (kit === k ? ' on' : '')} onClick={() => onPicks({ ...picked, kit: k })} aria-pressed={kit === k}>
            {name}
          </button>
        ))}
      </Seg>
      <small className="fs-h">Logos</small>
      <div className="lg-grid">
        {(editMine ? mine : pics).map((p) => (
          <Tile key={p.id} logo={p} on={!editMine && picks.on.includes(p.id)} dim={!editMine && !picks.on.includes(p.id)}
            onClick={() => {
              if (editMine) return go({ at: 'mine', logo: p });
              setSay(full && !picks.on.includes(p.id) ? `${MAX_LOGOS} at most. Uncheck one first.` : '');
              onPicks(toggleLogo(picks, p.id, has));
            }}
          />
        ))}
        {LOGO_UPLOADS && !editMine && <button className="lg-tile plain" onClick={() => file.current?.click()}>+ Add</button>}
      </div>
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => (void open(e.target.files?.[0]), (e.target.value = ''))} />
      <p className="lg-note" aria-live="polite">{say || (editMine ? 'Tap one to change or remove it.' : kit === 'dbs' && !picked.on.length ? 'DBS goes on the cans, Maya temples, and giant bricks. Check more to mix them across every bunker, or tap a bunker to pick its own.' : `${APP_NAME} mixes the checked logos across the bunkers. Tap a bunker to pick its own.`)}</p>
      <div className="lg-two">
        <button className="fs-chip" onClick={() => onPicks({ ...picks, on: pics.slice(0, MAX_LOGOS).map((p) => p.id) })}>Check all</button>
        <button className="fs-chip" onClick={() => onPicks({ ...picked, on: [], own: {} })}>{kit === 'dbs' ? 'Just DBS' : 'No logos'}</button>
        {mine.length > 0 && <button className="fs-chip wide" onClick={() => setEditing(!editMine)}>{editMine ? 'Done' : 'Edit added logos'}</button>}
      </div>
    </>
  );
}

function OneBunker({ picks, onPicks, pics, b }: Props & { b: PlacedBunker }) {
  if (!takesLogo(b)) return <p className="lg-note">Snake beams and clovers don’t wear logos.</p>;
  const own = picks.own[b.id];
  const word = (label: string, id: string | null, on: boolean) => (
    <button className={'lg-tile plain' + (on ? ' on' : '')} onClick={() => onPicks(pickLogo(picks, b.id, id))} aria-pressed={on}>
      {label}
      {on && <span className="lg-tick"><Ic n="check" /></span>}
    </button>
  );
  return (
    <>
      <div className="lg-grid">
        {word('Mix', null, !own)}
        {word('None', NO_LOGO, own === NO_LOGO)}
        {pics.map((p) => <Tile key={p.id} logo={p} on={own === p.id} onClick={() => onPicks(pickLogo(picks, b.id, p.id))} />)}
      </div>
      <p className="lg-note">Every side that wears one gets the same logo.</p>
    </>
  );
}

const Seg = ({ label, children }: { label: string; children: ReactNode }) => (
  <>
    <small className="fs-h">{label}</small>
    <div className="fs-seg lg-seg" role="group" aria-label={label}>{children}</div>
  </>
);
const NameBox = ({ name, set }: { name: string; set: (n: string) => void }) => (
  <label className="lg-name">
    <small className="fs-h">Name</small>
    <input value={name} maxLength={30} onChange={(e) => set(e.target.value)} />
  </label>
);

/** Whether this page is still open, for after a wait. */
function useHere() {
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => void (here.current = false);
  }, []);
  return here;
}

const sendLogo = (l: LogoPic) => teamLogos!().then((t) => t.shareLogo(l)).catch(() => 'Couldn’t reach the team’s app. Try again with signal.');

function Add({ go, onPicks, pics, onOwn, library, from }: Props & { from: Extract<LogosAt, { at: 'add' }> }) {
  const [name, setName] = useState(from.name);
  const [behind, setBehind] = useState<Behind>('nothing');
  const [clear, setClear] = useState(from.plain);
  const [done, setDone] = useState<(Pick<LogoPic, 'url' | 'w' | 'h'> & { seen?: string }) | null>(null);
  const [say, setSay] = useState('');
  useEffect(() => {
    let alive = true;
    const pic = finishLogo(from.picture, { clear, behind });
    setDone(pic);
    void import('../lib/logoPreview')
      .then((m) => m.logoPreview(library, { id: 'new', name: '', ...pic }))
      .then((seen) => alive && setDone({ ...pic, seen }))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [from.picture, clear, behind, library]);
  const [busy, setBusy] = useState(false);
  const here = useHere();
  const save = async (team: boolean) => {
    if (!done || busy) return;
    setBusy(true);
    const id = 'my-' + newId();
    const logo = { id, name: name.trim() || 'My logo', url: done.url, w: done.w, h: done.h };
    try {
      await saveOwnLogo(logo);
    } catch {
      setBusy(false);
      return setSay('This device is full, so it wasn’t saved.');
    }
    const no = team ? await sendLogo(logo) : undefined;
    await onOwn().catch(() => {});
    onPicks((now) => (now.on.includes(id) ? now : toggleLogo(now, id, (x) => pics.some((p) => p.id === x))));
    // Gone somewhere else while it was sending: stay there, and only say so if it didn't go.
    if (here.current) go({ at: 'list', say: no && `It’s on this device only. ${no}` });
    else if (no) sayAnywhere(`“${logo.name}” is on this device only. ${no}`);
  };
  return (
    <>
      <div className="lg-seen" style={done?.seen ? undefined : { background: palette.body }}>{done && <img src={done.seen ?? done.url} alt="Your logo on a bunker" />}</div>
      <NameBox name={name} set={setName} />
      {from.plain && (
        <label className="dm-row fs-row lg-row">
          <span>Clear its background</span>
          <input type="checkbox" className="dm-switch" checked={clear} onChange={(e) => setClear(e.target.checked)} />
        </label>
      )}
      <Seg label="Behind it">
        {(['nothing', 'white', 'black'] as const).map((k) => (
          <button key={k} className={'fs-chip' + (behind === k ? ' on' : '')} onClick={() => setBehind(k)} aria-pressed={behind === k}>
            {k[0].toUpperCase() + k.slice(1)}
          </button>
        ))}
      </Seg>
      {canShareLogos() ? (
        <div className="lg-two lg-who">
          <button className="btn" onClick={() => void save(false)} disabled={!done || busy}>Just me</button>
          <button className="btn primary" onClick={() => void save(true)} disabled={!done || busy}>{busy ? 'Saving…' : 'Whole team'}</button>
        </div>
      ) : (
        <button className="btn primary lg-save" onClick={() => void save(false)} disabled={!done || busy}>Save</button>
      )}
      <p className="lg-note" aria-live="polite">{say || (canShareLogos() ? 'Whole team: everyone signed in on Team gets it.' : 'Saved on this device only.')}</p>
    </>
  );
}

function Mine({ go, onOwn, logo }: Props & { logo: LogoPic }) {
  const [name, setName] = useState(logo.name);
  const [sure, setSure] = useState(false);
  const [say, setSay] = useState('');
  const [busy, setBusy] = useState(false);
  const here = useHere();
  /** Back to the list, or it stays here and says why not. Gone somewhere else meanwhile, it stays there. */
  const back = async (did: Promise<string | undefined | void>) => {
    setBusy(true);
    const no = await did.catch(() => 'That didn’t work. Try again.');
    await onOwn();
    setBusy(false);
    if (!here.current) return no ? sayAnywhere(`“${logo.name}” didn’t change. ${no}`) : undefined;
    if (no) setSay(no);
    else go({ at: 'list' });
  };
  const named = { ...logo, name: name.trim() || logo.name };
  const remove = () => (logo.team ? teamLogos!().then((t) => t.removeLogoForTeam(logo.id)) : dropOwnLogo(logo.id));
  return (
    <>
      <div className="lg-seen" style={{ background: palette.body }}><img src={logo.url} alt="" /></div>
      {logo.team ? (
        <p className="lg-note">The whole team has it, from {logo.team.by}.</p>
      ) : (
        <>
          <NameBox name={name} set={setName} />
          <button className="btn primary lg-save" disabled={busy} onClick={() => void back(saveOwnLogo(named))}>Save</button>
          {canShareLogos() && <button className="btn lg-save" disabled={busy} onClick={() => void back(sendLogo(named))}>Send to the whole team</button>}
        </>
      )}
      <button className="fm-remove danger-text" disabled={busy} onClick={() => (sure ? void back(remove()) : setSure(true))}>
        {sure ? (logo.team ? 'Tap again to remove it for everyone' : 'Tap again to remove it') : logo.team ? 'Remove for everyone' : 'Remove'}
      </button>
      {say && <p className="lg-note" aria-live="polite">{say}</p>}
    </>
  );
}
