/*
 * The sideways Contents below the book.
 *
 * The section is made as tall as one screen plus the distance the row of cards has to travel,
 * and its inner panel is pinned (position: sticky). Scrolling down through it slides the row
 * left by exactly the distance scrolled, eased a little so it glides.
 */
import { Magnet, type Action, type Phase } from './magnet';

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
  let give = 0; // how far the stretch and bounce at the first card shift the row, px to the right
  // the cats' floor follows where the row is actually drawn (stretch and bounce included), so it
  // glides along with the cards instead of snapping when the bounce takes over
  const tellCats = () => rail!.dispatchEvent(new CustomEvent('rail:move', { detail: x - give }));
  let ticking = false;

  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const railTop = () => rail.getBoundingClientRect().top + scrollY;

  function measure() {
    travel = Math.max(0, track!.scrollWidth - innerWidth);
    // One screen as it is now, plus the travel: the page ends the moment the row does. On a phone
    // the pinned panel reaches under the address bar (as tall as the screen ever gets); sized by
    // the panel, the page had that much more to scroll after the last card while the bar showed,
    // and all it did was nudge the panel up. Sized by the screen, that same nudge happens during
    // the row's last stretch instead, so the end of the row is the end of the page. (Re-measured
    // as the bar comes and goes; the row's travel, and so the scroll it ends at, never changes.)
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
    tellCats(); // the cats walk along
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

  let rowV = 0; // how fast the row is moving to the right, px/s (for the bounce at the start)
  let rowT = 0;
  function frame() {
    const d = target - x;
    const before = x;
    x = reduceMotion || Math.abs(d) < 0.4 ? target : x + d * 0.14;
    const now = performance.now();
    if (rowT) rowV = ((before - x) / Math.max(1, now - rowT)) * 1000;
    rowT = now;
    draw();
    if (x !== target) requestAnimationFrame(frame);
    else {
      ticking = false;
      rowV = 0;
      rowT = 0;
    }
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

  /* Where you were. Phones restore the scroll position late (after the first frames), so the
     page does it itself, at once: leaving remembers it, coming back puts it back. */
  try {
    history.scrollRestoration = 'manual';
  } catch {}
  // How far along the row you were (not the raw scroll position: the book above changes height
  // as its fonts arrive, which would land you somewhere else along the row).
  addEventListener('pagehide', () => {
    try {
      sessionStorage.setItem('vidhi:homeY', String(Math.round(scrollY)));
      sessionStorage.setItem('vidhi:homeInto', String(Math.round(scrollY - railTop())));
    } catch {}
  });
  /* Safari on iPhone brings the page back from its cache at the very top (we've taken scroll
     restoration on ourselves), so put the row back there too, before the first frame. */
  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    let y = NaN;
    let into = NaN;
    try {
      y = Number(sessionStorage.getItem('vidhi:homeY') ?? NaN);
      into = Number(sessionStorage.getItem('vidhi:homeInto') ?? NaN);
    } catch {}
    if (!Number.isFinite(into) || !(y > innerHeight * 0.6) || Math.abs(scrollY - y) < 40) return;
    scrollTo(0, railTop() + into);
    read();
    x = target;
    draw();
  });
  {
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    let into = NaN;
    try {
      into = Number(sessionStorage.getItem('vidhi:homeInto') ?? NaN);
    } catch {}
    if (nav?.type === 'back_forward' && Number.isFinite(into)) {
      const place = () => {
        scrollTo(0, railTop() + into);
        read();
        x = target;
        draw();
      };
      place();
      // keep the row where it was while the fonts settle, unless you've started moving
      let moved = false;
      for (const ev of ['touchstart', 'wheel', 'keydown', 'mousedown'] as const) addEventListener(ev, () => (moved = true), { once: true, passive: true });
      document.fonts?.ready.then(() => !moved && requestAnimationFrame(() => !moved && place()));
    }
    document.documentElement.classList.remove('back-to-rail');
  }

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

  /* Opening a card: it glides up into the entry's heading (a shared page transition, picked up
     by the Reading Room in Base.astro).
     What glides is an exact copy, laid over the card as you leave, never the card itself: a page
     transition lifts its moving piece out of the picture of the rest of the page, and Chrome on
     Android reuses that picture for its back gesture. Lifting the card itself left a card-shaped
     hole there, which showed on the way back (the card vanishing, then popping in). */
  let opening: HTMLAnchorElement | null = null;
  let glider: HTMLElement | null = null;

  /* No link preview while you look: a browser shows a link's address in a bar at the bottom of
     the window whenever the mouse is over it, and here that bar sat right over the cats' garden.
     So while the mouse rests on a card its address is put aside, and it's back the moment any
     button goes down (and as the mouse leaves). A click, a Cmd/Ctrl- or middle-click and a
     right-click's "open in new tab" all see a real link, exactly as before; a phone (touch) and
     the keyboard are never touched. */
  let bare: HTMLAnchorElement | null = null;
  const dress = () => {
    if (!bare) return;
    if (bare.dataset.href) bare.setAttribute('href', bare.dataset.href);
    bare = null;
  };
  track.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const card = (e.target as HTMLElement).closest<HTMLAnchorElement>('a.rail-card');
    if (!card || card === bare) return;
    dress();
    const href = card.getAttribute('href');
    if (!href) return;
    card.dataset.href = href;
    card.removeAttribute('href');
    bare = card;
  });
  track.addEventListener('pointerout', (e) => {
    if (bare && !bare.contains(e.relatedTarget as Node | null)) dress();
  });
  addEventListener('pointerdown', dress, true); // before the click, and before any menu opens
  addEventListener('keydown', dress, true); // Tab should still reach it
  addEventListener('pagehide', dress);
  track.addEventListener('click', (e) => {
    const card = (e.target as HTMLElement).closest<HTMLAnchorElement>('a.rail-card');
    if (!card || e.button !== 0) return;
    // the entry's back button says "Contents", and comes back here (see read/[slug].astro)
    try {
      sessionStorage.setItem('vidhi:from', JSON.stringify({ path: new URL(card.href).pathname, from: 'contents' }));
    } catch {}
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    // On a phone or tablet the card doesn't glide: the page simply cross-fades to the entry.
    // A shared-element glide is a lot to ask of a phone browser, and Chrome's own back-gesture
    // handling on Android made it unreliable (cards gliding on some taps and not others).
    if (matchMedia('(pointer: coarse)').matches) return;
    opening = card;
    try {
      sessionStorage.setItem('vidhi:morph', new URL(card.href).pathname);
    } catch {}
  });
  addEventListener('pageswap', (e) => {
    const ev = e as Event & { viewTransition?: unknown };
    const card = opening;
    opening = null;
    dropGlider(); // never two
    if (!ev.viewTransition || !card) return;
    const r = card.getBoundingClientRect();
    const copy = card.cloneNode(true) as HTMLElement;
    copy.setAttribute('aria-hidden', 'true');
    copy.removeAttribute('href');
    copy.classList.remove('is-from', 'is-back');
    Object.assign(copy.style, {
      position: 'fixed',
      left: `${r.left}px`,
      top: `${r.top}px`,
      width: `${r.width}px`,
      height: `${r.height}px`,
      minHeight: '0',
      maxHeight: 'none',
      margin: '0',
      transform: 'none',
      transition: 'none',
      animation: 'none',
      zIndex: '5',
      pointerEvents: 'none',
      viewTransitionName: 'entry-sheet',
    });
    // in the pinned panel: styled just like the card, but outside the row, which is shifted with a
    // transform (inside it, a fixed position would be measured from the row, not the screen)
    (rail.querySelector('.rail-pin') ?? document.body).append(copy);
    glider = copy;
  });
  // The copy is cleared away when the page comes back, never as it's left: on a phone Chrome keeps
  // the page in its back/forward cache, and can put it away (pagehide) before it takes its picture
  // for the transition, so removing the copy then left nothing to glide (the card just faded with
  // the page, on some taps and not others). Lying exactly over the card, it's never seen meanwhile.
  function dropGlider() {
    glider?.remove();
    glider = null;
  }
  addEventListener('pageshow', () => {
    dropGlider();
    welcomeBack();
  });

  /* Back from reading, onto the Contents: the card you were reading gives a small lift and
     settles, so your eye finds it. Nothing is hidden first: on a phone the browser shows its own
     back animation over a snapshot of the page, and anything hidden would vanish and reappear. */
  function welcomeBack() {
    let from: string | null = null;
    try {
      from = sessionStorage.getItem('vidhi:lastRead');
      sessionStorage.removeItem('vidhi:lastRead');
    } catch {}
    if (!from || reduceMotion) return;
    setTimeout(() => {
      if (scrollY < railTop() - innerHeight * 0.4) return; // back on the book instead
      const card = [...track!.querySelectorAll<HTMLAnchorElement>('a.rail-card')].find((c) => new URL(c.dataset.href ?? c.href, location.href).pathname === from);
      if (!card) return;
      const r = card.getBoundingClientRect();
      if (r.right < 0 || r.left > innerWidth) return;
      card.classList.remove('is-from');
      void card.offsetWidth;
      card.classList.add('is-from');
      setTimeout(() => card.classList.remove('is-from'), 1200);
    }, 260);
  }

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

  /* The stretch: as you pull against the first card the row gives a little to the right, like
     a rubber band, and settles back when you let go. A spring follows the pull every frame, so
     the motion is continuous however unevenly the scroll events arrive. */
  let springX = 0; // where the row is drawn, px to the right
  let springV = 0; // its speed, px/s
  let springTo = 0; // where the pull wants it
  let springT = 0;
  let springing = false;
  const STIFF = 170; // the spring: firm enough to follow, damped so it never wobbles
  const DAMP = 2 * Math.sqrt(STIFF);
  // A fast arrival at the first card: the row carries on past it, slowing as it goes, then
  // the spring brings it back. Position and speed carry straight over, so there's no halt.
  let bounce: { t0: number; T: number; p0: number; v0: number; p1: number } | null = null;
  const springFrame = (t: number) => {
    const dt = Math.min(0.05, (t - (springT || t)) / 1000);
    springT = t;
    if (bounce) {
      bounce.t0 ||= t - 16.7; // its first frame already moves on (no still frame at the hand-off)
      const u = Math.min(1, (t - bounce.t0) / 1000 / bounce.T);
      const { T, p0, v0, p1 } = bounce;
      // cubic Hermite: from p0 at speed v0 to p1 at rest
      springX = (2 * u ** 3 - 3 * u ** 2 + 1) * p0 + (u ** 3 - 2 * u ** 2 + u) * T * v0 + (-2 * u ** 3 + 3 * u ** 2) * p1;
      springV = ((6 * u ** 2 - 6 * u) * p0 + (3 * u ** 2 - 4 * u + 1) * T * v0 + (-6 * u ** 2 + 6 * u) * p1) / T;
      if (u >= 1) {
        bounce = null;
        springV = 0;
      }
      track!.style.translate = `${springX.toFixed(2)}px 0`;
      give = springX;
      tellCats();
      requestAnimationFrame(springFrame);
      return;
    }
    springV += (STIFF * (springTo - springX) - DAMP * springV) * dt;
    springX += springV * dt;
    if (Math.abs(springTo - springX) < 0.05 && Math.abs(springV) < 0.5) {
      springX = springTo;
      springV = 0;
    }
    track!.style.translate = springX ? `${springX.toFixed(2)}px 0` : '';
    give = springX;
    tellCats();
    if (springX !== springTo || springV) requestAnimationFrame(springFrame);
    else springing = false;
  };
  const showPull = (stretch: number, cue: number) => {
    // in step with the pull, all the way to the moment it lets go (no plateau, no halt)
    springTo = reduceMotion ? 0 : 60 * stretch;
    if (!springing && springTo !== springX) {
      springing = true;
      springT = 0;
      requestAnimationFrame(springFrame);
    }
    rail.style.setProperty('--pull', cue.toFixed(3));
    rail.toggleAttribute('data-cue', cue > 0); // the cue comes up quickly and fades slowly
  };
  // Keep the stretch and cue in step with the magnet until they settle back to nothing.
  const watch = () => {
    clearTimeout(watching);
    const { stretch, cue } = magnet.look(performance.now());
    showPull(stretch, cue);
    if (stretch || cue) watching = window.setTimeout(watch, 90);
  };
  const land = (start: number) => {
    scrollTo(0, start);
    if (reduceMotion) return;
    // hand the row's remaining glide and its speed over to the bounce
    const v = performance.now() - rowT < 60 ? rowV : 0;
    const lag = x; // how far the row still had to go to reach the first card
    const p0 = springX - lag;
    x = target = 0;
    give = p0;
    draw();
    const v0 = springV + Math.max(0, v);
    const p1 = Math.min(44, v0 * 0.022); // how far past the card it carries on
    // the row stays exactly where it was drawn this frame (no jump), now held by the spring
    springX = p0;
    track!.style.translate = `${p0.toFixed(2)}px 0`;
    if (v0 >= 150 || p0 < -2) {
      const T = Math.min(0.42, Math.max(0.14, (2 * (p1 - p0)) / Math.max(v0, 1)));
      bounce = { t0: 0, T, p0, v0, p1 };
    }
    if (!springing) {
      springing = true;
      springT = 0;
      requestAnimationFrame(springFrame);
    }
  };
  /* Back to the book. Not the browser's smooth scroll: that starts from a standstill and then
     speeds up, which after the pull reads as a halt and then a lurch. This glide sets off already
     moving, the way the pull was going, and slows gently into the book. */
  let glideRaf = 0;
  const stopGlide = () => {
    cancelAnimationFrame(glideRaf);
    glideRaf = 0;
  };
  const glideToBook = () => {
    stopGlide();
    if (reduceMotion) return scrollTo(0, 0);
    const from = scrollY;
    let t0 = 0; // set on the first frame (a frame's time can be a little earlier than now)
    const dur = Math.min(1150, 700 + from * 0.2);
    const step = (t: number) => {
      t0 ||= t;
      const p = Math.min(1, (t - t0) / dur);
      scrollTo(0, from * Math.pow(1 - p, 1.8)); // eases out; starts at a moderate speed, not zero
      glideRaf = p < 1 ? requestAnimationFrame(step) : 0;
    };
    glideRaf = requestAnimationFrame(step);
  };
  // touching the page or a key takes over from the glide
  for (const ev of ['touchstart', 'keydown', 'mousedown'] as const) addEventListener(ev, stopGlide, { passive: true });
  const release = () => {
    releasing = true;
    clearTimeout(releaseTimer);
    releaseTimer = window.setTimeout(() => (releasing = false), 1600);
    watch();
    glideToBook();
  };

  /* An upward scroll of dy px from inside the row, by wheel or by finger: the magnet decides
     whether it moves on, stops on the first card, holds there or lets go to the book. */
  const pullUp = (now: number, dy: number, start: number, finger = false): Action => {
    const phase: Phase = scrollY > start + 0.5 ? (scrollY - dy >= start ? 'inside' : 'arrive') : 'edge';
    const action = magnet.up(now, dy, phase, !finger);
    if (action === 'pass') {
      const to = Math.max(start, scrollY - dy);
      scrollTo(0, to);
      if (to - start < 0.5) {
        land(start);
        magnet.arrived(now); // came to rest exactly on the first card
        watch();
      }
      return action;
    }
    if (action === 'land') land(start);
    else if (action === 'release') release();
    watch();
    return action;
  };

  /* Every vertical scroll from the start of the row on is ours, down as well as up. Chrome
     only lets a page hold back a scroll gesture (a trackpad swipe, a quick run of wheel
     notches) if it took the gesture's very first event: a swipe that began going down, or began
     below the row, and then came up could not be stopped, so it sailed past the first card and
     was snapped back (a visible pull-down). Taking them all means the first card always holds.
     We move the page ourselves, by exactly the amount asked; the row still glides, because it
     eases after the scroll position. */
  let freeUntil = 0; // a gesture we couldn't hold: let it carry on to the book, don't snap it back
  addEventListener(
    'wheel',
    (e) => {
      if (Math.abs(e.deltaY) < Math.abs(e.deltaX) || e.ctrlKey || !e.deltaY) return;
      // While gliding to the book, the rest of the upward scroll that started it rides along
      // (it would only jostle the glide); scrolling down takes back control.
      if (glideRaf) {
        if (e.deltaY > 0) stopGlide();
        else {
          if (e.cancelable) e.preventDefault();
          return;
        }
      }
      const now = performance.now();
      const start = railTop();
      if (scrollY < start - 1) return; // above the row: the browser scrolls (the book)
      const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight : 1;
      if (e.deltaY > 0) {
        // down: through the row; past its end (the foot of the page), the browser takes over
        if (scrollY >= start + travel - 0.5 || !e.cancelable) return;
        e.preventDefault();
        scrollTo(0, Math.min(start + travel, scrollY + e.deltaY * unit));
        return;
      }
      wheelUpAt = now;
      if (releasing) return;
      if (!e.cancelable) {
        freeUntil = now + 500; // Chrome won't let us hold this one
        return;
      }
      e.preventDefault();
      pullUp(now, -e.deltaY * unit, start);
    },
    { passive: false },
  );

  /* Phones and tablets: the same start, by finger. A browser won't let a page hold back a
     touch scroll once it's under way, so swipes through the row are ours: the page follows the
     finger (up and down, or sideways along the row), and after it lifts carries on with the
     swipe's speed, slowing like the phone's own fling. So the first card stops a fling, and
     pulling on past it stretches the row, shows the cue and lets go to the book, as on a
     trackpad. Above the row (the book) the browser scrolls as usual. */
  type Axis = 'x' | 'y';
  let touch: {
    id: number;
    x: number;
    y: number;
    axis: Axis | '';
    el: Element | null;
    trail: { t: number; d: number }[];
    done: boolean; // let go to the book: the rest of this swipe rides along
    stopped: boolean; // this touch caught a fling (a tap that stops the row isn't a click)
    held: boolean; // we held back some of its movement (so the browser may not see a tap)
  } | null = null;
  let flingRaf = 0;
  let flingV = 0; // the fling's speed now, px/s
  let noClickUntil = 0;
  const stopFling = () => {
    cancelAnimationFrame(flingRaf);
    flingRaf = 0;
  };
  // the years strip scrolls sideways on its own
  const ownsSideways = (el: Element | null) => !!el?.closest('.rail-years');
  // move the page d px on into the row (negative: back toward the first card)
  const fingerMove = (d: number, axis: Axis, now: number): Action | void => {
    const start = railTop();
    if (d > 0) {
      // down a swipe can carry on to the foot of the page; along the row it stops at its end
      const to = axis === 'y' ? scrollY + d : Math.min(start + travel, scrollY + d);
      if (to > scrollY) scrollTo(0, to);
    } else if (d < 0 && !releasing) return pullUp(now, -d, start, true);
  };
  const fling = (v: number, axis: Axis) => {
    v = clamp(v, -7000, 7000);
    if (Math.abs(v) < 80) return;
    let last = 0;
    const step = (t: number) => {
      const dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60;
      last = t;
      const d = v * dt;
      v *= Math.exp(-dt / 0.325); // the phones' own fling slows about like this
      flingV = v;
      const start = railTop();
      const from = scrollY;
      if (d < 0 && from + d <= start + 0.5) {
        flingRaf = 0;
        if (from > start + 0.5) {
          // the fling reaches the first card: it stops there, with the bounce
          land(start);
          magnet.arrived(performance.now());
          watch();
        }
        return;
      }
      scrollTo(0, axis === 'x' && d > 0 ? Math.min(start + travel, from + d) : from + d);
      const stuck = Math.abs(d) >= 1 && Math.abs(scrollY - from) < 0.5; // at the end of the row or page
      flingRaf = Math.abs(v) > 40 && !stuck ? requestAnimationFrame(step) : 0;
    };
    flingRaf = requestAnimationFrame(step);
  };
  addEventListener(
    'touchstart',
    (e) => {
      // a tap that stops a row still moving briskly isn't a click (on a slow drift, it is)
      const stopped = flingRaf !== 0 && Math.abs(flingV) > 300;
      stopFling();
      touch = null;
      const start = railTop();
      if (e.touches.length !== 1 || scrollY < start - 1 || scrollY > start + travel + 1) return;
      const t = e.touches[0];
      touch = { id: t.identifier, x: t.clientX, y: t.clientY, axis: '', el: e.target as Element, trail: [], done: false, stopped, held: false };
    },
    { passive: true },
  );
  addEventListener(
    'touchmove',
    (e) => {
      if (!touch) return;
      const t = [...e.changedTouches].find((c) => c.identifier === touch!.id);
      if (!t) return;
      if (e.touches.length !== 1) return void (touch = null); // a pinch: the browser's
      const dx = touch.x - t.clientX;
      const dy = touch.y - t.clientY;
      if (!touch.axis) {
        // Hold the swipe from its very first move: let even one go and Chrome starts its own scroll,
        // and the first card can't hold any more. (A tap whose wobble we held back is opened by
        // us when the finger lifts, below: Chrome would no longer count it as a tap.)
        if (e.cancelable && !ownsSideways(touch.el)) {
          e.preventDefault();
          touch.held = true;
        }
        if (Math.hypot(dx, dy) < 8) return;
        touch.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
        if ((touch.axis === 'x' && ownsSideways(touch.el)) || !e.cancelable) return void (touch = null);
        touch.x = t.clientX; // start from here, so the row doesn't jump by the slop
        touch.y = t.clientY;
        return;
      }
      if (e.cancelable) e.preventDefault();
      touch.x = t.clientX;
      touch.y = t.clientY;
      const now = performance.now();
      const d = touch.axis === 'y' ? dy : dx;
      touch.trail.push({ t: now, d });
      while (touch.trail.length > 2 && now - touch.trail[0].t > 120) touch.trail.shift();
      if (touch.done) return;
      if (fingerMove(d, touch.axis, now) === 'release') touch.done = true;
    },
    { passive: false },
  );
  const endTouch = (e: TouchEvent) => {
    if (!touch || ![...e.changedTouches].some((c) => c.identifier === touch!.id)) return;
    const { axis, trail, done, stopped, held, el } = touch;
    touch = null;
    if (axis || stopped) noClickUntil = performance.now() + 350;
    // A tap (no swipe): if we held back its little wobble, the browser won't click, so we do.
    if (!axis && !stopped && held && e.type === 'touchend' && e.cancelable) {
      const target = el?.closest<HTMLElement>('a[href], button');
      if (target) {
        e.preventDefault(); // and no second click from the browser
        target.click();
      }
      return;
    }
    if (!axis || done || e.type === 'touchcancel') return;
    // the swipe's speed over its last moments; none if the finger was held still before lifting
    const now = performance.now();
    const recent = trail.filter((s) => now - s.t < 100);
    if (recent.length < 2 || now - recent[recent.length - 1].t > 60) return;
    const span = recent[recent.length - 1].t - recent[0].t;
    if (span < 8) return;
    const v = (recent.slice(1).reduce((a, s) => a + s.d, 0) / span) * 1000;
    // pulling on the first card doesn't fling on up when the finger lifts
    if (v < 0 && scrollY <= railTop() + 0.5) return;
    fling(v, axis);
  };
  addEventListener('touchend', endTouch, { passive: false });
  addEventListener('touchcancel', endTouch, { passive: true });
  // the tap that ends a swipe, or stops a fling, doesn't open a card
  addEventListener(
    'click',
    (e) => {
      if (performance.now() < noClickUntil) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true,
  );

  /* Fast mouse wheels: the browser glides each notch and stacks the next onto it, so a spin
     can sail past the first card even though no single notch did. Catch it on the scroll. */
  function catchOvershoot() {
    const start = railTop();
    const now = performance.now();
    if (!releasing && now > freeUntil && lastY >= start - 0.5 && scrollY < start - 0.5 && now - wheelUpAt < 450) {
      land(start);
      magnet.arrived(performance.now());
      watch();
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
    const name = rail!.querySelector<HTMLElement>('[data-tag-name]')!;
    name.textContent = tag;
    name.lang = /[\u0900-\u097F]/.test(tag) ? 'hi' : ''; // a Hindi subject: see .rail-tag-name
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
