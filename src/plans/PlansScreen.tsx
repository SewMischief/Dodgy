import { useEffect, useRef, useState } from 'react';
import PageHead, { PageUp } from '../components/PageHead';
import { Confirm, Sheet } from '../components/Sheet';
import { DM_ICON } from '../components/DodgyMenu';
import { Ic, LINE_ICON } from '../lib/lineIcons';
import { listText } from '../lib/names';
import { NOT_SAVED, notSaved } from '../lib/notSaved';
import type { RefreshResult } from '../lib/refresh';
import { isTeamCopy } from '../lib/teamCopy';
import { NOT_YET } from '../lib/wouldLose';
import { canChange, isMine, tooNew, type PlanInfo } from './format';
import { plans, usePlans } from './plans';
import { gameSkips, hasSkip, idsIn, PART_NAME, PARTS, skipText, type Content, type Skip } from './parts';
import Picks from './Picks';
import { cantOpen, newer, type About, type Item, type State } from './sync';
import { when } from './when';
import './plans.css';

/**
 * Team plans (Dec 26, 2026): what everyone on the team has sent, the Game plan first, with the layout you came from on
 * top to send. Opened from Plan's part of the Dodgy menu, and from the menu's first row while the Dodgy is red,
 * whose tap also gets every newer plan (`get`).
 */
export default function PlansScreen({ from, get, name, onOpen, onSignIn }: {
  /** The layout it was opened from. */
  from?: { id: string; name: string };
  /** Get every newer plan now. Each tap is a new number. */
  get?: number;
  /** This device's name, to suggest what to call your plan. */
  name?: string;
  /** Opens a layout: to draw on, or only to look. */
  onOpen: (id: string, change: boolean) => void;
  onSignIn: () => void;
}) {
  const s = usePlans();
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  const [more, setMore] = useState<PlanInfo | null>(null);
  const [removing, setRemoving] = useState<PlanInfo | null>(null);

  const run = async (what: string, job: () => Promise<unknown>) => {
    setBusy(what);
    setNote('');
    try {
      return await job();
    } catch (e) {
      setNote(notSaved(e) ? NOT_SAVED : 'That didn’t work. Try again.');
    } finally {
      setBusy('');
    }
  };
  const update = () => run('update', async () => {
    const n = await plans.update();
    if (n) setNote(n === 1 ? 'You have the newest plan.' : `You have the ${n} newest plans.`);
  });
  // The menu's row: one tap there is the tap for all of them.
  const got = useRef<number>(undefined);
  useEffect(() => {
    if (!get || got.current === get) return;
    got.current = get;
    void update();
  });

  const fresh = s ? newer(s) : [];
  const ready = fresh.filter((p) => !tooNew(p.needs));
  const open = (p: PlanInfo) => run(p.id, async () => {
    const id = await plans.open(p.id);
    if (id) onOpen(id, !!s?.list && canChange(p, s.list));
    else setNote('It isn’t on this device yet, and it needs signal to get here.');
  });

  const here = s?.links.find((l) => l.local === from?.id);
  const mayChange = !from || !isTeamCopy(from.id) || (!!here && !here.gone && !!s?.list && canChange(here.info, s.list));

  return (
    <div className="home tp-plans">
      <PageHead title="Team plans" sub={from && <PageUp to={from.name} onClick={() => onOpen(from.id, mayChange)} />} />
      {!s ? null : (
        <>
          <Reached s={s} busy={!!busy} onTry={() => void run('try', plans.check)} onSignIn={onSignIn} />
          {s.told.length > 0 && (
            <div className="tp-told" role="status">
              {s.told.map((t) => <p key={t}>{t}</p>)}
              <button className="btn" onClick={() => void plans.hush()}>OK</button>
            </div>
          )}
          <Outbox items={s.waiting} me={s.list?.me} signedOut={s.reach === 'signed-out'} />
          {ready.length > 0 && (
            <button className="btn primary big tp-get" disabled={!!busy} onClick={() => void update()}>
              {busy === 'update' ? 'Getting them…' : ready.length === 1 ? 'Get the newer plan' : `Get ${ready.length} newer plans`}
            </button>
          )}
          {note && <p className="tp-note" role="status">{note}</p>}
          {s.list && s.reach !== 'not-allowed' && from && <SendPart key={from.id} s={s} local={from.id} myName={name} busy={!!busy} run={run} onOpen={onOpen} />}
          {s.list && <List s={s} fresh={fresh} busy={busy} onOpen={open} onMore={setMore} />}
        </>
      )}
      {more && (
        <Sheet title={planTitle(more)} onClose={() => setMore(null)}>
          <div className="menu-list">
            <button className="btn danger-text" onClick={() => { setRemoving(more); setMore(null); }}>Remove for the whole team</button>
          </div>
        </Sheet>
      )}
      {removing && (
        <Confirm
          title={`Remove “${planTitle(removing)}”?`}
          message="It goes away for the whole team. Your own layout stays."
          okLabel="Remove"
          danger
          onOk={() => { const p = removing; setRemoving(null); void run(p.id, () => plans.remove(p)); }}
          onClose={() => setRemoving(null)}
        />
      )}
    </div>
  );
}

