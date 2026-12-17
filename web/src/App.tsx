import React, { useCallback, useEffect, useState } from 'react';
import { api, setAuthToken } from './api';
import { Author, Shelf, StudyNote, User, Work, WorkDetailResponse } from './types';

type Tab = 'storefront' | 'authors' | 'unseen' | 'library' | 'cart' | 'account';
type ReaderTheme = 'light' | 'sepia' | 'dark';

export default function App() {
  const [tab, setTab] = useState<Tab>('storefront');
  const [darkMode, setDarkMode] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Storefront & Search
  const [shelves, setShelves] = useState<Shelf[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Work[] | null>(null);

  // Authors
  const [authors, setAuthors] = useState<Author[]>([]);
  const [selectedAuthor, setSelectedAuthor] = useState<{ author: Author; works: Work[] } | null>(null);
  const [authorWorkFilter, setAuthorWorkFilter] = useState<string>('');

  // Library, Cart, Wishlist
  const [library, setLibrary] = useState<Work[]>([]);
  const [cart, setCart] = useState<{ items: Work[]; totalDisplay: string }>({ items: [], totalDisplay: '$0.00' });
  const [wishlist, setWishlist] = useState<Work[]>([]);

  // Work Detail & Online Reader
  const [detail, setDetail] = useState<WorkDetailResponse | null>(null);
  const [readerOpen, setReaderOpen] = useState(false);
  const [readerChapter, setReaderChapter] = useState(1);
  const [readerTheme, setReaderTheme] = useState<ReaderTheme>('sepia');
  const [fontSize, setFontSize] = useState(17);
  const [notes, setNotes] = useState<StudyNote[]>([]);
  const [quoteInput, setQuoteInput] = useState('');
  const [noteInput, setNoteInput] = useState('');

  // Auth form
  const [email, setEmail] = useState('scholar@scriptorium.org');
  const [password, setPassword] = useState('grace1517');
  const [fullName, setFullName] = useState('');
  const [isRegister, setIsRegister] = useState(false);

  useEffect(() => {
    document.body.classList.toggle('dark', darkMode);
  }, [darkMode]);

  const loadStorefront = useCallback(async () => {
    try {
      const [sf, au] = await Promise.all([api.storefront(), api.authors()]);
      setShelves(sf.shelves);
      setAuthors(au);
    } catch (e: any) {
      setError(e?.message || 'Unable to connect to Scriptorium API.');
    }
  }, []);

  const loadUserData = useCallback(async () => {
    try {
      const me = await api.me();
      setUser(me);
      const [lib, c, wl] = await Promise.all([api.library(), api.cart(), api.wishlist()]);
      setLibrary(lib);
      setCart(c);
      setWishlist(wl);
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    loadStorefront();
    loadUserData();
  }, [loadStorefront, loadUserData]);

  const runSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!searchQuery.trim()) {
      setSearchResults(null);
      return;
    }
    try {
      const res = await api.search(searchQuery.trim());
      setSearchResults(res.results);
    } catch (err: any) {
      setError(err?.message || 'Search failed');
    }
  };

  const openAuthor = async (slug: string, workType = '') => {
    try {
      setAuthorWorkFilter(workType);
      setSelectedAuthor(await api.authorDetail(slug, workType || undefined));
    } catch (err: any) {
      setError(err?.message || 'Could not load author');
    }
  };

  const openWork = async (workId: number) => {
    try {
      const res = await api.workDetail(workId);
      setDetail(res);
      setReaderOpen(false);
      if (user) {
        const [prog, n] = await Promise.all([api.getProgress(workId), api.getNotes(workId)]);
        setReaderChapter(prog.chapter_number || 1);
        setNotes(n);
      } else {
        setReaderChapter(1);
        setNotes([]);
      }
    } catch (err: any) {
      setError(err?.message || 'Could not open work');
    }
  };

  const saveChapterProgress = async (workId: number, ch: number) => {
    setReaderChapter(ch);
    if (user) {
      await api.saveProgress(workId, ch, 0).catch(() => {});
    }
  };

  const handleAddNote = async (workId: number) => {
    if (!user) {
      setError('Sign in to sync highlights and notes across devices.');
      return;
    }
    if (!quoteInput.trim() || !noteInput.trim()) return;
    const created = await api.addNote(workId, readerChapter, quoteInput, noteInput);
    setNotes([created, ...notes]);
    setQuoteInput('');
    setNoteInput('');
  };

  const renderWorkCard = (w: Work) => (
    <div className="card" key={w.id}>
      <div className={`book-spine type-${w.work_type.toLowerCase()}`} />
      <div className="row-between">
        <span className={`badge type-${w.work_type.toLowerCase()}`}>{w.work_type}</span>
        {w.isUnseen && <span className="badge unseen">Unseen Manuscript</span>}
        <span className="price">{w.priceDisplay}</span>
      </div>
      <h3>{w.title}</h3>
      <div className="muted">
        {w.author_name} ({w.lifespan}) • {w.era_name}
      </div>
      <div className="muted">Scripture: {w.scripture_refs}</div>
      <div className="btn-row">
        <button className="btn" onClick={() => openWork(w.id)}>
          {w.inLibrary || w.isFree ? 'Read / Download' : 'Preview / Buy'}
        </button>
      </div>
    </div>
  );

  const renderGroupedWorks = (works: Work[]) => {
    const freeWorks = works.filter((w) => w.isFree);
    const paidWorks = works.filter((w) => !w.isFree);
    return (
      <>
        {freeWorks.length > 0 && (
          <div>
            <h3 className="group-title">Free Public-Domain Editions ({freeWorks.length})</h3>
            <div className="grid">{freeWorks.map(renderWorkCard)}</div>
          </div>
        )}
        {paidWorks.length > 0 && (
          <div>
            <h3 className="group-title">Paid Critical & Annotated Editions ({paidWorks.length})</h3>
            <div className="grid">{paidWorks.map(renderWorkCard)}</div>
          </div>
        )}
      </>
    );
  };

  return (
    <div>
      <header className="topbar">
        <h1>SCRIPTORIUM</h1>
        <p>Online Puritan & Patristic Digital Library & Bookstore • Synced Web & Mobile</p>
      </header>

      <nav className="navbar">
        <button className={`nav-btn ${tab === 'storefront' ? 'active' : ''}`} onClick={() => { setTab('storefront'); setSearchResults(null); }}>
          Storefront
        </button>
        <button className={`nav-btn ${tab === 'authors' ? 'active' : ''}`} onClick={() => { setTab('authors'); setSelectedAuthor(null); }}>
          Authors Index
        </button>
        <button className={`nav-btn ${tab === 'unseen' ? 'active' : ''}`} onClick={() => setTab('unseen')}>
          Unseen Works
        </button>
        <button className={`nav-btn ${tab === 'library' ? 'active' : ''}`} onClick={() => setTab('library')}>
          My Library ({library.length})
        </button>
        <button className={`nav-btn ${tab === 'cart' ? 'active' : ''}`} onClick={() => setTab('cart')}>
          Cart ({cart.items.length})
        </button>
        <button className={`nav-btn ${tab === 'account' ? 'active' : ''}`} onClick={() => setTab('account')}>
          {user ? user.full_name : 'Sign In'}
        </button>
        <button className="nav-btn" onClick={() => setDarkMode((d) => !d)}>
          {darkMode ? '☀ Light' : '☾ Dark'}
        </button>
      </nav>

      <main className="main">
        {banner && <div className="banner">{banner}</div>}
        {error && <div className="alert">{error}</div>}

        {tab === 'storefront' && (
          <>
            <form className="search-bar" onSubmit={runSearch}>
              <input
                className="input"
                placeholder='Search title, author, or Scripture (e.g. "Romans 8", "John Owen")...'
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <button className="btn" type="submit">Search</button>
              {searchResults && (
                <button className="btn secondary" type="button" onClick={() => { setSearchQuery(''); setSearchResults(null); }}>
                  Clear
                </button>
              )}
            </form>

            {searchResults ? (
              <section className="shelf">
                <div className="shelf-header">
                  <h2>Search Results ({searchResults.length})</h2>
                </div>
                {renderGroupedWorks(searchResults)}
              </section>
            ) : (
              shelves.map((shelf) => (
                <section className="shelf" key={shelf.id}>
                  <div className="shelf-header">
                    <h2>{shelf.title}</h2>
                    <p className="muted">{shelf.subtitle}</p>
                  </div>
                  {renderGroupedWorks(shelf.works)}
                </section>
              ))
            )}
          </>
        )}

        {tab === 'authors' && (
          selectedAuthor ? (
            <div>
              <button className="btn secondary" onClick={() => setSelectedAuthor(null)}>← All Authors</button>
              <div className="card" style={{ marginTop: 12, marginBottom: 18 }}>
                <h2>{selectedAuthor.author.name} ({selectedAuthor.author.lifespan})</h2>
                <p className="muted">{selectedAuthor.author.era_name} • {selectedAuthor.author.tradition}</p>
                <p style={{ marginTop: 8 }}>{selectedAuthor.author.biography}</p>
                <div className="btn-row" style={{ marginTop: 12 }}>
                  {['', 'Book', 'Sermon', 'Letter'].map((wt) => (
                    <button
                      key={wt || 'all'}
                      className={`nav-btn ${authorWorkFilter === wt ? 'active' : ''}`}
                      onClick={() => openAuthor(selectedAuthor.author.slug, wt)}
                    >
                      {wt ? `${wt}s` : 'All Works'}
                    </button>
                  ))}
                </div>
              </div>
              {renderGroupedWorks(selectedAuthor.works)}
            </div>
          ) : (
            <div className="grid">
              {authors.map((a) => (
                <div className="card" key={a.id}>
                  <div className="row-between">
                    <span className="badge">{a.era_name}</span>
                    <span className="muted">{a.work_count} works</span>
                  </div>
                  <h3>{a.name}</h3>
                  <div className="muted">{a.lifespan} • {a.tradition}</div>
                  <p style={{ fontSize: 13 }}>{a.biography}</p>
                  <button className="btn" onClick={() => openAuthor(a.slug)}>View Complete Works</button>
                </div>
              ))}
            </div>
          )
        )}

        {tab === 'unseen' && (
          <section className="shelf">
            <div className="shelf-header">
              <h2>Unseen & Newly Digitized Works</h2>
              <p className="muted">Rare Patristic scholia and Puritan Oxford lectures with manuscript provenance</p>
            </div>
            {renderGroupedWorks(shelves.find((s) => s.id === 'unseen')?.works || [])}
          </section>
        )}

        {tab === 'library' && (
          !user ? (
            <div className="card">
              <h3>Sign in for Online Library Sync</h3>
              <p className="muted">Your claimed PDF/EPUB editions, purchased critical volumes, highlights, and reading position sync across web and mobile.</p>
              <button className="btn" onClick={() => setTab('account')}>Go to Sign In</button>
            </div>
          ) : (
            <div className="grid">
              {library.length === 0 ? <p className="muted">Your library is empty. Claim a free book or check out from your cart.</p> : library.map(renderWorkCard)}
            </div>
          )
        )}

        {tab === 'cart' && (
          !user ? (
            <div className="card">
              <h3>Sign in to view Cart & Wishlist</h3>
              <button className="btn" onClick={() => setTab('account')}>Sign In</button>
            </div>
          ) : (
            <div className="grid">
              <div className="card">
                <h3>Shopping Cart ({cart.items.length}) — Total: {cart.totalDisplay}</h3>
                {cart.items.map((it) => (
                  <div className="row-between" key={it.id}>
                    <span>{it.title} ({it.priceDisplay})</span>
                    <button className="btn danger" onClick={() => api.removeFromCart(it.id).then(loadUserData)}>Remove</button>
                  </div>
                ))}
                {cart.items.length > 0 && (
                  <button
                    className="btn"
                    onClick={async () => {
                      await api.checkout();
                      await loadUserData();
                      await loadStorefront();
                      setBanner('Checkout complete! Works added to My Library.');
                      setTab('library');
                    }}
                  >
                    Complete Checkout ({cart.totalDisplay})
                  </button>
                )}
              </div>

              <div className="card">
                <h3>Wishlist ({wishlist.length})</h3>
                {wishlist.map((w) => (
                  <div className="row-between" key={w.id}>
                    <span>{w.title}</span>
                    <button className="btn secondary" onClick={() => openWork(w.id)}>Open</button>
                  </div>
                ))}
              </div>
            </div>
          )
        )}

        {tab === 'account' && (
          <div className="card" style={{ maxWidth: 460, margin: '0 auto' }}>
            {user ? (
              <>
                <h3>Signed in as {user.full_name}</h3>
                <p className="muted">{user.email}</p>
                <button className="btn danger" onClick={() => { setAuthToken(null); setUser(null); setLibrary([]); setCart({ items: [], totalDisplay: '$0.00' }); }}>
                  Sign Out
                </button>
              </>
            ) : (
              <>
                <h3>{isRegister ? 'Create Online Account' : 'Sign In (Synced Web + Mobile)'}</h3>
                <p className="muted">Demo account pre-filled: scholar@scriptorium.org / grace1517</p>
                {isRegister && (
                  <input className="input" placeholder="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
                )}
                <input className="input" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
                <input className="input" type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} />
                <div className="btn-row">
                  <button
                    className="btn"
                    onClick={async () => {
                      try {
                        setError(null);
                        const res = isRegister
                          ? await api.register(email, fullName || 'Scholar', password)
                          : await api.login(email, password);
                        setAuthToken(res.token);
                        await loadUserData();
                        await loadStorefront();
                        setBanner(`Welcome, ${res.user.full_name}!`);
                      } catch (err: any) {
                        setError(err?.message || 'Auth failed');
                      }
                    }}
                  >
                    {isRegister ? 'Register' : 'Sign In'}
                  </button>
                  <button className="btn secondary" onClick={() => setIsRegister((r) => !r)}>
                    {isRegister ? 'Have an account? Sign In' : 'New here? Register'}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </main>

      <footer className="site-footer"><img src="/black-ninja.svg" alt="" width={37} height={40} />&copy; 2026 MaskedOps. All rights reserved.</footer>

      {detail && (
        <div className="modal-backdrop" onClick={() => setDetail(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="row-between">
              <h2>{detail.work.title}</h2>
              <button className="btn secondary" onClick={() => setDetail(null)}>Close</button>
            </div>
            <p className="muted" style={{ marginTop: 4 }}>
              {detail.work.author_name} • {detail.work.edition_name} • {detail.work.priceDisplay}
            </p>
            <p style={{ marginTop: 10 }}>{detail.work.synopsis}</p>
            {detail.work.translator_notes && (
              <p className="muted" style={{ marginTop: 6 }}>
                <strong>Manuscript / Translator Note:</strong> {detail.work.translator_notes} ({detail.work.manuscript_source})
              </p>
            )}

            <div className="btn-row" style={{ marginTop: 14 }}>
              <button className="btn" onClick={() => setReaderOpen((o) => !o)}>
                {readerOpen ? 'Hide Online Reader' : detail.canReadFull ? 'Open Online Reader' : 'Read Sample Chapter'}
              </button>
              <a className="btn secondary" href={api.downloadUrl(detail.work.id, 'pdf')} download>
                Download PDF (Foxit / Adobe)
              </a>
              <a className="btn secondary" href={api.downloadUrl(detail.work.id, 'epub')} download>
                Download EPUB (Aquile / Lithium)
              </a>
              {user && !detail.work.inLibrary && detail.work.isFree && (
                <button className="btn" onClick={() => api.claimFree(detail.work.id).then(() => { loadUserData(); openWork(detail.work.id); })}>
                  + Save to My Library
                </button>
              )}
              {user && !detail.work.inLibrary && !detail.work.isFree && (
                <button className="btn" onClick={() => api.addToCart(detail.work.id).then(() => { loadUserData(); setBanner('Added to cart'); })}>
                  Add to Cart ({detail.work.priceDisplay})
                </button>
              )}
              {user && (
                <button className="btn secondary" onClick={() => api.addToWishlist(detail.work.id).then(() => { loadUserData(); setBanner('Saved to wishlist'); })}>
                  ♡ Wishlist
                </button>
              )}
            </div>

            {readerOpen && (
              <div style={{ marginTop: 16 }}>
                <div className="row-between" style={{ marginBottom: 10, flexWrap: 'wrap' }}>
                  <div className="btn-row">
                    {(['light', 'sepia', 'dark'] as const).map((t) => (
                      <button key={t} className={`nav-btn ${readerTheme === t ? 'active' : ''}`} onClick={() => setReaderTheme(t)}>
                        {t.toUpperCase()}
                      </button>
                    ))}
                  </div>
                  <div className="btn-row">
                    <button className="btn secondary" onClick={() => setFontSize((s) => Math.max(13, s - 2))}>A-</button>
                    <button className="btn secondary" onClick={() => setFontSize((s) => Math.min(24, s + 2))}>A+</button>
                  </div>
                </div>

                <div className="btn-row" style={{ marginBottom: 10 }}>
                  {detail.chapters.map((c) => (
                    <button
                      key={c.chapter_number}
                      className={`nav-btn ${readerChapter === c.chapter_number ? 'active' : ''}`}
                      onClick={() => saveChapterProgress(detail.work.id, c.chapter_number)}
                    >
                      Ch. {c.chapter_number}
                    </button>
                  ))}
                </div>

                {detail.chapters
                  .filter((c) => c.chapter_number === readerChapter)
                  .map((ch) => (
                    <div key={ch.id} className={`reader-${readerTheme}`} style={{ fontSize, lineHeight: 1.7 }}>
                      <h3>{ch.title}</h3>
                      {ch.scripture_anchor && (
                        <p style={{ fontSize: 13, fontStyle: 'italic', opacity: 0.8, marginBottom: 10 }}>
                          Scripture Anchor: {ch.scripture_anchor}
                        </p>
                      )}
                      {ch.content.split('\n\n').map((p, idx) => (
                        <p key={idx} style={{ marginBottom: 12 }}>{p}</p>
                      ))}
                    </div>
                  ))}

                <div style={{ marginTop: 14 }}>
                  <h4>Cloud-Synced Highlights & Margin Notes ({notes.length})</h4>
                  <input className="input" placeholder="Quoted passage..." value={quoteInput} onChange={(e) => setQuoteInput(e.target.value)} style={{ marginTop: 6 }} />
                  <input className="input" placeholder="Your study note..." value={noteInput} onChange={(e) => setNoteInput(e.target.value)} style={{ marginTop: 6 }} />
                  <button className="btn" style={{ marginTop: 8 }} onClick={() => handleAddNote(detail.work.id)}>
                    Save Synced Note
                  </button>
                  {notes.map((n) => (
                    <div key={n.id} className="card" style={{ marginTop: 8 }}>
                      <div className="muted">Ch. {n.chapter_number} • "{n.highlight_quote}"</div>
                      <p style={{ fontSize: 13 }}>{n.note_text}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
