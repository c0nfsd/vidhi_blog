/*
 * The cats' garden (CatPlayground.astro).
 *
 * The world is measured in units of 2 css px, and drawn at the screen's own resolution (up to
 * 4 device px a unit on retina). Every sprite is drawn with ordinary canvas shapes, then snapped
 * to the site's ink, paper and red tape, with two stippled greys (dots of ink on paper) and one
 * see-through stipple for shadows. So it keeps a hard, printed look and follows the site's colours.
 *
 * The cats each run a small plan of steps (walk here, sit, wash, nap…). Pointer, clicks and the
 * red reel interrupt the plan.
 */

type V2 = [number, number];
type Tone = 'ink' | 'paper' | 'red' | 'shade' | 'light' | 'dots' | 'soft';
type Expr = 'open' | 'happy' | 'shut' | 'wide';
type Pose =
  | 'idle' | 'look' | 'walk' | 'run' | 'sit' | 'sleep' | 'wave' | 'groom'
  | 'stretch' | 'dig' | 'drink' | 'crouch' | 'jump';
type Coat = 'patch' | 'tabby' | 'spots' | 'ink';


/* ---------------- small maths ---------------- */
const { PI, sin, cos, abs, min, max, floor, round, hypot, sqrt, exp } = Math;
const TAU = PI * 2;
const clamp = (v: number, a: number, b: number) => min(b, max(a, v));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const chance = (p: number) => Math.random() < p;
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// a steady per-pixel random, for stipple that doesn't shimmer
const hash = (x: number, y: number) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
function vnoise(x: number, y: number) {
  const xi = floor(x), yi = floor(y), xf = x - xi, yf = y - yi;
  const s = (t: number) => t * t * (3 - 2 * t);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return lerp(lerp(a, b, s(xf)), lerp(c, d, s(xf)), s(yf));
}
const bez = (p: V2[], i: number, t: number): V2 => {
  const [a, b, c, d] = [p[i], p[i + 1], p[i + 2], p[i + 3]], u = 1 - t;
  return [
    u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0],
    u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1],
  ];
};

/* ---------------- drawing primitives (pure black / white / red, snapped later) ---------------- */
// Each tone is drawn in a pure key colour, then snapped (see makeSprite).
const RAW: Record<Tone, string> = { ink: '#000', paper: '#fff', red: '#f00', shade: '#00f', light: '#0f0', dots: '#ff0', soft: '#f0f' };
const KEYS: [Tone, number, number, number][] = [
  ['ink', 0, 0, 0], ['paper', 255, 255, 255], ['red', 255, 0, 0], ['shade', 0, 0, 255], ['light', 0, 255, 0], ['dots', 255, 255, 0], ['soft', 255, 0, 255],
];
// how much ink each stippled tone carries
const DITHER: Partial<Record<Tone, number>> = { shade: 0.42, light: 0.17, dots: 0.24 };
// device px per world unit, set by the garden (sprites are drawn at this size)
let RS = 2;
type G = CanvasRenderingContext2D;
function ell(g: G, x: number, y: number, rx: number, ry: number, tone: Tone, rot = 0) {
  g.beginPath();
  g.ellipse(x, y, max(0.1, rx), max(0.1, ry), rot, 0, TAU);
  g.fillStyle = RAW[tone];
  g.fill();
}
function line(g: G, x1: number, y1: number, x2: number, y2: number, tone: Tone, w: number) {
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.strokeStyle = RAW[tone];
  g.lineWidth = w;
  g.lineCap = 'round';
  g.stroke();
}
function poly(g: G, pts: V2[], tone: Tone) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fillStyle = RAW[tone];
  g.fill();
}
function rect(g: G, x: number, y: number, w: number, h: number, tone: Tone) {
  g.fillStyle = RAW[tone];
  g.fillRect(x, y, w, h);
}

/* ---------------- sprites: draw, then snap every pixel to ink / paper / red / nothing ---------------- */
interface Sprite { cv: HTMLCanvasElement; ox: number; oy: number; w: number; h: number; mask: Uint8Array; minX: number; maxX: number }
interface Palette { ink: number[]; paper: number[]; red: number[]; key: string }
let PAL: Palette = { ink: [29, 31, 34], paper: [247, 245, 240], red: [192, 57, 43], key: '' };

// w, h, ox, oy are in world units; the sprite itself is RS times bigger
function makeSprite(w: number, h: number, ox: number, oy: number, draw: (g: G) => void): Sprite {
  const pw = Math.ceil(w * RS), ph = Math.ceil(h * RS);
  const src = document.createElement('canvas');
  src.width = pw;
  src.height = ph;
  const g = src.getContext('2d', { willReadFrequently: true })!;
  g.scale(RS, RS);
  g.translate(ox, oy);
  draw(g);
  const img = g.getImageData(0, 0, pw, ph), d = img.data, mask = new Uint8Array(pw * ph);
  for (let i = 0, n = 0; i < d.length; i += 4, n++) {
    if (d[i + 3] < 120) { d[i + 3] = 0; continue; }
    // the nearest key colour
    let best: Tone = 'ink', bd = 1e9;
    for (const [t, r, gg, b] of KEYS) {
      const dd = abs(d[i] - r) + abs(d[i + 1] - gg) + abs(d[i + 2] - b);
      if (dd < bd) { bd = dd; best = t; }
    }
    const dither = DITHER[best];
    let c: number[] | null;
    if (best === 'soft') {
      // the cats' shading: a quiet, regular half-tone (every few pixels on a diagonal), not grain
      const x = n % pw, y = (n / pw) | 0;
      c = y % 3 === 0 && (x + ((y / 3) % 2) * 2) % 4 === 0 ? PAL.ink : PAL.paper;
    } else if (dither !== undefined) {
      const x = n % pw, y = (n / pw) | 0;
      c = hash(x, y) < dither ? PAL.ink : best === 'dots' ? null : PAL.paper;
    } else c = best === 'ink' ? PAL.ink : best === 'red' ? PAL.red : PAL.paper;
    if (!c) { d[i + 3] = 0; continue; }
    d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
    mask[n] = 1;
  }
  const cv = document.createElement('canvas');
  cv.width = pw;
  cv.height = ph;
  cv.getContext('2d')!.putImageData(img, 0, 0);
  // how far it really reaches left and right (device px columns), so nothing drawn gets cut at an edge
  let minX = pw, maxX = -1;
  for (let n = 0; n < mask.length; n++) if (mask[n]) { const x = n % pw; if (x < minX) minX = x; if (x > maxX) maxX = x; }
  return { cv, ox: ox * RS, oy: oy * RS, w: pw, h: ph, mask, minX, maxX };
}

/* ============================================================
   The cat rig: origin between the paws, facing right.
   The body is one solid silhouette (an ink outline under a paper fill), then the coat's marks,
   then the face. No collars, no hats: just cat.
   ============================================================ */
interface Rig {
  body: [number, number, number, number, number]; // x, y, rx, ry, rotation
  head: V2;
  tilt?: number;
  tops: V2[];
  feet: V2[];
  haunch?: [number, number, number, number];
  tail: V2[]; // two cubic segments, 7 points
  tailFront?: boolean;
  bob?: number;
  mouth?: boolean; // open (a yawn, a lick)
  look?: V2;
  expr?: Expr;
}
const TOPS: V2[] = [[9, -12], [12, -12], [-10, -12], [-7, -12]];
const FEET: V2[] = [[10, 0], [13, 0], [-10, 0], [-7, 0]];
const tailUp = (x: number, y: number, s: number, lift = 0): V2[] => [
  [x, y], [x - 10, y + 3], [x - 15 + s, y - 6 - lift], [x - 11 + s * 1.3, y - 14 - lift],
  [x - 8 + s * 1.5, y - 19 - lift], [x - 2 + s * 1.5, y - 19 - lift], [x - 3 + s * 1.4, y - 14 - lift],
];
const tailWrap = (s: number): V2[] => [[-9, -4], [-16, -2], [-15, 1.6], [-6, 1.6], [0, 1.6], [6, 1.4], [8 + s * 0.6, -1 - s * 0.5]];
const STAND = (): Rig => ({ body: [0, -16, 15, 8, 0], head: [17, -27], tops: TOPS, feet: FEET, tail: tailUp(-13, -19, 0) });

function gait(f: number, amp: number, lift: number, ph: number[]): V2[] {
  return FEET.map(([x], i) => {
    const a = (f / 6) * TAU + ph[i];
    return [x + sin(a) * amp, -max(0, cos(a)) * lift] as V2;
  });
}
const SIT = (s: number, bob = 0): Rig => ({
  body: [-2, -12, 8.5, 11.5, 0.32], head: [4.5, -28], haunch: [-6, -5, 8.5, 5.5],
  tops: [[4, -12], [7, -12], [-3, -1], [-7, -1]], feet: [[5, 0], [8, 0], [-2, 0], [-6, 0]],
  tail: tailWrap(s), tailFront: true, bob,
});

const POSES: Record<Pose, { n: number; rig: (f: number) => Rig }> = {
  idle: { n: 4, rig: (f) => ({ ...STAND(), tail: tailUp(-13, -19, [0, 1, 2, 1][f]), bob: f === 1 || f === 2 ? 0.5 : 0 }) },
  look: { n: 4, rig: (f) => ({ ...STAND(), tail: tailUp(-13, -19, f), look: ([[-1, 0], [0, 0], [1, 0], [0, -1]] as V2[])[f] }) },
  walk: {
    n: 6,
    rig: (f) => ({ ...STAND(), feet: gait(f, 5, 2.5, [0, PI, PI, 0]), bob: abs(cos((f / 6) * TAU)) * 0.6, tail: tailUp(-13, -19, sin((f / 6) * TAU) * 2) }),
  },
  run: {
    n: 6,
    rig: (f) => {
      const a = (f / 6) * TAU;
      return { ...STAND(), body: [0, -17, 16, 7.5, -0.07 * sin(a)], head: [18, -26], feet: gait(f, 8, 4, [0, 0.6, PI, PI + 0.6]), bob: abs(cos(a)) * 1.6, tail: tailUp(-13, -18, sin(a) * 3 - 2, -3) };
    },
  },
  sit: { n: 4, rig: (f) => SIT([0, 1, 2, 1][f], f === 2 ? 0.4 : 0) },
  sleep: {
    n: 2,
    rig: (f) => ({
      body: [0, -6.5, 15, 6.5 + f * 0.4, 0], head: [11, -8.5 - f * 0.2], tilt: 0.18, tops: [], feet: [],
      tail: [[-13, -4], [-20, -2], [-18, 2.4], [-8, 2.4], [0, 2.4], [7, 2.2], [12, 0.5]], tailFront: true, expr: 'shut',
    }),
  },
  wave: {
    n: 4,
    rig: (f) => {
      const r = STAND();
      return { ...r, body: [0, -16.5, 15, 8, -0.1], head: [17, -29], tops: [[10, -14], ...TOPS.slice(1)], feet: [([[18, -16], [21, -20], [18, -16], [16, -18]] as V2[])[f], ...FEET.slice(1)], tail: tailUp(-13, -19, f % 2 ? 2 : 0), expr: 'happy' };
    },
  },
  groom: {
    n: 4,
    rig: (f) => {
      const r = SIT(0);
      return { ...r, tilt: 0.22, tops: [[4, -13], ...r.tops.slice(1)], feet: [f % 2 ? [10, -21] : [11, -18], ...r.feet.slice(1)], mouth: f >= 2, expr: 'happy' };
    },
  },
  stretch: {
    n: 2,
    rig: (f) => ({
      body: [1, -11, 16, 6.5, 0.28], head: [19, -12 + f * 0.4], tops: [[11, -6], [13, -6], [-11, -16], [-8, -16]],
      feet: [[22, 0], [25, 0], [-11, 0], [-8, 0]], tail: tailUp(-14, -20, 1, 4), mouth: true, expr: 'shut',
    }),
  },
  dig: {
    n: 4,
    rig: (f) => ({ ...STAND(), body: [0, -14, 15, 8, 0.16], head: [17, -19], feet: [([[17, 0], [20, -5], [16, -2], [12, 0]] as V2[])[f], ...FEET.slice(1)], tail: tailUp(-13, -17, f) }),
  },
  drink: {
    n: 2,
    rig: (f) => ({ ...STAND(), body: [0, -13, 15, 8, 0.22], head: [18, -11 + f * 0.6], tilt: 0.3, tops: [[10, -8], [13, -8], ...TOPS.slice(2)], feet: [[12, 0], [15, 0], ...FEET.slice(2)], tail: tailUp(-13, -16, f * 2), expr: 'shut' }),
  },
  crouch: {
    n: 2,
    rig: (f) => ({ body: [0, -10, 15, 6.5, 0.04], head: [17, -15], tops: [[9, -7], [12, -7], [-10, -7], [-7, -7]], feet: [[11, 0], [14, 0], [-9, 0], [-6, 0]], tail: tailUp(-13, -11, f ? 3 : -1, -4), expr: 'wide' }),
  },
  jump: {
    n: 1,
    rig: () => ({ ...STAND(), body: [0, -17, 16, 7.5, -0.15], head: [19, -29], feet: [[19, -7], [22, -6], [-17, -6], [-14, -5]], tail: tailUp(-13, -18, 3, -2), expr: 'wide' }),
  },
};

