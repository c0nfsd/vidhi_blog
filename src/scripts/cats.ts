/*
 * The cats on the Contents' floor.
 *
 * A few ink-sketched cats live on the line that runs along the bottom of the Contents. While you
 * move through the row they trot along beside you (the floor and its few props drift past); when
 * you stop they go about their own business: wander, sit, wash, nap. Pet one and a small heart
 * rises; wake a sleeper; flick the reel of red tape and somebody will chase it.
 *
 * Everything is drawn here in SVG, in the site's own ink and paper, so it follows the theme.
 */

const NS = 'http://www.w3.org/2000/svg';
const scene = document.querySelector<HTMLElement>('[data-cats]');
const rail = document.querySelector<HTMLElement>('[data-rail]');

type State = 'stand' | 'walk' | 'sit' | 'groom' | 'sleep' | 'chase' | 'love';
type Coat = 'ink' | 'paper' | 'collar';

interface Cat {
  root: SVGGElement;
  body: SVGGElement;
  walkBody: SVGGElement;
  sitBody: SVGGElement;
  head: SVGGElement;
  tailUp: SVGPathElement;
  tailDown: SVGPathElement;
  legs: SVGLineElement[];
  eyes: SVGGElement;
  shut: SVGGElement;
  awake: SVGGElement;
  curl: SVGGElement;
  x: number;
  hop: number; // height of a pounce, px
  dir: 1 | -1;
  state: State;
  until: number; // when the current state ends (ms)
  tx: number; // where it's walking to
  phase: number; // walk cycle
  sit: number; // 0 standing … 1 sitting (eased)
  blinkAt: number;
  zAt: number;
  pounces: number;
}