const planTitle = (p: PlanInfo) => (p.game ? 'Game plan' : p.name);

/** When the plans were last checked, and what to do when they can't be. */
function Reached({ s, busy, onTry, onSignIn }: { s: State; busy: boolean; onTry: () => void; onSignIn: () => void }) {
  const last = s.list ? `Last checked ${when(s.list.at)}.` : '';
  if (s.reach === 'not-allowed') return <p className="tp-reach">Team plans are for the team. Ask Goldy to let you in.</p>;
  if (s.reach === 'signed-out')
    return (
      <div className="tp-reach old">
        <span><b>{s.list ? 'May be old' : 'Sign in to see the team’s plans'}</b>{s.list && ` Sign in to check. ${last}`}</span>
        <button className="btn primary" onClick={onSignIn}>Sign in</button>
      </div>
    );
  if (s.reach === 'away')
    return (
      <div className="tp-reach old">
        <span><b>{s.list ? 'May be old' : 'No signal'}</b> {last}</span>
        <button className="btn primary" disabled={busy} onClick={onTry}>Try to update</button>
      </div>
    );
  return <p className="tp-reach">{s.reach ? <><Ic n="check" /> Checked {when(s.list?.at ?? 0)}</> : 'Checking…'}</p>;
}

/** The layout you came from: send it as your own plan, or as the Game plan if you're allowed to change that. */
function SendPart({ s, local, myName, busy, run, onOpen }: { s: State; local: string; myName?: string; busy: boolean; run: (what: string, job: () => Promise<unknown>) => Promise<unknown>; onOpen: (id: string, change: boolean) => void }) {
  const [a, setA] = useState<About | null>(null);
  const [typed, setTyped] = useState<string>();
  const [asking, setAsking] = useState(false);
  const [picked, setPicked] = useState<Skip[]>();
  useEffect(() => {
    let on = true;
    void plans.about(local).then((x) => on && setA(x));
    return () => {
      on = false;
    };
  }, [local, s]);
  if (!a) return null;
  const { level, me } = s.list!;
  const copy = isTeamCopy(local);
  if (copy && !a.canSave) {
    return (
      <section className="tp-send">
        <p>{!a.link || a.link.gone ? 'This plan isn’t one of the team’s any more.' : `This is ${a.link.info.by}’s. To draw on it, make a copy of your own.`}</p>
        <button className="btn" disabled={busy} onClick={() => void run('copy', async () => { const id = await plans.copyForMe(local); if (id) onOpen(id, true); })}>Draw on my own copy</button>
      </section>
    );
  }
  if (level === 'view') return null;
  const own = a.link && isMine(a.link.info, me) ? a.link : undefined;
  const first = myName?.trim().split(/\s+/)[0];
  const name = typed ?? own?.info.name ?? (first ? `${first}’s plan` : 'My plan');
  const gameCopy = copy && !!a.link?.info.game;
  const content = a.content as Content | undefined;
  const picks = picked ?? a.leftOut;
  const out = picks.filter((x) => content && hasSkip(content, x));
  const keeps = content ? gameSkips(content, picks, true) : [];
  const replaced = listText(['bunkers', ...PARTS.filter((p) => content && idsIn(content, p).length && !keeps.includes(p)).map((p) => PART_NAME[p].toLowerCase())]);
  const send = (as: 'own' | 'game') => void run('send', () => plans.send(local, as, as === 'game' ? 'Game plan' : name, as === 'game' && !gameCopy ? a.game : undefined, picks).then(() => setPicked(undefined)));
  // The team's Game plan keeps the parts left out here, so nobody's work goes missing (sync.ts).
  const said = out.join() === 'names' ? [] : out;
  const kept = said.length > 0 && gameCopy ? 'The Game plan keeps the ones it has.' : '';
  return (
    <section className="tp-send">
      <b className="tp-kicker">Send this layout</b>
      {a.link && !a.waiting && !picked && <p className="tp-state">{a.behind ? 'The team has a newer one. Get that first.' : a.older ? 'Older than the one you sent from your other device. Sending this one replaces it.' : a.changed ? 'Changed since it was sent' : <><Ic n="check" /> The team has this one</>}</p>}
      {content && (
        <details className="tp-parts">
          <summary>What to send{!out.length ? ': everything' : said.length ? '' : ': all but bunker names'}</summary>
          <Picks content={content} out={picks} onOut={setPicked} />
        </details>
      )}
      {said.length > 0 && <p className="tp-out"><b>Left out: {skipText(out)}.</b> {kept}</p>}
      {!gameCopy && (
        <div className="tp-send-row">
          <input className="text-input" aria-label="Plan name" maxLength={60} value={name} onChange={(e) => setTyped(e.target.value)} />
          <button className="btn primary" disabled={busy || a.behind || !name.trim()} onClick={() => send('own')}>{own ? 'Send again' : 'Send'}</button>
        </div>
      )}
      {level === 'game' && (
        <button className={'btn' + (gameCopy ? ' primary' : '')} disabled={busy || (gameCopy && a.behind)} onClick={() => (gameCopy || !a.game ? send('game') : setAsking(true))}>
          {gameCopy ? 'Update the Game plan' : a.game ? 'Replace the Game plan' : 'Make it the Game plan'}
        </button>
      )}
      {asking && a.game && (
        <Confirm
          title="Replace the Game plan?"
          message={`${a.game.by} saved the one there now, ${when(a.game.at)}. For the whole team, its ${replaced} are replaced with what’s switched on here. Anything else it has stays.`}
          okLabel="Replace it"
          onOk={() => { setAsking(false); send('game'); }}
          onClose={() => setAsking(false)}
        />
      )}
    </section>
  );
}

