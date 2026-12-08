/* ============================================================================
   TURBO HIGHWAY 99  —  MY ARCADE / RACING
   100% original pseudo-3D arcade racer. Vanilla JS, no deps, no assets.
   Logical playfield 360x480, rasterised at 180x240 and upscaled x2.
   ========================================================================= */
(function () {
  'use strict';

  var W = 360, H = 480;          // logical
  var AW = 180, AH = 240;        // art grid (1 art px = 2 logical px)

  /* ------------------------------------------------------------------ utils */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function snap2(v) { return Math.round(v * 0.5) * 2; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function makeRng(seed) {
    var s = (seed >>> 0) || 0x9e3779b9;
    return function () {
      s ^= s << 13; s >>>= 0;
      s ^= s >>> 17;
      s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  }
  function hexToRgb(c) {
    if (c.charAt(0) !== '#') return [255, 0, 255];
    if (c.length === 4) c = '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
    return [parseInt(c.substr(1, 2), 16), parseInt(c.substr(3, 2), 16), parseInt(c.substr(5, 2), 16)];
  }
  function rgbToHex(r, g, b) {
    var f = function (v) { v = clamp(Math.round(v), 0, 255); return (v < 16 ? '0' : '') + v.toString(16); };
    return '#' + f(r) + f(g) + f(b);
  }
  function shadeColor(c, k) {
    var p = hexToRgb(c);
    return rgbToHex(p[0] * k, p[1] * k, p[2] * k);
  }
  function mixColor(a, b, t) {
    var p = hexToRgb(a), q = hexToRgb(b);
    return rgbToHex(lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t));
  }

  /* ------------------------------------------------------- pixel raster grid
     Parts are rasterised into a tiny indexed grid; then an outline pass and a
     bottom-edge shading pass give the layered 16-bit sprite look.            */
  function PixelGrid(w, h) {
    this.w = w; this.h = h;
    this.a = new Array(w * h);
    for (var i = 0; i < w * h; i++) this.a[i] = null;
  }
  PixelGrid.prototype.set = function (x, y, c) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.a[y * this.w + x] = c;
  };
  PixelGrid.prototype.get = function (x, y) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.a[y * this.w + x];
  };
  PixelGrid.prototype.block = function (cx, cy, w, c) {
    var o = (w - 1) >> 1;
    for (var j = 0; j < w; j++) for (var i = 0; i < w; i++) this.set(cx + i - o, cy + j - o, c);
  };
  PixelGrid.prototype.rect = function (x, y, w, h, c) {
    for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) this.set(x + i, y + j, c);
  };
  PixelGrid.prototype.disc = function (cx, cy, r, c) {
    var r2 = r * r;
    for (var y = -r; y <= r; y++) for (var x = -r; x <= r; x++) {
      if (x * x + y * y <= r2) this.set(cx + x, cy + y, c);
    }
  };
  PixelGrid.prototype.line = function (x1, y1, x2, y2, w, c) {
    var dx = x2 - x1, dy = y2 - y1;
    var n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 1.4));
    for (var i = 0; i <= n; i++) this.block(x1 + dx * i / n, y1 + dy * i / n, w, c);
  };
  /* tapered limb: width interpolates along the segment */
  PixelGrid.prototype.taper = function (x1, y1, w1, x2, y2, w2, c) {
    var dx = x2 - x1, dy = y2 - y1;
    var n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 1.4));
    for (var i = 0; i <= n; i++) {
      var t = i / n;
      this.block(x1 + dx * t, y1 + dy * t, Math.max(1, Math.round(lerp(w1, w2, t))), c);
    }
  };
  /* vertical stack of 1px rows: no square caps, right for torsos */
  PixelGrid.prototype.vtaper = function (x1, y1, w1, x2, y2, w2, c) {
    var n = Math.max(1, Math.ceil(Math.abs(y2 - y1) * 2));
    for (var i = 0; i <= n; i++) {
      var t = i / n;
      var w = Math.max(1, Math.round(lerp(w1, w2, t)));
      var cx = Math.round(x1 + (x2 - x1) * t);
      var cy = Math.round(y1 + (y2 - y1) * t);
      this.rect(cx - (w >> 1), cy, w, 1, c);
    }
  };
  PixelGrid.prototype.outlineWith = function (col) {
    var w = this.w, h = this.h, a = this.a, add = [];
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      if (a[y * w + x]) continue;
      var hit = (x > 0 && a[y * w + x - 1]) || (x < w - 1 && a[y * w + x + 1]) ||
                (y > 0 && a[(y - 1) * w + x]) || (y < h - 1 && a[(y + 1) * w + x]);
      if (hit) add.push(y * w + x);
    }
    for (var i = 0; i < add.length; i++) a[add[i]] = col;
  };
  PixelGrid.prototype.shadeBottom = function (k) {
    var w = this.w, h = this.h, a = this.a, set = [];
    for (var y = 0; y < h - 1; y++) for (var x = 0; x < w; x++) {
      var c = a[y * w + x];
      if (!c) continue;
      if (!a[(y + 1) * w + x]) set.push([y * w + x, shadeColor(c, k)]);
    }
    for (var i = 0; i < set.length; i++) a[set[i][0]] = set[i][1];
  };
  PixelGrid.prototype.compose = function (outline, shadeK) {
    if (outline) this.outlineWith(outline);
    if (shadeK) this.shadeBottom(shadeK);
    var w = this.w, h = this.h, a = this.a;
    var cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    var g = cv.getContext('2d');
    for (var y = 0; y < h; y++) {
      var x = 0;
      while (x < w) {
        var c = a[y * w + x];
        if (!c) { x++; continue; }
        var x2 = x + 1;
        while (x2 < w && a[y * w + x2] === c) x2++;
        g.fillStyle = c;
        g.fillRect(x, y, x2 - x, 1);
        x = x2;
      }
    }
    return cv;
  };

  function mirrorCanvas(src) {
    var cv = document.createElement('canvas');
    cv.width = src.width; cv.height = src.height;
    var g = cv.getContext('2d');
    g.translate(src.width, 0); g.scale(-1, 1);
    g.drawImage(src, 0, 0);
    return cv;
  }
  function tintCanvas(src, col) {
    var cv = document.createElement('canvas');
    cv.width = src.width; cv.height = src.height;
    var g = cv.getContext('2d');
    g.drawImage(src, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = col; g.fillRect(0, 0, cv.width, cv.height);
    return cv;
  }

  /* -------------------------------------------------------------- pixel font
     Hand-built 5x7 arcade font (no webfont, no smoothing). 1 font pixel = 2
     logical units.                                                          */
  var FONT = {
    'A': ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
    'B': ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
    'C': ['.####', '#....', '#....', '#....', '#....', '#....', '.####'],
    'D': ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
    'E': ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
    'F': ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
    'G': ['.###.', '#...#', '#....', '#..##', '#...#', '#...#', '.###.'],
    'H': ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
    'I': ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
    'J': ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
    'K': ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
    'L': ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
    'M': ['#...#', '##.##', '#.#.#', '#...#', '#...#', '#...#', '#...#'],
    'N': ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
    'O': ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
    'P': ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
    'Q': ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
    'R': ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
    'S': ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
    'T': ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
    'U': ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
    'V': ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
    'W': ['#...#', '#...#', '#...#', '#...#', '#.#.#', '##.##', '#...#'],
    'X': ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
    'Y': ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
    'Z': ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
    '0': ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
    '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
    '2': ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
    '3': ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
    '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
    '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
    '6': ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'],
    '7': ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
    '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
    '9': ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
    '.': ['.....', '.....', '.....', '.....', '.....', '.....', '..#..'],
    ':': ['.....', '.....', '..#..', '.....', '.....', '..#..', '.....'],
    '!': ['..#..', '..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
    '?': ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'],
    '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
    '/': ['....#', '....#', '...#.', '..#..', '.#...', '#....', '#....'],
    "'": ['..#..', '..#..', '.....', '.....', '.....', '.....', '.....'],
    '%': ['#...#', '#..#.', '...#.', '..#..', '.#...', '.#..#', '#...#'],
    '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
    '*': ['.....', '#.#.#', '.###.', '#####', '.###.', '#.#.#', '.....'],
    '(': ['...#.', '..#..', '.#...', '.#...', '.#...', '..#..', '...#.'],
    ')': ['.#...', '..#..', '...#.', '...#.', '...#.', '..#..', '.#...'],
    ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....']
  };
  var GLYPH_W = 5, GLYPH_H = 7;

  function textWidth(str, unit) { return str.length * (GLYPH_W + 1) * unit; }
  function drawText(g, str, x, y, col, unit, shadow) {
    str = String(str).toUpperCase();
    unit = unit || 2;
    var cx = snap2(x);
    if (shadow) {
      for (var i = 0; i < str.length; i++) {
        var gl = FONT[str.charAt(i)] || FONT['?'];
        for (var r = 0; r < GLYPH_H; r++)
          for (var c = 0; c < GLYPH_W; c++)
            if (gl[r].charAt(c) === '#') g.fillRect(snap2(cx + 1 + c * unit), snap2(y + 1 + r * unit), unit, unit);
        cx += (GLYPH_W + 1) * unit;
      }
      cx = snap2(x);
    }
    g.fillStyle = col;
    for (var i2 = 0; i2 < str.length; i2++) {
      var gl2 = FONT[str.charAt(i2)] || FONT['?'];
      for (var r2 = 0; r2 < GLYPH_H; r2++)
        for (var c2 = 0; c2 < GLYPH_W; c2++)
          if (gl2[r2].charAt(c2) === '#') g.fillRect(snap2(cx + c2 * unit), snap2(y + r2 * unit), unit, unit);
      cx += (GLYPH_W + 1) * unit;
    }
  }
  function drawTextShadow(g, str, x, y, col, unit, shadowCol) {
    var w = textWidth(String(str).toUpperCase(), unit || 2);
    drawText(g, str, x + 2, y + 2, shadowCol || '#120a18', unit);
    drawText(g, str, x, y, col, unit);
    return w;
  }

  /* -------------------------------------------------------------- particles */
  function FX() { this.list = []; }
  FX.prototype.clear = function () { this.list.length = 0; };
  FX.prototype.spark = function (x, y, n, rng, opt) {
    opt = opt || {};
    var cols = opt.colors || ['#fff7c0', '#ffd23f', '#ff7a2f', '#ff3d5a'];
    for (var i = 0; i < n; i++) {
      var a = (opt.angle !== undefined ? opt.angle : -Math.PI / 2) + (rng() - 0.5) * (opt.spread || Math.PI * 1.7);
      var sp = (opt.speed || 3) * (0.35 + rng());
      this.list.push({
        t: 'spark', x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: (opt.life || 22) * (0.6 + rng() * 0.8), max: 30,
        col: cols[(rng() * cols.length) | 0], size: opt.size || 2, grav: 0.22
      });
    }
  };
  FX.prototype.dust = function (x, y, n, rng, dir) {
    for (var i = 0; i < n; i++) {
      this.list.push({
        t: 'dust', x: x + (rng() - 0.5) * 12, y: y, vx: (dir || 0) * (0.6 + rng()) + (rng() - 0.5) * 1.4,
        vy: -0.5 - rng() * 1.1, life: 16 + rng() * 12, max: 28,
        col: rng() < 0.5 ? '#d9c8a8' : '#b39a76', size: 2
      });
    }
  };
  FX.prototype.smoke = function (x, y, n, rng, col) {
    for (var i = 0; i < n; i++) {
      this.list.push({
        t: 'smoke', x: x + (rng() - 0.5) * 10, y: y, vx: (rng() - 0.5) * 1.2, vy: -0.4 - rng() * 0.8,
        life: 20 + rng() * 16, max: 36, col: col || '#6b5a7a', size: 2 + (rng() * 3 | 0) * 2
      });
    }
  };
  FX.prototype.ring = function (x, y, col, r0) {
    this.list.push({ t: 'ring', x: x, y: y, r: r0 || 4, life: 14, max: 14, col: col || '#fff7c0' });
  };
  FX.prototype.update = function () {
    for (var i = this.list.length - 1; i >= 0; i--) {
      var p = this.list[i];
      p.life--;
      if (p.life <= 0) { this.list.splice(i, 1); continue; }
      if (p.t === 'ring') { p.r += 3.2; continue; }
      p.x += p.vx; p.y += p.vy;
      p.vy += p.grav || 0;
      p.vx *= 0.94;
      if (p.t === 'smoke') p.vy *= 0.96;
    }
  };
  FX.prototype.draw = function (g) {
    for (var i = 0; i < this.list.length; i++) {
      var p = this.list[i];
      var k = p.life / p.max;
      g.globalAlpha = k > 0.5 ? 1 : Math.max(0.15, k * 2);
      if (p.t === 'ring') {
        g.strokeStyle = p.col; g.lineWidth = 2;
        g.beginPath(); g.arc(snap2(p.x), snap2(p.y), p.r, 0, Math.PI * 2); g.stroke();
      } else {
        g.fillStyle = p.col;
        var s = p.size;
        g.fillRect(snap2(p.x), snap2(p.y), s, s);
      }
      g.globalAlpha = 1;
    }
  };
  FX.prototype.busy = function () { return this.list.length > 0; };

  /* ======================================================================
     TURBO HIGHWAY 99  —  pseudo-3D arcade racer
     ====================================================================== */

  var HORIZON = 152;
  var K_Y = 190;             // screenY = HORIZON + K_Y / zRel
  var ROAD_K = 76;           // half-width(const) in road units * K
  var VIEW_FAR = 44;
  var TRACK_LEN = 210;       // world units per lap
  var LAPS = 3;
  var CAR_MAX = 27;          // world units / second

  function makeCarSprite(pal) {
    var P = new PixelGrid(30, 20);
    var ink = '#120c18';
    // wheels
    P.rect(1, 12, 5, 8, ink);
    P.rect(24, 12, 5, 8, ink);
    P.rect(2, 13, 3, 5, '#3a3040');
    P.rect(25, 13, 3, 5, '#3a3040');
    // rear wing
    P.rect(6, 6, 18, 2, pal.wing || pal.roof);
    P.rect(7, 7, 2, 4, pal.roof);
    P.rect(21, 7, 2, 4, pal.roof);
    // cabin
    P.rect(6, 2, 18, 6, pal.body);
    P.rect(7, 1, 16, 2, pal.roof);
    // rear glass with a sky reflection
    P.rect(8, 3, 14, 4, pal.glass);
    P.rect(9, 3, 12, 1, shadeColor(pal.glass, 2.1));
    P.rect(10, 5, 5, 1, shadeColor(pal.glass, 1.5));
    // trunk + body
    P.rect(3, 9, 24, 6, pal.body);
    P.rect(4, 9, 22, 1, shadeColor(pal.body, 1.22));
    P.rect(3, 14, 24, 1, shadeColor(pal.body, 0.7));
    // tail lights
    P.rect(4, 10, 7, 3, pal.light);
    P.rect(19, 10, 7, 3, pal.light);
    P.rect(5, 10, 5, 1, '#fff0b0');
    P.rect(20, 10, 5, 1, '#fff0b0');
    // plate
    P.rect(11, 11, 8, 3, pal.plate || '#e8e2c8');
    P.rect(12, 12, 6, 1, '#3a3040');
    // bumper + exhaust
    P.rect(4, 15, 22, 2, pal.bump || '#2a2230');
    P.rect(10, 17, 3, 2, '#5a5060');
    P.rect(17, 17, 3, 2, '#5a5060');
    return P.compose(ink, 0.72);
  }

  var CAR_PALS = [
    { body: '#c8374f', roof: '#8f2438', glass: '#2a3a5e', light: '#e8344a', name: 'RED' },
    { body: '#3f7fd8', roof: '#2a5aa0', glass: '#22304e', light: '#ff8a3a', name: 'BLUE' },
    { body: '#8f5fd8', roof: '#6038a0', glass: '#2a2450', light: '#ffd24a', name: 'VIOLET' },
    { body: '#e8b63a', roof: '#a8822a', glass: '#2a3040', light: '#ffffff', name: 'GOLD' },
    { body: '#38a878', roof: '#25785a', glass: '#1e3040', light: '#ff6a5a', name: 'GREEN' }
  ];
  function makePlayerCarSprite(pal) {
    var P = new PixelGrid(44, 28);
    var ink = '#120c18';
    // wheels
    P.rect(2, 17, 7, 11, ink);
    P.rect(35, 17, 7, 11, ink);
    P.rect(3, 18, 4, 7, '#3a3040');
    P.rect(37, 18, 4, 7, '#3a3040');
    P.rect(3, 19, 4, 2, '#6a6070');
    P.rect(37, 19, 4, 2, '#6a6070');
    // rear wing
    P.rect(9, 8, 26, 3, pal.wing || pal.roof);
    P.rect(10, 10, 3, 6, pal.roof);
    P.rect(31, 10, 3, 6, pal.roof);
    // cabin
    P.rect(9, 3, 26, 8, pal.body);
    P.rect(11, 1, 22, 3, pal.roof);
    // rear glass
    P.rect(12, 4, 20, 5, pal.glass);
    P.rect(13, 4, 18, 1, shadeColor(pal.glass, 2.2));
    P.rect(15, 6, 7, 1, shadeColor(pal.glass, 1.6));
    // trunk + body
    P.rect(4, 12, 36, 9, pal.body);
    P.rect(5, 12, 34, 1, shadeColor(pal.body, 1.25));
    P.rect(4, 19, 36, 2, shadeColor(pal.body, 0.68));
    // tail lights
    P.rect(5, 14, 10, 4, pal.light);
    P.rect(29, 14, 10, 4, pal.light);
    P.rect(6, 14, 8, 1, '#fff0b0');
    P.rect(30, 14, 8, 1, '#fff0b0');
    // plate
    P.rect(16, 15, 12, 4, pal.plate || '#e8e2c8');
    P.rect(18, 16, 8, 2, '#3a3040');
    // bumper + exhausts
    P.rect(5, 21, 34, 3, pal.bump || '#2a2230');
    P.rect(12, 24, 4, 3, '#5a5060');
    P.rect(28, 24, 4, 3, '#5a5060');
    P.rect(6, 22, 6, 1, '#4a4050');
    P.rect(32, 22, 6, 1, '#4a4050');
    return P.compose(ink, 0.72);
  }

  var PLAYER_PAL = { body: '#e04a5e', roof: '#a82a3e', wing: '#2a2230', glass: '#2a3a5e', light: '#ff2a3a', bump: '#2a2230', plate: '#f0ead2' };

  function RacingGame(canvas, bridge) {
    this.canvas = canvas || null;
    this.bridge = bridge || {};
    this.buf = document.createElement('canvas');
    this.buf.width = AW; this.buf.height = AH;
    this.ctx2 = this.buf.getContext('2d');
    this.fx = new FX();
    this.rng = makeRng(7);
    this.frame = 0;
    this.score = 0;
    this.gameOver = false;
    this.destroyed = false;
    this.shake = 0;
    this.shakeX = 0; this.shakeY = 0;
    this.carSprites = {};
    for (var i = 0; i < CAR_PALS.length; i++) this.carSprites[CAR_PALS[i].name] = makeCarSprite(CAR_PALS[i]);
    this.playerSprite = makePlayerCarSprite(PLAYER_PAL);
    this.prevInput = {};
    this.clouds = [];
    var r = makeRng(99);
    for (var c = 0; c < 14; c++) this.clouds.push({ x: r() * 400, y: 20 + r() * 90, w: 30 + r() * 60, h: 6 + r() * 8, a: 0.12 + r() * 0.16 });
    this.start(1);
  }

  RacingGame.prototype.buildTrack = function (seed) {
    var r = makeRng(seed * 7919 + 31);
    this.curve = [];        // curvature per unit distance
    this.center = [];       // road centre offset per unit distance
    var total = TRACK_LEN + VIEW_FAR + 8;
    var z = 0, cur = 0, off = 0;
    var sections = [];
    while (z < total) {
      var len = 12 + r() * 26;
      var type = r();
      var k = 0;
      if (type < 0.34) k = (r() < 0.5 ? -1 : 1) * (0.010 + r() * 0.012);    // corner
      else if (type < 0.44) k = (r() < 0.5 ? -1 : 1) * (0.026 + r() * 0.014); // hairpin
      sections.push({ z: z, len: len, k: k });
      z += len;
    }
    for (var i = 0; i < total; i++) {
      var kAt = 0;
      for (var s = 0; s < sections.length; s++) {
        if (i >= sections[s].z && i < sections[s].z + sections[s].len) { kAt = sections[s].k; break; }
      }
      this.curve[i] = kAt;
      off += kAt;
      this.center[i] = off;
    }
    this.sections = sections;
    // sideline objects
    this.objects = [];
    var zz = 20;
    var idx = 0;
    while (zz < total - 4) {
      var side = r() < 0.5 ? -1 : 1;
      var kind = r() < 0.45 ? 'palm' : (r() < 0.55 ? 'pylon' : (r() < 0.7 ? 'sign' : 'rock'));
      this.objects.push({ z: zz, x: side * (1.25 + r() * 0.5), kind: kind, seed: idx++ });
      zz += 5 + r() * 9;
    }
    // obstacles on the road
    this.hazards = [];
    for (var h = 0; h < 16; h++) {
      this.hazards.push({ z: 30 + h * (total - 40) / 16 + r() * 6, x: (r() * 1.5 - 0.75), kind: r() < 0.55 ? 'cone' : 'barrel', hit: false });
    }
    this.centerAt = function (zz) {
      var i = Math.max(0, Math.floor(zz));
      var f = zz - i;
      var a = this.center[Math.min(this.center.length - 1, i)];
      var b = this.center[Math.min(this.center.length - 1, i + 1)];
      return a + (b - a) * f;
    };
  };

  RacingGame.prototype.start = function (seed) {
    this.seed = (seed === undefined || seed === null) ? ((Math.random() * 1e9) | 0) : (seed | 0);
    this.rng = makeRng(this.seed || 1);
    this.buildTrack(this.seed);
    this.frame = 0; this.score = 0; this.gameOver = false;
    this.dist = 0; this.carX = 0; this.camX = 0;
    this.speed = 8; this.nitro = 100; this.drifting = 0; this.driftScore = 0;
    this.lap = 1; this.lapStart = 0; this.lapTimes = []; this.bestLap = 0;
    this.raceTime = 0; this.overtakes = 0; this.crashes = 0; this.damage = 0;
    this.shake = 0; this.hitstop = 0; this.gameTime = 0;
    this.banner = 'LAP 1'; this.bannerT = 90;
    this.fx.clear();
    this.prevInput = {};
    // rivals
    this.rivals = [];
    for (var i = 0; i < 5; i++) {
      this.rivals.push({
        z: this.dist + 6 + i * 8 + this.rng() * 4,
        x: (this.rng() * 1.6 - 0.8),
        speed: 15 + this.rng() * 7,
        pal: CAR_PALS[i % CAR_PALS.length],
        passed: false
      });
    }
    this.countdown = 110;
  };

  RacingGame.prototype.getDebugState = function () {
    return {
      score: Math.round(this.score),
      lives: Math.max(0, 3 - this.crashes),
      gameOver: this.gameOver,
      frame: this.frame
    };
  };
  RacingGame.prototype.destroy = function () { this.destroyed = true; this.fx.clear(); };

  RacingGame.prototype.sfx = function (n) {
    if (this.bridge && typeof this.bridge.playSfx === 'function') {
      try { this.bridge.playSfx(n); } catch (e) { }
    }
  };
  RacingGame.prototype.buzz = function (ms) {
    if (this.bridge && typeof this.bridge.vibrate === 'function') {
      try { this.bridge.vibrate(ms); } catch (e) { }
    }
  };
  RacingGame.prototype.addScore = function (n) {
    if (!isFinite(n) || n === 0) return;
    if (this.gameOver) return;
    this.score += n;
    if (this.bridge && typeof this.bridge.addScore === 'function') {
      try { this.bridge.addScore(n); } catch (e) { }
    }
  };

  RacingGame.prototype.update = function (dt) {
    if (this.destroyed || this.gameOver) return;
    if (!isFinite(dt) || dt <= 0) dt = 1 / 60;
    if (dt > 0.5) dt /= 1000;
    dt = clamp(dt, 1 / 240, 1 / 30);
    var step = dt * 60;
    this.frame++;
    this.gameTime += dt;
    var inp = {};
    if (this.bridge && typeof this.bridge.getInput === 'function') {
      try { inp = this.bridge.getInput() || {}; } catch (e) { inp = {}; }
    }
    var prev = this.prevInput;
    this.prevInput = inp;

    this.shake *= Math.pow(0.85, step);
    if (this.shake < 0.2) this.shake = 0;
    this.shakeX = Math.sin(this.frame * 11.3) * this.shake;
    this.shakeY = Math.cos(this.frame * 8.7) * this.shake;
    this.fx.update();
    if (this.bannerT > 0) this.bannerT -= step;
    if (this.hitstop > 0) { this.hitstop -= step; return; }

    if (this.countdown > 0) {
      this.countdown -= step;
      if (this.countdown <= 0) { this.banner = 'GO!'; this.bannerT = 40; this.sfx('go'); }
      return;
    }

    this.raceTime += dt;

    // ---- throttle / brake
    var gas = inp.a ? 1 : 0;
    var brake = inp.c ? 1 : 0;
    var target;
    if (this.crashes >= 3) { this.endRace('RETIRED'); return; }
    if (inp.b && this.nitro > 0) {
      this.nitro = Math.max(0, this.nitro - 46 * dt);
      this.boosting = true;
    } else {
      this.boosting = false;
    }
    var base = 0.62 + gas * 0.38;                       // auto-cruise + throttle
    target = CAR_MAX * base * (this.boosting ? 1.24 : 1);
    if (brake) target *= 0.42;
    if (Math.abs(this.carX) > 1.02) target = Math.min(target, 11);
    this.speed += (target - this.speed) * Math.min(1, dt * (this.boosting ? 3.2 : 1.9));
    this.speed = clamp(this.speed, 3, CAR_MAX * 1.35);

    // ---- steering + drift
    var steer = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    var grip = 1;
    this.drifting = Math.max(0, this.drifting - step * 0.06);
    if (steer !== 0 && this.speed > CAR_MAX * 0.62 && !brake) {
      this.drifting = Math.min(1, this.drifting + step * 0.05);
    }
    if (this.drifting > 0.25) {
      grip = 0.55 + this.drifting * 0.75;                // sharper turn while drifting
      this.nitro = Math.min(100, this.nitro + 14 * dt);
      this.driftScore += Math.abs(this.speed) * dt * 1.6;
      if (this.frame % 3 === 0) {
        var px = this.carScreenX(), py = 424;
        this.fx.smoke(px - 18 * (steer > 0 ? 1 : -1), py, 1, this.rng, 'rgba(230,220,235,0.75)');
      }
    }
    var steerRate = 1.55 * (this.speed / CAR_MAX) * (this.drifting > 0.25 ? 1.5 : 1) * grip;
    this.carX += steer * steerRate * dt;
    // centrifugal drift on corners
    var kNow = this.curve[Math.min(this.curve.length - 1, Math.floor(this.dist + 1))] || 0;
    this.carX += kNow * this.speed * dt * 1.15;
    this.carX = clamp(this.carX, -1.7, 1.7);

    // ---- road noise when off-road
    if (Math.abs(this.carX) > 1.02 && this.speed > 6) {
      this.shake = Math.max(this.shake, 2.2);
      if (this.frame % 2 === 0) {
        this.fx.dust(this.carScreenX() + (this.rng() - 0.5) * 40, 432, 1, this.rng, 0);
      }
      this.speed *= 0.992;
    }

    // ---- advance
    this.dist += this.speed * dt;
    this.camX += (this.carX - this.camX) * Math.min(1, dt * 7);
    if (!this.gameOver) this.score += this.speed * dt * 0.7;

    // ---- lap logic
    var doneLap = Math.floor(this.dist / TRACK_LEN) + 1;
    if (doneLap > this.lap) {
      var lt = this.raceTime - this.lapStart;
      this.lapTimes.push(lt);
      if (!this.bestLap || lt < this.bestLap) this.bestLap = lt;
      this.lapStart = this.raceTime;
      this.addScore(400 + Math.max(0, 2400 - lt * 60));
      this.sfx('lap');
      this.lap = doneLap;
      if (this.lap > LAPS) { this.endRace('FINISH'); return; }
      this.banner = 'LAP ' + this.lap; this.bannerT = 70;
    }

    // ---- rivals
    for (var i = 0; i < this.rivals.length; i++) {
      var rv = this.rivals[i];
      rv.z += rv.speed * dt;
      var rel = rv.z - this.dist;
      if (rel < -1.2) {
        if (!rv.passed) {
          rv.passed = true; this.overtakes++;
          this.addScore(120); this.sfx('pass');
          this.fx.spark(180 + rv.x * 40, 300, 6, this.rng, { colors: ['#fff7c0', '#ffd23f'], speed: 2 });
        }
        // recycle ahead
        rv.z = this.dist + VIEW_FAR * 0.7 + this.rng() * 20;
        rv.x = this.rng() * 1.6 - 0.8;
        rv.speed = 14 + this.rng() * 8;
        rv.passed = false;
      }
      // collision with rival
      if (rel > 0.55 && rel < 1.6 && Math.abs(rv.x - this.carX) < 0.2 && !this.invuln) {
        this.crash('rival', rv);
      }
    }
    // ---- hazards
    for (var h = 0; h < this.hazards.length; h++) {
      var hz = this.hazards[h];
      var hrel = hz.z - this.dist;
      if (hrel > 0.55 && hrel < 1.5 && Math.abs(hz.x - this.carX) < 0.15 && !hz.hit && !this.invuln) {
        hz.hit = true;
        this.crash('hazard', hz);
      }
      if (hrel < -2 && this.rng() < 0.0016) { hz.hit = false; hz.z = this.dist + 30 + this.rng() * 40; hz.x = this.rng() * 1.5 - 0.75; }
    }
    if (this.invuln > 0) this.invuln -= dt;

    // drift score tally
    if (this.driftScore > 40) {
      this.addScore(Math.floor(this.driftScore * 0.4));
      this.driftScore = 0;
      this.sfx('drift');
    }
  };

  RacingGame.prototype.carScreenX = function () {
    return 180 + (this.carX - this.camX) * (ROAD_K / 0.72);
  };

  RacingGame.prototype.crash = function (kind, obj) {
    this.crashes++;
    this.speed *= 0.42;
    this.shake = 12;
    this.hitstop = kind === 'rival' ? 8 : 5;
    this.invuln = 0.9;
    this.fx.spark(this.carScreenX(), 400, 18, this.rng, { colors: ['#fff7c0', '#ffd23f', '#ff7a2f', '#ff3d5a'], speed: 4 });
    this.fx.smoke(this.carScreenX(), 410, 8, this.rng, 'rgba(200,190,210,0.8)');
    this.sfx('crash');
    this.buzz(70);
    this.banner = kind === 'rival' ? 'CONTACT!' : 'CRASH!';
    this.bannerT = 34;
    if (obj && obj.pal) { obj.z = this.dist + 40; }
    if (this.crashes >= 3) this.endRace('RETIRED');
  };

  RacingGame.prototype.endRace = function (why) {
    if (this.gameOver) return;
    this.gameOver = true;
    this.banner = why === 'FINISH' ? 'FINISH' : 'RETIRED';
    this.bannerT = 120;
    if (why === 'FINISH') {
      var bonus = Math.max(0, Math.round(3000 - this.raceTime * 12));
      this.addScore(1500 + bonus);
      this.sfx('win');
    } else {
      this.sfx('lose');
    }
    if (this.bridge && typeof this.bridge.onGameOver === 'function') {
      try { this.bridge.onGameOver(Math.round(this.score)); } catch (e) { }
    }
  };

  /* ------------------------------------------------------------------ render */
  RacingGame.prototype.render = function (ctx) {
    if (!ctx) return;
    var g = this.ctx2;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, AW, AH);
    g.save();
    g.scale(0.5, 0.5);
    this.drawWorld(g);
    g.restore();
    // 논리 360x480 -> 실제 캔버스. 비율이 다르면(미리보기 캔버스 등) 왜곡 없이 맞춰 넣는다.
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    var cw = ctx.canvas ? ctx.canvas.width : W;
    var ch = ctx.canvas ? ctx.canvas.height : H;
    var tf = ctx.getTransform ? ctx.getTransform() : null;
    var identity = !tf || (Math.abs(tf.a - 1) < 0.001 && Math.abs(tf.d - 1) < 0.001 && Math.abs(tf.b) < 0.001 && Math.abs(tf.c) < 0.001);
    if (identity && (Math.abs(cw - W) > 1 || Math.abs(ch - H) > 1)) {
      var fit = Math.min(cw / W, ch / H);
      var dw = Math.max(1, Math.round(W * fit)), dh = Math.max(1, Math.round(H * fit));
      ctx.drawImage(this.buf, Math.round((cw - dw) / 2), Math.round((ch - dh) / 2), dw, dh);
    } else {
      ctx.drawImage(this.buf, 0, 0, W, H);
    }
    ctx.restore();
  };

  RacingGame.prototype.drawWorld = function (g) {
    var i, y;
    // ---- sky
    var bands = ['#2a1240', '#3d1550', '#5a1a58', '#822a58', '#ab3d55', '#cc5b4b', '#e58346', '#f2a852'];
    for (i = 0; i < bands.length; i++) {
      g.fillStyle = bands[i];
      g.fillRect(0, snap2(i * 26), W, 26);
    }
    // sun
    g.fillStyle = '#ffd97a';
    for (y = 0; y < 58; y += 4) {
      var half = Math.sqrt(Math.max(0, 30 * 30 - (y - 29) * (y - 29)));
      if (y % 8 < 5) g.fillRect(snap2(180 - half), snap2(96 + y), snap2(half * 2), 4);
    }
    // clouds
    for (i = 0; i < this.clouds.length; i++) {
      var cl = this.clouds[i];
      var cxx = ((cl.x - this.dist * 1.6) % 420 + 420) % 420 - 30;
      g.fillStyle = 'rgba(255,180,150,' + cl.a.toFixed(2) + ')';
      g.fillRect(snap2(cxx), snap2(cl.y), snap2(cl.w), snap2(cl.h));
      g.fillRect(snap2(cxx + 6), snap2(cl.y - 4), snap2(cl.w * 0.7), snap2(cl.h));
    }
    // mountains (parallax with road curvature)
    var par = (this.centerAt(this.dist + 30) - this.centerAt(this.dist)) * 200;
    g.fillStyle = '#2c1a44';
    for (i = 0; i < 12; i++) {
      var mx = ((i * 44 - par * 0.4) % 480 + 480) % 480 - 60;
      var mh = 34 + ((i * 37) % 26);
      g.beginPath();
      g.moveTo(snap2(mx), HORIZON + 6);
      g.lineTo(snap2(mx + 26), HORIZON + 6 - mh);
      g.lineTo(snap2(mx + 54), HORIZON + 6);
      g.closePath();
      g.fill();
    }
    g.fillStyle = '#39245a';
    for (i = 0; i < 10; i++) {
      var mx2 = ((i * 58 - par * 0.75) % 520 + 520) % 520 - 70;
      var mh2 = 20 + ((i * 23) % 18);
      g.beginPath();
      g.moveTo(snap2(mx2), HORIZON + 10);
      g.lineTo(snap2(mx2 + 34), HORIZON + 10 - mh2);
      g.lineTo(snap2(mx2 + 70), HORIZON + 10);
      g.closePath();
      g.fill();
    }
    // horizon haze (cached)
    if (!this._hz) {
      this._hz = g.createLinearGradient(0, HORIZON - 24, 0, HORIZON + 12);
      this._hz.addColorStop(0, 'rgba(255,170,110,0)');
      this._hz.addColorStop(1, 'rgba(255,190,120,0.55)');
    }
    g.fillStyle = this._hz;
    g.fillRect(0, HORIZON - 24, W, 36);

    // ---- road
    this.drawRoad(g);

    // ---- sprites (far to near)
    var list = [];
    for (i = 0; i < this.objects.length; i++) {
      var o = this.objects[i];
      var rel = o.z - this.dist;
      if (rel > 0.6 && rel < VIEW_FAR) list.push({ rel: rel, kind: 'scenery', o: o });
    }
    for (i = 0; i < this.hazards.length; i++) {
      var hzz = this.hazards[i];
      var hr = hzz.z - this.dist;
      if (hr > 0.6 && hr < VIEW_FAR) list.push({ rel: hr, kind: 'hazard', o: hzz });
    }
    for (i = 0; i < this.rivals.length; i++) {
      var rv = this.rivals[i];
      var rr = rv.z - this.dist;
      if (rr > 0.6 && rr < VIEW_FAR) list.push({ rel: rr, kind: 'rival', o: rv });
    }
    list.sort(function (a, b) { return b.rel - a.rel; });
    for (i = 0; i < list.length; i++) {
      var it = list[i];
      var scale = ROAD_K / it.rel;
      var sx = 180 + (this.centerAt(this.dist + it.rel) - this.centerAt(this.dist) + it.o.x - this.camX) * scale;
      var sy = HORIZON + K_Y / it.rel;
      if (it.kind === 'scenery') this.drawScenery(g, it.o, sx, sy, scale, it.rel);
      else if (it.kind === 'hazard') this.drawHazard(g, it.o, sx, sy, scale, it.rel);
      else this.drawRival(g, it.o, sx, sy, scale, it.rel);
    }

    // ---- player car
    this.drawPlayer(g);
    this.fx.draw(g);

    // ---- speed streaks
    if (this.speed > CAR_MAX * 0.8 || this.boosting) {
      g.globalAlpha = this.boosting ? 0.5 : 0.25;
      g.fillStyle = '#fff8e0';
      for (i = 0; i < 9; i++) {
        var ly = ((this.frame * 26 + i * 71) % 460) + 20;
        var lx = (i * 53 + 11) % 340;
        g.fillRect(snap2(lx), snap2(ly), 2, 14);
      }
      g.globalAlpha = 1;
    }

    if (this.shake > 0) { /* handled by translate in drawRoad */ }

    // ---- HUD
    this.drawHUD(g);
  };

  RacingGame.prototype.drawRoad = function (g) {
    var camX = this.camX;
    var stepY = 4;
    var i;
    for (var sy = HORIZON; sy <= 480; sy += stepY) {
      var dy = sy - HORIZON;
      if (dy < 1) dy = 1;
      var zRel = K_Y / dy;
      if (zRel > VIEW_FAR) continue;
      var zAbs = this.dist + zRel;
      var scale = ROAD_K / zRel;
      var roadC = this.centerAt(zAbs) - this.centerAt(this.dist);
      var sx = 180 + (roadC - camX) * scale;
      var halfW = scale;
      var bandIdx = Math.floor(zAbs * 1.6) % 2;
      // grass
      g.fillStyle = bandIdx ? '#1b4632' : '#235b3c';
      g.fillRect(0, snap2(sy), W, stepY + 1);
      // scrolling texture tufts
      if (Math.floor(zAbs * 6) % 2 === 0 && zRel < 22) {
        g.fillStyle = bandIdx ? '#235b3c' : '#1b4632';
        var tuftW = clamp(scale * 0.9, 2, 26);
        g.fillRect(snap2(sx - halfW - 14 - (Math.floor(zAbs * 3) % 5) * tuftW), snap2(sy), snap2(tuftW), 2);
        g.fillRect(snap2(sx + halfW + 8 + (Math.floor(zAbs * 5) % 4) * tuftW), snap2(sy), snap2(tuftW), 2);
      }
      // road shoulders
      g.fillStyle = bandIdx ? '#3a2e46' : '#463850';
      g.fillRect(snap2(sx - halfW - 10), snap2(sy), snap2(halfW * 2 + 20), stepY + 1);
      // asphalt
      g.fillStyle = bandIdx ? '#3a3644' : '#423e4e';
      g.fillRect(snap2(sx - halfW), snap2(sy), snap2(halfW * 2), stepY + 1);
      // guard rail
      if (Math.floor(zAbs * 3) % 3 === 0 && zRel < 26) {
        g.fillStyle = '#8a8496';
        g.fillRect(snap2(sx - halfW - 12), snap2(sy), 2, 2);
        g.fillRect(snap2(sx + halfW + 10), snap2(sy), 2, 2);
        g.fillStyle = '#cfc8d8';
        g.fillRect(snap2(sx - halfW - 13), snap2(sy - 3), 4, 2);
        g.fillRect(snap2(sx + halfW + 9), snap2(sy - 3), 4, 2);
      }
      // rumble strips
      var rumble = Math.floor(zAbs * 4) % 2;
      g.fillStyle = rumble ? '#e8e2d2' : '#c8374f';
      g.fillRect(snap2(sx - halfW), snap2(sy), 6, stepY + 1);
      g.fillRect(snap2(sx + halfW - 6), snap2(sy), 6, stepY + 1);
      // lane dashes
      if (Math.floor(zAbs * 2.2) % 2 === 0) {
        g.fillStyle = '#d8d2c0';
        g.fillRect(snap2(sx - 2), snap2(sy), 4, stepY + 1);
        if (halfW > 40) {
          g.fillRect(snap2(sx - halfW * 0.55), snap2(sy), 2, stepY + 1);
          g.fillRect(snap2(sx + halfW * 0.55), snap2(sy), 2, stepY + 1);
        }
      }
      // near-field shading
      if (zRel < 2.4) {
        g.fillStyle = 'rgba(10,6,18,' + (0.35 * (1 - zRel / 2.4)).toFixed(2) + ')';
        g.fillRect(0, snap2(sy), W, stepY + 1);
      }
    }
  };

  RacingGame.prototype.drawScenery = function (g, o, sx, sy, scale, rel) {
    var s = clamp(scale * 0.085, 0.25, 3.2);
    if (sx < -60 || sx > 420) return;
    if (o.kind === 'palm') {
      g.fillStyle = '#241a30';
      var hgt = 34 * s;
      g.fillRect(snap2(sx - 2 * s), snap2(sy - hgt), snap2(3 * s), snap2(hgt));
      g.fillStyle = '#1f5a3c';
      for (var i = 0; i < 5; i++) {
        var a = -Math.PI / 2 + (i - 2) * 0.55;
        g.beginPath();
        g.moveTo(snap2(sx), snap2(sy - hgt));
        g.lineTo(snap2(sx + Math.cos(a) * 13 * s), snap2(sy - hgt + Math.sin(a) * 9 * s));
        g.lineTo(snap2(sx + Math.cos(a) * 12 * s), snap2(sy - hgt + Math.sin(a) * 9 * s + 3 * s));
        g.closePath();
        g.fill();
      }
    } else if (o.kind === 'pylon') {
      g.fillStyle = '#d8d2c0';
      g.fillRect(snap2(sx - 3 * s), snap2(sy - 22 * s), snap2(6 * s), snap2(22 * s));
      g.fillStyle = '#c8374f';
      g.fillRect(snap2(sx - 3 * s), snap2(sy - 16 * s), snap2(6 * s), snap2(4 * s));
      g.fillRect(snap2(sx - 3 * s), snap2(sy - 6 * s), snap2(6 * s), snap2(4 * s));
    } else if (o.kind === 'sign') {
      var w2 = 26 * s;
      g.fillStyle = '#3a2e46';
      g.fillRect(snap2(sx - 2 * s), snap2(sy - 30 * s), snap2(3 * s), snap2(30 * s));
      g.fillStyle = '#2a1e38';
      g.fillRect(snap2(sx - w2 / 2), snap2(sy - 44 * s), snap2(w2), snap2(16 * s));
      g.fillStyle = '#ffcf6b';
      g.fillRect(snap2(sx - w2 / 2 + 2), snap2(sy - 41 * s), snap2(w2 - 4), snap2(2));
      g.fillRect(snap2(sx - w2 / 2 + 2), snap2(sy - 34 * s), snap2(w2 * 0.6), snap2(2));
    } else {
      g.fillStyle = '#2e2440';
      g.beginPath();
      g.ellipse(snap2(sx), snap2(sy), 9 * s, 6 * s, 0, 0, Math.PI * 2);
      g.fill();
    }
  };

  RacingGame.prototype.drawHazard = function (g, o, sx, sy, scale, rel) {
    var s = clamp(scale * 0.05, 0.3, 2.4);
    if (sx < -40 || sx > 400) return;
    if (o.kind === 'cone') {
      g.fillStyle = '#e8622a';
      g.beginPath();
      g.moveTo(snap2(sx), snap2(sy - 16 * s));
      g.lineTo(snap2(sx + 7 * s), snap2(sy));
      g.lineTo(snap2(sx - 7 * s), snap2(sy));
      g.closePath();
      g.fill();
      g.fillStyle = '#f8f0e0';
      g.fillRect(snap2(sx - 4 * s), snap2(sy - 8 * s), snap2(8 * s), snap2(3 * s));
    } else {
      g.fillStyle = '#8a4a2a';
      g.fillRect(snap2(sx - 8 * s), snap2(sy - 18 * s), snap2(16 * s), snap2(18 * s));
      g.fillStyle = '#c86a3a';
      g.fillRect(snap2(sx - 8 * s), snap2(sy - 18 * s), snap2(16 * s), snap2(3 * s));
      g.fillStyle = '#2a1a12';
      g.fillRect(snap2(sx - 8 * s), snap2(sy - 9 * s), snap2(16 * s), snap2(3 * s));
    }
  };

  RacingGame.prototype.drawRival = function (g, o, sx, sy, scale, rel) {
    var img = this.carSprites[o.pal.name];
    var w = img.width * 2 * clamp(scale * 0.055, 0.2, 1.5);
    var h = img.height * 2 * clamp(scale * 0.055, 0.2, 1.5);
    if (w < 3) return;
    // shadow
    g.globalAlpha = 0.3;
    g.fillStyle = '#0a0610';
    g.beginPath(); g.ellipse(snap2(sx), snap2(sy), snap2(w * 0.5), snap2(h * 0.12), 0, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 1;
    g.drawImage(img, snap2(sx - w / 2), snap2(sy - h), snap2(w), snap2(h));
  };

  RacingGame.prototype.drawPlayer = function (g) {
    var px = this.carScreenX();
    var bob = Math.sin(this.frame * 0.55) * (this.speed / CAR_MAX) * 2;
    var lean = (this.carX - this.camX) * 3;
    var py = 462 + bob;
    // shadow
    g.globalAlpha = 0.4;
    g.fillStyle = '#0a0610';
    g.beginPath(); g.ellipse(snap2(px), snap2(py + 2), 48, 10, 0, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 1;
    // exhaust flame during boost
    if (this.boosting) {
      for (var i = 0; i < 3; i++) {
        var fx2 = px - 14 + i * 14;
        var len = 10 + ((this.frame * 7 + i * 5) % 12);
        g.fillStyle = i === 1 ? '#ffe9a8' : '#ff8a3a';
        g.fillRect(snap2(fx2 - 3), snap2(py - 6), 6, snap2(len));
      }
    }
    // wheels smoke
    var img = this.playerSprite;
    var w = img.width * 2, h = img.height * 2;
    g.save();
    g.translate(snap2(px), snap2(py));
    g.rotate(lean * 0.012);
    g.drawImage(img, -w / 2, -h, w, h);
    g.restore();
    // speed lines near the car
    if (this.speed > CAR_MAX * 0.75) {
      g.globalAlpha = 0.25;
      g.fillStyle = '#fff';
      for (var k = 0; k < 6; k++) {
        var lx = px - 70 + k * 28;
        var ly = py - 20 - ((this.frame * 18 + k * 30) % 60);
        g.fillRect(snap2(lx), snap2(ly), 2, 10);
      }
      g.globalAlpha = 1;
    }
  };

  function fmtTime(t) {
    if (!isFinite(t)) t = 0;
    var m = Math.floor(t / 60);
    var s = Math.floor(t % 60);
    var cs = Math.floor((t * 100) % 100);
    return m + ':' + (s < 10 ? '0' : '') + s + '.' + (cs < 10 ? '0' : '') + cs;
  }

  RacingGame.prototype.drawHUD = function (g) {
    // top bar
    g.fillStyle = 'rgba(12,6,20,0.62)';
    g.fillRect(0, 0, W, 46);
    g.fillStyle = '#ff5a7a';
    g.fillRect(0, 46, W, 2);
    drawText(g, 'LAP ' + Math.min(this.lap, LAPS) + '/' + LAPS, 10, 8, '#fff3d0', 2, true);
    drawText(g, 'TIME ' + fmtTime(this.raceTime), 10, 26, '#b9a6d8', 2, true);
    var best = this.bestLap ? fmtTime(this.bestLap) : '--:--.--';
    drawText(g, 'BEST ' + best, W - 12 - textWidth('BEST ' + best, 2), 8, '#7fe0c0', 2, true);
    drawText(g, 'PASS ' + this.overtakes, W - 12 - textWidth('PASS ' + this.overtakes, 2), 26, '#ffd36b', 2, true);

    // speed
    var kmh = Math.round(this.speed * 9.4);
    var sp = String(kmh);
    drawText(g, sp, 8, 370, '#fff3d0', 4, true);
    drawText(g, 'KM/H', 8, 400, '#8f7bd8', 2, true);
    g.fillStyle = '#0d0814';
    g.fillRect(6, 416, 114, 20);
    g.fillStyle = '#2a1f38';
    g.fillRect(8, 418, 110, 5);
    g.fillStyle = kmh > 220 ? '#ff5a5a' : '#7fe0a0';
    g.fillRect(8, 418, snap2(110 * clamp(kmh / 260, 0, 1)), 5);
    // nitro gauge
    g.fillStyle = '#2a1f38';
    g.fillRect(8, 426, 110, 6);
    var ncol = this.boosting ? '#fff3a0' : (this.nitro > 30 ? '#4fd8ff' : '#3a7fa0');
    g.fillStyle = ncol;
    g.fillRect(8, 426, snap2(110 * this.nitro / 100), 6);
    drawText(g, 'NITRO', 8, 436, this.nitro > 30 ? '#7fe0ff' : '#4a6a80', 2, true);

    // damage pips
    drawText(g, 'CAR', 292, 440, '#8f7bd8', 2, true);
    for (var i = 0; i < 3; i++) {
      g.fillStyle = i < (3 - this.crashes) ? '#ff7a5a' : '#3c2b4a';
      g.fillRect(snap2(292 + i * 12), 456, 8, 6);
    }

    // banner
    if (this.banner && this.bannerT > 0) {
      var unit = this.banner.length > 6 ? 3 : 4;
      var bw = textWidth(this.banner, unit);
      g.globalAlpha = clamp(this.bannerT / 14, 0, 1);
      g.fillStyle = '#120a18';
      g.fillRect(snap2(180 - bw / 2 - 8), snap2(150 - 8), snap2(bw + 16), snap2(7 * unit + 16));
      drawText(g, this.banner, 180 - bw / 2, 150, '#ffe08a', unit, true);
      g.globalAlpha = 1;
    }
    if (this.countdown > 0) {
      var n2 = Math.ceil(this.countdown / 36);
      var num = n2 > 0 ? String(n2) : 'GO';
      g.fillStyle = 'rgba(10,6,18,0.45)';
      g.fillRect(0, 150, W, 90);
      drawText(g, num, 180 - textWidth(num, 9) / 2, 160, '#ffd36b', 9, true);
      drawText(g, 'HOLD A TO ACCELERATE', 180 - textWidth('HOLD A TO ACCELERATE', 2) / 2, 320, '#fff3d0', 2, true);
    }
  };

  /* ---------------------------------------------------------------- register */
  function racingDemoFrames() {
    var frames = [];
    for (var t = 0; t < 60 * 40; t += 6) {
      var phase = Math.floor(t / 240) % 6;
      frames.push({
        t: Math.round(t / 60 * 1000) / 1000,
        input: {
          left: phase === 1 || phase === 4, right: phase === 2 || phase === 5,
          up: false, down: false, a: true, b: (t % 900) < 120, c: false
        }
      });
    }
    return frames;
  }

  window.MY_ARCADE_GAMES = window.MY_ARCADE_GAMES || [];
  window.MY_ARCADE_GAMES.push({
    id: 'turbo-highway-99',
    genre: 'RACING',
    title: '터보 하이웨이 99',
    tagline: '코너를 드리프트로 찢고 니트로로 질주하는 3랩 타임어택',
    accent: '#4fd8ff',
    sticker: {
      controls: 'A 가속 · B 니트로 부스트 · C 브레이크 · 좌우로 코너 진입, 고속에서 꺾으면 드리프트',
      secrets: [
        '드리프트 중에는 니트로가 저절로 차오르고 추월 점수가 2배가 된다.',
        '풀 니트로로 코너에 들어가면 감속 없이 그대로 빠져나올 수 있다.',
        '랩 타임이 짧을수록 보너스가 커진다 — 3랩 평균을 노려라.'
      ]
    },
    demoFrames: racingDemoFrames(),
    create: function (canvas, bridge) { return new RacingGame(canvas, bridge); }
  });

})();