function drawCat(g: G, o: Rig, coat: Coat, big: number) {
  const b = o.bob || 0;
  const [bx, by, rx, ry, rot] = o.body;
  const [hx, hy] = o.head;
  const fill: Tone = coat === 'ink' ? 'ink' : 'paper';
  const headAt = (fn: () => void) => {
    g.save();
    g.translate(hx, hy + b);
    g.rotate(o.tilt || 0);
    g.scale(big * 1.1, big * 1.1);
    fn();
    g.restore();
  };
  const ears = (grow: number, tone: Tone) =>
    [-1, 1].forEach((s) => poly(g, [[s * (8.4 + grow), 0.5], [s * (8.8 + grow * 0.6), -11.5 - grow * 1.4], [s * (1.4 - grow), -6.8 - grow]], tone));
  const tail = (grow: number, tone: Tone) => {
    for (let seg = 0; seg < 2; seg++)
      for (let k = 0; k < 6; k++) {
        const p = bez(o.tail, seg * 3, k / 6), q = bez(o.tail, seg * 3, (k + 1) / 6);
        line(g, p[0], p[1] + b, q[0], q[1] + b, tone, (seg ? 2.9 : 3.8) + grow * 2);
      }
  };
  const shape = (grow: number, tone: Tone) => {
    if (!o.tailFront) tail(grow, tone);
    o.feet.forEach((f, i) => {
      const t = o.tops[i];
      line(g, t[0], t[1] + b, f[0], f[1] - 1.5, tone, 4.4 + grow * 2);
      ell(g, f[0] + 1, f[1] - 1.6, 2.9 + grow, 1.9 + grow, tone);
    });
    ell(g, bx, by + b, rx + grow, ry + grow, tone, rot);
    if (o.haunch) ell(g, o.haunch[0], o.haunch[1] + b, o.haunch[2] + grow, o.haunch[3] + grow, tone);
    if (o.tailFront) tail(grow, tone);
    line(g, bx + rx * 0.5, by - 2 + b, hx - 3, hy + 5 + b, tone, 8 + grow * 2);
    headAt(() => {
      ears(grow, tone);
      ell(g, 0, 0, 9.2 + grow, 7.8 + grow, tone);
      // cheek fluff
      [-1, 1].forEach((s) => {
        poly(g, [[s * 8.2, 0], [s * (11 + grow * 1.2), 2.6], [s * 8.6, 4]], tone);
        poly(g, [[s * 7.6, 3.4], [s * (9.8 + grow * 1.2), 6.2], [s * 6.4, 6.4]], tone);
      });
    });
  };
  shape(1.2, 'ink');
  shape(0, fill);

  // everything from here lands only on the cat
  g.save();
  g.globalCompositeOperation = 'source-atop';
  const onBody = (fn: () => void) => {
    g.save();
    g.translate(bx, by + b);
    g.rotate(rot);
    fn();
    g.restore();
  };
  const ink = coat === 'ink';
  if (!ink) {
    // shade: under the belly, the far legs, under the chin, the haunch's underside
    onBody(() => ell(g, rx * 0.05, ry * 1.05, rx * 0.8, ry * 0.38, 'soft'));
    o.feet.forEach((f, i) => {
      if (i !== 1 && i !== 3) return;
      const t = o.tops[i], m: V2 = [lerp(t[0], f[0], 0.45), lerp(t[1] + b, f[1] - 1.5, 0.45)];
      line(g, m[0], m[1], f[0], f[1] - 1.5, 'soft', 3.2);
    });
    if (o.haunch) ell(g, o.haunch[0] + 1, o.haunch[1] + b + 4, o.haunch[2] * 0.8, o.haunch[3] * 0.4, 'soft');
    if (o.tailFront && o.feet.length === 0) onBody(() => ell(g, 0, ry * 0.85, rx * 0.7, ry * 0.35, 'soft'));
    // fur: a few short ticks along the back
    onBody(() => {
      for (let i = 0; i < 6; i++) {
        const x = (-0.75 + i * 0.3) * rx;
        line(g, x, -ry * 0.82, x + 0.7, -ry * 0.62, 'ink', 0.35);
      }
    });
  }
  const tailPt = (k: number) => bez(o.tail, k < 0.5 ? 0 : 3, (k % 0.5) * 2);
  if (coat === 'patch') {
    onBody(() => {
      ell(g, -rx * 0.45, -ry * 0.3, rx * 0.36, ry * 0.62, 'ink', 0.4);
      ell(g, -rx * 0.22, -ry * 0.55, rx * 0.2, ry * 0.42, 'ink', -0.3);
      ell(g, -rx * 0.62, ry * 0.1, rx * 0.16, ry * 0.4, 'ink', 0.2);
      ell(g, rx * 0.3, ry * 0.45, rx * 0.26, ry * 0.4, 'ink', -0.3);
      ell(g, rx * 0.46, ry * 0.25, rx * 0.12, ry * 0.3, 'ink', 0.5);
      ell(g, rx * 0.62, -ry * 0.5, rx * 0.07, ry * 0.18, 'ink');
    });
    headAt(() => { ell(g, -4.6, -4.5, 4.8, 4.4, 'ink'); ell(g, -6.4, -1.6, 2.4, 2.6, 'ink'); });
    const tip = o.tail[6];
    ell(g, tip[0], tip[1] + b, 3.2, 3.2, 'ink');
  } else if (coat === 'tabby') {
    onBody(() => {
      if (ry > rx) {
        for (let i = 0; i < 4; i++) {
          const y = (-0.6 + i * 0.34) * ry;
          g.beginPath();
          g.moveTo(-rx - 2, y - 1);
          g.quadraticCurveTo(-rx * 0.2, y + 2.5, rx * 0.35, y);
          g.strokeStyle = '#000';
          g.lineWidth = 1.9;
          g.stroke();
        }
        return;
      }
      for (let i = 0; i < 5; i++) {
        const x = (-0.72 + i * 0.32) * rx;
        poly(g, [[x - 1.6, -ry - 2], [x + 1.6, -ry - 2], [x + 0.6, -ry * (i % 2 ? 0.15 : -0.25)], [x - 0.6, -ry * (i % 2 ? 0.15 : -0.25)]], 'ink');
      }
    });
    headAt(() => [-2.6, 0, 2.6].forEach((x) => poly(g, [[x - 1.1, -8], [x + 1.1, -8], [x * 0.8, -4]], 'ink')));
    [0.2, 0.42, 0.64, 0.86].forEach((k) => {
      const p = tailPt(k), q = tailPt(min(0.99, k + 0.04)), a = Math.atan2(q[1] - p[1], q[0] - p[0]) + PI / 2;
      line(g, p[0] - cos(a) * 3.5, p[1] + b - sin(a) * 3.5, p[0] + cos(a) * 3.5, p[1] + b + sin(a) * 3.5, 'ink', 1.8);
    });
  } else if (coat === 'spots') {
    onBody(() =>
      ([[-0.6, -0.2, 1.7], [-0.25, 0.4, 1.3], [0.05, -0.45, 1.9], [0.35, 0.15, 1.5], [0.62, -0.3, 1.2], [-0.85, 0.25, 1.3], [0.15, 0.6, 1.1]] as number[][]).forEach((m) =>
        ell(g, m[0] * rx, m[1] * ry, m[2], m[2] * 0.9, 'ink'),
      ),
    );
    onBody(() =>
      ([[-0.42, -0.05], [0.45, 0.45], [-0.05, 0.1]] as V2[]).forEach(([x, y]) => {
        ell(g, x * rx, y * ry, 2.1, 1.8, 'ink');
        ell(g, x * rx, y * ry, 1.1, 0.9, 'paper'); // a rosette
      }),
    );
    headAt(() => { ell(g, 5.2, -3.6, 1.2, 1.1, 'ink'); ell(g, -6, -1, 1, 1, 'ink'); });
    [0.35, 0.6, 0.85].forEach((k) => { const p = tailPt(k); ell(g, p[0], p[1] + b, 1.1, 1.1, 'ink'); });
  }
  // a pale muzzle and chest on the marked coats
  if (coat === 'tabby' || coat === 'patch') {
    const [lx0, ly0] = o.look || [0, 0];
    headAt(() => { ell(g, 1.3 + lx0 * 1.3, 3.6 + ly0, 4.6, 3, 'paper'); });
    if (o.feet.length && !o.haunch) onBody(() => ell(g, rx * 0.8, ry * 0.1, rx * 0.22, ry * 0.6, 'paper', -0.3));
  }
  g.restore();

  // toes on the near paws
  if (!ink)
    o.feet.forEach((f, i) => {
      if ((i !== 0 && i !== 2) || f[1] < -0.5) return;
      line(g, f[0] + 2.3, f[1] - 2.6, f[0] + 2.5, f[1] - 1.2, 'ink', 0.4);
      line(g, f[0] + 0.9, f[1] - 2.9, f[0] + 1, f[1] - 1.2, 'ink', 0.4);
    });

  // the face (turned a touch toward where it's going)
  const fg: Tone = ink ? 'paper' : 'ink';
  const [lx, ly] = o.look || [0, 0];
  const e = o.expr || 'open';
  headAt(() => {
    const fx = 1.3 + lx * 1.3, fy = 1 + ly * 1.1;
    if (!ink) [-1, 1].forEach((s) => poly(g, [[s * 7.7, -1.8], [s * 8, -9.6], [s * 3.6, -6]], 'soft')); // inner ears
    if (ink) [-1, 1].forEach((s) => poly(g, [[s * 7.4, -2], [s * 7.6, -8.6], [s * 3.4, -5.6]], 'paper')); // pale inner ears
    if (ink) [-1, 1].forEach((s) => poly(g, [[s * 7.2, -2.6], [s * 7.3, -7.6], [s * 4, -5.4]], 'ink'));
    [-1, 1].forEach((s) => {
      const ex = fx + s * 3.5;
      if (e === 'happy') {
        g.beginPath();
        g.arc(ex, fy + 0.6, 1.6, PI * 1.15, PI * 1.85);
        g.strokeStyle = RAW[fg];
        g.lineWidth = 1.1;
        g.stroke();
      } else if (e === 'shut') line(g, ex - 1.4, fy + 0.2, ex + 1.4, fy + 0.2, fg, 1);
      else if (e === 'wide') {
        ell(g, ex, fy - 0.3, 1.8, 2.1, fg);
        if (ink) ell(g, ex + lx * 0.5, fy - 0.3, 0.6, 1.4, 'ink');
        else ell(g, ex + 0.5, fy - 1, 0.5, 0.55, 'paper');
      } else {
        ell(g, ex, fy - 0.3, ink ? 1.7 : 1.45, ink ? 2 : 1.95, fg);
        if (ink) ell(g, ex + lx * 0.5, fy - 0.2, 0.55, 1.5, 'ink');
        else ell(g, ex + 0.45, fy - 0.95, 0.42, 0.48, 'paper'); // a shine
      }
    });
    poly(g, [[fx - 0.9, fy + 2], [fx + 0.9, fy + 2], [fx, fy + 2.9]], fg);
    if (o.mouth) ell(g, fx, fy + 4.1, 1.2, 1.4, fg);
    else
      [-1, 1].forEach((s) => {
        g.beginPath();
        g.arc(fx + s * 0.9, fy + 3, 0.9, 0.2, PI - 0.2);
        g.strokeStyle = RAW[fg];
        g.lineWidth = 0.8;
        g.stroke();
      });
    // whiskers, past the cheeks
    [-1, 1].forEach((s) => {
      [[1.6, 0.5], [2.8, 2.6], [4, 4.8]].forEach(([y0, y1]) => {
        g.beginPath();
        g.moveTo(s * 9.6, fy + y0);
        g.quadraticCurveTo(s * 11.6, fy + (y0 + y1) / 2 - 0.4, s * 13.4, fy + y1);
        g.strokeStyle = RAW.ink;
        g.lineWidth = 0.4;
        g.stroke();
      });
      line(g, fx + s * 2.6, fy + 2.8, fx + s * 3.2, fy + 2.9, fg, 0.3); // whisker pads
    });
  });
}