/** Plans that haven't gone: waiting for signal, or refused. */
function Outbox({ items, me, signedOut }: { items: Item[]; me?: string; /** Sign in is right above then. */ signedOut: boolean }) {
  if (!items.length) return null;
  return (
    <div className="tp-told" role="status">
      {items.map((i) => (
        <div key={i.seq}>
          <p>{i.by !== me ? <><b>“{i.name}” is waiting</b> for the person who sent it here to sign in again.</> : i.refused ? <><b>“{i.name}” wasn’t sent.</b> {i.refused} It’s still on this device.</> : <><b>“{i.name}” is waiting to go.</b> {signedOut ? 'Sign in above, and it sends by itself.' : 'It sends by itself once there’s signal.'}</>}</p>
          {(i.refused || i.by !== me) && <button className="btn" onClick={() => void plans.forget(i.seq)}>{i.by !== me ? 'Don’t send it' : 'OK'}</button>}
        </div>
      ))}
    </div>
  );
}

/** Everyone's plans, by field, the field's Game plan first and then the newest. */
function List({ s, fresh, busy, onOpen, onMore }: { s: State; fresh: PlanInfo[]; busy: string; onOpen: (p: PlanInfo) => void; onMore: (p: PlanInfo) => void }) {
  const who = s.list!;
  const byField = new Map<string, PlanInfo[]>();
  for (const p of [...who.plans].sort((a, b) => b.at - a.at)) byField.set(p.layout, [...(byField.get(p.layout) ?? []), p]);
  const gone = s.links.filter((l) => l.gone);
  if (!who.plans.length && !gone.length) return <p className="tp-none">No plans yet. {who.level === 'view' ? '' : 'Open a layout in Plan, then Team plans in the menu, to send one.'}</p>;
  const have = new Map(s.links.map((l) => [l.id, l]));
  const row = (p: PlanInfo) => {
    const mine = isMine(p, who.me);
    const old = tooNew(p.needs);
    // Single things someone left out are theirs to mention, so only they see those here.
    const less = skipText((have.get(p.id)?.leftOut ?? []).filter((x) => x !== 'names' && (mine || !x.includes(':'))));
    const badge = fresh.includes(p) ? (have.has(p.id) ? 'Newer' : 'New') : '';
    return (
      <li key={p.id} className={p.game ? 'game' : ''}>
        <button className="tp-open" disabled={!!busy || old} onClick={() => onOpen(p)}>
          <b>{p.game && <Ic n="starOn" />}{planTitle(p)}{badge && <em>{badge}</em>}</b>
          <small>{busy === p.id ? 'Opening…' : old ? 'Needs a newer Dodgy' : cantOpen(s, p) ? `The newest from ${mine ? 'you' : p.by} couldn’t be opened` : `${mine ? 'You' : p.by}, ${when(p.at)}`}{less && `, without ${less}`}</small>
        </button>
        {old && <UpdateDodgy />}
        {canChange(p, who) && <button className="btn ghost" aria-label={'More for ' + planTitle(p)} onClick={() => onMore(p)}><Ic n="dots" /></button>}
      </li>
    );
  };
  return (
    <>
      {[...byField].map(([field, list]) => (
        <section key={field} className="tp-field">
          <h2>{list[0].layoutName}</h2>
          <ul>{[...list.filter((p) => p.game), ...list.filter((p) => !p.game)].map(row)}</ul>
        </section>
      ))}
      {gone.length > 0 && (
        <section className="tp-field">
          <h2>Removed from the team’s plans</h2>
          <ul>
            {gone.map((l) => (
              <li key={l.id}>
                <span className="tp-open"><b>{planTitle(l.info)}</b><small>{l.info.layoutName}, by {l.info.by}</small></span>
                <button className="btn ghost" aria-label={`Delete ${planTitle(l.info)} from this device`} onClick={() => void plans.clear(l.id)}>{LINE_ICON.trash}</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function UpdateDodgy() {
  const [said, setSaid] = useState<RefreshResult>();
  return (
    <button className="btn" onClick={() => void import('../lib/refresh').then((r) => r.refreshSite()).then(setSaid)}>
      {said === 'offline' ? 'No internet' : said === 'unsaved' ? NOT_YET : <>{DM_ICON.refresh} Update Dodgy</>}
    </button>
  );
}
