import { getCollection, getEntry, type CollectionEntry } from 'astro:content';

export type Post = CollectionEntry<'posts'>;

export interface Chapter {
  post: Post;
  slug: string;
  number: number;
  /** Printed page number of the chapter's left page in the book. */
  page: number;
  /** 0-based index of the chapter's left page (spread = pageIndex / 2). */
  pageIndex: number;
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

// The Writing Desk's editor may write a few characters as HTML entities (& as &amp;) and a stray
// tag; plain text for the book shows them as the characters they stand for.
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decodeEntities = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return Number.isFinite(n) && n > 0 ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });

const stripMd = (s: string) =>
  decodeEntities(
    s
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/<[^>]+>/g, '')
      .replace(/[*_#>`\\]/g, ''),
  ).trim();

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
 * A sketchbook, always open — every view is a two-page spread [2s, 2s+1]:
 *
 *   0  title page (+ dedication)      1  preface
 *   2… contents — every entry in the order it was written, under year headings
 *      (if the contents end on a left page, the page opposite leads into the first entry)
 *   S… one spread per entry: left = S + 2i, right = S + 2i + 1
 *   then the next, unwritten entry · closing page
 *
 * Nothing is grouped by hand: a new post joins the end of the flow (and of its year),
 * and every page number after it is worked out again.
 *
 * Printed page number = index + 1, so the Contents and the book always agree.
 * ------------------------------------------------------------------ */

/* How many lines fit on a Contents page, worked out from the page's own measurements (in
   book.css, all in % of the page height, cqh): keep these numbers and the CSS in step.
     .contents      padding 8cqh top, 11cqh bottom
     .contents h2   12cqh tall + 2cqh below (first page only)
     .c-row         5.1cqh (one line); .c-year is two lines */
const PAGE_ROOM = 100 - 8 - 11;
const HEADING = 12 + 2;
const LINE = 5.1;
export const CONTENTS_LINES_PER_PAGE = Math.floor(PAGE_ROOM / LINE); // 15
/** The first Contents page also carries the heading, so it holds fewer lines. */
const CONTENTS_FIRST_PAGE_LINES = Math.floor((PAGE_ROOM - HEADING) / LINE); // 13
const CONTENTS_START = 2;

export type ContentsEntry =
  | { kind: 'year'; year: number }
  | { kind: 'front'; label: string; page: number }
  | { kind: 'chapter'; chapter: Chapter };

export type BookPage =
  | { kind: 'title' | 'preface' | 'colophon' | 'end' }
  | { kind: 'begin'; first: Chapter | undefined; latest: Chapter | undefined }
  | { kind: 'contents'; entries: ContentsEntry[]; first: boolean; last: boolean; nextPage: number }
  | { kind: 'chapter-left' | 'chapter-right'; chapter: Chapter };

type Draft = Omit<Chapter, 'page' | 'pageIndex'>;

/** Paginate the contents: one continuous flow, with a year heading (two lines) whenever the year
 *  changes. A heading is never left alone at the foot of a page, and a year that carries on over
 *  a page break is repeated at the top of the next page. */
function paginateContents(drafts: Draft[]) {
  type Raw = ContentsEntry | { kind: 'chapter'; draft: Draft };
  const pages: Raw[][] = [[]];
  let used = 0;
  let year = 0;
  const cap = () => (pages.length === 1 ? CONTENTS_FIRST_PAGE_LINES : CONTENTS_LINES_PER_PAGE);
  const newPage = () => {
    pages.push([]);
    used = 0;
    if (year) {
      pages.at(-1)!.push({ kind: 'year', year });
      used = 2;
    }
  };
  const push = (e: Raw, cost: number) => {
    if (used + cost > cap()) newPage();
    pages.at(-1)!.push(e);
    used += cost;
  };
  push({ kind: 'front', label: 'Preface', page: 2 }, 1);
  for (const draft of drafts) {
    const y = draft.post.data.date.getFullYear();
    if (y !== year) {
      if (used + 3 > cap()) {
        year = 0; // the new heading starts the page itself
        newPage();
      }
      year = y;
      push({ kind: 'year', year: y }, 2);
    }
    push({ kind: 'chapter', draft }, 1);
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
      citation: `${citationPrefix} (${post.data.date.getFullYear()}) No. ${i + 1}`,
      // Poems are read more slowly than prose.
      readingMinutes: Math.max(1, Math.round(words / (post.data.type === 'poem' ? 120 : 220))),
      words,
      firstLine: firstLine.length > 160 ? firstLine.slice(0, 157).replace(/\s+\S*$/, '') + '…' : firstLine,
      excerpt: makeExcerpt(body, post.data.type),
      image: body.match(/!\[[^\]]*\]\(([^)\s]+)\)/)?.[1],
      isNew: now - post.data.date.valueOf() < 30 * 864e5,
    };
  });

  // 2. Contents: the whole flow, oldest first, under year headings.
  const contentsRaw = paginateContents(drafts);
  const padded = contentsRaw.length % 2 === 1; // keep each entry's spread starting on a left page
  const chapterStart = CONTENTS_START + contentsRaw.length + (padded ? 1 : 0);

  // 3. Page numbers.
  const chapters: Chapter[] = drafts.map((d, i) => ({
    ...d,
    pageIndex: chapterStart + 2 * i,
    page: chapterStart + 2 * i + 1,
  }));
  const bySlug = new Map(chapters.map((c) => [c.slug, c]));
  const nextPage = chapterStart + 2 * chapters.length + 1; // printed number of the unwritten entry

  // 4. Assemble every page.
  const pages: BookPage[] = [{ kind: 'title' }, { kind: 'preface' }];
  contentsRaw.forEach((entries, i) =>
    pages.push({
      kind: 'contents',
      first: i === 0,
      // the last page ends with a footer pointing at the next, unwritten entry
      last: i === contentsRaw.length - 1,
      nextPage,
      entries: entries.map((e): ContentsEntry => ('draft' in e ? { kind: 'chapter', chapter: bySlug.get(e.draft.slug)! } : e)),
    }),
  );
  // Instead of a blank page opposite the last page of contents, a short lead-in to the first entry.
  if (padded) pages.push({ kind: 'begin', first: chapters[0], latest: chapters.at(-1) });
  for (const chapter of chapters) {
    pages.push({ kind: 'chapter-left', chapter }, { kind: 'chapter-right', chapter });
  }
  pages.push({ kind: 'colophon' }, { kind: 'end' });

  return { chapters, pages };
}

export async function getChapters(): Promise<Chapter[]> {
  return (await getBook()).chapters;
}

/** All entries grouped by the year they were written (oldest year first). */
export async function getChaptersByYear() {
  const chapters = await getChapters();
  const years = new Map<number, Chapter[]>();
  for (const c of chapters) {
    const y = c.post.data.date.getFullYear();
    years.set(y, [...(years.get(y) ?? []), c]);
  }
  return [...years].map(([year, entries]) => ({ year, entries }));
}

export const formatMonth = (d: Date) => d.toLocaleDateString('en-IN', { month: 'short' });
export const formatMonthYear = (d: Date) => d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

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
