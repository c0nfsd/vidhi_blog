/*
 * The sketchbook on the home page.
 *
 * Every page exists once as HTML in .sb-source. The book shows a two-page spread (one page on
 * narrow screens) by copying pages into the left/right halves. A turn is a single leaf rotating
 * about the spine: its front is the page being turned, its back the page that lands on the other
 * side, while the page beneath fades up. During the opening riffle the leaves turn fast with a
 * horizontal motion blur, slowing until the last one settles on the newest chapter.
 */

const hero = document.querySelector<HTMLElement>('[data-stage]')!;
const book = document.querySelector<HTMLElement>('[data-book]')!;
const slotL = book.querySelector<HTMLElement>('[data-slot="left"]')!;
const slotR = book.querySelector<HTMLElement>('[data-slot="right"]')!;
const captionEl = document.querySelector<HTMLElement>('[data-book-caption]')!;
const prevBtn = document.querySelector<HTMLButtonElement>('[data-prev]')!;
const nextBtn = document.querySelector<HTMLButtonElement>('[data-next]')!;
const ribbon = document.querySelector<HTMLButtonElement>('[data-ribbon]')!;
const pages = [...document.querySelectorAll<HTMLElement>('[data-source] .page')];
const total = pages.length;
const chapterPages: Record<string, number> = JSON.parse(book.dataset.chapters || '{}');
const newestPage = Number(book.dataset.newest) || 0;
const contentsPage = pages.findIndex((p) => p.classList.contains('pg-contents'));
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const narrow = matchMedia('(max-width: 640px)');

function session(k: string, v?: string | null): string | null {
  try {
    if (v === undefined) return sessionStorage.getItem(k);
    if (v === null) sessionStorage.removeItem(k);
    else sessionStorage.setItem(k, v);
  } catch {}
  return null;
}

function lastReadPage(): number | null {
  try {
    const last = JSON.parse(localStorage.getItem('vidhi:last') || 'null');
    if (last && chapterPages[last.slug] != null) return chapterPages[last.slug];
  } catch {}
  return null;
}

/* ---------------- views: a spread (two pages) or, on phones, a single page ---------------- */
type Mode = 'spread' | 'single';
let mode: Mode = narrow.matches ? 'single' : 'spread';
let view = 0;

const viewCount = () => (mode === 'spread' ? Math.ceil(total / 2) : total);
const viewOfPage = (p: number) => (mode === 'spread' ? Math.floor(p / 2) : p);
const firstPageOf = (v: number) => (mode === 'spread' ? v * 2 : v);

function pageCopy(i: number, side: 'left' | 'right'): HTMLElement {
  const src = pages[i];
  const el = src ? (src.cloneNode(true) as HTMLElement) : document.createElement('div');
  if (!src) el.className = 'page pg-blank';
  el.classList.add(side === 'left' ? 'as-left' : 'as-right');
  el.removeAttribute('aria-hidden');
  return el;
}
function blankPaper(): HTMLElement {
  const el = document.createElement('div');
  el.className = 'page pg-blank as-left';
  return el;
}

function fill(slot: HTMLElement, el: HTMLElement | null, fadeIn = false, dur = 700) {
  slot.replaceChildren(...(el ? [el] : []));
  slot.classList.remove('sb-in');
  if (fadeIn) {
    slot.style.setProperty('--sb-dur', `${dur}ms`);
    void slot.offsetWidth;
    slot.classList.add('sb-in');
  }
}

function render(v: number) {
  view = Math.max(0, Math.min(viewCount() - 1, v));
  book.dataset.mode = mode;
  if (mode === 'spread') {
    fill(slotL, pageCopy(view * 2, 'left'));
    fill(slotR, pageCopy(view * 2 + 1, 'right'));
  } else {
    fill(slotL, null);
    fill(slotR, pageCopy(view, 'right'));
  }
  onView(true);
}

/* ---------------- caption & controls state ---------------- */
let captionTimer = 0;
function onView(instant = false) {
  prevBtn.disabled = view <= 0;
  nextBtn.disabled = view >= viewCount() - 1;
  const first = pages[firstPageOf(view)];
  const text = first?.dataset.caption ?? '';
  const href = first?.dataset.href;
  const num = first?.dataset.num;
  const apply = () => {
    if (href) {
      const a = document.createElement('a');
      a.href = href;
      a.textContent = num ? `Ch. ${num} · ${text}` : text;
      captionEl.replaceChildren(a);
    } else captionEl.textContent = text;
    captionEl.classList.remove('fade');
  };
  clearTimeout(captionTimer);
  if (instant) return apply();
  captionEl.classList.add('fade');
  captionTimer = window.setTimeout(apply, 180);
}

/* ---------------- turning a leaf ---------------- */
const EASE = 'cubic-bezier(.45,.05,.25,1)';

function makeFace(cls: 'front' | 'back', page: HTMLElement) {
  const face = document.createElement('div');
  face.className = `sb-face ${cls}`;
  const shade = document.createElement('div');
  shade.className = 'sb-shade';
  face.append(page, shade);
  return { face, shade };
}

