/*
 * The sideways Contents below the book.
 *
 * The section is made as tall as one screen plus the distance the row of cards has to travel,
 * and its inner panel is pinned (position: sticky). Scrolling down through it slides the row
 * left by exactly the distance scrolled, eased a little so it glides.
 */
import { Magnet, type Phase } from './magnet';

const rail = document.querySelector<HTMLElement>('[data-rail]');
const track = rail?.querySelector<HTMLElement>('[data-rail-track]');

if (rail && track) {
  const hero = document.querySelector<HTMLElement>('.hero');
  const years = [...track.querySelectorAll<HTMLElement>('.rail-year')];
  const yearButtons = [...rail.querySelectorAll<HTMLButtonElement>('[data-year]')];
  let shownYear = '';
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let travel = 0; // how far the row moves, in px
  let lastY = scrollY; // scroll position at the previous scroll event
  let x = 0; // where the row is drawn now
  let target = 0; // where the scroll position says it should be
  let ticking = false;

  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const railTop = () => rail.getBoundingClientRect().top + scrollY;

  function measure() {
    travel = Math.max(0, track!.scrollWidth - innerWidth);
    rail!.style.height = `${innerHeight + travel}px`;
    // The thread runs from the first card to the last.
    const cards = [...track!.querySelectorAll<HTMLElement>('.rail-card:not(.is-out)')];
    if (cards.length) {
      const a = cards[0].offsetLeft - 40;
      const last = cards[cards.length - 1];
      track!.style.setProperty('--thread-from', `${a}px`);
      track!.style.setProperty('--thread-len', `${last.offsetLeft + last.offsetWidth + 40 - a}px`);
    }
    read();
    x = target;
    draw();
  }

  function read() {
    target = clamp(scrollY - railTop(), 0, travel);
    // The book eases back and the bar comes up as the section arrives.
    const vh = innerHeight;
    const arrive = clamp(1 - rail!.getBoundingClientRect().top / vh, 0, 1);
    rail!.style.setProperty('--enter', arrive.toFixed(3));
    hero?.style.setProperty('--exit', arrive.toFixed(3));
  }

  function draw() {
    track!.style.transform = `translate3d(${-x}px, 0, 0)`;
    rail!.style.setProperty('--p', travel ? (x / travel).toFixed(4) : '0');
    rail!.dispatchEvent(new CustomEvent('rail:move', { detail: x })); // the cats walk along
    // The big years drift a little slower than the cards, like they sit further back.
    let current = '';
    for (const y of years) {
      if (!y.offsetParent) continue; // a year hidden by a subject filter
      const left = y.offsetLeft - x;
      if (!current || left < innerWidth * 0.45) current = y.parentElement!.dataset.group!;
      const centre = y.offsetLeft + y.offsetWidth / 2 - x - innerWidth / 2;
      y.style.transform = `translateX(${(centre * 0.18).toFixed(1)}px)`;
    }
    // The year in view is marked in the bar.
    if (current !== shownYear) {
      shownYear = current;
      for (const b of yearButtons) b.setAttribute('aria-current', String(b.dataset.year === current));
      // keep it visible in the strip of years (narrow screens), without moving the page
      const btn = yearButtons.find((y) => y.dataset.year === current);
      const strip = btn?.parentElement;
      if (btn && strip && strip.scrollWidth > strip.clientWidth) {
        const l = btn.offsetLeft - strip.offsetLeft;
        if (l < strip.scrollLeft) strip.scrollLeft = l - 8;
        else if (l + btn.offsetWidth > strip.scrollLeft + strip.clientWidth)
          strip.scrollLeft = l + btn.offsetWidth - strip.clientWidth + 8;
      }
    }
  }

  function frame() {
    const d = target - x;
    x = reduceMotion || Math.abs(d) < 0.4 ? target : x + d * 0.14;
    draw();
    if (x !== target) requestAnimationFrame(frame);
    else ticking = false;
  }

  function onScroll() {
    catchOvershoot();
    read();
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(frame);
    }
  }

  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', measure);
  document.fonts?.ready.then(measure);
  measure();

  /* Getting here: the down arrow, the header's "contents", or #contents in the address. */
  function goToRail(e?: Event) {
    e?.preventDefault();
    scrollTo({ top: railTop(), behavior: reduceMotion ? 'auto' : 'smooth' });
    history.replaceState(null, '', '#contents');
  }
  for (const a of document.querySelectorAll<HTMLAnchorElement>('a[href="#contents"], a[href="/#contents"]')) {
    a.addEventListener('click', (e) => {
      if ((e as MouseEvent).metaKey || (e as MouseEvent).ctrlKey) return;
      goToRail(e);
    });
  }
  // Arriving at /#contents opens on the Contents — unless this is Back/Forward, where the
  // browser puts you back where you were (e.g. on the card you'd opened).
  const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  if (location.hash === '#contents' && nav?.type !== 'back_forward') {
    requestAnimationFrame(() => scrollTo({ top: railTop() }));
  }

  rail.querySelector('[data-rail-top]')?.addEventListener('click', (e) => {
    e.preventDefault();
    scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    history.replaceState(null, '', location.pathname);
  });

  /* Keyboard: Tab brings an off-screen card into view; ← → step along the row. */
  // Only for keyboard focus: a mouse press also focuses the card, and moving the row then would
  // slide the card out from under the pointer before the click lands.
  rail.addEventListener('focusin', (e) => {
    const card = (e.target as HTMLElement).closest<HTMLElement>('.rail-card, .rail-outro a');
    if (!card || !card.matches(':focus-visible')) return;
    const item = card.closest<HTMLElement>('.rail-card, .rail-outro')!;
    const left = item.offsetLeft - x;
    if (left >= 24 && left + item.offsetWidth <= innerWidth - 24) return; // already in view
    const want = clamp(item.offsetLeft - innerWidth * 0.3, 0, travel);
    scrollTo({ top: railTop() + want, behavior: reduceMotion ? 'auto' : 'smooth' });
  });

  /* Opening a card: the card itself grows into the entry's page (a shared page transition,
     picked up by the Reading Room in Base.astro). */
  track.addEventListener('click', (e) => {
    const card = (e.target as HTMLElement).closest<HTMLAnchorElement>('a.rail-card');
    if (!card || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    for (const c of track!.querySelectorAll<HTMLElement>('.rail-card')) c.style.viewTransitionName = '';
    card.style.viewTransitionName = 'entry-sheet';
    try {
      sessionStorage.setItem('vidhi:morph', new URL(card.href).pathname);
    } catch {}
  });
  // coming back (Back button): no card should still claim the shared name
  addEventListener('pageshow', () => {
    for (const c of track!.querySelectorAll<HTMLElement>('.rail-card')) c.style.viewTransitionName = '';
  });

  const pinned = () => {
    const r = rail.getBoundingClientRect();
    return r.top <= 2 && r.bottom >= innerHeight - 2;
  };
  /* The magnetic start: what an upward scroll does at the first card is decided in magnet.ts
     (tested in magnet.test.ts). In short: arriving stops there; a deliberate, continued scroll
     stretches the row, shows a cue and then lets go to the book; a single hard flick or spin
     never does; after the cue, a second separate scroll lets go at once. */
  const magnet = new Magnet();
  let wheelUpAt = 0; // the last upward wheel or trackpad scroll
  let releasing = false; // on the way back to the book, let everything through
  let releaseTimer = 0;
  let watching = 0;

  const showPull = (stretch: number, cue: number) => {
    track.style.translate = stretch ? `${(Math.sqrt(stretch) * 70).toFixed(1)}px 0` : '';
    rail.style.setProperty('--pull', cue.toFixed(3));
  };
  // Keep the stretch and cue in step with the magnet until they settle back to nothing.
  const watch = () => {
    clearTimeout(watching);
    const { stretch, cue } = magnet.look(performance.now());
    showPull(stretch, cue);
    if (stretch || cue) watching = window.setTimeout(watch, 90);
  };
  const land = (start: number) => scrollTo(0, start);
  const release = () => {
    releasing = true;
    clearTimeout(releaseTimer);
    releaseTimer = window.setTimeout(() => (releasing = false), 1600);
    watch();
    scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }); // back to the book
  };

  addEventListener(
    'wheel',
    (e) => {
      if (e.deltaY >= 0 || Math.abs(e.deltaY) < Math.abs(e.deltaX) || e.ctrlKey) return;
      const now = performance.now();
      wheelUpAt = now;
      if (releasing) return;
      const start = railTop();
      if (scrollY < start - 1 || scrollY > start + travel + 1) return; // not in the row
      const dy = -e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight : 1);
      const phase: Phase = scrollY > start + 0.5 ? (scrollY - dy >= start ? 'inside' : 'arrive') : 'edge';
      const action = magnet.up(now, dy, phase);
      e.preventDefault();
      if (action === 'pass') {
        // Move the page ourselves rather than letting the browser glide it: a glided notch
        // stacks onto the one before and, on a fast scroll, sails past the first card — the
        // whole panel slides down to show the book, then snaps back. Stepping exactly can't
        // overshoot, and the row itself still glides (it eases after the scroll position).
        scrollTo(0, Math.max(start, scrollY - dy));
        return;
      }
      if (action === 'land') land(start);
      else if (action === 'release') release();
      watch();
    },
    { passive: false },
  );

  /* Fast mouse wheels: the browser glides each notch and stacks the next onto it, so a spin
     can sail past the first card even though no single notch did. Catch it on the scroll. */
  function catchOvershoot() {
    const start = railTop();
    if (!releasing && lastY >= start - 0.5 && scrollY < start - 0.5 && performance.now() - wheelUpAt < 450) {
      land(start);
      magnet.arrived(performance.now());
    }
    if (releasing && scrollY < start - innerHeight * 0.7) releasing = false;
    if (scrollY > start + 40 && rail!.style.getPropertyValue('--pull') !== '0.000') {
      magnet.reset(); // scrolled on into the row: forget the cue
      watch();
    }
    lastY = scrollY;
  }

  /* Trackpads: a sideways swipe moves the row just like scrolling down does.
     While the row is on screen every sideways swipe is ours, right up to (and past) either end:
     handing the leftovers to the browser makes the page rubber-band sideways or start a
     back/forward swipe, which jolts the pinned bar. */
  rail.addEventListener(
    'wheel',
    (e) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; // mostly vertical: the browser scrolls
      const into = scrollY - railTop();
      if (into < -innerHeight * 0.6 || into > travel + 2) return; // the row is barely on screen
      e.preventDefault();
      const px = e.deltaX * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerWidth : 1);
      // A sideways swipe stays inside the row: it stops at the first card and at the end
      // (it can still pull the row in from just above).
      const start = railTop();
      const next = clamp(scrollY + px, Math.min(scrollY, start), start + travel);
      if (next !== scrollY) scrollTo(0, next);
    },
    { passive: false },
  );

  document.addEventListener('keydown', (e) => {
    if (!pinned() || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
    if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable]')) return;
    e.preventDefault();
    const step = Math.min(340, innerWidth * 0.8) * (e.key === 'ArrowRight' ? 1 : -1);
    scrollTo({ top: railTop() + clamp(target + step, 0, travel), behavior: reduceMotion ? 'auto' : 'smooth' });
  });

  /* ---------------- order, years, subjects ---------------- */
  const outro = track.querySelector<HTMLElement>('.rail-outro')!;
  const intro = rail.querySelector<HTMLElement>('[data-intro]')!;
  const outroLine = rail.querySelector<HTMLElement>('[data-outro]')!;
  const groups = () => [...track.querySelectorAll<HTMLElement>('.rail-group')];
  const atRail = () => scrollY >= railTop() - 2;

  let shownOrder: 'newest' | 'oldest' = 'newest';
  let shownTag = '';
  // The line under "Contents" says what's in the row and in which order.
  function setIntro() {
    const what = shownTag ? `Every entry on “${shownTag}”` : 'Every entry so far';
    intro.textContent =
      shownOrder === 'newest' ? `${what}, from the latest back to the first.` : `${what}, from the first to the latest.`;
  }
  function sortBy(order: 'newest' | 'oldest') {
    const dir = order === 'newest' ? -1 : 1;
    const sorted = groups().sort((a, b) => dir * (Number(a.dataset.group) - Number(b.dataset.group)));
    for (const g of sorted) {
      const cards = [...g.querySelectorAll<HTMLElement>('.rail-card')];
      cards.sort((a, b) => dir * (Number(a.dataset.n) - Number(b.dataset.n)));
      g.append(...cards);
      track!.insertBefore(g, outro);
    }
    // the year buttons follow the same order
    const nav = rail!.querySelector('.rail-years')!;
    yearButtons.sort((a, b) => dir * (Number(a.dataset.year) - Number(b.dataset.year)));
    nav.append(...yearButtons);
    for (const b of rail!.querySelectorAll<HTMLButtonElement>('[data-sort]')) {
      b.setAttribute('aria-pressed', String(b.dataset.sort === order));
    }
    shownOrder = order;
    setIntro();
    outroLine.textContent = outroLine.dataset[order] ?? '';
    shownYear = '';
    measure();
    if (atRail()) scrollTo({ top: railTop() }); // start again from the beginning of the row
  }
  for (const b of rail.querySelectorAll<HTMLButtonElement>('[data-sort]')) {
    b.addEventListener('click', () => {
      if (b.getAttribute('aria-pressed') !== 'true') sortBy(b.dataset.sort as 'newest' | 'oldest');
    });
  }

  for (const b of yearButtons) {
    b.addEventListener('click', () => {
      const marker = track!.querySelector<HTMLElement>(`[data-group="${b.dataset.year}"] .rail-year`);
      if (!marker) return;
      const want = clamp(marker.offsetLeft - Math.min(140, innerWidth * 0.12), 0, travel);
      scrollTo({ top: railTop() + want, behavior: reduceMotion ? 'auto' : 'smooth' });
    });
  }

  // Subjects: /?tag=law#contents shows only the entries with that subject.
  const tagBox = rail.querySelector<HTMLElement>('[data-tag-box]')!;
  const count = rail.querySelector<HTMLElement>('[data-count]')!;
  const allCount = count.textContent;
  function filterTag(tag: string) {
    const t = tag.toLowerCase();
    let shown = 0;
    for (const c of track!.querySelectorAll<HTMLElement>('.rail-card')) {
      const ok = !t || (JSON.parse(c.dataset.tags || '[]') as string[]).includes(t);
      c.classList.toggle('is-out', !ok);
      if (ok) shown++;
    }
    for (const g of groups()) {
      const empty = !g.querySelector('.rail-card:not(.is-out)');
      g.classList.toggle('is-empty', empty);
      yearButtons.find((b) => b.dataset.year === g.dataset.group)!.hidden = empty;
    }
    tagBox.hidden = !t;
    shownTag = tag;
    setIntro();
    rail!.querySelector('[data-tag-name]')!.textContent = tag;
    count.textContent = t ? `${shown} ${shown === 1 ? 'entry' : 'entries'}` : allCount;
    shownYear = '';
    measure();
  }
  const startTag = new URLSearchParams(location.search).get('tag');
  if (startTag) {
    filterTag(startTag);
    requestAnimationFrame(() => scrollTo({ top: railTop() }));
  }
  // Home (the header's house): back to how the page first opens — at the top, the Contents
  // unfiltered and newest first.
  window.addEventListener('vidhi:home', () => {
    history.replaceState(null, '', '/');
    scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    // rearrange once the row is out of sight
    const reset = () => {
      if (!tagBox.hidden) filterTag('');
      if (rail!.querySelector('[data-sort="newest"]')?.getAttribute('aria-pressed') !== 'true') sortBy('newest');
    };
    const t0 = performance.now();
    const wait = () => (!atRail() || performance.now() - t0 > 2000 ? reset() : requestAnimationFrame(wait));
    requestAnimationFrame(wait);
  });
  rail.querySelector('[data-tag-clear]')!.addEventListener('click', () => {
    history.replaceState(null, '', `${location.pathname}#contents`);
    filterTag('');
    if (atRail()) scrollTo({ top: railTop() });
  });
}
