import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import PageTools from './PageTools';
import { BOOKS, loadBook, type BookId } from '../rules/books';
import { buildIndex, ruleKey, search, type BookIndex, type Hit } from '../rules/search';
import { QUICK_TOPICS, TOPICS, topicById } from '../rules/topics';
import { isEmptyMark, loadMarks, MARK_COLORS, saveMarks, type MarkColor, type Marks, type RuleMark } from '../rules/marks';
import type { Rule, RuleBlock, Rulebook, Section } from '../rules/types';
import { Sheet } from './Sheet';
import '../rules/rules.css';

// Feature 3: the NXL rulebooks, searchable offline, with topic tags, bookmarks, highlights and notes.

type Loaded = { book: Rulebook; index: BookIndex };
type Open = { section: string; rule?: string; terms: string[] };

const LAST_BOOK = 'dodgy:rulebook';

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Wrap the searched words in <mark> so they stand out. */
function Highlight({ text, terms }: { text: string; terms: string[] }) {
  if (!terms.length) return <>{text}</>;
  const re = new RegExp(`(\\b(?:${terms.map(escapeRe).join('|')})[\\w’']*)`, 'gi');
  const parts = text.split(re);
  return (
    <>
      {parts.map((p, i) => (i % 2 ? <mark key={i}>{p}</mark> : <Fragment key={i}>{p}</Fragment>))}
    </>
  );
}

function snippet(text: string, terms: string[], len = 180): string {
  const flat = text.replace(/\n/g, ' ');
  if (flat.length <= len) return flat;
  const lower = flat.toLowerCase();
  let at = -1;
  for (const t of terms) {
    const i = lower.search(new RegExp('\\b' + escapeRe(t.toLowerCase())));
    if (i >= 0 && (at < 0 || i < at)) at = i;
  }
  if (at < 0) return flat.slice(0, len) + '…';
  const start = Math.max(0, at - 60);
  return (start > 0 ? '…' : '') + flat.slice(start, start + len) + (start + len < flat.length ? '…' : '');
}

function findSection(book: Rulebook, num: string): { section: Section; chapterTitle: string; flat: Section[] } | null {
  const flat = book.chapters.flatMap((c) => c.sections);
  for (const c of book.chapters)
    for (const s of c.sections) if (s.num === num) return { section: s, chapterTitle: `${c.num}. ${titleCase(c.title)}`, flat };
  return null;
}