/* ============================================================ */
function garden(cv: HTMLCanvasElement) {
  const frame = cv.parentElement!;
  // how much of the garden is below the blue line (on a phone: ground that only shows while the
  // address bar slides away); the cats keep above it
  const under = frame.querySelector<HTMLElement>('[data-under]');
  const underPx = () => under?.offsetHeight ?? 0;
  const ctx = cv.getContext('2d')!;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canHover = matchMedia('(hover: hover)').matches;

  // the screens where the Contents garden is deep ground (see CatPlayground.astro)
  const DEEP = matchMedia('(max-width: 1100px) and (orientation: portrait)');
  const A = 2; // css px per world unit
  let W = 0, H = 0, HY = 0; // world size, horizon
  const SKY = 12; // open sky along the top (where the bird flies), above the hills
  let ground: HTMLCanvasElement;
  let bandTop = 0, bandBot = 0;
  let catScale = 0.85;
  const spriteCache = new Map<string, Sprite>();

  /* ---------- colours, from the site's own tokens ---------- */
  function readPalette() {
    const cs = getComputedStyle(document.documentElement);
    const probe = document.createElement('canvas').getContext('2d')!;
    const rgb = (v: string, fb: string) => {
      probe.fillStyle = fb;
      probe.fillStyle = v.trim() || fb;
      probe.fillRect(0, 0, 1, 1);
      const d = probe.getImageData(0, 0, 1, 1).data;
      return [d[0], d[1], d[2]];
    };
    const ink = rgb(cs.getPropertyValue('--ink'), '#1d1f22');
    const paper = rgb(cs.getPropertyValue('--paper'), '#f7f5f0');
    const red = rgb(cs.getPropertyValue('--red-tape'), '#c0392b');
    const key = [ink, paper, red].join('|');
    if (key !== PAL.key) {
      PAL = { ink, paper, red, key };
      spriteCache.clear();
      return true;
    }
    return false;
  }
  const css = (c: number[], a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

  /* ---------- props ---------- */
  type FlowerForm = 'daisy5' | 'daisy6' | 'daisy8' | 'tulip' | 'bell' | 'sprig' | 'bud';
  // stem height of each kind (world units, before `h`), and where its head is, from the stem top
  const FLOWER_STEM: Record<FlowerForm, number> = { daisy5: 16, daisy6: 16, daisy8: 17, tulip: 15, bell: 17, sprig: 12, bud: 11 };
  const FLOWER_HEAD: Record<FlowerForm, V2> = { daisy5: [0, -1], daisy6: [0, -1], daisy8: [0, -1], tulip: [0, -4], bell: [3, -1.5], sprig: [0, -1], bud: [0, -2.6] };
  interface Ent {
    kind: 'books' | 'box' | 'inkwell' | 'flower';
    x: number;
    y: number;
    top?: number; // height a cat can perch at (books)
    by?: Cat | null; // who's using it
    sway?: number;
    ph?: number;
    red?: boolean;
    form?: FlowerForm;
    h?: number; // a flower's stem, taller or shorter
  }
  let ents: Ent[] = [];
  let puddle = { x: 0, y: 0, r: 0 };
  interface Reel { x: number; y: number; vx: number; vy: number; spin: number; face: 1 | -1; by: Cat | null; bumpAt: number; flickAt: number /* when you last flicked it: only your flick starts a chase */ }
  let reel: Reel = { x: 0, y: 0, vx: 0, vy: 0, spin: 0, face: -1, by: null, bumpAt: 0, flickAt: -1e9 };
  const REEL_EDGE = 20; // the reel stays where a cat can reach it
  const reelSpeed = () => hypot(reel.vx, reel.vy);

  const sprite = (key: string, w: number, h: number, ox: number, oy: number, draw: (g: G) => void) => {
    let s = spriteCache.get(key);
    if (!s) spriteCache.set(key, (s = makeSprite(w, h, ox, oy, draw)));
    return s;
  };
  const booksSpr = () =>
    sprite('books', 44, 26, 22, 24, (g) => {
      const book = (x: number, y: number, w: number, h: number, o: { ribbon?: boolean; dark?: boolean } = {}) => {
        rect(g, x - 0.8, y - 0.8, w + 1.6, h + 1.6, 'ink');
        rect(g, x, y, w, h, o.dark ? 'shade' : 'paper');
        // the page block at the right-hand end
        rect(g, x + w - 5.2, y + 0.5, 4.7, h - 1, 'paper');
        for (let yy = y + 1.1; yy < y + h - 0.6; yy += 0.8) line(g, x + w - 5, yy, x + w - 0.7, yy, 'ink', 0.18);
        line(g, x + w - 5.4, y, x + w - 5.4, y + h, 'ink', 0.5);
        // spine bands and a label
        line(g, x + 1.8, y, x + 1.8, y + h, 'ink', 0.45);
        line(g, x + 3, y, x + 3, y + h, 'ink', 0.45);
        rect(g, x + w * 0.38, y + 0.9, w * 0.24, h - 1.8, 'ink');
        rect(g, x + w * 0.38 + 0.5, y + 1.4, w * 0.24 - 1, h - 2.8, 'paper');
        line(g, x + w * 0.42, y + h / 2, x + w * 0.58, y + h / 2, 'ink', 0.3);
        if (o.ribbon) poly(g, [[x + 6, y + h], [x + 7.6, y + h], [x + 7.6, y + h + 3.4], [x + 6.8, y + h + 2.7], [x + 6, y + h + 3.4]], 'red');
      };
      ell(g, 0, 0, 17, 1.6, 'dots'); // shade on the ground
      book(-14, -5.2, 28, 5, {});
      rect(g, -12, -5.2, 23, 1, 'shade'); // the top book's shade on the one under
      book(-11.5, -10.4, 23, 4.4, { ribbon: true, dark: true });
      rect(g, -11.5, -10.4, 21, 0.9, 'shade');
      book(-12.5, -15.6, 22, 4.4, {});
    });
  const BOOK_TOP = 16;
  const boxSpr = (part: 'back' | 'front') =>
    sprite('box-' + part, 48, 32, 24, 28, (g) => {
      if (part === 'back') {
        // the open top: back wall and the dark inside
        poly(g, [[-15.4, -13], [-11.4, -18.4], [17.4, -18.4], [14.4, -13]], 'ink');
        poly(g, [[-14.2, -13.5], [-11, -17.4], [16.2, -17.4], [13.4, -13.5]], 'shade');
        poly(g, [[-11, -17.4], [16.2, -17.4], [15.4, -16.2], [-10.6, -16.2]], 'ink'); // the far wall's top edge in shadow
        // back flap, standing up
        poly(g, [[-11.4, -18.4], [-14.4, -24], [12.4, -24], [17.4, -18.4]], 'ink');
        poly(g, [[-10.6, -19.1], [-12.9, -23.1], [11.8, -23.1], [15.8, -19.1]], 'paper');
        rect(g, -12, -23.1, 24, 1.6, 'light');
        line(g, -10.6, -19.1, 15.8, -19.1, 'ink', 0.4); // fold
      } else {
        ell(g, 0, 0.3, 19, 1.8, 'dots');
        // the front, cardboard grey with a darker right side
        poly(g, [[-15.4, -13], [14.4, -13], [14.4, 0], [-15.4, 0]], 'ink');
        poly(g, [[-14.5, -12.2], [13.5, -12.2], [13.5, -0.8], [-14.5, -0.8]], 'light');
        poly(g, [[14.4, -13], [17.4, -18.4], [17.4, -5], [14.4, 0]], 'ink');
        poly(g, [[15.1, -13.2], [16.7, -16.3], [16.7, -5.4], [15.1, -1.6]], 'shade');
        // flaps falling open, with their corrugated edges
        poly(g, [[-15.4, -13], [-22, -7.6], [-20.8, -6.6], [-14.6, -11.6]], 'ink');
        poly(g, [[-15.6, -12.1], [-20.8, -7.6], [-20.3, -7.2], [-15.1, -11.5]], 'paper');
        poly(g, [[14.4, -13], [20.6, -8.6], [19.6, -7.6], [13.6, -11.6]], 'ink');
        poly(g, [[14.5, -12.1], [19.6, -8.5], [19.3, -8.1], [14.1, -11.5]], 'paper');
        // a handle hole, arrows, the tape
        ell(g, -9, -9, 2.6, 1.1, 'ink');
        ell(g, -9, -8.7, 2, 0.6, 'shade');
        [7, 10].forEach((x) => { line(g, x, -3, x, -7, 'ink', 0.5); poly(g, [[x - 1, -6.4], [x + 1, -6.4], [x, -8]], 'ink'); });
        rect(g, -2.2, -13, 4.4, 12.4, 'ink');
        rect(g, -1.7, -12.5, 3.4, 11.4, 'red');
        line(g, -1.2, -12, -1.2, -1.6, 'paper', 0.25);
      }
    });
  const inkwellSpr = () =>
    sprite('inkwell', 32, 36, 13, 34, (g) => {
      ell(g, 0, 0, 10, 1.4, 'dots');
      // the quill: a soft feather. The vane is one filled shape (wider on the upper side, a rounded
      // tip, a couple of splits in its edge), with only a few faint barbs inside, so it reads as
      // feather rather than a fishbone of lines.
      g.save();
      g.translate(1.6, -11);
      g.rotate(Math.atan2(-21, 13.9));
      const L = 26.5, U0 = 8.5; // shaft length; the vane starts here (below is bare quill in the neck)
      const bow = (u: number) => -sin((u / L) * PI) * 0.9; // the shaft curves gently
      const half = (k: number, sd: number) => (sd < 0 ? 3.3 : 2.4) * Math.pow(sin(PI * clamp(k, 0, 1) * 0.92 + 0.12), 0.8);
      // a point on the vane: k along it (0 base .. 1 tip), f of the way out to the edge, on side sd;
      // the barbs sweep toward the tip, so the edge sits further along than its root
      const at = (k: number, f: number, sd: number, inset = 0): V2 => {
        const u = lerp(U0, L, k), w = max(0, half(k, sd) - inset) * f;
        return [u + w * 0.55, bow(u) + sd * w];
      };
      const vane = (inset: number, sd: number) => {
        const pts: V2[] = [];
        for (let i = 0; i <= 16; i++) pts.push(at(i / 16, 1, sd, inset));
        pts.push([L + 0.6 - inset, bow(L)]);
        for (let i = 16; i >= 0; i--) pts.push(at(i / 16, 0, sd));
        return pts;
      };
      poly(g, vane(0, -1), 'ink');
      poly(g, vane(0, 1), 'ink');
      poly(g, vane(0.6, -1), 'paper');
      poly(g, vane(0.6, 1), 'light'); // the underside, a touch of tone
      // a few faint barbs, only partway out
      for (const k of [0.3, 0.62]) {
        for (const sd of [-1, 1]) {
          const [x0, y0] = at(k, 0.15, sd), [x1, y1] = at(k, sd < 0 ? 0.7 : 0.6, sd);
          line(g, x0, y0, x1, y1, 'ink', 0.22);
        }
      }
      // splits where the barbs have come apart
      for (const [k, sd] of [[0.3, -1], [0.62, -1], [0.48, 1]] as const) {
        const [x0, y0] = at(k, 0.45, sd), [x1, y1] = at(k + 0.02, 1.15, sd);
        line(g, x0, y0, x1, y1, 'paper', 0.55);
      }
      // the shaft, and a wisp of down at the foot of the vane
      g.beginPath();
      g.moveTo(0, 0);
      for (let u = 1; u <= L; u += 1) g.lineTo(u, bow(u));
      g.strokeStyle = RAW.ink;
      g.lineWidth = 0.6;
      g.lineCap = 'round';
      g.stroke();
      for (const [dy, len] of [[-1, 2.4], [1, 2], [-1, 1.6], [1, 1.4]] as const) {
        const u = U0 - 0.6 + len * 0.3;
        line(g, u, bow(u), u + len * 0.5, bow(u) + dy * len, 'ink', 0.25);
      }
      g.restore();
      // the bottle: glass outline, ink inside, a shine
      ell(g, 0, -5.4, 9, 6, 'ink');
      ell(g, 0, -5.6, 7.9, 4.9, 'paper');
      g.save();
      g.beginPath();
      g.ellipse(0, -5.6, 7.9, 4.9, 0, 0, TAU);
      g.clip();
      rect(g, -9, -6.2, 18, 8, 'ink');
      ell(g, 0, -6.2, 7.9, 1, 'shade'); // the ink's surface
      g.restore();
      rect(g, -4.2, -14.6, 8.4, 5.4, 'ink');
      rect(g, -3.3, -13.8, 6.6, 3.8, 'paper');
      rect(g, -4.8, -15.6, 9.6, 1.6, 'ink'); // the lip
      line(g, -5.2, -8.4, -6.2, -4.8, 'paper', 0.8);
      line(g, -2, -12.8, -2, -10.8, 'ink', 0.4);
      ell(g, 4.4, -2.4, 1.2, 0.5, 'paper');
    });
  /* Flowers come in a few kinds, so a patch of them reads as a meadow rather than one stamp
     repeated: daisies (five, six or eight petals), tulips, a nodding bell, a sprig of tiny
     blossoms, a closed bud. `h` makes the stem taller or shorter. */
  const flowerSpr = (lean: number, red: boolean, form: FlowerForm = 'daisy6', h = 1) =>
    sprite(`flower${lean}${red}${form}${h}`, 26, 32, 13, 31, (g) => {
      const st = FLOWER_STEM[form] * h, tx = lean * 2.4;
      const fill: Tone = red ? 'red' : 'paper';
      const stem = (x2: number, y2: number, cx: number, cy: number, w = 0.9) => {
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(cx, cy, x2, y2);
        g.strokeStyle = RAW.ink;
        g.lineWidth = w;
        g.lineCap = 'round';
        g.stroke();
      };
      const leaf = (x: number, y: number, a: number, l: number, w = 1.9) => {
        g.save();
        g.translate(x, y);
        g.rotate(a);
        ell(g, l / 2, 0, l / 2 + 0.6, w, 'ink');
        ell(g, l / 2, 0, l / 2 - 0.1, w * 0.63, 'paper');
        line(g, 0, 0, l - 0.4, 0, 'ink', 0.3);
        g.restore();
      };
      if (form === 'daisy5' || form === 'daisy6' || form === 'daisy8') {
        stem(tx, -st, lean * 0.4, -st / 2);
        leaf(lean * 0.1, -st * 0.25, PI + 0.5, 5.5 * min(1, h));
        leaf(lean * 0.3, -st * 0.53, -0.5, 4.8 * min(1, h));
        const n = form === 'daisy5' ? 5 : form === 'daisy6' ? 6 : 8;
        const [r, a1, b1, a2, b2] = n === 5 ? [3.1, 2.8, 2, 2.1, 1.35] : n === 6 ? [3.3, 2.6, 1.7, 1.9, 1.05] : [3.5, 2.5, 1.15, 1.85, 0.6];
        const cy = -st - 1;
        for (let i = 0; i < n; i++) { const a = (i / n) * TAU - PI / 2; ell(g, tx + cos(a) * r, cy + sin(a) * r, a1, b1, 'ink', a); }
        for (let i = 0; i < n; i++) { const a = (i / n) * TAU - PI / 2; ell(g, tx + cos(a) * r, cy + sin(a) * r, a2, b2, fill, a); }
        ell(g, tx, cy, n === 8 ? 1.6 : 1.9, n === 8 ? 1.6 : 1.9, 'ink');
        ell(g, tx, cy, n === 8 ? 1 : 1.3, n === 8 ? 1 : 1.3, 'shade');
      } else if (form === 'tulip') {
        stem(tx, -st, lean * 0.3, -st / 2);
        // one long blade from the foot, and a shorter one the other way
        leaf(0, -0.5, -PI / 2 + 0.42, 9 * min(1, h), 1.5);
        leaf(0, -0.5, -PI / 2 - 0.6, 6 * min(1, h), 1.4);
        // a rounded cup with three soft points along its rim
        const b = -st + 0.6, cy = b - 3.6;
        const tips = (grow: number): V2[][] => [-1, 0, 1].map((i) => {
          const x = tx + i * 2.1, top = cy - 4.6 - (i ? 0 : 0.6) + grow * 0.2;
          return [[x - 1.6 - grow, cy - 0.6], [x - 0.3 * i, top - grow], [x + 1.6 + grow, cy - 0.6]];
        });
        ell(g, tx, cy, 3.6, 4, 'ink');
        tips(0.6).forEach((t) => poly(g, t, 'ink'));
        ell(g, tx, cy + 0.2, 2.7, 3.1, fill);
        tips(-0.2).forEach((t) => poly(g, t.map(([x, y]) => [x, y + 0.7] as V2), fill));
        line(g, tx - 1.05, cy - 2.6, tx - 0.9, cy + 2.6, 'ink', 0.35);
        line(g, tx + 1.05, cy - 2.6, tx + 0.9, cy + 2.6, 'ink', 0.35);
      } else if (form === 'bell') {
        // the stem rises, then nods over: the bell hangs off the end, a bud on a little side shoot
        const top: V2 = [tx + 0.6, -st];
        stem(top[0], top[1], lean * 0.3, -st / 2);
        g.beginPath();
        g.moveTo(top[0], top[1]);
        g.quadraticCurveTo(top[0] + 3.4, top[1] - 2.6, top[0] + 5.2, top[1] + 0.6);
        g.strokeStyle = RAW.ink;
        g.lineWidth = 0.8;
        g.stroke();
        leaf(lean * 0.1, -st * 0.3, PI + 0.55, 5.2 * min(1, h), 1.7);
        leaf(lean * 0.25, -st * 0.58, -0.45, 4.2 * min(1, h), 1.6);
        const bx = top[0] + 5.2, by = top[1] + 0.6;
        const bell = (k: number): V2[] => [
          [bx - 1.3 * k, by], [bx + 1.3 * k, by], [bx + 2.6 * k, by + 3.6 * k], [bx + 3.4 * k, by + 5.6 * k],
          [bx + 2 * k, by + 5 * k], [bx + 0.8 * k, by + 5.8 * k], [bx - 0.6 * k, by + 5 * k], [bx - 1.9 * k, by + 5.8 * k],
          [bx - 3 * k, by + 5 * k], [bx - 2.6 * k, by + 3.6 * k],
        ];
        poly(g, bell(1), 'ink');
        const cy = by + 3.4;
        poly(g, bell(1).map(([x, y]) => [bx + (x - bx) * 0.62, cy + (y - cy) * 0.62] as V2), fill);
        // the side shoot with a bud
        const sx = lean * 0.25 + (top[0] - lean * 0.25) * 0.7, sy = -st * 0.72;
        line(g, sx, sy, sx - 3.2, sy - 2.4, 'ink', 0.6);
        ell(g, sx - 3.5, sy - 3, 1.2, 1.7, 'ink', -0.5);
        ell(g, sx - 3.5, sy - 3.1, 0.6, 1, fill, -0.5);
      } else if (form === 'sprig') {
        // a wild sprig: three thin branches, each tipped with a knot of tiny blossoms
        stem(tx, -st, lean * 0.4, -st / 2, 0.7);
        const tips: V2[] = [[tx, -st], [tx - 3.8, -st * 0.78], [tx + 3.4, -st * 0.66]];
        line(g, lean * 0.2 + tx * 0.5, -st * 0.5, tips[1][0], tips[1][1], 'ink', 0.55);
        line(g, lean * 0.3 + tx * 0.7, -st * 0.4, tips[2][0], tips[2][1], 'ink', 0.55);
        leaf(lean * 0.05, -st * 0.2, PI + 0.6, 3.6, 1.3);
        leaf(lean * 0.15, -st * 0.32, -0.6, 3.2, 1.2);
        tips.forEach(([x, y], i) => {
          const dots: V2[] = [[0, -1.3], [-1.3, 0.2], [1.3, 0.2], [0, 1.2]].slice(0, i ? 3 : 4) as V2[];
          dots.forEach(([dx, dy]) => ell(g, x + dx, y + dy, 1.25, 1.25, 'ink'));
          dots.forEach(([dx, dy]) => ell(g, x + dx, y + dy, 0.6, 0.6, i === 0 && red ? 'red' : 'paper'));
        });
      } else {
        // a bud, still shut: a teardrop held in two sepals
        stem(tx, -st, lean * 0.4, -st / 2);
        leaf(lean * 0.1, -st * 0.35, PI + 0.5, 4.4 * min(1, h), 1.6);
        const cy = -st - 2.6;
        ell(g, tx, cy, 1.9, 3.1, 'ink');
        ell(g, tx, cy - 0.3, 1.15, 2.3, fill);
        poly(g, [[tx - 0.4, -st + 0.3], [tx - 2.6, cy + 0.2], [tx - 0.6, cy + 1.6]], 'ink');
        poly(g, [[tx + 0.4, -st + 0.3], [tx + 2.6, cy + 0.2], [tx + 0.6, cy + 1.6]], 'ink');
      }
    });
  const reelSpr = (f: number) =>
    sprite('reel' + f, 22, 16, 9, 13, (g) => {
      // a loose end of tape, trailing
      const wig = [0, 0.5, 0, -0.5][f];
      g.beginPath();
      g.moveTo(2, -0.6);
      g.quadraticCurveTo(6, -1.6 + wig, 10, -0.6);
      g.lineTo(10, 0.4);
      g.quadraticCurveTo(6, -0.6 + wig, 2, 0.4);
      g.closePath();
      g.fillStyle = RAW.red;
      g.fill();
      ell(g, 0, -5, 5.4, 5.4, 'ink');
      ell(g, 0, -5, 4.4, 4.4, 'red');
      for (const r of [3.6, 2.9]) {
        g.beginPath();
        g.arc(0, -5, r, 0, TAU);
        g.strokeStyle = RAW.ink;
        g.lineWidth = 0.25;
        g.stroke();
      }
      ell(g, 0, -5, 2, 2, 'ink');
      ell(g, 0, -5, 1.4, 1.4, 'paper');
      for (let k = 0; k < 3; k++) {
        const a = (f / 4) * (TAU / 3) + (k / 3) * TAU;
        ell(g, cos(a) * 0.8, -5 + sin(a) * 0.8, 0.35, 0.35, 'ink');
      }
      ell(g, -1.8, -7.4, 1, 0.5, 'paper', -0.6); // a glint
    });

  /* ---------- the ground, baked once per size ---------- */
  const tuftSpr = (i: number) =>
    sprite('tuft' + i, 16, 14, 8, 13, (g) => {
      const R = rng(40 + i), n = 5 + floor(R() * 4);
      for (let j = 0; j < n; j++) {
        const x0 = (j - n / 2) * 1.1 + (R() - 0.5), h = 4 + R() * 7, lean = (R() - 0.5) * 6 + (j - n / 2) * 0.6;
        g.beginPath();
        g.moveTo(x0 - 0.45, 0);
        g.quadraticCurveTo(x0 + lean * 0.3, -h * 0.6, x0 + lean, -h);
        g.quadraticCurveTo(x0 + lean * 0.3 + 0.3, -h * 0.55, x0 + 0.45, 0);
        g.fillStyle = RAW.ink;
        g.fill();
      }
    });
  const rockSpr = (i: number) =>
    sprite('rock' + i, 14, 10, 7, 9, (g) => {
      const R = rng(70 + i), r = 2.4 + R() * 2.4, pts: V2[] = [];
      for (let k = 0; k < 9; k++) {
        const a = PI + (k / 8) * PI, q = r * (0.75 + R() * 0.35);
        pts.push([cos(a) * q * 1.3, sin(a) * q * 0.9]);
      }
      pts.push([r * 1.2, 0.6], [-r * 1.2, 0.6]);
      g.save();
      g.lineJoin = 'round';
      g.beginPath();
      pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.strokeStyle = RAW.ink;
      g.lineWidth = 1;
      g.stroke();
      g.fillStyle = RAW.paper;
      g.fill();
      g.clip();
      ell(g, r * 0.5, 0.4, r * 1.1, r * 0.7, 'shade'); // the side away from the light
      line(g, -r * 0.2, -r * 0.6, r * 0.1, -r * 0.1, 'ink', 0.4); // a crack
      g.restore();
      ell(g, 0, 0.9, r * 1.5, 0.8, 'dots'); // its shadow
    });
  const treeSpr = (i: number) =>
    sprite('tree' + i, 18, 24, 9, 23, (g) => {
      const R = rng(90 + i), h = 9 + R() * 8;
      line(g, 0, 0, 0, -h * 0.55, 'ink', 0.6);
      for (let k = 0; k < 6; k++) {
        const a = R() * TAU, q = R() * 2.4;
        ell(g, cos(a) * q, -h + 2 + sin(a) * q * 0.8, 2.6 + R() * 1.6, 2.4 + R() * 1.4, 'dots');
      }
      ell(g, -0.6, -h + 1, 2.4, 2, 'dots');
    });
  function bakeGround() {
    ground = document.createElement('canvas');
    const PW = W * RS, PH = H * RS;
    ground.width = PW;
    ground.height = PH;
    const gx = ground.getContext('2d')!;
    const img = gx.createImageData(PW, PH), d = img.data;
    const R = rng(7);
    const ph = [R() * 9, R() * 9, R() * 9, R() * 9];
    const ridge = (x: number, f: number, p: number) => 0.55 * sin(x * f + p) + 0.3 * sin(x * f * 2.3 + p * 2) + 0.15 * sin(x * f * 5.7 + p * 0.5);
    const far = (x: number) => HY - 7 - ((H - SKY) * 0.1) * (0.6 + 0.5 * ridge(x, 0.016, ph[0]));
    const near = (x: number) => HY - ((H - SKY) * 0.045) * (0.6 + 0.5 * ridge(x, 0.03, ph[1]));
    const put = (x: number, y: number, a = 255) => {
      if (x < 0 || y < 0 || x >= PW || y >= PH) return;
      const i = (y * PW + x) * 4;
      d[i] = PAL.ink[0]; d[i + 1] = PAL.ink[1]; d[i + 2] = PAL.ink[2]; d[i + 3] = a;
    };
    // the land's patchiness, at world resolution (cheap), then looked up per pixel
    const patch = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
      patch[y * W + x] = clamp((vnoise(x * 0.05, y * 0.12) * 0.7 + vnoise(x * 0.17, y * 0.4) * 0.3 - 0.5) * 3, 0, 1);
    const line1 = 0.45; // ridge line thickness, world units
    for (let px = 0; px < PW; px++) {
      const u = px / RS;
      const f = far(u), n = near(u), sf = far(u + 1) - far(u - 1), sn = near(u + 1) - near(u - 1);
      // far hills: a fine line, hatched-in shade on the slopes that face away
      for (let py = floor(f * RS); py < n * RS; py++) {
        const k = py / RS - f;
        const hatch = (px + py) % 5 === 0 ? 1 : 0.25;
        const tone = k < line1 ? 0.55 : (sf > 0 ? 0.16 * exp(-k / 6) * hatch : 0.012 * exp(-k / 4));
        if (tone > hash(px, py)) put(px, py, 190);
      }
      // the near ridge and the ground
      for (let py = floor(n * RS); py < PH; py++) {
        const v = py / RS, k = v - n;
        const depth = (v - HY) / (H - HY);
        let tone: number;
        if (k < line1) tone = 0.95;
        else if (k < 5) tone = (sn > 0 ? 0.22 : 0.09) * (1 - k / 5) ** 1.5;
        else tone = 0.0015 + depth * 0.005 + patch[min(H - 1, floor(v)) * W + min(W - 1, floor(u))] * 0.04;
        if (tone > hash(px + 31, py)) put(px, py);
      }
    }
    // the ink puddle: dark water, a bright streak where it catches the light
    const P = puddle;
    for (let py = floor((P.y - P.r * 0.45) * RS); py <= (P.y + P.r * 0.45) * RS; py++)
      for (let px = floor((P.x - P.r * 1.25) * RS); px <= (P.x + P.r * 1.25) * RS; px++) {
        const x = px / RS, y = py / RS;
        const e = hypot((x - P.x) / P.r, (y - P.y) / (P.r * 0.32));
        if (e < 0.88) {
          // short bright ripples where it catches the light
          const ry = (y - P.y) / (P.r * 0.32), rx = (x - P.x) / P.r;
          const streak = (abs(ry + 0.35) < 0.07 && rx > -0.5 && rx < -0.1) || (abs(ry - 0.15) < 0.06 && rx > 0.05 && rx < 0.35);
          if (!streak && (y < P.y ? 0.7 : 0.5) * (1 - e * 0.35) > hash(px, py + 9)) put(px, py);
        } else if (e < 1.1 && (1 - abs(e - 0.98) / 0.12) * (y > P.y ? 1 : 0.65) > hash(px + 3, py)) put(px, py);
        else if (e < 1.45 && y > P.y && 0.12 * (1.45 - e) > hash(px + 7, py)) put(px, py); // damp ground round it
      }
    gx.putImageData(img, 0, 0);
    // things on the land, back to front
    const stamp = (spr: Sprite, x: number, y: number, flip = false) => {
      gx.save();
      gx.translate(round(x * RS), round(y * RS));
      if (flip) gx.scale(-1, 1);
      gx.drawImage(spr.cv, -spr.ox, -spr.oy);
      gx.restore();
    };
    const marks: { y: number; fn: () => void }[] = [];
    const nTrees = max(3, floor(W / 70));
    for (let i = 0; i < nTrees; i++) {
      const x = (i + 0.2 + R() * 0.6) * (W / nTrees);
      if (R() < 0.35) continue;
      stamp(treeSpr(i % 4), x, far(x) + 1.2);
    }
    const nTufts = max(7, floor(W / 28));
    const clear = (x: number, y: number) =>
      hypot((x - P.x) / (P.r * 1.3), (y - P.y) / (P.r * 0.6)) > 1 && !ents.some((e) => abs(e.x - x) < 16 && abs(e.y - y) < 6);
    for (let i = 0; i < nTufts; i++) {
      const x = R() * W, y = lerp(HY + 3, H - 2, R() ** 0.8);
      if (clear(x, y)) marks.push({ y, fn: () => stamp(tuftSpr(i % 6), x, y, R() < 0.5) });
    }
    for (let i = 0; i < nTufts / 2.5; i++) {
      const x = R() * W, y = lerp(bandTop, H - 2, R());
      if (clear(x, y)) marks.push({ y, fn: () => stamp(rockSpr(i % 5), x, y, R() < 0.5) });
    }
    for (let i = 0; i < nTufts; i++) {
      // pebbles and specks
      const x = R() * W, y = lerp(HY + 4, H - 2, R()), r = 0.5 + R() * 0.9;
      if (!clear(x, y)) continue;
      marks.push({ y, fn: () => { gx.beginPath(); gx.ellipse(x * RS, y * RS, r * RS, r * 0.6 * RS, 0, 0, TAU); gx.strokeStyle = css(PAL.ink); gx.lineWidth = max(1, RS * 0.25); gx.stroke(); } });
    }
    marks.sort((a, b) => a.y - b.y).forEach((m) => m.fn());
  }

  /* ============================================================ the cats */
  interface Step {
    go?: V2; run?: boolean;
    pose?: Pose; dur?: number; expr?: Expr; face?: 1 | -1;
    hop?: { x: number; y: number; z: number; perch: Ent | null; inBox?: boolean };
    call?: () => void;
  }
  interface Cat {
    id: number; coat: Coat; big: number; sz: number;
    x: number; y: number; z: number; dir: 1 | -1;
    pose: Pose; expr: Expr; until: number;
    plan: Step[]; step: Step | null;
    dist: number; stepLen: number; ph: number; pace: number;
    blinkAt: number; blinkEnd: number;
    bubble: { kind: string; t0: number; dur: number } | null;
    nextZ: number;
    hop: { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; k: number; done: () => void } | null;
    perch: Ent | null; inBox: boolean;
    follow: boolean; followCool: number; followUntil: number;
    look: V2 | null;
    play: Play | null; reelCool: number;
    lo: number; hi: number; // where its feet can go without the drawing running off the edge (from its current pose)
  }
  let cats: Cat[] = [];
  const COATS: { coat: Coat; big: number; sz: number }[] = [
    { coat: 'patch', big: 1, sz: 1 },
    { coat: 'tabby', big: 1, sz: 1 },
    { coat: 'spots', big: 1, sz: 0.95 },
    { coat: 'ink', big: 1.16, sz: 0.72 }, // the kitten: small, with a big head
  ];

  /* Playing with the reel, in stages:
     run    to just beside it (always from one side, so it never dithers back and forth)
     crouch a wiggle, sizing it up
     swat   a paw flick that sends it rolling, or
     pounce a little leap onto it, batting it away on landing
     done   after a few goes (or if it's taking too long): sits, pleased with itself */
  interface Play { stage: 'run' | 'crouch' | 'swat' | 'pounce' | 'done'; t0: number; dur: number; side: 1 | -1; bats: number; max: number; hit: boolean; endAt: number; fast: boolean; at: boolean; waitUntil: number; noWaitUntil: number }
  const catSprite = (c: Cat, pose: Pose, f: number) => {
    const blink = blinking(c);
    const look = c.look ? `${c.look[0]},${c.look[1]}` : '';
    const s = c.sz * catScale;
    return sprite(`${c.coat}|${pose}|${f}|${c.expr}|${blink}|${look}|${s.toFixed(2)}`, 80, 64, 34, 56, (g) => {
      g.scale(s, s);
      const r = POSES[pose].rig(f);
      if (c.look && !r.look) r.look = c.look;
      r.expr = r.expr || c.expr; // the pose's own face (asleep, waving) wins over the cat's mood
      if (blink && r.expr === 'open') r.expr = 'shut';
      drawCat(g, r, c.coat, c.big);
    });
  };
  const blinking = (c: Cat) => performance.now() < c.blinkEnd;

  function placeCats(t: number) {
    const n = W < 260 ? 3 : 4;
    cats = COATS.slice(0, n).map((k, i) => ({
      id: i, ...k,
      x: lerp(W * 0.15, W * 0.85, (i + 0.5) / n) + rand(-10, 10), y: lerp(bandTop, bandBot, rand(0.2, 0.9)), z: 0,
      dir: chance(0.5) ? 1 : -1,
      pose: 'idle', expr: 'open', until: t + rand(0.5, 3), plan: [], step: null,
      dist: 0, stepLen: 0, ph: rand(0, 4), pace: rand(0.85, 1.15),
      blinkAt: t + rand(1, 5), blinkEnd: 0, bubble: null, nextZ: 0, hop: null,
      perch: null, inBox: false, follow: false, followCool: rand(0.5, 2), followUntil: 0, look: null, play: null, reelCool: 0, lo: 0, hi: 0,
    }));
    const bk = books(), bx = box();
    const top = cats[0], kit = cats.find((c) => c.coat === 'ink') || cats[cats.length - 1];
    Object.assign(top, { x: bk.x, y: bk.y + 0.5, z: BOOK_TOP, perch: bk, dir: 1, pose: 'sit' });
    top.plan = [{ pose: 'sit', dur: rand(8, 14) }, { pose: 'look', dur: 3 }];
    bk.by = top;
    Object.assign(kit, { x: bx.x + 1, y: bx.y - 0.5, z: 0, perch: bx, inBox: true, dir: -1, pose: 'sleep' });
    kit.plan = [{ pose: 'sleep', dur: rand(9, 16) }, { pose: 'sit', dur: 3 }, { pose: 'look', dur: 2 }];
    bx.by = kit;
    if (reduce) {
      // a still picture: each cat doing one quiet thing
      const still: Pose[] = ['sit', 'idle', 'sleep', 'sleep'];
      cats.forEach((c, i) => (c.pose = still[i]));
    }
  }

  /* The flowers: scattered by a seeded draw, so they fall somewhere natural (never on a grid, a
     few in little clumps) but the same width always grows the same meadow. A phone's address bar
     sliding only deepens the ground, and the flowers keep their places. How many, and how far
     apart, goes by the width and by whether the garden is a shallow strip or deep ground. */
  function meadow(props: [Ent, number][]): Ent[] {
    type Fl = Ent & { k: number };
    const R = rng(311 + W), at = (k: number) => round(W * k);
    // a phone or tablet held upright, where the garden is deep ground. Read from the screen's
    // shape, not the garden's measured depth: that settles late on a real phone and moves with the
    // address bar, and the meadow must not be replanted (nor the cats moved) while you scroll
    const deep = DEEP.matches && !!frame.closest('.in-rail');
    const depth = deep ? 150 : 40; // nominal, for spacing (the real depth moves with the address bar)
    const spots = clamp(round(W / (deep ? 48 : 95)), 3, deep ? 7 : 8);
    const gap = deep ? 40 : 34;
    // what the flowers keep clear of, in (x, k) with k down the ground from 0 to 1: x half-width,
    // then how far behind and in front (nominal units). The books and the box stand tall, so a
    // flower just behind one would poke up out of it: they want far more room behind than in front
    // (from the props' k, never their y on screen, which shifts with the depth and would replant)
    const keep: [number, number, number, number, number][] = props.map(([e, k]) => {
      const tall = e.kind === 'books' || e.kind === 'box';
      return [e.x, k, e.kind === 'books' ? 30 : e.kind === 'box' ? 34 : 16, tall ? 52 : 30, tall ? 18 : 12];
    });
    keep.push([at(0.36), 0.72, clamp(W * 0.05, 14, 26) + 14, 16, 16]); // the puddle, wide and flat
    keep.push([at(0.46), 0.58, 14, 14, 14]); // where the reel starts
    const clearOf = ([px, pk, rx, back, front]: number[], x: number, k: number) =>
      hypot((x - px) / rx, ((k - pk) * depth) / (k < pk ? back : front));
    const out: Fl[] = [];
    const room = (x: number, k: number, d: number, skip?: Fl) =>
      x > 10 && x < W - 10 &&
      keep.every((p) => clearOf(p, x, k) > 1) &&
      out.every((f) => f === skip || hypot(x - f.x, (k - f.k) * depth) > d);
    // the kinds, dealt round the families (a daisy, a tulip, a bell, a sprig, in a shuffled order,
    // then round again) so even a phone's four flowers are four different kinds
    const shuffle = <T>(a: T[]) => { for (let i = a.length - 1; i > 0; i--) { const j = floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const daisies = shuffle<FlowerForm>(['daisy5', 'daisy6', 'daisy8']);
    const deck: FlowerForm[] = [];
    for (let round = 0; round < 3; round++) deck.push(...shuffle<FlowerForm>([daisies[round], 'tulip', 'bell', 'sprig']));
    // one flower to each stretch of the width and each band down the ground (so no side and no
    // depth goes bare, yet nothing lines up). The stretches take their turn in a random order, and
    // each picks, of the bands still free, the one with the most open ground around it (away from
    // the props and the flowers already in); then a spot anywhere within that cell. A cell with no
    // room, for the props, takes what room its stretch has, or goes without.
    let reds = 0, n = 0;
    const cw = (W - 20) / spots, free = [...Array(spots).keys()];
    const openness = (x: number, k: number) => min(
      ...keep.map((p) => clearOf(p, x, k) * 20),
      ...out.map((f) => hypot(x - f.x, (k - f.k) * depth)),
      999,
    );
    for (const i of shuffle([...Array(spots).keys()])) {
      const mid = 10 + cw * (i + 0.5);
      let pick = 0, best = -1;
      free.forEach((r, j) => { const o = openness(mid, 0.04 + ((r + 0.5) / spots) * 0.9) + R() * 12; if (o > best) { best = o; pick = j; } });
      const row = free.splice(pick, 1)[0];
      let x = 0, k = 0, ok = false;
      for (let tries = 0; tries < 16 && !ok; tries++) {
        x = round(10 + cw * (i + 0.1 + R() * 0.8));
        k = 0.04 + (tries < 8 ? (row + 0.1 + R() * 0.8) / spots : R()) * 0.9;
        ok = room(x, k, gap);
      }
      if (!ok) continue;
      const form = deck[n++ % deck.length];
      const red = (reds < spots * 0.4 && R() < 0.45) || (!reds && n === spots);
      if (red) reds++;
      const f = { kind: 'flower', x, k, y: 0, ph: R() * 6, sway: 0, red, form, h: [0.85, 1, 1, 1.15][floor(R() * 4)] } as Fl;
      out.push(f);
      // now and then something small close by: a bud, or a little sprig (never a second big
      // flower: two heads side by side read as clutter)
      if (R() < 0.35) {
        const side = R() < 0.5 ? -1 : 1;
        const cx = round(x + side * (6 + R() * 5)), ck = clamp(k + (R() - 0.4) * (10 / depth), 0.03, 0.97);
        if (room(cx, ck, 6, f) && out.every((o) => o === f || hypot(cx - o.x, (ck - o.k) * depth) > gap * 0.6)) {
          const cf: FlowerForm = form === 'sprig' || R() < 0.7 ? 'bud' : 'sprig';
          out.push({ kind: 'flower', x: cx, k: ck, y: 0, ph: R() * 6, sway: 0, red: cf === 'bud' ? red : false, form: cf, h: 0.8 } as Fl);
        }
      }
    }
    // back to front, placed on the ground as it is now
    return out.sort((a, b) => a.k - b.k).map(({ k, ...e }) => ({ ...e, y: round(lerp(bandTop, bandBot, k)) }));
  }

  function layout() {
    const cw = frame.clientWidth, ch = frame.clientHeight;
    W = Math.ceil(cw / A);
    H = Math.ceil(ch / A);
    const rs = A * clamp(round(devicePixelRatio || 1), 1, 2);
    if (rs !== RS) { RS = rs; spriteCache.clear(); }
    cv.width = W * RS;
    cv.height = H * RS;
    cv.style.width = W * A + 'px';
    cv.style.height = H * A + 'px';
    ctx.imageSmoothingEnabled = false;
    HY = SKY + min(40, round((H - SKY) * 0.38)); // a tall garden (on a phone) gets more ground, not more sky
    bandTop = HY + 14;
    bandBot = H - 4 - round(underPx() / A);
    catScale = cw < 640 ? 0.64 : 0.76;
    // props, laid out across the width (the far ones only where there's room)
    const at = (k: number) => round(W * k);
    const fy = (k: number) => round(lerp(bandTop, bandBot, k));
    puddle = { x: at(0.36), y: fy(0.72), r: clamp(W * 0.05, 14, 26) };
    // where the props stand, k down the ground from 0 to 1
    const stands: [Ent, number][] = [
      [{ kind: 'books', x: at(0.12), y: 0, top: BOOK_TOP, by: null }, 0.35],
      [{ kind: 'box', x: at(W < 300 ? 0.78 : 0.68), y: 0, by: null }, 0.42],
    ];
    if (W > 300) stands.push([{ kind: 'inkwell', x: at(0.5), y: 0 }, 0.28]); // not on a phone: too much in too little
    stands.forEach(([e, k]) => (e.y = fy(k)));
    const next: Ent[] = stands.map(([e]) => e);
    next.push(...meadow(stands));
    bakeGround();
    // the same props as before, only the ground deeper or shallower (a phone's address bar sliding
    // in or out): move them where they belong and keep them, so whoever is on them stays put
    if (next.length === ents.length && next.every((e, i) => e.kind === ents[i].kind && e.x === ents[i].x)) {
      ents.forEach((e, i) => (e.y = next[i].y));
      return true;
    }
    ents = next;
    reel = { x: at(0.46), y: fy(0.58), vx: 0, vy: 0, spin: 0, face: -1, by: null, bumpAt: 0, flickAt: -1e9 };
    return false;
  }

  const clampX = (x: number) => clamp(x, 20, W - 20);
  const clampY = (y: number) => clamp(y, bandTop, bandBot);
  // a game with the reel going on: the reel and its chaser get the ground around them to themselves
  const GAME_R = 46;
  const inGame = (x: number, y: number, r = GAME_R) => {
    const c = reel.by;
    if (!c || !c.play) return false;
    if (hypot(x - reel.x, (y - reel.y) * 1.6) < r || hypot(x - c.x, (y - c.y) * 1.6) < r) return true;
    // and a narrower lane between the two, where the chaser is about to run
    const ax = reel.x - c.x, ay = (reel.y - c.y) * 1.6, L = ax * ax + ay * ay;
    if (L < 1) return false;
    const k = clamp(((x - c.x) * ax + (y - c.y) * 1.6 * ay) / L, 0, 1);
    return hypot(x - (c.x + ax * k), (y - c.y) * 1.6 - ay * k) < min(r, 24);
  };
  // would walking from c to g take it into (or straight across) the game?
  const intoGame = (c: Cat, g: V2) => {
    const p = reel.by;
    if (!p || !p.play || p === c) return false;
    if (inGame(g[0], g[1], GAME_R + 10)) return true;
    const gx = (reel.x + p.x) / 2;
    return (g[0] - gx) * (c.x - gx) < 0;
  };
  // somewhere to go: of a few random spots, the one with the most room (cats like their space)
  const randSpot = (self?: Cat): V2 => {
    let best: V2 = [clampX(rand(0, W)), rand(bandTop, bandBot)], room = -1e9;
    for (let i = 0; i < 8; i++) {
      const p: V2 = [clampX(rand(0, W)), rand(bandTop, bandBot)];
      let r = 1e9;
      if (inGame(p[0], p[1], GAME_R + 10)) r = -1; // never into the middle of somebody's game
      else if (self && intoGame(self, p)) r = -0.5; // nor across it: somewhere on its own side
      for (const o of cats) if (o !== self) r = min(r, hypot(o.x - p[0], (o.y - p[1]) * 2.2));
      r = min(r, hypot(reel.x - p[0], (reel.y - p[1]) * 2.2) + 8); // not right on top of the reel
      if (r > room) { room = r; best = p; }
    }
    if (room < 0 && self && reel.by?.play) {
      // boxed in between the game and the wall: step aside across the ground (front or back) instead
      const gx = (reel.x + reel.by.x) / 2;
      const far = reel.y < (bandTop + bandBot) / 2 ? bandBot - 2 : bandTop + 2;
      return [clampX(self.x + (self.x < gx ? -12 : 12)), far];
    }
    return best;
  };
  const SPACE = 34; // how close another cat may come before it steps aside
  const books = () => ents.find((e) => e.kind === 'books')!;
  const box = () => ents.find((e) => e.kind === 'box')!;

  /* ---------- talking (bubbles) ---------- */
  function say(c: Cat, kind: string, t: number, dur = 1.4) {
    c.bubble = { kind, t0: t, dur };
  }

  /* ---------- plans ---------- */
  function release(c: Cat) {
    if (c.perch && c.perch.by === c) c.perch.by = null;
  }
  // a spot it was heading for but gave up on (called away, the mouse, the reel) is free again
  function unreserve(c: Cat) {
    for (const e of ents) if (e.by === c && c.perch !== e) e.by = null;
  }
  // get down from wherever it is, then do `next`
  function comeDown(c: Cat, next: Step[]) {
    const p = c.perch;
    if (p && (c.z > 0 || c.inBox)) {
      const tx = clampX(p.x + (c.x < W / 2 ? 18 : -18)), ty = clampY(p.y + 6);
      c.plan = [{ hop: { x: tx, y: ty, z: 0, perch: null } }, ...next];
    } else c.plan = next;
    c.step = null;
  }
  function think(c: Cat, t: number) {
    unreserve(c);
    c.expr = 'open';
    c.look = null;
    const bk = books(), bx = box();
    const others = cats.filter((o) => o !== c && !o.inBox && o.z === 0 && !o.play);
    const opts: [number, () => Step[]][] = [
      [4, () => [{ go: randSpot(c) }, { pose: 'idle', dur: rand(1, 3) }]],
      [3, () => [{ pose: 'sit', dur: rand(4, 9) }]],
      [2, () => [{ pose: 'look', dur: rand(3, 5) }]],
      [2, () => [{ pose: 'sit', dur: 1.2 }, { pose: 'sleep', dur: rand(10, 20) }, { pose: 'stretch', dur: 1.6 }]],
      [2, () => [{ pose: 'sit', dur: 0.8 }, { pose: 'groom', dur: rand(3, 5) }, { pose: 'sit', dur: rand(1, 3) }]],
      [1, () => [{ pose: 'stretch', dur: 1.8 }, { pose: 'idle', dur: 1 }]],
      [1, () => { const p = randSpot(c); return [{ go: p }, { pose: 'dig', dur: rand(1.8, 3) }, { pose: 'sit', dur: 2 }]; }],
      [1.5, () => [{ go: [clampX(puddle.x - puddle.r * 1.3), clampY(puddle.y - 2)] }, { pose: 'drink', dur: rand(2.5, 4), face: 1 }, { pose: 'sit', dur: 1.5, expr: 'happy' }]],
      [0.6, () => [{ pose: 'wave', dur: 2.4 }]],
    ];
    const perchOpts: (() => Step[])[] = [];
    if (!bk.by)
      opts.push([5, () => {
        bk.by = c;
        return [{ go: [clampX(bk.x + (c.x < bk.x ? -20 : 20)), clampY(bk.y + 3)] }, { hop: { x: bk.x, y: bk.y + 0.5, z: BOOK_TOP, perch: bk } }, { pose: 'sit', dur: rand(10, 18) }, ...(chance(0.4) ? [{ pose: 'groom' as Pose, dur: rand(3, 5) }] : []), { pose: 'look', dur: 3 }];
      }]);
    if (!bk.by) perchOpts.push(opts[opts.length - 1][1]);
    if (!bx.by)
      opts.push([5, () => {
        bx.by = c;
        return [{ go: [clampX(bx.x - 22), clampY(bx.y + 2)] }, { hop: { x: bx.x + 1, y: bx.y - 0.5, z: 0, perch: bx, inBox: true } }, { pose: 'sit', dur: rand(4, 7) }, ...(chance(0.6) ? [{ pose: 'sleep' as Pose, dur: rand(8, 14) }] : []), { pose: 'look', dur: 2 }];
      }]);
    if (!bx.by) perchOpts.push(opts[opts.length - 1][1]);
    if (others.length)
      opts.push([0.4, () => {
        const o = others[floor(rand(0, others.length))];
        const side = c.x < o.x ? -1 : 1;
        return [{ go: [clampX(o.x + side * 30 * c.sz), clampY(o.y)] }, { call: () => { c.dir = o.x > c.x ? 1 : -1; say(c, 'heart', clock, 1.6); } }, { pose: 'sit', dur: 2.5, expr: 'happy' }];
      }]);
    if (c.perch || c.inBox) {
      comeDown(c, []);
      return;
    }
    const crowd = cats.some((o) => o !== c && !o.inBox && o.z === 0 && hypot(o.x - c.x, (o.y - c.y) * 2.2) < SPACE);
    if (crowd && perchOpts.length) {
      c.plan = perchOpts[floor(rand(0, perchOpts.length))]();
      c.step = null;
      return;
    }
    if (crowd && chance(0.8)) {
      c.plan = [{ go: randSpot(c) }, { pose: chance(0.5) ? 'sit' : 'idle', dur: rand(2, 5) }];
      c.step = null;
      return;
    }
    const total = opts.reduce((s, o) => s + o[0], 0);
    let r = rand(0, total);
    for (const [w, fn] of opts) {
      if ((r -= w) <= 0) { c.plan = fn(); break; }
    }
    // whatever it fancied, it doesn't walk into the reel game to do it: it picks somewhere quieter
    const g = c.plan[0]?.go;
    if (g && intoGame(c, g)) { unreserve(c); c.plan = [{ go: randSpot(c) }, { pose: 'sit', dur: rand(2, 4) }]; }
    c.step = null;
  }

  function walk(c: Cat, tx: number, ty: number, speed: number, dt: number, avoid = true): boolean {
    // never aim past where it fits: otherwise the edge keeps easing it back and it walks on the spot for ever
    if (c.hi > c.lo) tx = clamp(tx, c.lo, c.hi);
    const dx = tx - c.x, dy = ty - c.y, d = hypot(dx, dy);
    if (d < speed * dt + 0.8) {
      if (abs(dx) > 0.3) c.dir = dx > 0 ? 1 : -1;
      c.dist += d;
      c.x = tx;
      c.y = ty;
      return true;
    }
    let vx = (dx / d) * speed, vy = (dy / d) * speed;
    for (const o of cats) {
      if (!avoid || o === c || o.inBox || o.z > 0) continue;
      const ax = c.x - o.x, ay = (c.y - o.y) * 1.8, q = hypot(ax, ay);
      if (q < SPACE && q > 0.01) { vx += (ax / q) * (SPACE - q) * 0.7; vy += (ay / q) * (SPACE - q) * 0.35; }
    }
    // and round the reel, rather than over it (unless it's the one they're after)
    if (avoid) {
      const ax = c.x - reel.x, ay = (c.y - reel.y) * 2, q = hypot(ax, ay);
      if (q < 16 && q > 0.01) { vx += (ax / q) * (16 - q) * 1.2; vy += (ay / q) * (16 - q) * 0.9; }
    }
    c.x = clampX(c.x + vx * dt);
    c.y = clampY(c.y + vy * dt);
    if (abs(vx) > 1) c.dir = vx > 0 ? 1 : -1;
    const moved = hypot(vx, vy) * dt;
    c.dist += moved;
    c.stepLen += moved;
    if (c.stepLen > 9 * c.sz) {
      c.stepLen = 0;
      prints.push({ x: c.x - c.dir * 2, y: c.y + (prints.length % 2 ? 1 : -0.5), t: performance.now() / 1000 });
      if (prints.length > 80) prints.shift();
    }
    return false;
  }

  function startHop(c: Cat, h: NonNullable<Step['hop']>, done: () => void) {
    c.hop = { x0: c.x, y0: c.y, z0: c.z, x1: h.x, y1: h.y, z1: h.z, k: 0, done };
    if (abs(h.x - c.x) > 1) c.dir = h.x > c.x ? 1 : -1;
    if (!h.perch) { release(c); c.perch = null; c.inBox = false; }
    else { c.perch = h.perch; h.perch.by = c; }
    puff(c.x, c.y, 4);
  }

  function runStep(c: Cat, t: number, dt: number) {
    if (!c.step) {
      c.step = c.plan.shift() || null;
      if (!c.step) { think(c, t); return; }
      const s = c.step;
      if (s.pose) { c.pose = s.pose; c.until = t + (s.dur || 2); if (s.expr) c.expr = s.expr; if (s.face) c.dir = s.face; }
      if (s.hop) {
        const h = s.hop;
        startHop(c, h, () => { c.inBox = !!h.inBox; c.step = null; });
      }
      if (s.call) { s.call(); c.step = null; }
      return;
    }
    const s = c.step;
    if (s.go) {
      c.pose = s.run ? 'run' : 'walk';
      if (walk(c, s.go[0], s.go[1], (s.run ? 42 : 15) * c.pace, dt)) { c.step = null; c.pose = 'idle'; }
    } else if (s.pose && t > c.until) {
      c.step = null;
      if (s.expr) c.expr = 'open';
    }
  }

  function stepCat(c: Cat, t: number, dt: number) {
    // a hop in progress: nothing interrupts it
    if (c.hop) {
      const h = c.hop;
      h.k = min(1, h.k + dt * 2.1);
      c.x = lerp(h.x0, h.x1, h.k);
      c.y = lerp(h.y0, h.y1, h.k);
      c.z = lerp(h.z0, h.z1, h.k) + sin(h.k * PI) * 13;
      c.pose = h.k < 0.15 || h.k > 0.9 ? 'crouch' : 'jump';
      if (h.k >= 1) { c.hop = null; c.z = h.z1; c.pose = 'idle'; puff(c.x, c.y, 3); h.done(); }
      return;
    }
    if (t > c.blinkAt) { c.blinkEnd = performance.now() + 140; c.blinkAt = t + rand(2.5, 6); }
    const sleeping = c.pose === 'sleep';
    if (sleeping && t > c.nextZ) { c.nextZ = t + 2.3; say(c, 'z', t, 2); }

    // the pointer: come and see
    const perched = !!(c.perch && (c.z > 0 || c.inBox));
    if (pointer.on && perched && abs(pointer.x - c.x) > 6 && abs(pointer.x - c.x) < 110) c.dir = pointer.x > c.x ? 1 : -1;
    if (pointer.on && !c.play && !perched && !inGame(pointer.x, pointer.y + 12, GAME_R + 10)) {
      const px = pointer.x, py = pointer.y;
      const far = py < bandTop - 6;
      const m = far ? abs(px - c.x) : hypot(px - c.x, (py - (c.y - 12)) * 1.2);
      const near = m < (sleeping ? 16 : 100);
      if (c.follow && t > c.followUntil) {
        // seen enough: off it goes, and it won't come again for a while
        c.follow = false;
        c.look = null;
        c.followCool = t + rand(5, 10);
        c.plan = [{ pose: 'sit', dur: rand(0.6, 1.4) }, { go: randSpot(c) }];
        c.step = null;
      }
      const others = cats.filter((o) => o !== c && o.follow).length;
      if (near && !c.follow && t > c.followCool && (others >= 2 || !chance(0.8))) {
        c.followCool = t + rand(3, 6); // not interested just now (or two are already there)
      }
      if (near && t > c.followCool) {
        if (!c.follow) {
          c.follow = true;
          c.followUntil = t + rand(6, 12);
          c.expr = 'open';
          say(c, 'bang', t, 0.9);
          unreserve(c);
          c.plan = [];
          c.step = null;
        }
        if (c.hop || c.plan.length) { runStep(c, t, dt); return; }
        // come close, but not right under it
        const side = c.x < px ? -1 : 1;
        const tx = clampX(px + side * (others ? 30 : 20)), ty = far ? c.y : clampY(py + 4);
        const d = hypot(tx - c.x, ty - c.y);
        c.look = [clamp(round((px - c.x) / 30) * c.dir, -1, 1), py < c.y - 30 ? -1 : 0] as V2;
        if (d > 6) {
          c.pose = 'walk';
          walk(c, tx, ty, d > 40 ? 22 : 15, dt);
        } else {
          c.pose = 'sit';
          if (abs(px - c.x) > 4) c.dir = px > c.x ? 1 : -1;
          c.look = [abs(px - c.x) > 8 ? 1 : 0, py < c.y - 30 ? -1 : 0];
        }
        return;
      }
    }
    if (c.follow) {
      c.follow = false;
      c.look = null;
      c.followCool = t + rand(3, 6);
      c.plan = [{ pose: 'sit', dur: rand(0.8, 2) }];
      c.step = null;
    }

    // the reel
    if (c.play) { playReel(c, c.play, t, dt); return; }
    runStep(c, t, dt);
  }

  /* ---------- the things that aren't cats ---------- */
  interface Mote { x: number; y: number; vx: number; vy: number; g: number; life: number; max: number; tone: Tone }
  let motes: Mote[] = [];
  let prints: { x: number; y: number; t: number }[] = [];
  let rings: { x: number; y: number; r: number; life: number }[] = [];

  /* ---------- visitors from the air: a butterfly, a moth, a bird ----------
     Now and then something flies through: never more than one at a time, and with a long, uneven
     gap between visits. A butterfly dawdles across low and may stop on a flower for a moment; a moth
     zig-zags (more of them in the dark theme); a bird crosses high over the hills, flapping and
     gliding. The nearest cat or two sitting about turn their heads to watch it go by. */
  type FlyKind = 'butterfly' | 'moth' | 'bird';
  interface Flyer {
    kind: FlyKind; x: number; y: number; gy: number; z: number; dir: 1 | -1; speed: number;
    t0: number; ph: number; flower: Ent | null; restUntil: number; rested: boolean;
    // the bird: where it is in a wingbeat (0–1), flapping or gliding until when, and climbing or sinking
    wing: number; gliding: boolean; modeUntil: number; vy: number;
  }
  let flyer: Flyer | null = null;
  let nextFly = rand(12, 25); // the first visitor comes after a little while on screen
  const watchers = new Set<Cat>();

  const butterflySpr = (f: number) =>
    sprite('bfly' + f, 16, 14, 8, 7, (g) => {
      const k = [1, 0.62, 0.2, 0.62][f]; // the wings beat: open, half, edge-on, half
      for (const sd of [-1, 1]) {
        g.save();
        g.scale(sd * k, 1);
        ell(g, 2.7, -1.7, 3, 2.3, 'ink', -0.5);
        ell(g, 2.1, 1.7, 2.2, 1.8, 'ink', 0.5);
        ell(g, 2.7, -1.7, 2.25, 1.6, 'paper', -0.5);
        ell(g, 2.1, 1.7, 1.5, 1.15, 'paper', 0.5);
        ell(g, 3.3, -2, 0.95, 0.85, 'red');
        ell(g, 2.2, 1.8, 0.45, 0.45, 'ink');
        g.restore();
      }
      ell(g, 0, 0.2, 0.55, 2.4, 'ink');
      line(g, 0, -2, -1.4, -4.5, 'ink', 0.35);
      line(g, 0, -2, 1.4, -4.5, 'ink', 0.35);
    });
  const mothSpr = (f: number) =>
    sprite('moth' + f, 16, 14, 8, 7, (g) => {
      const k = [1, 0.4, 0.75][f];
      for (const sd of [-1, 1]) {
        g.save();
        g.scale(sd * k, 1);
        poly(g, [[0.2, -1.4], [4.9, -2.8], [5.5, 0.3], [0.3, 1.7]], 'ink');
        poly(g, [[0.8, -0.9], [4.2, -2], [4.7, 0], [0.8, 1.05]], 'shade');
        ell(g, 1.9, 2.1, 1.7, 1.25, 'ink');
        ell(g, 1.9, 2.1, 1.05, 0.7, 'light');
        g.restore();
      }
      ell(g, 0, 0.6, 0.75, 2.3, 'ink');
      line(g, 0, -1.4, -1.7, -3.7, 'ink', 0.5); // feathery antennae
      line(g, 0, -1.4, 1.7, -3.7, 'ink', 0.5);
    });
  // the bird, side on, facing right. Frames 0–11 are one wingbeat; 12 is a glide. The wing bends
  // at the wrist, its tip trailing the stroke, so the beat reads as a soft whip, not a flipping paddle.
  const BIRD_FRAMES = 12;
  const birdSpr = (f: number, pitch: number) =>
    sprite(`bird${f}|${pitch}`, 26, 22, 13, 11, (g) => {
      g.rotate(pitch * 0.13); // nose up a touch when climbing, down when sinking
      let a: number, bend: number; // shoulder angle (PI = straight back) and the bend at the wrist
      if (f >= BIRD_FRAMES) { a = PI + 0.22; bend = -0.12; } // gliding: wing held out, a little raised
      else {
        const k = (f / BIRD_FRAMES) * TAU;
        a = PI + sin(k) * 1.3; // up-and-back to down-and-back
        bend = -cos(k) * 0.55; // the tip lags behind the stroke
      }
      const wing = (tone: Tone, da = 0, ox = 0, oy = 0) => {
        const sx = 0.7 + ox, sy = -0.9 + oy, l1 = 3.4, l2 = 4.1, aa = a + da, b = aa + bend;
        const ex = sx + cos(aa) * l1, ey = sy + sin(aa) * l1;
        const tx = ex + cos(b) * l2, ty = ey + sin(b) * l2;
        const n = (ang: number, w: number): V2 => [-sin(ang) * w, cos(ang) * w];
        const [n1x, n1y] = n(aa, 1.05), [n2x, n2y] = n(b, 0.8);
        poly(g, [[sx + n1x, sy + n1y], [ex + n2x, ey + n2y], [tx, ty], [ex - n2x * 0.6, ey - n2y * 0.6], [sx - n1x, sy - n1y]], tone);
      };
      // the far wing first, a little behind and in grey stipple, then the body over it, then the near wing
      wing('shade', 0.2, -0.9, -0.2);
      poly(g, [[-3.1, -0.5], [-7, -1.4], [-7.4, 0.2], [-6.8, 1.1], [-3.1, 0.7]], 'ink'); // tail, a little fanned
      ell(g, 0, 0, 3.9, 1.75, 'ink', -0.06); // body
      ell(g, 3.6, -0.85, 1.45, 1.35, 'ink'); // head
      poly(g, [[4.8, -1.2], [6.6, -0.72], [4.8, -0.32]], 'ink'); // beak
      ell(g, 3.95, -1.2, 0.33, 0.33, 'paper'); // eye
      line(g, -1.6, 0.6, 2.2, 0.75, 'shade', 0.6); // a lighter belly line, so it isn't a flat blot
      wing('ink');
    });

  function launchFlyer(t: number) {
    const dark = document.documentElement.dataset.theme === 'dark';
    const r = rand(0, 1);
    const kind: FlyKind = r < (dark ? 0.2 : 0.45) ? 'butterfly' : r < (dark ? 0.8 : 0.75) ? 'moth' : 'bird';
    const dir: 1 | -1 = chance(0.5) ? 1 : -1;
    const f: Flyer = {
      kind, x: dir > 0 ? -14 : W + 14, y: 0, gy: rand(bandTop + 8, bandBot - 4), z: 0, dir, speed: 0,
      t0: t, ph: rand(0, TAU), flower: null, restUntil: 0, rested: false,
      wing: rand(0, 1), gliding: false, modeUntil: t + rand(0.6, 1.1), vy: 0,
    };
    if (kind === 'butterfly') {
      f.speed = rand(12, 17);
      f.z = rand(16, 24);
      const flowers = ents.filter((e) => e.kind === 'flower');
      if (flowers.length && chance(0.6)) f.flower = flowers[floor(rand(0, flowers.length))];
    } else if (kind === 'moth') {
      f.speed = rand(14, 19);
      f.z = rand(18, 28);
    } else {
      f.speed = rand(44, 54);
      f.gy = rand(5, SKY + 3); // the bird keeps to the open sky along the top
    }
    f.y = kind === 'bird' ? f.gy : f.gy - f.z;
    if (kind === 'bird') f.gliding = chance(0.5);
    flyer = f;
  }

  function stepFlyer(t: number, dt: number) {
    if (!flyer) {
      if (t > nextFly && W > 60) launchFlyer(t);
      return;
    }
    const f = flyer, u = t - f.t0;
    if (f.kind === 'butterfly') {
      const fl = f.flower;
      if (fl && t < f.restUntil) {
        // resting on the flower head, wings slowly opening and closing; it rides the head as it sways
        const top = flowerTop(fl, t);
        f.x = top.x;
        f.y = top.y;
      } else {
        if (fl && f.rested) f.flower = null; // rested: off again
        f.x += f.dir * f.speed * dt * (0.65 + 0.35 * sin(u * 1.7 + f.ph));
        let y = f.gy - f.z + sin(u * 2.3 + f.ph) * 5 + sin(u * 5.1) * 1.5;
        if (f.flower) {
          // drifting down onto the flower as it gets near
          const top = flowerTop(f.flower, t);
          const d = abs(top.x - f.x), near = clamp(1 - d / 26, 0, 1);
          y = lerp(y, top.y, near);
          if (d < 1.5) {
            f.rested = true;
            f.restUntil = t + rand(2.5, 5);
            f.flower.sway = max(f.flower.sway || 0, 0.8); // the flower nods as it lands
          }
        }
        f.y = y;
      }
    } else if (f.kind === 'moth') {
      // jerky, zig-zagging: spurts and stalls, wobbling up and down
      f.x += f.dir * f.speed * dt * (0.45 + 0.8 * abs(sin(u * 2.9 + f.ph)));
      f.y = f.gy - f.z + sin(u * 3.7 + f.ph) * 6 + sin(u * 9.3) * 2.2;
    } else {
      // a few quick beats climbing a little, then a glide sinking a little; repeat
      const lo = 4, hi = SKY + 5; // the band of sky it keeps to (where the hint used to sit)
      if (t > f.modeUntil || (f.gliding && f.y > hi) || (!f.gliding && f.y < lo && f.vy < 0)) {
        f.gliding = !f.gliding && f.y < hi;
        f.modeUntil = t + (f.gliding ? rand(0.8, 1.6) : rand(0.55, 1.2));
      }
      if (!f.gliding) f.wing = (f.wing + dt * 4.6) % 1;
      else f.wing += ((0.25 - f.wing + 1.5) % 1 - 0.5) * min(1, dt * 6); // settle into the held-out glide
      const want = f.gliding ? 3.5 : f.y < lo ? 2 : -5; // px per second: sink while gliding, climb while flapping
      f.vy += (want - f.vy) * min(1, dt * 2.5);
      f.y = clamp(f.y + f.vy * dt, 2, hi + 3);
      f.speed += ((f.gliding ? 44 : 52) - f.speed) * min(1, dt * 1.5);
      f.x += f.dir * f.speed * dt;
    }
    // the nearest cat or two sitting about watch it
    const near = cats
      .filter((c) => !c.play && !c.follow && !c.hop && (c.pose === 'sit' || c.pose === 'idle') && hypot(c.x - f.x, c.y - f.y) < 75)
      .sort((a, b) => hypot(a.x - f.x, a.y - f.y) - hypot(b.x - f.x, b.y - f.y))
      .slice(0, 2);
    for (const c of watchers) if (!near.includes(c)) { c.look = null; watchers.delete(c); }
    for (const c of near) {
      c.look = [clamp(round((f.x - c.x) / 18) * c.dir, -1, 1), f.y < c.y - 22 ? -1 : 0];
      watchers.add(c);
    }
    // gone: the next one comes a good while later
    if (f.x < -20 || f.x > W + 20) {
      flyer = null;
      for (const c of watchers) c.look = null;
      watchers.clear();
      nextFly = t + rand(28, 65);
    }
  }
  function drawFlyer(t: number) {
    const f = flyer;
    if (!f) return;
    const u = t - f.t0;
    if (f.kind === 'bird') {
      const fr = f.gliding ? BIRD_FRAMES : floor(f.wing * BIRD_FRAMES) % BIRD_FRAMES;
      const bob = f.gliding ? 0 : -sin(f.wing * TAU) * 0.55; // the body lifts a touch on each downstroke
      const pitch = f.vy < -2.5 ? -1 : f.vy > 2.5 ? 1 : 0;
      blit(birdSpr(fr, pitch), f.x, f.y + bob, f.dir < 0);
      return;
    }
    // a faint shadow on the ground under the low fliers
    const gy = f.flower && t < f.restUntil ? f.flower.y : f.gy;
    ctx.globalAlpha = 0.5;
    blit(shadowSpr(2), f.x, gy + 0.3);
    ctx.globalAlpha = 1;
    if (f.kind === 'butterfly') {
      const resting = !!f.flower && t < f.restUntil;
      blit(butterflySpr(resting ? (floor(u * 1.4) % 2 ? 1 : 0) : floor(u * 9) % 4), f.x, f.y);
    } else blit(mothSpr(floor(u * 16) % 3), f.x, f.y);
  }
  function puff(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++) motes.push({ x: x + rand(-4, 4), y: y - rand(0, 2), vx: rand(-18, 18), vy: rand(-16, -4), g: 40, life: 0, max: rand(0.3, 0.6), tone: 'ink' });
  }

  // now and then, with nobody flicking it, a cat wanders over to the reel by itself
  let nextSelfPlay = rand(25, 45);
  function startPlay(c: Cat, t: number, own = false) {
    reel.by = c;
    nextSelfPlay = max(nextSelfPlay, t + rand(35, 60)); // and not again too soon after any game
    if (c.follow) { c.follow = false; c.look = null; c.followCool = t + 5; }
    unreserve(c);
    c.plan = [];
    c.step = null;
    c.expr = 'wide';
    // its own idea: it strolls over and gives it a pat or two; your flick: it dashes after it, a proper game
    c.play = { stage: 'run', t0: t, dur: 0, side: c.x < reel.x ? 1 : -1, bats: 0, max: own ? 1 + floor(rand(0, 2)) : 2 + floor(rand(0, 3)), hit: false, endAt: t + (own ? 12 : 16), fast: !own, at: false, waitUntil: 0, noWaitUntil: 0 };
    if (!own) say(c, 'bang', t, 0.9);
  }
  function endPlay(c: Cat, t: number, pleased = true) {
    c.play = null;
    if (reel.by === c) reel.by = null;
    c.reelCool = t + rand(5, 10);
    c.expr = 'open';
    c.plan = pleased ? [{ pose: 'sit', dur: rand(2, 3), expr: 'happy' }, { pose: 'groom', dur: rand(2, 3) }] : [{ pose: 'sit', dur: 1.5 }];
    c.step = null;
    if (pleased) say(c, 'note', t, 1.4);
  }
  function bat(c: Cat, power: number) {
    const p = c.play!;
    // send it off the way the cat faces, unless that's straight into the wall: then back over its shoulder
    const dir = p.side;
    if ((dir > 0 && reel.x > W - REEL_EDGE - 30) || (dir < 0 && reel.x < REEL_EDGE + 30)) {
      // up against the wall: knock it across the ground (into the open side), only a little back past
      // its own paws, so it rolls by in front of or behind the cat rather than through it
      const room = reel.y - bandTop > bandBot - reel.y ? -1 : 1;
      reel.vx = -dir * power * 0.3;
      reel.vy = room * power * rand(0.6, 0.8);
    } else {
      reel.vx = dir * power;
      reel.vy = rand(-0.35, 0.35) * power * 0.4;
    }
    p.bats++;
    p.waitUntil = 0;
    p.noWaitUntil = clock + 0.7; // it watches its shot go before it thinks about catching it again
    puff(reel.x, reel.y, 3);
  }
  const shooed = new WeakMap<Cat, number>();
  function playReel(c: Cat, p: Play, t: number, dt: number) {
    const s = c.sz * catScale;
    // anyone loafing right where the game is going gets up and makes room (rather than being run through)
    for (const o of cats) {
      if (o === c || o.play || o.hop || o.z > 0 || o.inBox) continue;
      const g = o.step?.go || o.plan[0]?.go;
      if (g ? !intoGame(o, g) : !inGame(o.x, o.y, GAME_R - 10)) continue; // fine where it is, or going somewhere out of the way
      if (t < (shooed.get(o) || 0)) continue; // just been moved on: give it a moment
      shooed.set(o, t + 1.5);
      // a sleeper is only woken if it's right in the way
      if (o.pose === 'sleep' && hypot(o.x - c.x, o.y - c.y) > 18 && hypot(o.x - reel.x, o.y - reel.y) > 18) continue;
      if (o.follow) { o.follow = false; o.look = null; o.followCool = t + rand(3, 6); }
      unreserve(o);
      o.plan = [{ go: randSpot(o), run: hypot(o.x - c.x, o.y - c.y) < 26 }, { pose: 'sit', dur: rand(1.5, 3) }]; // trots off if it's right in the way
      o.step = null;
    }
    const reach = 19 * s; // paw's length from its feet: the reel sits just past its front paws
    if (t > p.endAt && p.stage !== 'pounce') { endPlay(c, t, p.bats > 0); return; }
    const speed = reelSpeed();
    // where it wants to stand: just beside the reel, on its own side (the other side if this one is against the wall)
    const spot = () => {
      if (reel.x - p.side * reach < 15 || reel.x - p.side * reach > W - 15) p.side = -p.side as 1 | -1;
      return [clampX(reel.x - p.side * reach), clampY(reel.y - 1.5)] as V2; // a touch behind, so the reel stays in view
    };
    if (p.stage === 'run') {
      // side: whichever side of the reel the cat is on now (with a little slack, so it never
      // flip-flops). If the reel shoots past, the cat simply turns round and comes at it from there.
      if ((c.x - reel.x) * p.side > 4) p.side = c.x < reel.x ? 1 : -1;
      else if (abs(c.x - reel.x) < 6 && abs(c.y - reel.y) < 6 && abs(reel.vx) > 6) p.side = reel.vx > 0 ? 1 : -1; // under its feet: let it go by, then follow
      let [tx, ty] = spot();
      // already a little inside reach, but clear of the reel: no backing up, just stay put in x
      const gap = (reel.x - c.x) * p.side;
      if (gap > 8 * s && gap < reach) tx = c.x;
      const d = hypot(tx - c.x, (ty - c.y) * 1.5);
      // there yet? (it stops within 4, and only sets off again past 9: no stop-start shuffling)
      if (p.at ? d > 9 : d > 4) p.at = false;
      else p.at = true;
      // the reel rolling towards it, close by: wait for it rather than backing away
      // (once it decides to wait it holds still a moment, and once it sets off it doesn't stop again at once)
      // (it starts waiting at a brisk roll and keeps waiting till the reel slows right down or gets past it)
      const ahead = (reel.x - c.x) * p.side > 0;
      const near = abs(reel.x - c.x) < reach + 30;
      if (!p.waitUntil && t > p.noWaitUntil && ahead && near && reel.vx * p.side < -8) p.waitUntil = 1;
      if (p.waitUntil && (!ahead || reel.vx * p.side > -3)) p.waitUntil = 0;
      const waiting = !!p.waitUntil;
      // it rolled right up to the waiting paws: swat it straight back (instead of being run over)
      if (waiting && gap > 6 && gap < reach + 2 + abs(reel.vx) * 0.18) { // (timed so the paw lands as it arrives)
        p.waitUntil = 0;
        c.dir = p.side;
        p.stage = 'swat';
        p.t0 = t;
        p.hit = false;
        return;
      }
      // only "there" once the reel has slowed: alongside a rolling reel it keeps running with it
      if (speed > 15) p.at = false;
      if (!p.at && !waiting) {
        // a steady gait: runs when it's far or the reel is fast, walks the last stretch
        if (d > 28 || speed > 30) p.fast = true;
        else if (d < 14 && speed < 20) p.fast = false;
        c.pose = p.fast ? 'run' : 'walk';
        walk(c, tx, ty, (p.fast ? 46 : 20) * c.pace, dt, false); // faces the way it runs
        return;
      }
      // there (or waiting): stands square to the reel, eyes on it
      c.dir = p.side;
      if (speed < 8 && p.at) { p.stage = 'crouch'; p.t0 = t; p.dur = rand(0.5, 1); c.pose = 'crouch'; }
      else c.pose = 'idle';
      return;
    }
    if (p.stage === 'crouch') {
      c.pose = 'crouch';
      const [tx, ty] = spot();
      const d = hypot(tx - c.x, ty - c.y);
      if (speed > 25 || d > 30) { p.stage = 'run'; p.at = false; return; } // it got away: after it
      // still creeping a little? stalk after it, low to the ground, and wait to be close again
      if (d > 3) {
        walk(c, tx, ty, 8, dt, false);
        c.pose = 'crouch';
        if (d > 6) p.t0 += dt;
      }
      c.dir = p.side;
      if (t < p.t0 + p.dur) return;
      if (chance(0.45)) {
        p.stage = 'pounce';
        const land: V2 = [clampX(reel.x - p.side * 10 * s), clampY(reel.y - 1.5)];
        startHop(c, { x: land[0], y: land[1], z: 0, perch: null }, () => {
          if (!c.play) return;
          c.dir = p.side;
          c.pose = 'crouch'; // lands low, no stand-up flicker before it runs on
          bat(c, rand(60, 95));
          p.at = false;
          p.fast = false;
          p.stage = p.bats >= p.max ? 'done' : 'run';
          if (p.stage === 'done') endPlay(c, clock);
        });
      } else {
        p.stage = 'swat';
        p.t0 = t;
        p.hit = false;
      }
      return;
    }
    if (p.stage === 'swat') {
      c.pose = 'dig';
      c.dir = p.side;
      if (!p.hit && (t > p.t0 + 0.18 || (reel.x - c.x) * p.side < reach * 0.7)) { p.hit = true; bat(c, rand(40, 75)); } // early if it's already at the paws
      if (t > p.t0 + 0.5) {
        if (p.bats >= p.max) endPlay(c, t);
        else { p.stage = 'run'; p.at = false; p.fast = false; c.pose = 'idle'; }
      }
    }
  }

  function stepReel(dt: number, t: number) {
    const sp = reelSpeed();
    if (sp > 0.5) {
      const px = reel.x, py = reel.y;
      reel.x += reel.vx * dt;
      reel.y += reel.vy * dt;
      for (const e of ents) {
        const hw = e.kind === 'books' ? 22 : e.kind === 'box' ? 19 : e.kind === 'inkwell' ? 9 : 0;
        if (!hw) continue;
        const inside = (x: number, y: number) => abs(x - e.x) < hw && y > e.y - 24 && y < e.y + 9; // props sit near the back: no rolling behind them
        if (!inside(reel.x, reel.y)) continue;
        if (inside(px, py)) {
          // somehow already in it (a resize moved the props): slip out to the nearer free side
          let side = reel.x < e.x ? -1 : 1;
          if (e.x + side * hw < REEL_EDGE + 20 || e.x + side * hw > W - REEL_EDGE - 20) side = -side; // (not into a gap by the wall)
          reel.x = e.x + side * (hw + 0.5);
          reel.vx = side * abs(reel.vx);
          break;
        }
        if (!inside(px, reel.y)) { reel.x = px; reel.vx *= -0.55; }
        else if (!inside(reel.x, py)) { reel.y = py; reel.vy *= -0.5; }
        else { reel.x = px; reel.y = py; reel.vx *= -0.55; reel.vy *= -0.5; }
        puff(reel.x, reel.y, 2);
        break;
      }
      const f = Math.pow(0.3, dt); // friction
      reel.vx *= f;
      reel.vy *= f;
      if (abs(reel.vx) > 2) reel.face = reel.vx > 0 ? 1 : -1;
      reel.spin += (sp * dt * reel.face) / 4;
      // walls and the edges of the ground
      if (reel.x < REEL_EDGE || reel.x > W - REEL_EDGE) { reel.vx *= -0.55; reel.x = clamp(reel.x, REEL_EDGE, W - REEL_EDGE); }
      if (reel.y < bandTop + 2 || reel.y > bandBot - 1) { reel.vy *= -0.5; reel.y = clamp(reel.y, bandTop + 2, bandBot - 1); }
      // it bumps off a cat's paws that isn't playing (who jumps a little)
      if (sp > 25 && t > reel.bumpAt)
        for (const o of cats) {
          if (o === reel.by || o.hop || o.inBox || o.z > 0) continue;
          if (abs(o.x - reel.x) < 9 * o.sz && abs(o.y - reel.y) < 4) {
            reel.vx *= -0.5;
            reel.bumpAt = t + 0.5;
            say(o, 'bang', t, 0.8);
            break;
          }
        }
    } else {
      reel.vx = 0;
      reel.vy = 0;
      // lying still under somebody's paws: they nudge it aside (gently, not enough to start a chase)
      if (!reel.by && t > reel.bumpAt)
        for (const o of cats) {
          if (o.hop || o.inBox || o.z > 0 || o.play) continue;
          if (abs(o.x - reel.x) < 8 * o.sz && abs(o.y - reel.y) < 4) {
            let side = reel.x >= o.x ? 1 : -1;
            if (reel.x + side * 10 < REEL_EDGE || reel.x + side * 10 > W - REEL_EDGE) side = -side;
            reel.vx = side * 7;
            reel.bumpAt = t + 1.2;
            break;
          }
        }
    }
    // somebody always notices it when you flick it. Only your flick, though: a cat's last swat leaves
    // it rolling too, and if that set off the next cat, and that one the next, it would never end
    if (!reel.by && sp > 8 && t - reel.flickAt < 1.5) {
      let best: Cat | null = null, bd = 1e9;
      for (const c of cats) {
        if (c.hop || c.pose === 'sleep' || c.inBox || c.z > 0 || t < c.reelCool) continue;
        const d = hypot(c.x - reel.x, (c.y - reel.y) * 1.5);
        if (d < bd) { bd = d; best = c; }
      }
      if (best) startPlay(best, t);
    }
    // the reel lying there on its own, nobody about it: once in a while an idle cat nearby goes and plays
    if (!reel.by && sp < 0.5 && t > nextSelfPlay) {
      nextSelfPlay = t + rand(20, 40);
      const free = cats.filter((c) => !c.hop && !c.play && !c.follow && !c.inBox && !c.perch && c.z <= 0 && c.pose !== 'sleep' && t > c.reelCool && hypot(c.x - reel.x, c.y - reel.y) < 140);
      if (free.length) startPlay(free[floor(rand(0, free.length))], t, true);
    }
  }

  /* ---------- the pointer ---------- */
  const pointer = { on: false, x: 0, y: 0 };
  const toArt = (e: PointerEvent | MouseEvent) => {
    const r = cv.getBoundingClientRect();
    return [(e.clientX - r.left) / A, (e.clientY - r.top) / A] as V2;
  };
  let cx = -1, cy = -1;
  const aim = () => {
    if (cx < 0) return;
    const r = cv.getBoundingClientRect();
    const x = (cx - r.left) / A, y = (cy - r.top) / A;
    pointer.on = x >= 0 && x <= W && y >= -60 && y <= H; // from a little above the ground
    pointer.x = x;
    pointer.y = y;
  };
  if (canHover) {
    addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      cx = e.clientX;
      cy = e.clientY;
      aim();
    }, { passive: true });
    addEventListener('scroll', aim, { passive: true });
  }
  document.documentElement.addEventListener('pointerleave', () => (pointer.on = false));

  function hitCat(x: number, y: number) {
    for (let i = cats.length - 1; i >= 0; i--) {
      const c = cats[i], s = c.sz * catScale;
      const top = c.y - c.z - 34 * s;
      if (abs(x - c.x) < 22 * s && y > top && y < c.y - c.z + 3) return c;
    }
    return null;
  }
  function hitEnt(x: number, y: number) {
    for (const e of ents) {
      const s = entSprite(e, 0);
      const sx = round((x - e.x) * RS + s.ox), sy = round((y - e.y) * RS + s.oy), pad = 2 * RS;
      for (let dy = -pad; dy <= pad; dy += 2) for (let dx = -pad; dx <= pad; dx += 2) {
        const px = sx + dx, py = sy + dy;
        if (px >= 0 && py >= 0 && px < s.w && py < s.h && s.mask[py * s.w + px]) return e;
      }
    }
    return null;
  }

  cv.addEventListener('click', (e) => {
    const t = clock;
    const [x, y] = toArt(e);
    // the reel
    if (hypot(x - reel.x, y - (reel.y - 5)) < 8) {
      const side = x < reel.x ? 1 : -1;
      reel.vx = side * rand(80, 130);
      reel.vy = rand(-12, 12);
      reel.flickAt = t;
      if (reel.by?.play && reel.by.play.stage !== 'pounce') reel.by.play.stage = 'run';
      return;
    }
    const c = hitCat(x, y);
    if (c) {
      say(c, 'heart', t, 1.8);
      if (c.pose === 'sleep') {
        c.plan = [{ pose: 'stretch', dur: 1.6 }, { pose: 'sit', dur: 2, expr: 'happy' }];
        c.step = null;
        return;
      }
      if (!c.hop && !c.play) {
        const z = c.z, here = { x: c.x, y: c.y, z, perch: c.perch, inBox: c.inBox };
        const inBox = c.inBox;
        c.plan = [{ hop: here }, { pose: inBox || z ? 'sit' : 'wave', dur: 2.2, expr: 'happy' }];
        c.step = null;
      }
      return;
    }
    const ent = hitEnt(x, y);
    if (ent) {
      if (ent.kind === 'flower') {
        ent.sway = 1.6;
        for (let i = 0; i < 7; i++) motes.push({ x: flowerHead(ent).x + rand(-4, 4), y: flowerHead(ent).y, vx: rand(-14, 14), vy: rand(-22, -6), g: 18, life: 0, max: rand(0.9, 1.6), tone: ent.red ? 'red' : 'ink' });
        return;
      }
      if (ent.kind === 'inkwell') {
        for (let i = 0; i < 8; i++) motes.push({ x: ent.x, y: ent.y - 14, vx: rand(-16, 16), vy: rand(-34, -14), g: 70, life: 0, max: rand(0.5, 0.9), tone: 'ink' });
        return;
      }
    }
    // the puddle ripples
    if (hypot((x - puddle.x) / puddle.r, (y - puddle.y) / (puddle.r * 0.34)) < 1.1) {
      rings.push({ x: puddle.x + (x - puddle.x) * 0.5, y: puddle.y, r: 1, life: 0 }, { x: puddle.x + (x - puddle.x) * 0.5, y: puddle.y, r: -5, life: 0 });
    }
    if (y < bandTop - 10) return;
    // call the nearest cat over
    puff(x, clampY(y), 6);
    let best: Cat | null = null, bd = 1e9;
    for (const k of cats) {
      if (k.hop || k.play) continue;
      const d = hypot(k.x - x, k.y - y);
      if (d < bd) { bd = d; best = k; }
    }
    if (best) {
      const k = best;
      say(k, 'bang', t, 1);
      const go: Step[] = [{ go: [clampX(x), clampY(y)], run: true }, { pose: 'wave', dur: 2, expr: 'happy' }];
      if (k.perch || k.inBox) comeDown(k, go);
      else { k.plan = go; k.step = null; }
      k.follow = false;
      k.followCool = t + 4; // let it reach the spot even with the mouse right there
    }
  });

  /* ---------- drawing ---------- */
  function entSprite(e: Ent, t: number): Sprite {
    if (e.kind === 'books') return booksSpr();
    if (e.kind === 'box') return boxSpr('front');
    if (e.kind === 'inkwell') return inkwellSpr();
    return flowerSpr(flowerLean(e, t), !!e.red, e.form, e.h);
  }
  /** which way a flower leans right now (-1, 0, 1): the sprite and anything perched on it share this */
  function flowerLean(e: Ent, t: number) {
    const sw = (e.sway || 0) * sin(t * 9) + sin(t * 1.3 + (e.ph || 0)) * 0.6;
    return clamp(round(sw), -1, 1);
  }
  /** where a butterfly sits on a flower's head, following its sway (the head is lean * 2.4 off the stem) */
  const flowerHead = (e: Ent, t = 0) => {
    const form = e.form || 'daisy6', [dx, dy] = FLOWER_HEAD[form];
    return { x: e.x + flowerLean(e, t) * 2.4 + dx, y: e.y - FLOWER_STEM[form] * (e.h || 1) + dy };
  };
  const flowerTop = (e: Ent, t: number) => { const p = flowerHead(e, t); return { x: p.x, y: p.y - 5 }; };
  function blit(s: Sprite, x: number, y: number, flip = false) {
    if (!flip) ctx.drawImage(s.cv, round(x * RS - s.ox), round(y * RS - s.oy));
    else {
      ctx.save();
      ctx.translate(round(x * RS), 0);
      ctx.scale(-1, 1);
      ctx.drawImage(s.cv, -s.ox, round(y * RS - s.oy));
      ctx.restore();
    }
  }
  const shadowSpr = (w: number) => sprite('shadow' + w, w * 2 + 4, 6, w + 2, 3, (g) => ell(g, 0, 0, w * 0.9, w * 0.16, 'dots'));
  const printSpr = () =>
    sprite('print', 4, 4, 2, 2, (g) => {
      ell(g, 0, 0.4, 0.75, 0.55, 'ink');
      [-0.8, 0, 0.8].forEach((x) => ell(g, x * 0.9, -0.75 + abs(x) * 0.3, 0.3, 0.3, 'ink'));
    });
  function frameOf(c: Cat, t: number) {
    const n = POSES[c.pose].n;
    switch (c.pose) {
      case 'walk': return floor(c.dist / (2.4 * c.sz)) % n;
      case 'run': return floor(c.dist / (3.4 * c.sz)) % n;
      case 'sleep': return floor(t * 0.7 + c.ph) % n;
      case 'wave': return floor(t * 6) % n;
      case 'groom': return floor(t * 3) % n;
      case 'dig': return floor((c.play && c.play.stage === 'swat' ? t - c.play.t0 : t) * 8) % n;
      case 'drink': return floor(t * 3) % n;
      case 'crouch': return floor(t * 8) % n;
      case 'stretch': return floor(t * 1.5) % n;
      case 'look': return floor(t * 0.9 + c.ph) % n;
      default: return floor(t * 1.3 + c.ph) % n;
    }
  }
  function drawCatAt(c: Cat, t: number) {
    const s = catSprite(c, c.pose, frameOf(c, t));
    // a wide pose (curled up asleep, a long stretch, a swishing tail) by the edge: ease it back in
    if (!c.hop && !(c.perch && (c.z > 0 || c.inBox)) && s.maxX >= 0) {
      const a = (s.ox - s.minX) / RS, b = (s.maxX + 1 - s.ox) / RS; // reach left and right, facing right
      const [l, r] = c.dir < 0 ? [b, a] : [a, b];
      const lo = l + 2, hi = W - r - 2;
      if (lo <= hi) { c.lo = lo; c.hi = hi; }
      const want = lo > hi ? W / 2 : clamp(c.x, lo, hi);
      if (abs(want - c.x) > 0.05) c.x += (want - c.x) * 0.35;
    }
    blit(s, c.x, c.y - c.z, c.dir < 0);
  }
  const bubbleSpr = (kind: string, size = 1) =>
    sprite(`bubble-${kind}-${size}`, 16, 16, 8, 8, (g) => {
      g.scale(size, size);
      if (kind === 'heart') {
        const heart = (grow: number, tone: Tone) => {
          g.beginPath();
          g.moveTo(0, 4.6 + grow * 1.2);
          g.bezierCurveTo(-1.5 - grow, 3 + grow * 0.5, -5 - grow, 0.4, -5 - grow, -1.6);
          g.bezierCurveTo(-5 - grow, -4.4 - grow, -1.4, -5.2 - grow, 0, -2.6 - grow * 0.6);
          g.bezierCurveTo(1.4, -5.2 - grow, 5 + grow, -4.4 - grow, 5 + grow, -1.6);
          g.bezierCurveTo(5 + grow, 0.4, 1.5 + grow, 3 + grow * 0.5, 0, 4.6 + grow * 1.2);
          g.fillStyle = RAW[tone];
          g.fill();
        };
        heart(0.9, 'ink');
        heart(0, 'red');
        ell(g, -2.6, -2.4, 0.9, 0.7, 'paper', -0.6); // a shine
      } else if (kind === 'bang') {
        poly(g, [[-1.6, -6], [1.6, -6], [0.8, 2], [-0.8, 2]], 'ink');
        ell(g, 0, 4.6, 1.3, 1.3, 'ink');
      } else if (kind === 'z') {
        g.beginPath();
        g.moveTo(-2.6, -2.6); g.lineTo(2.6, -2.6); g.lineTo(-2.6, 2.6); g.lineTo(2.6, 2.6);
        g.strokeStyle = RAW.ink; g.lineWidth = 1.1; g.lineJoin = 'round'; g.lineCap = 'round';
        g.stroke();
      } else if (kind === 'note') {
        ell(g, -1.8, 3.4, 1.9, 1.4, 'ink', -0.4);
        ell(g, 3.4, 2.4, 1.9, 1.4, 'ink', -0.4);
        line(g, -0.1, 3.2, -0.1, -4.4, 'ink', 0.8);
        line(g, 5.1, 2.2, 5.1, -5.4, 'ink', 0.8);
        poly(g, [[-0.5, -4.8], [5.5, -5.8], [5.5, -3.8], [-0.5, -2.8]], 'ink');
      }
    });
  function drawBubble(c: Cat, t: number) {
    const b = c.bubble;
    if (!b) return;
    const k = (t - b.t0) / b.dur;
    if (k >= 1) { c.bubble = null; return; }
    if (k > 0.75 && floor(t * 14) % 2) return; // blink out
    const s = c.sz * catScale;
    const hx = c.x + c.dir * 12 * s, top = c.y - c.z - 44 * s;
    if (b.kind === 'z') {
      // three z's, each a size bigger, drifting up and away
      for (let i = 0; i < 3; i++) {
        const kk = k * 1.6 - i * 0.3;
        if (kk < 0 || kk > 1) continue;
        blit(bubbleSpr('z', [0.55, 0.75, 1][i]), hx + 3 + i * 3 + kk * 3, top + 12 - i * 4 - kk * 6);
      }
      return;
    }
    const pop = min(1, k * 6);
    blit(bubbleSpr(b.kind), hx, top - min(1, k * 4) * 3 + (1 - pop) * 3);
  }
  function dottedEllipse(x: number, y: number, rx: number, ry: number, alpha: number) {
    ctx.fillStyle = css(PAL.ink, alpha);
    const n = max(16, floor(rx * 3)), dot = max(1, round(RS * 0.45));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      ctx.fillRect(round((x + cos(a) * rx) * RS), round((y + sin(a) * ry) * RS), dot, dot);
    }
  }

  function draw(t: number) {
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.drawImage(ground, 0, 0);
    // paw prints fade
    const now = performance.now() / 1000;
    prints = prints.filter((p) => now - p.t < 7);
    const ps = printSpr();
    for (const p of prints) {
      ctx.globalAlpha = 0.55 * (1 - (now - p.t) / 7);
      blit(ps, p.x, p.y);
    }
    ctx.globalAlpha = 1;
    // shadows under everyone (on the ground, wherever they are in the air)
    for (const c of cats) {
      if (c.inBox && !c.hop) continue;
      if (c.perch && !c.hop && c.z > 0) continue; // up on the books
      const base = c.y;
      const w = round(clamp((c.pose === 'sleep' ? 15 : 13) * c.sz * catScale * (1 - min(0.5, c.z / 40)), 4, 16));
      blit(shadowSpr(w), c.x + (c.pose === 'sit' || c.pose === 'groom' ? -1 : 1) * c.dir, base + 0.4);
    }
    blit(shadowSpr(4), reel.x, reel.y + 0.2);
    // ripples on the puddle
    for (const r of rings) if (r.r > 0) dottedEllipse(r.x, r.y, r.r, r.r * 0.32, 1 - r.life);
    // everything that stands, back to front
    const items: { y: number; fn: () => void }[] = [];
    for (const e of ents) {
      if (e.kind === 'box') {
        const occ = cats.find((c) => c.inBox && c.perch === e && !c.hop);
        items.push({
          y: e.y,
          fn: () => {
            blit(boxSpr('back'), e.x, e.y);
            if (occ) {
              const s = catSprite(occ, occ.pose === 'sleep' ? 'sleep' : occ.pose, frameOf(occ, t));
              blit(s, e.x + 1, e.y - (occ.pose === 'sleep' ? 9 : 4), occ.dir < 0);
            }
            blit(boxSpr('front'), e.x, e.y);
          },
        });
      } else items.push({ y: e.y, fn: () => blit(entSprite(e, t), e.x, e.y) });
    }
    const rf = ((floor(reel.spin * 4) % 4) + 4) % 4;
    items.push({ y: reel.y, fn: () => blit(reelSpr(rf), reel.x, reel.y, reel.face > 0) });
    for (const c of cats) {
      if (c.inBox && !c.hop) continue;
      const y = c.perch && c.z > 0 && !c.hop ? c.perch.y + 0.5 : c.y;
      items.push({ y: y + 0.01 * c.id, fn: () => drawCatAt(c, t) });
    }
    items.sort((a, b) => a.y - b.y).forEach((i) => i.fn());
    drawFlyer(t);
    // motes
    const md = max(1, round(RS * 0.6));
    for (const m of motes) {
      const col = m.tone === 'red' ? PAL.red : PAL.ink;
      ctx.fillStyle = css(col, m.tone === 'red' ? 1 : 1 - (m.life / m.max) * 0.6);
      const sz = m.tone === 'red' ? md + 1 : md;
      ctx.fillRect(round(m.x * RS), round(m.y * RS), sz, sz);
    }
    for (const c of cats) drawBubble(c, t);
  }

  /* ---------- the clock: runs only while the garden is on screen ---------- */
  let clock = 0, last = 0, raf = 0, visible = false;
  function tick(ms: number) {
    raf = 0;
    const dt = min(0.05, last ? (ms - last) / 1000 : 0);
    last = ms;
    clock += dt;
    const t = clock;
    for (const c of cats) stepCat(c, t, dt);
    stepReel(dt, t);
    for (const e of ents) if (e.sway) e.sway = max(0, e.sway - dt * 1.2);
    stepFlyer(t, dt); // after the sway settles for this frame, so a perched butterfly matches the flower drawn
    for (const m of motes) { m.life += dt; m.vy += m.g * dt; m.x += m.vx * dt; m.y += m.vy * dt; }
    motes = motes.filter((m) => m.life < m.max);
    for (const r of rings) { r.r += dt * 22; r.life += dt * 0.9; }
    rings = rings.filter((r) => r.life < 1);
    draw(t);
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  }
  // the garden can start out hidden (a phone on its side: no room for it) and only get a size
  // later (turned upright): it's set up the first time it has one, and sits still while it has none
  let ready = false;
  const sized = () => frame.clientWidth > 0 && frame.clientHeight > 0;
  const start = () => { if (ready && !raf && !reduce) { last = 0; raf = requestAnimationFrame(tick); } };
  const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; };
  function boot() {
    if (ready || !sized()) return;
    layout();
    placeCats(0);
    draw(0);
    ready = true;
  }

  readPalette();
  boot();
  new IntersectionObserver(([en]) => {
    visible = en.isIntersecting;
    visible ? start() : stop();
  }, { rootMargin: '80px' }).observe(frame);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : visible && start()));
  let lastW = frame.clientWidth, lastH = frame.clientHeight, lastU = underPx();
  const watch = new ResizeObserver(() => {
    if (!sized()) { stop(); return; } // hidden for now: everything waits as it is
    if (!ready) {
      boot();
      lastW = frame.clientWidth;
      lastH = frame.clientHeight;
      lastU = underPx();
      if (visible) start();
      return;
    }
    // the width, or the height (or the room kept below the line) by a step or more: a turn of the
    // screen, a resized window. Not the address bar coming and going while you scroll: the garden
    // is laid out for the line at its highest, so that changes nothing here (CatPlayground.astro)
    if (frame.clientWidth === lastW && abs(frame.clientHeight - lastH) < A && abs(underPx() - lastU) < A) return;
    lastW = frame.clientWidth;
    lastH = frame.clientHeight;
    lastU = underPx();
    const oldW = W, oldTop = bandTop, oldBot = bandBot;
    if (layout()) {
      // only the height changed (a window resized): everything keeps doing what it was doing,
      // carried along with the ground as it stretches (the props have just moved the same way)
      const to = (y: number) => bandTop + ((y - oldTop) / max(1, oldBot - oldTop)) * (bandBot - bandTop);
      const move = (s: Step | null) => { if (s?.go) s.go = [s.go[0], to(s.go[1])]; };
      for (const c of cats) {
        c.y = to(c.y);
        if (c.hop) c.hop.y = to(c.hop.y);
        move(c.step);
        c.plan.forEach(move);
      }
      reel.y = to(reel.y);
      if (flyer && flyer.kind !== 'bird') flyer.gy = to(flyer.gy);
      draw(clock);
      return;
    }
    // whoever was flying through leaves; the next one comes along as usual
    if (flyer) { flyer = null; for (const c of watchers) c.look = null; watchers.clear(); nextFly = clock + rand(10, 25); }
    for (const c of cats) {
      c.x = clampX((c.x / oldW) * W);
      c.y = clampY(c.y);
      c.perch = null; c.inBox = false; c.z = 0; c.hop = null; c.plan = []; c.step = null; c.play = null;
    }
    ents.forEach((e) => (e.by = null));
    reel.by = null;
    draw(clock);
  });
  watch.observe(frame);
  if (under) watch.observe(under);
  new MutationObserver(() => { if (readPalette()) { bakeGround(); draw(clock); } }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}

const canvas = document.querySelector<HTMLCanvasElement>('[data-playground]');
if (canvas) garden(canvas);
