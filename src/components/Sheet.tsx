import { useEffect, useRef, type ReactNode } from 'react';

export function Sheet({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  return (
    <div className="sheet-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-label={title}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="btn ghost" onClick={onClose} aria-label="Close">✕</button>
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
  onOk,
  onClose,
}: {
  title: string;
  label?: string;
  initial?: string;
  okLabel?: string;
  placeholder?: string;
  onOk: (value: string) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  return (
    <Sheet title={title} onClose={onClose}>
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
