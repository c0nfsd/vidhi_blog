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

type State = 'stand' | 'walk' | 'sit' | 'groom' | 'sleep' | 'chase' | 'love' | 'play' | 'stretch' | 'watch' | 'hide';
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
  squash: number; // body height, 1 = normal (a crouch < 1, a stretch > 1)
  lean: number; // degrees, nose up < 0
  pivot: number; // x the lean turns about (its feet stay on the floor)
  pounce: Pounce | null;
  paw: number; // 0…1 the near front paw raised to swat
  paw2: number; // 0…1 the far front paw
  pawAng: number | null; // the near paw's angle from straight down, rad (null: rises with paw)
  paw2Ang: number | null;
  reel: ReelPlay | null; // playing with the reel, other than a pounce
  sitLeg: SVGPathElement;
  arch: number; // 0…1 back up, tail puffed (squaring up)
  reach: number; // 0…1 front legs stretched out ahead
  yawn: number; // 0…1 mouth open
  look: number | null; // head tilt toward something, degrees (null: its own idle tilt)
  tilt: number; // the head's actual tilt: it turns toward where it wants to look, never snaps
  drawnAt: number; // when it was last drawn
  stepping: boolean; // legs walking while acting
  hidden: boolean; // inside the scuffle's cloud
  actT: number; // when the current stretch / swat started
  /* Its own ways, fixed for life: no two cats move quite alike. Kept within narrow ranges, so
     they read as personalities rather than noise. */
  traits: {
    pace: number; // ×speed
    tailHz: number; // ×tail-sway rate
    tailPhase: number;
    tiltPhase: number;
    blinkEvery: number; // ms, average
  };
  walkV: number; // this walk's cruising speed, px/frame
  stretchHold: number; // how long this stretch is held, ms
  yawns: boolean;
  // hiding from the dog
  hideStage: 'startle' | 'run' | 'jump' | 'in' | 'out';
  hideT: number; // when this stage began
  slot: number; // its place in the box
  hopFrom: number;
  hopTo: number;
  joinAt: number; // when it joins in walking along with your scroll (each reacts in its own time)
  gait: number; // 0 standing still … 1 walking (eased, so the legs never snap)
  mouth: SVGEllipseElement;
  dir: 1 | -1;
  state: State;
  until: number; // when the current state ends (ms)
  tx: number; // where it's walking to
  phase: number; // walk cycle
  sit: number; // 0 standing … 1 sitting (eased)
  blinkAt: number;
  zAt: number;
  zN: number; // how many z's so far (they come in small, middling, big)
  // asleep
  loaf: SVGGElement;
  curlHead: SVGGElement;
  curlEar: SVGPathElement;
  curlTail: SVGGElement;
  sleepT: number; // when it curled up
  wakeT: number; // when it began uncurling, woken by your scrolling (0: it isn't)
  rode: number; // px the floor has carried it, asleep, while you scroll
  dreamAt: number; // when the next little stir in its sleep comes
  dream: 'ear' | 'tail' | 'paws' | 'sigh';
  pounces: number;
  restUntil: number; // playing: a pause to size the reel up before the next go
  sizedUp: boolean; // already paused this time round
  crowd: number; // ms another cat has been in its space
  /* Its own ways, fixed for life (more): how much room it likes, and how long it puts up with less */
  space: number;
  patience: number;
}

// Other ways to play with the reel (the pounce has its own, below).
interface ReelPlay {
  kind: 'dribble' | 'pat' | 'toss' | 'nudge' | 'swat';
  t0: number;
  beats: number[]; // when each tap lands, ms from t0 (dribble, pat)
  hit: number; // taps landed so far
  side: 1 | -1; // which way it's playing
  push: number; // nudge: how long it pushes, ms
  tossed: boolean;
  back: boolean; // toss: back over its shoulder (out of a corner)
  bops: number; // toss: how many times it bats it back up before it lands
  bopT: number; // when the last bop was
  trap: boolean; // swat: a paw down on it to stop it, rather than a swat to send it off
}
type ReelMove = ReelPlay['kind'] | 'pounce';

// A pounce: crouch (with a wiggle), leap in an arc onto the reel, bat it at the top, land soft.
interface Pounce {
  t0: number;
  from: number;
  to: number;
  bat: number; // the reel's speed if the bat connects (0: a pretend swipe, then the cat sits)
  crouch: number; // ms
  leap: number; // ms
  height: number; // px
  wiggle: number; // ms per wiggle
  batted: boolean;
  pin: boolean; // lands on it and holds it (no room to bat it on)
}
const LAND = 220;
// Lying down to sleep: it sits, its head drooping and its eyes closing, then (from CURL_AT) it
// melts into the curled-up shape over CURL_FADE, sinking slowly into place.
const CURL_AT = 1100;
const CURL_FADE = 900;
// Scrolled along far enough, a sleeper wakes: it uncurls over UNCURL, then gets up and walks.
const WAKE_AFTER = 50; // px of floor
const UNCURL = 650;
const GET_UP = 350;
const easeInOut = (u: number) => (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2);
const easeOut = (u: number) => 1 - (1 - u) ** 3;
const easeOutBack = (u: number) => 1 + 2.4 * (u - 1) ** 3 + 1.4 * (u - 1) ** 2;

