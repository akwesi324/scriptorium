import { Author, Chapter, Era, Shelf, StudyNote, User, Work, WorkDetailResponse } from './types';

// Hosted, the API shares the site's address. In development it is a separate server.
let baseUrl = import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? 'http://localhost:8090' : '');
let token: string | null = localStorage.getItem('scriptorium_token');

export function getApiBaseUrl() {
  return baseUrl;
}
export function setApiBaseUrl(url: string) {
  baseUrl = url.replace(/\/+$/, '');
}
export function getAuthToken() {
  return token;
}
export function setAuthToken(t: string | null) {
  token = t;
  if (t) localStorage.setItem('scriptorium_token', t);
  else localStorage.removeItem('scriptorium_token');
}

async function req<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, { ...init, headers });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(data?.detail || `HTTP ${res.status}`);
  return data as T;
}

export const api = {
  register: (email: string, full_name: string, password: string) =>
    req<{ token: string; user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, full_name, password }),
    }),
  login: (email: string, password: string) =>
    req<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  me: () => req<User>('/api/auth/me'),

  config: () => req<{ accounts: boolean }>('/api/config'),
  works: () => req<Work[]>('/api/works'),
  storefront: () => req<{ shelves: Shelf[] }>('/api/storefront'),
  eras: () => req<Era[]>('/api/eras'),
  authors: (era?: string) => req<Author[]>(`/api/authors${era ? `?era=${encodeURIComponent(era)}` : ''}`),
  authorDetail: (slug: string, workType?: string) =>
    req<{ author: Author; works: Work[] }>(
      `/api/authors/${encodeURIComponent(slug)}${workType ? `?work_type=${encodeURIComponent(workType)}` : ''}`
    ),
  /** Contents without the text; each chapter is fetched as it is opened. */
  workDetail: (id: number) => req<WorkDetailResponse>(`/api/works/${id}?text=false`),
  chapter: (id: number, n: number) => req<Chapter>(`/api/works/${id}/chapters/${n}`),
  search: (q: string) => req<{ query: string; total: number; results: Work[] }>(`/api/search?q=${encodeURIComponent(q)}`),
  /** Fetched rather than linked, so a signed-in reader's purchase is recognised. */
  download: async (id: number, slug: string, format: 'pdf' | 'epub') => {
    const res = await fetch(`${baseUrl}/api/works/${id}/download?format=${format}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!res.ok) throw new Error('The download did not start. Please try again.');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(await res.blob());
    a.download = `${slug}.${format}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  },

  library: () => req<Work[]>('/api/library'),
  claimFree: (id: number) => req(`/api/library/${id}/claim`, { method: 'POST' }),
  cart: () => req<{ items: Work[]; totalCents: number; totalDisplay: string }>('/api/cart'),
  addToCart: (id: number) => req(`/api/cart/${id}`, { method: 'POST' }),
  removeFromCart: (id: number) => req(`/api/cart/${id}`, { method: 'DELETE' }),
  checkout: () => req<{ checkedOutCount: number; message: string }>('/api/checkout', { method: 'POST' }),
  wishlist: () => req<Work[]>('/api/wishlist'),
  addToWishlist: (id: number) => req(`/api/wishlist/${id}`, { method: 'POST' }),

  getProgress: (id: number) => req<{ chapter_number: number; scroll_pct: number; updated_at: string | null }>(`/api/reader/${id}/progress`),
  saveProgress: (id: number, chapter_number: number, scroll_pct = 0) =>
    req(`/api/reader/${id}/progress`, {
      method: 'PUT',
      body: JSON.stringify({ chapter_number, scroll_pct }),
    }),
  getNotes: (id: number) => req<StudyNote[]>(`/api/reader/${id}/notes`),
  addNote: (id: number, chapter_number: number, highlight_quote: string, note_text: string) =>
    req<StudyNote>(`/api/reader/${id}/notes`, {
      method: 'POST',
      body: JSON.stringify({ chapter_number, highlight_quote, note_text }),
    }),
  deleteNote: (workId: number, noteId: number) =>
    req(`/api/reader/${workId}/notes/${noteId}`, { method: 'DELETE' }),
};
