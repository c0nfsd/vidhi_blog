/*
 * Reading Room boot: runs synchronously before first paint so a reader's saved
 * look (paper, backdrop, font, sizes) is applied without a flash.
 * Exposes window.VidhiReader for the panel UI (src/scripts/reader.ts).
 */
(function () {
  var KEY = 'vidhi:reading';
  var DEFAULTS = {
    backdrop: 'none',
    blur: 6, // px
    dim: 20, // %
    paper: 'ivory',
    frost: 92, // % opacity of the reading column
    font: 'garamond',
    size: 20, // px
    leading: 1.7,
    width: 36, // rem
    hindi: 108, // % size of Devanagari text relative to Latin
    focus: false,
    calm: false, // reduce motion
    meta: true, // show reading time & progress
  };
  var FONTS = {
    garamond: { latin: "'EB Garamond'", deva: "'Noto Serif Devanagari'" },
    cormorant: { latin: "'Cormorant Garamond'", deva: "'Tiro Devanagari Hindi'", scale: 1.08 },
    spectral: { latin: "'Spectral'", deva: "'Noto Serif Devanagari'", href: 'family=Spectral:ital,wght@0,300;0,400;1,300' },
    literata: { latin: "'Literata'", deva: "'Tiro Devanagari Hindi'", href: 'family=Literata:ital,opsz,wght@0,7..72,400;1,7..72,400' },
    sans: { latin: "'Jost'", deva: "'Mukta'", href: 'family=Mukta:wght@400;500', scale: 0.94 },
    typewriter: { latin: "'Courier Prime'", deva: "'Martel'", href: 'family=Courier+Prime:ital@0;1&family=Martel:wght@400', scale: 0.92 },
  };

  function read() {
    try {
      return JSON.parse(localStorage.getItem(KEY) || '{}') || {};
    } catch (e) {
      return {};
    }
  }
  function write(saved) {
    try {
      localStorage.setItem(KEY, JSON.stringify(saved));
    } catch (e) {}
  }

  function loadFont(name) {
    var f = FONTS[name];
    if (!f || !f.href || document.querySelector('link[data-font="' + name + '"]')) return;
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?' + f.href + '&display=swap';
    l.setAttribute('data-font', name);
    document.head.appendChild(l);
  }

  /** Effective settings = defaults ← post's own defaults ← reader's saved choices. */
  function resolve(room, saved) {
    var s = {};
    for (var k in DEFAULTS) s[k] = DEFAULTS[k];
    if (room.dataset.postPaper) s.paper = room.dataset.postPaper;
    if (room.dataset.postBackdrop) s.backdrop = room.dataset.postBackdrop;
    for (var j in saved) if (j in DEFAULTS) s[j] = saved[j];
    return s;
  }

  function apply(room, s) {
    var f = FONTS[s.font] || FONTS.garamond;
    loadFont(s.font);
    room.dataset.paper = s.paper;
    room.dataset.backdrop = s.backdrop;
    room.dataset.font = s.font;
    room.toggleAttribute('data-focus', !!s.focus);
    room.toggleAttribute('data-calm', !!s.calm);
    room.toggleAttribute('data-nometa', !s.meta);
    var st = room.style;
    st.setProperty('--r-font', f.latin + ', ' + f.deva + ', Georgia, serif');
    st.setProperty('--r-deva', f.deva + ', ' + f.latin + ', serif');
    st.setProperty('--r-size', s.size * (f.scale || 1) + 'px');
    st.setProperty('--r-leading', s.leading);
    st.setProperty('--r-width', s.width + 'rem');
    st.setProperty('--r-hindi', s.hindi / 100);
    st.setProperty('--r-blur', s.blur + 'px');
    st.setProperty('--r-dim', s.dim / 100);
    st.setProperty('--r-frost', s.frost + '%');
  }

  // A shared setup arrives as ?look=<base64 json>
  function fromUrl() {
    try {
      var p = new URLSearchParams(location.search).get('look');
      if (!p) return null;
      var obj = JSON.parse(atob(p.replace(/-/g, '+').replace(/_/g, '/')));
      var clean = {};
      for (var k in obj) if (k in DEFAULTS && typeof obj[k] === typeof DEFAULTS[k]) clean[k] = obj[k];
      return clean;
    } catch (e) {
      return null;
    }
  }

  var room = document.getElementById('room');
  var saved = read();
  var shared = fromUrl();
  if (shared) {
    for (var k in shared) saved[k] = shared[k];
    write(saved);
  }
  if (room) apply(room, resolve(room, saved));

  window.VidhiReader = {
    DEFAULTS: DEFAULTS,
    FONTS: FONTS,
    sharedApplied: !!shared,
    get: function () {
      return resolve(room, read());
    },
    set: function (key, value) {
      var cur = read();
      cur[key] = value;
      write(cur);
      apply(room, resolve(room, cur));
    },
    reset: function () {
      write({});
      apply(room, resolve(room, {}));
    },
    shareUrl: function () {
      var data = btoa(JSON.stringify(read())).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      return location.origin + location.pathname + '?look=' + data;
    },
  };
})();
