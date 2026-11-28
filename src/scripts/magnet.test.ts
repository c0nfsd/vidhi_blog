/*
 * Tests for the magnetic start of the Contents (magnet.ts).
 * Run: npm test
 *
 * Each test replays a stream of upward wheel events, shaped like a real input device, against
 * a simulated page: `pos` is how far the page is into the row (0 = resting on the first card).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Magnet, isCoasting, DEFAULTS } from './magnet.ts';

type Ev = { t: number; dy: number };

/** A tiny seeded random generator, so runs are repeatable. */
function rng(seed = 7) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

/** A slow, steady trackpad drag: an event every frame, a few px each, jittery. */
function drag(t0: number, ms: number, pxPerSec: number, seed = 1): Ev[] {
  const r = rng(seed);
  const out: Ev[] = [];
  for (let t = 0; t < ms; t += 16) out.push({ t: t0 + t, dy: (pxPerSec * 0.016) * (0.6 + r() * 0.8) });
  return out;
}

/** A hard trackpad flick: a short push, then momentum coasting down over ~1.4 s. */
function fling(t0: number, peak = 150): Ev[] {
  const out: Ev[] = [];
  let t = t0;
  for (const f of [0.3, 0.55, 0.8, 1, 1, 0.95]) out.push({ t: (t += 16), dy: peak * f });
  for (let dy = peak * 0.94; dy > 0.5; dy *= 0.94) out.push({ t: (t += 16), dy });
  return out;
}

/** A mouse wheel: `n` notches of `dy` px, `every` ms apart. */
function spin(t0: number, n: number, every = 40, dy = 100): Ev[] {
  return Array.from({ length: n }, (_, i) => ({ t: t0 + i * every, dy }));
}

/** Plays events against a simulated page starting `pos` px into the row. */
function play(events: Ev[], pos: number, m = new Magnet()) {
  let landedAt: number | null = null;
  let releasedAt: number | null = null;
  for (const e of events) {
    if (releasedAt !== null) break;
    const phase = pos > 0 ? (pos - e.dy >= 0 ? 'inside' : 'arrive') : 'edge';
    const a = m.up(e.t, e.dy, phase);
    if (a === 'pass') {
      pos -= e.dy;
      if (pos === 0) landedAt ??= e.t; // came to rest exactly on the first card
    } else if (a === 'land') {
      pos = 0;
      landedAt ??= e.t;
    } else if (a === 'release') releasedAt = e.t;
  }
  return { m, pos, landedAt, releasedAt, end: events.at(-1)!.t };
}

/* ---------------- coasting detection ---------------- */

test('momentum (smoothly shrinking deltas) counts as coasting', () => {
  assert.equal(isCoasting([40, 37, 35, 33, 31]), true);
  assert.equal(isCoasting(fling(0).slice(10, 20).map((e) => e.dy)), true);
});
test('a steady wheel, a jittery drag, or too few samples is not coasting', () => {
  assert.equal(isCoasting([100, 100, 100, 100, 100]), false);
  assert.equal(isCoasting(drag(0, 200, 190).map((e) => e.dy)), false);
  assert.equal(isCoasting([40, 30, 20]), false);
});

/* ---------------- the user's complaints ---------------- */

test('slow steady scroll from inside the row lands, then goes on to the book', () => {
  const r = play(drag(0, 5000, 190), 300);
  assert.notEqual(r.landedAt, null, 'should stop on the first card');
  assert.notEqual(r.releasedAt, null, 'continued slow scrolling must reach the book');
  const held = r.releasedAt! - r.landedAt!;
  // a noticeable stop, but not a wall
  assert.ok(held >= 600 && held <= 1500, `held ${held} ms on the first card`);
});

test('a slow, steady scroll from rest on the first card goes to the book quickly', () => {
  const r = play(drag(0, 4000, 190), 0);
  assert.ok(r.releasedAt! >= 250 && r.releasedAt! <= 800, `released after ${r.releasedAt} ms`);
});

test('a very slow scroll still gets there', () => {
  const r = play(drag(0, 8000, 70), 0);
  assert.notEqual(r.releasedAt, null);
});

test('an aggressive trackpad flick from rest does NOT go to the book', () => {
  const r = play(fling(0, 220), 0);
  assert.equal(r.releasedAt, null);
  // ...but it does show the cue, waiting for a second scroll
  assert.equal(r.m.look(r.end + 300).cue, 1);
});

test('an aggressive flick arriving from deep in the row stops on the first card', () => {
  const r = play(fling(0, 220), 400);
  assert.notEqual(r.landedAt, null);
  assert.equal(r.releasedAt, null);
});

test('a mouse-wheel spin from rest goes to the book promptly (it is deliberate)', () => {
  const r = play(spin(0, 12, 40, 100), 0);
  assert.notEqual(r.releasedAt, null);
  assert.ok(r.releasedAt! <= 300, `released after ${r.releasedAt} ms`);
});

test('a fast mouse-wheel spin arriving from the row stops on the first card', () => {
  const r = play(spin(0, 20, 40, 120), 600);
  assert.notEqual(r.landedAt, null);
  assert.equal(r.releasedAt, null);
});

test('a spin that comes to rest exactly on the first card still swallows the rest of it', () => {
  // 5 notches of 120 px from 600 px in: the fifth ends exactly on the card, 15 more follow
  const r = play(spin(0, 20, 40, 120), 600);
  assert.equal(r.landedAt, 160);
  assert.equal(r.pos, 0);
  assert.equal(r.releasedAt, null);
  // it kept going well past the card, so the cue shows: one more notch later lets go
  assert.equal(play(spin(2000, 1), 0, r.m).releasedAt, 2000);
});