if (scene && rail) {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* The cats' own clock: it only runs while they're on screen. (Otherwise everything that was
     "due" while you were reading the book or another page would happen the moment you came
     back: the dog, a scuffle and a game all at once.) */
  let pausedFor = 0;
  let stoppedAt = performance.now(); // not running until the Contents is in view
  const now = () => (stoppedAt ? stoppedAt : performance.now()) - pausedFor;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  scene.append(svg);
  const floor = el('g', { class: 'cats-floor' });
  const actors = el('g', { class: 'cats-actors' });
  const fx = el('g', { class: 'cats-fx' });
  svg.append(floor, actors, fx);
  const boxBack = el('g', { class: 'box' });
  actors.prepend(boxBack); // the inside of the box, behind the cats
  const dogLayer = el('g', { class: 'dog-layer' });
  const boxFront = el('g', { class: 'box' }); // its front, in front of them
  svg.insertBefore(dogLayer, fx);
  svg.insertBefore(boxFront, fx);

  let W = 0; // scene width, px
  let H = 0;
  const GROUND = () => H; // the floor is the bottom edge (the progress line just below)
  // The walls: a cat's whole body (and the reel) stays inside the scene, however narrow.
  const EDGE = 24;
  const BALL_EDGE = 12;
  const inside = (x: number) => clamp(x, EDGE, Math.max(EDGE, W - EDGE));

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
    // a squat glass pot, half full of ink, with a quill standing in it
    el('path', { d: 'M3 -19Q1.6 -31 12.4 -37Q13.6 -26 3 -19z', class: 'ln fill' }, g); // the feather
    el('path', { d: 'M6.6 -25l-1.4-1.4 M8.5 -29l-1.2-1.2 M5.6 -23l1.6-1 M7.5 -27l1.6-1.1 M9.5 -31l1.2-1', class: 'ln faint barb' }, g);
    el('path', { d: 'M0 -11.5L12.4 -37', class: 'ln' }, g); // its shaft
    el('path', { d: 'M-7 0h14q1.6 0 1.6-1.6v-4.6q0-3.6-5-4.8h-7.2q-5 1.2-5 4.8v4.6q0 1.6 1.6 1.6z', class: 'ln fill' }, g);
    el('path', { d: 'M-7.6 -1.4v-3.8q3.8-1.2 7.6-.2t7.6-.2v3.8q0 .8-.8 .8h-13.6q-.8 0-.8-.8z', class: 'ink' }, g); // the ink
    el('path', { d: 'M-5.6 -9.2q-1 .8-1 2.2', class: 'ln glint' }, g);
    el('rect', { x: -3.2, y: -13.6, width: 6.4, height: 2.6, class: 'ln fill' }, g); // the neck
    el('rect', { x: -4.4, y: -15.4, width: 8.8, height: 2, rx: 0.8, class: 'ln fill' }, g); // and its lip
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
    const sitLeg = el('path', { d: 'M5.4 -9V-.2', class: 'ln leg' }, sitBody); // the near front leg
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
    const mouth = el('ellipse', { cx: 19.4, cy: -17, rx: 1.5, ry: 0, class: 'mouth' }, head);
    const eyes = el('g', { class: 'eyes' }, head);
    el('circle', { cx: 12.4, cy: -22.3, r: 1 }, eyes);
    el('circle', { cx: 17, cy: -22.3, r: 1 }, eyes);
    const shut = el('g', { class: 'shut' }, head);
    el('path', { d: 'M11.2 -22q1.2 -1.2 2.4 0 M15.8 -22q1.2 -1.2 2.4 0', class: 'ln' }, shut); // content ^^
    if (coat === 'collar') el('path', { d: 'M9.4 -16.6q4.6 2.6 9.6 0', class: 'tape collar' }, head);

    const curl = el('g', { class: 'curl' }, root);
    // Curled up asleep, like a cat in a picture book: the back a big round dome, the tail wrapped
    // round the front, a paw tucked under the chin, and the head resting on it, face turned out to
    // you: ears up, eyes shut in two happy curves, a little nose and mouth. The head, the near ear
    // and the tail are their own pieces, so they can stir in its sleep.
    const loaf = el('g', { class: 'breath' }, curl);
    el('path', { d: 'M-17 0C-18.6 -7 -14 -15.6 -4 -16.6 3 -17.2 8 -14.6 10 -10.6L10 0Z', class: 'ln fill' }, loaf); // the back
    el('path', { d: 'M-12.4 -2.6C-13.2 -7 -10 -10 -6.4 -9.6', class: 'ln faint' }, loaf); // the haunch
    if (coat === 'paper') el('path', { d: 'M-9 -14.6q2.6 2.2 1 5.4 M-4.4 -16q2.6 2.4 1 5.6 M.2 -16q2.2 2.4 .8 5.2', class: 'ln faint' }, loaf); // stripes
    // The tail comes out from under the rump and wraps round the front. Its base is filled but not
    // outlined, so it grows out of the body rather than being stuck on.
    const curlTail = el('g', {}, loaf);
    const tailFill = el('path', { d: 'M-17.3 -3.2C-12 -1.6 -4.4 -3.2 1 -4.4c2-.2 2.2 2.2.4 3C-5.6 1 -14.6 .9 -17.2 -.2z', class: 'ln fill' }, curlTail);
    tailFill.style.stroke = 'none';
    el('path', { d: 'M-17.3 -3.2C-12 -1.6 -4.4 -3.2 1 -4.4c2-.2 2.2 2.2.4 3C-5.6 1 -14.6 .9 -17.2 -.2', class: 'ln' }, curlTail);
    el('path', { d: 'M.6 0c0-2.2 1.6-3.2 3.4-3.2s3.2 1 3.2 3.2z', class: 'ln fill' }, loaf); // a front paw, under the chin
    if (coat === 'ink') el('path', { d: 'M-16.4 -2.6C-11.8 -1.2 -4.6 -2.6 .6 -3.8 M1.4 -.4c0-1.6 1.2-2.4 2.6-2.4', class: 'ln seam' }, loaf); // so black on black still reads
    const curlHead = el('g', {}, loaf);
    el('path', { d: 'M5.4 -10.4L5.4 -17 10.4 -13.8', class: 'ln fill' }, curlHead); // the far ear
    const curlEar = el('path', { d: 'M14.6 -13.6 19.4 -16.4 19.2 -9.8', class: 'ln fill' }, curlHead); // the near one
    el('path', { d: 'M3.6 -7c0-5 3.8-8.4 8.2-8.4s8.4 3.2 8.4 8.2c0 4.4-3.6 6.6-8.4 6.6S3.6 -2.6 3.6 -7z', class: 'ln fill' }, curlHead);
    if (coat === 'paper') el('path', { d: 'M10.2 -15.2q1 1.8 0 3.4 M13 -15.2q1 1.8 0 3.2', class: 'ln faint' }, curlHead);
    if (coat === 'ink') el('path', { d: 'M4.4 -3.4C3.2 -9 6.6 -15 11.8 -15.2', class: 'ln seam' }, curlHead);
    el('path', { d: 'M6.6 -8.2q1.5 1.3 3 0 M13.8 -8.2q1.5 1.3 3 0', class: 'ln sleep-face' }, curlHead); // shut, content
    el('path', { d: 'M11 -5.9h1.8l-.9 .9z', class: 'sleep-nose' }, curlHead);
    el('path', { d: 'M10.2 -4.4q.85 .9 1.7 0q.85 .9 1.7 0', class: 'ln sleep-face' }, curlHead); // a little smile
    el('path', { d: 'M3.8 -5.6l-3 -.5 M3.9 -4.4l-2.8 .5 M19.9 -5.6l3 -.5 M19.8 -4.4l2.8 .5', class: 'ln whisker' }, curlHead);
    if (coat === 'collar') el('path', { d: 'M6.4 -1.6q5.4 2.6 10.8 0', class: 'tape collar' }, curlHead);

    return {
      root, body, walkBody, sitBody, head, tailUp, tailDown, legs, eyes, shut, awake, curl, mouth, sitLeg,
      loaf, curlHead, curlEar, curlTail, sleepT: 0, wakeT: 0, rode: 0, dreamAt: 0, dream: 'ear', zN: 0, paw2: 0, pawAng: null, paw2Ang: null, reel: null,
      x, hop: 0, squash: 1, lean: 0, pivot: 0, pounce: null, paw: 0, arch: 0, reach: 0, yawn: 0, look: null,
      stepping: false, hidden: false, actT: 0, walkV: 0.62, stretchHold: 1150, yawns: true,
      hideStage: 'in', hideT: 0, slot: 0, hopFrom: 0, hopTo: 0, joinAt: 0, gait: 0,
      traits: { pace: rand(0.88, 1.12), tailHz: rand(0.8, 1.25), tailPhase: rand(0, 6.3), tiltPhase: rand(0, 6.3), blinkEvery: rand(3000, 5200) }, dir: Math.random() < 0.5 ? 1 : -1, state, until: now() + rand(1500, 4000),
      tx: x, phase: rand(0, 6), sit: state === 'sit' ? 1 : 0, blinkAt: now() + rand(1000, 4000),
      zAt: 0, tilt: 0, drawnAt: 0, pounces: 0, restUntil: 0, sizedUp: false, crowd: 0, space: rand(40, 54), patience: rand(1300, 3200),
    };
  }

  /* Asleep. Slow, deep breaths (in a little quicker than out), the head rising and settling with
     them. Now and then it stirs: an ear flicks, the tip of the tail twitches, its paws paddle in a
     dream, or it lets out a long sigh. Curling up, it sinks down into the loaf. */
  function drawAsleep(c: Cat, t: number) {
    const period = 3400 / c.traits.tailHz ** 0.3;
    const u = (((t + c.traits.tailPhase * 900) / period) % 1 + 1) % 1;
    let b = u < 0.38 ? easeInOut(u / 0.38) : 1 - easeInOut((u - 0.38) / 0.62); // 0 out … 1 in
    // curling up: it sinks gently down into place as it fades in
    const se = t - c.sleepT - CURL_AT;
    let sx = 1;
    let sy = 1;
    if (se < 1400) {
      const k = easeInOut(Math.max(0, se) / 1400);
      sx = 0.94 + 0.06 * k;
      sy = 1.1 - 0.1 * k;
    }
    // its dreams
    if (!c.dreamAt) c.dreamAt = t + rand(3000, 7000);
    let ear = 0;
    let tail = 0;
    let paws = 0;
    const de = t - c.dreamAt;
    if (de > 0) {
      if (c.dream === 'ear') ear = de < 260 ? Math.sin((Math.PI * de) / 130) * (1 - de / 260) : 0; // a flick, and back
      else if (c.dream === 'tail') tail = de < 900 ? Math.sin((Math.PI * de) / 300) * (1 - de / 900) : 0;
      else if (c.dream === 'paws') paws = de < 1100 ? Math.sin((Math.PI * de) / 140) * Math.sin((Math.PI * de) / 1100) : 0;
      else if (de < 2600) b = Math.max(b, Math.sin((Math.PI * de) / 2600) * 1.6); // a big breath in, a long sigh out
      if (de > 2600) {
        c.dreamAt = t + rand(4000, 11000);
        c.dream = pick(['ear', 'ear', 'tail', 'tail', 'paws', 'sigh'] as const);
      }
    }
    sx *= 1 + 0.012 * b;
    sy *= 1 + 0.045 * b;
    c.loaf.setAttribute('transform', `scale(${sx.toFixed(3)} ${sy.toFixed(3)})${paws ? ` translate(${(paws * 0.5).toFixed(2)} 0)` : ''}`);
    c.curlHead.setAttribute('transform', `translate(0 ${(-0.5 * b).toFixed(2)}) rotate(${(-2 * b + paws * 1.5).toFixed(2)} 11 0)`);
    c.curlEar.setAttribute('transform', ear ? `rotate(${(-22 * ear).toFixed(1)} 17 -11.6)` : '');
    c.curlTail.setAttribute('transform', tail ? `rotate(${(-9 * tail).toFixed(1)} -14 0)` : '');
  }

  /** Lays out a cat's limbs for its state at time t. */
  function draw(c: Cat, t: number) {
    const asleep = c.state === 'sleep';
    // settling down to sleep (0 → 1), and how far the curled-up shape has faded in
    let settle = asleep ? easeInOut(clamp((t - c.sleepT) / CURL_AT, 0, 1)) : 0;
    let curled = asleep ? easeInOut(clamp((t - c.sleepT - CURL_AT) / CURL_FADE, 0, 1)) : 0;
    if (asleep && c.wakeT) {
      // waking: the same, backwards
      const we = t - c.wakeT;
      curled = Math.min(curled, 1 - easeInOut(clamp(we / UNCURL, 0, 1)));
      settle = Math.min(settle, 1 - easeInOut(clamp(we / (UNCURL + GET_UP), 0, 1)));
    }
    c.awake.style.opacity = (1 - curled).toFixed(3);
    c.curl.style.opacity = curled.toFixed(3);
    const y = GROUND() - c.hop;
    // squash and stretch from the feet, keeping its volume (a crouch is also a little longer)
    const sy = c.squash;
    const sx = 1 + (1 - sy) * 0.6;
    const pose =
      sy !== 1 || c.lean ? ` rotate(${c.lean.toFixed(2)} ${c.pivot} 0) scale(${sx.toFixed(3)} ${sy.toFixed(3)})` : '';
    c.root.style.opacity = c.hidden ? '0' : '';
    c.root.setAttribute('transform', `translate(${c.x.toFixed(1)} ${y.toFixed(1)}) scale(${c.dir} 1)${pose}`);
    if (asleep) drawAsleep(c, t);
    if (curled >= 1) return;

    const moving = c.state === 'walk' || c.stepping; // (a cat at play says when its feet are going)
    const s = c.sit;
    // standing ↔ sitting: the body swaps shape halfway, while the head and legs move smoothly
    c.gait += ((moving ? 1 : 0) - c.gait) * 0.2;
    if (Math.abs(c.gait - (moving ? 1 : 0)) < 0.01) c.gait = moving ? 1 : 0;
    const gait = c.gait;
    const bob = gait ? Math.abs(Math.sin(c.phase)) * 0.8 * gait : 0;
    // squaring up: up on its toes, back arched
    const rise = c.arch * 2.6;
    c.body.setAttribute(
      'transform',
      c.arch ? `translate(0 ${(-bob - rise).toFixed(2)}) translate(0 -14) scale(1 ${(1 + 0.16 * c.arch).toFixed(3)}) translate(0 14)` : `translate(0 ${-bob})`,
    );
    c.walkBody.style.display = s < 0.5 ? '' : 'none';
    c.sitBody.style.display = s < 0.5 ? 'none' : '';

    let hx = -8 * s;
    let hy = -6 * s - bob - rise;
    let tilt2 = 0;
    if (c.state === 'groom') {
      const k = Math.max(0, Math.sin(t / 260));
      hx += 1.5 * k;
      hy += 4 * k;
      tilt2 = 14 * k;
    } else if (c.state === 'love') {
      tilt2 = Math.sin(t / 60) * 1.5; // a purr
    } else if (!moving) {
      const p = c.traits.tiltPhase;
      tilt2 = Math.sin(t / 1400 + p) * 2.8 + Math.sin(t / 3900 + p * 2.3) * 2.2;
    }
    if (c.look != null) tilt2 = c.look;
    tilt2 -= c.yawn * 20; // head back for a yawn
    if (settle) {
      // dozing off: the head droops and tucks down
      tilt2 = tilt2 * (1 - settle) + 10 * settle;
      hy += 3 * settle;
    }
    // the head turns to it quickly, but smoothly: one move handing over to the next, or the reel
    // whizzing past, never flicks it from one angle to another
    const hdt = Math.min(100, Math.max(0, t - c.drawnAt));
    c.drawnAt = t;
    c.tilt += (tilt2 - c.tilt) * (1 - Math.exp(-hdt / 75));
    tilt2 = c.tilt;
    c.mouth.setAttribute('ry', (c.yawn * 2.3).toFixed(2));
    c.mouth.style.opacity = c.yawn > 0.03 ? '1' : '0';    c.head.setAttribute('transform', `translate(${hx.toFixed(2)} ${hy.toFixed(2)}) rotate(${tilt2.toFixed(1)} 14 -18)`);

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
      let x1 = hx0, y1 = hy0 - bob - rise, x2: number, y2: number;
      // standing still, blended toward the walking stride as it gets going (and back as it stops)
      x2 = x1;
      y2 = 0;
      if (gait) {
        const a = Math.sin(c.phase + off) * 0.5 * gait;
        const lift = Math.max(0, Math.cos(c.phase + off)) * 2 * gait;
        x2 = x1 + Math.sin(a) * L;
        y2 = Math.min(0, y1 + Math.cos(a) * L - lift + bob);
      }
      // in the air in a pounce: front paws reaching out ahead, back legs pushing off behind
      if (c.pounce && c.hop > 0.5) {
        const ex = Math.min(1, c.hop / 6);
        const a = (i < 2 ? 0.95 : -0.85) * ex;
        x2 += (x1 + Math.sin(a) * L - x2) * ex;
        y2 += (y1 + Math.cos(a) * L - y2) * ex;
      }
      // stretching: front paws reach out ahead along the floor
      if (i < 2 && c.reach) x2 += 9 * c.reach;
      // leaning on the floor (a crouch, a stretch): every foot that's down stays on the floor
      if (c.lean && !c.hop && y2 > -0.5) y2 = -(x2 - c.pivot) * Math.tan((c.lean * Math.PI) / 180);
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
      // a swat or a pat: a front paw comes up and forward (the near one, or the far one)
      const pw = i === 0 ? c.paw : i === 1 ? c.paw2 : 0;
      if (pw) {
        const a = (i === 0 ? c.pawAng : c.paw2Ang) ?? 2 * pw;
        x2 += (x1 + Math.sin(a) * L - x2) * pw;
        y2 += (y1 + Math.cos(a) * L - y2) * pw;
      }
      leg.setAttribute('x1', x1.toFixed(2));
      leg.setAttribute('y1', y1.toFixed(2));
      leg.setAttribute('x2', x2.toFixed(2));
      leg.setAttribute('y2', y2.toFixed(2));
    });

    c.sitLeg.style.opacity = c.paw || c.paw2 ? String(1 - Math.max(c.paw, c.paw2)) : '';
    // a front paw at work comes out in front of the body (otherwise the legs sit behind it)
    for (const i of [0, 1]) {
      const out = (i ? c.paw2 : c.paw) > 0.05;
      const leg = c.legs[i];
      if (out === (leg.dataset.front === '1')) continue;
      leg.dataset.front = out ? '1' : '';
      c.awake.insertBefore(leg, out ? c.head : c.body);
    }

    // the tail: up and swaying when standing, round the feet when sitting
    const tp = c.traits.tailPhase;
    const th = c.traits.tailHz;
    const walkSway = Math.sin(c.phase * 0.5) * 6 + Math.sin(t / 700 + tp) * 1.5;
    const idleSway = Math.sin((t * th) / 900 + tp) * 6.5 + Math.sin((t * th) / 2300 + tp * 1.7) * 3.5 - 4;
    let sway = idleSway + (walkSway - idleSway) * gait;
    sway += (-20 - sway) * Math.max(c.arch, c.reach * 0.6); // straight up: puffed, or stretched
    if (c.pounce && !c.hop) sway += Math.sin(t / 65) * 4; // the tip twitching, about to pounce
    const puff = 1 + c.arch * 0.18;
    c.tailUp.setAttribute(
      'transform',
      `rotate(${sway.toFixed(1)} -11 ${-14 - rise}) translate(0 ${(-rise).toFixed(2)})` + (c.arch ? ` translate(-11 -14) scale(${puff.toFixed(3)}) translate(11 14)` : ''),
    );
    c.tailUp.style.strokeWidth = c.arch ? (1.6 + c.arch * 1.5).toFixed(2) : '';
    c.tailUp.style.opacity = String(1 - s);
    c.tailDown.style.opacity = String(s);

    // eyes: a blink now and then; shut while being petted
    const blink = t > c.blinkAt && t < c.blinkAt + 140;
    if (t > c.blinkAt + 140)
      c.blinkAt = t + (Math.random() < 0.15 ? 220 : c.traits.blinkEvery * rand(0.55, 1.45)); // sometimes twice
    const se = t - c.sleepT;
    const we = t - c.wakeT;
    const dozing =
      c.state === 'sleep' && (c.wakeT ? we < UNCURL * 0.6 || (we > UNCURL + 80 && we < UNCURL + 220) : se > 650 || (se > 250 && se < 420)); // one slow blink, then shut (waking: open, and a blink)
    const shut = blink || dozing || c.state === 'love' || c.yawn > 0.45;
    c.eyes.style.opacity = shut ? '0' : '1';
    c.shut.style.opacity = shut ? '1' : '0';
  }

  /* ---------------- the reel of red tape ---------------- */
  // a little red tape unspools behind the reel as it rolls fast
  const trail = el('path', { class: 'tape-trail' }, actors);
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

  /* Where another cat is (or is going), from c's point of view. */
  const others = (c: Cat) => cats.filter((o) => o !== c && !o.hidden && o.state !== 'hide');
  const spotOf = (o: Cat) => (o.state === 'walk' ? o.tx : o.x);
  /* A place with some room: a few spots tried, between near and far from where it is; the one
     furthest from everyone (and from a game going on), a little in favour of not going far. */
  function freeSpot(c: Cat, near: number, far: number) {
    let best = c.x;
    let bestScore = -Infinity;
    const playing = cats.some((o) => o.state === 'chase');
    for (let i = 0; i < 10; i++) {
      const x = inside(c.x + (Math.random() < 0.5 ? -1 : 1) * rand(near, Math.max(near + 1, far)));
      let room = Infinity;
      for (const o of others(c)) room = Math.min(room, Math.abs(x - spotOf(o)));
      if (playing) room = Math.min(room, Math.abs(x - ball.x) * 1.3);
      const score = Math.min(room, 140) - 0.12 * Math.abs(x - c.x) + rand(0, 12);
      if (score > bestScore) {
        bestScore = score;
        best = x;
      }
    }
    return best;
  }
  /* Personal space, the way cats keep it: nobody's pushed. Another cat close by (closer than
     this one likes) wears on its patience, faster if the other is bounding about; when it runs
     out it gets up and goes somewhere with more room, or now and then just turns its back on
     them. Out of their space again, it calms down. */
  function crowded(c: Cat, t: number, dt: number) {
    if (!['sit', 'stand', 'groom'].includes(c.state)) {
      c.crowd = 0;
      return;
    }
    let near: Cat | null = null;
    for (const o of others(c)) {
      // one just passing by, or already on its way off, doesn't count
      if (o.state === 'walk' && Math.abs(o.tx - c.x) > c.space) continue;
      if (Math.abs(o.x - c.x) < c.space && (!near || Math.abs(o.x - c.x) < Math.abs(near.x - c.x))) near = o;
    }
    const ms = dt * 16.67;
    if (!near) {
      c.crowd = Math.max(0, c.crowd - 2 * ms);
      return;
    }
    const busy = near.state === 'chase' || near.state === 'play';
    c.crowd += ms * (busy ? 2 : 1) * (Math.abs(near.x - c.x) < c.space * 0.5 ? 1.4 : 1);
    if (c.crowd < c.patience) return;
    c.crowd = 0;
    if (!busy && c.state !== 'stand' && Math.random() < 0.25) {
      // turns its back on them, and gives it a while longer
      c.dir = near.x > c.x ? -1 : 1;
      c.crowd = -c.patience * 0.8;
      return;
    }
    // off it goes, unhurried, somewhere with more room
    c.tx = freeSpot(c, c.space + 20, 200);
    if (Math.abs(c.tx - c.x) < 6) return;
    c.state = 'walk';
    c.walkV = rand(0.4, 0.6) * c.traits.pace;
    c.until = t + 20000;
  }
  function choose(c: Cat, t: number) {
    const r = Math.random();
    if (c.state === 'sleep') {
      c.wakeT = 0;
      // waking up: as often as not, a long stretch and a yawn first; otherwise it sits up blinking
      if (Math.random() < 0.55) {
        c.state = 'stretch';
        c.sit = 0;
        c.actT = t;
        c.stretchHold = rand(900, 1500);
        c.yawns = Math.random() < 0.85;
        c.until = t + 1300 + c.stretchHold;
      } else {
        c.state = 'sit';
        c.sit = 1;
        c.until = t + rand(2000, 4000);
        c.blinkAt = t + 200; // a sleepy blink
      }
      return;
    }
    const sleeping = cats.some((o) => o.state === 'sleep');
    if (r < 0.08 && c.state !== 'stretch') {
      // a long, slow stretch, front paws out, and a yawn
      c.state = 'stretch';
      c.actT = t;
      c.stretchHold = rand(800, 1500);
      c.yawns = Math.random() < 0.7;
      c.until = t + 1300 + c.stretchHold;
      return;
    }
    if (r < 0.42) {
      // somewhere with a bit of room
      c.tx = freeSpot(c, 40, W);
      c.state = 'walk';
      c.walkV = rand(0.5, 0.74) * c.traits.pace;
      c.until = t + 20000;
    } else if (r < 0.7) {
      c.state = 'sit';
      c.until = t + rand(3000, 7000);
    } else if (r < 0.84) {
      c.state = 'groom';
      c.until = t + rand(2400, 4200);
    } else if (!sleeping && r < 0.94) {
      c.state = 'sleep';
      c.sleepT = t;
      c.wakeT = 0;
      c.rode = 0;
      c.dreamAt = 0;
      c.until = t + rand(14000, 26000);
    } else {
      c.state = 'stand';
      c.until = t + rand(1200, 2600);
    }
  }

  /* ---------------- pointer: pet a cat, flick the reel ---------------- */
  function heart(x: number, y: number, z = false, size = 9) {
    const g = el('g', { class: z ? 'fx-z' : 'fx-heart', transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` }, fx);
    if (z) {
      const tx = el('text', { x: 0, y: 0 }, g);
      tx.textContent = 'z';
      tx.style.fontSize = `${size}px`;
    } else el('path', { d: 'M0 3.2C-4.6 0 -4.8 -3.4 -2.4 -3.6 -1.2 -3.7 -.4 -3 0 -2.2.4 -3 1.2 -3.7 2.4 -3.6 4.8 -3.4 4.6 0 0 3.2z' }, g);
    setTimeout(() => g.remove(), z ? 2500 : 1700);
  }
  svg.addEventListener('pointerdown', (e) => {
    const target = e.target as Element;
    const t = now();
    // The reel is tiny and a cat is often right beside it (or drawn over it): a tap within
    // a fingertip of the reel flicks the reel, even if it lands on the cat.
    const r = svg.getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    const reach = e.pointerType === 'mouse' ? 10 : 20;
    if (target.closest('.reel') || Math.hypot(px - ball.x, py - (GROUND() - 4.6 + ball.y)) < reach) {
      // it rolls away from the finger; tapped dead on, away from the nearer wall
      const away = Math.abs(ball.x - px) > 2 ? Math.sign(ball.x - px) : ball.x < W / 2 ? 1 : -1;
      kick(away * rand(5, 8), -3.4);
      return;
    }
    if (target.closest('.dog')) return petDog(t);
    const g = target.closest('.cat');
    const c = cats.find((k) => k.root === g);
    if (!c) return;
    if (c.state === 'hide') return; // far too scared to be petted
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
    const t = now();
    for (const c of cats) {
      if (Math.abs(c.x - px) > 70 || ['sleep', 'chase', 'love'].includes(c.state)) continue;
      if (Math.abs(c.x - px) > 6) c.dir = px > c.x ? 1 : -1;
      if (c.state === 'walk' || c.state === 'stand') {
        c.state = 'sit';
        c.until = t + rand(2500, 4000);
      }
    }
  });

  /* ---------------- playing with the reel ----------------
     Arriving at the reel, a cat picks one of a few ways to play: pounce on it, dribble it along
     with little alternating taps, sit and pat it so it bounces, scoop it up into the air and
     pounce as it lands, or push it along with its nose. After a few goes it loses interest. */
  let forced: ReelMove | null = null; // (dev only) the next move
  let forcedBops: number | null = null;
  /* Nobody needs to flick it: every so often a cat that isn't busy remembers the reel and goes
     over to play with it on its own (usually whoever's nearest, now and then one from across
     the room). */
  let nextPlay = now() + rand(15000, 30000);
  function startPlay(t: number) {
    nextPlay = t + rand(35000, 70000); // now and then, not all the time
    if (W < 160 || Math.abs(ball.vx) > 0.05 || cats.some((c) => c.state === 'chase')) return;
    const idle = cats
      .filter((c) => ['sit', 'stand', 'groom', 'walk'].includes(c.state) && !c.pounce && !c.reel)
      .sort((p, q) => Math.abs(p.x - ball.x) - Math.abs(q.x - ball.x));
    if (!idle.length) {
      nextPlay = t + rand(8000, 15000); // everyone's busy or asleep: look again in a while
      return;
    }
    const c = Math.random() < 0.75 ? idle[0] : pick(idle);
    c.state = 'chase';
    c.pounces = 0;
    c.until = t + 12000;
  }
  const roomAhead = (dir: number) => (dir > 0 ? W - BALL_EDGE - ball.x : ball.x - BALL_EDGE);
  /* Walking after something: it sets off once it's more than `on` px behind, and keeps going
     until it's within `off`. (One threshold would have it start and stop every few frames as it
     catches up: a stutter.) */
  const follow = (c: Cat, d: number, on: number, off: number) => {
    c.stepping = Math.abs(d) > (c.stepping ? off : on);
  };
  // which way the reel is from a cat (it doesn't spin round while the reel is right under it)
  const faceReel = (c: Cat) => {
    if (Math.abs(ball.x - c.x) > 5) c.dir = ball.x > c.x ? 1 : -1;
  };
  // the head's tilt to look at the reel, wherever it is
  const lookAtReel = (c: Cat) =>
    clamp((Math.atan2(GROUND() - 4.6 + ball.y - (GROUND() - 24 - c.hop), Math.max(6, Math.abs(ball.x - c.x) - 14)) * 180) / Math.PI, -45, 30);
  // never leaps backwards: the landing is always on the side it's facing
  const ahead = (c: Cat, from: number, x: number) => inside(c.dir > 0 ? Math.max(from, x) : Math.min(from, x));
  function pounceAt(c: Cat, t: number, bat: number) {
    c.reel = null;
    c.stepping = false;
    c.pawAng = c.paw2Ang = null;
    faceReel(c);
    // batting it on would only bounce it off the wall and back at it: it lands on it and holds it
    const pin = !!bat && Math.sign(bat) === c.dir && roomAhead(c.dir) < 80;
    if (pin) bat = 0;
    c.until = Math.max(c.until, t + 4000); // it isn't called away in mid-air
    c.pounce = {
      t0: t, from: c.x, to: ahead(c, c.x, ball.x - c.dir * 7), bat, batted: false, pin,
      crouch: rand(200, 340) / c.traits.pace, leap: rand(330, 410), height: rand(8, 12), wiggle: rand(32, 46),
    };
  }
  /* Had enough: it doesn't always end the same way. A last pretend swipe, a sit, a wash, or it
     just wanders off somewhere quieter. */
  function doneWithReel(c: Cat, t: number) {
    c.reel = null;
    c.pawAng = c.paw2Ang = null;
    c.stepping = false;
    const r = Math.random();
    if (r < 0.25) return pounceAt(c, t, 0);
    if (r < 0.55) {
      c.state = 'sit';
      c.until = t + rand(2500, 4500);
    } else if (r < 0.8) {
      c.state = 'groom';
      c.until = t + rand(2400, 4000);
    } else {
      c.tx = freeSpot(c, 60, 180);
      c.state = 'walk';
      c.walkV = rand(0.45, 0.65) * c.traits.pace;
      c.until = t + 20000;
    }
  }
  function startReelMove(c: Cat, t: number) {
    c.pounces++;
    c.until = t + 9000;
    c.sizedUp = false;
    faceReel(c);
    c.stepping = false;
    // facing a wall with the reel against it: it scoops it back out, or pats it
    const room = roomAhead(c.dir);
    const cornered = room < 40;
    let move: ReelMove | 'done';
    if (forced) move = forced;
    else if (c.pounces > 3 || (c.pounces > 1 && Math.random() < 0.35)) move = 'done'; // a short game: two to four goes
    else if (cornered) move = Math.random() < 0.7 ? 'toss' : 'pat';
    else {
      const r = Math.random();
      move = r < 0.12 ? 'pounce' : r < 0.28 ? 'dribble' : r < 0.44 ? 'pat' : r < 0.7 ? 'toss' : r < 0.84 ? 'swat' : 'nudge';
    }
    // no room ahead to push it along: it scoops it up instead
    if ((move === 'dribble' || move === 'nudge' || move === 'swat') && room < 90) move = cornered || Math.random() < 0.6 ? 'toss' : 'pat';
    forced = null;
    if (move === 'done') return doneWithReel(c, t);
    if (move === 'pounce') return pounceAt(c, t, c.dir * rand(2.5, 4.5));
    const side = c.dir;
    let at = move === 'pat' ? rand(250, 350) : rand(260, 340);
    const n = move === 'swat' ? 1 : move === 'pat' ? 3 + Math.floor(Math.random() * 3) : 3 + Math.floor(Math.random() * 4);
    const beats = Array.from({ length: n }, (_, i) => (i ? (at += move === 'pat' ? rand(260, 380) : rand(380, 520)) : at));
    const back = move === 'toss' && (cornered || Math.random() < 0.2);
    const bops = move === 'toss' ? forcedBops ?? pick([0, 1, 1, 2]) : 0;
    c.reel = { kind: move, t0: t, beats, hit: 0, side, push: rand(900, 1500), tossed: false, back, bops, bopT: 0, trap: false };
  }
  // A paw put out to it: a sideways swat that sends it rolling, or (rolling at it) a paw down to stop it.
  function swatAt(c: Cat, t: number, trap: boolean) {
    c.pounce = null;
    c.stepping = false;
    c.until = t + 9000;
    faceReel(c);
    const at = trap ? 170 : rand(200, 300);
    c.reel = { kind: 'swat', t0: t, beats: [at], hit: 0, side: c.dir, push: 0, tossed: false, back: false, bops: 0, bopT: 0, trap };
  }
  /* A paw's tap around a beat (x = ms from it): it lifts up and forward, slaps down onto the reel
     on the beat, rests there a moment, and goes back. Returns [how far out, angle]. */
  function swipe(x: number, up: number, down: number): [number, number] {
    if (x < -230 || x > 240) return [0, up];
    if (x < -70) return [easeInOut((x + 230) / 160), up];
    if (x < 0) return [1, up - (up - down) * ((x + 70) / 70) ** 2]; // speeding into the slap
    if (x < 80) return [1, down];
    return [1 - easeInOut((x - 80) / 160), down];
  }
  function paws(c: Cat, beats: number[], e: number, up: number, down: number) {
    let best: [number, number] = [0, up];
    let best2: [number, number] = [0, up];
    beats.forEach((b, i) => {
      const s = swipe(e - b, up, down);
      if (i % 2) {
        if (s[0] > best2[0]) best2 = s;
      } else if (s[0] > best[0]) best = s;
    });
    [c.paw, c.pawAng] = best;
    [c.paw2, c.paw2Ang] = best2;
  }
  function endReel(c: Cat, t: number, then: 'chase' | 'sit' | 'pounce') {
    c.reel = null;
    c.pawAng = c.paw2Ang = null;
    c.stepping = false;
    // too far off to leap at (or it just doesn't feel like it): it goes after it, in its own time
    if (then === 'pounce' && (Math.abs(ball.x - c.x) > 55 || Math.random() < 0.45)) then = 'chase';
    if (then === 'pounce') return pounceAt(c, t, c.dir * rand(2.5, 4));
    if (then === 'chase') c.restUntil = t + rand(250, 1300);
    if (then === 'sit') {
      c.state = 'sit';
      c.until = t + rand(2500, 4500);
    }
  }
  function reelFrame(c: Cat, t: number, dt: number) {
    const p = c.reel!;
    const e = t - p.t0;
    const last = p.beats[p.beats.length - 1];
    const look = () => lookAtReel(c);

    if (p.kind === 'dribble') {
      // trotting along behind the reel, tapping it on, left paw, right paw
      const want = inside(ball.x - p.side * 15);
      const d = want - c.x;
      // it sets off when the reel has rolled on a little, and stops once it's caught up: never a
      // shuffle on the spot
      follow(c, d, 2.5, 0.5);
      if (c.stepping) {
        const sp = Math.min(1.1 * c.traits.pace, 0.25 + Math.abs(d) * 0.07);
        c.x += clamp(d, -sp * dt, sp * dt);
        c.phase += 0.3 * sp * dt;
      }
      c.dir = p.side;
      paws(c, p.beats, e, 1.5, 0.75);
      c.look = look() * 0.6;
      c.squash = 0.97;
      if (p.hit < p.beats.length && e >= p.beats[p.hit]) {
        p.hit++;
        if (Math.abs(ball.x - c.x) < 26) {
          ball.vx = p.side * rand(0.9, 1.35);
          ball.vy = -rand(0, 0.8);
        }
      }
      if (roomAhead(p.side) < 34) return endReel(c, t, Math.random() < 0.5 ? 'pounce' : 'sit');
      if (e > last + 450) return endReel(c, t, Math.random() < 0.4 ? 'pounce' : 'sit');
    } else if (p.kind === 'pat') {
      // sitting down beside it and patting it, so it bounces and spins
      faceReel(c);
      const want = inside(ball.x - c.dir * 15);
      c.x += clamp(want - c.x, -0.4 * dt, 0.4 * dt);
      c.sit += (1 - c.sit) * Math.min(1, 0.14 * dt);
      paws(c, p.beats, e, 2.1, 1.05);
      c.look = look();
      c.lean = 2 * Math.max(c.paw, c.paw2);
      if (p.hit < p.beats.length && e >= p.beats[p.hit]) {
        p.hit++;
        if (Math.abs(ball.x - c.x) < 24 && ball.y === 0) {
          ball.vy = -rand(1.7, 2.4);
          ball.vx = rand(-0.25, 0.25);
          ball.spin += rand(-70, 70);
        }
      }
      if (e > last + 550) return endReel(c, t, Math.random() < 0.35 ? 'pounce' : 'sit');
    } else if (p.kind === 'toss') {
      /* Down low, a paw scooped under it, and up it goes (on ahead, or back over its shoulder out
         of a corner). It rears up on its hind legs to meet it, may bop it back up once or twice
         with both paws, and pounces on it when it lands. */
      const CR = 300;
      const SC = 230;
      if (e < CR) {
        // in close and low, a wiggle of the haunches
        c.x += clamp(inside(ball.x - c.dir * 13) - c.x, -0.5 * dt, 0.5 * dt);
        const u = easeOut(e / CR);
        c.squash = 1 - 0.12 * u;
        c.lean = 5 * u + Math.sin(e / 38) * 0.9 * u;
        c.pivot = 0;
        c.hop = 0;
        c.look = look();
      } else if (e < CR + SC) {
        // the scoop: the paw sweeps in low under it and lifts
        const u = (e - CR) / SC;
        c.paw = Math.sin(Math.PI * Math.min(1, u * 1.1));
        c.pawAng = 0.3 + 2.3 * easeInOut(u);
        c.squash = 0.88 + 0.16 * easeOut(u);
        c.lean = 5 - 15 * easeOut(u);
        c.pivot = -8;
        if (!p.tossed && u > 0.4) {
          p.tossed = true;
          if (Math.abs(ball.x - c.x) < 26) {
            ball.y = Math.min(ball.y, -1);
            ball.vy = -rand(6.2, 7.2);
            ball.vx = p.back ? -c.dir * rand(1.3, 1.7) : c.dir * rand(0.1, 0.5);
            ball.spin += c.dir * 200;
          } else p.bops = 0; // missed it
        }
        c.look = look();
      } else {
        const air = ball.y < -0.5 || ball.vy < 0;
        const k = Math.min(1, 0.2 * dt);
        faceReel(c);
        const be = t - p.bopT;
        if (p.bops && air) {
          // up on its hind legs underneath it, paws ready
          const d = inside(ball.x - c.dir * 10) - c.x;
          const sp = Math.min(1, Math.abs(d) * 0.08);
          c.x += clamp(d, -sp * dt, sp * dt);
          follow(c, d, 3, 0.6);
          c.phase += 0.3 * sp * dt;
          c.pivot = -8;
          c.pawAng = 2.2;
          c.paw2Ang = 2.45;
          if (p.bopT && be < 280) {
            // the bop: both paws shoot up, with a little spring
            const s2 = Math.sin((Math.PI * be) / 280);
            c.paw = c.paw2 = 0.65 + 0.35 * s2;
            c.pawAng = c.paw2Ang = 2.55;
            c.hop = 5 * s2;
            c.lean = -15 - 4 * s2;
          } else {
            c.paw += (0.55 - c.paw) * k;
            c.paw2 += (0.4 - c.paw2) * k;
            c.lean += (-14 - c.lean) * k;
            c.hop -= c.hop * k;
          }
          c.squash += (1.06 - c.squash) * k;
          // coming down within reach of its paws: bop!
          const pawX = c.x + c.dir * 13;
          if (ball.vy > 0 && ball.y > -32 && ball.y < -14 && Math.abs(ball.x - pawX) < 13 && (!p.bopT || be > 320)) {
            p.bops--;
            p.bopT = t;
            ball.vy = -rand(4.4, 5.4);
            ball.vx = rand(-0.3, 0.3) + (roomAhead(c.dir) < 40 ? -c.dir * 0.5 : 0);
            ball.spin += rand(-140, 140);
            mark('swish', pawX, GROUND() - 30, c.dir);
          }
        } else {
          // eyes on it all the way down, then down on all fours, ready to pounce
          c.stepping = false;
          c.paw -= c.paw * k;
          c.paw2 -= c.paw2 * k;
          c.hop -= c.hop * k;
          c.squash += ((air ? 1.03 : 0.95) - c.squash) * k;
          c.lean += ((air ? -8 : 2) - c.lean) * k;
          if (!air && Math.abs(c.lean) < 4) return endReel(c, t, 'pounce');
        }
        c.look = look();
        if (e > 4500) return endReel(c, t, 'pounce');
      }
    } else if (p.kind === 'swat') {
      // standing, one paw out: a quick sideways swat (or a paw down to stop it rolling)
      const b = p.beats[0];
      const [o, a] = swipe(e - b, p.trap ? 1.4 : 1.9, p.trap ? 0.7 : 1.15);
      c.paw = o;
      c.pawAng = a;
      c.look = look();
      c.squash = 1 - 0.05 * o;
      c.lean = 3 * o;
      c.pivot = 0;
      if (!p.hit && e >= b) {
        p.hit = 1;
        if (Math.abs(ball.x - c.x) < 28) {
          if (p.trap) {
            ball.vx *= 0.08; // got it
            ball.vy = 0;
          } else {
            ball.vx = p.side * rand(1.3, 2.2);
            ball.vy = -rand(0.4, 1.2);
            mark('swish', c.x + c.dir * 16, GROUND() - 12, c.dir);
          }
        }
      }
      if (e > b + 320) return endReel(c, t, 'chase');
    } else if (p.kind === 'nudge') {
      // head down, pushing it along the floor with its nose, then a flick
      const k = easeOut(Math.min(1, e / 260));
      c.look = 24 * k + Math.sin(c.phase) * 2.5 * k;
      c.squash = 1 - 0.05 * k;
      c.lean = 4 * k;
      c.pivot = 0;
      if (e > 260) {
        const sp = 0.42 * c.traits.pace;
        c.x += p.side * sp * dt;
        c.stepping = true;
        c.phase += 0.24 * sp * dt;
        // the reel rolls on just ahead of its nose
        const nose = c.x + p.side * 20;
        ball.vx = p.side * sp;
        ball.x += (nose - ball.x) * Math.min(1, 0.2 * dt);
      }
      if (e > 260 + p.push || roomAhead(p.side) < 30) {
        ball.vx = p.side * rand(1.4, 2.1);
        ball.vy = -1.6;
        c.look = 0;
        return endReel(c, t, Math.random() < 0.5 ? 'chase' : 'sit');
      }
    }
  }

  /* ---------------- the cardboard box ----------------
     Only there when it's needed: it turns up at the end of the floor when the dog comes, the
     cats hide in it, and it's gone again once they're all out. */
  let boxX = 0; // its centre
  let boxW = 0;
  let boxVis = 0; // 0 gone … 1 there
  function placeBox() {
    const y = GROUND() + 0.6 + (1 - easeOut(boxVis)) * 5; // settles into place as it appears (its bottom edge over the floor line)
    for (const g of [boxBack, boxFront]) {
      g.setAttribute('transform', `translate(${boxX.toFixed(1)} ${y.toFixed(1)})`);
      g.style.opacity = boxVis.toFixed(3);
      g.style.display = boxVis > 0.005 ? '' : 'none';
    }
  }
  function drawBox() {
    const n = Math.max(1, cats.length);
    boxW = 38 + 18 * (n - 1);
    boxX = W - EDGE - boxW / 2 - 4;
    const l = -boxW / 2;
    const r = boxW / 2;
    boxBack.replaceChildren();
    boxFront.replaceChildren();
    el('ellipse', { cx: 0, cy: 0, rx: boxW / 2 + 6, ry: 2, class: 'box-shadow' }, boxBack);
    el('path', { d: `M${l + 2} 0V-22H${r - 2}V0z`, class: 'box-in' }, boxBack);
    el('path', { d: `M${l + 3} -22L${l + 7} -30.5L${r - 3} -29.5L${r - 2} -22`, class: 'ln fill box-card' }, boxBack); // the back flap
    el('path', { d: `M${l} 0V-18H${r}V0z`, class: 'ln fill box-card' }, boxFront); // square at the floor
    el('path', { d: `M${l} -18L${l - 7} -23.5L${l - 5.5} -25.5L${l + 1.5} -18.6`, class: 'ln fill box-card' }, boxFront);
    el('path', { d: `M${r} -18L${r + 6.5} -23L${r + 5.5} -25.5L${r - 1.5} -18.6`, class: 'ln fill box-card' }, boxFront);
    el('path', { d: `M${l + 6} -6h7 M${r - 15} -11h8 M${l + 9} -12h4`, class: 'ln faint' }, boxFront);
    el('path', { d: `M${(r - 10).toFixed(1)} -18v8`, class: 'tape' }, boxFront); // a strip of red tape
    placeBox();
  }
  const slotX = (i: number) => boxX - ((cats.length - 1) * 18) / 2 + i * 18;

  /* ---------------- the dog ----------------
     A very cute, very friendly puppy wanders in now and then: big round head, a floppy ear, a
     wagging tail, tongue out. It only wants to say hello. The cats are having none of it: they
     bolt for the box and hide, peeking over the rim, ducking when it sniffs at the box. It sits a
     while, sends a little heart their way, and trots off; then, one by one, they come out. */
  const dog = {
    on: false,
    g: el('g', { class: 'dog' }, dogLayer),
    x: 0,
    dir: 1 as 1 | -1,
    stage: 'trot' as 'trot' | 'sniff' | 'box' | 'sit' | 'leave',
    ts: 0,
    stops: [] as number[], // where it stops to sniff on the way
    phase: 0,
    hop: 0,
    hopT: 0,
    wagFast: 0,
    nextSniff: 0,
    hearted: false,
    gone: 0, // when it left (cats come out after)
    next: now() + rand(100000, 160000), // its first visit: after a good while on the Contents
    parts: null as null | Record<string, SVGElement>,
  };
  dog.g.style.display = 'none';
  {
    const g = dog.g;
    el('rect', { x: -20, y: -36, width: 54, height: 38, class: 'hit' }, g);
    const tail = el('path', { d: 'M-13 -14.5C-17 -16 -19 -20 -17.5 -24.5', class: 'ln dog-tail' }, g);
    // standing (and trotting): a long body on four stubby legs
    const stand = el('g', {}, g);
    const legs = [0, 1, 2, 3].map(() => el('line', { class: 'ln dog-leg' }, stand));
    const body = el('g', {}, stand);
    el('path', { d: 'M-14.5 -12C-15.5 -19 -7 -21.5 2 -21.5c9 0 13.5 3 13.5 8.5 0 4.5-5 6-15 6S-14 -8 -14.5 -12z', class: 'ln fill' }, body);
    el('path', { d: 'M-7 -20.6c3.5-1.2 8 0 7.6 3.2-.4 2.4-4.4 3-7.4 1.6z', class: 'dog-ink' }, body); // a patch
    el('path', { d: 'M10 -16.4q3.4 2.8 7.4 1.2', class: 'tape' }, body); // collar
    el('circle', { cx: 14, cy: -13.6, r: 1.2, class: 'dog-tag' }, body);
    // Sitting: drawn as its own shape, the way the cats are. Upright, chest up and rump on the
    // floor; the near thigh curves round to a back paw; front legs straight down; collar at the
    // neck. (Tipping the standing body back never looks like a dog sitting.)
    const sit = el('g', {}, g);
    el('line', { x1: 9.4, y1: -7, x2: 9.4, y2: 0, class: 'ln dog-leg' }, sit); // far front leg
    el('path', { d: 'M-13 0C-17.2 -6 -14.6 -15.4 -6.4 -19.6-2 -22.2 4 -24.4 8 -22.2 11.6 -20.2 12.2 -13.4 10.8 -7.4 10 -3.6 8.4 0 5.4 0Z', class: 'ln fill' }, sit);
    el('path', { d: 'M-10.6 -14.8c2.8-3.2 7.8-2.8 8.4.8.4 2.6-3.8 4.4-7.6 3z', class: 'dog-ink' }, sit); // the patch
    el('path', { d: 'M-11.2 -1.4C-11.8 -8.6 -4.6 -12 -1 -6.6', class: 'ln dog-thigh' }, sit); // the near thigh
    el('path', { d: 'M-3.6 0c0-2 1.4-2.9 3.2-2.9S2.8 -2 2.8 0', class: 'ln fill' }, sit); // back paw
    el('line', { x1: 5.8, y1: -9.5, x2: 5.8, y2: 0, class: 'ln dog-leg' }, sit); // near front leg
    el('path', { d: 'M4.6 -21.2q3.4 2.8 7 .9', class: 'tape' }, sit); // collar
    el('circle', { cx: 8.2, cy: -18.8, r: 1.2, class: 'dog-tag' }, sit);
    sit.style.display = 'none';
    const head = el('g', {}, g);
    el('path', { d: 'M8.5 -25c0-6.4 5-10.6 11.4-10.6S30.4 -31 30.4 -25c0 5.4-4.2 9-10.4 9S8.5 -19.8 8.5 -25z', class: 'ln fill' }, head);
    el('path', { d: 'M26 -22.6c3.4 0 5.6 1.6 5.6 3.8s-2.2 3.6-5.6 3.6', class: 'ln fill' }, head); // snout
    el('ellipse', { cx: 30.6, cy: -21.4, rx: 1.9, ry: 1.4, class: 'dog-ink' }, head); // nose
    const eyes = el('g', {}, head);
    el('circle', { cx: 22.4, cy: -26.4, r: 1.7, class: 'dog-ink' }, eyes);
    el('circle', { cx: 23, cy: -27.1, r: 0.6, class: 'dog-shine' }, eyes);
    const happy = el('path', { d: 'M20.8 -26q1.6-1.8 3.2 0', class: 'ln' }, head); // ^ when it's pleased
    el('ellipse', { cx: 22.2, cy: -21.4, rx: 2.2, ry: 1.1, class: 'dog-blush' }, head);
    el('path', { d: 'M25.4 -16.8q1.7 1.5 3.4 0', class: 'ln dog-mouth' }, head);
    const tongue = el('path', { d: 'M26.4 -16.4c0 3 2.6 3 2.6 0', class: 'dog-tongue' }, head);
    const ear = el('path', { d: 'M13.4 -33c-4.6-.4-7 4-6.4 9.6.4 3.4 2.8 5 5 3.8 2.4-1.4 3.4-5.6 2.8-9.4z', class: 'dog-ink' }, head);
    dog.parts = { tail, stand, sit, body, head, eyes, happy, tongue, ear, l0: legs[0], l1: legs[1], l2: legs[2], l3: legs[3] };
  }
  function petDog(t: number) {
    // it loves it: a happy hop, a heart, a wag
    dog.hopT = t;
    dog.wagFast = t + 1400;
    heart(dog.x + dog.dir * 20, GROUND() - 40);
  }
  function startDog(t: number) {
    dog.next = t + rand(210000, 330000); // then only every few minutes
    if (W < 240 || cats.length === 0) return;
    if (scuffle) endScuffle(t, true);
    dog.on = true;
    dog.dir = 1; // in from the far side from the box
    dog.x = -36;
    dog.stage = 'trot';
    dog.ts = t;
    dog.hearted = false;
    dog.gone = 0;
    const room = boxX - boxW / 2 - 90;
    dog.stops = [];
    if (room > W * 0.25) {
      dog.stops.push(rand(W * 0.15, Math.min(room, W * 0.4)));
      if (Math.random() < 0.6 && room > W * 0.45) dog.stops.push(rand(W * 0.45, room));
    }
    dog.g.style.display = '';
    // the reel's in the way of the box: it gets nudged aside
    if (Math.abs(ball.x - boxX) < boxW / 2 + 14) kick(-rand(2.2, 3), -2);
    // the cats see it (a sleeper only when it gets close), and run for the box
    const order = [...cats].sort((a, b) => a.x - b.x);
    order.forEach((c, i) => {
      c.slot = i;
      if (c.state !== 'sleep') scare(c, t + rand(0, 260));
    });
  }
  function scare(c: Cat, t: number) {
    c.state = 'hide';
    c.until = Infinity;
    c.hideStage = 'startle';
    c.hideT = t;
    c.pounce = null;
    c.reel = null;
    c.look = null;
    c.paw = c.paw2 = 0;
    c.pawAng = c.paw2Ang = null;
    c.hidden = false;
  }
  function dogFrame(t: number, dt: number, going: boolean) {
    // the box: there while the dog's about or anyone's still in it
    const want = dog.on || cats.some((c) => c.state === 'hide') ? 1 : 0;
    if (want !== boxVis) {
      boxVis = want ? Math.min(1, boxVis + 0.07 * dt) : Math.max(0, boxVis - 0.04 * dt);
      placeBox();
    }
    if (!dog.on) {
      if (!going && t > dog.next && !cats.some((c) => c.state === 'chase')) startDog(t); // not in the middle of a game
      return;
    }
    const P = dog.parts!;
    const e = t - dog.ts;
    let moving = false;
    let headDown = 0; // 0…1 nose to the floor
    let sitting = 0;
    const trotTo = (x: number, speed = 1.45) => {
      const d = x - dog.x;
      const v = Math.min(speed, 0.15 + Math.abs(d) * 0.05);
      dog.x += clamp(d, -v * dt, v * dt);
      dog.dir = d > 0.5 ? 1 : d < -0.5 ? -1 : dog.dir;
      dog.phase += 0.27 * v * dt;
      moving = Math.abs(d) > 0.6;
      return Math.abs(d) < 0.8;
    };
    const boxNose = boxX - boxW / 2 - 28; // where it stands to sniff the box
    if (dog.stage === 'trot') {
      const target = dog.stops.length ? dog.stops[0] : boxNose;
      if (trotTo(target)) {
        dog.stage = dog.stops.length ? 'sniff' : 'box';
        dog.stops.shift();
        dog.ts = t;
      }
    } else if (dog.stage === 'sniff') {
      headDown = easeOut(Math.min(1, e / 250)) * (e > 950 ? 1 - easeInOut(Math.min(1, (e - 950) / 250)) : 1);
      if (e > 1200) {
        dog.stage = 'trot';
        dog.ts = t;
      }
    } else if (dog.stage === 'box') {
      // nose right up to the box: what's in here?
      headDown = 0.55 * easeOut(Math.min(1, e / 300));
      if (e > 1500) {
        dog.stage = 'sit';
        dog.ts = t;
      }
    } else if (dog.stage === 'sit') {
      sitting = easeOut(Math.min(1, e / 320)) * (e > 2100 ? 1 - easeInOut(Math.min(1, (e - 2100) / 300)) : 1);
      if (!dog.hearted && e > 900) {
        dog.hearted = true;
        heart(dog.x + 22, GROUND() - 40); // it only wanted to be friends
      }
      if (e > 2400) {
        dog.stage = 'leave';
        dog.ts = t;
      }
    } else if (dog.stage === 'leave') {
      // once it's well on its way, the cats start to come out
      if (!dog.gone && boxX - dog.x > Math.min(300, W * 0.55)) dog.gone = t;
      if (trotTo(-40, 1.5)) {
        dog.on = false;
        dog.g.style.display = 'none';
        dog.gone ||= t;
      }
    }
    // sniffing: a snuffle of the head, little sniffs in the air
    if (headDown > 0.3 && t > dog.nextSniff) {
      dog.nextSniff = t + rand(260, 420);
      mark('sniff', dog.x + dog.dir * 33, GROUND() - 14 + 10 * (0.55 - headDown), dog.dir);
    }
    // a hop when petted
    const hu = (t - dog.hopT) / 380;
    dog.hop = hu > 0 && hu < 1 ? Math.sin(Math.PI * hu) * 7 : 0;
    // pose
    const bob = moving ? Math.abs(Math.sin(dog.phase)) * 1.3 : 0;
    dog.g.setAttribute('transform', `translate(${dog.x.toFixed(1)} ${(GROUND() - dog.hop).toFixed(1)}) scale(${dog.dir} 1)`);
    // Sitting: the shape swaps halfway down (as the cats' does), with a little settle as it
    // lands, while the head glides up onto the raised chest and the tail curls round the floor.
    const seated = sitting >= 0.5;
    P.stand.style.display = seated ? 'none' : '';
    P.sit.style.display = seated ? '' : 'none';
    const settle = seated ? 1 - 0.05 * Math.sin(Math.PI * Math.min(1, (sitting - 0.5) * 2)) : 1;
    P.sit.setAttribute('transform', seated ? `scale(${(2 - settle).toFixed(3)} ${settle.toFixed(3)})` : '');
    P.body.setAttribute('transform', `translate(0 ${(-bob + sitting * 2).toFixed(2)})`);
    const snuffle = headDown ? Math.sin(t / 45) * 0.8 * headDown : 0;
    const tilt = headDown * 24 + (sitting ? Math.sin(t / 700) * 6 * sitting - 4 * sitting : 0) + snuffle;
    const headX = -4.5 * sitting;
    const headY = (-bob * 1.3 + headDown * 3) * (1 - sitting) - 5.5 * sitting;
    P.head.setAttribute('transform', `translate(${headX.toFixed(2)} ${headY.toFixed(2)}) rotate(${tilt.toFixed(1)} 11 -18)`);
    // the floppy ear lags behind the bounce
    P.ear.setAttribute('transform', `rotate(${(moving ? -Math.sin(dog.phase * 2 - 0.8) * 12 : Math.sin(t / 500) * 3).toFixed(1)} 13 -32)`);
    const wag = Math.sin(t / (t < dog.wagFast ? 38 : 60)) * (t < dog.wagFast ? 34 : 24);
    // sitting, it curls round the floor behind and sweeps there
    P.tail.setAttribute(
      'transform',
      `translate(${(0.6 * sitting).toFixed(2)} ${(12 * sitting - bob * (1 - sitting)).toFixed(2)}) rotate(${(wag * (1 - 0.55 * sitting) - 72 * sitting).toFixed(1)} -13 -14.5)`,
    );
    // panting while it sits (and after a pat); a happy ^ eye now and then
    const pant = sitting > 0.3 || t < dog.wagFast;
    P.tongue.style.opacity = pant ? '1' : '0';
    P.tongue.setAttribute('transform', pant ? `translate(27.7 -16.4) scale(1 ${(1 + 0.3 * Math.sin(t / 85)).toFixed(3)}) translate(-27.7 16.4)` : '');
    const glad = sitting > 0.5 || t < dog.wagFast;
    P.eyes.style.opacity = glad ? '0' : '1';
    P.happy.style.opacity = glad ? '1' : '0';
    // stubby legs
    const hips: [number, number, number][] = [
      [8, -9, 0],
      [11, -9, Math.PI],
      [-8, -9, Math.PI],
      [-11, -9, 0],
    ];
    hips.forEach(([hx, hy, off], i) => {
      const leg = P[`l${i}`] as SVGLineElement;
      const x1 = hx;
      const y1 = hy - bob;
      let x2 = hx;
      let y2 = 0;
      if (moving) {
        const a = Math.sin(dog.phase + off) * 0.55;
        x2 = hx + Math.sin(a) * 9;
        y2 = Math.min(0, y1 + Math.cos(a) * 9 - Math.max(0, Math.cos(dog.phase + off)) * 2 + bob);
      }
      leg.setAttribute('x1', x1.toFixed(2));
      leg.setAttribute('y1', y1.toFixed(2));
      leg.setAttribute('x2', x2.toFixed(2));
      leg.setAttribute('y2', y2.toFixed(2));
    });
    // a sleeping cat wakes when the dog gets near, and runs too
    for (const c of cats) if (c.state === 'sleep' && Math.abs(c.x - dog.x) < 150) scare(c, t);
  }
  /* A cat and the dog: startle, run for the box, leap in; peek over the rim, duck down when it
     comes close; when it's gone, come out one at a time. */
  function hideFrame(c: Cat, t: number, dt: number) {
    const e = t - c.hideT;
    const slot = slotX(c.slot);
    const near = dog.on ? Math.abs(dog.x - c.x) : Infinity;
    if (c.hideStage === 'startle') {
      if (e < 0) return; // a beat before it notices
      // a jump on the spot, back up, tail like a bottle brush
      if (!c.hopTo) {
        c.hopTo = 1;
        mark('alarm', c.x + c.dir * 8, GROUND() - 38);
      }
      c.dir = dog.x > c.x ? 1 : -1;
      c.sit += (0 - c.sit) * Math.min(1, 0.3 * dt);
      const u = Math.min(1, e / 380);
      c.hop = Math.sin(Math.PI * Math.min(1, u * 1.6)) * 7;
      c.arch = easeOut(u);
      c.lean = -8 * Math.sin(Math.PI * u);
      c.squash = 1 + 0.06 * Math.sin(Math.PI * u);
      if (u >= 1) {
        c.hideStage = 'run';
        c.hideT = t;
        c.hopTo = 0;
      }
    } else if (c.hideStage === 'run') {
      // flat out for the box
      const takeoff = slot - (slot > c.x ? 26 : -26);
      const d = takeoff - c.x;
      const v = Math.min(2.8 * c.traits.pace, 0.6 + Math.abs(d) * 0.08);
      c.x += clamp(d, -v * dt, v * dt);
      c.dir = d >= 0 ? 1 : -1;
      c.stepping = true;
      c.phase += 0.24 * v * dt;
      c.arch += (0.25 - c.arch) * Math.min(1, 0.1 * dt);
      c.squash += (0.93 - c.squash) * Math.min(1, 0.15 * dt);
      c.hop = 0;
      c.lean = 0;
      if (Math.abs(d) < 3 || Math.abs(c.x - slot) < 28) {
        c.hideStage = 'jump';
        c.hideT = t;
        c.hopFrom = c.x;
        c.hopTo = slot;
      }
    } else if (c.hideStage === 'jump') {
      // up and over the rim
      const u = Math.min(1, e / 420);
      c.stepping = false;
      c.x = c.hopFrom + (c.hopTo - c.hopFrom) * easeInOut(u);
      c.hop = Math.sin(Math.PI * u) * 20;
      c.lean = -12 * Math.cos(Math.PI * u);
      c.arch *= 0.9;
      c.squash = 1.05 - 0.05 * u;
      c.sit = easeInOut(u);
      if (u >= 1) {
        c.hideStage = 'in';
        c.hideT = t;
        c.hop = 0;
        c.lean = 0;
      }
    } else if (c.hideStage === 'in') {
      c.x = slot;
      c.sit = 1;
      c.arch = 0;
      c.hop = 0;
      if (dog.on) c.dir = dog.x > c.x ? 1 : -1;
      // eyes just over the rim; right down when it's close, trembling
      const close = near < 90;
      c.squash += ((close ? 0.64 : 0.84) - c.squash) * Math.min(1, 0.2 * dt);
      c.lean = close ? Math.sin(t / 26) * 1.1 : 0;
      c.pivot = 0;
      // the dog's gone a little while: out it comes, one at a time
      if (dog.gone && t - dog.gone > 700 + c.slot * rand(420, 620)) {
        c.hideStage = 'out';
        c.hideT = t;
        c.hopFrom = c.x;
        c.hopTo = inside(boxX - boxW / 2 - 22 - (cats.length - 1 - c.slot) * 34);
        c.dir = -1;
      }
    } else if (c.hideStage === 'out') {
      // a careful peek, then a hop out
      if (e < 450) {
        c.squash += (0.94 - c.squash) * 0.15;
        c.look = -6;
        return;
      }
      const u = Math.min(1, (e - 450) / 440);
      c.look = null;
      c.x = c.hopFrom + (c.hopTo - c.hopFrom) * easeInOut(u);
      c.hop = Math.sin(Math.PI * u) * 18;
      c.sit = 1 - easeInOut(Math.min(1, u * 1.6));
      c.squash = 1 + 0.04 * Math.sin(Math.PI * u);
      c.lean = -9 * Math.cos(Math.PI * u);
      if (u >= 1) {
        c.hop = 0;
        c.state = 'stand';
        c.until = t + rand(900, 1800);
      }
    }
  }

  /* ---------------- poses easing back to normal ---------------- */
  function relax(c: Cat, dt: number) {
    const k = Math.min(1, 0.2 * dt);
    c.squash += (1 - c.squash) * k;
    c.lean -= c.lean * k;
    c.paw -= c.paw * k;
    c.paw2 -= c.paw2 * k;
    c.arch -= c.arch * k;
    c.reach -= c.reach * k;
    c.yawn -= c.yawn * Math.min(1, 0.3 * dt);
    if (c.hop && !c.pounce) c.hop -= c.hop * k;
    c.look = null;
    if (c.state !== 'chase') c.stepping = false; // (a chaser's stride carries on: see follow)
    if (Math.abs(c.squash - 1) < 0.002) c.squash = 1;
    for (const f of ['lean', 'paw', 'paw2', 'arch', 'reach', 'yawn', 'hop'] as const) if (Math.abs(c[f]) < 0.004) c[f] = 0;
    if (!c.lean) c.pivot = 0;
  }

  // little marks that fly off and fade (CSS animates them)
  function mark(kind: 'star' | 'swish' | 'hiss' | 'alarm' | 'sniff' | 'dust', x: number, y: number, dirX = 1) {
    const g = el('g', { class: `fx-${kind}`, transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${dirX} 1)` }, fx);
    const d = {
      star: 'M0 -2.6V2.6M-2.6 0H2.6M-1.7 -1.7L1.7 1.7M-1.7 1.7L1.7 -1.7',
      swish: 'M-1 -7q7 1 8 8',
      hiss: 'M-5 0l2.5-3 2.5 3 2.5-3 2.5 3',
      alarm: 'M0 -7.5L0 -1.8M0 1.4v.1',
      sniff: 'M0 0q1.6-1.6 3.2 0',
      dust: 'M-3 0q-1.6-2.4-4.4-2.2 M3 0q1.6-2.4 4.4-2.2 M0 -.4v-2.6',
    }[kind];
    const path = el('path', { d }, g);
    if (kind === 'star') {
      const a = rand(-2.6, -0.5);
      path.style.setProperty('--dx', `${(Math.cos(a) * rand(10, 18)).toFixed(1)}px`);
      path.style.setProperty('--dy', `${(Math.sin(a) * rand(10, 18)).toFixed(1)}px`);
    }
    setTimeout(() => g.remove(), 900);
  }

  /* ---------------- a scuffle: now and then one cat picks a (friendly) fight ----------------
     It stalks over, low; they square up, backs arched and tails puffed; trade a few swats; then
     it all becomes a rolling cloud of fur, paws and stars; they spring apart, and one sits down
     to wash as if nothing happened. */
  interface Scuffle {
    a: Cat; // who started it
    b: Cat;
    stage: 'stalk' | 'face' | 'swat' | 'tumble' | 'apart';
    ts: number; // when this stage began
    meet: number;
    side: 1 | -1; // which side of the meeting point a comes from
    cloud: SVGGElement | null;
    from: [number, number];
    nextStar: number;
    swats: number;
    faceFor: number; // ms squaring up
    swatEnds: number[]; // when each swat ends, ms into the swatting
    rolls: boolean; // ends in the cloud (or just a swat or two and a hop back)
    tumbleFor: number;
    washer: Cat; // who sits to wash after
    leaving?: boolean; // winding down because you scrolled
  }
  let scuffle: Scuffle | null = null;
  let nextScuffle = now() + rand(14000, 24000);
  const free = (c: Cat) => ['sit', 'stand', 'groom', 'walk', 'sleep'].includes(c.state) && !c.pounce;
  function startScuffle(t: number) {
    nextScuffle = t + rand(8000, 14000); // if not now, try again in a while
    if (W < 220 || cats.some((c) => c.state === 'chase')) return;
    const awake = cats.filter((c) => free(c) && c.state !== 'sleep');
    if (!awake.length) return;
    const a = pick(awake);
    const b = cats.filter((c) => c !== a && free(c)).sort((p, q) => Math.abs(p.x - a.x) - Math.abs(q.x - a.x))[0];
    if (!b) return;
    const side: 1 | -1 = a.x < b.x ? -1 : 1;
    const meet = clamp(b.x + side * 6, EDGE + 60, W - EDGE - 60);
    for (const c of [a, b]) {
      c.state = 'play';
      c.until = Infinity;
      c.pounce = null;
      c.look = null;
    }
    // its own rhythm: 2–5 swats, each a little quicker or slower, and not always a roll in the dust
    const n = 2 + Math.floor(Math.random() * 4);
    let at = 0;
    const swatEnds = Array.from({ length: n }, () => (at += rand(220, 320)));
    scuffle = {
      a, b, stage: 'stalk', ts: t, meet, side, cloud: null, from: [a.x, b.x], nextStar: 0, swats: 0,
      faceFor: rand(750, 1350), swatEnds, rolls: n > 2 && Math.random() < 0.8, tumbleFor: rand(1300, 2100),
      washer: Math.random() < 0.6 ? a : b,
    };
  }
  function endScuffle(t: number, interrupted: boolean) {
    const sc = scuffle!;
    scuffle = null;
    nextScuffle = t + rand(30000, 60000);
    popCloud(sc);
    for (const c of [sc.a, sc.b]) {
      c.hidden = false;
      c.stepping = false;
      if (c.state === 'play') {
        c.state = 'stand';
        c.until = t + (interrupted ? 600 : rand(900, 1600));
      }
    }
  }
  function popCloud(sc: Scuffle) {
    const g = sc.cloud;
    if (!g) return;
    sc.cloud = null;
    g.classList.add('is-out');
    setTimeout(() => g.remove(), 320);
  }
  function makeCloud(x: number) {
    const g = el('g', { class: 'scuffle' }, actors);
    const inner = el('g', { class: 'scuffle-in' }, g);
    // legs, tails and a stray ear poking out, spinning round behind the puffs
    const limbs = el('g', { class: 'scuffle-limbs' }, inner);
    for (const [a, len, cls] of [[0, 19, 'leg'], [70, 17, 'leg'], [150, 20, 'tail'], [215, 18, 'leg'], [290, 17, 'leg']] as const) {
      const r = (a * Math.PI) / 180;
      const x2 = Math.cos(r) * len, y2 = Math.sin(r) * len;
      if (cls === 'tail')
        el('path', { d: `M0 0Q${(x2 * 0.6 - y2 * 0.3).toFixed(1)} ${(y2 * 0.6 + x2 * 0.3).toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`, class: 'ln tail' }, limbs);
      else el('line', { x1: 0, y1: 0, x2: x2.toFixed(1), y2: y2.toFixed(1), class: `ln leg ${a === 70 ? 'dark' : ''}` }, limbs);
    }
    const puffs = el('g', {}, inner);
    for (const [px, py, r, dark] of [[-8, -2, 8, 0], [7, -3, 8.5, 0], [0, -9, 8, 0], [-2, 4, 7, 1], [9, 5, 6, 0], [-10, 6, 5.5, 0]] as const)
      el('circle', { cx: px, cy: py, r, class: `ln fill puff ${dark ? 'dark' : ''}` }, puffs);
    // motion scribbles on top
    el('path', { d: 'M-7 -4q3-4 7-1 M2 3q3 2 6-1 M-4 2q-2 2 0 4', class: 'ln faint scribble' }, inner);
    g.setAttribute('transform', `translate(${x} ${GROUND() - 12})`);
    return g;
  }
  function scuffleFrame(t: number, dt: number, going: boolean) {
    const sc = scuffle!;
    const { a, b, meet, side } = sc;
    // petted, or sent after the reel: it's off
    if (a.state !== 'play' || b.state !== 'play') return endScuffle(t, true);
    const e = t - sc.ts;
    // you're scrolling: it winds down (a cloud pops and they spring apart; squaring up just ends)
    if (going && !sc.leaving) {
      sc.leaving = true;
      if (sc.stage === 'tumble') sc.tumbleFor = Math.min(sc.tumbleFor, e);
      else if (sc.stage !== 'apart') return endScuffle(t, true);
    }
    const spotA = meet + side * 26; // face to face, a paw's reach apart
    const spotB = meet - side * 26;
    const next = (stage: Scuffle['stage']) => {
      sc.stage = stage;
      sc.ts = t;
      sc.from = [a.x, b.x];
    };
    if (sc.stage === 'stalk') {
      // a creeps in low, then dashes the last bit; b wakes (if it was napping) and turns to face it
      b.sit += (0 - b.sit) * Math.min(1, 0.1 * dt);
      const d = spotA - a.x;
      const speed = Math.min(1.9 * a.traits.pace, 0.35 + Math.abs(d) * 0.045);
      a.x += clamp(d, -speed * dt, speed * dt);
      a.dir = d > 0 ? 1 : d < 0 ? -1 : a.dir;
      a.stepping = Math.abs(d) > 1;
      a.phase += 0.22 * speed * dt;
      a.squash += (0.9 - a.squash) * Math.min(1, 0.12 * dt); // low, stalking
      const db = spotB - b.x;
      if (Math.abs(a.x - b.x) < 80) {
        b.dir = a.x > b.x ? 1 : -1;
        b.x += clamp(db, -0.5 * dt, 0.5 * dt);
        b.stepping = Math.abs(db) > 1;
        b.phase += 0.12 * dt;
      }
      if ((Math.abs(d) < 1.5 && Math.abs(db) < 1.5) || e > 4500) {
        a.dir = b.x > a.x ? 1 : -1;
        b.dir = (-a.dir) as 1 | -1;
        a.stepping = b.stepping = false;
        next('face');
        if (Math.random() < 0.75) mark('hiss', meet + rand(-6, 6), GROUND() - rand(39, 45));
      }
    } else if (sc.stage === 'face') {
      // squaring up: arched, puffed, bouncing on their toes, leaning back
      const k = easeOut(Math.min(1, e / 280));
      for (const [i, c] of [a, b].entries()) {
        c.arch = k;
        c.squash = 1 + 0.04 * k;
        c.lean = -3 * k;
        c.hop = Math.abs(Math.sin((e * c.traits.pace) / 140 + i * 1.6 + c.traits.tailPhase)) * 1.6 * k;
        c.look = 4;
      }
      if (e > sc.faceFor) next('swat');
    } else if (sc.stage === 'swat') {
      // quick swats, taking turns, each its own length
      const ends = sc.swatEnds;
      let i = ends.findIndex((end) => e < end);
      if (i < 0) i = ends.length - 1;
      const begin = i ? ends[i - 1] : 0;
      const u = Math.min(1, (e - begin) / (ends[i] - begin));
      const [on, off] = i % 2 ? [b, a] : [a, b];
      const home = (c: Cat) => (c === a ? spotA : spotB);
      const k = Math.sin(Math.PI * u);
      on.paw = k;
      on.lean = 7 * k;
      on.pivot = 0;
      on.hop = 0;
      on.x = home(on) + on.dir * 7 * k; // lunges in with it
      on.arch = 0.6 + 0.4 * (1 - k);
      off.paw = 0;
      off.lean = -5 * k;
      off.hop = 0;
      off.x = home(off) - off.dir * 2 * k;
      off.arch = 1;
      off.look = -6 * k;
      if (sc.swats === i && u > 0.45) {
        sc.swats++;
        mark('swish', on.x + on.dir * 16, GROUND() - 22, on.dir);
      }
      if (e > ends[ends.length - 1]) {
        if (sc.rolls) {
          next('tumble');
          sc.cloud = makeCloud(meet);
        } else {
          // no roll this time: they hop back from each other, still facing off
          a.paw = b.paw = 0;
          next('apart');
        }
      }
    } else if (sc.stage === 'tumble') {
      // they dive in: a quick lunge into the middle, then all you see is the cloud
      if (e < 140) {
        const u = easeInOut(e / 140);
        a.x = sc.from[0] + (meet - sc.from[0]) * u;
        b.x = sc.from[1] + (meet - sc.from[1]) * u;
        a.lean = b.lean = 10 * u;
      } else {
        a.hidden = b.hidden = true;
      }
      const g = sc.cloud!;
      const grow = easeOutBack(Math.min(1, e / 220));
      const cx = meet + Math.sin(e / 190) * 6 + Math.sin(e / 77) * 1.5;
      const cy = GROUND() - 12 - Math.abs(Math.sin(e / 125)) * 3.5;
      g.setAttribute('transform', `translate(${cx.toFixed(1)} ${cy.toFixed(1)}) rotate(${(Math.sin(e / 260) * 9).toFixed(1)}) scale(${grow.toFixed(3)})`);
      const puffs = g.querySelectorAll<SVGCircleElement>('.puff');
      puffs.forEach((p, j) => p.setAttribute('transform', `scale(${(1 + 0.1 * Math.sin(e / 55 + j * 1.9)).toFixed(3)})`));
      g.querySelector('.scuffle-limbs')!.setAttribute('transform', `rotate(${((e * 0.55) % 360).toFixed(1)})`);
      g.querySelector('.scribble')!.setAttribute('transform', `rotate(${((-e * 0.3) % 360).toFixed(1)})`);
      if (t > sc.nextStar) {
        sc.nextStar = t + rand(140, 260);
        mark('star', cx + rand(-10, 10), cy - rand(6, 14));
      }
      if (e > sc.tumbleFor) {
        popCloud(sc);
        // out they pop, springing apart, a facing away from b
        a.hidden = b.hidden = false;
        a.x = meet + side * 8;
        b.x = meet - side * 8;
        a.dir = side;
        b.dir = (-side) as 1 | -1;
        a.arch = b.arch = 0.7;
        a.paw = b.paw = 0;
        a.look = b.look = null;
        next('apart');
      }
    } else if (sc.stage === 'apart') {
      const LEAP = 440;
      const spread = sc.rolls ? [52, 44] : [40, 30];
      for (const [c, to] of [[a, inside(meet + side * spread[0])], [b, inside(meet - side * spread[1])]] as const) {
        const from = c === a ? sc.from[0] : sc.from[1];
        if (e < LEAP) {
          const u = e / LEAP;
          c.x = from + (to - from) * easeOut(u);
          c.hop = Math.sin(Math.PI * u) * (c === a ? 11 : 8) * (sc.rolls ? 1 : 0.7);
          c.lean = -10 * Math.cos(Math.PI * u);
          c.pivot = 0;
          c.squash = 1.06 - 0.06 * u;
          c.arch = 0.7 * (1 - u);
        } else {
          const u = Math.min(1, (e - LEAP) / 260);
          c.x = to;
          c.hop = 0;
          c.lean = 3 * (1 - easeOut(u));
          c.squash = 1 - 0.12 * Math.sin(Math.PI * u);
          c.arch = 0;
        }
      }
      if (e > LEAP + 260) {
        if (sc.leaving) return endScuffle(t, true); // off they go, along with your scroll
        // one washes, unbothered; the other turns round to give it a look
        const w = sc.washer;
        const o = w === a ? b : a;
        o.dir = w.x > o.x ? 1 : -1;
        endScuffle(t, false);
        w.state = 'groom';
        w.until = t + rand(2400, 3800);
        o.until = t + rand(1200, 2600);
      }
    }
  }

  /* ---------------- a moth: drifts by now and then; a cat watches it, and swats ---------------- */
  const moth = {
    g: el('g', { class: 'moth' }, fx),
    on: false,
    x: 0,
    y: 0,
    vx: 0,
    base: 0,
    t0: 0,
    dodge: 0,
    wob: [430, 160, 7, 2.4, 1300, 0] as number[], // its flutter: periods, sizes, a drift in speed
    watcher: null as Cat | null,
    next: now() + rand(20000, 35000),
  };
  {
    const wings = el('g', { class: 'moth-wings' }, moth.g);
    el('path', { d: 'M0 0C-4 -2 -5 -6 -2 -6.5 0 -6.8 1 -3 0 0z', class: 'moth-wing back' }, wings);
    el('path', { d: 'M0 0C-1 -3 1 -7.5 3.5 -6.6 5.5 -5.6 3 -1.6 0 0z', class: 'moth-wing' }, wings);
    el('ellipse', { cx: 0, cy: 0.3, rx: 2.4, ry: 1, class: 'moth-body' }, moth.g);
    moth.g.style.display = 'none';
  }
  function mothFrame(t: number, dt: number, going: boolean) {
    const m = moth;
    if (!m.on) {
      if (going || t < m.next || W < 200 || dog.on) return;
      m.on = true;
      const from = Math.random() < 0.5 ? -1 : 1;
      m.x = from < 0 ? -12 : W + 12;
      m.vx = -from * rand(0.5, 0.75);
      m.base = GROUND() - rand(36, 46);
      m.wob = [rand(360, 520), rand(130, 190), rand(5, 8.5), rand(1.6, 3), rand(1000, 1700), rand(0, 6.3)];
      m.t0 = t;
      m.dodge = 0;
      m.g.style.display = '';
      // the nearest cat with nothing better to do keeps an eye on it
      const idle = cats.filter((c) => ['sit', 'stand', 'groom', 'walk'].includes(c.state));
      m.watcher = idle.sort((p, q) => Math.abs(p.x - W / 2) - Math.abs(q.x - W / 2))[0] ?? null;
      if (m.watcher) {
        m.watcher.state = 'watch';
        m.watcher.until = Infinity;
        m.watcher.pounces = 0;
        m.watcher.actT = 0;
      }
    }
    const e = t - m.t0;
    const [p1, p2, a1, a2, p3, ph] = m.wob;
    m.x += m.vx * (0.75 + 0.35 * Math.sin(e / p3 + ph)) * dt; // dawdles, then hurries on
    m.dodge -= m.dodge * Math.min(1, 0.03 * dt);
    m.y = m.base + Math.sin(e / p1 + ph) * a1 + Math.sin(e / p2) * a2 + m.dodge;
    const flap = 0.25 + 0.75 * Math.abs(Math.sin(e / 38));
    m.g.setAttribute('transform', `translate(${m.x.toFixed(1)} ${m.y.toFixed(1)}) scale(${m.vx > 0 ? 1 : -1} 1)`);
    m.g.firstElementChild!.setAttribute('transform', `scale(1 ${flap.toFixed(3)})`);
    if (m.watcher && m.watcher.state !== 'watch') m.watcher = null; // petted, or off after the reel
    if (m.x < -20 || m.x > W + 20) {
      m.on = false;
      m.g.style.display = 'none';
      m.next = t + rand(30000, 55000);
      const c = m.watcher;
      m.watcher = null;
      if (c) {
        c.state = 'sit';
        c.until = t + rand(2000, 3500);
      }
    }
  }
  function watchFrame(c: Cat, t: number) {
    const m = moth;
    if (!m.on) {
      c.state = 'sit';
      c.until = t + 2000;
      return;
    }
    c.dir = m.x > c.x ? 1 : -1;
    const near = Math.abs(m.x - c.x);
    // head follows it
    const headY = GROUND() - 24 - c.hop;
    const ang = (Math.atan2(m.y - headY, Math.max(4, near)) * 180) / Math.PI;
    c.look = clamp(ang, -38, 12);
    const SW = 480;
    if (c.actT && t - c.actT < SW) {
      // the swat: up on the hind legs, paw out
      const u = (t - c.actT) / SW;
      const k = Math.sin(Math.PI * u);
      c.hop = k * 9;
      c.paw = Math.min(1, k * 1.4);
      c.lean = -14 * k;
      c.pivot = -9;
      c.squash = 1 + 0.06 * k;
      c.sit += (0 - c.sit) * 0.3;
      if (u > 0.3 && m.dodge > -6) m.dodge = -16; // just out of reach, it flutters up
      return;
    }
    c.actT = 0;
    c.paw -= c.paw * 0.2;
    c.hop -= c.hop * 0.2;
    c.lean -= c.lean * 0.2;
    // crouched and ready while it comes close; otherwise sitting, watching
    const close = near < 70;
    c.sit += ((close ? 0 : 1) - c.sit) * 0.08;
    c.squash += ((close ? 0.92 : 1) - c.squash) * 0.1;
    if (near < 14 && c.pounces < 2 && m.y > GROUND() - 52) {
      c.pounces++;
      c.actT = t;
    }
  }

  /* ---------------- the loop ---------------- */
  let railX = 0;
  let lastRailX: number | null = null;
  rail.addEventListener('rail:move', (e) => {
    railX = (e as CustomEvent<number>).detail;
  });

  let last = 0;
  let running = false;
  let floorV = 0; // how fast the floor is going by, px/frame (smoothed)
  let floorSlow = 0; // the same, smoothed more (for legs and facing)
  let floorDir: 1 | -1 = 1;
  let going = false; // you're scrolling the Contents
  let lastGoing = -Infinity;
  let tapeShow = 0;
  function frame(raf: number) {
    if (!running) return;
    const t = raf - pausedFor;
    const dt = Math.min(50, t - (last || t)) / 16.67; // in 60 fps frames
    last = t;

    // the floor drifts at half the speed of the cards
    const dx = lastRailX == null ? 0 : (railX - lastRailX) * 0.5;
    lastRailX = railX;
    drift += dx;
    floorV += (dx / Math.max(dt, 0.2) - floorV) * 0.25;
    // Scroll events reach a phone unevenly, so the floor's speed jitters: "you're scrolling"
    // needs a clear start and a short calm to end, and the way the cats face only changes on a
    // clear change of direction. (Otherwise they flick between walking and standing, left and right.)
    floorSlow += (floorV - floorSlow) * Math.min(1, 0.1 * dt);
    if (Math.abs(floorV) > (going ? 0.12 : 0.35)) lastGoing = t;
    const wasGoing = going;
    going = t - lastGoing < 220;
    if (floorSlow > 0.25) floorDir = 1;
    else if (floorSlow < -0.25) floorDir = -1;
    if (going && !wasGoing) for (const c of cats) c.joinAt = t + rand(60, 340); // each notices in its own time
    dogFrame(t, dt, going);
    if (scuffle) scuffleFrame(t, dt, going);
    else if (!going && !dog.on && t > nextScuffle) startScuffle(t);
    if (!going && !scuffle && !dog.on && t > nextPlay) startPlay(t);
    mothFrame(t, dt, going);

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
    if (ball.x < BALL_EDGE) {
      ball.x = BALL_EDGE;
      ball.vx = Math.abs(ball.vx) * 0.6;
    } else if (ball.x > W - BALL_EDGE) {
      ball.x = W - BALL_EDGE;
      ball.vx = -Math.abs(ball.vx) * 0.6;
    }
    ball.g.setAttribute('transform', `translate(${ball.x.toFixed(1)} ${(GROUND() - 4.6 + ball.y).toFixed(1)}) rotate(${ball.spin.toFixed(0)})`);
    {
      const sp = Math.abs(ball.vx);
      const show = clamp((sp - 0.7) / 1.6, 0, 0.9);
      tapeShow += (show - tapeShow) * Math.min(1, 0.15 * dt);
      if (tapeShow > 0.01) {
        const back = ball.vx > 0 ? -1 : 1;
        const len = 6 + Math.min(24, sp * 6) * tapeShow;
        const bx = ball.x;
        const by = GROUND() - 1 + ball.y;
        const g = GROUND() - 0.7;
        const flutter = Math.sin(t / 55) * (ball.y < -1 ? 1.4 : 0.4);
        trail.setAttribute(
          'd',
          `M${bx.toFixed(1)} ${by.toFixed(1)}Q${(bx + back * len * 0.45).toFixed(1)} ${(g - 1.5 + ball.y * 0.4 + flutter).toFixed(1)} ${(bx + back * len).toFixed(1)} ${(g + flutter * 0.3).toFixed(1)}`,
        );
      }
      trail.style.opacity = tapeShow.toFixed(3);
    }

    // whoever's nearest and awake goes after a rolling reel
    if (Math.abs(ball.vx) > 1.2 && !cats.some((c) => c.state === 'chase')) {
      const awake = cats.filter((c) => !['sleep', 'love', 'play', 'hide'].includes(c.state));
      const near = awake.sort((a, b) => Math.abs(a.x - ball.x) - Math.abs(b.x - ball.x))[0];
      if (near) {
        near.state = 'chase';
        near.pounces = 0;
        near.until = t + 9000;
      }
    }

    for (const c of cats) {
      // ease between standing and sitting
      const wantSit = c.state === 'sit' || c.state === 'groom' || c.state === 'love' || (c.state === 'sleep' && !c.wakeT) ? 1 : 0;
      if (c.state !== 'watch' && c.state !== 'hide' && c.reel?.kind !== 'pat') c.sit += (wantSit - c.sit) * Math.min(1, 0.12 * dt); // these set their own
      if (c.pounce && c.state !== 'chase') {
        // interrupted (petted mid-pounce): back on its feet
        c.pounce = null;
        c.hop = 0;
      }
      if (c.reel && c.state !== 'chase') {
        // petted mid-play
        c.reel = null;
        c.pawAng = c.paw2Ang = null;
      }
      // you've started scrolling: the game's dropped (a pounce in mid-air still lands)
      if (going && c.reel && t >= c.joinAt) endReel(c, t, 'chase');
      if (!c.pounce && !c.reel && !['play', 'stretch', 'watch', 'hide'].includes(c.state)) relax(c, dt);

      if (c.state === 'hide') {
        hideFrame(c, t, dt);
      } else if (c.state === 'play') {
        // the scuffle moves it (see scuffleFrame)
      } else if (c.state === 'sleep') {
        // asleep, it rides the floor along; getting up, it finds its feet and stops being carried
        c.x -= dx * (c.wakeT ? 1 - easeInOut(clamp((t - c.wakeT) / (UNCURL + GET_UP), 0, 1)) : 1);
        // Carried along a little way (or to a wall), it wakes, uncurls, gets up and walks along
        // with you. (A short nudge of a scroll doesn't wake it.)
        if (!c.wakeT) {
          c.rode = going ? c.rode + Math.abs(dx) : 0;
          if (c.rode > WAKE_AFTER || c.x !== inside(c.x)) {
            c.wakeT = t;
            c.until = Infinity;
            heart(c.x + c.dir * 8, GROUND() - 34, true);
          }
        } else if (t - c.wakeT > UNCURL + GET_UP) {
          c.wakeT = 0;
          c.state = 'stand';
          c.joinAt = t; // and off it goes, if you're still scrolling
          c.until = t + rand(800, 1600);
        }
        c.x = inside(c.x);
        if (t > c.zAt && !c.wakeT) {
          c.zAt = t + rand(1500, 2300);
          if (!document.hidden && t - c.sleepT > CURL_AT + CURL_FADE + 600) {
            const n = c.zN++ % 3;
            heart(c.x + c.dir * (14 + n * 2.5), GROUND() - 22 - n * 2, true, 6.5 + n * 2);
          }
        }
      } else if (going && !c.pounce && !c.reel && t >= c.joinAt) {
        // you're moving through the Contents: whatever it was doing, it gets up and trots
        // along with you (a pounce or a game already under way finishes first)
        if (c.state !== 'walk') c.stepping = false;
        c.state = 'walk';
        c.look = null;
        c.tx = c.x;
        c.until = t + 1200;
        c.dir = floorDir;
        c.phase += Math.min(0.5, 0.12 + Math.abs(floorSlow) * 0.06) * dt;
      } else if (c.state === 'stretch') {
        const e = t - c.actT;
        const hold = 650 + c.stretchHold;
        const k = e < 650 ? easeInOut(e / 650) : e < hold ? 1 : 1 - easeInOut(Math.min(1, (e - hold) / 650));
        c.pivot = 9; // about the front paws: the haunches go up
        c.reach = k;
        c.lean = 12 * k;
        c.squash = 1 - 0.05 * k;
        const yawnFor = c.stretchHold + 100;
        c.yawn = c.yawns && e > 600 && e < 600 + yawnFor ? Math.sin((Math.PI * (e - 600)) / yawnFor) ** 2 : 0;
      } else if (c.state === 'watch') {
        watchFrame(c, t);
      } else if (c.state === 'walk') {
        const d = c.tx - c.x;
        if (Math.abs(d) < 1.5) {
          c.state = 'stand';
          c.until = t + rand(800, 2000);
        } else {
          c.dir = d > 0 ? 1 : -1;
          const speed = Math.min(c.walkV, 0.12 + Math.abs(d) * 0.035); // slows into its stop
          c.x += clamp(d, -speed * dt, speed * dt);
          c.phase += 0.27 * speed * dt;
        }
      } else if (c.state === 'chase' && c.reel) {
        reelFrame(c, t, dt);
      } else if (c.state === 'chase' && c.pounce) {
        const p = c.pounce;
        const e = t - p.t0;
        const CROUCH = p.crouch;
        const LEAP = p.leap;
        const k = Math.min(1, 0.3 * dt);
        // whatever it was doing with its paws (a pat, a scoop) settles as it gathers itself
        c.paw -= c.paw * k;
        c.paw2 -= c.paw2 * k;
        c.sit -= c.sit * Math.min(1, 0.35 * dt);
        if (e < CROUCH) {
          // eyes on the reel, low, a wiggle of the haunches
          const u = e / CROUCH;
          c.squash = 1 - 0.15 * easeOut(u);
          c.lean = Math.sin(e / p.wiggle) * 2.2 * u;
          c.pivot = 0;
          c.hop -= c.hop * k;
          c.look = lookAtReel(c) * 0.7;
          p.to = ahead(c, p.from, ball.x - c.dir * 7); // still aiming as it settles
        } else if (e < CROUCH + LEAP) {
          const u = (e - CROUCH) / LEAP;
          // leads a rolling reel a little, early in the leap
          if (u < 0.5 && p.bat) p.to += (ahead(c, p.from, ball.x - c.dir * 7) - p.to) * Math.min(1, 0.12 * dt);
          if (c.look) c.look -= c.look * k;
          c.hop = Math.sin(Math.PI * u) * p.height;
          c.x = p.from + (p.to - p.from) * easeInOut(u);
          // springs out of the crouch into a stretch, then gathers for the landing
          c.squash = u < 0.25 ? 0.85 + (1.1 - 0.85) * easeOut(u / 0.25) : 1.1 - 0.12 * ((u - 0.25) / 0.75);
          c.lean = -11 * Math.cos(Math.PI * u); // nose up on the way up, down on the way down
          if (!p.batted && u >= 0.55) {
            p.batted = true;
            // it connects only if the reel is still within a paw's reach
            if (p.bat && Math.abs(ball.x - c.x) < 20) kick(p.bat, -2.2);
          }
        } else if (e < CROUCH + LEAP + LAND) {
          const u = (e - CROUCH - LEAP) / LAND;
          if (c.hop) mark('dust', c.x + c.dir * 8, GROUND()); // a little puff where it lands
          c.hop = 0;
          c.look = null;
          c.x = p.to;
          // landing on it: it stays put under its paws
          if (p.pin && Math.abs(ball.x - (c.x + c.dir * 8)) < 18) {
            ball.vx *= 0.5;
            if (Math.abs(ball.vx) < 0.1) ball.vx = 0;
          }
          c.squash = 1 - 0.13 * Math.sin(Math.PI * u) * (1 - 0.4 * u); // a soft landing
          c.lean = 4 * (1 - easeOut(u));
        } else {
          c.pounce = null;
          c.squash = 1;
          c.lean = 0;
          if (p.pin) c.restUntil = t + rand(400, 1200); // caught it: a moment's thought, then the next go
          else if (!p.bat) {
            c.state = 'sit';
            c.until = t + rand(2500, 4000);
          } else c.restUntil = t + rand(150, 900);
        }
      } else if (c.state === 'chase') {
        faceReel(c);
        const d = inside(ball.x - c.dir * 12) - c.x;
        follow(c, d, 6, 1.5);
        if (c.stepping) {
          // runs flat out, easing off as it closes in (no dead stop before the pounce)
          const top = Math.abs(ball.vx) < 0.05 ? 0.95 : 2.1; // a reel lying still is strolled over to
          const speed = Math.min(top * c.traits.pace, 0.3 + Math.abs(d) * 0.07);
          c.x += clamp(d, -speed * dt, speed * dt);
          c.phase += 0.2 * speed * dt;
        }
        const gap = Math.abs(ball.x - c.x);
        const still = Math.abs(ball.vx) < 0.5 && ball.y > -2;
        const coming = Math.sign(ball.vx) === -c.dir && Math.abs(ball.vx) > 0.3; // rolling at it
        if (t < c.restUntil) {
          // a pause: low, watching it, the tip of its tail going
          if (gap < 40) {
            c.look = lookAtReel(c);
            c.squash += (0.94 - c.squash) * Math.min(1, 0.15 * dt);
          }
          // ...unless it comes rolling right at it
          if (coming && gap < 22 + Math.abs(ball.vx) * 10 && ball.y > -6) swatAt(c, t, true);
        } else if (still && gap < 26) {
          // there: now and then it sizes it up a moment first; then a game with it
          if (!c.sizedUp && Math.random() < 0.45) {
            c.sizedUp = true;
            c.restUntil = t + rand(350, 1400);
          } else startReelMove(c, t);
        } else if (!still && ball.y > -6) {
          if (coming && gap < 22 + Math.abs(ball.vx) * 10) swatAt(c, t, true); // rolling at it: a paw down to stop it
          else if (!coming && gap < 34 && Math.abs(ball.vx) < 2.6) {
            // rolling away: it pounces now and then; otherwise it trots after it, or gives it a swat
            const r = Math.random();
            if (r < 0.4) {
              c.pounces++;
              pounceAt(c, t, c.dir * rand(2.5, 4));
            } else if (r < 0.6 && Math.abs(ball.vx) < 1.4) {
              c.pounces++;
              swatAt(c, t, false);
            } else c.restUntil = t + rand(400, 900); // not this time: it keeps after it
          }
        }
      }
      if (!going) crowded(c, t, dt);
      if (c.state !== 'play' && c.state !== 'hide') c.x = inside(c.x);
      if (c.state === 'walk') c.tx = inside(c.tx);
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
    // a narrower screen than before: bring everyone back inside the walls
    for (const c of cats) {
      c.x = inside(c.x);
      c.tx = inside(c.tx);
    }
    ball.x = clamp(ball.x, BALL_EDGE, Math.max(BALL_EDGE, W - BALL_EDGE));
    drawBox();
    placeFloor();
    const t = now();
    for (const c of cats) draw(c, t);
    ball.g.setAttribute('transform', `translate(${ball.x} ${GROUND() - 4.6})`);
  }
  size();
  addEventListener('resize', size);

  // dev only: set the cats' moves off on demand (stripped from the built site)
  if (import.meta.env.DEV) {
    (window as unknown as Record<string, unknown>).__cats = {
      scuffle: () => ((nextScuffle = 0), (scuffle = null)),
      moth: () => (moth.next = 0),
      stretch: (i = 0) => {
        const c = cats[i];
        Object.assign(c, { state: 'stretch', actT: now(), until: now() + 2500 });
      },
      cats: () => cats.map((c) => c.state),
      reel: (move: ReelMove, bops?: number) => {
        forced = move;
        forcedBops = bops ?? null;
        const c = cats.filter((k) => k.state !== 'sleep').sort((p, q) => Math.abs(p.x - ball.x) - Math.abs(q.x - ball.x))[0];
        if (c) Object.assign(c, { state: 'chase', pounces: 0, until: now() + 9000, pounce: null, reel: null });
      },
      ball: () => ({ x: ball.x, y: ball.y, vx: ball.vx }),
      ballTo: (x: number) => Object.assign(ball, { x, vx: 0, vy: 0, y: 0 }),
      dog: () => (dog.next = 0),
      sleep: (i = 0, dream?: Cat['dream']) => Object.assign(cats[i], { state: 'sleep', sleepT: now(), wakeT: 0, rode: 0, dreamAt: dream ? now() + 1200 : 0, dream: dream ?? 'ear', until: now() + 60000 }),
      wake: (i = 0) => Object.assign(cats[i], { until: 0 }),
      bunch: (x = W / 2) => cats.forEach((c, i) => Object.assign(c, { x: x + i * 14, state: 'sit', sit: 1, until: now() + 15000, crowd: 0 })),
      quiet: () => ((nextScuffle = nextPlay = moth.next = dog.next = now() + 60000), (scuffle = null)),
      xs: () => cats.map((c) => Math.round(c.x)),
      steps: () => cats.map((c) => c.stepping),
      spread: () => cats.forEach((c, i) => Object.assign(c, { x: ((i + 0.5) / cats.length) * W, state: 'sit', until: now() + 8000 })),
    };
  }

  // Only run while the Contents is on screen (and never with reduced motion: they keep still).
  if (!reduceMotion) {
    const start = () => {
      if (running || document.hidden) return;
      running = true;
      pausedFor += performance.now() - stoppedAt;
      stoppedAt = 0;
      last = 0;
      lastRailX = null;
      requestAnimationFrame(frame);
    };
    const stop = () => {
      if (!running) return;
      running = false;
      stoppedAt = performance.now();
    };
    let visible = false;
    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      visible ? start() : stop();
    }).observe(scene);
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : visible && start()));
  }
}
