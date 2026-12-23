import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Linking,
  Modal,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { StartingGuide, showStartingGuide } from './src/components/StartingGuide';
import { api, getApiBaseUrl, setApiBaseUrl, setAuthToken } from './src/api';
import { Author, Shelf, StudyNote, User, Work, WorkDetailResponse } from './src/types';

type Tab = 'storefront' | 'authors' | 'library' | 'account';
type ReaderTheme = 'light' | 'sepia' | 'dark';

export default function App() {
  const [tab, setTab] = useState<Tab>('storefront');
  const [user, setUser] = useState<User | null>(null);
  const [shelves, setShelves] = useState<Shelf[]>([]);
  const [authors, setAuthors] = useState<Author[]>([]);
  const [selectedAuthor, setSelectedAuthor] = useState<{ author: Author; works: Work[] } | null>(null);
  const [authorTypeFilter, setAuthorTypeFilter] = useState('');
  const [library, setLibrary] = useState<Work[]>([]);
  const [cart, setCart] = useState<{ items: Work[]; totalDisplay: string }>({ items: [], totalDisplay: '$0.00' });
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Work[] | null>(null);

  const [detail, setDetail] = useState<WorkDetailResponse | null>(null);
  const [readerOpen, setReaderOpen] = useState(false);
  const [chapterNum, setChapterNum] = useState(1);
  const [readerTheme, setReaderTheme] = useState<ReaderTheme>('sepia');
  const [fontSize, setFontSize] = useState(16);
  const [notes, setNotes] = useState<StudyNote[]>([]);
  const [quote, setQuote] = useState('');
  const [noteText, setNoteText] = useState('');

  const [apiUrl, setApiUrl] = useState(getApiBaseUrl());
  const [email, setEmail] = useState('scholar@scriptorium.org');
  const [password, setPassword] = useState('grace1517');

  const loadData = useCallback(async () => {
    try {
      const [sf, au] = await Promise.all([api.storefront(), api.authors()]);
      setShelves(sf.shelves);
      setAuthors(au);
      if (user) {
        const [lib, c] = await Promise.all([api.library(), api.cart()]);
        setLibrary(lib);
        setCart(c);
      }
    } catch (e: any) {
      Alert.alert('Connection', e?.message || 'Unable to connect to Scriptorium API.');
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openWork = async (id: number) => {
    const res = await api.workDetail(id);
    setDetail(res);
    setReaderOpen(false);
    if (user) {
      const [p, n] = await Promise.all([api.getProgress(id), api.getNotes(id)]);
      setChapterNum(p.chapter_number || 1);
      setNotes(n);
    } else {
      setChapterNum(1);
      setNotes([]);
    }
  };

  const openExternalReader = async (workId: number, format: 'pdf' | 'epub', readerName: string) => {
    const url = api.downloadUrl(workId, format);
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('External Reader', `Download ${format.toUpperCase()} from ${url} and open with ${readerName}.`);
    }
  };

  const renderWorkCard = (w: Work) => (
    <TouchableOpacity key={w.id} style={styles.card} onPress={() => openWork(w.id)}>
      <View style={[styles.spine, typeGradient(w.work_type)]} />
      <View style={styles.rowBetween}>
        <Text style={styles.badge}>{w.work_type}{w.isUnseen ? ' • Unseen' : ''}</Text>
        <Text style={styles.price}>{w.priceDisplay}</Text>
      </View>
      <Text style={styles.workTitle}>{w.title}</Text>
      <Text style={styles.muted}>{w.author_name} ({w.lifespan})</Text>
      <Text style={styles.muted}>Scripture: {w.scripture_refs}</Text>
    </TouchableOpacity>
  );

  const renderGroupedWorks = (works: Work[]) => {
    const freeWorks = works.filter((w) => w.isFree);
    const paidWorks = works.filter((w) => !w.isFree);
    return (
      <View style={{ gap: 10 }}>
        {freeWorks.length > 0 && (
          <View style={{ gap: 8 }}>
            <Text style={styles.groupHeader}>Free Public-Domain Editions ({freeWorks.length})</Text>
            {freeWorks.map(renderWorkCard)}
          </View>
        )}
        {paidWorks.length > 0 && (
          <View style={{ gap: 8 }}>
            <Text style={styles.groupHeader}>Paid Critical & Annotated Editions ({paidWorks.length})</Text>
            {paidWorks.map(renderWorkCard)}
          </View>
        )}
      </View>
    );
  };

  const readerColors =
    readerTheme === 'light'
      ? { bg: '#FFFFFF', fg: '#1C1917' }
      : readerTheme === 'sepia'
      ? { bg: '#F4ECD8', fg: '#3B2F23' }
      : { bg: '#1A120E', fg: '#FAF3E8' };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <Text style={styles.brand}>SCRIPTORIUM</Text>
        <Text style={styles.sub}>Puritan & Patristic Library • Online Synced</Text>
      </View>

      <ScrollView style={styles.body} contentContainerStyle={{ padding: 14, gap: 14 }}>
        {tab === 'storefront' && (
          <>
            <View style={styles.searchRow}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder='Search "Romans 8", "Owen"...'
                placeholderTextColor="#94A3B8"
                value={query}
                onChangeText={setQuery}
              />
              <TouchableOpacity
                style={styles.btn}
                onPress={async () => {
                  if (!query.trim()) { setSearchResults(null); return; }
                  const r = await api.search(query.trim());
                  setSearchResults(r.results);
                }}
              >
                <Text style={styles.btnText}>Search</Text>
              </TouchableOpacity>
            </View>

            {searchResults ? (
              <View style={{ gap: 10 }}>
                <Text style={styles.sectionTitle}>Results ({searchResults.length})</Text>
                {renderGroupedWorks(searchResults)}
              </View>
            ) : (
              shelves.map((s) => (
                <View key={s.id} style={{ gap: 8 }}>
                  <Text style={styles.sectionTitle}>{s.title}</Text>
                  <Text style={styles.muted}>{s.subtitle}</Text>
                  {renderGroupedWorks(s.works)}
                </View>
              ))
            )}
          </>
        )}

        {tab === 'authors' && (
          selectedAuthor ? (
            <View style={{ gap: 10 }}>
              <TouchableOpacity style={styles.btnSecondary} onPress={() => setSelectedAuthor(null)}>
                <Text style={styles.btnSecondaryText}>← All Authors</Text>
              </TouchableOpacity>
              <View style={styles.card}>
                <Text style={styles.workTitle}>{selectedAuthor.author.name}</Text>
                <Text style={styles.muted}>{selectedAuthor.author.lifespan} • {selectedAuthor.author.tradition}</Text>
                <Text style={styles.bodyText}>{selectedAuthor.author.biography}</Text>
                <View style={styles.row}>
                  {['', 'Book', 'Sermon', 'Letter'].map((wt) => (
                    <TouchableOpacity
                      key={wt || 'all'}
                      style={[styles.pill, authorTypeFilter === wt && styles.pillActive]}
                      onPress={async () => {
                        setAuthorTypeFilter(wt);
                        setSelectedAuthor(await api.authorDetail(selectedAuthor.author.slug, wt || undefined));
                      }}
                    >
                      <Text style={[styles.pillText, authorTypeFilter === wt && styles.pillTextActive]}>{wt ? `${wt}s` : 'All'}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
              {renderGroupedWorks(selectedAuthor.works)}
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              {authors.map((a) => (
                <TouchableOpacity
                  key={a.id}
                  style={styles.card}
                  onPress={async () => {
                    setAuthorTypeFilter('');
                    setSelectedAuthor(await api.authorDetail(a.slug));
                  }}
                >
                  <Text style={styles.workTitle}>{a.name}</Text>
                  <Text style={styles.muted}>{a.lifespan} • {a.era_name} • {a.work_count} works</Text>
                  <Text style={styles.bodyText}>{a.biography}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )
        )}

        {tab === 'library' && (
          <View style={{ gap: 10 }}>
            {!user ? (
              <View style={styles.card}>
                <Text style={styles.workTitle}>Sign In for Cloud Sync</Text>
                <Text style={styles.muted}>Sign in on the Account tab to sync your library, reading position, and highlights with the Web app.</Text>
              </View>
            ) : (
              <>
                <Text style={styles.sectionTitle}>My Library ({library.length})</Text>
                {library.map(renderWorkCard)}
                {cart.items.length > 0 && (
                  <View style={styles.card}>
                    <Text style={styles.workTitle}>Cart ({cart.items.length}) — {cart.totalDisplay}</Text>
                    <TouchableOpacity
                      style={styles.btn}
                      onPress={async () => {
                        await api.checkout();
                        await loadData();
                        Alert.alert('Checked Out', 'Added to My Library!');
                      }}
                    >
                      <Text style={styles.btnText}>Complete Checkout</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </>
            )}
          </View>
        )}

        {tab === 'account' && (
          <View style={{ gap: 12 }}>
            <View style={styles.card}>
              <Text style={styles.workTitle}>Online API Server</Text>
              <TextInput style={styles.input} value={apiUrl} onChangeText={setApiUrl} autoCapitalize="none" />
              <TouchableOpacity
                style={styles.btnSecondary}
                onPress={() => {
                  setApiBaseUrl(apiUrl.trim());
                  loadData();
                  Alert.alert('Saved', `API set to ${getApiBaseUrl()}`);
                }}
              >
                <Text style={styles.btnSecondaryText}>Save & Reconnect</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.card}>
              {user ? (
                <>
                  <Text style={styles.workTitle}>{user.full_name}</Text>
                  <Text style={styles.muted}>{user.email}</Text>
                  <TouchableOpacity style={[styles.btn, { marginVertical: 8 }]} onPress={showStartingGuide} accessibilityRole="button">
                    <Text style={styles.btnText}>Starting guide</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.btn, { backgroundColor: '#DC2626', backgroundImage: 'none' }]}
                    onPress={() => { setAuthToken(null); setUser(null); setLibrary([]); }}
                  >
                    <Text style={[styles.btnText, { color: '#FFFFFF' }]}>Sign Out</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <Text style={styles.workTitle}>Sign In (Demo: scholar@scriptorium.org)</Text>
                  <TextInput style={styles.input} value={email} onChangeText={setEmail} autoCapitalize="none" />
                  <TextInput style={styles.input} value={password} onChangeText={setPassword} secureTextEntry />
                  <TouchableOpacity
                    style={styles.btn}
                    onPress={async () => {
                      const res = await api.login(email.trim(), password);
                      setAuthToken(res.token);
                      setUser(res.user);
                      Alert.alert('Signed In', `Welcome, ${res.user.full_name}!`);
                    }}
                  >
                    <Text style={styles.btnText}>Sign In</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          </View>
        )}
        <View style={{ alignItems: 'center', gap: 6 }}>
          <Image source={require('./assets/black-ninja.png')} style={{ width: 37, height: 40 }} accessible={false} />
          <Text style={styles.muted}>© 2026 Masked Group. All rights reserved.</Text>
        </View>
      </ScrollView>

      <Modal visible={!!detail} animationType="slide" onRequestClose={() => setDetail(null)}>
        <SafeAreaView style={styles.safe}>
          <ScrollView style={{ padding: 16 }} contentContainerStyle={{ gap: 12 }}>
            {detail && (
              <>
                <TouchableOpacity style={styles.btnSecondary} onPress={() => setDetail(null)}>
                  <Text style={styles.btnSecondaryText}>← Back</Text>
                </TouchableOpacity>
                <Text style={styles.sectionTitle}>{detail.work.title}</Text>
                <Text style={styles.muted}>{detail.work.author_name} • {detail.work.edition_name} • {detail.work.priceDisplay}</Text>
                <Text style={styles.bodyText}>{detail.work.synopsis}</Text>

                <View style={styles.row}>
                  <TouchableOpacity style={styles.btn} onPress={() => setReaderOpen((o) => !o)}>
                    <Text style={styles.btnText}>{readerOpen ? 'Hide Reader' : 'Read Online'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.btnSecondary} onPress={() => openExternalReader(detail.work.id, 'pdf', 'Foxit / Adobe')}>
                    <Text style={styles.btnSecondaryText}>Open PDF (Foxit/Adobe)</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.btnSecondary} onPress={() => openExternalReader(detail.work.id, 'epub', 'Aquile / Lithium')}>
                    <Text style={styles.btnSecondaryText}>Open EPUB (Aquile/Lithium)</Text>
                  </TouchableOpacity>
                </View>

                {user && !detail.work.inLibrary && (
                  <TouchableOpacity
                    style={styles.btn}
                    onPress={async () => {
                      if (detail.work.isFree) await api.claimFree(detail.work.id);
                      else await api.addToCart(detail.work.id);
                      await loadData();
                      await openWork(detail.work.id);
                    }}
                  >
                    <Text style={styles.btnText}>{detail.work.isFree ? '+ Save to My Library' : `Add to Cart (${detail.work.priceDisplay})`}</Text>
                  </TouchableOpacity>
                )}

                {readerOpen && (
                  <View style={{ gap: 10 }}>
                    <View style={styles.row}>
                      {(['light', 'sepia', 'dark'] as const).map((t) => (
                        <TouchableOpacity key={t} style={[styles.pill, readerTheme === t && styles.pillActive]} onPress={() => setReaderTheme(t)}>
                          <Text style={[styles.pillText, readerTheme === t && styles.pillTextActive]}>{t.toUpperCase()}</Text>
                        </TouchableOpacity>
                      ))}
                      <TouchableOpacity style={styles.pill} onPress={() => setFontSize((s) => Math.max(13, s - 2))}>
                        <Text style={styles.pillText}>A-</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.pill} onPress={() => setFontSize((s) => Math.min(22, s + 2))}>
                        <Text style={styles.pillText}>A+</Text>
                      </TouchableOpacity>
                    </View>

                    {detail.chapters.map((c) => (
                      <TouchableOpacity
                        key={c.chapter_number}
                        style={[styles.pill, chapterNum === c.chapter_number && styles.pillActive]}
                        onPress={() => {
                          setChapterNum(c.chapter_number);
                          if (user) api.saveProgress(detail.work.id, c.chapter_number).catch(() => {});
                        }}
                      >
                        <Text style={[styles.pillText, chapterNum === c.chapter_number && styles.pillTextActive]}>Ch. {c.chapter_number}: {c.title}</Text>
                      </TouchableOpacity>
                    ))}

                    {detail.chapters.filter((c) => c.chapter_number === chapterNum).map((c) => (
                      <View key={c.id} style={{ backgroundColor: readerColors.bg, padding: 16, borderRadius: 10 }}>
                        <Text style={{ color: readerColors.fg, fontSize: fontSize + 2, fontWeight: '800', marginBottom: 8 }}>{c.title}</Text>
                        <Text style={{ color: readerColors.fg, fontSize, lineHeight: fontSize * 1.55 }}>{c.content}</Text>
                      </View>
                    ))}

                    {user && (
                      <View style={styles.card}>
                        <Text style={styles.workTitle}>Synced Study Notes ({notes.length})</Text>
                        <TextInput style={styles.input} placeholder="Quoted passage..." placeholderTextColor="#94A3B8" value={quote} onChangeText={setQuote} />
                        <TextInput style={styles.input} placeholder="Margin note..." placeholderTextColor="#94A3B8" value={noteText} onChangeText={setNoteText} />
                        <TouchableOpacity
                          style={styles.btn}
                          onPress={async () => {
                            if (!quote.trim() || !noteText.trim()) return;
                            const created = await api.addNote(detail.work.id, chapterNum, quote, noteText);
                            setNotes([created, ...notes]);
                            setQuote('');
                            setNoteText('');
                          }}
                        >
                          <Text style={styles.btnText}>Save Synced Note</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                )}
              </>
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      <StartingGuide id={user ? `scriptorium:${user.id}` : null} accent="#E3BD78" onAccent="#1A120E" steps={[
        { title: `Welcome, ${user?.full_name ?? ''}`, body: 'Scriptorium is a reading room for the Church Fathers and the Puritans. Your library and reading place now travel with your account.' },
        { title: 'Storefront', body: 'Browse every work. The first part of each is free to read.' },
        { title: 'Authors', body: 'From the early Church to the Puritans: each writer and everything they wrote.' },
        { title: 'Library', body: 'The works you own or have started, with your place kept.' },
        { title: 'Account', body: 'Sign out here, or open this guide again.' },
      ]} />
      <View style={styles.tabBar}>
        {(['storefront', 'authors', 'library', 'account'] as const).map((t) => (
          <TouchableOpacity key={t} style={[styles.tabItem, tab === t && styles.tabActive]} onPress={() => setTab(t)}>
            <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>{t.toUpperCase()}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaView>
  );
}

// Three gradients, matching the website. Each moves through shades of one colour and is never mixed with the others.
// The solid colour underneath shows on any device that cannot draw the gradient.
const gradients = {
  oxblood: { backgroundColor: '#5E1420', backgroundImage: 'linear-gradient(135deg, #2B070D 0%, #5E1420 52%, #93283A 100%)' },
  gold: { backgroundColor: '#E3BD78', backgroundImage: 'linear-gradient(135deg, #FBECCB 0%, #E3BD78 55%, #C4943F 100%)' },
  verdigris: { backgroundColor: '#17564B', backgroundImage: 'linear-gradient(135deg, #0A2B26 0%, #17564B 52%, #2E8573 100%)' },
};
const typeGradient = (type: string) =>
  type === 'Sermon' ? gradients.oxblood : type === 'Letter' ? gradients.gold : gradients.verdigris;

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#1A120E' },
  header: { ...gradients.oxblood, padding: 14, borderBottomWidth: 1, borderBottomColor: '#DFBE8F', alignItems: 'center' },
  brand: { color: '#F7E7CE', fontSize: 20, fontWeight: '900', letterSpacing: 3 },
  sub: { color: '#F0D9C4', fontSize: 11, marginTop: 2 },
  body: { flex: 1, backgroundColor: '#1A120E' },
  sectionTitle: { color: '#F7E7CE', fontSize: 18, fontWeight: '800' },
  groupHeader: { color: '#E6C9A2', fontSize: 14, fontWeight: '800', marginTop: 6, marginBottom: 2 },
  card: { backgroundColor: '#261B15', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: '#3E2D23', gap: 6 },
  spine: { height: 6, borderRadius: 4, marginBottom: 4 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  searchRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  badge: { color: '#F7E7CE', fontSize: 11, fontWeight: '800' },
  price: { color: '#E6C9A2', fontWeight: '800', fontSize: 13 },
  workTitle: { color: '#FAF3E8', fontSize: 16, fontWeight: '700' },
  muted: { color: '#D1BFA9', fontSize: 12 },
  bodyText: { color: '#EFE4D4', fontSize: 13, lineHeight: 19 },
  input: { backgroundColor: '#1A120E', borderWidth: 1, borderColor: '#3E2D23', borderRadius: 8, padding: 10, color: '#FAF3E8' },
  btn: { ...gradients.gold, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 8, alignItems: 'center' },
  btnText: { color: '#1A120E', fontWeight: '800', fontSize: 12 },
  btnSecondary: { backgroundColor: '#261B15', borderWidth: 1, borderColor: '#3E2D23', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 8, alignItems: 'center' },
  btnSecondaryText: { color: '#F7E7CE', fontWeight: '700', fontSize: 12 },
  pill: { backgroundColor: '#1A120E', borderWidth: 1, borderColor: '#3E2D23', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  pillActive: { ...gradients.gold, borderColor: '#E3BD78' },
  pillTextActive: { color: '#1A120E' },
  pillText: { color: '#FAF3E8', fontSize: 11, fontWeight: '700' },
  tabBar: { flexDirection: 'row', backgroundColor: '#261B15', borderTopWidth: 1, borderColor: '#3E2D23' },
  tabItem: { flex: 1, paddingVertical: 12, alignItems: 'center' },
  tabActive: { borderTopWidth: 3, borderTopColor: '#F7E7CE' },
  tabText: { color: '#A6907A', fontSize: 11, fontWeight: '800' },
  tabTextActive: { color: '#F7E7CE' },
});
