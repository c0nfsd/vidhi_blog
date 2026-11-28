/*
 * The magnetic start of the sideways Contents: decides what an upward scroll does when it
 * reaches the first card. Pure logic (no DOM), so it can be tested with recorded event streams
 * (see magnet.test.ts).
 *
 * The rules:
 *  1. The scroll that ARRIVES at the first card stops exactly there. Its coasting (a trackpad's
 *     momentum) and anything else in the first moments after arriving is swallowed.
 *  2. Scrolling on, deliberately, builds TENSION: the row stretches and a cue fades in. Tension
 *     builds at a capped speed, so a single violent flick can't fill it, while a slow, steady
 *     scroll does. Coasting never adds tension. Full tension lets go: back to the book.
 *     The scroll that arrived needs a firmer pull (it's the one that may be an accident); a new
 *     scroll from rest on the first card is deliberate, so a light pull is enough.
 *  3. Shortcut: once the cue has shown and that scroll has ended, a second, separate scroll up
 *     (within a couple of seconds) lets go straight away.
 *
 * A "scroll" here is a run of wheel events with no pause longer than `gap`.
 */

export type Phase =
  | 'inside' // the event keeps the page inside the row
  | 'arrive' // the event would carry the page from inside the row past the first card
  | 'edge'; // the page is already resting on the first card

export type Action =
  | 'pass' // let the browser scroll
  | 'land' // stop exactly on the first card
  | 'hold' // swallow the event (stay on the first card)
  | 'release'; // let go: glide back to the book

export interface MagnetOptions {
  gap: number; // ms of quiet that ends one scroll
  absorbArrival: number; // ms after arriving during which the arriving scroll is swallowed
  tension: number; // px of pull needed to let go, for a new scroll from rest on the first card
  rate: number; // max px per second that tension can build, from rest
  arriveTension: number; // px of pull needed by the scroll that arrived at the first card
  arriveRate: number; // max px per second for the scroll that arrived
  maxStep: number; // ms: the longest step between events counted toward the rate
  armedFor: number; // ms the cue waits for a second scroll
  hintFor: number; // ms the cue stays up after arriving at the first card
  secondPull: number; // px of a second scroll that lets go
}

export const DEFAULTS: MagnetOptions = {
  gap: 220,
  absorbArrival: 300,
  tension: 100,
  rate: 500,
  arriveTension: 160,
  arriveRate: 300,
  maxStep: 100,
  armedFor: 2600,
  hintFor: 1600,
  secondPull: 20,
};

/** True when the latest deltas shrink smoothly, like a trackpad coasting after a flick. */
export function isCoasting(deltas: number[]): boolean {
  if (deltas.length < 5) return false;
  const d = deltas.slice(-5);
  for (let i = 1; i < d.length; i++) if (d[i] > d[i - 1] * 1.05) return false;
  return d[d.length - 1] <= d[0] * 0.9;
}

export class Magnet {
  o: MagnetOptions;
  private gid = 0; // which scroll we are in
  private lastT = -Infinity;
  private deltas: number[] = [];
  private movingGid = -1; // the last scroll that moved through the row
  private landedGid = -1;
  private landedAt = -Infinity;
  private pullGid = -1; // the scroll building tension
  private pull = 0;
  private need = DEFAULTS.tension; // how much pull this scroll needs
  private armedGid = -1; // the scroll that showed the cue
  private armedUntil = -Infinity;
  private second = 0;

  constructor(options: Partial<MagnetOptions> = {}) {
    this.o = { ...DEFAULTS, ...options };
  }

