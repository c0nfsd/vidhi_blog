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
const pages = [...document.querySelectorAll<HTMLElement>('[data-source] .page')];
// "new" is decided when the site is built; take it down once the entry is a month old, even if
// the site hasn't been rebuilt since.
for (const tab of document.querySelectorAll<HTMLElement>('[data-source] [data-new-until]')) {
  if (Number(tab.dataset.newUntil) < Date.now()) tab.remove();
}
const total = pages.length;
const newestPage = Number(book.dataset.newest) || 0;
const contentsPages = pages.flatMap((p, i) => (p.classList.contains('pg-contents') ? [i] : []));
const jumpContents = document.querySelector<HTMLButtonElement>('[data-jump="contents"]');
const jumpLatest = document.querySelector<HTMLButtonElement>('[data-jump="latest"]');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
// one page at a time on a phone, and on a tablet held upright (as Apple Books does): a two-page
// spread there is a short, wide strip with half the screen empty under it
const narrow = matchMedia('(max-width: 640px), (orientation: portrait) and (max-width: 1100px)');

function session(k: string, v?: string | null): string | null {
  try {
    if (v === undefined) return sessionStorage.getItem(k);
    if (v === null) sessionStorage.removeItem(k);
    else sessionStorage.setItem(k, v);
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
  // the quick jumps step aside when you're already there
  const shown = mode === 'spread' ? [view * 2, view * 2 + 1] : [view];
  const here = (jump: HTMLButtonElement | null, yes: boolean) => {
    if (!jump) return;
    jump.classList.toggle('is-here', yes);
    jump.tabIndex = yes ? -1 : 0;
    jump.setAttribute('aria-hidden', String(yes));
  };
  here(jumpContents, shown.some((p) => contentsPages.includes(p)));
  here(jumpLatest, shown.includes(newestPage));
  const first = pages[firstPageOf(view)];
  const text = first?.dataset.caption ?? '';
  const href = first?.dataset.href;
  const num = first?.dataset.num;
  const apply = () => {
    if (href) {
      const a = document.createElement('a');
      a.href = href;
      a.textContent = num ? `No. ${num} · ${text}` : text;
      a.title = a.textContent; // the full title, when the caption is cut short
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

  // Pick up where the hover left off: is the page already lifted, and is a corner folded?
  const grab = grabbedCorner(dir);
  const lifted = mode === 'spread' && book.dataset.peek === (dir > 0 ? 'next' : 'prev');
  const rest = lifted ? 9 : 4; // matches the hover lift in book.css
  // Turning from a folded corner, the sheet beneath was already showing — don't fade it in again.
  const fadeIn = !grab;

  const flap = document.createElement('div');
  flap.className = `sb-flap ${dir > 0 ? 'next' : 'prev'}${blur ? ` mblur-${blur}` : ''}`;
  let front: ReturnType<typeof makeFace>;
  let back: ReturnType<typeof makeFace>;
  let angles: [number, number];

  if (mode === 'spread') {
    if (dir > 0) {
      front = makeFace('front', pageCopy(from * 2 + 1, 'right'));
      back = makeFace('back', pageCopy(to * 2, 'left'));
      fill(slotR, pageCopy(to * 2 + 1, 'right'), fadeIn, duration);
      angles = [-rest, -176];
    } else {
      front = makeFace('front', pageCopy(from * 2, 'left'));
      back = makeFace('back', pageCopy(to * 2 + 1, 'right'));
      fill(slotL, pageCopy(to * 2, 'left'), fadeIn, duration);
      angles = [rest, 176];
    }
  } else if (dir > 0) {
    front = makeFace('front', pageCopy(from, 'right'));
    back = makeFace('back', blankPaper());
    fill(slotR, pageCopy(to, 'right'), fadeIn, duration);
    angles = [0, -180];
  } else {
    front = makeFace('front', pageCopy(to, 'right'));
    back = makeFace('back', blankPaper());
    angles = [-180, 0];
  }
  // The folded corner moves onto the turning leaf and unfurls as the page lifts away.
  // On a moving leaf the folded-back corner is simply missing (cut away with clip-path, so the
  // real page behind shows through); only the flap itself is painted.
  if (grab && !(mode === 'single' && dir < 0)) {
    const fold = document.createElement('div');
    fold.className = `sb-fold ${grab.corner}`;
    fold.style.width = fold.style.height = `${grab.px}px`;
    front.face.append(fold);
    // Real paper: the corner you pull by stays curled — even bends a little more — while the page
    // lifts, and relaxes only as the leaf turns edge-on (its front face is hidden past ~45%).
    // So the fold never visibly flattens back onto the page.
    const px = grab.px;
    const along: KeyframeAnimationOptions = { duration, easing: 'linear', fill: 'forwards' };
    const sizes = [
      { s: px, offset: 0 },
      { s: px * 1.08, offset: 0.2 },
      { s: px, offset: 0.36 },
      { s: 0, offset: 0.46 },
      { s: 0, offset: 1 },
    ];
    fold.animate(sizes.map(({ s, offset }) => ({ width: `${s}px`, height: `${s}px`, offset })), along);
    front.face.animate(sizes.map(({ s, offset }) => ({ clipPath: cornerCut(grab.corner, s), offset })), along);

    // On the sheet beneath, the exact patch the hover showed (paper + the flap's shade) is there at
    // the click, then goes with the flap: the shade is the flap's own shadow, so it lifts the
    // moment the leaf does (within the first few degrees) and never lingers at the corner.
    const under = document.createElement('div');
    under.className = `sb-under ${grab.corner}`;
    under.style.width = under.style.height = `${px}px`;
    (mode === 'spread' && dir < 0 ? slotL : slotR).append(under);
    under
      .animate([{ opacity: 1 }, { opacity: 0, offset: 0.09 }, { opacity: 0 }], { duration, easing: 'linear', fill: 'forwards' })
      .finished.then(() => under.remove(), () => under.remove());
  }
  flap.append(front.face, back.face);
  book.append(flap);
  setCurls(null);

  const [a0, a1] = angles;
  const mid = (a0 + a1) / 2;
  // Pulled by a top corner the leaf bows one way, by a bottom corner the other.
  const tilt = grab ? (grab.corner.startsWith('t') ? -3 : 3) : 0;
  const opts: KeyframeAnimationOptions = { duration, easing: EASE, fill: 'forwards' };
  const anim = flap.animate(
    [
      { transform: `rotateY(${a0}deg) rotateX(0deg) scaleY(1)` },
      { transform: `rotateY(${mid}deg) rotateX(${tilt}deg) scaleY(1.035)`, offset: 0.5 },
      { transform: `rotateY(${a1}deg) rotateX(0deg) scaleY(1)` },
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

/** A clip-path that trims a corner off a page along the fold's crease. */
function cornerCut(corner: 'tl' | 'bl' | 'tr' | 'br', px: number) {
  const c = `${px}px`;
  switch (corner) {
    case 'br':
      return `polygon(0 0, 100% 0, 100% calc(100% - ${c}), calc(100% - ${c}) 100%, 0 100%)`;
    case 'tr':
      return `polygon(0 0, calc(100% - ${c}) 0, 100% ${c}, 100% 100%, 0 100%)`;
    case 'tl':
      return `polygon(${c} 0, 100% 0, 100% 100%, 0 100%, 0 ${c})`;
    case 'bl':
      return `polygon(0 0, 100% 0, 100% 100%, ${c} 100%, 0 calc(100% - ${c}))`;
  }
}

/** The corner currently curled on the page about to turn, if any (e.g. 'br' = bottom-right). */
function grabbedCorner(dir: number): { corner: 'tl' | 'bl' | 'tr' | 'br'; px: number } | null {
  const side = mode === 'spread' && dir < 0 ? 'l' : 'r';
  for (const v of ['top', 'bot'] as const) {
    const px = parseFloat(book.style.getPropertyValue(`--curl-${side}-${v}`)) || 0;
    if (px > 0) return { corner: `${v === 'top' ? 't' : 'b'}${side}` as 'tl' | 'bl' | 'tr' | 'br', px };
  }
  return null;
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
// While the opening riffle plays, the first click or key press only skips it — it doesn't also
// turn the page (which used to carry readers one spread past the newest entry).
let introPlaying = false;
let swallowClick = false;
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
  if (!intro) cancelled = false; // the intro keeps a skip that arrived before it started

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
// Quick jumps: riffle back to the contents, or on to the latest entry.
for (const [btn, page] of [
  [jumpContents, contentsPages[0]],
  [jumpLatest, newestPage],
] as const) {
  if (!btn || page == null || page < 0) continue;
  btn.addEventListener('click', async () => {
    if (introPlaying) cancelled = true;
    btn.classList.add('go');
    jumpToPage(page);
    await sleep(700);
    btn.classList.remove('go');
  });
}

prevBtn.addEventListener('click', () => void run(() => turn(view - 1)));
nextBtn.addEventListener('click', () => void run(() => turn(view + 1)));

document.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable]')) return;
  if (introPlaying) {
    cancelled = true; // any key just skips the intro
    return;
  }
  if (hero.getBoundingClientRect().bottom < innerHeight * 0.5) return; // scrolled down to the contents
  if (e.key === 'ArrowRight') void run(() => turn(view + 1));
  else if (e.key === 'ArrowLeft') void run(() => turn(view - 1));
  else if (e.key === 'Home') jumpToPage(0);
  else if (e.key === 'End') jumpToPage(total - 1);
});



// Touch: swipe to turn. Any press also cuts the intro short.
let downX = 0;
let downY = 0;
let swiped = false;
book.addEventListener('pointerdown', (e) => {
  downX = e.clientX;
  downY = e.clientY;
  cancelled = true;
  // Each press starts clean: a swipe usually isn't followed by a click at all, so a flag left
  // over from the last gesture would otherwise swallow the next real tap.
  swiped = false;
  swallowClick = introPlaying;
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
  if (swallowClick) {
    swallowClick = false;
    e.preventDefault();
    return;
  }
  if (swiped) {
    swiped = false;
    return;
  }
  const target = e.target as HTMLElement;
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

// Hovering a page lifts it slightly, wherever the cursor is. Bring the pointer close to an outer
// corner (top or bottom) and that corner also curls up, deepening as the pointer closes in.
const CORNER_REACH = 0.3; // how close (in page widths) before a corner starts to lift
const CURLS = ['l-top', 'l-bot', 'r-top', 'r-bot'] as const;
type Curl = (typeof CURLS)[number];
function setCurls(active: Curl | null, px = 0) {
  for (const c of CURLS) book.style.setProperty(`--curl-${c}`, c === active ? `${Math.round(px)}px` : '0px');
}
book.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  const rect = book.getBoundingClientRect();
  const onLeft = mode === 'spread' && e.clientX < rect.left + rect.width / 2;
  const canTurn = onLeft ? view > 0 : view < viewCount() - 1;
  // The page under the cursor always lifts a touch (wherever it is on the page)...
  if (mode === 'spread' && canTurn) book.dataset.peek = onLeft ? 'prev' : 'next';
  else delete book.dataset.peek;
  // ...but only a corner within reach curls.
  if (!canTurn) return setCurls(null);

  const pageW = mode === 'spread' ? rect.width / 2 : rect.width;
  const cornerX = onLeft ? rect.left : rect.right;
  const top = Math.hypot((e.clientX - cornerX) / pageW, (e.clientY - rect.top) / pageW);
  const bot = Math.hypot((e.clientX - cornerX) / pageW, (e.clientY - rect.bottom) / pageW);
  const d = Math.min(top, bot);
  if (d > CORNER_REACH) return setCurls(null);

  const near = 1 - d / CORNER_REACH; // 0 at the edge of reach, 1 on the corner itself
  const size = pageW * (0.06 + 0.18 * near * near);
  setCurls(`${onLeft ? 'l' : 'r'}-${top < bot ? 'top' : 'bot'}` as Curl, size);
});
book.addEventListener('pointerleave', () => {
  delete book.dataset.peek;
  setCurls(null);
});

// On a chapter spread the caption is a link into the chapter.
captionEl.addEventListener('click', (e) => {
  const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href]');
  if (!a || e.metaKey || e.ctrlKey) return;
  e.preventDefault();
  open(a.getAttribute('href')!);
});

/** Leave the book for another page (an entry, the preface…): the book eases away first, and
 *  coming back opens it where you left it. Off-site links just go. */
function open(href: string) {
  if (!href.startsWith('/')) {
    location.href = href;
    return;
  }
  session('vidhi:returnPage', String(firstPageOf(view)));
  session('vidhi:from', JSON.stringify({ path: new URL(href, location.href).pathname, from: 'book' }));
  // On a touch screen, leave the book as it is: the page transition fades it out anyway, and the
  // phone's back gesture shows a snapshot of the page as it was left (a faded book there would
  // pop back in on return).
  if (reduceMotion || matchMedia('(pointer: coarse)').matches) {
    location.href = href;
    return;
  }
  hero.classList.add('opening');
  setTimeout(() => (location.href = href), 280);
}
/** Back from a page. Nothing is hidden on the way back (on a phone the browser shows its own
 *  back animation over a snapshot of the page, so anything hidden would vanish and reappear).
 *  Instead, once you're back, the book gives a small, gentle lift and settles: a nod hello. */
function welcomeBack() {
  if (reduceMotion) return;
  setTimeout(() => {
    hero.classList.remove('returning');
    void hero.offsetWidth; // (again, if it was already playing)
    hero.classList.add('returning');
    setTimeout(() => hero.classList.remove('returning'), 1100);
  }, 260);
}
window.addEventListener('pageshow', (e) => {
  if (!e.persisted) return;
  // left with the book eased away (with a mouse): it comes back the way it went
  if (hero.classList.contains('opening')) return hero.classList.remove('opening');
  // back on the book, not the Contents (Safari on iPhone shows the page at the top for a moment
  // even when it was left on the Contents: rail.ts puts it back, so go by where it was left)
  const left = Number(session('vidhi:homeY') ?? 0);
  if (left < innerHeight * 0.6 && scrollY < innerHeight * 0.5) welcomeBack();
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
  return null;
}
window.addEventListener('hashchange', () => {
  const p = parseHash();
  if (p != null) jumpToPage(p);
});

/* ---------------- first open ---------------- */
// The opening: the first spread, blurred like a book coming into focus, then a thumb through
// to the newest chapter.
async function intro() {
  const target = viewOfPage(newestPage);
  render(0);
  book.style.setProperty('--intro-blur', '12px');
  book.classList.add('is-intro');
  void book.offsetWidth;
  book.classList.remove('is-loading');
  cancelled = false;
  introPlaying = true;
  await sleep(380);
  await riffle(target, { intro: true });
  introPlaying = false;
  book.classList.remove('is-intro');
}

async function start() {
  const fresh = session('vidhi:fresh'); // the header's home button: start over
  session('vidhi:fresh', null);
  const returnPage = session('vidhi:returnPage');
  session('vidhi:returnPage', null);
  const direct = fresh ? null : returnPage != null ? Number(returnPage) : parseHash();
  const target = viewOfPage(newestPage); // always open on the newest chapter

  if (direct != null) {
    render(viewOfPage(direct));
    book.classList.remove('is-loading');
    if (returnPage != null) welcomeBack(); // back from an entry opened in the book
    return;
  }
  if (!fresh && (session('vidhi:riffled') || reduceMotion || location.hash === '#contents')) {
    render(target);
    book.classList.remove('is-loading');
    return;
  }
  session('vidhi:riffled', '1');
  if (reduceMotion) {
    render(target);
    book.classList.remove('is-loading');
    return;
  }
  await run(intro);
}

/** Wait for a smooth scroll back to the top to finish (or give up after a while). */
function reachTop(limit = 1600): Promise<void> {
  return new Promise((done) => {
    const t0 = performance.now();
    const check = () => (scrollY < 4 || performance.now() - t0 > limit ? done() : requestAnimationFrame(check));
    check();
  });
}

// Home, pressed while already here: glide up, let the book fade, and open it afresh.
window.addEventListener('vidhi:home', async () => {
  session('vidhi:fresh', null);
  if (introPlaying) return; // it's already opening
  cancelled = true; // stop any long jump in progress
  await reachTop();
  if (reduceMotion) {
    render(viewOfPage(newestPage));
    return;
  }
  await run(async () => {
    book.classList.add('is-loading');
    await sleep(520);
    await intro();
  });
});

void start();