export default function RulesScreen({ onBack }: { onBack: () => void }) {
  const [bookId, setBookId] = useState<BookId>(() => (localStorage.getItem(LAST_BOOK) as BookId) || 'nxl-pro');
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState<string | null>(null);
  const [tab, setTab] = useState<'browse' | 'saved'>('browse');
  const [open, setOpen] = useState<Open | null>(null);
  const [marks, setMarks] = useState<Marks>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [allBooks, setAllBooks] = useState(false);
  const [otherHits, setOtherHits] = useState<Record<string, number>>({});
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void loadMarks().then(setMarks);
  }, []);

  useEffect(() => {
    localStorage.setItem(LAST_BOOK, bookId);
    let live = true;
    setLoaded(null);
    loadBook(bookId)
      .then((book) => live && setLoaded({ book, index: buildIndex(book) }))
      .catch(() => live && setError('Could not load this rulebook. Open Dodgy once with signal so it can be saved for offline use.'));
    return () => {
      live = false;
    };
  }, [bookId]);

  const hits: Hit[] = useMemo(() => {
    if (!loaded) return [];
    if (topic) return loaded.index.docs.filter((d) => d.topics.includes(topic)).map((doc) => ({ doc, terms: [] }));
    return search(loaded.index, query);
  }, [loaded, query, topic]);

  // How many matches the other rulebooks have, so you can jump across.
  useEffect(() => {
    const q = query.trim();
    if (!q && !topic) return setOtherHits({});
    let live = true;
    const t = setTimeout(() => {
      void Promise.all(
        BOOKS.filter((b) => b.id !== bookId).map(async (b) => {
          const idx = buildIndexCached(b.id, await loadBook(b.id));
          const n = topic ? idx.docs.filter((d) => d.topics.includes(topic)).length : search(idx, q).length;
          return [b.id, n] as const;
        }),
      ).then((pairs) => live && setOtherHits(Object.fromEntries(pairs)));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [query, topic, bookId]);

  const updateMark = (key: string, patch: Partial<RuleMark>) => {
    setMarks((prev) => {
      const next = { ...prev };
      const m: RuleMark = { ...prev[key], ...patch, at: Date.now() };
      if (isEmptyMark(m)) delete next[key];
      else next[key] = m;
      void saveMarks(next);
      return next;
    });
  };

  const openRule = (section: string, rule?: string, terms: string[] = []) => setOpen({ section, rule, terms });

  const switchBook = (id: BookId) => {
    setBookId(id);
    setOpen(null);
  };

  const searching = query.trim().length > 0 || topic !== null;
  const book = loaded?.book;
  const bookMeta = BOOKS.find((b) => b.id === bookId)!;
  const topicObj = topic ? topicById(topic) : undefined;

  const listPane = (
    <div className="rules-list">
      <div className="rules-search">
        <div className="search-box">
          <span className="search-icon" aria-hidden>⌕</span>
          <input
            ref={inputRef}
            className="text-input"
            type="search"
            inputMode="search"
            enterKeyHint="search"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="Search: wiping, playing on, 10.3.1…"
            value={topicObj ? '' : query}
            onChange={(e) => {
              setTopic(null);
              setQuery(e.target.value);
            }}
          />
          {(query || topic) && (
            <button
              className="btn ghost clear"
              aria-label="Clear search"
              onClick={() => {
                setQuery('');
                setTopic(null);
                inputRef.current?.focus();
              }}
            >
              ✕
            </button>
          )}
        </div>
        {topicObj && (
          <div className="topic-on">
            Topic: <strong>{topicObj.label}</strong>
          </div>
        )}
      </div>

      {!book && !error && <p className="muted pad">Loading the {bookMeta.title} rulebook…</p>}
      {error && <p className="error pad">{error}</p>}

      {book && searching && (
        <div className="results">
          <p className="muted small result-count">
            {hits.length === 0 ? 'No matching rules' : `${hits.length}${hits.length === 60 ? '+' : ''} ${hits.length === 1 ? 'rule' : 'rules'}`} in {bookMeta.short}
            {Object.entries(otherHits)
              .filter(([, n]) => n > 0)
              .map(([id, n]) => (
                <button key={id} className="link-btn" onClick={() => switchBook(id as BookId)}>
                  {n} in {BOOKS.find((b) => b.id === id)!.short}
                </button>
              ))}
          </p>
          {hits.length === 0 && (
            <p className="muted small pad">Try fewer words, or one of the topics. You can also type a rule number like 9.3.11.</p>
          )}
          <ul className="hit-list">
            {hits.map(({ doc, terms }) => {
              const m = marks[ruleKey(bookId, doc.num)];
              return (
                <li key={doc.id}>
                  <button
                    className={'hit' + (open?.rule === doc.num ? ' on' : '') + (m?.color ? ' mark-' + m.color : '')}
                    onClick={() => openRule(doc.section, doc.num, terms)}
                  >
                    <span className="hit-head">
                      <span className="rule-num">{doc.num}</span>
                      <span className="hit-sec">{titleCase(doc.sectionTitle)}</span>
                      {m?.bookmark && <span className="rk-star on" aria-label="Bookmarked">★</span>}
                    </span>
                    <span className="hit-text">
                      <Highlight text={snippet(doc.text, terms)} terms={terms} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {book && !searching && (
        <>
          <div className="seg-row">
            <button className={'btn seg' + (tab === 'browse' ? ' on' : '')} onClick={() => setTab('browse')}>
              Sections
            </button>
            <button className={'btn seg' + (tab === 'saved' ? ' on' : '')} onClick={() => setTab('saved')}>
              Saved ({Object.keys(marks).length})
            </button>
          </div>
          {tab === 'browse' ? (
            <>
              <h3 className="list-head">Common calls</h3>
              <div className="chips">
                {QUICK_TOPICS.map((id) => (
                  <button key={id} className="chip" onClick={() => setTopic(id)}>
                    {topicById(id)!.label}
                  </button>
                ))}
                <button className="chip ghost" onClick={() => setExpanded(expanded === '#topics' ? null : '#topics')}>
                  {expanded === '#topics' ? 'Fewer' : 'More topics'}
                </button>
              </div>
              {expanded === '#topics' && (
                <div className="chips">
                  {TOPICS.filter((t) => !QUICK_TOPICS.includes(t.id)).map((t) => (
                    <button key={t.id} className="chip" onClick={() => setTopic(t.id)}>
                      {t.label}
                    </button>
                  ))}
                </div>
              )}
              <h3 className="list-head">Rulebook sections</h3>
              <ul className="toc">
                {book.chapters.map((c) => (
                  <li key={c.num}>
                    <button className="toc-chapter" onClick={() => setExpanded(expanded === c.num ? null : c.num)} aria-expanded={expanded === c.num}>
                      <span className="rule-num">{c.num}</span>
                      <span className="toc-title">{titleCase(c.title)}</span>
                      <span className="muted">{expanded === c.num ? '▾' : '▸'}</span>
                    </button>
                    {expanded === c.num && (
                      <ul className="toc-sections">
                        {c.sections.length === 0 && <li className="muted small pad">This part is a picture in the PDF. Open the PDF to see it.</li>}
                        {c.sections.map((s) => (
                          <li key={s.num}>
                            <button className={'toc-section' + (open?.section === s.num ? ' on' : '')} onClick={() => openRule(s.num)}>
                              <span className="rule-num">{s.num.endsWith('.0') ? c.num : s.num}</span>
                              <span className="toc-title">{titleCase(s.title)}</span>
                              <span className="muted small">{s.rules.length || ''}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <SavedList marks={marks} onOpen={(b, sec, rule) => (b !== bookId ? (switchBook(b), setTimeout(() => openRule(sec, rule), 0)) : openRule(sec, rule))} />
          )}
        </>
      )}
    </div>
  );

  const reader = book && open ? (
    <Reader
      book={book}
      open={open}
      marks={marks}
      onMark={updateMark}
      onNote={setNoteFor}
      onOpen={openRule}
      onClose={() => setOpen(null)}
    />
  ) : (
    <div className="reader empty-reader">
      <p className="muted">Pick a rule or a section to read it here.</p>
      <p className="muted small">Everything is saved on this device, so search works with no signal at the field.</p>
    </div>
  );

  return (
    <div className={'rules' + (open ? ' reading' : '')}>
      <header className="topbar">
        <button className="btn" onClick={onBack}>‹ Home</button>
        <h1>Rulebook</h1>
        <div className="book-seg" role="tablist">
          {BOOKS.map((b) => (
            <button key={b.id} role="tab" aria-selected={b.id === bookId} className={'btn seg' + (b.id === bookId ? ' on' : '')} onClick={() => switchBook(b.id)}>
              {b.short}
            </button>
          ))}
        </div>
        <PageTools page="rules" />
      </header>
      <div className="rules-body">
        {listPane}
        {reader}
      </div>
      {noteFor && (
        <NoteSheet
          title={'Note on ' + noteFor.split(':')[1]}
          initial={marks[noteFor]?.note ?? ''}
          onSave={(note) => {
            updateMark(noteFor, { note });
            setNoteFor(null);
          }}
          onClose={() => setNoteFor(null)}
        />
      )}
      {book && (
        <footer className="rules-foot muted small">
          {book.title} {book.year} rules, from the{' '}
          <a href={book.page} target="_blank" rel="noreferrer">
            official NXL rulebook
          </a>{' '}
          (<a href={book.pdf} target="_blank" rel="noreferrer">PDF</a>). Copied {book.extracted}. The PDF is the official version.
        </footer>
      )}
    </div>
  );
}

const indexCache = new Map<string, BookIndex>();
function buildIndexCached(id: string, book: Rulebook) {
  let idx = indexCache.get(id);
  if (!idx) indexCache.set(id, (idx = buildIndex(book)));
  return idx;
}

function titleCase(s: string) {
  if (s !== s.toUpperCase()) return s;
  const small = new Set(['and', 'or', 'of', 'the', 'for', 'to', 'in', 'a', 'due', 'on']);
  return s
    .toLowerCase()
    .split(' ')
    .map((w, i) => (/^(nxl|wnxl|id|3v3|x-ball|ot|i\.d\.)$/i.test(w) ? w.toUpperCase().replace('X-BALL', 'X-Ball').replace('3V3', '3v3') : i > 0 && small.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}

function Reader({
  book,
  open,
  marks,
  onMark,
  onNote,
  onOpen,
  onClose,
}: {
  book: Rulebook;
  open: Open;
  marks: Marks;
  onMark: (key: string, patch: Partial<RuleMark>) => void;
  onNote: (key: string) => void;
  onOpen: (section: string, rule?: string, terms?: string[]) => void;
  onClose: () => void;
}) {
  const found = findSection(book, open.section);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (open.rule) {
      const target = el.querySelector<HTMLElement>(`[data-rule="${CSS.escape(open.rule)}"]`);
      if (target) {
        el.scrollTop = target.offsetTop - 12;
        target.classList.remove('flash');
        void target.offsetWidth;
        target.classList.add('flash');
        return;
      }
    }
    el.scrollTop = 0;
  }, [open]);

  if (!found) return <div className="reader" />;
  const { section, chapterTitle, flat } = found;
  const i = flat.indexOf(section);
  const prev = flat[i - 1];
  const next = flat[i + 1];

  return (
    <div className="reader">
      <div className="reader-head">
        <button className="btn reader-back" onClick={onClose}>‹ Back</button>
        <div className="reader-title">
          <div className="muted small">{chapterTitle}</div>
          <h2>
            {!section.num.endsWith('.0') && <span className="rule-num">{section.num}</span>} {titleCase(section.title)}
          </h2>
        </div>
      </div>
      <div className="reader-scroll" ref={scroller}>
        {section.intro && <Blocks blocks={section.intro} terms={open.terms} />}
        {section.rules.length === 0 && !section.intro && <p className="muted">This part is a picture in the PDF. Open the PDF to see it.</p>}
        {section.rules.map((r) => (
          <RuleCard
            key={r.num}
            rule={r}
            mark={marks[ruleKey(book.id, r.num)]}
            terms={open.rule === r.num ? open.terms : []}
            onMark={(patch) => onMark(ruleKey(book.id, r.num), patch)}
            onNote={() => onNote(ruleKey(book.id, r.num))}
          />
        ))}
        <div className="reader-nav">
          {prev ? (
            <button className="btn" onClick={() => onOpen(prev.num)}>‹ {prev.num.endsWith('.0') ? '' : prev.num} {titleCase(prev.title)}</button>
          ) : (
            <span />
          )}
          {next && <button className="btn" onClick={() => onOpen(next.num)}>{next.num.endsWith('.0') ? '' : next.num} {titleCase(next.title)} ›</button>}
        </div>
      </div>
    </div>
  );
}

function Blocks({ blocks, terms }: { blocks: RuleBlock[]; terms: string[] }) {
  return (
    <>
      {blocks.map((b, i) => (
        <p key={i} className={'rb d' + Math.min(b.depth, 3) + (b.table ? ' table' : '')}>
          {b.num && <span className="sub-num">{b.num}</span>}
          {b.printed && <span className="printed">(printed {b.printed})</span>}
          <Highlight text={b.text} terms={terms} />
        </p>
      ))}
    </>
  );
}

function RuleCard({ rule, mark, terms, onMark, onNote }: { rule: Rule; mark?: RuleMark; terms: string[]; onMark: (p: Partial<RuleMark>) => void; onNote: () => void }) {
  const [colors, setColors] = useState(false);
  return (
    <article className={'rule-card' + (mark?.color ? ' mark-' + mark.color : '')} data-rule={rule.num}>
      <div className="rule-head">
        <span className="rule-num big">{rule.num}</span>
        {rule.printed && <span className="printed">printed as {rule.printed} in the PDF</span>}
        <span className="spacer" />
        <button className={'btn ghost icon rk-star' + (mark?.bookmark ? ' on' : '')} aria-label={mark?.bookmark ? 'Remove bookmark' : 'Bookmark'} onClick={() => onMark({ bookmark: !mark?.bookmark })}>
          {mark?.bookmark ? '★' : '☆'}
        </button>
        <button className="btn ghost icon" aria-label="Highlight" onClick={() => setColors((v) => !v)}>
          <span className={'rk-swatch ' + (mark?.color ?? 'none')} />
        </button>
        <button className={'btn ghost icon' + (mark?.note ? ' on' : '')} aria-label="Note" onClick={onNote}>
          ✎
        </button>
      </div>
      {colors && (
        <div className="color-row">
          {MARK_COLORS.map((c) => (
            <button
              key={c.id}
              className={'btn ghost color-btn' + (mark?.color === c.id ? ' on' : '')}
              aria-label={c.label}
              onClick={() => {
                onMark({ color: mark?.color === c.id ? undefined : (c.id as MarkColor) });
                setColors(false);
              }}
            >
              <span className={'rk-swatch ' + c.id} />
            </button>
          ))}
          <button className="btn ghost" onClick={() => (onMark({ color: undefined }), setColors(false))}>
            None
          </button>
        </div>
      )}
      <div className="rule-text">
        <Blocks blocks={rule.blocks} terms={terms} />
      </div>
      {mark?.note && (
        <button className="note" onClick={onNote}>
          <strong>Note:</strong> {mark.note}
        </button>
      )}
    </article>
  );
}

function SavedList({ marks, onOpen }: { marks: Marks; onOpen: (book: BookId, section: string, rule: string) => void }) {
  const entries = Object.entries(marks).sort((a, b) => b[1].at - a[1].at);
  const [titles, setTitles] = useState<Record<string, { section: string; title: string; text: string }>>({});

  useEffect(() => {
    void Promise.all(BOOKS.map(async (b) => [b.id, buildIndexCached(b.id, await loadBook(b.id))] as const)).then((idxs) => {
      const t: Record<string, { section: string; title: string; text: string }> = {};
      for (const [key] of entries) {
        const idx = idxs.find(([id]) => key.startsWith(id + ':'))?.[1];
        const d = idx?.byId.get(key);
        if (d) t[key] = { section: d.section, title: d.sectionTitle, text: d.text };
      }
      setTitles(t);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries.length]);

  if (!entries.length)
    return (
      <div className="saved-empty muted">
        <p>Nothing saved yet.</p>
        <p className="small">Open a rule and tap ☆ to bookmark it, the circle to highlight it, or ✎ to add a note.</p>
      </div>
    );

  const rows: ReactNode[] = [];
  for (const b of BOOKS) {
    const mine = entries.filter(([k]) => k.startsWith(b.id + ':'));
    if (!mine.length) continue;
    rows.push(
      <h3 key={b.id} className="list-head">
        {b.title}
      </h3>,
    );
    for (const [key, m] of mine) {
      const num = key.slice(b.id.length + 1);
      const info = titles[key];
      rows.push(
        <button key={key} className={'hit' + (m.color ? ' mark-' + m.color : '')} onClick={() => info && onOpen(b.id, info.section, num)}>
          <span className="hit-head">
            <span className="rule-num">{num}</span>
            <span className="hit-sec">{info ? titleCase(info.title) : ''}</span>
            {m.bookmark && <span className="rk-star on">★</span>}
          </span>
          {m.note ? <span className="hit-text"><strong>Note:</strong> {m.note}</span> : info && <span className="hit-text">{snippet(info.text, [], 120)}</span>}
        </button>,
      );
    }
  }
  return <div className="saved">{rows}</div>;
}

function NoteSheet({ title, initial, onSave, onClose }: { title: string; initial: string; onSave: (s: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <Sheet title={title} onClose={onClose}>
      <textarea ref={ref} className="text-input note-input" defaultValue={initial} rows={4} placeholder="Your note, e.g. how the head ref called it" />
      <div className="sheet-actions">
        {initial && (
          <button className="btn danger-text" onClick={() => onSave('')}>
            Delete note
          </button>
        )}
        <span className="spacer" />
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" onClick={() => onSave(ref.current?.value.trim() ?? '')}>Save</button>
      </div>
    </Sheet>
  );
}