test('a short overshoot tail after arriving does not arm the cue', () => {
  // 8 notches from 600 px in: lands on the 5th, three more follow
  const r = play(spin(0, 8, 40, 120), 600);
  assert.notEqual(r.landedAt, null);
  assert.equal(r.releasedAt, null);
  assert.equal(play(spin(2000, 1), 0, r.m).releasedAt, null, 'one later notch only shows the cue');
});

test('a huge single wheel delta (free-spinning wheel, line mode) does not slip through', () => {
  assert.equal(play(spin(0, 1, 30, 1200), 0).releasedAt, null);
  // nor does a run of them that arrives from the row
  const r = play(spin(0, 10, 30, 1200), 3000);
  assert.notEqual(r.landedAt, null);
  assert.equal(r.releasedAt, null);
});

/* ---------------- deliberate ways back ---------------- */

test('two separate mouse notches go back to the book', () => {
  const r = play([...spin(0, 1), ...spin(400, 1)], 0);
  assert.equal(r.releasedAt, 400);
});

test('two separate flicks go back to the book', () => {
  const r = play([...fling(0), ...fling(2000)], 0);
  assert.notEqual(r.releasedAt, null);
  assert.ok(r.releasedAt! >= 2000);
});

test('a long spin that arrives from the row goes on to the book after a clear stop', () => {
  const r = play(spin(0, 60, 40, 100), 600);
  assert.notEqual(r.releasedAt, null);
  const held = r.releasedAt! - r.landedAt!;
  assert.ok(held >= 600 && held <= 1400, `held ${held} ms`);
});

test('a flick that arrives, then a continued slow drag, gets to the book', () => {
  const f = fling(0, 120);
  const r = play([...f, ...drag(f.at(-1)!.t + 16, 4000, 190)], 300);
  assert.notEqual(r.landedAt, null);
  assert.notEqual(r.releasedAt, null);
});

/* ---------------- the cue ---------------- */

test('one notch shows the cue; it fades if nothing follows', () => {
  const r = play(spin(0, 1), 0);
  assert.equal(r.releasedAt, null);
  assert.equal(r.m.look(300).cue, 1);
  assert.equal(r.m.look(300 + DEFAULTS.armedFor + 100).cue, 0);
});

test('a notch after the cue has faded only shows the cue again', () => {
  const r = play([...spin(0, 1), ...spin(3500, 1)], 0);
  assert.equal(r.releasedAt, null);
});

test('stretch grows with a slow pull and stays between 0 and 1', () => {
  const m = new Magnet();
  let last = 0;
  for (const e of drag(0, 400, 190)) {
    m.up(e.t, e.dy, 'edge');
    const { stretch, cue } = m.look(e.t);
    assert.ok(stretch >= last - 1e-9 && stretch <= 1 && cue >= 0 && cue <= 1);
    last = stretch;
  }
  assert.ok(last > 0.2);
});

/* ---------------- untouched paths ---------------- */

test('scrolling up inside the row is never held', () => {
  const r = play(drag(0, 2000, 300), 5000);
  assert.equal(r.landedAt, null);
  assert.equal(r.releasedAt, null);
  assert.ok(r.pos < 5000);
});

test('after letting go, the next visit lands normally again', () => {
  const m = new Magnet();
  const first = play([...spin(0, 1), ...spin(400, 1)], 0, m);
  assert.equal(first.releasedAt, 400);
  const again = play(fling(5000, 200), 400, m);
  assert.notEqual(again.landedAt, null);
  assert.equal(again.releasedAt, null);
});

test('reset() clears a waiting cue (e.g. scrolling back down into the row)', () => {
  const m = new Magnet();
  play(spin(0, 1), 0, m);
  m.reset();
  assert.equal(m.look(300).cue, 0);
  const r = play(spin(400, 1), 0, m);
  assert.equal(r.releasedAt, null, 'after a reset, one notch must not let go');
});

/* ---------------- the hint on arriving ---------------- */

test('arriving at the first card shows the cue at once and keeps it up for a while', () => {
  const r = play(fling(0, 120), 300); // a flick that arrives and coasts out
  assert.notEqual(r.landedAt, null);
  assert.equal(r.m.look(r.landedAt! + 50).cue, 1, 'up straight away');
  assert.equal(r.m.look(r.landedAt! + DEFAULTS.hintFor - 100).cue, 1, 'still up');
  assert.equal(r.m.look(r.landedAt! + DEFAULTS.hintFor + 600).cue, 0, 'gone after a while');
});

test('a scroll that ends exactly on the first card shows the cue too', () => {
  const m = new Magnet();
  play(spin(0, 5, 40, 120), 600, m); // five notches of 120 px from 600 px in: exactly on the card
  m.arrived(160); // the page reports the exact landing
  assert.equal(m.look(1000).cue, 1);
});

test('scrolling back down into the row takes the cue away', () => {
  const r = play(fling(0, 120), 300);
  r.m.reset();
  assert.equal(r.m.look(r.landedAt! + 200).cue, 0);
});

test('the cue does not show for scrolling inside the row', () => {
  const r = play(drag(0, 600, 300), 5000);
  assert.equal(r.m.look(r.end + 10).cue, 0);
});

test('after arriving, carrying on scrolling shows the cue but does not stretch the row again', () => {
  const f = fling(0, 120);
  const r = play([...f, ...drag(f.at(-1)!.t + 16, 600, 190)], 300);
  assert.notEqual(r.landedAt, null);
  const { stretch, cue } = r.m.look(r.end);
  assert.equal(stretch, 0);
  assert.equal(cue, 1);
});

test('while the cue waits for a second scroll, the row rests', () => {
  const r = play(spin(0, 1), 0);
  assert.deepEqual(r.m.look(600), { stretch: 0, cue: 1 });
});
