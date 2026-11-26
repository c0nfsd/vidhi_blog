import { getCollection, getEntry, type CollectionEntry } from 'astro:content';
import { PARTS } from './options';

export type Post = CollectionEntry<'posts'>;

export interface Chapter {
  post: Post;
  slug: string;
  number: number;
  /** Printed page number of the chapter's left page in the book. */
  page: number;
  citation: string;
  readingMinutes: number;
  words: number;
  firstLine: string;
  /** Opening of the text for the chapter's right-hand page in the book. */
  excerpt: string[];
  image?: string;
  isNew: boolean;
}

export async function getSettings() {
  const entry = await getEntry('site', 'settings');
  if (!entry) throw new Error('Missing src/content/site/settings.yaml');
  return entry.data;
}

const stripMd = (s: string) =>
  s
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_#>`\\]/g, '')
    .trim();

const isTranscriptLabel = (l: string) => /^transcription of the image/i.test(l);

/** First lines (poems) or first sentences (prose) — what shows on the book's right-hand page. */
function makeExcerpt(body: string, type: string): string[] {
  const lines = body.split('\n').map((l) => stripMd(l));
  const out: string[] = [];
  if (type === 'poem') {
    // Keep stanza gaps as empty strings; stop after ~13 lines.
    for (const l of lines) {
      if (isTranscriptLabel(l)) continue;
      if (!l) {
        if (out.length && out.at(-1) !== '') out.push('');
      } else out.push(l);
      if (out.filter(Boolean).length >= 13) break;
    }
    while (out.at(-1) === '') out.pop();
    return out;
  }
  let chars = 0;
  for (const l of lines.filter((l) => l && !isTranscriptLabel(l))) {
    const room = 950 - chars;
    if (room <= 40) break;
    out.push(l.length > room ? l.slice(0, room).replace(/\s+\S*$/, '') + '…' : l);
    chars += l.length;
  }
  return out;
}

/* ------------------------------------------------------------------
 * Book layout
 *
 *   0  cover (hard)            → shown alone on the right
 *   1  endpaper     2  title page
 *   3  dedication   4  preface
 *   5… contents (padded to an even number of pages)
 *   S… chapters, one spread each: left = S + 2i, right = S + 2i + 1
 *   then colophon · endpaper · back cover (hard, alone on the left)
 *
 * Printed page number = page index, so the Contents and the book always agree.
 * ------------------------------------------------------------------ */

export const CONTENTS_LINES_PER_PAGE = 15;
/** The first Contents page also carries the heading, so it holds fewer lines. */
const CONTENTS_FIRST_PAGE_LINES = 11;
const CONTENTS_START = 5;

export type ContentsEntry =
  | { kind: 'part'; numeral: string; label: string }
  | { kind: 'front'; label: string; page: number }
  | { kind: 'chapter'; chapter: Chapter };

export type BookPage =
  | { kind: 'cover' | 'endpaper' | 'title' | 'dedication' | 'preface' | 'colophon' | 'back' | 'blank' }
  | { kind: 'contents'; entries: ContentsEntry[]; first: boolean }
  | { kind: 'chapter-left' | 'chapter-right'; chapter: Chapter };

type Draft = Omit<Chapter, 'page'>;

/** Paginate the contents. Part headings take two lines and are never left alone at a page bottom. */
function paginateContents(byPart: { numeral: string; label: string; chapters: Draft[] }[]) {
  const pages: (ContentsEntry | { kind: 'chapter'; draft: Draft })[][] = [[]];
  let used = 0;
  const cap = () => (pages.length === 1 ? CONTENTS_FIRST_PAGE_LINES : CONTENTS_LINES_PER_PAGE);
  const push = (e: any, cost: number) => {
    if (used + cost > cap()) {
      pages.push([]);
      used = 0;
    }
    pages.at(-1)!.push(e);
    used += cost;
  };
  push({ kind: 'front', label: 'Preface', page: 4 }, 1);
  for (const part of byPart) {
    if (used + 3 > cap()) {
      pages.push([]);
      used = 0;
    }
    push({ kind: 'part', numeral: part.numeral, label: part.label }, 2);
    for (const draft of part.chapters) push({ kind: 'chapter', draft }, 1);
  }
  return pages;
}

