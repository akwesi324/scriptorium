export interface Era {
  id: number;
  slug: string;
  name: string;
  period: string;
  description: string;
}

export interface Author {
  id: number;
  slug: string;
  name: string;
  lifespan: string;
  era_id: number;
  era_name: string;
  era_slug: string;
  tradition: string;
  biography: string;
  initials: string;
  work_count?: number;
}

export interface Work {
  id: number;
  slug: string;
  title: string;
  author_id: number;
  author_name: string;
  author_slug: string;
  lifespan: string;
  era_id: number;
  era_name: string;
  era_slug: string;
  work_type: 'Book' | 'Sermon' | 'Letter' | 'Manuscript' | 'Novel';
  scripture_refs: string;
  topics: string;
  synopsis: string;
  edition_name: string;
  isFree: boolean;
  priceCents: number;
  priceDisplay: string;
  isFeatured: boolean;
  isUnseen: boolean;
  inLibrary: boolean;
  translator_notes: string | null;
  manuscript_source: string | null;
  content_note?: string | null;
  published_year: string;
  cover_accent: string;
  formats: string[];
}

export interface Shelf {
  id: string;
  title: string;
  subtitle: string;
  works: Work[];
}

export interface Chapter {
  id: number;
  chapter_number: number;
  title: string;
  scripture_anchor: string | null;
  content: string;
}

export interface WorkDetailResponse {
  work: Work;
  canReadFull: boolean;
  toc: { chapter_number: number; title: string; scripture_anchor: string | null }[];
  chapters: Chapter[];
}

export interface StudyNote {
  id: number;
  chapter_number: number;
  highlight_quote: string;
  note_text: string;
  created_at: string;
}

export interface User {
  id: number;
  email: string;
  full_name: string;
}