  /**
   * An upward scroll event. `dy` is the distance it asks for, in px (positive = up).
   * Returns what to do with it. `coasts` is false for a finger on the screen: it can slow down
   * smoothly without being a coasting trackpad.
   */
  up(now: number, dy: number, phase: Phase, coasts = true): Action {
    const fresh = now - this.lastT >= this.o.gap;
    const step = fresh ? 16 : Math.min(Math.max(now - this.lastT, 1), this.o.maxStep);
    if (fresh) {
      this.endScroll();
      this.gid++;
      this.deltas = [];
    }
    this.lastT = now;
    this.deltas.push(dy);
    if (this.deltas.length > 8) this.deltas.shift();

    if (phase === 'inside') {
      this.movingGid = this.gid;
      return 'pass';
    }
    // A scroll that came through the row and reaches the first card has arrived, whether it
    // crossed the card (and is stopped here) or happened to come to rest exactly on it.
    if (phase === 'edge' && this.gid === this.movingGid && this.landedGid !== this.gid) {
      this.landedGid = this.gid;
      this.landedAt = now;
    }
    if (phase === 'arrive') {
      this.landedGid = this.gid;
      this.landedAt = now;
      return 'land';
    }

    const coasting = coasts && isCoasting(this.deltas);

    // 1. the rest of the scroll that arrived
    if (this.gid === this.landedGid && (coasting || now - this.landedAt < this.o.absorbArrival)) {
      return 'hold';
    }

    // 3. a second, separate scroll after the cue: let go
    if (now < this.armedUntil && this.gid !== this.armedGid) {
      this.second += Math.min(dy, 40);
      if (this.second >= this.o.secondPull) return this.letGo();
      return 'hold';
    }

    // 2. deliberate pull builds tension, at a capped speed; coasting adds nothing
    const arrived = this.gid === this.landedGid;
    if (this.pullGid !== this.gid) {
      this.pullGid = this.gid;
      this.pull = 0;
      this.need = arrived ? this.o.arriveTension : this.o.tension;
    }
    const rate = arrived ? this.o.arriveRate : this.o.rate;
    if (!coasting) this.pull += Math.min(dy, (rate * step) / 1000);
    if (this.pull >= this.need) return this.letGo();
    return 'hold';
  }

  /** The page was stopped on the first card by other means (a fast glide caught mid-way). */
  arrived(now: number) {
    this.landedGid = this.gid;
    this.landedAt = now;
  }

  /** Call when the page scrolls down into the row again, or anything else resets the edge. */
  reset() {
    this.landedAt = -Infinity; // and the hint that came with arriving
    this.pull = 0;
    this.pullGid = -1;
    this.armedUntil = -Infinity;
    this.armedGid = -1;
    this.second = 0;
  }

  /** How far the row is stretched (0–1) and how visible the cue is (0–1), at time `now`. */
  look(now: number): { stretch: number; cue: number } {
    if (now - this.lastT >= this.o.gap) this.endScroll();
    // Arriving at the first card shows the cue straight away and keeps it up for a while, so
    // there's time to read it, however short the scroll that got here.
    const hint = now - this.landedAt < this.o.hintFor ? 1 : 0;
    // The row rests while the cue waits for a second scroll.
    if (now < this.armedUntil) return { stretch: 0, cue: 1 };
    if (now - this.lastT < this.o.gap && this.pullGid === this.gid && this.pull > 0) {
      const f = Math.min(1, this.pull / this.need);
      // The scroll that arrived already gave the row its bounce: a second stretch on top of it
      // reads as a separate movement, so only a fresh pull from rest stretches the row.
      const stretch = this.gid === this.landedGid ? 0 : f;
      return { stretch, cue: Math.max(hint, Math.min(1, f * 3)) };
    }
    return { stretch: 0, cue: hint };
  }

  /** A scroll that built tension has ended: arm the cue for a second scroll. The scroll that
      arrived only arms it after a real pull, so the tail of an overshooting spin doesn't. */
  private endScroll() {
    const needed = this.gid === this.landedGid ? this.o.arriveTension / 3 : 0;
    if (this.pullGid === this.gid && this.pull > needed && this.armedGid !== this.gid) {
      this.armedGid = this.gid;
      this.armedUntil = this.lastT + this.o.gap + this.o.armedFor;
      this.second = 0;
    }
  }

  private letGo(): Action {
    this.reset();
    this.landedGid = -1;
    return 'release';
  }
}
