/** The storage meter's sizes: GB (Goldy, Dec 26: "Easier to read"), and MB for amounts too small to read that way. */
export function storageSize(bytes: number): string {
  const gb = bytes / 1024 ** 3;
  return gb < 0.1 ? `${(gb * 1024).toFixed(1)} MB` : `${gb.toFixed(gb < 10 ? 2 : 1)} GB`;
}
