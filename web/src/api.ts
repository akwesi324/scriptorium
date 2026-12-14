import { Author, Era, Shelf, StudyNote, User, Work, WorkDetailResponse } from './types';

let baseUrl = 'http://localhost:8090';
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

  storefront: () => req<{ shelves: Shelf[] }>('/api/storefront'),
  eras: () => req<Era[]>('/api/eras'),
  authors: (era?: string) => req<Author[]>(`/api/authors${era ? `?era=${encodeURIComponent(era)}` : ''}`),
  authorDetail: (slug: string, workType?: string) =>
    req<{ author: Author; works: Work[] }>(
      `/api/authors/${encodeURIComponent(slug)}${workType ? `?work_type=${encodeURIComponent(workType)}` : ''}`
    ),
  workDetail: (id: number) => req<WorkDetailResponse>(`/api/works/${id}`),
  search: (q: string) => req<{ query: string; total: number; results: Work[] }>(`/api/search?q=${encodeURIComponent(q)}`),
  downloadUrl: (id: number, format: 'pdf' | 'epub') => `${baseUrl}/api/works/${id}/download?format=${format}`,

  library: () => req<Work[]>('/api/library'),
  claimFree: (id: number) => req(`/api/library/${id}/claim`, { method: 'POST' }),
  cart: () => req<{ items: Work[]; totalCents: number; totalDisplay: string }>('/api/cart'),
  addToCart: (id: number) => req(`/api/cart/${id}`, { method: 'POST' }),
  removeFromCart: (id: number) => req(`/api/cart/${id}`, { method: 'DELETE' }),
  checkout: () => req<{ checkedOutCount: number; message: string }>('/api/checkout', { method: 'POST' }),
  wishlist: () => req<Work[]>('/api/wishlist'),
  addToWishlist: (id: number) => req(`/api/wishlist/${id}`, { method: 'POST' }),

  getProgress: (id: number) => req<{ chapter_number: number; scroll_pct: number }>(`/api/reader/${id}/progress`),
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
