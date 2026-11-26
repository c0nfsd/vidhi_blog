/* The book on the home page: flipping, caption, arrows, ribbon, opening chapters, and the riffle intro. */
import { PageFlip } from 'page-flip/dist/js/page-flip.module.js';

const stage = document.querySelector<HTMLElement>('[data-stage]')!;
const wrap = document.querySelector<HTMLElement>('[data-book-wrap]')!;
const bookEl = document.querySelector<HTMLElement>('[data-book]')!;
const captionEl = document.querySelector<HTMLElement>('[data-book-caption]')!;
const hint = document.querySelector<HTMLElement>('[data-hint]')!;
const prevBtn = document.querySelector<HTMLButtonElement>('[data-prev]')!;
const nextBtn = document.querySelector<HTMLButtonElement>('[data-next]')!;
const ribbon = document.querySelector<HTMLButtonElement>('[data-book-ribbon]')!;
const pages = [...bookEl.querySelectorAll<HTMLElement>('.page')];
const total = pages.length;
const chapterPages: Record<string, number> = JSON.parse(wrap.dataset.chapters || '{}');
const newestPage = Number(wrap.dataset.newest) || 0;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const session = {
  get: (k: string) => {
    try {
      return sessionStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      sessionStorage.setItem(k, v);
    } catch {}
  },
  del: (k: string) => {
    try {
      sessionStorage.removeItem(k);
    } catch {}
  },
};

/** Where the reader left off (written by the Reading Room). */
function lastReadPage(): number | null {
  try {
    const last = JSON.parse(localStorage.getItem('vidhi:last') || 'null');
    if (last && chapterPages[last.slug] != null) return chapterPages[last.slug];
  } catch {}
  return null;
}

/* ---------------- the flip book ---------------- */
const flip = new PageFlip(bookEl, {
  width: 400,
  height: 560,
  size: 'stretch',
  minWidth: 200,
  maxWidth: 520,
  minHeight: 280,
  maxHeight: 728,
  showCover: true,
  usePortrait: true,
  drawShadow: true,
  maxShadowOpacity: 0.4,
  flippingTime: 850,
  mobileScrollSupport: true,
  showPageCorners: true,
  disableFlipByClick: true,
  clickEventForward: true,
  autoSize: true,
  startPage: 0,
});
flip.loadFromHTML(pages);

let current = 0;
let lastFlipAt = 0;
let autoTurning = false; // the riffle's own final page turn isn't the reader's

function setCaption(text: string, instant = false) {
  if (captionEl.textContent === text) return;
  if (instant) {
    captionEl.textContent = text;
    return;
  }
  captionEl.classList.add('fade');
  setTimeout(() => {
    captionEl.textContent = text;
    captionEl.classList.remove('fade');
  }, 160);
}

function onPage(index: number, instantCaption = false) {
  current = index;
  const portrait = flip.getOrientation() === 'portrait';
  const closedFront = index === 0 && !portrait;
  const closedBack = index >= total - 1 && !portrait;
  wrap.classList.toggle('is-closed-front', closedFront);
  wrap.classList.toggle('is-closed-back', closedBack);
  // Page edges: the read part of the book sits on the left, the rest on the right.
  wrap.style.setProperty('--pages-left', String(Math.min(1, index / total)));
  wrap.style.setProperty('--pages-right', String(Math.max(0, (total - index - 1) / total)));
  prevBtn.disabled = index <= 0;
  nextBtn.disabled = index >= total - (portrait ? 1 : 2);
  setCaption(pages[index]?.dataset.caption ?? '', instantCaption);
}

flip.on('flip', (e) => {
  lastFlipAt = Date.now();
  onPage(e.data as number);
  if (autoTurning) autoTurning = false;
});
flip.on('changeState', (e) => {
  if (e.data !== 'read') lastFlipAt = Date.now();
});
flip.on('changeOrientation', () => onPage(flip.getCurrentPageIndex(), true));

/* ---------------- controls ---------------- */
// The hint fades once the reader turns a page themselves.
const dismissHint = () => hint.classList.add('gone');
flip.on('changeState', (e) => {
  if (e.data === 'user_fold') dismissHint();
});
prevBtn.addEventListener('click', () => (dismissHint(), flip.flipPrev()));
nextBtn.addEventListener('click', () => (dismissHint(), flip.flipNext()));
document.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable]')) return;
  if (e.key === 'ArrowRight') (dismissHint(), flip.flipNext());
  else if (e.key === 'ArrowLeft') (dismissHint(), flip.flipPrev());
  else if (e.key === 'Home') flip.flip(0);
  else if (e.key === 'End') flip.flip(total - 1);
});

// The header's "Contents" link opens the book at its contents instead of leaving the page.
const contentsIndex = pages.findIndex((p) => p.classList.contains('pg-contents'));
document.querySelector<HTMLAnchorElement>('.site-header a[href="/contents/"]')?.addEventListener('click', (e) => {
  if (contentsIndex < 0 || e.metaKey || e.ctrlKey) return;
  e.preventDefault();
  goTo(contentsIndex);
});

function goTo(index: number) {
  if (Math.abs(index - current) <= 2) flip.flip(index);
  else {
    // Long jumps: a quick riffle reads better than one giant page turn.
    void riffle(index, { quick: true });
  }
}

ribbon.addEventListener('click', () => goTo(lastReadPage() ?? newestPage));
const lr = lastReadPage();
if (lr != null) {
  const slug = Object.keys(chapterPages).find((s) => chapterPages[s] === lr);
  const page = pages[lr];
  ribbon.title = `Where you left off: ${page?.dataset.caption ?? slug}`;
}

/* ---------------- opening a chapter / following a contents line ---------------- */
let downX = 0;
let downY = 0;
bookEl.addEventListener('pointerdown', (e) => {
  downX = e.clientX;
  downY = e.clientY;
});

