# Vidhi — Design Document

*A living blog shaped like a book: you flip through it, open a chapter, and read it in a calm, personalised reading room.*

Status: phases 1–2 built (migration, Reading Room, Writing Desk, the Book) · Bookmarks and the ribbon were dropped on 27 Nov 2026 · Last updated: 27 Nov 2026

---

## Contents

1. [Vision](#1-vision)
2. [Name & identity](#2-name--identity)
3. [Visual language](#3-visual-language)
4. [Site map](#4-site-map)
5. [The Book (home)](#5-the-book-home)
6. [The Reading Room (a single post)](#6-the-reading-room-a-single-post)
7. [Search, Index, Bookmarks](#7-search-index-bookmarks)
8. [Subtle legal touches](#8-subtle-legal-touches)
9. [The Writing Desk (admin)](#9-the-writing-desk-admin)
10. [Content model](#10-content-model)
11. [Migration from Blogger](#11-migration-from-blogger)
12. [Mobile, accessibility, performance](#12-mobile-accessibility-performance)
13. [Tech stack](#13-tech-stack)
14. [Build phases](#14-build-phases)
15. [Open decisions](#15-open-decisions)
16. [Inspiration credits](#16-inspiration-credits)

---

## 1. Vision

The current blog, *Wandering Heurist*, holds 25 pieces (Oct 2022 – May 2026): Hindi and English poems, philosophical essays, an allegory (*The Legend of Iksha*) and a love letter. Together they read like a **collected volume**, so the new site is designed as one.

Principles:

- **The book is the entrance, not a cage.** You flip through it to browse. Reading happens in its own calm view, and a plain "Shelf" list is always one click away.
- **The site keeps growing.** Nothing is laid out by hand. Every new post becomes a new chapter, and the contents, index, page numbers and search update themselves.
- **Hindi and English are equals.** Fonts, search, sizing and poem layout work as well in Devanagari as in Latin script.
- **The law shows only in details you discover**, never in clip-art. No gavels and no scales.
- **Readers can make reading their own**, through curated choices rather than a wall of sliders.

## 2. Name & identity

- **Working title:** *Vidhi* (विधि): law, method and destiny. It ties the author's legal work to the blog's recurring theme of choice and fate.
- **Full title:** *Vidhi — Collected Writings of a Wandering Heurist*. Alternatively, keep *Wandering Heurist* as the title and use Vidhi as the imprint, the publisher's name on the spine. *(Open decision.)*
- **Monogram:** a small seal stamp, round like a wax seal or a notary's stamp, with "वि" or "V". It appears on the title page, in the browser-tab icon and in the colophon.
- **Voice:** quiet, literary, a little playful in the hidden details.

## 3. Visual language

### Colour

| Token | Light | Use |
|---|---|---|
| `stage` | `#E7E5E0` soft grey | Background behind the book (Matthew Yu–style) |
| `paper` | `#F6F1E6` ivory | Book pages, reading column |
| `ink` | `#24211D` | Body text |
| `ink-soft` | `#6B655C` | Captions, metadata |
| `red-tape` | `#A3262A` | Ribbon, progress, links on hover, seal |
| `title-blue` | `#3D4FA8` | Huge blurred title behind the book |

Night mode: stage `#121110`, paper `#1C1A17`, ink `#E8E2D6`, red-tape `#C9473F`.

### Typography

| Role | Latin | Devanagari |
|---|---|---|
| Book / headings | Cormorant Garamond | Tiro Devanagari Hindi |
| Body (default) | EB Garamond | Noto Serif Devanagari |
| UI / captions | Small caps, letter-spaced (e.g. Jost / Inter) | Mukta |

Captions follow the Matthew Yu look: small, uppercase, widely letter-spaced. For example, `CH. 6 · THE MYTH OF CHOICE · 2024`.

### Texture & motion

- The paper has a faint grain, and the page edges show stacked thickness that **grows with the number of posts**.
- Every animation eases in and out. Nothing bounces.
- All motion respects the reader's reduced-motion setting.

## 4. Site map

As built (2 Dec 2026):

```
/                     The Book, with the sideways Contents below it (/#contents)
/?tag=<subject>       The Contents filtered to one subject
/read/<slug>          Reading Room for one post
/preface              About the author
/feed.xml             RSS
/sitemap-index.xml    Sitemap
/<yyyy>/<mm>/<slug>.html, /search, /search/label/*, /p/*
                      Old Blogger addresses → redirected (vercel.json, from scripts/blogger-redirects.txt)
```

Planned, not built: an Index of subjects and Search (phase 3). The separate /contents, /shelf and
/bookmarks pages were dropped: the Contents lives on the home page, and bookmarks were dropped on
27 Nov 2026.

## 5. The Book (home)

### 5.1 The stage

- A **small open book**, centred, takes about 45% of the screen width on desktop. It should feel like an object you're holding, not a page layout.
- Behind it, the title is **huge and blurred** (*Vidhi* or *Wandering Heurist*), giving depth.
- Below the book is a one-line caption for the current spread. ‹ › arrows sit at the sides, and a ﹀ chevron below leads to the Shelf.
- The top bar holds the name on the left and, on the right, **Contents · Index · Shelf · Search · Preface**.

### 5.2 Opening animation (the riffle)

Inspired by matthewyu.dev:

1. The book starts as a soft, blurred shape coming into focus.
2. It **riffles quickly** through the chapter spreads with motion blur, while the caption flicks through post titles (*A Grown Man's Heart* → *प्रार्थना* → *The Myth of Choice* …).
3. It slows over about 2–3 s and stops on the **newest post**, or on the reader's **bookmarked page** if they have one. The red ribbon swings and settles.

Rules: it plays once per browser session, any click skips it, and it's off entirely for reduced-motion users.

### 5.3 Inside the book (order of pages)

1. **Cover**, cloth-bound with the stamped title and seal.
2. **Title page**: title, subtitle and monogram.
3. **Dedication**: one line, chosen by the author.
4. **Preface**: the About page in the author's voice. *"Not enlightened, just curious."*
5. **Contents**: Parts, then chapters, with dotted leaders and page numbers. Every line is clickable and flips straight there.
6. **Chapters**, one spread per post:
   - **Left page:** chapter number, title, date, epigraph (the first line or a chosen quote) and tag chips in the margin.
   - **Right page:** the opening paragraph or first stanza, fading out, with "Read →".
   - Clicking anywhere on the spread opens the Reading Room.
7. **Index**: subjects A–Z from tags, with page numbers.
8. **Colophon**: fonts, how it's made, the seal easter egg.
9. **Back cover**: blurb, subscribe (RSS or email) and social links.

### 5.4 Parts (initial grouping, editable)

| Part | Posts (examples) |
|---|---|
| I — Of Self | A Grown Man's Heart, Life in a Nutshell, The Myth of Choice, Omniscient Observer's Observation, The Legend of Iksha |
| II — Of Society & Civilisation | Civilisation: HAVE TOs and WANT TOs, A Land not to be Forgotten, An Outlook: Feminism…, Evolution of Indigenous culture…, An Unreasonable Demand, An Interrogative Analysis, एक दृष्टिकोण |
| III — Of Love & Leaving | A Love Letter, Love and its forms, SEE YOU TOMORROW, First Time Far, A STRANGE SMILE |
| IV — कविताएँ | मन, कलम और सोच, कुछ बातें श्रवण नहीं करते, प्रार्थना, प्रकृति की वेदना, वो प्रिया है!, स्व खड़ा तिराहे पर, प्रक्रिया, है प्रश्न तुमसे, हे युवा |

New Parts can be added from the Writing Desk.

### 5.5 Navigation in the book

- Arrows, the keyboard (← →), dragging a page corner, or swiping on touch screens.
- Page numbers are continuous. Each new post appends pages and the book gets visibly thicker.
- A "New" ribbon tab marks posts from the last 30 days.

## 6. The Reading Room (a single post)

Opening a chapter lifts the page out of the book and it becomes the **reading column**. Esc, the close button, or swiping down on a phone folds it back into the book at the same spread.

### 6.1 Layout

- A centred reading column on paper, over an optional painted **Backdrop**.
- **Header:** Part · chapter number, title, date, reading time and language tag.
- **Poems:** centred lines, stanza spacing kept exactly, and a narrower column.
- **Essays:** justified text with hyphenation, ¶/§ section marks, and footnotes shown in the margin on wide screens (inline on phones).
- **Left edge:** the **red-tape ruler**, with one tick per section or stanza. It fills red as you read, and clicking a tick jumps to that part.
- **Footer:** copy citation, bookmark ribbon, share, previous and next chapter, then **Marginalia** (comments).

### 6.2 The "Aa" panel (reading customisation)

Inspired by evebouffard.com, but limited to curated choices so the text can never become unreadable.

| Section | Controls |
|---|---|
| **Backdrop** | 8–10 public-domain Indian paintings (Pahari and Mughal miniatures, Raja Ravi Varma, Company-school landscapes) plus "Plain paper". Blur and Dim sliders. The painting's caption is shown. |
| **Paper** | Presets: Ivory · Sepia · Ledger (faint ruled lines) · Night · Ink (high contrast). A Frost slider runs from see-through glass to solid paper. |
| **Type** | About 6 typefaces, each paired with a Devanagari font; Hindi posts switch automatically. |
| **Text** | Size, line height, column width, and a separate Hindi size adjustment. |
| **Comfort** | Focus mode (dims all but the current paragraph), reduced motion, show or hide reading time and progress. |
| **Save** | Remembered per reader, with a Reset button and a "Share my setup" link. |

### 6.3 Author default look per post

From the Writing Desk, each post can set a **default backdrop and paper**, for example a monsoon miniature behind *प्रकृति की वेदना* or Ledger paper for an essay. Readers can still change it.

## 7. Search, Index, Bookmarks

- **Search:** a magnifier opens a **card-catalogue** pop-over. It searches the full text in Hindi and English, highlights matching words, filters by Part, tag and language, and opens results in the Reading Room.
- **Index:** built automatically from tags, A–Z, with Devanagari terms in their own section. Each entry lists page numbers that flip the book there.
- **Bookmarks (the red-tape ribbon):**
  - The ribbon on the book jumps to where the reader left off.
  - The ribbon in the Reading Room saves the post to `/bookmarks`.
  - Bookmarks are stored in the reader's browser, so no login is needed.

## 8. Subtle legal touches

Pick a few. Each is quiet by itself.

1. **The red-tape bookmark ribbon** (*lal feeta*), the signature detail.
2. **Law-report style citations:** each post gets a reference like `WH (2024) Ch. 6` with a one-click copy.
3. **¶ / § section marks** and footnotes styled like a law report.
4. **Ledger paper**, an off-white paper option with a ruled margin.
5. **The seal monogram**, like a notary stamp, on the title page and favicon.
6. **The Index styled like a law book's index**, with subjects and page references.
7. **Easter egg:** clicking the seal in the colophon reveals a short note on law and the mind.
8. **Comments titled "Marginalia".**

The Preface may mention that the author is an advocate *(open decision: real name or pen name)*.

## 9. The Writing Desk (admin)

**Pages CMS** at app.pagescms.org, set up by `.pages.yml` (changed 2 Dec 2026: Keystatic needed a
server on Vercel; Pages CMS edits the repository directly, so the site stays fully static). The
maintainer signs in with GitHub; the author is invited by email and needs no GitHub account. Every
save is a commit; Vercel rebuilds and the site is live about a minute later. How to write: `docs/WRITING.md`.
What follows was the original wish list; what's built is in `.pages.yml`.

- **Editor:** distraction-free, with Hindi typing and paste from Google Docs supported.
  - **Poem mode** keeps every line break and stanza.
  - **Essay mode** supports headings, quotes, ¶ sections and footnotes.
- **Fields per post:** title, slug, Part, tags, language, epigraph, cover image, default backdrop and paper, excerpt, publish date.
- **Workflow:** save drafts, preview the post as a book spread and in the Reading Room, publish, schedule for a future date, edit or unpublish later.
- **Images:** upload in the editor; they're resized and optimised automatically.
- **Site settings:** dedication, preface text, Parts (add, rename, reorder) and the backdrop gallery.
- **Publishing:** the site goes live again about a minute after you hit Publish.

## 10. Content model

Each post is a Markdown file (`src/content/posts/<slug>.md`):

```yaml
---
title: "The Myth of Choice"
slug: the-myth-of-choice
date: 2024-05-04
updated: 2024-05-04
part: of-self
type: essay            # essay | poem | letter | story
lang: en               # en | hi | mixed
tags: [choices, decisions, heurism, life]
epigraph: "Do we choose, or are we chosen?"
cover: ./images/the-myth-of-choice.jpg   # optional
backdrop: pahari-monsoon                 # optional default
paper: ledger                            # optional default
draft: false
legacyUrl: /2024/05/the-myth-of-choice.html   # for redirects
---
Post body…
```

Generated automatically: chapter number, page range, citation, reading time, index entries and the search index.

## 11. Migration from Blogger

**Source:** Blogger → Settings → *Back up content*, which exports a `.atom` file with every post, page, draft and comment. The public feed is used to cross-check.

**Carried over:**
- All 25 posts with their full formatting, Hindi text and line breaks.
- Published and updated dates, and all labels (turned into tags).
- Images, downloaded and stored on the new site (no hotlinking to Blogger).
- The profile photo and bio, which become the Preface.
- Comments, if any (currently 0).
- Drafts, if any exist.

**Old links:** every old Blogger address (`/yyyy/mm/slug.html`) redirects permanently (301) to the new `/read/<slug>`.

**Checks:**
- The post count matches.
- Word counts match per post.
- Every image loads.
- Every old address redirects correctly.

After migration, the Blogger blog can show a pinned "We've moved" post linking to the new site.

## 12. Mobile, accessibility, performance

- **Phone:** the book shows **one page at a time** and you swipe to turn. The riffle intro is shorter. The Reading Room is full-screen, and the Aa panel opens as a bottom sheet.
- **Accessibility:**
  - The book has a real text structure underneath, so screen readers get a proper list of chapters.
  - Everything works by keyboard.
  - A "Shelf" plain view is always available.
  - Colour contrast meets the WCAG AA standard in every paper preset.
  - All motion respects reduced motion.
- **Performance:**
  - Static pages.
  - Fonts subset per script.
  - Backdrop images lazy-loaded and served as AVIF/WebP.
  - The page-flip script loads only on the book page.
- **SEO and sharing:** every post has its own real page with link-preview cards (a generated image styled as a book spread), a sitemap and RSS.

## 13. Tech stack

| Piece | Choice |
|---|---|
| Site framework | **Astro** (static, content collections) |
| Writing Desk | **Pages CMS** (Git-based, hosted at app.pagescms.org; `.pages.yml`) |
| Page flip | **StPageFlip** + custom styling |
| Intro riffle and transitions | **GSAP** |
| Search | **Pagefind** (static, handles Hindi) |
| Comments | **Giscus** |
| Hosting | **Cloudflare Pages** (free), auto-deploys from GitHub |
| Domain | to be bought |

Cost: about the price of a domain per year.

## 14. Build phases

| Phase | Delivers |
|---|---|
| **1 — Foundation** | Astro project, Blogger migration script with all 25 posts and images, Reading Room with the Aa panel, Writing Desk, redirects, deploy. A fully usable blog. |
| **2 — The Book** | Stage, cover, front matter, Contents, chapter spreads, Index, back cover, riffle intro, mobile swipe. |
| **3 — Finding things** | Search pop-over, bookmarks and ribbon, citations, Shelf filters. |
| **4 — Finishing touches** | Paper textures, backdrop gallery curation, seal easter egg, growing spine, share cards, optional sound (off by default). |

## 15. Open decisions

- [ ] Title: *Vidhi* or *Wandering Heurist*, and which one is the imprint
- [ ] Real name and advocate mention in the Preface, or pen name only
- [ ] Parts: keep the four proposed, or change them
- [ ] Dedication line
- [ ] Domain name
- [ ] Which legal touches to keep (suggest: ribbon, citations, Ledger paper, seal)
- [ ] Backdrop paintings shortlist

## 16. Inspiration credits

- **matthewyu.dev:** small centred book, huge blurred name, page curl, caption line, fast riffle intro.
- **evebouffard.com:** painted backdrop, frosted reading column, reading customisation panel, tick-mark ruler.
- **imtiyazahmed.com / pranshuagarwal.com:** hidden surprises and personality in small details.
- **siddhantvij.com / sourabhmane.com:** restraint, a minimal stack, a clean central column.
