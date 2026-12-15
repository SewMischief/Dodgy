// Sending a watcher's copy back as a short series of QR codes (Plan B step 8): a whole game is too big for one
// easy QR code, so it's packed (the browser's own compression), split into parts, and shown one after another for
// Dodgy's Scan button to read. Works between iPhone and Android with no signal.
// A part reads "DW1:<copy id>:<part>/<parts>:<data>".

const HEAD = /^DW1:([a-z0-9]{4,12}):(\d{1,2})\/(\d{1,2}):([A-Za-z0-9_-]+)$/;

export function toParts(packed: string, size = 700): string[] {
  const id = Math.abs([...packed].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)).toString(36).padStart(4, '0').slice(0, 8);
  const n = Math.max(1, Math.ceil(packed.length / size));
  return Array.from({ length: n }, (_, i) => `DW1:${id}:${i + 1}/${n}:${packed.slice(i * size, (i + 1) * size)}`);
}

/** Collects parts as they're scanned, in any order and with repeats, until the copy is whole. */
export class Parts {
  id = '';
  total = 0;
  got = new Map<number, string>();
  /** Returns true if the text was a part (of this copy, or of a new one, which starts over). */
  add(text: string): boolean {
    const m = text.trim().match(HEAD);
    if (!m) return false;
    const [, id, i, n, data] = m;
    if (+n < 1 || +n > 40 || +i < 1 || +i > +n) return false;
    if (id !== this.id) {
      this.id = id;
      this.total = +n;
      this.got = new Map();
    }
    this.got.set(+i, data);
    return true;
  }
  get done(): boolean {
    return this.total > 0 && this.got.size === this.total;
  }
  /** The whole packed copy, once every part is in. */
  joined(): string | null {
    return this.done ? Array.from({ length: this.total }, (_, i) => this.got.get(i + 1)).join('') : null;
  }
}
