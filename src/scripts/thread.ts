/*
 * The Contents' progress line: a thin blue thread along the bottom of the cats' garden.
 *
 * It follows the row's progress (--p on the rail, set by rail.ts) with a little weight, catching up
 * with a soft settle rather than snapping, and when you move quickly the freshest stretch of
 * thread lifts into a small ripple that runs out and lies flat again. Nothing else: it stays out
 * of the way. Drawn in SVG, in the site's own colours.
 *
 * On a phone it also keeps to the bottom of the screen as the address bar slides away and back.
 * The browser tells us late, and all at once, so rather than jump the thread eases down (or up)
 * over half a second, gently at both ends, thinning to a whisper while it travels and coming back
 * to full as it lands: you see it settle into place, not a line sweep across the garden. Its place in the
 * CSS is where the screen ends with the bar showing; it only ever travels down from there. The
 * garden itself never moves: it's laid out for the whole ground, bar away (CatPlayground).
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
  // the drop: how far below its place in the CSS the line sits now; and the trip it's on, from
  // where to where, and how far along (0 to 1)
  let Y = 0, aim = 0, from = 0, trip = 1;
  const TRIP = 0.55; // seconds
  const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const pin = host.parentElement!;
  const GAP = 32; // the strip (12px, line at 6) plus the 20px the line keeps above the screen's edge
  /** how far down the line belongs right now: to the bottom of the screen as it is (innerHeight
   * follows the address bar), never past the panel's own bottom. offsetTop is the line's place in
   * the CSS, in the panel (it leaves out our own transform) */
  // how far down the panel's content reaches: on a phone the garden's ground hangs on below the
  // panel itself, to the bottom of the tallest the screen gets (ContentsRail, CatPlayground)
  const ground = pin.querySelector<HTMLElement>('.playground');
  const floor = () => Math.max(pin.clientHeight, ground ? ground.offsetTop + ground.offsetHeight : 0);
  const drop = () => {
    const top = host.offsetTop;
    return Math.max(0, Math.min(floor() - GAP - top, innerHeight - GAP - top));
  };
  /** how far the panel has been nudged up, at the very end of the row (rail.ts): the line goes
   * down with it at once, no glide, so it stays on the screen's bottom edge */
  const nudge = () => Math.max(0, -pin.getBoundingClientRect().top);
  let last = 0, raf = 0, visible = false;
  const progress = () => Number(rail.style.getPropertyValue('--p')) || 0;

  function draw() {
    const x = Math.max(0, Math.min(W, X));
    let d = `M 0 ${LINE}`;
    if (lift > 0.05) {
      const back = Math.min(x, 120);
      d += ` L ${(x - back).toFixed(1)} ${LINE}`;
      const dir = V >= 0 ? 1 : -1;
      for (let s = back; s >= 0; s -= 4) {
        const env = Math.exp(-s / 40) * (s / (s + 8));
        d += ` L ${(x - s).toFixed(1)} ${(LINE - lift * env * Math.sin(s / 13 - phase * dir)).toFixed(2)}`;
      }
    } else d += ` L ${x.toFixed(1)} ${LINE}`;
    line.setAttribute('d', d);
    end.setAttribute('cx', x.toFixed(1));
    end.setAttribute('cy', String(LINE));
    end.style.opacity = x > 1 ? '1' : '0';
    // the drop: carried down (or up) whole, and faint while it's on its way (the dip is level at
    // both ends of the trip, so it never snaps)
    const at = Math.min(Math.max(0, floor() - GAP - host.offsetTop), Y + nudge());
    host.style.transform = at > 0.05 ? `translateY(${at.toFixed(2)}px)` : '';
    const dip = trip < 1 ? Math.sin(Math.PI * trip) ** 2 * Math.min(1, Math.abs(aim - from) / 24) : 0;
    host.style.opacity = dip > 0.005 ? (1 - 0.78 * dip).toFixed(3) : '';
  }

  function measure() {
    W = host.clientWidth;
    svg.setAttribute('width', String(W));
    svg.setAttribute('height', String(LINE * 2));
    guide.setAttribute('d', `M 0 ${LINE} H ${W}`);
    X = progress() * W;
    V = 0;
    Y = aim = from = drop();
    trip = 1;
    draw();
  }

  function frame(now: number) {
    raf = 0;
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    const target = progress() * W, ty = drop();
    if (Math.abs(ty - aim) > 0.5) { from = Y; aim = ty; trip = 0; } // a new trip, from wherever it is
    if (still.matches) {
      X = target; V = 0; lift = 0; Y = aim = from = ty; trip = 1;
    } else {
      trip = Math.min(1, trip + dt / TRIP);
      Y = from + (aim - from) * ease(trip);
      // a soft spring: trails a touch, settles with the slightest overshoot
      const k = 160, c = 2 * Math.sqrt(k) * 0.7;
      V += ((target - X) * k - V * c) * dt;
      X += V * dt;
      lift += (Math.min(3, Math.abs(V) * 0.025) - lift) * Math.min(1, dt * 6);
      phase += dt * (4 + Math.abs(V) * 0.02);
    }
    draw();
    if (Math.abs(target - X) < 0.05 && Math.abs(V) < 0.5 && lift < 0.05 && trip >= 1) {
      X = target; V = 0; lift = 0; Y = aim; draw(); last = 0;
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
