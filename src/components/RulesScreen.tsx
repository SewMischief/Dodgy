import { Fragment, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import PageHead, { PagePick } from './PageHead';
import { BOOKS, LAST_BOOK, loadBook, type Book } from '../rules/books';
import { asBook, loadOwn } from '../rules/own';
import { buildIndex, ruleKey, search, type BookIndex, type Hit } from '../rules/search';
import { QUICK_TOPICS, TOPICS, topicById } from '../rules/topics';
import { isEmptyMark, loadMarks, MARK_COLORS, saveMarks, type MarkColor, type Marks, type RuleMark } from '../rules/marks';
import type { Chapter, Rule, RuleBlock, Rulebook } from '../rules/types';
import { Sheet } from './Sheet';
import '../rules/rules.css';
import { Ic } from '../lib/lineIcons';

// Feature 3: the NXL rulebooks, and any added in Library › Rulebooks. Opens straight into one long scrolling reader of the whole book,
// with a side list of topics (the rulebook's chapters) that jumps to each one. Hold a topic and
// drag it to change the order; the order is saved per book. Search, bookmarks, highlights and
// notes all still work, and everything is saved on the device for offline use.

type Loaded = { book: Rulebook; index: BookIndex };
/** Where the reader should jump to. `n` makes each jump new, even to the same place. */
type Target = { chapter?: string; section?: string; rule?: string; terms: string[]; n: number };

const orderKey = (id: string) => 'dodgy:rules-order:' + id;
const posKey = (id: string) => 'dodgy:rules-pos:' + id;

function readOrder(book: Rulebook): string[] {
  const all = book.chapters.map((c) => c.num);
  let saved: string[] = [];
  try {
    saved = JSON.parse(localStorage.getItem(orderKey(book.id)) ?? '[]');
  } catch {
    /* ignore */
  }
  const kept = saved.filter((n) => all.includes(n));
  return [...kept, ...all.filter((n) => !kept.includes(n))];
}

/** The team's books. Field Day has no team. */
const checkTeam = import.meta.env.MODE === 'field' ? null : () => import('../rules/team').then((t) => t.checkTeam());

export default function RulesScreen() {
  const [books, setBooks] = useState<Book[] | null>(null);
  useEffect(() => {
    let live = true;
    const read = () => loadOwn().then((own) => live && setBooks([...BOOKS, ...own.filter((b) => !b.broken).map(asBook)]), () => live && setBooks(BOOKS));
    void read();
    // Read again either way: Dodgy's own look, as it opens, may be the one that found something new.
    void checkTeam?.().then(read).catch(() => {});
    return () => void (live = false);
  }, []);
  return books && <Rules books={books} />;
}

function Rules({ books }: { books: Book[] }) {
  const [picked, setBookId] = useState(() => localStorage.getItem(LAST_BOOK));
  // The team can remove a book while it's open.
  const bookMeta = books.find((b) => b.id === picked) ?? BOOKS[0];
  const bookId = bookMeta.id;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState<string | null>(null);
  const [tab, setTab] = useState<'topics' | 'saved'>('topics');
  const [showCalls, setShowCalls] = useState(false);
  const [target, setTarget] = useState<Target | null>(null);
  const [marks, setMarks] = useState<Marks>({});
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [otherHits, setOtherHits] = useState<Record<string, number>>({});
  const [order, setOrder] = useState<string[]>([]);
  const [current, setCurrent] = useState<{ chapter: string; section: string } | null>(null);
  const [sideOpen, setSideOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const jumpN = useRef(0);

  useEffect(() => {
    void loadMarks().then(setMarks);
  }, []);

  useEffect(() => {
    localStorage.setItem(LAST_BOOK, bookId);
    let live = true;
    setLoaded(null);
    setCurrent(null);
    loadBook(bookMeta)
      .then((book) => {
        if (!live) return;
        setOrder(readOrder(book));
        setLoaded({ book, index: buildIndexCached(bookId, book) });
      })
      .catch(() => live && setError('Could not load this rulebook. Open it once with signal so it can be saved for offline use.'));
    return () => {
      live = false;
    };
    // A new list has the same book in it, so only another book is loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
      void indexesOf(books.filter((b) => b.id !== bookId)).then((all) => {
        const count = (idx: BookIndex) => (topic ? idx.docs.filter((d) => d.topics.includes(topic)).length : search(idx, q).length);
        if (live) setOtherHits(Object.fromEntries(all.map(([id, idx]) => [id, count(idx)])));
      });
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [query, topic, bookId, books]);

  const updateMark = useCallback((key: string, patch: Partial<RuleMark>) => {
    setMarks((prev) => {
      const next = { ...prev };
      const m: RuleMark = { ...prev[key], ...patch, at: Date.now() };
      if (isEmptyMark(m)) delete next[key];
      else next[key] = m;
      void saveMarks(next);
      return next;
    });
  }, []);

  const jump = (t: Omit<Target, 'n'>) => {
    setTarget({ ...t, n: ++jumpN.current });
    setSideOpen(false);
  };

  const switchBook = (id: string) => {
    if (id === bookId) return;
    setTarget(null);
    setBookId(id);
  };

  const book = loaded?.book;

  // Jump the reader to the chosen chapter, section or rule. Runs again once a new book has drawn.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !book) return;
    let node: HTMLElement | null = null;
    if (target) {
      if (target.rule) node = el.querySelector<HTMLElement>(`[data-rule="${CSS.escape(target.rule)}"]`);
      if (!node && target.section) node = el.querySelector<HTMLElement>(`[data-section="${CSS.escape(target.section)}"]`);
      if (!node && target.chapter) node = el.querySelector<HTMLElement>(`[data-chapter="${CSS.escape(target.chapter)}"]`);
    } else {
      // No jump asked for: carry on where you left off in this book.
      const saved = localStorage.getItem(posKey(book.id));
      if (saved) node = el.querySelector<HTMLElement>(`[data-rule="${CSS.escape(saved)}"], [data-section="${CSS.escape(saved)}"]`);
      if (!node) {
        el.scrollTop = 0;
        return;
      }
    }
    if (!node) return;
    const head = el.querySelector<HTMLElement>('.rd-chapter-head')?.offsetHeight ?? 0;
    const isChapter = node.hasAttribute('data-chapter');
    el.scrollTop = Math.max(0, offsetIn(node, el) - (isChapter ? 0 : head + 8));
    if (target?.rule && node.classList.contains('rule-card')) {
      node.classList.remove('flash');
      void node.offsetWidth;
      node.classList.add('flash');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, book]);

  // Follow along while you scroll: which topic you're in, and remember the spot for next time.
  useEffect(() => {
    const el = scroller.current;
    if (!el || !book) return;
    let raf = 0;
    let saveT = 0;
    const spot = () => {
      raf = 0;
      const top = el.scrollTop + 60;
      const chs = el.querySelectorAll<HTMLElement>('[data-chapter]');
      let ch: HTMLElement | null = null;
      for (const c of chs) if (c.offsetTop <= top) ch = c;
      if (!ch) ch = chs[0] ?? null;
      let sec = '';
      if (ch) for (const s of ch.querySelectorAll<HTMLElement>('[data-section]')) if (offsetIn(s, el) <= top) sec = s.dataset.section!;
      const next = ch ? { chapter: ch.dataset.chapter!, section: sec } : null;
      setCurrent((p) => (p?.chapter === next?.chapter && p?.section === next?.section ? p : next));
    };
    const save = () => {
      const top = el.scrollTop + 70;
      let at = '';
      for (const r of el.querySelectorAll<HTMLElement>('[data-rule], [data-section]')) {
        if (offsetIn(r, el) > top) break;
        at = r.dataset.rule ?? r.dataset.section ?? at;
      }
      if (el.scrollTop < 20) localStorage.removeItem(posKey(book.id));
      else if (at) localStorage.setItem(posKey(book.id), at);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(spot);
      clearTimeout(saveT);
      saveT = window.setTimeout(save, 400);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    spot();
    return () => {
      el.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(raf);
      clearTimeout(saveT);
    };
  }, [book, order]);

  const reorder = (from: number, to: number) => {
    if (!book || from === to) return;
    const next = [...order];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setOrder(next);
    localStorage.setItem(orderKey(book.id), JSON.stringify(next));
  };

  const resetOrder = () => {
    if (!book) return;
    localStorage.removeItem(orderKey(book.id));
    setOrder(book.chapters.map((c) => c.num));
  };

  const chapters = useMemo(() => {
    if (!book) return [];
    const byNum = new Map(book.chapters.map((c) => [c.num, c]));
    return order.map((n) => byNum.get(n)).filter((c): c is Chapter => !!c);
  }, [book, order]);

  const customOrder = !!book && order.some((n, i) => book.chapters[i]?.num !== n);
  const searching = query.trim().length > 0 || topic !== null;
  const topicObj = topic ? topicById(topic) : undefined;

  const side = (
    <aside className={'rules-side' + (sideOpen ? ' open' : '')}>
      <div className="rules-search">
        <div className="search-box">
          <span className="search-icon" aria-hidden><Ic n="search" /></span>
          <input
            ref={inputRef}
            className="text-input"
            type="search"
            inputMode="search"
            enterKeyHint="search"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="Search: wiping, 10.3.1…"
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
              <Ic n="cross" />
            </button>
          )}
        </div>
        {topicObj && (
          <div className="topic-on">
            Common call: <strong>{topicObj.label}</strong>
          </div>
        )}
      </div>

      {!book && !error && <p className="muted pad">Loading…</p>}
      {error && <p className="error pad">{error}</p>}

      {book && searching && (
        <div className="results">
          <p className="muted small result-count">
            {hits.length === 0 ? 'No matching rules' : `${hits.length}${hits.length === 60 ? '+' : ''} ${hits.length === 1 ? 'rule' : 'rules'}`} in {bookMeta.short}
            {Object.entries(otherHits)
              .filter(([, n]) => n > 0)
              .map(([id, n]) => (
                <button key={id} className="link-btn" onClick={() => switchBook(id)}>
                  {n} in {books.find((b) => b.id === id)!.short}
                </button>
              ))}
          </p>
          {hits.length === 0 && <p className="muted small pad">Try fewer words, or a common call. You can also type a rule number like 9.3.11.</p>}
          <ul className="hit-list">
            {hits.map(({ doc, terms }) => {
              const m = marks[ruleKey(bookId, doc.num)];
              return (
                <li key={doc.id}>
                  <button
                    className={'hit' + (target?.rule === doc.num ? ' on' : '') + (m?.color ? ' mark-' + m.color : '')}
                    onClick={() => jump({ chapter: doc.chapter, section: doc.section, rule: doc.num, terms })}
                  >
                    <span className="hit-head">
                      <span className="rule-num">{doc.num}</span>
                      <span className="hit-sec">{titleCase(doc.sectionTitle)}</span>
                      {m?.bookmark && <span className="rk-star on" aria-label="Bookmarked"><Ic n="starOn" /></span>}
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
            <button className={'btn seg' + (tab === 'topics' ? ' on' : '')} onClick={() => setTab('topics')}>
              Topics
            </button>
            <button className={'btn seg' + (tab === 'saved' ? ' on' : '')} onClick={() => setTab('saved')}>
              Saved ({Object.keys(marks).length})
            </button>
          </div>
          {tab === 'topics' ? (
            <>
              <TopicList
                chapters={chapters}
                current={current}
                onJump={(chapter, section) => jump({ chapter, section, terms: [] })}
                onMove={reorder}
              />
              <p className="muted small pad side-hint">Hold a topic, then drag it to move it.</p>
              {customOrder && (
                <button className="link-btn pad" onClick={resetOrder}>
                  Put topics back in rulebook order
                </button>
              )}
              <button className="list-head calls-head" onClick={() => setShowCalls((v) => !v)} aria-expanded={showCalls}>
                Common calls {showCalls ? <Ic n="down" /> : <Ic n="right" />}
              </button>
              {showCalls && (
                <div className="chips">
                  {[...QUICK_TOPICS, ...TOPICS.map((t) => t.id).filter((id) => !QUICK_TOPICS.includes(id))].map((id) => (
                    <button key={id} className="chip" onClick={() => setTopic(id)}>
                      {topicById(id)!.label}
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <SavedList
              marks={marks}
              books={books}
              onOpen={(b, sec, rule) => {
                if (b !== bookId) setBookId(b);
                jump({ section: sec, rule, terms: [] });
              }}
            />
          )}
        </>
      )}
    </aside>
  );

  return (
    <div className={'rules' + (book?.byPage ? ' by-page' : '')}>
      <PageHead
        page="rules"
        title="Rulebook"
        sub={
          <>
          <PagePick label="Rulebook" text={bookMeta.short} value={bookId} onChange={switchBook}>
            {books.map((b) => <option key={b.id} value={b.id}>{b.short}</option>)}
          </PagePick>
          <button className="pg-link side-toggle" aria-expanded={sideOpen} onClick={() => setSideOpen((v) => !v)}>Topics ›</button>
          </>
        }
      />
      <div className="rules-body">
        {side}
        {sideOpen && <div className="side-scrim" onClick={() => setSideOpen(false)} />}
        <div className="reader">
          <div className="reader-scroll" ref={scroller}>
            {book ? (
              <BookText book={book} chapters={chapters} marks={marks} target={target} onMark={updateMark} onNote={setNoteFor} />
            ) : (
              <p className="muted">{error || `Loading the ${bookMeta.title} rulebook…`}</p>
            )}
            {book && (
              <footer className="rules-foot muted small">
                {book.pdf ? (
                  <>
                    {book.title} {book.year} rules, from the{' '}
                    <a href={book.page} target="_blank" rel="noreferrer">
                      official NXL rulebook
                    </a>{' '}
                    (<a href={book.pdf} target="_blank" rel="noreferrer">PDF</a>). Copied {book.extracted}.
                  </>
                ) : (
                  <>From {book.title}, added {book.extracted}.</>
                )}{' '}
                The PDF is the official version.
              </footer>
            )}
          </div>
        </div>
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
    </div>
  );
}

/** Distance from the top of the scrolling box to the element, however deep it sits. */
function offsetIn(node: HTMLElement, box: HTMLElement): number {
  return node.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
}

/** The whole rulebook, one chapter after another, in your chosen order. */
const BookText = memo(function BookText({
  book,
  chapters,
  marks,
  target,
  onMark,
  onNote,
}: {
  book: Rulebook;
  chapters: Chapter[];
  marks: Marks;
  target: Target | null;
  onMark: (key: string, patch: Partial<RuleMark>) => void;
  onNote: (key: string) => void;
}) {
  return (
    <>
      {chapters.map((c) => (
        <section key={c.num} className="rd-chapter" data-chapter={c.num}>
          <h2 className="rd-chapter-head">
            <span className="rule-num">{c.num}</span> {titleCase(c.title)}
          </h2>
          {c.sections.length === 0 && <p className="muted">This part is a picture in the PDF.{book.pdf && ' Open the PDF (link at the bottom) to see it.'}</p>}
          {c.sections.map((s) => (
            <div key={s.num} className="rd-section" data-section={s.num}>
              {!s.num.endsWith('.0') && (
                <h3 className="rd-section-head">
                  <span className="rule-num">{s.num}</span> {titleCase(s.title)}
                </h3>
              )}
              {s.intro && <Blocks blocks={s.intro} terms={target && !target.rule && target.section === s.num ? target.terms : []} />}
              {s.rules.length === 0 && !s.intro && <p className="muted">This part is a picture in the PDF.</p>}
              {s.rules.map((r) => {
                const key = ruleKey(book.id, r.num);
                return <RuleCard key={r.num} rule={r} rkey={key} mark={marks[key]} terms={target?.rule === r.num ? target.terms : NO_TERMS} onMark={onMark} onNote={onNote} />;
              })}
            </div>
          ))}
        </section>
      ))}
    </>
  );
});

const NO_TERMS: string[] = [];

/**
 * The side list of topics. Tap to jump there. Hold about half a second, then drag up or down to
 * move it; the list scrolls by itself near the top and bottom edges.
 */
function TopicList({
  chapters,
  current,
  onJump,
  onMove,
}: {
  chapters: Chapter[];
  current: { chapter: string; section: string } | null;
  onJump: (chapter: string, section?: string) => void;
  onMove: (from: number, to: number) => void;
}) {
  const listRef = useRef<HTMLUListElement>(null);
  const [drag, setDrag] = useState<{ from: number; to: number; dy: number } | null>(null);
  const g = useRef({
    timer: 0,
    idx: -1,
    x: 0,
    y: 0,
    lastY: 0,
    grab: 0,
    active: false,
    measure: false,
    suppress: false,
    rects: [] as { top: number; height: number }[],
    scroll0: 0,
    raf: 0,
    to: 0,
  });

  const box = () => listRef.current?.closest<HTMLElement>('.rules-side') ?? null;

  const update = () => {
    const s = g.current;
    const el = box();
    if (!s.active || !s.rects.length || !el) return;
    const from = s.idx;
    const r = s.rects[from];
    const dy = s.lastY + (el.scrollTop - s.scroll0) - (r.top + s.grab);
    const mid = r.top + r.height / 2 + dy;
    let to = 0;
    s.rects.forEach((q, j) => {
      if (j !== from && q.top + q.height / 2 < mid) to++;
    });
    s.to = to;
    setDrag({ from, to, dy });
  };

  const autoScroll = () => {
    const s = g.current;
    const el = box();
    s.raf = 0;
    if (!s.active || !el) return;
    const b = el.getBoundingClientRect();
    let v = 0;
    if (s.lastY < b.top + 60) v = -Math.ceil((b.top + 60 - s.lastY) / 6);
    else if (s.lastY > b.bottom - 60) v = Math.ceil((s.lastY - (b.bottom - 60)) / 6);
    if (v) {
      el.scrollTop += v;
      update();
      s.raf = requestAnimationFrame(autoScroll);
    }
  };

  const begin = (idx: number, x: number, y: number, rowTop: number) => {
    const s = g.current;
    clearTimeout(s.timer);
    Object.assign(s, { idx, x, y, lastY: y, grab: y - rowTop, active: false });
    s.timer = window.setTimeout(() => {
      s.active = true;
      s.measure = true;
      s.to = idx;
      navigator.vibrate?.(15);
      setDrag({ from: idx, to: idx, dy: 0 });
    }, 450);
  };

  const move = (x: number, y: number, e?: Event) => {
    const s = g.current;
    s.lastY = y;
    if (!s.active) {
      if (Math.hypot(x - s.x, y - s.y) > 8) clearTimeout(s.timer);
      return;
    }
    e?.preventDefault();
    update();
    if (!s.raf) s.raf = requestAnimationFrame(autoScroll);
  };

  const end = () => {
    const s = g.current;
    clearTimeout(s.timer);
    if (s.active) {
      s.active = false;
      s.suppress = true;
      setTimeout(() => (s.suppress = false), 450);
      cancelAnimationFrame(s.raf);
      s.raf = 0;
      onMove(s.idx, s.to);
      setDrag(null);
    }
  };

  // Measure the rows once the drag has started (the open topic's section list folds away first).
  useLayoutEffect(() => {
    const s = g.current;
    const el = box();
    if (!drag || !s.measure || !listRef.current || !el) return;
    s.measure = false;
    s.scroll0 = el.scrollTop;
    s.rects = [...listRef.current.children].map((li) => {
      const r = li.getBoundingClientRect();
      return { top: r.top, height: r.height };
    });
    update();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag]);

  // Touch moves have to be stoppable so the page doesn't scroll while you drag a topic.
  useEffect(() => {
    const ul = listRef.current;
    if (!ul) return;
    const tm = (e: TouchEvent) => move(e.touches[0].clientX, e.touches[0].clientY, e);
    ul.addEventListener('touchmove', tm, { passive: false });
    ul.addEventListener('touchend', end);
    ul.addEventListener('touchcancel', end);
    return () => {
      ul.removeEventListener('touchmove', tm);
      ul.removeEventListener('touchend', end);
      ul.removeEventListener('touchcancel', end);
    };
  });

  const mouseDown = (i: number, e: RPointerEvent<HTMLLIElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    begin(i, e.clientX, e.clientY, e.currentTarget.getBoundingClientRect().top);
    const mm = (ev: PointerEvent) => move(ev.clientX, ev.clientY, ev);
    const mu = () => {
      window.removeEventListener('pointermove', mm);
      window.removeEventListener('pointerup', mu);
      end();
    };
    window.addEventListener('pointermove', mm);
    window.addEventListener('pointerup', mu);
  };

  const gap = 6;
  const shift = (i: number): number => {
    if (!drag) return 0;
    const { from, to, dy } = drag;
    if (i === from) return dy;
    const h = (g.current.rects[from]?.height ?? 54) + gap;
    if (from < to && i > from && i <= to) return -h;
    if (from > to && i >= to && i < from) return h;
    return 0;
  };

  return (
    <ul className={'topic-list' + (drag ? ' sorting' : '')} ref={listRef}>
      {chapters.map((c, i) => {
        const on = current?.chapter === c.num;
        const dragging = drag?.from === i;
        return (
          <li
            key={c.num}
            className={'topic-row' + (dragging ? ' dragging' : '')}
            style={drag ? { transform: `translateY(${shift(i)}px)` } : undefined}
            onTouchStart={(e) => begin(i, e.touches[0].clientX, e.touches[0].clientY, e.currentTarget.getBoundingClientRect().top)}
            onPointerDown={(e) => mouseDown(i, e)}
            onContextMenu={(e) => e.preventDefault()}
          >
            <button
              className={'topic' + (on ? ' on' : '')}
              onClick={() => {
                if (g.current.suppress) return;
                onJump(c.num);
              }}
            >
              <span className="rule-num">{c.num}</span>
              <span className="toc-title">{titleCase(c.title)}</span>
              <span className="grip" aria-hidden>⋮⋮</span>
            </button>
            {on && !drag && c.sections.some((s) => !s.num.endsWith('.0')) && (
              <ul className="topic-sections">
                {c.sections
                  .filter((s) => !s.num.endsWith('.0'))
                  .map((s) => (
                    <li key={s.num}>
                      <button className={'topic-sec' + (current?.section === s.num ? ' on' : '')} onClick={() => onJump(c.num, s.num)}>
                        <span className="rule-num">{s.num}</span>
                        <span className="toc-title">{titleCase(s.title)}</span>
                      </button>
                    </li>
                  ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const RuleCard = memo(function RuleCard({
  rule,
  rkey,
  mark,
  terms,
  onMark: onMarkKey,
  onNote: onNoteKey,
}: {
  rule: Rule;
  rkey: string;
  mark?: RuleMark;
  terms: string[];
  onMark: (key: string, p: Partial<RuleMark>) => void;
  onNote: (key: string) => void;
}) {
  const onMark = (p: Partial<RuleMark>) => onMarkKey(rkey, p);
  const onNote = () => onNoteKey(rkey);
  return (
    <article className={'rule-card' + (mark?.color ? ' mark-' + mark.color : '')} data-rule={rule.num}>
      <div className="rule-head">
        <span className="rule-num big">{rule.num}</span>
        {rule.printed && <span className="printed">printed as {rule.printed} in the PDF</span>}
        <span className="spacer" />
        <button className={'btn ghost icon rk-star' + (mark?.bookmark ? ' on' : '')} aria-label={mark?.bookmark ? 'Remove bookmark' : 'Bookmark'} onClick={() => onMark({ bookmark: !mark?.bookmark })}>
          {mark?.bookmark ? <Ic n="starOn" /> : <Ic n="star" />}
        </button>
        <HighlightButton color={mark?.color} onColor={(color) => onMark({ color })} />
        <button className="btn ghost icon" aria-label="Note" onClick={onNote}>
          <Ic n="edit" />
        </button>
      </div>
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
});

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

const indexCache = new Map<string, BookIndex>();
function buildIndexCached(id: string, book: Rulebook) {
  let idx = indexCache.get(id);
  if (!idx) indexCache.set(id, (idx = buildIndex(book)));
  return idx;
}

/** The books that can be read, ready to search. One whose text is missing doesn't take the others with it. */
async function indexesOf(books: Book[]): Promise<[string, BookIndex][]> {
  const all = await Promise.allSettled(books.map(async (b): Promise<[string, BookIndex]> => [b.id, buildIndexCached(b.id, await loadBook(b))]));
  return all.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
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


function SavedList({ marks, books, onOpen }: { marks: Marks; books: Book[]; onOpen: (book: string, section: string, rule: string) => void }) {
  const entries = Object.entries(marks).sort((a, b) => b[1].at - a[1].at);
  const [titles, setTitles] = useState<Record<string, { section: string; title: string; text: string }>>({});

  useEffect(() => {
    void indexesOf(books).then((idxs) => {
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
        <p className="small">Open a rule and tap <Ic n="star" /> to bookmark it, the circle to highlight it, or <Ic n="edit" /> to add a note.</p>
      </div>
    );

  const rows: ReactNode[] = [];
  for (const b of books) {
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
            {m.bookmark && <span className="rk-star on"><Ic n="starOn" /></span>}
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

const LAST_HL = 'dodgy:rules-highlight';

/**
 * One highlighter button. Tap: highlight the rule (or take the highlight off).
 * Hold: a color wheel opens so you can pick the color.
 */
function HighlightButton({ color, onColor }: { color?: MarkColor; onColor: (c: MarkColor | undefined) => void }) {
  const [wheel, setWheel] = useState(false);
  const timer = useRef(0);
  const held = useRef(false);
  const last = () => (localStorage.getItem(LAST_HL) as MarkColor | null) ?? 'yellow';
  const releasedAt = useRef(0);
  const pick = (c: MarkColor | undefined, fromWheel = false) => {
    // The finger that opened the wheel lifts over it; don't count that lift as a pick.
    if (fromWheel && performance.now() - releasedAt.current < 400) return;
    if (c) localStorage.setItem(LAST_HL, c);
    onColor(c);
    setWheel(false);
  };
  const cancel = () => clearTimeout(timer.current);
  const shown = color ?? last();
  const n = MARK_COLORS.length;
  return (
    <span className="hl-wrap">
      <button
        className={'btn ghost icon hl-btn' + (color ? ' on-color' : '') + (wheel ? ' on' : '')}
        aria-label={color ? 'Highlighted. Tap to remove, hold to change color' : 'Highlight. Hold to pick a color'}
        onPointerDown={() => {
          held.current = false;
          cancel();
          timer.current = window.setTimeout(() => {
            held.current = true;
            navigator.vibrate?.(15);
            setWheel(true);
          }, 450);
        }}
        onPointerUp={() => {
          cancel();
          if (held.current) releasedAt.current = performance.now();
        }}
        onPointerLeave={cancel}
        onPointerCancel={cancel}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => {
          if (held.current) return;
          pick(color ? undefined : last());
        }}
      >
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden>
          <path d="M14.5 3.5l6 6-8.5 8.5h-6v-6z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M6 12l6 6" stroke="currentColor" strokeWidth="1.8" />
          <rect x="3" y="20" width="18" height="3" rx="1.5" className={'hl-bar ' + shown} opacity={color ? 1 : 0.45} />
        </svg>
      </button>
      {wheel && (
        <>
          <div className="pop-backdrop" onPointerDown={() => performance.now() - releasedAt.current > 400 && setWheel(false)} />
          <div className="hl-wheel" role="dialog" aria-label="Pick a highlight color">
            {MARK_COLORS.map((c, i) => {
              const ang = (i / n) * Math.PI * 2 - Math.PI / 2;
              return (
                <button
                  key={c.id}
                  className={'hl-dot ' + c.id + (color === c.id ? ' on' : '')}
                  style={{ left: 70 + Math.cos(ang) * 50 - 22, top: 70 + Math.sin(ang) * 50 - 22 }}
                  aria-label={c.label}
                  onClick={() => pick(c.id, true)}
                />
              );
            })}
            <button className="hl-none" aria-label="No highlight" onClick={() => pick(undefined, true)}>
              <Ic n="cross" />
            </button>
          </div>
        </>
      )}
    </span>
  );
}
