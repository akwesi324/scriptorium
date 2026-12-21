import { api } from './api';
import { StudyNote, User } from './types';

/**
 * What a reader keeps: saved works, their place in each, and notes.
 * Signed in, it lives in their account. Otherwise it lives in this browser, so nobody needs an
 * account just to read, and nothing personal is sent anywhere.
 */
interface Local {
  saved: number[];
  place: Record<number, { chapter: number; at: number }>;
  notes: Record<number, StudyNote[]>;
}

const KEY = 'scriptorium_shelf';

function read(): Local {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { saved: v.saved || [], place: v.place || {}, notes: v.notes || {} };
  } catch {
    return { saved: [], place: {}, notes: {} };
  }
}

function write(change: (l: Local) => void) {
  const l = read();
  change(l);
  try {
    localStorage.setItem(KEY, JSON.stringify(l));
  } catch {
    throw new Error('This browser is not allowing Scriptorium to save. Check its privacy settings.');
  }
}

export const shelf = {
  saved: () => read().saved,
  toggle(id: number): boolean {
    const adding = !read().saved.includes(id);
    write((l) => { l.saved = adding ? [id, ...l.saved] : l.saved.filter((x) => x !== id); });
    return adding;
  },

  /** The work opened most recently in this browser, for "Continue reading". */
  latest(): { id: number; chapter: number } | null {
    const all = Object.entries(read().place).sort((a, b) => b[1].at - a[1].at);
    return all.length ? { id: Number(all[0][0]), chapter: all[0][1].chapter } : null;
  },
  localPlace: (id: number): number | null => read().place[id]?.chapter ?? null,
  async place(user: User | null, id: number): Promise<number | null> {
    const local = read().place[id]?.chapter ?? null;
    if (!user) return local;
    const p = await api.getProgress(id).catch(() => null);
    return p && p.updated_at ? p.chapter_number : local;
  },
  setPlace(user: User | null, id: number, chapter: number) {
    try {
      write((l) => { l.place[id] = { chapter, at: Date.now() }; });
    } catch {
      // Losing the bookmark must not interrupt reading.
    }
    if (user) api.saveProgress(id, chapter).catch(() => {});
  },

  notes: (user: User | null, id: number): Promise<StudyNote[]> =>
    user ? api.getNotes(id) : Promise.resolve(read().notes[id] || []),
  async addNote(user: User | null, id: number, chapter: number, quote: string, text: string): Promise<StudyNote> {
    if (user) return api.addNote(id, chapter, quote, text);
    const note = { id: Date.now(), chapter_number: chapter, highlight_quote: quote, note_text: text, created_at: new Date().toISOString() };
    write((l) => { l.notes[id] = [note, ...(l.notes[id] || [])]; });
    return note;
  },
  async deleteNote(user: User | null, id: number, noteId: number) {
    if (user) await api.deleteNote(id, noteId);
    else write((l) => { l.notes[id] = (l.notes[id] || []).filter((n) => n.id !== noteId); });
  },
};
