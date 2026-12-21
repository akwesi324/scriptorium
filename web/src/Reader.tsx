import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { api } from './api';
import { go, Icon, unit } from './App';
import { shelf } from './shelf';
import { Chapter, StudyNote, User, WorkDetailResponse } from './types';

const PAPERS = [['paper', 'Paper'], ['sepia', 'Sepia'], ['night', 'Night']] as const;
type Paper = (typeof PAPERS)[number][0];
const SIZES = [18, 20, 22, 25, 29];

/** Printed-book quotes and dashes, and the two marks the novels use: *italics* and --- for a scene break. */
export function typeset(t: string) {
  return t.replace(/(^|[\s([\u2014\u2013*-])"/g, '$1\u201c').replace(/"/g, '\u201d').replace(/(^|[\s([\u2014\u2013*-])'/g, '$1\u2018').replace(/'/g, '\u2019').replace(/\.\.\./g, '\u2026').replace(/ -- /g, '\u2014');
}
function Block({ text }: { text: string }) {
  if (/^-{3,}$/.test(text.trim())) return <hr className="scene" />;
  return <p className="body">{typeset(text.replace(/\n/g, ' ')).split(/\*([^*]+)\*/g).map((x, i) => (i % 2 ? <em key={i}>{x}</em> : x))}</p>;
}

function useKept<T>(key: string, start: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => {
    try { return JSON.parse(localStorage.getItem(key) || '') as T; } catch { return start; }
  });
  return [v, (n: T) => { setV(n); try { localStorage.setItem(key, JSON.stringify(n)); } catch { /* setting is just not remembered */ } }];
}

export function Reader({ workId, chapter, user, toast, onToast }: {
  workId: number; chapter: number; user: User | null; toast: string | null; onToast: (s: string) => void;
}) {
  const [data, setData] = useState<WorkDetailResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [ch, setCh] = useState<Chapter | null>(null);
  const [paper, setPaper] = useKept<Paper>('scriptorium_paper', document.documentElement.dataset.theme === 'dark' ? 'night' : 'paper');
  const [size, setSize] = useKept<number>('scriptorium_size', 1);
  const [notes, setNotes] = useState<StudyNote[]>([]);
  const [panel, setPanel] = useState<'' | 'text' | 'notes'>('');
  const [quote, setQuote] = useState('');
  const [picked, setPicked] = useState<{ text: string; x: number; y: number } | null>(null);
  const body = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const noteBox = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    let live = true;
    api.workDetail(workId).then((d) => live && setData(d), () => live && setFailed(true));
    shelf.notes(user, workId).then((n) => live && setNotes(n), () => {});
    return () => { live = false; };
  }, [workId, user]);

  const exists = data?.chapters.some((c) => c.chapter_number === chapter);
  useEffect(() => {
    if (!exists) return;
    let live = true;
    setCh(null);
    api.chapter(workId, chapter).then((c) => live && setCh(c), () => live && setFailed(true));
    return () => { live = false; };
  }, [exists, workId, chapter]);
  const total = data?.toc.length || 0;
  const readable = data?.chapters.length || 0;

  useEffect(() => {
    if (!ch) return;
    shelf.setPlace(user, workId, chapter);
    heading.current?.focus({ preventScroll: true });
    setPicked(null);
  }, [ch, chapter, workId, user]);

  const turn = useCallback((by: number) => {
    const n = chapter + by;
    if (n >= 1 && n <= readable) go(`read/${workId}/${n}`);
  }, [chapter, readable, workId]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest('input,textarea,button,a')) return;
      if (e.key === 'ArrowRight') turn(1);
      if (e.key === 'ArrowLeft') turn(-1);
      if (e.key === 'Escape') setPanel('');
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [turn]);

  // Offer "Add note" beside whatever the reader has just selected, instead of making them retype it.
  useEffect(() => {
    const on = () => {
      const s = window.getSelection();
      const text = s?.toString().trim() || '';
      if (!s || !text || text.length > 900 || !body.current?.contains(s.anchorNode) || !body.current.contains(s.focusNode)) return setPicked(null);
      const r = s.getRangeAt(0).getBoundingClientRect();
      setPicked({ text, x: Math.min(Math.max(r.left + r.width / 2, 70), window.innerWidth - 70), y: r.bottom + 10 });
    };
    document.addEventListener('selectionchange', on);
    window.addEventListener('scroll', on, { passive: true });
    return () => { document.removeEventListener('selectionchange', on); window.removeEventListener('scroll', on); };
  }, []);

  const startNote = () => {
    if (!picked) return;
    setQuote(picked.text);
    setPicked(null);
    window.getSelection()?.removeAllRanges();
    setPanel('notes');
    setTimeout(() => noteBox.current?.focus(), 60);
  };

  const saveNote = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const text = String(new FormData(form).get('note') || '').trim();
    if (!text) return;
    try {
      const n = await shelf.addNote(user, workId, chapter, quote || ch?.title || `Part ${chapter}`, text);
      setNotes((old) => [n, ...old]);
      form.reset();
      setQuote('');
      onToast('Note saved');
    } catch (err: any) {
      onToast(err?.message || 'The note was not saved. Please try again.');
    }
  };
  const removeNote = async (id: number) => {
    try {
      await shelf.deleteNote(user, workId, id);
      setNotes((old) => old.filter((n) => n.id !== id));
    } catch {
      onToast('The note was not deleted. Please try again.');
    }
  };

  if (failed || (data && !exists)) {
    return (
      <main className="wrap state"><h1>{failed ? 'This text could not be opened' : 'That part is not available'}</h1>
        <p>{failed ? 'Check your connection, or choose another work.' : 'It may belong to an edition that is not free.'}</p>
        <a className="btn" href={failed ? '#/' : `#/work/${workId}`}>{failed ? 'Go to the library' : 'Back to the work'}</a></main>
    );
  }
  if (!data) return <main className="wrap state" role="status"><p>Opening…</p></main>;
  const one = unit(data.work);
  const One = one === 'chapter' ? 'Chapter' : 'Part';

  const next = data.toc.find((c) => c.chapter_number === chapter + 1);
  const toggle = (p: 'text' | 'notes') => setPanel(panel === p ? '' : p);

  return (
    <div className="reader" data-paper={paper} style={{ ['--size' as string]: `${SIZES[size] ?? 20}px` }}>
      <header className="reader-bar">
        <a className="icon-btn" href={`#/work/${workId}`} aria-label="Close the reader"><Icon name="back" /></a>
        <p><span>{data.work.title}</span></p>
        <button type="button" className="tool" aria-expanded={panel === 'text'} onClick={() => toggle('text')} aria-label="Text size and paper">Aa</button>
        <button type="button" className="tool" aria-expanded={panel === 'notes'} onClick={() => toggle('notes')}><Icon name="note" />Notes{notes.length ? ` (${notes.length})` : ''}</button>
      </header>

      {panel === 'text' && (
        <div className="panel text-panel">
          <div role="group" aria-label="Text size" className="sizes">
            <button type="button" onClick={() => setSize(Math.max(0, size - 1))} disabled={size === 0} aria-label="Smaller text">A</button>
            <button type="button" onClick={() => setSize(Math.min(SIZES.length - 1, size + 1))} disabled={size === SIZES.length - 1} aria-label="Larger text"><b>A</b></button>
          </div>
          <div role="group" aria-label="Paper" className="papers">
            {PAPERS.map(([id, label]) => <button key={id} type="button" data-paper={id} aria-pressed={paper === id} onClick={() => setPaper(id)}>{label}</button>)}
          </div>
        </div>
      )}

      {panel === 'notes' && (
        <aside className="panel notes-panel" aria-label="Notes">
          <div className="panel-head"><h2>Notes</h2><button type="button" className="icon-btn" onClick={() => setPanel('')} aria-label="Close notes"><Icon name="close" /></button></div>
          <form onSubmit={saveNote}>
            {quote && <blockquote>{quote}<button type="button" className="text-btn" onClick={() => setQuote('')}>Remove quote</button></blockquote>}
            <label htmlFor="note">{quote ? 'Your note on this passage' : `Your note on ${one} ${chapter}`}</label>
            <textarea id="note" name="note" ref={noteBox} rows={3} maxLength={2000} required />
            <button className="btn">Save note</button>
          </form>
          {notes.length === 0 ? <p className="muted">Select any words in the text to quote them in a note. {user ? 'Notes are kept in your account.' : 'Notes stay in this browser.'}</p> : (
            <ul>{notes.map((n) => (
              <li key={n.id}><a href={`#/read/${workId}/${n.chapter_number}`}>{One} {n.chapter_number}</a><q>{n.highlight_quote}</q><p>{n.note_text}</p>
                <button type="button" className="text-btn" onClick={() => removeNote(n.id)}>Delete</button></li>
            ))}</ul>
          )}
        </aside>
      )}

      <main ref={body}>
        {!ch ? <article role="status"><p className="part">Opening {one} {chapter}…</p></article> : <article>
          <p className="part">{One} {chapter} of {total}</p>
          <h1 ref={heading} tabIndex={-1}>{ch.title}</h1>
          {ch.scripture_anchor && <p className="anchor">{ch.scripture_anchor}</p>}
          {ch.content.split(/\n{2,}/).map((p, i) => <Block key={i} text={p} />)}
        </article>}
        <nav className="turns" aria-label="Parts">
          {chapter > 1 ? <a className="btn line" href={`#/read/${workId}/${chapter - 1}`}>Previous {one}</a> : <span />}
          {next && chapter < readable ? <a className="btn" href={`#/read/${workId}/${chapter + 1}`}>Next: {next.title}</a>
            : <a className="btn" href={next ? `#/work/${workId}` : '#/'}>{next ? 'See the full edition' : 'Finished. Choose another'}</a>}
        </nav>
      </main>

      {picked && <button type="button" className="add-note" style={{ left: picked.x, top: Math.min(picked.y, window.innerHeight - 60) }} onMouseDown={(e) => e.preventDefault()} onClick={startNote}><Icon name="note" />Add note</button>}
      <p className={`toast ${toast ? 'on' : ''}`} role="status">{toast}</p>
    </div>
  );
}
