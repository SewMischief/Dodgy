/**
 * Undo and Redo arrows (Goldy, Dec 20: the ↶ ↷ characters looked like candy canes, "I never want to see that icon
 * again"): a plain arrow that hooks back, drawn the same everywhere.
 */
export function UndoIcon({ size = 22 }: { size?: number }) {
  return (
    <svg className="undo-ic" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
    </svg>
  );
}

export function RedoIcon({ size = 22 }: { size?: number }) {
  return (
    <svg className="undo-ic" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m15 14 5-5-5-5" />
      <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
    </svg>
  );
}