async function turn(to: number, { duration = 900, blur = 0 }: { duration?: number; blur?: 0 | 1 | 2 } = {}) {
  to = Math.max(0, Math.min(viewCount() - 1, to));
  if (to === view) return;
  const dir = to > view ? 1 : -1;
  const from = view;
  if (reduceMotion) {
    render(to);
    return;
  }

  const flap = document.createElement('div');
  flap.className = `sb-flap ${dir > 0 ? 'next' : 'prev'}${blur ? ` mblur-${blur}` : ''}`;
  let front: ReturnType<typeof makeFace>;
  let back: ReturnType<typeof makeFace>;
  let angles: [number, number];

  if (mode === 'spread') {
    if (dir > 0) {
      front = makeFace('front', pageCopy(from * 2 + 1, 'right'));
      back = makeFace('back', pageCopy(to * 2, 'left'));
      fill(slotR, pageCopy(to * 2 + 1, 'right'), true, duration);
      angles = [-4, -176];
    } else {
      front = makeFace('front', pageCopy(from * 2, 'left'));
      back = makeFace('back', pageCopy(to * 2 + 1, 'right'));
      fill(slotL, pageCopy(to * 2, 'left'), true, duration);
      angles = [4, 176];
    }
  } else if (dir > 0) {
    front = makeFace('front', pageCopy(from, 'right'));
    back = makeFace('back', blankPaper());
    fill(slotR, pageCopy(to, 'right'), true, duration);
    angles = [0, -180];
  } else {
    front = makeFace('front', pageCopy(to, 'right'));
    back = makeFace('back', blankPaper());
    angles = [-180, 0];
  }
  flap.append(front.face, back.face);
  book.append(flap);

  const [a0, a1] = angles;
  const mid = (a0 + a1) / 2;
  const opts: KeyframeAnimationOptions = { duration, easing: EASE, fill: 'forwards' };
  const anim = flap.animate(
    [
      { transform: `rotateY(${a0}deg) scaleY(1)` },
      { transform: `rotateY(${mid}deg) scaleY(1.035)`, offset: 0.5 },
      { transform: `rotateY(${a1}deg) scaleY(1)` },
    ],
    opts,
  );
  const settling = mode === 'single' && dir < 0; // the page swings back in and lies flat
  front.shade.animate([{ opacity: settling ? 0.9 : 0 }, { opacity: 0.85 }, { opacity: settling ? 0 : 1 }], opts);
  back.shade.animate([{ opacity: 1 }, { opacity: 0.8 }, { opacity: 0 }], opts);
  if (mode === 'single' && dir > 0) {
    flap.animate([{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], opts);
  }

  view = to;
  onView();
  await anim.finished.catch(() => {});

  if (mode === 'spread') {
    if (dir > 0) fill(slotL, pageCopy(to * 2, 'left'));
    else fill(slotR, pageCopy(to * 2 + 1, 'right'));
  } else if (dir < 0) {
    fill(slotR, pageCopy(to, 'right'));
  }
  flap.remove();
}

/** Run turns one at a time; a request made during a turn waits, and only the latest is kept. */
let turning = false;
let queued: (() => Promise<void>) | null = null;
async function run(task: () => Promise<void>) {
  if (turning) {
    queued = task;
    return;
  }
  turning = true;
  try {
    await task();
  } finally {
    turning = false;
  }
  if (queued) {
    const next = queued;
    queued = null;
    await run(next);
  }
}

/* ---------------- riffles (the intro, and long jumps) ---------------- */
let cancelled = false;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function riffle(target: number, { intro = false } = {}) {
  target = Math.max(0, Math.min(viewCount() - 1, target));
  const from = view;
  const distance = Math.abs(target - from);
  if (!distance) return;
  if (distance === 1 || reduceMotion) return turn(target);

  const steps = Math.min(intro ? 10 : 4, distance - 1);
  const stops: number[] = [];
  for (let i = 1; i <= steps; i++) stops.push(Math.round(from + ((target - from) * i) / (steps + 1)));
  cancelled = false;

  for (let i = 0; i < stops.length; i++) {
    if (cancelled) break;
    const t = i / Math.max(1, stops.length - 1);
    if (intro) book.style.setProperty('--intro-blur', `${(9 * Math.pow(1 - t, 1.6)).toFixed(2)}px`);
    const duration = intro ? 150 + 230 * t * t : 160 + 80 * t;
    const blur = (t < 0.45 ? 2 : t < 0.85 ? 1 : 0) as 0 | 1 | 2;
    await turn(stops[i], { duration, blur });
  }
  book.style.setProperty('--intro-blur', '0px');
  if (cancelled) render(target);
  else await turn(target, { duration: intro ? 1000 : 850 });
}

function jumpToPage(pageIndex: number) {
  const v = viewOfPage(pageIndex);
  void run(() => (Math.abs(v - view) > 1 ? riffle(v) : turn(v)));
}

/* ---------------- input ---------------- */
prevBtn.addEventListener('click', () => void run(() => turn(view - 1)));
nextBtn.addEventListener('click', () => void run(() => turn(view + 1)));

document.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable]')) return;
  if (e.key === 'ArrowRight') void run(() => turn(view + 1));
  else if (e.key === 'ArrowLeft') void run(() => turn(view - 1));
  else if (e.key === 'Home') jumpToPage(0);
  else if (e.key === 'End') jumpToPage(total - 1);
});

