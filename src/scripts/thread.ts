/*
 * The Contents' progress line: a thin blue thread along the bottom of the cats' garden.
 *
 * It follows the row's progress (--p on the rail, set by rail.ts) with a little weight, catching up
 * with a soft settle rather than snapping, and when you move quickly the freshest stretch of
 * thread lifts into a small ripple that runs out and lies flat again. Nothing else: it stays out
 * of the way. Drawn in SVG, in the site's own colours.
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
  }

  function measure() {
    W = host.clientWidth;
    svg.setAttribute('width', String(W));
    svg.setAttribute('height', String(LINE * 2));
    guide.setAttribute('d', `M 0 ${LINE} H ${W}`);
    X = progress() * W;
    V = 0;
    draw();
  }

  function frame(now: number) {
    raf = 0;
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    const target = progress() * W;
    if (still.matches) {
      X = target; V = 0; lift = 0;
    } else {
      // a soft spring: trails a touch, settles with the slightest overshoot
      const k = 160, c = 2 * Math.sqrt(k) * 0.7;
      V += ((target - X) * k - V * c) * dt;
      X += V * dt;
      lift += (Math.min(3, Math.abs(V) * 0.025) - lift) * Math.min(1, dt * 6);
      phase += dt * (4 + Math.abs(V) * 0.02);
    }
    draw();
    if (Math.abs(target - X) < 0.05 && Math.abs(V) < 0.5 && lift < 0.05) {
      X = target; V = 0; lift = 0; draw(); last = 0;
      return;
    }
    if (visible) raf = requestAnimationFrame(frame);
  }
  const wake = () => { if (!raf && visible) raf = requestAnimationFrame(frame); };

  // rail.ts moves --p as the row moves; follow along
  new MutationObserver(wake).observe(rail, { attributes: true, attributeFilter: ['style'] });
  new ResizeObserver(measure).observe(host);
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) wake();
  }).observe(host);
  measure();
}