bookEl.addEventListener('click', (e) => {
  const target = e.target as HTMLElement;
  const moved = Math.hypot(e.clientX - downX, e.clientY - downY) > 8;
  const busy = flip.getState() !== 'read' || Date.now() - lastFlipAt < 350;

  const goto = target.closest<HTMLElement>('[data-goto]');
  if (goto) {
    e.preventDefault();
    if (!moved) goTo(Number(goto.dataset.goto));
    return;
  }

  const page = target.closest<HTMLElement>('.page');
  const href = page?.dataset.href;
  const link = target.closest<HTMLAnchorElement>('a[href]');
  if (link && !href) return; // ordinary links (colophon)
  if (!href) return;
  if (e.metaKey || e.ctrlKey || e.shiftKey) return; // let the browser open a new tab
  e.preventDefault();
  if (moved || busy) return;
  openChapter(link?.getAttribute('href') || href);
});

function openChapter(href: string) {
  session.set('vidhi:returnPage', String(current));
  stage.classList.add('opening');
  setTimeout(() => (location.href = href), reduceMotion ? 0 : 300);
}

// Back/forward cache: undo the "opening" state when the reader comes back.
window.addEventListener('pageshow', (e) => {
  if (e.persisted) stage.classList.remove('opening');
});

/* ---------------- the riffle ---------------- */
let riffling = false;
let cancelRiffle: (() => void) | null = null;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

/**
 * Thumb through the book quickly — motion-blurred spreads, the caption flickering through
 * titles — slowing down until the last page actually curls over onto `target`.
 */
async function riffle(target: number, { quick = false } = {}) {
  if (riffling) return;
  const portrait = flip.getOrientation() === 'portrait';
  const stepSize = portrait ? 1 : 2;
  const from = flip.getCurrentPageIndex();
  // Land with one real page turn: stop the riffle one turn before the target.
  const dir = target >= from ? 1 : -1;
  const approach = Math.max(0, Math.min(total - 1, target - dir * stepSize));

  if (reduceMotion || Math.abs(target - from) <= stepSize) {
    flip.flip(target);
    return;
  }

  riffling = true;
  let cancelled = false;
  cancelRiffle = () => (cancelled = true);
  wrap.classList.add('riffling');

  // Evenly spaced stops between here and the approach page.
  const count = quick ? Math.min(7, Math.abs(approach - from) / stepSize) : Math.min(16, Math.abs(approach - from) / stepSize);
  const stops: number[] = [];
  for (let i = 1; i <= count; i++) stops.push(Math.round(from + ((approach - from) * i) / count));

  const startBlur = quick ? 5 : 11;
  for (let i = 0; i < stops.length && !cancelled; i++) {
    const t = i / Math.max(1, stops.length - 1);
    const e = easeOutCubic(t);
    wrap.style.setProperty('--riffle-blur', `${(startBlur * (1 - e)).toFixed(2)}px`);
    wrap.style.setProperty('--riffle-skew', `${((Math.random() - 0.5) * 3 * (1 - e)).toFixed(2)}deg`);
    wrap.style.setProperty('--riffle-shift', `${(dir * -6 * (1 - e)).toFixed(1)}px`);
    wrap.classList.add('tick');
    flip.turnToPage(stops[i]);
    onPage(stops[i], true);
    await sleep(quick ? 45 + 60 * e : 55 + 210 * Math.pow(t, 2));
    wrap.classList.remove('tick');
  }

  wrap.style.setProperty('--riffle-blur', '0px');
  wrap.classList.remove('riffling');
  riffling = false;
  cancelRiffle = null;

  if (cancelled) {
    flip.turnToPage(target);
    onPage(target, true);
  } else {
    // The final, real page curl.
    autoTurning = true;
    if (dir > 0) flip.flipNext();
    else flip.flipPrev();
  }
  ribbon.classList.remove('swing');
  void ribbon.offsetWidth;
  ribbon.classList.add('swing');
}

// Any interaction skips the intro.
for (const ev of ['pointerdown', 'keydown', 'wheel'] as const) {
  window.addEventListener(ev, () => cancelRiffle?.(), { passive: true });
}

/* ---------------- first open ---------------- */
function parseHash(): number | null {
  const m = location.hash.match(/^#(?:p-)?(\d+)$/);
  if (m) return Math.min(total - 1, Number(m[1]));
  if (location.hash === '#contents' && contentsIndex >= 0) return contentsIndex;
  return null;
}

async function start() {
  onPage(0, true);
  const returnPage = session.get('vidhi:returnPage');
  session.del('vidhi:returnPage');
  const hashPage = parseHash();
  const target = lastReadPage() ?? newestPage;

  // Coming back from a chapter, or a direct link to a page: open straight there.
  const direct = returnPage != null ? Number(returnPage) : hashPage;
  if (direct != null) {
    flip.turnToPage(direct);
    onPage(direct, true);
    wrap.classList.remove('is-loading');
    return;
  }

  // The riffle plays once per visit.
  if (session.get('vidhi:riffled') || reduceMotion) {
    flip.turnToPage(target);
    onPage(target, true);
    wrap.classList.remove('is-loading');
    return;
  }
  session.set('vidhi:riffled', '1');

  // Fade in from a blur, then thumb through to the newest chapter (or where they left off).
  wrap.style.setProperty('--riffle-blur', '14px');
  wrap.classList.add('riffling');
  wrap.classList.remove('is-loading');
  await sleep(450);
  wrap.classList.remove('riffling');
  await riffle(target);
}

window.addEventListener('hashchange', () => {
  const p = parseHash();
  if (p != null) goTo(p);
});

// page-flip sizes itself after init; start once it has.
flip.on('init', () => void start());