if (scene && rail) {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  scene.append(svg);
  const floor = el('g', { class: 'cats-floor' });
  const actors = el('g', { class: 'cats-actors' });
  const fx = el('g', { class: 'cats-fx' });
  svg.append(floor, actors, fx);

  let W = 0; // scene width, px
  let H = 0;
  const GROUND = () => H; // the floor is the bottom edge (the progress line just below)

  /* ---------------- helpers ---------------- */
  function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, parent?: Element) {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    parent?.append(n);
    return n;
  }
  const rand = (a: number, b: number) => a + Math.random() * (b - a);
  const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

  /* ---------------- the floor: a few things drifting past, slower than the cards ---------------- */
  const WORLD = 1500; // the props repeat every this many px
  const props: { x: number; draw: (g: SVGGElement) => void }[] = [
    { x: 90, draw: tuft },
    { x: 260, draw: books },
    { x: 420, draw: tuft },
    { x: 610, draw: inkwell },
    { x: 760, draw: stone },
    { x: 905, draw: tuft },
    { x: 1080, draw: cup },
    { x: 1270, draw: tuft },
    { x: 1390, draw: stone },
  ];
  function tuft(g: SVGGElement) {
    el('path', { d: 'M-4 0q1-5 -1-8 M0 0q0-6 2-10 M3 0q1-4 4-6', class: 'ln faint' }, g);
  }
  function stone(g: SVGGElement) {
    el('path', { d: 'M-6 0q0-4 5-4.5q6 0 7 4.5z', class: 'ln faint fill' }, g);
  }
  function books(g: SVGGElement) {
    el('rect', { x: -15, y: -6, width: 30, height: 6, rx: 1, class: 'ln fill' }, g);
    el('rect', { x: -12, y: -11.5, width: 26, height: 5.5, rx: 1, class: 'ln fill' }, g);
    el('rect', { x: -14, y: -16.5, width: 24, height: 5, rx: 1, class: 'ln fill' }, g);
    el('path', { d: 'M-11 -3h5 M-8 -8.7h4 M-10 -13.8h6', class: 'ln faint' }, g);
    el('path', { d: 'M7 -14.5v6.5l1.4-1.3 1.4 1.3v-6.5', class: 'tape' }, g); // a red ribbon marker
  }
  function inkwell(g: SVGGElement) {
    el('path', { d: 'M-6 0v-6q0-2 2-2.6v-2h8v2q2 .6 2 2.6v6z', class: 'ln fill' }, g);
    el('path', { d: 'M1 -11 L10 -30 q2 -3 1 1 L3 -10', class: 'ln faint' }, g); // the quill
  }
  function cup(g: SVGGElement) {
    el('path', { d: 'M-6 -8h11l-1.5 8h-8z', class: 'ln fill' }, g);
    el('path', { d: 'M5 -6.5q3.5 0 3 2.5t-4 1.5', class: 'ln' }, g);
    el('path', { d: 'M-2 -11q-1.5-2 0-4 M1.5 -11q-1.5-2 0-4', class: 'ln faint steam' }, g);
  }
  const propEls: SVGGElement[] = [];
  for (const copy of [0, 1]) {
    for (const p of props) {
      const g = el('g', {}, floor);
      p.draw(g);
      g.dataset.x = String(p.x + copy * WORLD);
      propEls.push(g);
    }
  }
  let drift = 0; // how far the floor has drifted, px
  function placeFloor() {
    const off = ((drift % WORLD) + WORLD) % WORLD;
    for (const g of propEls) {
      let x = Number(g.dataset.x) - off;
      if (x < -40) x += WORLD * 2;
      g.setAttribute('transform', `translate(${x.toFixed(1)} ${GROUND()})`);
      g.style.display = x > W + 40 ? 'none' : '';
    }
  }

  /* ---------------- a cat ---------------- */
  // Drawn facing right, feet on y = 0, about 40 px long.
  function makeCat(coat: Coat, x: number, state: State): Cat {
    const root = el('g', { class: `cat coat-${coat}` }, actors);
    el('rect', { x: -18, y: -38, width: 44, height: 40, class: 'hit' }, root); // easier to tap
    const awake = el('g', { class: 'awake' }, root);
    const tailUp = el('path', { d: 'M-11 -14C-18 -15 -21 -21 -19 -27c.6-2 2.2-3 3.2-2.4', class: 'ln tail' }, awake);
    const legs = [0, 1, 2, 3].map(() => el('line', { class: 'ln leg' }, awake));
    const body = el('g', {}, awake);
    const walkBody = el('g', {}, body);
    el('path', { d: 'M-12 -12C-13 -19 -4 -21 4 -20c7 .5 10 4 9 8-1 3.5-7 4.5-13 4.5s-11.5-1-12-4.5z', class: 'ln fill' }, walkBody);
    if (coat === 'paper') el('path', { d: 'M-6 -18.5q3 2 1 5 M-1 -19.5q3 2.5 .5 5.5', class: 'ln faint' }, walkBody); // a tabby's stripes
    // sitting upright: a pear, haunch at the bottom, chest up to the neck
    const sitBody = el('g', {}, body);
    el('path', { d: 'M-11 0C-15 -6 -11 -15 -4 -19.5-.5 -22 5.5 -22.5 8 -18.5 10 -14 9.5 -6 7.5 0z', class: 'ln fill' }, sitBody);
    el('path', { d: 'M-9 -2.5C-8.5 -9 -2 -11 .5 -5', class: 'ln faint' }, sitBody);
    el('path', { d: 'M5.4 -9V-.2', class: 'ln leg' }, sitBody); // the near front leg
    if (coat === 'paper') el('path', { d: 'M-7 -13q3 1.6 1.6 4.6 M-3 -16.5q3 1.6 1.6 4.6', class: 'ln faint' }, sitBody);
    const tailDown = el('path', { d: 'M-10.5 -1.4C-5 1.8 6 1.8 11.5 -1.6', class: 'ln tail' }, awake); // round the paws
    const head = el('g', {}, awake);
    el(
      'path',
      {
        d: 'M7.6 -20.5C7 -25 8 -27 9 -28.5L9.5 -33.5 13 -29Q15 -29.6 17 -29L20.5 -33 20.6 -27.5C22 -25 22 -19 19.5 -16.5 17 -14.5 11 -14.5 8.8 -16.5 7.8 -17.6 7.5 -19 7.6 -20.5Z',
        class: 'ln fill',
      },
      head,
    );
    el('path', { d: 'M21 -20.4l4 -1 M21 -19l4 .7', class: 'ln whisker' }, head);
    const eyes = el('g', { class: 'eyes' }, head);
    el('circle', { cx: 12.4, cy: -22.3, r: 1 }, eyes);
    el('circle', { cx: 17, cy: -22.3, r: 1 }, eyes);
    const shut = el('g', { class: 'shut' }, head);
    el('path', { d: 'M11.2 -22q1.2 -1.2 2.4 0 M15.8 -22q1.2 -1.2 2.4 0', class: 'ln' }, shut); // content ^^
    if (coat === 'collar') el('path', { d: 'M9.4 -16.6q4.6 2.6 9.6 0', class: 'tape collar' }, head);

    const curl = el('g', { class: 'curl' }, root);
    const loaf = el('g', { class: 'breath' }, curl);
    el('path', { d: 'M-13 -1C-10 3 6 3 9 1', class: 'ln tail' }, loaf);
    el('path', { d: 'M-14 0C-15 -9 -8 -15 1 -15c8 0 14 5 14 11 0 3-2 4-5 4z', class: 'ln fill' }, loaf);
    if (coat === 'paper') el('path', { d: 'M-5 -13q2.5 2.5 0 5.5 M0 -14q2.5 2.5 0 5.5', class: 'ln faint' }, loaf);
    el('path', { d: 'M5.6 -9.5L6.2 -14.2 9.4 -11.4 M11.8 -11.6 15 -14 15.4 -9', class: 'ln fill' }, loaf);
    el('path', { d: 'M5 -5c0-5 3-6.5 5.5-6.5S15.8 -9 15.8 -5.5 13 0 10.4 0 5 -2 5 -5z', class: 'ln fill' }, loaf);
    el('path', { d: 'M10.6 -5.4q1.4 1.1 2.8 0', class: 'ln' }, loaf);
    if (coat === 'collar') el('path', { d: 'M5.6 -2.4q2 2.2 5 2.4', class: 'tape collar' }, loaf);

    return {
      root, body, walkBody, sitBody, head, tailUp, tailDown, legs, eyes, shut, awake, curl,
      x, hop: 0, dir: Math.random() < 0.5 ? 1 : -1, state, until: performance.now() + rand(1500, 4000),
      tx: x, phase: rand(0, 6), sit: state === 'sit' ? 1 : 0, blinkAt: performance.now() + rand(1000, 4000),
      zAt: 0, pounces: 0,
    };
  }

  /** Lays out a cat's limbs for its state at time t. */
  function draw(c: Cat, t: number) {
    const asleep = c.state === 'sleep';
    c.awake.style.opacity = asleep ? '0' : '1';
    c.curl.style.opacity = asleep ? '1' : '0';
    const y = GROUND() - c.hop;
    c.root.setAttribute('transform', `translate(${c.x.toFixed(1)} ${y.toFixed(1)}) scale(${c.dir} 1)`);
    if (asleep) {
      const b = 1 + Math.sin(t / 700) * 0.03;
      c.curl.firstElementChild!.setAttribute('transform', `translate(0 0) scale(1 ${b.toFixed(3)})`);
      return;
    }

    const moving = c.state === 'walk' || c.state === 'chase';
    const s = c.sit;
    // standing ↔ sitting: the body swaps shape halfway, while the head and legs move smoothly
    const bob = moving ? Math.abs(Math.sin(c.phase)) * 0.8 : 0;
    c.body.setAttribute('transform', `translate(0 ${-bob})`);
    c.walkBody.style.display = s < 0.5 ? '' : 'none';
    c.sitBody.style.display = s < 0.5 ? 'none' : '';

    let hx = -8 * s;
    let hy = -6 * s - bob;
    let tilt2 = 0;
    if (c.state === 'groom') {
      const k = Math.max(0, Math.sin(t / 260));
      hx += 1.5 * k;
      hy += 4 * k;
      tilt2 = 14 * k;
    } else if (c.state === 'love') {
      tilt2 = Math.sin(t / 60) * 1.5; // a purr
    } else if (!moving) {
      tilt2 = Math.sin(t / 1400) * 4;
    }
    c.head.setAttribute('transform', `translate(${hx.toFixed(2)} ${hy.toFixed(2)}) rotate(${tilt2.toFixed(1)} 14 -18)`);

    // legs: front pair, back pair
    const L = 10;
    const hips: [number, number, number][] = [
      [8, -10, 0],
      [10, -10, Math.PI],
      [-8, -10, Math.PI],
      [-10, -10, 0],
    ];
    hips.forEach(([hx0, hy0, off], i) => {
      const leg = c.legs[i];
      let x1 = hx0, y1 = hy0 - bob, x2: number, y2: number;
      if (moving) {
        const a = Math.sin(c.phase + off) * 0.5;
        const lift = Math.max(0, Math.cos(c.phase + off)) * 2;
        x2 = x1 + Math.sin(a) * L;
        y2 = Math.min(0, y1 + Math.cos(a) * L - lift + bob);
      } else {
        x2 = x1;
        y2 = 0;
      }
      if (s > 0.01) {
        if (i < 2) {
          // front legs stand straight under the chest
          const fx = 4 + i * 2.4;
          x1 = x1 + (fx - x1) * s;
          y1 = y1 + (-9 - y1) * s;
          x2 = x2 + (fx - x2) * s;
          let lift = 0;
          if (c.state === 'groom' && i === 1) lift = Math.max(0, Math.sin(t / 260)) * 6; // a paw up to wash
          y2 = y2 * (1 - s) - lift;
        } else {
          // back legs fold away under the haunch
          x2 = x2 + (x1 + 2 - x2) * s;
          y2 = y2 + (y1 - y2) * s;
        }
      }
      leg.setAttribute('x1', x1.toFixed(2));
      leg.setAttribute('y1', y1.toFixed(2));
      leg.setAttribute('x2', x2.toFixed(2));
      leg.setAttribute('y2', y2.toFixed(2));
    });

    // the tail: up and swaying when standing, round the feet when sitting
    const sway = moving ? Math.sin(c.phase * 0.5) * 6 : Math.sin(t / 900) * 9 - 4;
    c.tailUp.setAttribute('transform', `rotate(${sway.toFixed(1)} -11 -14)`);
    c.tailUp.style.opacity = String(1 - s);
    c.tailDown.style.opacity = String(s);

    // eyes: a blink now and then; shut while being petted
    const blink = t > c.blinkAt && t < c.blinkAt + 140;
    if (t > c.blinkAt + 140) c.blinkAt = t + rand(2200, 6000);
    const shut = blink || c.state === 'love';
    c.eyes.style.opacity = shut ? '0' : '1';
    c.shut.style.opacity = shut ? '1' : '0';
  }

  /* ---------------- the reel of red tape ---------------- */
  const ball = { x: 0, y: 0, vx: 0, vy: 0, spin: 0, g: el('g', { class: 'reel' }, actors) };
  el('circle', { r: 9, class: 'hit' }, ball.g);
  el('circle', { r: 4.6, class: 'reel-body' }, ball.g);
  el('path', { d: 'M-2.4 -1.6a3 3 0 0 1 4.6 .4 M-1.6 1.8a2.6 2.6 0 0 0 3.6 -.6', class: 'reel-line' }, ball.g);
  function kick(vx: number, vy = -2.6) {
    ball.vx = vx;
    ball.vy = vy;
  }

  /* ---------------- the cats ---------------- */
  let cats: Cat[] = [];
  function populate() {
    for (const c of cats) c.root.remove();
    const few = W < 640;
    cats = few
      ? [makeCat('ink', W * 0.28, 'sit'), makeCat('collar', W * 0.72, 'sleep')]
      : [makeCat('ink', W * 0.18, 'sit'), makeCat('paper', W * 0.5, 'stand'), makeCat('collar', W * 0.82, 'sleep')];
    ball.x = few ? W * 0.5 : W * 0.66;
    ball.vx = ball.vy = 0;
  }

  function choose(c: Cat, t: number) {
    const r = Math.random();
    if (c.state === 'sleep') {
      c.state = 'sit';
      c.sit = 1;
      c.until = t + rand(2000, 4000);
      return;
    }
    const sleeping = cats.some((o) => o.state === 'sleep');
    if (r < 0.42) {
      // somewhere not on top of another cat
      for (let i = 0; i < 6; i++) {
        c.tx = rand(30, W - 30);
        if (cats.every((o) => o === c || (Math.abs(o.x - c.tx) > 60 && (o.state !== 'walk' || Math.abs(o.tx - c.tx) > 60)))) break;
      }
      c.state = 'walk';
      c.until = t + 20000;
    } else if (r < 0.7) {
      c.state = 'sit';
      c.until = t + rand(3000, 7000);
    } else if (r < 0.84) {
      c.state = 'groom';
      c.until = t + rand(2400, 4200);
    } else if (!sleeping && r < 0.94) {
      c.state = 'sleep';
      c.until = t + rand(14000, 26000);
    } else {
      c.state = 'stand';
      c.until = t + rand(1200, 2600);
    }
  }

  /* ---------------- pointer: pet a cat, flick the reel ---------------- */
  function heart(x: number, y: number, z = false) {
    const g = el('g', { class: z ? 'fx-z' : 'fx-heart', transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` }, fx);
    if (z) el('text', { x: 0, y: 0 }, g).textContent = 'z';
    else el('path', { d: 'M0 3.2C-4.6 0 -4.8 -3.4 -2.4 -3.6 -1.2 -3.7 -.4 -3 0 -2.2.4 -3 1.2 -3.7 2.4 -3.6 4.8 -3.4 4.6 0 0 3.2z' }, g);
    setTimeout(() => g.remove(), 1700);
  }
  svg.addEventListener('pointerdown', (e) => {
    const target = e.target as Element;
    const t = performance.now();
    if (target.closest('.reel')) {
      const r = svg.getBoundingClientRect();
      const px = e.clientX - r.left;
      kick((ball.x >= px ? 1 : -1) * rand(5, 8), -3.4);
      return;
    }
    const g = target.closest('.cat');
    const c = cats.find((k) => k.root === g);
    if (!c) return;
    if (c.state === 'sleep') {
      choose(c, t); // wakes, and sits up
      heart(c.x + c.dir * 8, GROUND() - 34);
      if (reduceMotion) draw(c, t);
      return;
    }
    c.state = 'love';
    c.until = t + 1600;
    heart(c.x + c.dir * 12, GROUND() - 42);
    if (reduceMotion) draw(c, t);
  });
  // A cat you point at turns to look, and sits (if it isn't busy).
  svg.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = svg.getBoundingClientRect();
    const px = e.clientX - r.left;
    const t = performance.now();
    for (const c of cats) {
      if (Math.abs(c.x - px) > 70 || ['sleep', 'chase', 'love'].includes(c.state)) continue;
      if (Math.abs(c.x - px) > 6) c.dir = px > c.x ? 1 : -1;
      if (c.state === 'walk' || c.state === 'stand') {
        c.state = 'sit';
        c.until = t + rand(2500, 4000);
      }
    }
  });

  /* ---------------- the loop ---------------- */
  let railX = 0;
  let lastRailX: number | null = null;
  rail.addEventListener('rail:move', (e) => {
    railX = (e as CustomEvent<number>).detail;
  });

  let last = 0;
  let running = false;
  let floorV = 0; // how fast the floor is going by, px/frame (smoothed)
  function frame(t: number) {
    if (!running) return;
    const dt = Math.min(50, t - (last || t)) / 16.67; // in 60 fps frames
    last = t;

    // the floor drifts at half the speed of the cards
    const dx = lastRailX == null ? 0 : (railX - lastRailX) * 0.5;
    lastRailX = railX;
    drift += dx;
    floorV += (dx / Math.max(dt, 0.2) - floorV) * 0.25;
    const going = Math.abs(floorV) > 0.35;

    // the reel rolls, hops a little, and rides the drifting floor
    ball.vy += 0.5 * dt;
    ball.y = Math.min(0, ball.y + ball.vy * dt);
    if (ball.y === 0) {
      ball.vy = Math.abs(ball.vy) > 1.6 ? -ball.vy * 0.35 : 0;
      ball.vx *= Math.pow(0.965, dt);
    }
    if (Math.abs(ball.vx) < 0.03) ball.vx = 0;
    ball.x += ball.vx * dt - dx;
    ball.spin += (ball.vx * dt - dx) * 12;
    if (ball.x < 10) {
      ball.x = 10;
      ball.vx = Math.abs(ball.vx) * 0.6;
    } else if (ball.x > W - 10) {
      ball.x = W - 10;
      ball.vx = -Math.abs(ball.vx) * 0.6;
    }
    ball.g.setAttribute('transform', `translate(${ball.x.toFixed(1)} ${(GROUND() - 4.6 + ball.y).toFixed(1)}) rotate(${ball.spin.toFixed(0)})`);

    // whoever's nearest and awake goes after a rolling reel
    if (Math.abs(ball.vx) > 1.2 && !cats.some((c) => c.state === 'chase')) {
      const awake = cats.filter((c) => c.state !== 'sleep' && c.state !== 'love');
      const near = awake.sort((a, b) => Math.abs(a.x - ball.x) - Math.abs(b.x - ball.x))[0];
      if (near) {
        near.state = 'chase';
        near.pounces = 0;
        near.until = t + 9000;
      }
    }

    for (const c of cats) {
      // ease between standing and sitting
      const wantSit = c.state === 'sit' || c.state === 'groom' || c.state === 'love' ? 1 : 0;
      c.sit += (wantSit - c.sit) * Math.min(1, 0.12 * dt);
      if (c.hop > 0 || c.state === 'chase') c.hop = Math.max(0, c.hop - 0.9 * dt);

      if (c.state === 'sleep') {
        c.x -= dx; // asleep, it rides the floor along
        if (c.x < -30) c.x += W + 60;
        if (c.x > W + 30) c.x -= W + 60;
        if (t > c.zAt) {
          c.zAt = t + 1900;
          if (!document.hidden) heart(c.x + c.dir * 10, GROUND() - 20, true);
        }
      } else if (going && c.state !== 'chase') {
        // you're moving through the Contents: it trots along with you
        c.state = 'walk';
        c.tx = c.x;
        c.until = t + 1200;
        c.dir = floorV > 0 ? 1 : -1;
        c.phase += Math.min(0.55, 0.12 + Math.abs(floorV) * 0.06) * dt;
      } else if (c.state === 'walk') {
        const d = c.tx - c.x;
        if (Math.abs(d) < 1.5) {
          c.state = 'stand';
          c.until = t + rand(800, 2000);
        } else {
          c.dir = d > 0 ? 1 : -1;
          const v = 0.62 * dt;
          c.x += clamp(d, -v, v);
          c.phase += 0.17 * dt;
        }
      } else if (c.state === 'chase') {
        const d = ball.x - c.x - c.dir * 10;
        c.dir = ball.x > c.x ? 1 : -1;
        if (Math.abs(d) > 4) {
          const v = 2.1 * dt;
          c.x += clamp(d, -v, v);
          c.phase += 0.42 * dt;
        }
        // a pounce bats it on
        if (Math.abs(ball.x - c.x) < 18 && Math.abs(ball.vx) < 2.4 && c.hop === 0) {
          c.hop = 7;
          c.pounces++;
          if (c.pounces < 3 && Math.random() < 0.8) kick(c.dir * rand(2.5, 4.5), -2);
          else {
            c.state = 'sit';
            c.until = t + rand(2500, 4000);
          }
        }
        if (Math.abs(ball.vx) < 0.05 && Math.abs(ball.x - c.x) < 22) {
          c.state = 'sit';
          c.until = t + rand(2500, 4000);
        }
      }
      // too close to another cat while idling: wander off a little
      if ((c.state === 'sit' || c.state === 'stand' || c.state === 'groom') && !going) {
        const other = cats.find((o) => o !== c && o.state !== 'chase' && Math.abs(o.x - c.x) < 34);
        if (other && cats.indexOf(c) > cats.indexOf(other)) {
          c.tx = clamp(c.x + (c.x >= other.x ? 1 : -1) * rand(60, 110), 30, W - 30);
          if (Math.abs(c.tx - other.x) < 34) c.tx = clamp(other.x + (c.tx > other.x ? -1 : 1) * 70, 30, W - 30);
          c.state = 'walk';
          c.until = t + 20000;
        }
      }
      c.x = clamp(c.x, -30, W + 30);
      if (t > c.until && !(going && c.state === 'walk')) choose(c, t);
      draw(c, t);
    }
    placeFloor();
    requestAnimationFrame(frame);
  }

  function size() {
    const r = scene!.getBoundingClientRect();
    const changed = Math.abs(r.width - W) > 40;
    W = r.width;
    H = r.height;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    if (changed || !cats.length) populate();
    placeFloor();
    const t = performance.now();
    for (const c of cats) draw(c, t);
    ball.g.setAttribute('transform', `translate(${ball.x} ${GROUND() - 4.6})`);
  }
  size();
  addEventListener('resize', size);

  // Only run while the Contents is on screen (and never with reduced motion: they keep still).
  if (!reduceMotion) {
    const start = () => {
      if (running || document.hidden) return;
      running = true;
      last = 0;
      lastRailX = null;
      requestAnimationFrame(frame);
    };
    const stop = () => (running = false);
    let visible = false;
    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      visible ? start() : stop();
    }).observe(scene);
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : visible && start()));
  }
}
