import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Ic } from '../lib/lineIcons';

/** The Dodgy menu, when it's down: found after the page updates, so a button that closes the menu as it opens a pop-up doesn't count. */
function useOpenMenu(onClose: () => void): HTMLElement | null {
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => setMenu(document.querySelector<HTMLElement>('.fm-sheet')), []);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!menu) return;
    // Closing the menu closes its page too.
    const gone = new MutationObserver(() => {
      if (!menu.isConnected) close.current();
    });
    gone.observe(document.body, { childList: true, subtree: true });
    return () => gone.disconnect();
  }, [menu]);
  return menu;
}

/** A pop-up's own page inside the Dodgy menu, sliding in, with Back (Goldy's pick B, Dec 20). */
function PageIn({ menu, title, onClose, children }: { menu: HTMLElement; title: string; onClose: () => void; children: ReactNode }) {
  return createPortal(
    <div className="fm-page" role="dialog" aria-label={title}>
      <button className="fm-back" onClick={onClose}>
        <span aria-hidden="true">‹</span> Back
      </button>
      {children}
    </div>,
    menu,
  );
}

/** Something that opens from the Dodgy menu and only ever shows as a page inside it (Theme). */
export function MenuPage({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const menu = useOpenMenu(onClose);
  return menu ? <PageIn menu={menu} title={title} onClose={onClose}>{children}</PageIn> : null;
}

/**
 * A pop-up sheet. Opened while the Dodgy menu is down, it slides onto its own page inside the menu, with a back
 * arrow, instead of opening behind it (Goldy's pick B, Dec 20). Closing the menu closes it too.
 */
export function Sheet({ title, action, children, onClose, onBeside = onClose }: { title: string; /** Beside the title, like + Bracket. */ action?: ReactNode; children: ReactNode; onClose: () => void; /** A tap beside it. Left out, it closes. */ onBeside?: () => void }) {
  const menu = useOpenMenu(onClose);
  if (menu) {
    return (
      <PageIn menu={menu} title={title} onClose={onClose}>
        <div className="sheet in-menu">
          <div className="sheet-head">
            <h2>{title}</h2>
            {action}
          </div>
          {children}
        </div>
      </PageIn>
    );
  }
  return (
    <div className="sheet-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onBeside()}>
      <div className="sheet" role="dialog" aria-label={title}>
        <div className="sheet-head">
          <h2>{title}</h2>
          {action}
          <button className="btn ghost" onClick={onClose} aria-label="Close"><Ic n="cross" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function TextPrompt({
  title,
  label,
  initial = '',
  okLabel = 'OK',
  placeholder,
  keep,
  onOk,
  onClose,
}: {
  title: string;
  label?: string;
  initial?: string;
  okLabel?: string;
  placeholder?: string;
  /** A tap beside it means OK, not Cancel: what it names is already drawn. */
  keep?: boolean;
  onOk: (value: string) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  return (
    <Sheet title={title} onClose={onClose} onBeside={keep ? () => onOk(ref.current?.value ?? '') : undefined}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onOk(ref.current?.value ?? '');
        }}
      >
        {label && <label className="field-label">{label}</label>}
        <input ref={ref} className="text-input" defaultValue={initial} placeholder={placeholder} />
        <div className="sheet-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn primary">{okLabel}</button>
        </div>
      </form>
    </Sheet>
  );
}

export function Confirm({ title, message, okLabel, danger, onOk, onClose }: { title: string; message: string; okLabel: string; danger?: boolean; onOk: () => void; onClose: () => void }) {
  return (
    <Sheet title={title} onClose={onClose}>
      <p className="muted">{message}</p>
      <div className="sheet-actions">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className={'btn ' + (danger ? 'danger' : 'primary')} onClick={onOk}>{okLabel}</button>
      </div>
    </Sheet>
  );
}

export function Toast({ text }: { text: string | null }) {
  if (!text) return null;
  return <div className="toast">{text}</div>;
}

/** A toast to put on the page, and a way to say something in it for long enough to read a sentence or two. */
export function useToast(ms = 8000): [ReactNode, (text: string) => void] {
  const [said, setSaid] = useState<{ text: string } | null>(null);
  useEffect(() => {
    if (!said) return;
    const h = setTimeout(() => setSaid(null), ms);
    return () => clearTimeout(h);
  }, [said, ms]);
  return [<Toast text={said?.text ?? null} />, (text) => setSaid({ text })];
}
