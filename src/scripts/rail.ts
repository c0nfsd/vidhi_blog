/*
 * The sideways Contents below the book.
 *
 * The section is made as tall as one screen plus the distance the row of cards has to travel,
 * and its inner panel is pinned (position: sticky). Scrolling down through it slides the row
 * left by exactly the distance scrolled, eased a little so it glides.
 */
const rail = document.querySelector<HTMLElement>('[data-rail]');
const track = rail?.querySelector<HTMLElement>('[data-rail-track]');

if (rail && track) {
  const hero = document.querySelector<HTMLElement>('.hero');
  const years = [...track.querySelectorAll<HTMLElement>('.rail-year')];
  const yearButtons = [...rail.querySelectorAll<HTMLButtonElement>('[data-year]')];
  let shownYear = '';
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let travel = 0; // how far the row moves, in px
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
  if (location.hash === '#contents') requestAnimationFrame(() => scrollTo({ top: railTop() }));

  rail.querySelector('[data-rail-top]')?.addEventListener('click', (e) => {
    e.preventDefault();
    scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    history.replaceState(null, '', location.pathname);
  });

  /* Keyboard: Tab brings an off-screen card into view; ← → step along the row. */
  rail.addEventListener('focusin', (e) => {
    const card = (e.target as HTMLElement).closest<HTMLElement>('.rail-card, .rail-outro a');
    if (!card) return;
    const item = card.closest<HTMLElement>('.rail-card, .rail-outro')!;
    const want = clamp(item.offsetLeft - innerWidth * 0.3, 0, travel);
    if (Math.abs(want - x) > 4) scrollTo({ top: railTop() + want });
  });

  const pinned = () => {
    const r = rail.getBoundingClientRect();
    return r.top <= 1 && r.bottom >= innerHeight - 1;
  };
  /* Trackpads: a sideways swipe moves the row just like scrolling down does. */
  rail.addEventListener(
    'wheel',
    (e) => {
      if (!pinned() || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      const px = e.deltaX * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerWidth : 1);
      // At either end, let the swipe go on to the browser.
      if ((px < 0 && target <= 0) || (px > 0 && target >= travel)) return;
      e.preventDefault();
      scrollBy(0, px);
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
    intro.textContent =
      order === 'newest'
        ? 'Every entry so far, from the latest back to the first.'
        : 'Every entry so far, from the first to the latest.';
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
  rail.querySelector('[data-tag-clear]')!.addEventListener('click', () => {
    history.replaceState(null, '', `${location.pathname}#contents`);
    filterTag('');
    if (atRail()) scrollTo({ top: railTop() });
  });
}
