/* Reading Room behaviour: settings panel, red-tape ruler, focus mode, citation. */

type Settings = Record<string, string | number | boolean>;
interface VidhiReader {
  DEFAULTS: Settings;
  sharedApplied: boolean;
  get(): Settings;
  set(key: string, value: unknown): void;
  reset(): void;
  shareUrl(): string;
}
declare global {
  interface Window {
    VidhiReader: VidhiReader;
  }
}

const R = window.VidhiReader;
const room = document.getElementById('room')!;
const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel);
const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => [...root.querySelectorAll<T>(sel)];

/* ---------------- toast ---------------- */
const toastEl = $('.toast')!;
let toastTimer = 0;
function toast(msg: string) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 2200);
}
if (R.sharedApplied) toast('Shared reading setup applied');

/* ---------------- settings panel ---------------- */
const panel = $('#reader-panel')!;
const scrim = $('.panel-scrim')!;
const openBtn = $<HTMLButtonElement>('[data-open-panel]')!;

function fmt(key: string, v: unknown) {
  if (key === 'leading') return Number(v).toFixed(2);
  if (key === 'blur') return `${v}px`;
  if (key === 'dim' || key === 'frost' || key === 'hindi') return `${v}%`;
  if (key === 'width') return `${v}`;
  return `${v}`;
}

function syncPanel() {
  const s = R.get();
  for (const b of $$<HTMLButtonElement>('[data-set]', panel)) {
    b.setAttribute('aria-checked', String(s[b.dataset.set!] === b.dataset.value));
  }
  for (const r of $$<HTMLInputElement>('[data-range]', panel)) {
    const k = r.dataset.range!;
    r.value = String(s[k]);
    const out = $(`[data-out="${k}"]`, panel);
    if (out) out.textContent = fmt(k, s[k]);
  }
  for (const c of $$<HTMLInputElement>('[data-toggle]', panel)) c.checked = !!s[c.dataset.toggle!];
  // Blur/dim only matter when there is a backdrop
  panel.toggleAttribute('data-no-backdrop', s.backdrop === 'none');
}

function openPanel() {
  syncPanel();
  panel.hidden = false;
  scrim.hidden = false;
  requestAnimationFrame(() => {
    panel.classList.add('open');
    scrim.classList.add('open');
  });
  openBtn.setAttribute('aria-expanded', 'true');
  $<HTMLElement>('.panel-close', panel)?.focus();
}
function closePanel() {
  panel.classList.remove('open');
  scrim.classList.remove('open');
  openBtn.setAttribute('aria-expanded', 'false');
  setTimeout(() => {
    panel.hidden = true;
    scrim.hidden = true;
  }, 260);
  openBtn.focus();
}

openBtn.addEventListener('click', () => (panel.hidden ? openPanel() : closePanel()));
for (const el of $$('[data-close-panel]')) el.addEventListener('click', closePanel);

panel.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLButtonElement>('[data-set]');
  if (b) {
    R.set(b.dataset.set!, b.dataset.value);
    syncPanel();
  }
});
panel.addEventListener('input', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.dataset.range) {
    R.set(t.dataset.range, Number(t.value));
    const out = $(`[data-out="${t.dataset.range}"]`, panel);
    if (out) out.textContent = fmt(t.dataset.range, t.value);
  } else if (t.dataset.toggle) {
    R.set(t.dataset.toggle, t.checked);
    if (t.dataset.toggle === 'focus') updateFocus();
  }
});
$('[data-reset]', panel)!.addEventListener('click', () => {
  R.reset();
  syncPanel();
  toast('Reading settings reset');
});
$('[data-share]', panel)!.addEventListener('click', async () => {
  const url = R.shareUrl();
  try {
    await navigator.clipboard.writeText(url);
    toast('Link to your setup copied');
  } catch {
    prompt('Copy this link', url);
  }
});

/* Going back to the home page with a page transition: the heading is handed over, so it can
   shrink back into its Contents card (the reverse of opening; picked up in Base.astro). */
addEventListener('pageswap', (e) => {
  const ev = e as Event & { viewTransition?: unknown; activation?: { entry?: { url?: string } } | null };
  const to = ev.activation?.entry?.url;
  if (!ev.viewTransition || !to || new URL(to).pathname !== '/') return;
  const head = document.getElementById('entry-head');
  if (!head || head.getBoundingClientRect().bottom < 0) return; // read on past it: the page just fades
  head.style.viewTransitionName = 'entry-sheet';
  try {
    sessionStorage.setItem('vidhi:morphBack', location.pathname);
  } catch {}
});

// Returned to from the back/forward cache: the heading isn't handed over any more.
addEventListener('pageshow', (e) => {
  if (e.persisted) document.getElementById('entry-head')?.style.removeProperty('view-transition-name');
});

/* Leaving: the Contents greets you back at the card you were reading (see rail.ts). */
addEventListener('pagehide', () => {
  try {
    sessionStorage.setItem('vidhi:lastRead', location.pathname);
  } catch {}
});

