#!/usr/bin/env node
/**
 * Migrates every post from the old Blogger site into Markdown files.
 *
 *   npm run migrate                 # read the live public feed
 *   npm run migrate -- backup.atom  # (future) read a Blogger "Back up content" export
 *
 * Output:
 *   src/content/posts/<slug>.md      one file per post (frontmatter + Markdown body)
 *   public/media/<slug>/<n>.<ext>    images downloaded from Blogger (no hotlinking)
 *   public/_redirects                 old Blogger URLs → new /read/<slug> (301)
 *   scripts/migration-report.json     counts used to verify nothing was lost
 *
 * Re-running is safe: existing post files are NOT overwritten unless --force is passed,
 * so edits made in the Writing Desk are never clobbered.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import TurndownService from 'turndown';
import { JSDOM } from 'jsdom';
import { TRANSCRIPTS } from './transcripts.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BLOG = 'https://wanderingheurist.blogspot.com';
const FEED = `${BLOG}/feeds/posts/default?alt=json&max-results=500`;
const FORCE = process.argv.includes('--force');

/**
 * Editorial metadata the feed can't provide: clean slugs (many Hindi posts were
 * "blog-post.html"), the Part each post belongs to, and its form.
 * Keyed by the old Blogger path.
 */
const EDITORIAL = {
  '/2026/05/a-mans-heart.html': { slug: 'a-grown-mans-heart', part: 'of-self', type: 'poem' },
  '/2025/08/civilisation-curious-peek-into.html': { slug: 'civilisation-have-tos-and-want-tos', part: 'of-society', type: 'essay' },
  '/2025/12/life-in-nutshell.html': { slug: 'life-in-a-nutshell', part: 'of-self', type: 'essay' },
  '/2025/06/see-you-tommorow.html': { slug: 'see-you-tomorrow', part: 'of-love', type: 'poem' },
  '/2025/06/a-strange-smile.html': { slug: 'a-strange-smile', part: 'of-love', type: 'poem' },
  '/2024/05/the-myth-of-choice.html': { slug: 'the-myth-of-choice', part: 'of-self', type: 'essay' },
  '/2024/04/the-legend-of-iksha.html': { slug: 'the-legend-of-iksha', part: 'of-self', type: 'story' },
  '/2024/04/a-land-not-to-be-forgotten-what-does.html': { slug: 'a-land-not-to-be-forgotten', part: 'of-society', type: 'essay' },
  '/2024/04/feelings-first-time-far.html': { slug: 'first-time-far', part: 'of-love', type: 'poem' },
  '/2024/02/a-lovers-proposal-letter-desirable.html': { slug: 'a-love-letter', part: 'of-love', type: 'letter' },
  '/2024/02/blog-post.html': { slug: 'man-kalam-aur-soch', part: 'kavitayen', type: 'poem' },
  '/2024/02/omniscient-observers-observation.html': { slug: 'omniscient-observers-observation', part: 'of-self', type: 'essay' },
  '/2023/12/love-and-its-forms.html': { slug: 'love-and-its-forms', part: 'of-love', type: 'essay' },
  '/2023/12/blog-post.html': { slug: 'kuch-baatein-shravan-nahin-karte', part: 'kavitayen', type: 'poem' },
  '/2023/07/blog-post.html': { slug: 'prarthana', part: 'kavitayen', type: 'poem' },
  '/2023/05/blog-post.html': { slug: 'prakriti-ki-vedna', part: 'kavitayen', type: 'poem' },
  '/2023/04/blog-post.html': { slug: 'vo-priya-hai', part: 'kavitayen', type: 'poem' },
  '/2023/03/blog-post_23.html': { slug: 'sva-khada-tirahe-par', part: 'kavitayen', type: 'poem' },
  '/2023/03/blog-post.html': { slug: 'prakriya', part: 'kavitayen', type: 'poem' },
  '/2022/12/blog-post.html': { slug: 'hai-prashn-tumse-he-yuva', part: 'kavitayen', type: 'poem' },
  '/2022/11/blog-post.html': { slug: 'ek-drishtikon', part: 'of-society', type: 'essay' },
  '/2022/10/an-outlookfeminism-alienation-of.html': { slug: 'an-outlook-feminism', part: 'of-society', type: 'essay' },
  '/2022/10/evolution-of-indigenous-culture-in.html': { slug: 'evolution-of-indigenous-culture', part: 'of-society', type: 'essay' },
  '/2022/10/an-unreasonable-demand.html': { slug: 'an-unreasonable-demand', part: 'of-society', type: 'essay' },
  '/2022/10/an-interrogative-analysis.html': { slug: 'an-interrogative-analysis', part: 'of-society', type: 'essay' },
};

const slugify = (s) =>
  s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'post';

