import { startGuide } from './masked-guide';
import Stage from './Stage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { api, getAuthToken, setAuthToken } from './api';
import { Reader, typeset } from './Reader';
import { shelf } from './shelf';
import { Author, User, Work, WorkDetailResponse } from './types';

/* Screens live in the address, so Back, bookmarks and shared links all work. */
export const go = (path: string) => { window.location.hash = '#/' + path; };
const readRoute = () => window.location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);

function useRoute() {
  const [route, setRoute] = useState(readRoute);
  useEffect(() => {
    const on = () => { setRoute(readRoute()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

type Theme = 'light' | 'dark';
const startTheme = (): Theme => {
  const kept = localStorage.getItem('scriptorium_theme');
  if (kept === 'light' || kept === 'dark') return kept;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};

const ERAS: [string, string, string][] = [
  ['patristic', 'The Church Fathers', '100 to 451 AD, in Greek and Latin'],
  ['puritan', 'The English Puritans', '1558 to 1689, from pulpit and study'],
  ['scottish', 'The Scottish Covenanters', '1560 to 1700, much of it from exile'],
];
const TYPES = ['Book', 'Sermon', 'Letter', 'Manuscript', 'Novel'];
/** Novels have chapters. The old texts here are selections, so theirs are parts. */
export const unit = (w: Work) => (w.work_type === 'Novel' ? 'chapter' : 'part');
const TRY = ['Romans 8', 'Prayer', 'John Owen', 'Assurance'];
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

export function Icon({ name }: { name: 'search' | 'sun' | 'moon' | 'back' | 'save' | 'saved' | 'note' | 'books' | 'people' | 'close' }) {
  const d: Record<string, ReactNode> = {
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5" /></>,
    moon: <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z" />,
    back: <path d="M15 5l-7 7 7 7" />,
    save: <path d="M6 3h12v18l-6-4.5L6 21Z" />,
    saved: <path d="M6 3h12v18l-6-4.5L6 21Z" fill="currentColor" />,
    note: <path d="M4 20h4L19 9l-4-4L4 16ZM13 7l4 4" />,
    books: <path d="M4 4h4v16H4ZM10 4h4v16h-4ZM16.5 5l3.5-1 3 15.500-3.600 1Z" transform="scale(.92)" />,
    people: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1-5 4-7 8-7s7 2 8 7" /></>,
    close: <path d="M6 6l12 12M18 6 6 18" />,
  };
  return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">{d[name]}</svg>;
}

/** A cloth-bound cover, drawn from the edition's own colour. Decorative: the title is always beside it. */
function Cover({ work, big }: { work: Work; big?: boolean }) {
  return (
    <span className={`cover ${big ? 'big' : ''}`} style={{ backgroundColor: work.cover_accent }} aria-hidden="true">
      <span className="cover-title">{work.title.replace(/\s*\(.*\)$/, '')}</span>
      <span className="cover-author">{work.author_name}</span>
    </span>
  );
}

function BookCard({ work }: { work: Work }) {
  const place = shelf.localPlace(work.id);
  return (
    <li>
      <a className="book" href={`#/work/${work.id}`}>
        <Cover work={work} />
        <span className="book-text">
          <span className="book-title">{work.title}</span>
          <span className="book-by">{work.author_name}</span>
          <span className="book-meta">{work.scripture_refs ? `${work.work_type} on ${work.scripture_refs.split(',')[0]}` : work.topics}</span>
          {place ? <span className="tag">Reading, {unit(work)} {place}</span> : !work.isFree && <span className="tag">{work.inLibrary ? 'Owned' : 'First part free'}</span>}
        </span>
      </a>
    </li>
  );
}

const Books = ({ works }: { works: Work[] }) => <ul className="books">{works.map((w) => <BookCard key={w.id} work={w} />)}</ul>;

export default function App() {
  const route = useRoute();
  const [screen, arg, arg2] = [route[0] || 'home', route[1] || '', route[2] || ''];
  const [theme, setTheme] = useState<Theme>(startTheme);
  const [accounts, setAccounts] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [works, setWorks] = useState<Work[] | null>(null);
  const [authors, setAuthors] = useState<Author[]>([]);
  const [failed, setFailed] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [saved, setSaved] = useState<number[]>(shelf.saved);
  const [cart, setCart] = useState<{ items: Work[]; totalDisplay: string }>({ items: [], totalDisplay: '$0.00' });
  const [query, setQuery] = useState(screen === 'search' ? arg : '');
  const main = useRef<HTMLElement>(null);
  const firstScreen = useRef(true);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('scriptorium_theme', theme);
  }, [theme]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const load = useCallback(async () => {
    setFailed(null);
    try {
      const [cfg, w, a] = await Promise.all([api.config(), api.works(), api.authors()]);
      setAccounts(cfg.accounts);
      setWorks(w);
      setAuthors(a);
    } catch {
      setFailed('The library could not be reached. Check your connection and try again.');
    }
  }, []);

  const loadUser = useCallback(async () => {
    if (!getAuthToken()) return;
    try {
      setUser(await api.me());
      const [c, w] = await Promise.all([api.cart(), api.works()]);
      setCart(c);
      setWorks(w);
    } catch {
      setAuthToken(null);
      setUser(null);
    }
  }, []);

  useEffect(() => { load().then(loadUser); }, [load, loadUser]);

  // Masked Group starting guide: once per account on this device, after signing in. The Guide link reopens it.
  const guide = useCallback((force = false) => {
    if (!user) return;
    startGuide({ id: `scriptorium:${user.id}`, accent: '#17564b', force, steps: [
      { title: `Welcome, ${user.full_name}`, body: 'Scriptorium is a reading room for the Church Fathers and the Puritans. Your shelf and the works you own now travel with your account.' },
      { title: 'The library', body: 'Browse every work, or search by title, author or Scripture passage.', target: 'header.top nav a[href="#/"]' },
      { title: 'Authors', body: 'Meet the writers, from the early Church to the Puritans, and see everything each one wrote.', target: 'header.top nav a[href="#/authors"]' },
      { title: 'My shelf', body: 'Works you save or start reading wait here, with your place kept.', target: 'header.top nav a[href="#/shelf"]' },
      { title: 'Your account', body: 'Your account and sign out. The Guide link next to it opens this again.', target: 'header.top a[href="#/account"]' },
    ] });
  }, [user]);
  useEffect(() => { const t = setTimeout(() => guide(), 700); return () => clearTimeout(t); }, [guide]);

  // Tell screen readers and the tab title that the page changed, since no real page load happens.
  useEffect(() => {
    const work = works?.find((w) => w.id === Number(arg));
    const names: Record<string, string> = {
      authors: 'Authors', author: authors.find((a) => a.slug === arg)?.name || 'Author', shelf: 'My shelf',
      search: `Search: ${arg}`, cart: 'Cart', account: 'Account', work: work?.title || 'Work', read: work?.title || 'Reader',
    };
    document.title = names[screen] ? `${names[screen]} | Scriptorium` : 'Scriptorium: read the Church Fathers and the Puritans';
    if (firstScreen.current) firstScreen.current = false;
    else main.current?.focus({ preventScroll: true });
    if (screen !== 'search') setQuery('');
    else setQuery(arg);
  }, [screen, arg, works, authors]);

  const attempt = async (job: () => Promise<unknown>, done?: string) => {
    try {
      await job();
      if (done) setToast(done);
    } catch (e: any) {
      setToast(e?.message || 'That did not work. Please try again.');
    }
  };

  const toggleSaved = (w: Work) => attempt(async () => {
    const added = shelf.toggle(w.id);
    if (added && user && w.isFree && !w.inLibrary) {
      await api.claimFree(w.id);
      await loadUser();
    }
    setSaved(shelf.saved());
    setToast(added ? 'Saved to your shelf' : 'Removed from your shelf');
  });

  if (screen === 'read') {
    return <Reader workId={Number(arg)} chapter={Number(arg2) || 1} user={user} onToast={setToast} toast={toast} />;
  }

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    if (query.trim()) go('search/' + encodeURIComponent(query.trim()));
  };
  const search = (id: string) => (
    <form className="search" role="search" onSubmit={onSearch}>
      <Icon name="search" />
      <input id={id} type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search titles, authors and Scripture" placeholder="Title, author or Scripture" enterKeyHint="search" />
      <button type="submit" className="btn">Search</button>
    </form>
  );
  const onShelf = works?.filter((w) => saved.includes(w.id) || w.inLibrary || shelf.localPlace(w.id)) || [];
  const nav: [string, string, 'books' | 'people' | 'saved'][] = [['', 'Library', 'books'], ['authors', 'Authors', 'people'], ['shelf', 'My shelf', 'saved']];
  const current = screen === 'author' ? 'authors' : screen === 'home' ? '' : screen;

  return (
    <>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); main.current?.focus(); }}>Skip to content</a>
      <header className="top">
        <div className="wrap">
          <a className="wordmark" href="#/">Scriptorium</a>
          <nav aria-label="Main">
            {nav.map(([path, label, icon]) => (
              <a key={path} href={`#/${path}`} aria-current={current === path ? 'page' : undefined}><Icon name={icon} /><span>{label}</span></a>
            ))}
          </nav>
          <div className="top-end">
            {accounts && user && cart.items.length > 0 && <a className="quiet-link" href="#/cart">Cart ({cart.items.length})</a>}
            {accounts && <a className="quiet-link" href="#/account">{user ? user.full_name : 'Sign in'}</a>}
            {user && <button type="button" className="quiet-link" data-guide-replay onClick={() => guide(true)}>Guide</button>}
            <button type="button" className="icon-btn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'Use light colours' : 'Use dark colours'}>
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
            </button>
          </div>
        </div>
      </header>

      <main id="main" ref={main} tabIndex={-1}>
        {failed ? (
          <div className="wrap state" role="alert"><h1>Something went wrong</h1><p>{failed}</p><button className="btn" onClick={() => load().then(loadUser)}>Try again</button></div>
        ) : !works ? (
          <div className="wrap state" role="status"><p>Opening the library…</p></div>
        ) : screen === 'authors' ? (
          <Authors authors={authors} />
        ) : screen === 'author' ? (
          <AuthorPage author={authors.find((a) => a.slug === arg)} works={works.filter((w) => w.author_slug === arg)} />
        ) : screen === 'work' ? (
          <WorkPage key={arg} id={Number(arg)} user={user} accounts={accounts} saved={saved} onSave={toggleSaved}
            onCart={(w) => attempt(async () => { await api.addToCart(w.id); await loadUser(); }, 'Added to your cart')} attempt={attempt} />
        ) : screen === 'search' ? (
          <div className="wrap page">
            <h1>Search</h1>
            {search('q-page')}
            <Results term={arg} />
          </div>
        ) : screen === 'shelf' ? (
          <div className="wrap page">
            <h1>My shelf</h1>
            <p className="lead">{user ? 'Kept in your account.' : 'Kept in this browser only. Clearing its data will empty the shelf.'}</p>
            {onShelf.length ? <Books works={onShelf} /> : (
              <div className="empty"><p>Nothing here yet. Save a work, or start reading one, and it will wait for you here.</p><a className="btn" href="#/">Browse the library</a></div>
            )}
          </div>
        ) : screen === 'cart' && user ? (
          <CartPage cart={cart} onRemove={(id) => attempt(async () => { await api.removeFromCart(id); await loadUser(); })}
            onCheckout={() => attempt(async () => { await api.checkout(); await loadUser(); go('shelf'); }, 'Added to your shelf')} />
        ) : screen === 'account' && accounts ? (
          <Account user={user} onIn={async () => { await loadUser(); go(''); }} onOut={() => { setAuthToken(null); setUser(null); setCart({ items: [], totalDisplay: '$0.00' }); load(); }} />
        ) : (
          <Home works={works} search={search('q-home')} />
        )}
      </main>

      <footer className="foot">
        <div className="wrap">
          <img src="/black-ninja.svg" alt="" width={37} height={40} />
          <p>&copy; Masked Group 2026. All rights reserved.</p>
          <p>The historical texts are short selections, abridged and partly paraphrased. Check a full scholarly edition before quoting.</p>
        </div>
      </footer>
      <p className={`toast ${toast ? 'on' : ''}`} role="status">{toast}</p>
    </>
  );
}

