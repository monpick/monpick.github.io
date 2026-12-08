/* ============================================================================
   PIXEL DUNGEON RUNNER  —  MY ARCADE / CLASSIC
   100% original auto-run action platformer. Vanilla JS, no deps, no assets.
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
     PIXEL DUNGEON RUNNER  —  auto-run action platformer
     ====================================================================== */

  function pressed(now, prev, k) { return !!now[k] && !prev[k]; }

  var _glowCache = {};
  function makeGlowSprite(col, alpha) {
    var key = col + '|' + alpha;
    if (_glowCache[key]) return _glowCache[key];
    var size = 64;
    var cv = document.createElement('canvas');
    cv.width = size; cv.height = size;
    var g = cv.getContext('2d');
    var grd = g.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    grd.addColorStop(0, col);
    grd.addColorStop(1, 'rgba(255,140,60,0)');
    g.globalAlpha = alpha;
    g.fillStyle = grd;
    g.fillRect(0, 0, size, size);
    _glowCache[key] = cv;
    return cv;
  }

  var GROUND_Y = 408;
  var RUN_SPEED = 118;
  var GRAV = 2100;
  var JUMP_V = 730;
  var DJUMP_V = 640;
  var P_W = 30, P_H = 120;
  var CAM_X = 110;

  /* knight rig — same 4-layer pixel rig as the fighters, with a helmet head */
  var RIG_W = 76, RIG_H = 76, RIG_ANCHOR_X = 38, RIG_ANCHOR_Y = 70;
  function rot(deg) { var r = deg * Math.PI / 180; return { x: Math.cos(r), y: Math.sin(r) }; }

  var KNIGHT_HEAD = [
    '..kkkkkkk....',
    '.kaaaaaaak...',
    '.kaaaaaaaak..',
    '.kaaaaaaaak..',
    '.kbbbbbbbbk..',
    '.kbvvbbvvbk..',
    '.kbbbbbbbbk..',
    '.kaaaaaaaak..',
    '.kAAAAAAAAk..',
    '..kAAAAAAk...',
    '...kkkkkk....',
    '.............'
  ];

  function stampKnightHead(P, rows, x, y, pal) {
    var colOf = { 'k': pal.ink, 'a': pal.armor, 'A': pal.armorDark, 'b': pal.visor, 'v': pal.eye };
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r];
      for (var c = 0; c < row.length; c++) {
        var ch = row.charAt(c);
        if (ch === '.' || ch === ' ') continue;
        var cc = colOf[ch];
        if (cc) P.set(x + c, y + r, cc);
      }
    }
  }

  function buildKnight(pose, pal, face) {
    var P = new PixelGrid(RIG_W, RIG_H);
    var ox = RIG_ANCHOR_X, oy = RIG_ANCHOR_Y;
    var INK = pal.ink;
    function pt(x, y) { return { x: ox + x * face, y: oy + y }; }
    function T(ax, ay, aw, bx, by, bw, c) { var a = pt(ax, ay), b = pt(bx, by); P.taper(a.x, a.y, aw, b.x, b.y, bw, c); }
    function B(x, y, w, c) { var p = pt(x, y); P.block(p.x, p.y, w, c); }
    function R(x, y, w, h, c) {
      var p = pt(x, y);
      if (face > 0) P.rect(p.x, p.y, w, h, c); else P.rect(p.x - w + 1, p.y, w, h, c);
    }
    function TL(ax, ay, aw, bx, by, bw, c) { T(ax, ay, aw + 2, bx, by, bw + 2, INK); T(ax, ay, aw, bx, by, bw, c); }
    function VL(ax, ay, aw, bx, by, bw, c) { var a = pt(ax, ay), b = pt(bx, by); P.vtaper(a.x, a.y, aw + 2, b.x, b.y, bw + 2, INK); P.vtaper(a.x, a.y, aw, b.x, b.y, bw, c); }
    function BL(x, y, w, c) { B(x, y, w + 2, INK); B(x, y, w, c); }
    function RL(x, y, w, h, c) { R(x - 1, y - 1, w + 2, h + 2, INK); R(x, y, w, h, c); }

    var p = pose;
    var hipY = -30 + (p.bob || 0);
    var lean = p.lean || 0;
    var tv = rot(lean - 90);
    var neck = { x: tv.x * 19, y: hipY + tv.y * 19 };
    var headC = { x: neck.x + tv.x * 10, y: neck.y + tv.y * 10 };
    var shF = { x: neck.x + 2.5, y: neck.y + 2 };
    var shR = { x: neck.x - 2.5, y: neck.y + 2 };
    var hipF = { x: 2.2, y: hipY };
    var hipR = { x: -2.2, y: hipY };
    function arm(sh, ang, fore) {
      var d1 = rot(ang), d2 = rot(fore);
      var el = { x: sh.x + d1.x * 12, y: sh.y + d1.y * 12 };
      var hd = { x: el.x + d2.x * 11, y: el.y + d2.y * 11 };
      return { el: el, hd: hd };
    }
    function leg(hp, ang, knee) {
      var d1 = rot(ang), d2 = rot(knee);
      var kn = { x: hp.x + d1.x * 14, y: hp.y + d1.y * 14 };
      var ft = { x: kn.x + d2.x * 14, y: kn.y + d2.y * 14 };
      return { kn: kn, ft: ft };
    }
    var aF = arm(shF, p.armF[0], p.armF[1]);
    var aR = arm(shR, p.armR[0], p.armR[1]);
    var lF = leg(hipF, p.legF[0], p.legF[1]);
    var lR = leg(hipR, p.legR[0], p.legR[1]);
    var rear = shadeColor(pal.armor, 0.66);

    // cape behind
    T(-6, hipY - 14, 9, -9 - (p.cape || 0) * 1.2, hipY + 16, 6, pal.capeDark);
    T(-6, hipY - 14, 7, -8 - (p.cape || 0) * 1.0, hipY + 14, 5, pal.cape);
    // rear leg
    TL(hipR.x, hipR.y, 9, lR.kn.x, lR.kn.y, 7, shadeColor(pal.armorDark, 0.8));
    TL(lR.kn.x, lR.kn.y, 7, lR.ft.x, lR.ft.y, 6, shadeColor(pal.armorDark, 0.8));
    RL(lR.ft.x - 3, lR.ft.y - 2, 10, 5, pal.boot);
    // rear arm
    TL(shR.x, shR.y, 6, aR.el.x, aR.el.y, 5, rear);
    TL(aR.el.x, aR.el.y, 5, aR.hd.x, aR.hd.y, 4, shadeColor(pal.gaunt, 0.8));
    BL(aR.hd.x, aR.hd.y, 5, shadeColor(pal.gaunt, 0.7));
    // torso
    VL(0, hipY + 2, 12, neck.x, neck.y, 17, pal.armor);
    RL(-6, hipY + 1, 13, 4, pal.belt);
    B(1, hipY + 2, 3, pal.trim);
    // shoulder pads on both arms
    RL(shF.x - 1, shF.y - 2, 8, 5, pal.armorLight || pal.armor);
    RL(shR.x - 3, shR.y - 2, 8, 5, rear);
    // chest emblem
    B(neck.x + 4, neck.y + 9, 4, pal.trim);
    // front leg
    TL(hipF.x, hipF.y, 9, lF.kn.x, lF.kn.y, 7, pal.armorDark);
    TL(lF.kn.x, lF.kn.y, 7, lF.ft.x, lF.ft.y, 6, pal.armorDark);
    RL(lF.ft.x - 3, lF.ft.y - 2, 11, 5, pal.boot);
    R(lF.ft.x + 2, lF.ft.y + 2, 5, 2, pal.sole);
    // head + helmet
    var hx = headC.x, hy = headC.y;
    TL(hx - 2, hy + 8, 6, hx - 1, hy + 11, 6, shadeColor(pal.armorDark, 0.9));
    // plume behind
    T(hx - 2, hy - 8, 4, hx - 8 - (p.cape || 0) * 0.6, hy - 2, 3, pal.plume);
    stampKnightHead(P, KNIGHT_HEAD, Math.round(ox + hx * face - 6), Math.round(oy + hy - 5), pal);
    // front arm + shield + sword
    TL(shF.x, shF.y, 7, aF.el.x, aF.el.y, 6, pal.armor);
    TL(aF.el.x, aF.el.y, 6, aF.hd.x, aF.hd.y, 5, pal.gaunt);
    BL(aF.hd.x, aF.hd.y, 6, pal.gaunt);
    if (p.shield) {
      RL(aF.hd.x - 2, aF.hd.y - 6, 8, 12, pal.shield);
      R(aF.hd.x, aF.hd.y - 4, 4, 3, pal.trim);
      R(aF.hd.x + 1, aF.hd.y, 2, 5, pal.shieldDark);
    }
    return P.compose(INK, 0.78);
  }

  var KNIGHT_PAL = {
    ink: '#141020',
    armor: '#ccd4e8', armorLight: '#eef2fa', armorDark: '#8d96b4',
    gaunt: '#5a6480', boot: '#33304a', sole: '#6a6080',
    belt: '#7a4a8a', trim: '#ffcf6b',
    cape: '#c8374f', capeDark: '#8a2438',
    plume: '#f0e8d8', shield: '#4a6aa0', shieldDark: '#2a3a5e',
    visor: '#2a2438', eye: '#7fe0ff'
  };

  var KPOSE = {
    run0: { lean: 6, cape: 1, shield: true, legF: [70, 92], legR: [108, 78], armF: [52, -22], armR: [122, -62] },
    run1: { lean: 7, cape: 4, shield: true, legF: [96, 88], legR: [84, 84], armF: [72, -12], armR: [102, -52] },
    run2: { lean: 6, cape: 2, shield: true, legF: [58, 86], legR: [122, 72], armF: [42, -32], armR: [132, -72] },
    run3: { lean: 7, cape: 5, shield: true, legF: [102, 86], legR: [78, 84], armF: [82, -2], armR: [96, -46] },
    jump: { lean: -2, cape: 8, shield: true, legF: [46, 56], legR: [116, 62], armF: [-18, -34], armR: [152, -18] },
    dbl: { lean: 10, cape: 11, shield: true, bob: -2, legF: [26, 124], legR: [136, 36], armF: [-42, -62], armR: [162, -44] },
    fall: { lean: 2, cape: 7, shield: true, legF: [80, 96], legR: [100, 86], armF: [22, -22], armR: [140, -34] },
    hurt: { lean: -18, cape: 12, shield: true, bob: 1, legF: [96, 96], legR: [74, 74], armF: [112, 40], armR: [156, 22] },
    idle: { lean: 2, cape: 0, shield: true, legF: [74, 92], legR: [106, 80], armF: [48, -26], armR: [126, -66] }
  };
  function poseOf(k) {
    var p = KPOSE[k] || KPOSE.run0;
    return p;
  }
  function kposeKey(p) {
    return p.legF + '|' + p.footF + '|' + p.legR + '|' + p.footR + '|' + p.armF + '|' + p.armR + '|' + p.bob + '|' + p.cape + '|' + (p.lean || 0);
  }

  function ClassicGame(canvas, bridge) {
    this.canvas = canvas || null;
    this.bridge = bridge || {};
    this.buf = document.createElement('canvas');
    this.buf.width = AW; this.buf.height = AH;
    this.ctx2 = this.buf.getContext('2d');
    this.fx = new FX();
    this.rng = makeRng(3);
    this.frame = 0;
    this.score = 0;
    this.gameOver = false;
    this.destroyed = false;
    this.shake = 0; this.shakeX = 0; this.shakeY = 0;
    this.hitstop = 0;
    this.knight = {};
    this.knightCache = {};
    this.prevInput = {};
    this.start(1);
  }

  ClassicGame.prototype.knightSprite = function (key) {
    var s = this.knightCache[key];
    if (!s) {
      var img = buildKnight(poseOf(key), KNIGHT_PAL, 1);
      s = { img: img, white: tintCanvas(img, '#fff8e0') };
      this.knightCache[key] = s;
    }
    return s;
  };

  /* ---------------------------------------------------------- level build */
  ClassicGame.prototype.buildStage = function (stage) {
    var r = makeRng(this.seed * 131 + stage * 7717);
    this.stage = stage;
    this.solids = [];
    this.spikes = [];
    this.coins = [];
    this.enemies = [];
    this.torches = [];
    this.decor = [];
    this.shots = [];
    this.pickups = [];
    this.boss = null;
    this.bossHP = 0; this.bossMax = 0;
    this.arenaX = 0; this.inArena = false;
    this.stageClear = false;

    var len = 1560 + stage * 120;
    this.levelEnd = len;
    this.arenaX = len + 120;
    var x = 0;
    // starting platform
    this.solids.push({ x: -60, y: GROUND_Y, w: 260, h: 120 });
    x = 200;
    while (x < len) {
      var kind = r();
      var w = 90 + r() * 110;
      if (kind < 0.16) {
        // pit
        x += 62 + r() * 34 + stage * 4;
        this.solids.push({ x: x, y: GROUND_Y, w: w, h: 120 });
        x += w;
        continue;
      }
      this.solids.push({ x: x, y: GROUND_Y, w: w, h: 120 });
      if (kind < 0.34) {
        // spikes on the ground
        var sw = 40 + r() * 26;
        this.spikes.push({ x: x + w * 0.35, y: GROUND_Y - 12, w: sw, h: 12 });
      } else if (kind < 0.62) {
        // floating platform with a coin arc
        var py = GROUND_Y - (70 + r() * 50);
        this.solids.push({ x: x + 20, y: py, w: 70 + r() * 40, h: 20 });
        for (var ci = 0; ci < 5; ci++) {
          this.coins.push({ x: x + 28 + ci * 14, y: py - 22 - Math.sin(ci / 4 * Math.PI) * 16, got: false, t: r() * 6 });
        }
        if (r() < 0.6) this.enemies.push(this.makeEnemy('bat', x + 40, py - 56, r));
      } else if (kind < 0.78) {
        this.enemies.push(this.makeEnemy('slime', x + w * 0.5, GROUND_Y - 20, r));
      }
      // coin run in the air
      if (r() < 0.5) {
        for (var cj = 0; cj < 4; cj++) this.coins.push({ x: x + 30 + cj * 16, y: GROUND_Y - 46 - (cj === 1 || cj === 2 ? 14 : 0), got: false, t: r() * 6 });
      }
      this.torches.push({ x: x + 16, y: GROUND_Y - 62, ph: r() * 6.28 });
      if (r() < 0.55) this.torches.push({ x: x + w * 0.62, y: GROUND_Y - 96, ph: r() * 6.28 });
      if (r() < 0.4) this.decor.push({ x: x + 10 + r() * 40, kind: r() < 0.5 ? 'pillar' : 'rubble' });
      x += w;
    }
    // arena floor
    this.solids.push({ x: len, y: GROUND_Y, w: 460, h: 120 });
    this.solids.push({ x: len, y: GROUND_Y, w: 20, h: 120 });
    // boss
    this.boss = { x: this.arenaX + 170, y: GROUND_Y, hp: 120 + stage * 30, max: 120 + stage * 30, atk: 0, atkT: 90, hurt: 0, dead: false, vy: 0, charging: 0, phase: 0 };
    this.bossMax = this.boss.max;
    this.torches.push({ x: this.arenaX - 40, y: GROUND_Y - 80, ph: 1.2 });
    this.torches.push({ x: this.arenaX + 300, y: GROUND_Y - 80, ph: 2.4 });

    // backdrop decor
    this.stalactites = [];
    for (var s = 0; s < 40; s++) {
      this.stalactites.push({ x: r() * (this.arenaX + 400), w: 10 + r() * 18, h: 20 + r() * 50 });
    }
    this.pillarsBg = [];
    for (var pb = 0; pb < 26; pb++) {
      this.pillarsBg.push({ x: r() * (this.arenaX + 400), w: 26 + r() * 20, h: 100 + r() * 70 });
    }
  };

  ClassicGame.prototype.makeEnemy = function (type, x, y, r) {
    return { type: type, x: x, y: y, baseY: y, t: r() * 6.28, dead: 0, hp: type === 'slime' ? 1 : 1, dir: r() < 0.5 ? -1 : 1, vx: type === 'slime' ? 26 : 34 };
  };

  ClassicGame.prototype.start = function (seed) {
    this.seed = (seed === undefined || seed === null) ? ((Math.random() * 1e9) | 0) : (seed | 0);
    this.rng = makeRng(this.seed || 1);
    this.buildStage(1);
    this.frame = 0; this.score = 0; this.gameOver = false;
    this.lives = 3;
    this.coinsGot = 0;
    this.px = 40; this.py = GROUND_Y; this.vy = 0; this.onGround = true;
    this.jumps = 0; this.coyote = 0; this.jumpBuf = 0;
    this.invuln = 0; this.hurtT = 0;
    this.camX = 0;
    this.state = 'run'; this.runT = 0;
    this.timeInStage = 0;
    this.banner = 'STAGE 1'; this.bannerT = 100;
    this.shake = 0; this.hitstop = 0;
    this.fx.clear();
    this.prevInput = {};
    this.checkpoint = 40;
    this.bossActive = false;
    this.stageClearT = 0;
  };

  ClassicGame.prototype.getDebugState = function () {
    return { score: Math.round(this.score), lives: Math.max(0, this.lives), gameOver: this.gameOver, frame: this.frame };
  };
  ClassicGame.prototype.destroy = function () { this.destroyed = true; this.fx.clear(); };

  ClassicGame.prototype.sfx = function (n) {
    if (this.bridge && typeof this.bridge.playSfx === 'function') { try { this.bridge.playSfx(n); } catch (e) { } }
  };
  ClassicGame.prototype.buzz = function (ms) {
    if (this.bridge && typeof this.bridge.vibrate === 'function') { try { this.bridge.vibrate(ms); } catch (e) { } }
  };
  ClassicGame.prototype.addScore = function (n) {
    if (!isFinite(n) || n === 0) return;
    if (this.gameOver) return;
    this.score += n;
    if (this.bridge && typeof this.bridge.addScore === 'function') { try { this.bridge.addScore(n); } catch (e) { } }
  };

  /* ------------------------------------------------------------------ update */
  ClassicGame.prototype.update = function (dt) {
    if (this.destroyed || this.gameOver) return;
    if (!isFinite(dt) || dt <= 0) dt = 1 / 60;
    if (dt > 0.5) dt /= 1000;
    dt = clamp(dt, 1 / 240, 1 / 30);
    var step = dt * 60;
    this.frame++;
    this.timeInStage += dt;
    var inp = {};
    if (this.bridge && typeof this.bridge.getInput === 'function') {
      try { inp = this.bridge.getInput() || {}; } catch (e) { inp = {}; }
    }
    var prev = this.prevInput;
    this.prevInput = inp;

    this.shake *= Math.pow(0.84, step);
    if (this.shake < 0.2) this.shake = 0;
    this.shakeX = Math.sin(this.frame * 12.1) * this.shake;
    this.shakeY = Math.cos(this.frame * 9.3) * this.shake;
    this.fx.update();
    if (this.bannerT > 0) this.bannerT -= step;
    if (this.hitstop > 0) { this.hitstop -= step; return; }
    if (this.stageClear) { this.updateClear(dt); return; }

    // ---------------- input: jump / double jump
    var jumpPressed = !!(inp.a || inp.up) && !(prev.a || prev.up);
    if (jumpPressed) this.jumpBuf = 0.12;
    this.jumpBuf = Math.max(0, this.jumpBuf - dt);
    this.coyote = Math.max(0, this.coyote - dt);
    if (this.invuln > 0) this.invuln -= dt;
    if (this.hurtT > 0) this.hurtT -= dt;

    var canJump = this.onGround || this.coyote > 0;
    if (this.jumpBuf > 0) {
      if (canJump) {
        this.vy = -JUMP_V;
        this.onGround = false; this.coyote = 0; this.jumpBuf = 0;
        this.jumps = 1;
        this.fx.dust(this.px, this.py, 5, this.rng, 0);
        this.sfx('jump');
      } else if (this.jumps < 2 && !this.bossActive) {
        this.vy = -DJUMP_V;
        this.jumps = 2; this.jumpBuf = 0;
        this.dblT = 16;
        this.fx.ring(this.px, this.py - 20, '#9fe8ff', 4);
        this.fx.spark(this.px, this.py - 16, 8, this.rng, { colors: ['#9fe8ff', '#ffffff'], speed: 2 });
        this.sfx('djump');
      } else if (this.jumps < 2 && this.bossActive) {
        this.vy = -DJUMP_V; this.jumps = 2; this.jumpBuf = 0; this.dblT = 16;
        this.fx.ring(this.px, this.py - 20, '#9fe8ff', 4);
        this.sfx('djump');
      }
    }
    // variable jump height
    if (!(inp.a || inp.up) && this.vy < -180) this.vy += GRAV * 0.9 * dt;

    // ---------------- horizontal
    var runSpeed = RUN_SPEED * (this.bossActive ? 1 : 1) * (1 + this.stage * 0.03);
    if (this.bossActive) {
      var dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      this.px += dir * 96 * dt;
      this.px = clamp(this.px, this.arenaX - 10, this.arenaX + 110);
    } else {
      this.px += runSpeed * dt;
      this.px = Math.max(this.px, this.checkpoint - 10);
    }

    // ---------------- vertical
    this.vy += GRAV * dt;
    this.py += this.vy * dt;
    this.onGround = false;

    // ---------------- solid collisions
    var feetPrev = this.py - this.vy * dt;
    for (var i = 0; i < this.solids.length; i++) {
      var s = this.solids[i];
      if (this.px + P_W * 0.5 < s.x || this.px - P_W * 0.5 > s.x + s.w) continue;
      if (this.py >= s.y && feetPrev <= s.y + 6 && this.vy >= 0) {
        this.py = s.y; this.vy = 0; this.onGround = true; this.jumps = 0;
        break;
      }
    }
    if (this.onGround) this.coyote = 0.1;

    // fell into a pit
    if (this.py > 520) { this.hitPlayer('pit'); }

    // ---------------- enemies
    for (var e = 0; e < this.enemies.length; e++) {
      var en = this.enemies[e];
      if (en.dead) continue;
      var dx = Math.abs(en.x - this.px);
      if (dx > 300) continue;
      if (en.type === 'slime') {
        en.t += dt * 2.2;
        en.x += en.dir * en.vx * dt;
        en.baseY = GROUND_Y - 18;
        en.y = en.baseY + Math.sin(en.t * 2) * 1.5;
      } else {
        en.t += dt * 2.6;
        en.x += en.dir * en.vx * dt;
        en.y = en.baseY + Math.sin(en.t) * 20;
      }
      // collide with player
      if (this.invuln <= 0 && dx < 20 && Math.abs(en.y - (this.py - P_H * 0.5)) < 30) {
        var stomping = this.vy > 60 && this.py - 10 < en.y;
        if (stomping) {
          en.dead = 1;
          this.vy = -360;
          this.addScore(160);
          this.fx.spark(en.x, en.y, 10, this.rng, { colors: ['#9fe8ff', '#c8b0ff', '#ffffff'] });
          this.sfx('stomp');
          this.buzz(20);
        } else {
          this.hitPlayer('enemy');
        }
      }
    }

    // ---------------- spikes
    for (var sp = 0; sp < this.spikes.length; sp++) {
      var sk = this.spikes[sp];
      if (this.px + 8 > sk.x && this.px - 8 < sk.x + sk.w && this.py > sk.y && this.py < sk.y + sk.h + 10) {
        this.hitPlayer('spike');
      }
    }

    // ---------------- coins
    for (var c = 0; c < this.coins.length; c++) {
      var co = this.coins[c];
      if (co.got) continue;
      if (Math.abs(co.x - this.px) < 18 && Math.abs(co.y - (this.py - 20)) < 26) {
        co.got = true;
        this.coinsGot++;
        this.addScore(50 + Math.min(100, this.coinsGot * 2));
        this.fx.spark(co.x, co.y, 5, this.rng, { colors: ['#ffd23f', '#fff7c0'], speed: 1.6, life: 14 });
        this.sfx('coin');
      }
    }

    // ---------------- boss arena
    if (!this.bossActive && this.px > this.arenaX - 30) {
      this.bossActive = true;
      this.banner = 'BOSS'; this.bannerT = 70;
      this.sfx('boss');
    }
    if (this.bossActive && this.boss && !this.boss.dead) this.updateBoss(dt, inp, prev);

    // ---------------- dagger
    if (!this.bossActive && this.px > this.arenaX - 220) { /* no shooting before the arena */ }
    if (this.bossActive && pressed(inp, prev, 'b') && (this.shotCd || 0) <= 0) {
      this.shots.push({ x: this.px + 14, y: this.py - 60, vx: 380, life: 1.4 });
      this.shotCd = 0.22;
      this.sfx('throw');
    }
    if (this.shotCd > 0) this.shotCd -= dt;
    for (var sh = this.shots.length - 1; sh >= 0; sh--) {
      var shd = this.shots[sh];
      if (shd.rock) continue;
      shd.x += shd.vx * dt; shd.life -= dt;
      if (shd.life <= 0 || shd.x > this.arenaX + 420) { this.shots.splice(sh, 1); continue; }
      if (this.boss && !this.boss.dead && Math.abs(shd.x - this.boss.x) < 34 && shd.y > this.boss.y - 90 && shd.y < this.boss.y) {
        this.damageBoss(12);
        this.fx.spark(shd.x, shd.y, 8, this.rng, { colors: ['#fff7c0', '#ffd23f'], speed: 2.4 });
        this.shots.splice(sh, 1);
      }
    }

    // ---------------- camera
    var targetCam = this.px - CAM_X;
    this.camX += (targetCam - this.camX) * Math.min(1, dt * 9);
    if (this.bossActive) this.camX = clamp(this.px - 100, this.arenaX - 120, this.arenaX + 20);

    // ---------------- run animation
    this.runT += dt * (this.onGround ? 9 : 2);
    if (this.onGround) this.state = 'run';
    else if (this.vy < 0) this.state = 'jump';
    else this.state = 'fall';
    if (this.hurtT > 0) this.state = 'hurt';

    // checkpoint
    if (this.onGround && !this.bossActive && this.px > this.checkpoint + 240) this.checkpoint = this.px;

    // score for distance (never after the run has ended)
    if (!this.gameOver) this.score += dt * 8;
  };

  ClassicGame.prototype.updateClear = function (dt) {
    this.stageClearT += dt;
    if (this.stageClearT > 2.2) {
      if (this.stage >= 3) {
        this.gameOver = true;
        if (this.bridge && typeof this.bridge.onGameOver === 'function') {
          try { this.bridge.onGameOver(Math.round(this.score)); } catch (e) { }
        }
      } else {
        var keepScore = this.score, keepLives = this.lives, keepCoins = this.coinsGot;
        this.buildStage(this.stage + 1);
        this.px = 40; this.py = GROUND_Y; this.vy = 0;
        this.camX = 0; this.checkpoint = 40;
        this.bossActive = false; this.boss = this.boss;
        this.bossActive = false;
        this.stageClear = false; this.stageClearT = 0;
        this.score = keepScore; this.lives = keepLives; this.coinsGot = keepCoins;
        this.banner = 'STAGE ' + this.stage; this.bannerT = 90;
        this.invuln = 1;
      }
    }
  };

  ClassicGame.prototype.hitPlayer = function (why) {
    if (this.invuln > 0) return;
    this.lives--;
    this.invuln = 1.4;
    this.hurtT = 0.5;
    this.shake = 9;
    this.hitstop = 6;
    this.fx.spark(this.px, this.py - 20, 14, this.rng, { colors: ['#ff5a7a', '#ffd23f', '#ffffff'], speed: 3 });
    this.fx.dust(this.px, this.py, 6, this.rng, 0);
    this.sfx('hurt');
    this.buzz(90);
    if (this.lives <= 0) {
      this.gameOver = true;
      if (this.bridge && typeof this.bridge.onGameOver === 'function') {
        try { this.bridge.onGameOver(Math.round(this.score)); } catch (e) { }
      }
      return;
    }
    if (why === 'pit' || why === 'spike' || why === 'enemy') {
      this.px = Math.max(40, this.checkpoint);
      this.py = GROUND_Y - 60;
      this.vy = 0;
      this.jumps = 0;
    }
  };

  ClassicGame.prototype.updateBoss = function (dt, inp, prev) {
    var b = this.boss;
    if (b.dead) return;
    b.atkT -= dt * 60;
    if (b.hurt > 0) b.hurt -= dt * 60;
    if (b.atkT <= 0) {
      b.atkT = 90 - this.stage * 8;
      b.phase = (b.phase + 1) % 3;
      if (b.phase === 0) {
        // shockwave
        b.wave = { x: b.x - 40, y: GROUND_Y - 10, vx: -260, life: 3 };
        this.sfx('bossatk');
      } else if (b.phase === 1) {
        // falling rocks
        for (var i = 0; i < 3; i++) {
          this.shots.push({ rock: true, x: this.px + (i - 1) * 70 + 30, y: -20, vy: 240 + i * 30, life: 4 });
        }
        this.sfx('bossatk');
      } else {
        // charge
        b.charging = 1;
        b.chargeDir = (this.px < b.x) ? -1 : 1;
        this.sfx('bossatk');
      }
    }
    if (b.wave) {
      b.wave.x += b.wave.vx * dt;
      b.wave.life -= dt;
      if (Math.abs(b.wave.x - this.px) < 20 && this.py > GROUND_Y - 26) this.hitPlayer('wave');
      if (b.wave.life <= 0) b.wave = null;
    }
    if (b.charging) {
      b.x += b.chargeDir * 220 * dt;
      b.x = clamp(b.x, this.arenaX + 40, this.arenaX + 240);
      b.charging -= dt;
      if (Math.abs(b.x - this.px) < 34 && this.py > GROUND_Y - 60) this.hitPlayer('charge');
      if (b.charging <= 0) b.x = this.arenaX + 170;
    }
    // rocks
    for (var s = this.shots.length - 1; s >= 0; s--) {
      var rk = this.shots[s];
      if (!rk.rock) continue;
      rk.y += rk.vy * dt; rk.life -= dt;
      if (Math.abs(rk.x - this.px) < 20 && Math.abs(rk.y - (this.py - 20)) < 26) {
        this.hitPlayer('rock');
        this.shots.splice(s, 1);
        continue;
      }
      if (rk.y > GROUND_Y || rk.life <= 0) {
        this.fx.dust(rk.x, GROUND_Y, 4, this.rng, 0);
        this.shots.splice(s, 1);
      }
    }
  };

  ClassicGame.prototype.damageBoss = function (n) {
    var b = this.boss;
    if (!b || b.dead) return;
    b.hp -= n;
    b.hurt = 8;
    this.addScore(n * 12);
    this.shake = 4;
    this.hitstop = 2;
    if (b.hp <= 0) {
      b.dead = true;
      b.hp = 0;
      this.addScore(3000);
      this.shake = 14;
      for (var i = 0; i < 8; i++) {
        this.fx.spark(b.x + (this.rng() - 0.5) * 50, GROUND_Y - 40 - this.rng() * 50, 8, this.rng, { colors: ['#ffd23f', '#ff7a2f', '#fff7c0'], speed: 4, life: 40 });
      }
      this.sfx('bossdie');
      this.buzz(200);
      this.stageClear = true;
      this.stageClearT = 0;
      this.banner = 'STAGE CLEAR'; this.bannerT = 120;
    }
  };

  /* ------------------------------------------------------------------ render */
  ClassicGame.prototype.render = function (ctx) {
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

  ClassicGame.prototype.drawWorld = function (g) {
    var cam = this.camX;
    var i, x, y;
    // ---- cave background
    if (!this._bg) {
      this._bg = g.createLinearGradient(0, 0, 0, H);
      this._bg.addColorStop(0, '#171029');
      this._bg.addColorStop(0.55, '#221636');
      this._bg.addColorStop(1, '#150e22');
    }
    g.fillStyle = this._bg;
    g.fillRect(0, 0, W, H);

    // far pillars
    g.fillStyle = '#1e1430';
    for (i = 0; i < this.pillarsBg.length; i++) {
      var pb = this.pillarsBg[i];
      var pxs = ((pb.x - cam * 0.35) % 900 + 900) % 900 - 120;
      if (pxs > W + 80 || pxs < -80) continue;
      g.fillRect(snap2(pxs), GROUND_Y - pb.h + 40, snap2(pb.w), snap2(pb.h));
      g.fillStyle = '#241838';
      g.fillRect(snap2(pxs + 4), GROUND_Y - pb.h + 40, snap2(pb.w - 8), snap2(6));
      g.fillStyle = '#1e1430';
    }
    // mid wall bricks
    for (i = 0; i < 15; i++) {
      y = 30 + i * 26;
      for (x = -40; x < W + 60; x += 54) {
        var off = ((x - cam * 0.6) % 54 + 54) % 54;
        var bx2 = x - off;
        var tone = ((i * 7 + x / 54) | 0) % 5;
        g.fillStyle = tone === 0 ? '#241838' : (tone === 1 ? '#1e1430' : '#211534');
        g.fillRect(snap2(bx2), y, 50, 22);
        g.fillStyle = '#170f26';
        g.fillRect(snap2(bx2), y + 22, 50, 2);
      }
    }
    // arched doorways in the far wall
    g.fillStyle = '#1a1130';
    for (i = 0; i < 8; i++) {
      var ax = ((i * 300 + 60 - cam * 0.5) % 2400 + 2400) % 2400 - 200;
      if (ax > W + 120 || ax < -120) continue;
      g.fillRect(snap2(ax), 150, 96, 260);
      g.beginPath();
      g.arc(snap2(ax + 48), 150, 48, Math.PI, 0);
      g.fill();
      g.fillStyle = '#120c22';
      g.fillRect(snap2(ax + 8), 158, 80, 252);
      g.beginPath();
      g.arc(snap2(ax + 48), 158, 40, Math.PI, 0);
      g.fill();
      g.fillStyle = '#1a1130';
    }
    // hanging chains
    for (i = 0; i < 6; i++) {
      var chx = ((i * 190 + 40 - cam * 0.4) % 1200 + 1200) % 1200 - 100;
      if (chx < -20 || chx > W + 20) continue;
      for (var cy2 = 0; cy2 < 90; cy2 += 10) {
        g.fillStyle = cy2 % 20 === 0 ? '#3a2c4c' : '#2a2038';
        g.fillRect(snap2(chx), cy2, 4, 8);
      }
    }
    // stalactites
    g.fillStyle = '#120c20';
    for (i = 0; i < this.stalactites.length; i++) {
      var st = this.stalactites[i];
      var sxs = ((st.x - cam * 0.5) % 1200 + 1200) % 1200 - 150;
      if (sxs > W + 40 || sxs < -40) continue;
      g.beginPath();
      g.moveTo(snap2(sxs), 0);
      g.lineTo(snap2(sxs + st.w / 2), st.h);
      g.lineTo(snap2(sxs + st.w), 0);
      g.closePath();
      g.fill();
    }

    // ---- torches (behind the terrain)
    for (i = 0; i < this.torches.length; i++) {
      var t = this.torches[i];
      var tx = t.x - cam;
      if (tx < -40 || tx > W + 40) continue;
      var fl = 0.7 + Math.sin(this.frame * 0.22 + t.ph) * 0.3;
      g.fillStyle = '#3a2c22';
      g.fillRect(snap2(tx - 2), snap2(t.y), 4, 16);
      if (!this._glow) this._glow = makeGlowSprite('#ffbe5a', 0.5);
      var gs = 100 * fl;
      g.globalAlpha = 0.9;
      g.drawImage(this._glow, snap2(tx - gs / 2), snap2(t.y - 4 - gs / 2), snap2(gs), snap2(gs));
      g.globalAlpha = 1;
      g.fillStyle = '#ffd23f';
      g.fillRect(snap2(tx - 3), snap2(t.y - 10 - fl * 4), 6, snap2(8 + fl * 5));
      g.fillStyle = '#ff7a2f';
      g.fillRect(snap2(tx - 1), snap2(t.y - 12 - fl * 5), 3, snap2(5 + fl * 4));
    }

    // ---- ground / platforms
    for (i = 0; i < this.solids.length; i++) {
      var s = this.solids[i];
      var sx = s.x - cam;
      if (sx + s.w < -30 || sx > W + 30) continue;
      // stone face
      g.fillStyle = '#3a2a4e';
      g.fillRect(snap2(sx), snap2(s.y), snap2(s.w), snap2(s.h));
      // top edge
      g.fillStyle = '#6a5880';
      g.fillRect(snap2(sx), snap2(s.y), snap2(s.w), 4);
      g.fillStyle = '#8a76a8';
      g.fillRect(snap2(sx), snap2(s.y), snap2(s.w), 2);
      // brick pattern
      g.fillStyle = '#2e2140';
      for (y = 0; y < s.h; y += 14) {
        for (x = 0; x < s.w; x += 26) {
          if (((x / 26) + (y / 14)) % 2 === 0) continue;
          g.fillRect(snap2(sx + x + 1), snap2(s.y + y + 5), 22, 10);
        }
      }
      // moss
      g.fillStyle = '#2f6a4a';
      for (x = 0; x < s.w; x += 34) g.fillRect(snap2(sx + x + 6), snap2(s.y + 4), 10, 2);
    }
    // ---- spikes
    for (i = 0; i < this.spikes.length; i++) {
      var sk = this.spikes[i];
      var kx = sk.x - cam;
      if (kx < -40 || kx > W + 40) continue;
      for (var n = 0; n < 4; n++) {
        var bx = kx + n * (sk.w / 4);
        g.fillStyle = '#b8b0c8';
        g.beginPath();
        g.moveTo(snap2(bx), snap2(sk.y + sk.h));
        g.lineTo(snap2(bx + sk.w / 8), snap2(sk.y));
        g.lineTo(snap2(bx + sk.w / 4), snap2(sk.y + sk.h));
        g.closePath();
        g.fill();
        g.fillStyle = '#e8e2f0';
        g.fillRect(snap2(bx + sk.w / 8), snap2(sk.y + 2), 2, 6);
      }
    }
    // ---- coins
    for (i = 0; i < this.coins.length; i++) {
      var c = this.coins[i];
      if (c.got) continue;
      var cx = c.x - cam;
      if (cx < -20 || cx > W + 20) continue;
      var wob = Math.abs(Math.cos(this.frame * 0.11 + c.t));
      var w2 = Math.max(4, snap2(18 * wob));
      g.fillStyle = '#8a6a1a';
      g.fillRect(snap2(cx - w2 / 2) - 2, snap2(c.y - 11) - 2, w2 + 4, 26);
      g.fillStyle = '#ffd23f';
      g.fillRect(snap2(cx - w2 / 2), snap2(c.y - 10), w2, 22);
      g.fillStyle = '#fff7c0';
      g.fillRect(snap2(cx - w2 / 4), snap2(c.y - 6), Math.max(2, snap2(w2 * 0.22)), 14);
    }
    // ---- enemies
    for (i = 0; i < this.enemies.length; i++) {
      var en = this.enemies[i];
      if (en.dead) continue;
      var ex = en.x - cam;
      if (ex < -40 || ex > W + 40) continue;
      if (en.type === 'slime') {
        var sq = 1 + Math.sin(en.t * 2) * 0.12;
        g.fillStyle = 'rgba(10,6,16,0.35)';
        g.beginPath(); g.ellipse(snap2(ex), snap2(en.y + 18), 14, 4, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#4fd8a0';
        g.beginPath();
        g.ellipse(snap2(ex), snap2(en.y + 6), snap2(14 / sq), snap2(12 * sq), 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#2f8f6a';
        g.fillRect(snap2(ex - 10), snap2(en.y + 10), 20, 4);
        g.fillStyle = '#0a1410';
        g.fillRect(snap2(ex - 6), snap2(en.y + 1), 3, 4);
        g.fillRect(snap2(ex + 3), snap2(en.y + 1), 3, 4);
        g.fillStyle = '#c8ffe0';
        g.fillRect(snap2(ex - 5), snap2(en.y + 1), 1, 1);
        g.fillRect(snap2(ex + 4), snap2(en.y + 1), 1, 1);
      } else {
        // bat
        var flap = Math.sin(en.t * 6) * 6;
        g.fillStyle = '#6a4a9a';
        g.beginPath();
        g.ellipse(snap2(ex), snap2(en.y), 9, 7, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#8a6aba';
        g.beginPath();
        g.moveTo(snap2(ex - 6), snap2(en.y));
        g.lineTo(snap2(ex - 20), snap2(en.y - 6 + flap));
        g.lineTo(snap2(ex - 8), snap2(en.y + 6));
        g.closePath();
        g.fill();
        g.beginPath();
        g.moveTo(snap2(ex + 6), snap2(en.y));
        g.lineTo(snap2(ex + 20), snap2(en.y - 6 + flap));
        g.lineTo(snap2(ex + 8), snap2(en.y + 6));
        g.closePath();
        g.fill();
        g.fillStyle = '#ff5a7a';
        g.fillRect(snap2(ex - 4), snap2(en.y - 2), 2, 2);
        g.fillRect(snap2(ex + 2), snap2(en.y - 2), 2, 2);
      }
    }
    // ---- boss
    if (this.bossActive && this.boss) this.drawBoss(g);
    // ---- daggers
    for (i = 0; i < this.shots.length; i++) {
      var sd = this.shots[i];
      if (sd.rock) {
        g.fillStyle = '#6a5a7a';
        g.beginPath(); g.arc(snap2(sd.x - cam), snap2(sd.y), 8, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#8a7a9a';
        g.fillRect(snap2(sd.x - cam - 4), snap2(sd.y - 4), 4, 4);
      } else {
        g.fillStyle = '#e8e2f0';
        g.fillRect(snap2(sd.x - cam), snap2(sd.y), 12, 3);
        g.fillStyle = '#ffcf6b';
        g.fillRect(snap2(sd.x - cam - 4), snap2(sd.y), 4, 3);
      }
    }
    // ---- shockwave
    if (this.boss && this.boss.wave) {
      var wv = this.boss.wave;
      for (var wi = 0; wi < 3; wi++) {
        g.fillStyle = wi === 0 ? '#ffd23f' : '#ff8a3a';
        g.fillRect(snap2(wv.x - cam - 10 + wi * 3), snap2(GROUND_Y - 14 + wi * 4), 20, snap2(14 - wi * 4));
      }
    }

    // ---- player
    this.drawPlayer(g);

    // ---- particles
    this.fx.draw(g);

    // ---- foreground vignette
    if (!this._vg) {
      this._vg = g.createRadialGradient(180, 260, 130, 180, 260, 300);
      this._vg.addColorStop(0, 'rgba(0,0,0,0)');
      this._vg.addColorStop(1, 'rgba(6,3,12,0.7)');
    }
    g.fillStyle = this._vg;
    g.fillRect(0, 0, W, H);

    // ---- HUD
    this.drawHUD(g);
  };

  ClassicGame.prototype.drawPlayer = function (g) {
    var key = 'run0';
    if (this.hurtT > 0) key = 'hurt';
    else if (!this.onGround) key = this.vy < -40 ? (this.jumps > 1 ? 'dbl' : 'jump') : 'fall';
    else {
      var fr = Math.floor(this.runT) % 4;
      key = ['run0', 'run1', 'run2', 'run3'][fr];
    }
    var sp = this.knightSprite(key);
    var img = sp.img;
    var px = this.px - this.camX;
    var py = this.py;
    // shadow
    g.globalAlpha = 0.35;
    g.fillStyle = '#08040e';
    g.beginPath(); g.ellipse(snap2(px), snap2(this.onGround ? this.py + 3 : GROUND_Y + 3), 26, 6, 0, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 1;
    // blink while invulnerable
    if (this.invuln > 0 && Math.floor(this.invuln * 20) % 2 === 0) {
      g.globalAlpha = 0.45;
    }
    var dx = snap2(px - img.width), dy = snap2(py - (RIG_ANCHOR_Y - 2) * 2);
    if (this.hurtT > 0.3) g.drawImage(sp.white, dx, dy, img.width * 2, img.height * 2);
    else g.drawImage(img, dx, dy, img.width * 2, img.height * 2);
    g.globalAlpha = 1;
    // run dust
    if (this.onGround && this.frame % 6 === 0 && this.state === 'run') {
      this.fx.dust(px - 12, py - 2, 1, this.rng, -1);
    }
  };

  ClassicGame.prototype.drawBoss = function (g) {
    var b = this.boss;
    var bx = b.x - this.camX;
    var shakeX = b.hurt > 0 ? (Math.sin(this.frame * 4) * 4) : 0;
    g.save();
    g.translate(snap2(bx + shakeX), snap2(GROUND_Y));
    g.globalAlpha = 0.45; g.fillStyle = '#06030c';
    g.beginPath(); g.ellipse(0, 4, 62, 12, 0, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 1;
    var body = b.hurt > 0 ? '#d8b8f8' : '#7f5ba8';
    var bodyD = '#523873';
    var bodyL = b.hurt > 0 ? '#f0e0ff' : '#a98ccc';
    var ink = '#160d24';
    function box(x, y, w, h, col) {
      g.fillStyle = col; g.fillRect(x, y, w, h);
      g.fillStyle = 'rgba(255,255,255,0.16)';
      g.fillRect(x, y, w, 3);
      g.fillRect(x, y, 3, h);
      g.fillStyle = 'rgba(12,6,20,0.34)';
      g.fillRect(x, y + h - 4, w, 4);
      g.fillRect(x + w - 4, y, 4, h);
    }
    // legs
    box(-40, -54, 30, 54, bodyD);
    box(10, -54, 30, 54, bodyD);
    g.fillStyle = '#241634';
    g.fillRect(-46, -10, 42, 10);
    g.fillRect(4, -10, 42, 10);
    // rocky shoulders
    box(-58, -126, 24, 26, bodyL);
    box(34, -126, 24, 26, bodyL);
    // torso
    box(-46, -122, 92, 72, body);
    g.fillStyle = bodyL;
    g.fillRect(-46, -122, 92, 7);
    g.fillStyle = bodyD;
    g.fillRect(-46, -60, 92, 10);
    // rock chunks on the silhouette
    g.fillStyle = ink;
    g.fillRect(-52, -100, 8, 12);
    g.fillRect(44, -92, 8, 14);
    g.fillRect(-30, -132, 12, 10);
    g.fillRect(18, -134, 14, 8);
    g.fillStyle = body;
    g.fillRect(-50, -98, 6, 9);
    g.fillRect(42, -90, 6, 10);
    g.fillRect(-28, -130, 8, 7);
    g.fillRect(20, -132, 10, 6);
    // arms
    box(-76, -120, 24, 62, bodyD);
    box(52, -120, 24, 62, bodyD);
    g.fillStyle = ink;
    g.fillRect(-82, -62, 34, 20);
    g.fillRect(48, -62, 34, 20);
    g.fillStyle = body;
    g.fillRect(-80, -60, 30, 16);
    g.fillRect(50, -60, 30, 16);
    // head
    box(-28, -162, 56, 42, '#7a5a9a');
    g.fillStyle = bodyL;
    g.fillRect(-28, -162, 56, 6);
    g.fillStyle = ink;
    g.fillRect(-20, -150, 42, 13);
    g.fillStyle = b.hurt > 0 ? '#ffffff' : '#ff5a4a';
    g.fillRect(-14, -147, 10, 7);
    g.fillRect(6, -147, 10, 7);
    // core
    var glow = 0.35 + Math.sin(this.frame * 0.12) * 0.15;
    g.globalAlpha = glow;
    g.fillStyle = '#c8a0ff';
    g.fillRect(-16, -110, 32, 32);
    g.globalAlpha = 1;
    g.fillStyle = '#e8d0ff';
    g.fillRect(-9, -103, 18, 18);
    g.fillStyle = '#c8a0ff';
    g.fillRect(-5, -97, 5, 22);
    g.fillRect(2, -84, 15, 5);
    g.fillRect(-32, -76, 5, 16);
    g.restore();
    // boss hp bar
    var bw = 210, bxp = 180 - bw / 2;
    drawText(g, 'DUNGEON GOLEM', 180 - textWidth('DUNGEON GOLEM', 2) / 2, 58, '#ffd36b', 2, true);
    g.fillStyle = '#0d0814';
    g.fillRect(snap2(bxp - 2), 74, bw + 4, 14);
    g.fillStyle = '#3c2b4a';
    g.fillRect(snap2(bxp), 76, bw, 10);
    g.fillStyle = '#c8374f';
    g.fillRect(snap2(bxp), 76, snap2(bw * clamp(b.hp / b.max, 0, 1)), 10);
    g.fillStyle = '#ff8a9a';
    g.fillRect(snap2(bxp), 76, snap2(bw * clamp(b.hp / b.max, 0, 1)), 3);
  };

  ClassicGame.prototype.drawHUD = function (g) {
    // hearts
    for (var i = 0; i < 3; i++) {
      var hx = 12 + i * 18, hy = 12;
      var on = i < this.lives;
      g.fillStyle = on ? '#ff4a6a' : '#3a2440';
      g.fillRect(snap2(hx), snap2(hy + 2), 4, 4);
      g.fillRect(snap2(hx + 8), snap2(hy + 2), 4, 4);
      g.fillRect(snap2(hx + 2), snap2(hy), 8, 8);
      g.fillRect(snap2(hx + 2), snap2(hy + 8), 8, 4);
      g.fillStyle = on ? '#ffb0c0' : '#2a1830';
      g.fillRect(snap2(hx + 3), snap2(hy + 2), 4, 2);
    }
    // coins
    drawText(g, 'C ' + this.coinsGot, 12, 30, '#ffd23f', 2, true);
    // stage
    var st = 'STAGE ' + this.stage + '/3';
    drawText(g, st, W - 12 - textWidth(st, 2), 12, '#b9a6d8', 2, true);
    // score
    var sc = String(Math.round(this.score)).padStart(6, '0');
    drawText(g, sc, W - 12 - textWidth(sc, 2), 30, '#fff3d0', 2, true);

    // banner
    if (this.banner && this.bannerT > 0) {
      var unit = this.banner.length > 8 ? 3 : 4;
      var bw = textWidth(this.banner, unit);
      g.globalAlpha = clamp(this.bannerT / 14, 0, 1);
      g.fillStyle = '#0d0814';
      g.fillRect(snap2(180 - bw / 2 - 8), snap2(150 - 8), snap2(bw + 16), snap2(7 * unit + 16));
      drawText(g, this.banner, 180 - bw / 2, 150, '#ffe08a', unit, true);
      g.globalAlpha = 1;
    }
    if (this.stageClear) {
      drawText(g, 'STAGE CLEAR', 180 - textWidth('STAGE CLEAR', 4) / 2, 180, '#ffd23f', 4, true);
      drawText(g, 'COINS ' + this.coinsGot, 180 - textWidth('COINS ' + this.coinsGot, 2) / 2, 220, '#fff3d0', 2, true);
    }
    if (this.gameOver) {
      g.fillStyle = 'rgba(8,4,14,0.55)';
      g.fillRect(0, 0, W, H);
      drawText(g, 'GAME OVER', 180 - textWidth('GAME OVER', 5) / 2, 190, '#ff5a7a', 5, true);
      drawText(g, 'SCORE ' + Math.round(this.score), 180 - textWidth('SCORE ' + Math.round(this.score), 3) / 2, 250, '#fff3d0', 3, true);
    }
  };

  /* ---------------------------------------------------------------- register */
  function classicDemoFrames() {
    var frames = [];
    for (var t = 0; t < 60 * 40; t += 5) {
      var jump = (t % 90) < 26;
      frames.push({ t: Math.round(t / 60 * 1000) / 1000, input: { left: false, right: false, up: false, down: false, a: jump, b: (t % 300) < 60, c: false } });
    }
    return frames;
  }

  window.MY_ARCADE_GAMES = window.MY_ARCADE_GAMES || [];
  window.MY_ARCADE_GAMES.push({
    id: 'pixel-dungeon-runner',
    genre: 'CLASSIC',
    title: '픽셀 던전 러너',
    tagline: '이단점프로 함정을 넘고 코인을 쓸어담아 골렘을 쓰러뜨려라',
    accent: '#9fe8ff',
    sticker: {
      controls: 'A/위 = 점프, 공중에서 한 번 더 = 이단점프 · 보스전에서 좌우 이동과 B(단검 투척)',
      secrets: [
        '코인을 연속으로 먹으면 콤보 보너스가 붙는다.',
        '슬라임은 밟아서, 박쥐는 단검으로 잡는다.',
        '골렘의 돌은 떨어지기 전 그림자를 보고 피한다. 웨이브는 점프로 넘긴다.'
      ]
    },
    demoFrames: classicDemoFrames(),
    create: function (canvas, bridge) { return new ClassicGame(canvas, bridge); }
  });

})();
