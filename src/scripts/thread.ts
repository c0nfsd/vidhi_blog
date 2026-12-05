/*
 * The Contents' progress line: a thin blue thread along the bottom of the cats' garden.
 *
 * It follows the row's progress (--p on the rail, set by rail.ts) with a little weight, catching up
 * with a soft settle rather than snapping, and when you move quickly the freshest stretch of
 * thread lifts into a small ripple that runs out and lies flat again. Nothing else: it stays out
 * of the way. Drawn in SVG, in the site's own colours.
 *
 * On a phone it also keeps to the bottom of the screen as the address bar slides away and back.
 * The browser tells us late, and all at once, so rather than jump the thread is lowered (or
 * raised) on a spring, like a thread let down by its ends: the middle trails, bowing a little,
 * then it settles. Its place in the CSS is where the screen ends with the bar showing; it only
 * ever travels down from there, over the garden's open ground (CatPlayground).
 */

const NS = 'http://www.w3.org/2000/svg';
const rail = document.querySelector<HTMLElement>('[data-rail]');
const host = rail?.querySelector<HTMLElement>('[data-thread]');

if (rail && host) thread(rail, host);

function thread(rail: HTMLElement, host: HTMLElement) {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const LINE = 6; // the line's height inside the strip, px from the top (room above for the ripple)
  const el = <K extends keyof SVGElementTagNameMap>(tag: K, cls: string, parent: Element) => {
    const e = document.createElementNS(NS, tag);
    e.setAttribute('class', cls);
    parent.appendChild(e);
    return e;
  };
  const svg = el('svg', 'thread', host);
  const guide = el('path', 'thread-guide', svg);
  const line = el('path', 'thread-line', svg);
  const end = el('circle', 'thread-end', svg);
  end.setAttribute('r', '1.6');

  let W = 0;
  let X = 0, V = 0, lift = 0, phase = 0;
  // the drop: how far below its place in the CSS the line sits now, and how fast it's moving
  let Y = 0, VY = 0;
  const pin = host.parentElement!;
  const GAP = 32; // the strip (12px, line at 6) plus the 20px the line keeps above the screen's edge
  /** how far down the line belongs right now: to the bottom of the screen as it is (innerHeight
   * follows the address bar), never past the panel's own bottom. offsetTop is the line's place in
   * the CSS, in the panel (it leaves out our own transform) */
  const drop = () => {
    const top = host.offsetTop;
    return Math.max(0, Math.min(pin.clientHeight - GAP - top, innerHeight - GAP - top));
  };
  let last = 0, raf = 0, visible = false;
  const progress = () => Number(rail.style.getPropertyValue('--p')) || 0;

  function draw() {
    const x = Math.max(0, Math.min(W, X));
    // while it's being lowered (or raised) the middle trails the ends: a shallow bow
    const bow = Math.max(-5, Math.min(5, -VY * 0.014));
    const sag = (at: number) => (Math.abs(bow) < 0.05 || !W ? 0 : bow * Math.sin((Math.PI * at) / W));
    const y = (at: number, up = 0) => (LINE + sag(at) - up).toFixed(2);
    let d = `M 0 ${LINE}`;
    if (lift > 0.05) {
      const back = Math.min(x, 120);
      for (let at = 16; at < x - back; at += 16) d += ` L ${at.toFixed(1)} ${y(at)}`;
      d += ` L ${(x - back).toFixed(1)} ${y(x - back)}`;
      const dir = V >= 0 ? 1 : -1;
      for (let s = back; s >= 0; s -= 4) {
        const env = Math.exp(-s / 40) * (s / (s + 8));
        d += ` L ${(x - s).toFixed(1)} ${y(x - s, lift * env * Math.sin(s / 13 - phase * dir))}`;
      }
    } else {
      if (Math.abs(bow) >= 0.05) for (let at = 16; at < x; at += 16) d += ` L ${at.toFixed(1)} ${y(at)}`;
      d += ` L ${x.toFixed(1)} ${y(x)}`;
    }
    line.setAttribute('d', d);
    let g = `M 0 ${LINE}`;
    if (Math.abs(bow) >= 0.05) for (let at = 16; at < W; at += 16) g += ` L ${at} ${y(at)}`;
    guide.setAttribute('d', g + ` L ${W} ${LINE}`);
    end.setAttribute('cx', x.toFixed(1));
    end.setAttribute('cy', y(x));
    end.style.opacity = x > 1 ? '1' : '0';
    host.style.transform = Y > 0.05 ? `translateY(${Y.toFixed(2)}px)` : '';
  }

  function measure() {
    W = host.clientWidth;
    svg.setAttribute('width', String(W));
    svg.setAttribute('height', String(LINE * 2));
    X = progress() * W;
    V = 0;
    Y = drop();
    VY = 0;
    draw();
  }

  function frame(now: number) {
    raf = 0;
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    const target = progress() * W, ty = drop();
    if (still.matches) {
      X = target; V = 0; lift = 0; Y = ty; VY = 0;
    } else {
      // lowered on a spring a little looser than the row's: a soft glide, the faintest bounce
      const ky = 90, cy = 2 * Math.sqrt(ky) * 0.74;
      VY += ((ty - Y) * ky - VY * cy) * dt;
      Y += VY * dt;
      // a soft spring: trails a touch, settles with the slightest overshoot
      const k = 160, c = 2 * Math.sqrt(k) * 0.7;
      V += ((target - X) * k - V * c) * dt;
      X += V * dt;
      lift += (Math.min(3, Math.abs(V) * 0.025) - lift) * Math.min(1, dt * 6);
      phase += dt * (4 + Math.abs(V) * 0.02);
    }
    draw();
    if (Math.abs(target - X) < 0.05 && Math.abs(V) < 0.5 && lift < 0.05 && Math.abs(ty - Y) < 0.1 && Math.abs(VY) < 0.5) {
      X = target; V = 0; lift = 0; Y = ty; VY = 0; draw(); last = 0;
      return;
    }
    if (visible) raf = requestAnimationFrame(frame);
  }
  const wake = () => { if (!raf && visible) raf = requestAnimationFrame(frame); };

  // rail.ts moves --p as the row moves; follow along
  new MutationObserver(wake).observe(rail, { attributes: true, attributeFilter: ['style'] });
  new ResizeObserver(measure).observe(host);
  // the address bar sliding: the screen's height changes, and the panel doesn't
  const onScreen = () => wake();
  addEventListener('resize', onScreen);
  addEventListener('scroll', onScreen, { passive: true });
  visualViewport?.addEventListener('resize', onScreen);
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) wake();
  }).observe(host);
  measure();
}