ribbon.addEventListener('click', (e) => {
  e.stopPropagation();
  jumpToPage(lastReadPage() ?? newestPage);
  ribbon.classList.remove('swing');
  void ribbon.offsetWidth;
  ribbon.classList.add('swing');
});

// The header's "contents" opens the book at its contents.
document.querySelector<HTMLAnchorElement>('.site-header a[href="/contents/"]')?.addEventListener('click', (e) => {
  if (contentsPage < 0 || e.metaKey || e.ctrlKey) return;
  e.preventDefault();
  jumpToPage(contentsPage);
});

// Touch: swipe to turn. Any press also cuts the intro short.
let downX = 0;
let downY = 0;
let swiped = false;
book.addEventListener('pointerdown', (e) => {
  downX = e.clientX;
  downY = e.clientY;
  cancelled = true;
});
book.addEventListener('pointerup', (e) => {
  const dx = e.clientX - downX;
  if (e.pointerType !== 'mouse' && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(e.clientY - downY)) {
    swiped = true;
    void run(() => turn(view + (dx < 0 ? 1 : -1)));
  }
});

// Clicking the book: links open chapters, contents lines jump, otherwise left half = back, right half = forward.
book.addEventListener('click', (e) => {
  if (swiped) {
    swiped = false;
    return;
  }
  const target = e.target as HTMLElement;
  if (target.closest('[data-ribbon]')) return;
  const goto = target.closest<HTMLElement>('[data-goto]');
  if (goto) {
    e.preventDefault();
    jumpToPage(Number(goto.dataset.goto));
    return;
  }
  const link = target.closest<HTMLAnchorElement>('a[href]');
  if (link) {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    open(link.getAttribute('href')!);
    return;
  }
  const rect = book.getBoundingClientRect();
  const x = (e.clientX - rect.left) / rect.width;
  const back = mode === 'spread' ? x < 0.5 : x < 0.3;
  void run(() => turn(view + (back ? -1 : 1)));
});

// Hovering an outer half lifts that page slightly, inviting a turn.
book.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse' || mode !== 'spread') return;
  const rect = book.getBoundingClientRect();
  book.dataset.peek = (e.clientX - rect.left) / rect.width < 0.5 ? 'prev' : 'next';
});
book.addEventListener('pointerleave', () => delete book.dataset.peek);

// On a chapter spread the caption is a link into the chapter.
captionEl.addEventListener('click', (e) => {
  const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href]');
  if (!a || e.metaKey || e.ctrlKey) return;
  e.preventDefault();
  open(a.getAttribute('href')!);
});

function open(href: string) {
  if (!href.startsWith('/read/')) {
    location.href = href;
    return;
  }
  session('vidhi:returnPage', String(firstPageOf(view)));
  hero.classList.add('opening');
  setTimeout(() => (location.href = href), reduceMotion ? 0 : 280);
}
window.addEventListener('pageshow', (e) => {
  if (e.persisted) hero.classList.remove('opening');
});

// Switching between phone and desktop widths keeps your place.
narrow.addEventListener('change', () => {
  const page = firstPageOf(view);
  mode = narrow.matches ? 'single' : 'spread';
  render(viewOfPage(page));
});

function parseHash(): number | null {
  const m = location.hash.match(/^#p?(\d+)$/);
  if (m) return Math.min(total - 1, Math.max(0, Number(m[1]) - 1)); // #12 = printed page 12
  if (location.hash === '#contents' && contentsPage >= 0) return contentsPage;
  return null;
}
window.addEventListener('hashchange', () => {
  const p = parseHash();
  if (p != null) jumpToPage(p);
});

/* ---------------- first open ---------------- */
async function start() {
  const returnPage = session('vidhi:returnPage');
  session('vidhi:returnPage', null);
  const direct = returnPage != null ? Number(returnPage) : parseHash();
  const target = viewOfPage(lastReadPage() ?? newestPage);

  if (direct != null) {
    render(viewOfPage(direct));
    book.classList.remove('is-loading');
    return;
  }
  if (session('vidhi:riffled') || reduceMotion) {
    render(target);
    book.classList.remove('is-loading');
    return;
  }
  session('vidhi:riffled', '1');

  // Open on the first spread, blurred like a book coming into focus, then thumb through.
  render(0);
  book.style.setProperty('--intro-blur', '12px');
  book.classList.add('is-intro');
  void book.offsetWidth;
  book.classList.remove('is-loading');
  await sleep(380);
  await run(() => riffle(target, { intro: true }));
  book.classList.remove('is-intro');
  ribbon.classList.add('swing');
}

void start();