function Home({ works, search }: { works: Work[]; search: ReactNode }) {
  const [type, setType] = useState('');
  const types = TYPES.filter((t) => works.some((w) => w.work_type === t));
  const shown = works.filter((w) => !type || w.work_type === type);
  const last = shelf.latest();
  const reading = last && works.find((w) => w.id === last.id);
  return (
    <>
      <section className="hero">
        <p className="tolle" aria-hidden="true">{'tolle,\nlege'}</p>
        <Stage className="open-book" />
        <div className="wrap">
          <div>
          <h1>Read the Church Fathers and the Puritans</h1>
          <p>Short selections from old books, sermons and letters. Search by a verse to see who wrote on it.</p>
          {search}
          <p className="try">Try {TRY.map((t) => <a key={t} href={`#/search/${encodeURIComponent(t)}`}>{t}</a>)}</p>
          </div>
          <p className="gloss"><i>Tolle, lege.</i> &ldquo;Take up and read.&rdquo; Augustine heard a child singing it over a garden wall.</p>
        </div>
      </section>
      <div className="wrap page">
        {reading && last && (
          <a className="resume" href={`#/read/${reading.id}/${last.chapter}`}>
            <Cover work={reading} />
            <span><span className="resume-label">Continue reading</span><span className="book-title">{reading.title}</span><span className="book-by">{unit(reading) === 'chapter' ? 'Chapter' : 'Part'} {last.chapter}, {reading.author_name}</span></span>
          </a>
        )}
        <div className="filters" role="group" aria-label="Show">
          {['', ...types].map((t) => (
            <button key={t} type="button" aria-pressed={type === t} onClick={() => setType(t)}>{t ? `${t}s` : 'Everything'}</button>
          ))}
        </div>
        {ERAS.map(([slug, name, about]) => {
          const list = shown.filter((w) => w.era_slug === slug);
          return list.length ? (
            <section className="era" key={slug}><h2>{name}</h2><p className="muted">{about}</p><Books works={list} /></section>
          ) : null;
        })}
      </div>
    </>
  );
}