const devanagariRatio = (s) => {
  const letters = s.replace(/[^\p{L}]/gu, '');
  if (!letters) return 0;
  return (letters.match(/\p{Script=Devanagari}/gu) || []).length / letters.length;
};

const yamlStr = (s) => JSON.stringify(s ?? '');

/* ---------- HTML cleanup ---------- */

function cleanHtml(html) {
  const dom = new JSDOM(`<body>${html}</body>`);
  const doc = dom.window.document;
  // Unwrap meaningless spans/fonts that Blogger and Google Docs paste in.
  for (const el of [...doc.querySelectorAll('span, font')]) {
    const b = el.style?.fontWeight === 'bold' || Number(el.style?.fontWeight) >= 600;
    const i = el.style?.fontStyle === 'italic';
    if (b || i) {
      const w = doc.createElement(b ? 'strong' : 'em');
      w.append(...el.childNodes);
      el.replaceWith(w);
    } else {
      el.replaceWith(...el.childNodes);
    }
  }
  // Blogger image wrappers: <a href=big><img src=small></a> → keep just the image (use the big one)
  for (const a of [...doc.querySelectorAll('a')]) {
    const img = a.querySelector('img');
    if (img && a.textContent.trim() === '') {
      img.setAttribute('src', a.getAttribute('href') || img.getAttribute('src'));
      a.replaceWith(img);
    }
  }
  // Blogger's editor writes one <div> per LINE, and an empty <div><br></div> between
  // stanzas / paragraphs. Turn that into explicit line breaks so poems keep their shape:
  //   <div>line</div>  → line<br>
  //   <div><br></div>  → <br><br>   (stanza break)
  const isBlank = (el) => !el.textContent.replace(/ /g, '').trim() && !el.querySelector('img');
  const divs = [...doc.querySelectorAll('div')].reverse(); // innermost first
  for (const div of divs) {
    const prev = div.previousSibling;
    const prevIsInline =
      prev && ((prev.nodeType === 3 && prev.textContent.trim()) || (prev.nodeType === 1 && !['BR', 'P', 'DIV'].includes(prev.nodeName)));
    const frag = doc.createDocumentFragment();
    if (prevIsInline) frag.append(doc.createElement('br'));
    if (isBlank(div)) {
      frag.append(doc.createElement('br'), doc.createElement('br'));
    } else {
      frag.append(...div.childNodes, doc.createElement('br'));
    }
    div.replaceWith(frag);
  }
  // Empty paragraphs
  for (const el of [...doc.querySelectorAll('p')]) {
    if (isBlank(el) && !el.querySelector('br')) el.remove();
  }
  for (const el of doc.querySelectorAll('[style],[dir],[id],[class]')) {
    ['style', 'dir', 'id', 'class'].forEach((a) => el.removeAttribute(a));
  }
  return doc.body.innerHTML;
}

