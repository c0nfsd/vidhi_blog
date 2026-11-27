# Vidhi — Collected Writings of a Wandering Heurist

A living blog shaped like a book. The full design is in [docs/DESIGN.md](docs/DESIGN.md).

**Phase 1 (done):** all 25 Blogger posts migrated, the Reading Room with its "Aa" reading settings, the Contents / Shelf / Preface pages, RSS, redirects from the old Blogger addresses, and the Writing Desk.
**Phase 2 (done):** the home page is an open sketchbook, styled after matthewyu.dev: a cool grey stage, Jost lettering, and the title in blue blurred behind the book. It opens on title and preface, then the contents (every entry in order under its year; each line turns to it), then one spread per entry (blue number, red citation stamp, opening lines) and the next, unwritten entry. It has a custom page-turn (one leaf turning on the spine), a motion-blurred riffle intro once per visit that lands on the newest chapter, and a single-page swipe view on phones.
**Contents:** scrolling down from the book (or the ↓ arrow, or "contents" in the header) pins the screen and slides every entry past as a card, tied along a red-tape thread; vertical scrolling and sideways trackpad swipes both move it. Its bar sorts newest/oldest and jumps to any year; a subject tag in an entry opens it filtered (`/?tag=law#contents`). `/contents/` and the old `/shelf/` forward here.
**Next:** phase 3, search and the Index of subjects.

## Everyday use

```bash
npm install        # first time only
npm run dev        # start the site at http://localhost:4321
```

| What | Where |
|---|---|
| The site | http://localhost:4321 |
| **Writing Desk** (write, edit, publish) | http://localhost:4321/desk |

### Writing a new post

1. Run `npm run dev` and open **/desk**.
2. Go to **Chapters (posts)** → **+**.
3. Fill in the title, Form (choose *Poem* to keep every line break), language and tags, then write.
4. Tick **Draft** to hide the post from the live site until it's ready. Drafts still show while you're running `npm run dev`.
5. Click **Save**. The post becomes a file in `src/content/posts/` and joins the end of the book, its year in the Contents and RSS automatically. Entry numbers (No. 26…), page numbers and citations are worked out for you.

Images you add in the editor are saved to `public/media/<post>/`.

**Book settings** in the Desk holds the title, subtitle, dedication, preface and citation prefix.

## Migration from Blogger

```bash
npm run migrate            # re-imports new posts; never overwrites existing files
npm run migrate -- --force # re-imports everything (overwrites edits!)
```

`scripts/migrate-blogger.mjs` does the following:
- Reads the public Blogger feed.
- Converts every post to Markdown, keeping poem lines and stanzas.
- Downloads the images.
- Writes `public/_redirects` so old `wanderingheurist.blogspot.com/yyyy/mm/*.html` addresses go to the new pages.
- Checks the post count and per-post word counts, and writes `scripts/migration-report.json`.

Three old posts were images of text. Typed transcriptions (in `scripts/transcripts.mjs`) are added under each image so they can be searched and read in any font. **Please proofread them.**

## Project map

```
src/content/posts/     one Markdown file per entry
src/content/site/      book settings (title, preface, dedication)
src/pages/             the Book and sideways Contents (/), Preface, Reading Room (/read/<slug>/), RSS
src/components/Book.astro   every page of the book (generated from the posts)
src/scripts/book.ts    the page-turn engine, riffle intro, opening entries
src/scripts/rail.ts    the pinned sideways Contents below the book
src/lib/book.ts        book layout: entry numbers, page numbers, contents by year
src/styles/            design tokens (global.css) and the Reading Room (reader.css)
src/scripts/reader.ts  Aa panel, red-tape ruler, focus mode, citation
public/reader-boot.js  applies a reader's saved look before the page paints
keystatic.config.ts    the Writing Desk's fields
```

## Going live (to do)

- [ ] Buy a domain, and set it as `site` in `astro.config.mjs`.
- [ ] Push this repository to GitHub.
- [ ] Connect it to Cloudflare Pages: build command `npm run build`, output folder `dist`.
- [ ] Switch the Writing Desk to GitHub mode so you can write at `/desk` from anywhere.
- [ ] Turn on comments (Giscus) under "Marginalia".