function Results({ term }: { term: string }) {
  const [found, setFound] = useState<Work[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    setFound(null);
    setError(false);
    if (term) api.search(term).then((r) => live && setFound(r.results), () => live && setError(true));
    return () => { live = false; };
  }, [term]);
  if (!term) return null;
  if (error) return <p role="alert">The search did not finish. Please try again.</p>;
  if (!found) return <p role="status">Searching…</p>;
  return (
    <>
      <p className="lead" role="status">{found.length ? `${plural(found.length, 'work')} for “${term}”` : `Nothing found for “${term}”`}</p>
      {found.length ? <Books works={found} /> : (
        <div className="empty"><p>Try a chapter without the verse, such as Romans 8, or part of an author’s name.</p><p className="try">{TRY.map((t) => <a key={t} href={`#/search/${encodeURIComponent(t)}`}>{t}</a>)}</p></div>
      )}
    </>
  );
}

function Authors({ authors }: { authors: Author[] }) {
  return (
    <div className="wrap page">
      <h1>Authors</h1>
      {ERAS.map(([slug, name]) => {
        const list = authors.filter((a) => a.era_slug === slug);
        return list.length ? (
          <section className="era" key={slug}>
            <h2>{name}</h2>
            <ul className="authors">{list.map((a) => (
              <li key={a.id}><a href={`#/author/${a.slug}`}>
                <span className="book-title">{a.name}</span><span className="muted">{a.lifespan}</span>
                <span className="bio">{a.biography}</span><span className="count">{plural(a.work_count || 0, 'work')}</span>
              </a></li>
            ))}</ul>
          </section>
        ) : null;
      })}
    </div>
  );
}