function toMarkdown(html) {
  const td = new TurndownService({ headingStyle: 'atx', emDelimiter: '*', strongDelimiter: '**', br: '\\' });
  // Divs are just blocks.
  td.addRule('div', { filter: 'div', replacement: (c) => `\n\n${c}\n\n` });
  let md = td.turndown(html);
  md = md
    .replace(/ /g, ' ')
    .replace(/[ \t]+\\\n/g, '\\\n') // trailing spaces before hard breaks
    .replace(/(\\\n\s*){2,}/g, '\n\n') // two+ <br> in a row = stanza / paragraph break
    .replace(/\\\n\s*\n/g, '\n\n') // hard break right before a blank line
    .replace(/\n\s*\\\s*\n/g, '\n\n')
    .replace(/^\\$/gm, '')
    .replace(/^[ \t]+/gm, '') // stray leading spaces (would otherwise become code blocks)
    .replace(/[ \t]+$/gm, '')
    .replace(/\\$/, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return md;
}

/* ---------- images ---------- */

async function downloadImages(md, slug) {
  const urls = [...md.matchAll(/!\[[^\]]*\]\((https?:[^)\s]+)\)/g)].map((m) => m[1]);
  const dir = path.join(ROOT, 'public', 'media', slug);
  let n = 0;
  for (const url of [...new Set(urls)]) {
    n++;
    // Blogger serves resizable images; ask for the original size.
    const full = url.replace(/\/s\d+(-[a-z0-9-]+)?\//, '/s0/').replace(/=w\d+-h\d+[^/]*$/, '=s0');
    const res = await fetch(full);
    if (!res.ok) throw new Error(`Image ${full} → HTTP ${res.status}`);
    const type = res.headers.get('content-type') || 'image/jpeg';
    const ext = { 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp' }[type] || 'jpg';
    await fs.mkdir(dir, { recursive: true });
    const file = `${n}.${ext}`;
    await fs.writeFile(path.join(dir, file), Buffer.from(await res.arrayBuffer()));
    md = md.split(url).join(`/media/${slug}/${file}`);
  }
  return { md, images: n };
}

/* ---------- main ---------- */

const res = await fetch(FEED);
if (!res.ok) throw new Error(`Feed HTTP ${res.status}`);
const feed = (await res.json()).feed;
const entries = feed.entry ?? [];
const total = Number(feed['openSearch$totalResults'].$t);

const postsDir = path.join(ROOT, 'src', 'content', 'posts');
await fs.mkdir(postsDir, { recursive: true });

const report = { source: FEED, feedTotal: total, migrated: [], skipped: [] };
const redirects = [];
const used = new Set();

for (const e of entries) {
  const url = e.link.find((l) => l.rel === 'alternate').href;
  const legacyPath = new URL(url).pathname;
  const title = e.title.$t.trim();
  const ed = EDITORIAL[legacyPath] ?? {};
  let slug = ed.slug ?? slugify(title);
  while (used.has(slug)) slug += '-2';
  used.add(slug);

  const html = e.content.$t;
  let md = toMarkdown(cleanHtml(html));
  const { md: withLocalImages, images } = await downloadImages(md, slug);
  md = withLocalImages;
  if (TRANSCRIPTS[slug]) {
    md += `\n\n*Transcription of the image above:*\n\n${TRANSCRIPTS[slug]}`;
  }

  // Space out line/block boundaries so words on adjacent lines aren't glued together when counting.
  const spaced = html.replace(/<(br|\/div|\/p|\/li|\/h\d)[^>]*>/gi, ' $&');
  const text = new JSDOM(`<body>${spaced}</body>`).window.document.body.textContent;
  const ratio = devanagariRatio(text + title);
  const lang = ratio > 0.6 ? 'hi' : ratio > 0.1 ? 'mixed' : 'en';
  const tags = [...new Set((e.category ?? []).map((c) => c.term.trim()).filter(Boolean))];
  const firstImage = md.match(/!\[[^\]]*\]\(([^)]+)\)/)?.[1];

  const fm = [
    '---',
    `title: ${yamlStr(title)}`,
    `date: ${e.published.$t.slice(0, 10)}`,
    `updated: ${e.updated.$t.slice(0, 10)}`,
    `part: ${ed.part ?? 'of-self'}`,
    `type: ${ed.type ?? 'essay'}`,
    `lang: ${lang}`,
    `tags: [${tags.map(yamlStr).join(', ')}]`,
    `epigraph: ""`,
    firstImage ? `cover: ${yamlStr(firstImage)}` : null,
    `draft: false`,
    `legacyUrl: ${yamlStr(legacyPath)}`,
    '---',
    '',
  ]
    .filter((l) => l !== null)
    .join('\n');

  const file = path.join(postsDir, `${slug}.md`);
  const exists = await fs.access(file).then(() => true, () => false);
  if (exists && !FORCE) {
    report.skipped.push({ slug, reason: 'already exists (use --force to overwrite)' });
  } else {
    await fs.writeFile(file, fm + md + '\n');
  }

  redirects.push(`${legacyPath} /read/${slug}/ 301`);
  report.migrated.push({
    slug,
    title,
    lang,
    images,
    sourceWords: text.trim().split(/\s+/).filter(Boolean).length,
    markdownWords: md.split('*Transcription of the image above:*')[0].replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/[*_#>\\]/g, ' ').trim().split(/\s+/).filter(Boolean).length,
  });
  console.log(`✓ ${slug.padEnd(40)} ${lang}  ${images ? images + ' img' : ''}`);
}

// Blogger's own archive/label URLs → sensible new homes
redirects.push('/search/label/* /shelf/ 301', '/search /shelf/ 301', '/p/* / 301');
await fs.mkdir(path.join(ROOT, 'public'), { recursive: true });
await fs.writeFile(path.join(ROOT, 'public', '_redirects'), redirects.join('\n') + '\n');
await fs.writeFile(path.join(ROOT, 'scripts', 'migration-report.json'), JSON.stringify(report, null, 2) + '\n');

const mismatched = report.migrated.filter((p) => Math.abs(p.sourceWords - p.markdownWords) > Math.max(3, p.sourceWords * 0.03));
console.log(`\nFeed reports ${total} posts · migrated ${report.migrated.length} · skipped ${report.skipped.length}`);
if (report.migrated.length !== total) console.error('⚠ Post count mismatch!');
if (mismatched.length) console.error('⚠ Word-count differences:', mismatched.map((p) => `${p.slug} ${p.sourceWords}→${p.markdownWords}`));
else console.log('Word counts match for every post.');