/* ---------------- keyboard ---------------- */
const backLink = $<HTMLAnchorElement>('[data-back]')!;
function goBack() {
  if (document.referrer && new URL(document.referrer).origin === location.origin && history.length > 1) history.back();
  else location.href = backLink.href;
}
backLink.addEventListener('click', (e) => {
  e.preventDefault();
  goBack();
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!panel.hidden) closePanel();
  else goBack();
});

/* ---------------- red-tape ruler & progress ---------------- */
const prose = $('[data-prose]')!;
const blocks = $$(':scope > p, :scope > h2, :scope > h3, :scope > blockquote, :scope > ul, :scope > ol, :scope > img, :scope > hr', prose);
const ticksEl = $('.ruler-ticks')!;
const fill = $<HTMLElement>('.ruler-fill')!;
const topFill = $<HTMLElement>('.top-progress > div')!;

// One tick per paragraph/stanza, grouped so there are never more than ~40.
const MAX_TICKS = 40;
const group = Math.max(1, Math.ceil(blocks.length / MAX_TICKS));
const anchors = blocks.filter((_, i) => i % group === 0);
anchors.forEach((el, i) => {
  const li = document.createElement('li');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = el.matches('h2, h3') ? 'tick major' : 'tick';
  const label = (el.textContent || '').trim().slice(0, 60) || `Part ${i + 1}`;
  btn.setAttribute('aria-label', `Go to: ${label}`);
  btn.title = label;
  btn.addEventListener('click', () => el.scrollIntoView({ behavior: room.hasAttribute('data-calm') ? 'auto' : 'smooth', block: 'center' }));
  li.append(btn);
  ticksEl.append(li);
});
const tickBtns = $$<HTMLButtonElement>('.tick', ticksEl);

function progress() {
  const rect = prose.getBoundingClientRect();
  const total = rect.height - window.innerHeight * 0.5;
  return Math.min(1, Math.max(0, (window.innerHeight * 0.5 - rect.top) / Math.max(1, total)));
}

let raf = 0;
function onScroll() {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(() => {
    const p = progress();
    fill.style.transform = `scaleY(${p})`;
    topFill.style.transform = `scaleX(${p})`;
    const mid = window.innerHeight * 0.45;
    anchors.forEach((el, i) => tickBtns[i]?.classList.toggle('read', el.getBoundingClientRect().top < mid));
    room.classList.toggle('scrolled', window.scrollY > 80);
    updateBar();
    updateFocus();
  });
}
window.addEventListener('scroll', onScroll, { passive: true });
window.addEventListener('resize', onScroll);

/* ---------------- the bar: away while reading, back when you reach for it ---------------- */
let lastY = window.scrollY;
let upRun = 0; // how far you've scrolled back up, in one go
let downRun = 0; // how far you've scrolled down, in one go
let lastMove = 0;
let pointerAtTop = false;
function updateBar() {
  const y = window.scrollY;
  const dy = y - lastY;
  lastY = y;
  const now = performance.now();
  if (now - lastMove > 400) upRun = downRun = 0; // a pause starts a fresh movement
  lastMove = now;
  upRun = dy < 0 ? upRun - dy : 0;
  downRun = dy > 0 ? downRun + dy : 0;
  const atTop = y < 160; // the glass bar stays with the title until you're into the text
  let away = room.classList.contains('bar-away');
  if (atTop || !panel.hidden) away = false;
  else if (downRun > 60) away = true; // settled into reading (a small nudge doesn't hide it)
  else if (upRun > 48) away = false; // a deliberate scroll back up
  room.classList.toggle('bar-away', away);
}
// Tabbing into the bar brings it into view.
$('.room-bar')!.addEventListener('focusin', (e) => {
  if ((e.target as HTMLElement).matches(':focus-visible')) {
    room.classList.remove('bar-away');
    downRun = 0;
  }
});
// Pointing at the top edge brings it back (desktop). It doesn't pin it: scrolling on to read
// lets it go again, wherever the pointer rests.
window.addEventListener(
  'pointermove',
  (e) => {
    if (e.pointerType !== 'mouse') return;
    const near = e.clientY < 72;
    if (near === pointerAtTop) return;
    pointerAtTop = near;
    if (near) room.classList.remove('bar-away');
  },
  { passive: true },
);

/* ---------------- focus mode ---------------- */
function updateFocus() {
  if (!room.hasAttribute('data-focus')) {
    blocks.forEach((b) => b.classList.remove('in-focus'));
    return;
  }
  const mid = window.innerHeight * 0.45;
  let best: Element | null = null;
  let bestDist = Infinity;
  for (const b of blocks) {
    const r = b.getBoundingClientRect();
    const d = r.top <= mid && r.bottom >= mid ? 0 : Math.min(Math.abs(r.top - mid), Math.abs(r.bottom - mid));
    if (d < bestDist) {
      bestDist = d;
      best = b;
    }
  }
  blocks.forEach((b) => b.classList.toggle('in-focus', b === best));
}

onScroll();