function Missing({ what }: { what: string }) {
  return <div className="wrap state"><h1>{what} not found</h1><p>The link may be old or mistyped.</p><a className="btn" href="#/">Go to the library</a></div>;
}

function AuthorPage({ author, works }: { author?: Author; works: Work[] }) {
  if (!author) return <Missing what="Author" />;
  return (
    <div className="wrap page">
      <a className="back" href="#/authors"><Icon name="back" />All authors</a>
      <h1>{author.name}</h1>
      <p className="muted">{author.lifespan}, {author.tradition}</p>
      <p className="lead">{author.biography}</p>
      <Books works={works} />
    </div>
  );
}

function WorkPage({ id, user, accounts, saved, onSave, onCart, attempt }: {
  id: number; user: User | null; accounts: boolean; saved: number[];
  onSave: (w: Work) => void; onCart: (w: Work) => void; attempt: (job: () => Promise<unknown>, done?: string) => Promise<void>;
}) {
  const [data, setData] = useState<WorkDetailResponse | null>(null);
  const [missing, setMissing] = useState(false);
  const [place, setPlace] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    api.workDetail(id).then((d) => live && setData(d), () => live && setMissing(true));
    shelf.place(user, id).then((p) => live && setPlace(p));
    return () => { live = false; };
  }, [id, user]);
  const open = useMemo(() => new Set(data?.chapters.map((c) => c.chapter_number)), [data]);
  if (missing) return <Missing what="Work" />;
  if (!data) return <div className="wrap state" role="status"><p>Opening…</p></div>;
  const w = data.work;
  const kept = saved.includes(w.id);
  const start = place && open.has(place) ? place : 1;
  return (
    <div className="wrap page work">
      <a className="back" href="#/"><Icon name="back" />Library</a>
      <div className="work-grid">
        <Cover work={w} big />
        <div>
          <h1>{w.title}</h1>
          <p className="byline">by <a href={`#/author/${w.author_slug}`}>{w.author_name}</a>, {w.published_year}</p>
          {w.synopsis.split('\n\n').map((p) => <p className="lead" key={p}>{typeset(p)}</p>)}
          {w.content_note && <p className="content-note"><b>Before you read.</b> {typeset(w.content_note)}</p>}
          <div className="actions">
            <a className="btn" href={`#/read/${w.id}/${start}`}>{place ? `Continue from ${unit(w)} ${start}` : data.canReadFull ? 'Start reading' : 'Read the first part'}</a>
            <button type="button" className="btn line" aria-pressed={kept} onClick={() => onSave(w)}><Icon name={kept ? 'saved' : 'save'} />{kept ? 'On your shelf' : 'Save to shelf'}</button>
            {!data.canReadFull && user && <button type="button" className="btn line" onClick={() => onCart(w)}>Add to cart, {w.priceDisplay}</button>}
          </div>
          {!data.canReadFull && !user && <p className="muted">{accounts ? 'Sign in to buy the rest of this edition.' : 'The rest of this edition is not available yet.'}</p>}
          <dl>
            {w.scripture_refs && <><dt>On</dt><dd>{w.scripture_refs.split(',').map((r) => <a key={r} href={`#/search/${encodeURIComponent(r.trim())}`}>{r.trim()}</a>)}</dd></>}
            <dt>Themes</dt><dd>{w.topics.split(',').map((t) => <a key={t} href={`#/search/${encodeURIComponent(t.trim())}`}>{t.trim()}</a>)}</dd>
            {w.manuscript_source && <><dt>Source</dt><dd>{w.manuscript_source}</dd></>}
            {data.canReadFull && w.formats.includes('PDF') && <><dt>Take it with you</dt><dd>
              {(['pdf', 'epub'] as const).map((f) => (
                <button key={f} type="button" className="text-btn" onClick={() => attempt(() => api.download(w.id, w.slug, f))}>{f === 'pdf' ? 'PDF to print' : 'EPUB for e-readers'}</button>
              ))}
            </dd></>}
          </dl>
          <h2>Contents</h2>
          <ol className="toc">
            {data.toc.map((c) => (
              <li key={c.chapter_number}>
                {open.has(c.chapter_number)
                  ? <a href={`#/read/${w.id}/${c.chapter_number}`}><span>{c.title}</span><span className="muted">{c.scripture_anchor}</span></a>
                  : <span className="locked"><span>{c.title}</span><span className="muted">In the full edition</span></span>}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}

function CartPage({ cart, onRemove, onCheckout }: { cart: { items: Work[]; totalDisplay: string }; onRemove: (id: number) => void; onCheckout: () => void }) {
  return (
    <div className="wrap page narrow">
      <h1>Cart</h1>
      {cart.items.length === 0 ? <div className="empty"><p>Your cart is empty.</p><a className="btn" href="#/">Browse the library</a></div> : (
        <>
          <ul className="lines">{cart.items.map((w) => (
            <li key={w.id}><a href={`#/work/${w.id}`}>{w.title}</a><span>{w.priceDisplay}</span><button type="button" className="text-btn" onClick={() => onRemove(w.id)}>Remove<span className="sr"> {w.title}</span></button></li>
          ))}</ul>
          <p className="total">Total {cart.totalDisplay}</p>
          <button type="button" className="btn" onClick={onCheckout}>Complete order</button>
          <p className="muted">This is a demonstration. No payment is taken.</p>
        </>
      )}
    </div>
  );
}

function Account({ user, onIn, onOut }: { user: User | null; onIn: () => Promise<void>; onOut: () => void }) {
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (user) {
    return <div className="wrap page narrow"><h1>{user.full_name}</h1><p className="lead">{user.email}</p><button type="button" className="btn line" onClick={onOut}>Sign out</button></div>;
  }
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const v = (k: string) => String(f.get(k) || '');
    setBusy(true);
    setError(null);
    try {
      const r = joining ? await api.register(v('email'), v('name'), v('password')) : await api.login(v('email'), v('password'));
      setAuthToken(r.token);
      await onIn();
    } catch (err: any) {
      setError(err?.message || 'That did not work. Please try again.');
      setBusy(false);
    }
  };
  return (
    <div className="wrap page narrow">
      <h1>{joining ? 'Create an account' : 'Sign in'}</h1>
      <p className="lead">Keeps your shelf, place and notes together on every device.</p>
      <form className="form" onSubmit={submit}>
        {joining && <label>Name<input name="name" autoComplete="name" required /></label>}
        <label>Email<input name="email" type="email" autoComplete="email" required /></label>
        <label>Password<input name="password" type="password" autoComplete={joining ? 'new-password' : 'current-password'} minLength={joining ? 8 : 1} required /></label>
        {joining && <p className="muted">At least 8 characters.</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn" disabled={busy}>{busy ? 'One moment…' : joining ? 'Create account' : 'Sign in'}</button>
      </form>
      <button type="button" className="text-btn" onClick={() => { setJoining(!joining); setError(null); }}>{joining ? 'I already have an account' : 'Create an account'}</button>
    </div>
  );
}