let cache: Promise<{ chapters: Chapter[]; pages: BookPage[] }> | null = null;

export function getBook() {
  // Content is static per build; in dev, recompute each time so edits show up.
  if (!cache || import.meta.env.DEV) cache = buildBook();
  return cache;
}

async function buildBook() {
  const { citationPrefix } = await getSettings();
  const posts = (await getCollection('posts', ({ data }) => import.meta.env.DEV || !data.draft)).sort(
    (a, b) => a.data.date.valueOf() - b.data.date.valueOf() || a.id.localeCompare(b.id),
  );
  const now = Date.now();

  // 1. Chapters in the order they were written (oldest = Chapter 1): numbers never shift when new posts arrive.
  const drafts: Draft[] = posts.map((post, i) => {
    const body = post.body ?? '';
    const plain = stripMd(body);
    const words = plain.split(/\s+/).filter(Boolean).length;
    const firstLine =
      body
        .split('\n')
        .map(stripMd)
        .find((l) => l.length > 2 && !isTranscriptLabel(l)) ?? '';
    return {
      post,
      slug: post.id,
      number: i + 1,
      citation: `${citationPrefix} (${post.data.date.getFullYear()}) Ch. ${i + 1}`,
      // Poems are read more slowly than prose.
      readingMinutes: Math.max(1, Math.round(words / (post.data.type === 'poem' ? 120 : 220))),
      words,
      firstLine: firstLine.length > 160 ? firstLine.slice(0, 157).replace(/\s+\S*$/, '') + '…' : firstLine,
      excerpt: makeExcerpt(body, post.data.type),
      image: body.match(/!\[[^\]]*\]\(([^)\s]+)\)/)?.[1],
      isNew: now - post.data.date.valueOf() < 30 * 864e5,
    };
  });

  // 2. Contents pages, grouped by Part (within a Part, in reading order).
  const byPart = PARTS.map((p) => ({ ...p, chapters: drafts.filter((d) => d.post.data.part === p.value) })).filter(
    (p) => p.chapters.length,
  );
  const contentsRaw = paginateContents(byPart);
  const contentsPages = contentsRaw.length + (contentsRaw.length % 2); // keep chapters on left-hand pages
  const chapterStart = CONTENTS_START + contentsPages;

  // 3. Page numbers.
  const chapters: Chapter[] = drafts.map((d, i) => ({ ...d, page: chapterStart + 2 * i }));
  const bySlug = new Map(chapters.map((c) => [c.slug, c]));

  // 4. Assemble every page.
  const pages: BookPage[] = [
    { kind: 'cover' },
    { kind: 'endpaper' },
    { kind: 'title' },
    { kind: 'dedication' },
    { kind: 'preface' },
  ];
  contentsRaw.forEach((entries, i) =>
    pages.push({
      kind: 'contents',
      first: i === 0,
      entries: entries.map((e) => ('draft' in e ? { kind: 'chapter', chapter: bySlug.get(e.draft.slug)! } : e)),
    }),
  );
  if (contentsRaw.length % 2) pages.push({ kind: 'blank' });
  for (const chapter of chapters) {
    pages.push({ kind: 'chapter-left', chapter }, { kind: 'chapter-right', chapter });
  }
  pages.push({ kind: 'colophon' }, { kind: 'endpaper' }, { kind: 'back' });

  return { chapters, pages };
}

export async function getChapters(): Promise<Chapter[]> {
  return (await getBook()).chapters;
}

export async function getChaptersByPart() {
  const chapters = await getChapters();
  return PARTS.map((part) => ({
    ...part,
    chapters: chapters.filter((c) => c.post.data.part === part.value),
  })).filter((p) => p.chapters.length);
}

export const formatDate = (d: Date) =>
  d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

export const toRoman = (n: number) => {
  const map: [number, string][] = [
    [1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'],
    [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i'],
  ];
  let out = '';
  for (const [v, s] of map) while (n >= v) (out += s), (n -= v);
  return out;
};
