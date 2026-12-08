/* ============================================================================
   IRON FIST 199X  —  MY ARCADE / FIGHTING
   100% original pixel fighter. Vanilla JS, no deps, no external assets.
   Logical playfield 360x480. All art is rasterised at 180x240 and upscaled x2
   so every sprite sits on a true 2px pixel grid (16-bit arcade look).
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

  /* --------------------------------------------------------- fighter rig
     Joint-based pose -> rasterised pixel sprite, cached per pose signature.   */
  var RIG_W = 76, RIG_H = 76, RIG_ANCHOR_X = 38, RIG_ANCHOR_Y = 70;

  function rot(deg) { var r = deg * Math.PI / 180; return { x: Math.cos(r), y: Math.sin(r) }; }

  /* Hand-authored head patterns (13x12). h hair, b headband, s skin,
     e eye, m mouth, w glint, n nose shade. Mirrored on the fly.            */
  var HEAD_ROWS = [
    '..hhhhhh...',
    '.hhhhhhhh..',
    '.hhhhhhhhh.',
    '.hhhhssssss',
    '.hhbbbbbbb.',
    '.hsssssssss',
    '.hssseessss',
    '.hsssssnss.',
    '..ssssmms..',
    '...sssss...'
  ];
  var HEAD_HURT = [
    '..hhhhhh...',
    '.hhhhhhhh..',
    '.hhhhhhhhh.',
    '.hhhhssssss',
    '.hhbbbbbbb.',
    '.hsssssssss',
    '.hssesesss.',
    '.hsssssnss.',
    '..ssssmms..',
    '...sssss...'
  ];
  var HEAD_KO = [
    '..hhhhhh...',
    '.hhhhhhhh..',
    '.hhhhhhhhh.',
    '.hhhhssssss',
    '.hhssssssss',
    '.hssessesss',
    '.hsssssssss',
    '.hsssssnss.',
    '..ssssmms..',
    '...sssss...'
  ];

  function stampHead(P, rows, x, y, face, pal) {
    var colOf = { 'h': pal.hair, 'b': pal.band, 's': pal.skin, 'e': pal.ink, 'm': shadeColor(pal.skin, 0.55), 'n': shadeColor(pal.skin, 0.78) };
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r];
      for (var c = 0; c < row.length; c++) {
        var ch = row.charAt(c);
        if (ch === '.' || ch === ' ') continue;
        var cc = colOf[ch];
        if (!cc) continue;
        var px = face > 0 ? x + c : x + (row.length - 1 - c);
        P.set(px, y + r, cc);
      }
    }
  }

  /* Builds one pose of a fighter as a layered pixel sprite:
       layer 1  rear leg / rear arm (darkened fill)
       layer 2  torso, gi, belt, sash
       layer 3  head, hair, headband, face
       layer 4  front leg / front arm
     Each part is stamped with its own dark rim first, so parts separate like
     hand-drawn 16-bit art instead of melting into one silhouette.           */
  function buildFighterSprite(def, pose, face) {
    var pal = def.pal;
    var P = new PixelGrid(RIG_W, RIG_H);
    var ox = RIG_ANCHOR_X, oy = RIG_ANCHOR_Y;
    var INK = pal.ink;
    function pt(x, y) { return { x: ox + x * face, y: oy + y }; }
    function T(ax, ay, aw, bx, by, bw, c) { var a = pt(ax, ay), b = pt(bx, by); P.taper(a.x, a.y, aw, b.x, b.y, bw, c); }
    function B(x, y, w, c) { var p = pt(x, y); P.block(p.x, p.y, w, c); }
    function R(x, y, w, h, c) {
      var p = pt(x, y);
      if (face > 0) P.rect(p.x, p.y, w, h, c);
      else P.rect(p.x - w + 1, p.y, w, h, c);
    }
    function D(x, y, r, c) { var p = pt(x, y); P.disc(p.x, p.y, r, c); }
    // rimmed primitives (own dark border -> internal separation)
    function TL(ax, ay, aw, bx, by, bw, c) { T(ax, ay, aw + 2, bx, by, bw + 2, INK); T(ax, ay, aw, bx, by, bw, c); }
    function V(ax, ay, aw, bx, by, bw, c) { var a = pt(ax, ay), b = pt(bx, by); P.vtaper(a.x, a.y, aw, b.x, b.y, bw, c); }
    function VL(ax, ay, aw, bx, by, bw, c) { V(ax, ay, aw + 2, bx, by, bw + 2, INK); V(ax, ay, aw, bx, by, bw, c); }
    function BL(x, y, w, c) { B(x, y, w + 2, INK); B(x, y, w, c); }
    function RL(x, y, w, h, c) { R(x - 1, y - 1, w + 2, h + 2, INK); R(x, y, w, h, c); }
    function DL(x, y, r, c) { D(x, y, r + 1, INK); D(x, y, r, c); }

    var p = pose;
    var hipY = -30 + (p.bob || 0) + (p.crouch || 0);
    var lean = p.lean || 0;
    var tv = rot(lean - 90);
    var neck = { x: tv.x * 19, y: hipY + tv.y * 19 };
    var headC = { x: neck.x + tv.x * 10 + (p.headX || 0), y: neck.y + tv.y * 10 + (p.headY || 0) };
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
      return { ft: ft, kn: kn };
    }
    var aF = arm(shF, p.armF[0], p.armF[1]);
    var aR = arm(shR, p.armR[0], p.armR[1]);
    var lF = leg(hipF, p.legF[0], p.legF[1]);
    var lR = leg(hipR, p.legR[0], p.legR[1]);

    var rearCloth = shadeColor(pal.cloth, 0.66);
    var rearSkin = shadeColor(pal.skin, 0.72);
    var rearPants = shadeColor(pal.pants, 0.66);

    // ---------------- rear leg
    TL(hipR.x, hipR.y, 9, lR.kn.x, lR.kn.y, 7, rearPants);
    TL(lR.kn.x, lR.kn.y, 7, lR.ft.x, lR.ft.y, 6, rearPants);
    RL(lR.ft.x - 3, lR.ft.y - 2, 10, 5, pal.boot);
    // ---------------- rear arm
    TL(shR.x, shR.y, 6, aR.el.x, aR.el.y, 5, rearCloth);
    TL(aR.el.x, aR.el.y, 5, aR.hd.x, aR.hd.y, 4, rearSkin);
    BL(aR.hd.x, aR.hd.y, 5, shadeColor(pal.wrap, 0.7));

    // ---------------- torso
    var waist = { x: tv.x * -2, y: hipY + 2 };
    VL(waist.x, waist.y, 12, neck.x, neck.y, 17, pal.cloth);
    // shoulder caps
    DL(shF.x + 1, shF.y + 1, 4, pal.cloth);
    DL(shR.x - 1, shR.y + 1, 4, rearCloth);
    // gi lapel
    T(neck.x + 5, neck.y + 1, 3, neck.x + 1, neck.y + 14, 2, pal.trim);
    T(neck.x - 5, neck.y + 1, 3, neck.x - 5, neck.y + 14, 2, shadeColor(pal.cloth, 0.55));
    // chest emblem
    B(neck.x + 5, neck.y + 9, 3, pal.accent);
    // belt + knot + tails
    RL(-6, hipY + 2, 12, 4, pal.belt);
    B(1, hipY + 3, 3, pal.buckle);
    T(-1, hipY + 5, 3, -4, hipY + 15 + (p.sash || 0), 2, pal.belt);
    T(-4, hipY + 7, 2, -8, hipY + 17 + (p.sash || 0) * 1.3, 2, shadeColor(pal.belt, 0.78));
    // gi skirt flaps
    TL(-6, hipY + 4, 5, -7, hipY + 13, 5, pal.cloth);
    TL(2, hipY + 4, 5, 4, hipY + 12, 4, shadeColor(pal.cloth, 0.82));

    // ---------------- head
    var hx = headC.x, hy = headC.y;
    // neck
    TL(hx - 2, hy + 8, 6, hx - 1, hy + 11, 6, shadeColor(pal.skin, 0.85));
    // hair behind (style accessory)
    if (pal.hairStyle === 'topknot') {
      D(hx - 2, hy - 8, 3.2, pal.hair);
      T(hx - 2, hy - 7, 3, hx - 6, hy - 3, 2, pal.hair);
      R(hx - 4, hy - 10, 5, 2, shadeColor(pal.hair, 1.7));
    } else if (pal.hairStyle === 'pony') {
      T(hx - 5, hy - 4, 4, hx - 10, hy + 2 + (p.sash || 0) * 0.5, 3, pal.hair);
      T(hx - 9, hy, 3, hx - 12, hy + 9 + (p.sash || 0) * 0.6, 2, shadeColor(pal.hair, 1.4));
    } else {
      T(hx - 5, hy - 3, 3, hx - 8, hy, 2, pal.hair);
      R(hx - 4, hy - 7, 6, 2, shadeColor(pal.hair, 1.5));
    }
    // hand-authored head
    var hrows = HEAD_ROWS;
    if (p.mood === 1) hrows = HEAD_HURT;
    else if (p.mood === 2) hrows = HEAD_KO;
    stampHead(P, hrows, Math.round(ox + hx * face - 5), Math.round(oy + hy - 5), face, pal);
    // headband tails behind the head
    T(hx - 7, hy - 2, 3, hx - 11, hy + 2 + (p.sash || 0) * 0.5, 2, pal.band);
    T(hx - 10, hy + 1, 2, hx - 13, hy + 7 + (p.sash || 0) * 0.7, 2, shadeColor(pal.band, 0.75));

    // ---------------- front leg
    TL(hipF.x, hipF.y, 10, lF.kn.x, lF.kn.y, 8, pal.pants);
    TL(lF.kn.x, lF.kn.y, 8, lF.ft.x, lF.ft.y, 6, pal.pants);
    RL(lF.ft.x - 3, lF.ft.y - 2, 11, 5, pal.boot);
    R(lF.ft.x + 2, lF.ft.y + 2, 5, 2, pal.soul);       // sole
    // ---------------- front arm
    TL(shF.x, shF.y, 8, aF.el.x, aF.el.y, 6, pal.cloth);
    TL(aF.el.x, aF.el.y, 6, aF.hd.x, aF.hd.y, 5, pal.skin);
    RL(aF.el.x - 2, aF.el.y - 2, 5, 3, pal.trim);
    BL(aF.hd.x, aF.hd.y, 6, pal.wrap);

    return P.compose(INK, 0.78);
  }

  function poseKey(pose) {
    return [pose.bob, pose.lean, pose.crouch, pose.headX, pose.headY, pose.sash, pose.mood,
      pose.armF[0], pose.armF[1], pose.armR[0], pose.armR[1],
      pose.legF[0], pose.legF[1], pose.legR[0], pose.legR[1]].join(',');
  }

  function SpriteCache() { this.map = {}; this.count = 0; }
  SpriteCache.prototype.get = function (def, pose, face) {
    var k = def.id + '|' + (face > 0 ? 1 : -1) + '|' + poseKey(pose);
    var s = this.map[k];
    if (!s) {
      var base = buildFighterSprite(def, pose, face);
      s = { img: base, white: tintCanvas(base, '#fff8e0') };
      this.map[k] = s; this.count++;
    }
    return s;
  };

  /* ------------------------------------------------------------- POSE TABLE */
  var P = { deg: 0 };
  function pose(o) {
    var d = {
      bob: 0, lean: 0, crouch: 0, headX: 0, headY: 0, sash: 0, mood: 0,
      armF: [55, -30], armR: [125, -70],
      legF: [75, 92], legR: [105, 80]
    };
    for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) d[k] = o[k];
    return d;
  }
  // cache-friendly static poses
  var POSES = {
    idle0: pose({ bob: 0, lean: 3, sash: 0, armF: [52, -34], armR: [124, -74], legF: [74, 92], legR: [106, 80] }),
    idle1: pose({ bob: 1, lean: 3, sash: 1, armF: [49, -30], armR: [121, -70], legF: [72, 92], legR: [108, 80] }),
    walk0: pose({ bob: 0, lean: 6, sash: 2, armF: [64, -20], armR: [110, -60], legF: [58, 86], legR: [122, 74] }),
    walk1: pose({ bob: 1, lean: 6, sash: 0, armF: [44, -44], armR: [138, -86], legF: [92, 86], legR: [92, 88] }),
    block: pose({ bob: 1, lean: -5, armF: [78, -78], armR: [104, -104], legF: [78, 92], legR: [102, 82] }),
    crouch: pose({ crouch: 9, lean: 10, armF: [58, -46], armR: [120, -80], legF: [46, 118], legR: [132, 52] }),
    hurt: pose({ bob: 0, lean: -16, headX: -2, mood: 1, armF: [110, 40], armR: [150, 30], legF: [92, 92], legR: [78, 76] }),
    down: pose({ crouch: 27, lean: -48, headX: -4, mood: 2, armF: [150, 20], armR: [175, -10], legF: [18, 96], legR: [150, 60] }),
    win: pose({ bob: -1, lean: -6, armF: [-88, -42], armR: [130, -60], legF: [80, 90], legR: [100, 82] }),
    atk1_0: pose({ lean: -4, armF: [96, 36], armR: [128, -50], legF: [80, 92], legR: [100, 82] }),
    atk1_1: pose({ lean: 8, armF: [2, 0], armR: [140, -40], legF: [64, 88], legR: [112, 86] }),
    atk1_2: pose({ lean: 7, armF: [6, -4], armR: [138, -44], legF: [66, 88], legR: [110, 86] }),
    atk2_0: pose({ lean: -14, armF: [122, 44], armR: [150, -30], legF: [84, 92], legR: [96, 78] }),
    atk2_1: pose({ lean: 14, armF: [6, 2], armR: [134, -34], legF: [56, 84], legR: [118, 92] }),
    atk2_2: pose({ lean: 16, armF: [8, 2], armR: [130, -30], legF: [54, 82], legR: [120, 94] }),
    kick_0: pose({ lean: -8, armF: [96, 20], armR: [150, -20], legF: [62, 40], legR: [100, 84] }),
    kick_1: pose({ lean: -16, armF: [110, 10], armR: [160, -30], legF: [-8, -4], legR: [96, 82] }),
    special_0: pose({ lean: -10, crouch: 4, armF: [130, 30], armR: [168, -10], legF: [56, 66], legR: [126, 74] }),
    special_1: pose({ lean: 22, armF: [86, 24], armR: [120, -70], legF: [-14, 2], legR: [140, 44] }),
    parry: pose({ bob: 1, lean: -9, armF: [86, -96], armR: [110, -118], legF: [78, 92], legR: [102, 80] }),
    ko: pose({ crouch: 29, lean: -52, headX: -5, mood: 2, armF: [160, 10], armR: [178, -20], legF: [12, 92], legR: [156, 52] })
  };

  /* ------------------------------------------------------------- characters */
  var CHARS = [
    {
      id: 'taesan', name: 'TAESAN', title: 'MOUNTAIN BREAKER', accent: '#e0a23a',
      hp: 108, speed: 1.9, reach: 1.04, power: 1.18, style: 'HEAVY',
      pal: { skin: '#e2a878', ink: '#1c1218', cloth: '#2f7d5a', pants: '#1b4534', trim: '#d99b34',
        belt: '#d99b34', buckle: '#f7dd92', accent: '#ffcf6b', wrap: '#f0e3c2', boot: '#241a20',
        soul: '#8a7f72', hair: '#1c1218', band: '#d94f3a', hairStyle: 'topknot' },
      blurb: ['SLOW BUT THE', 'HARDEST HITTER.']
    },
    {
      id: 'sera', name: 'SERA', title: 'RED COMET', accent: '#e2455f',
      hp: 92, speed: 2.7, reach: 0.96, power: 0.92, style: 'SPEED',
      pal: { skin: '#f2c69c', ink: '#181018', cloth: '#c3334b', pants: '#e3d8c4', trim: '#2b2b4a',
        belt: '#2b2b4a', buckle: '#9fd0e0', accent: '#ffe08a', wrap: '#fdf3dd', boot: '#2b2233',
        soul: '#8f8577', hair: '#1d1620', band: '#f2f0e4', hairStyle: 'pony' },
      blurb: ['FASTEST HANDS', 'IN THE ROW.']
    },
    {
      id: 'nox', name: 'NOX', title: 'THE MASKED ONE', accent: '#8f7bd8',
      hp: 100, speed: 2.3, reach: 1.0, power: 1.0, style: 'ALL ROUND',
      pal: { skin: '#c9a184', ink: '#141020', cloth: '#4b3f74', pants: '#3a3059', trim: '#b23a55',
        belt: '#b23a55', buckle: '#e6e0f0', accent: '#b9a6ff', wrap: '#ded7ee', boot: '#1d1828',
        soul: '#7d7488', hair: '#241f33', band: '#7fe0c0', hairStyle: 'crop' },
      blurb: ['READS YOUR', 'NEXT MOVE.']
    }
  ];

  /* ====================== game logic starts here ======================= */
  var MOVE = {
    weak: { dmg: 7, startup: 4, active: 3, recover: 8, reach: 44, stun: 13, hitstop: 4, shake: 3, sfx: 'hit1' },
    strong: { dmg: 15, startup: 9, active: 4, recover: 17, reach: 56, stun: 22, hitstop: 7, shake: 7, sfx: 'hit2' },
    low: { dmg: 9, startup: 5, active: 3, recover: 11, reach: 48, stun: 16, hitstop: 5, shake: 4, sfx: 'hit1' },
    special: { dmg: 26, startup: 7, active: 16, recover: 22, reach: 120, stun: 40, hitstop: 11, shake: 11, sfx: 'special' }
  };

  function Fighter(cfg, isPlayer) {
    this.cfg = cfg;
    this.isPlayer = isPlayer;
    this.maxHp = cfg.hp;
    this.hp = cfg.hp;
    this.meter = 0;
    this.x = 0; this.vx = 0;
    this.face = 1;
    this.state = 'idle';
    this.t = 0;
    this.anim = 0;
    this.attack = null;
    this.hurtT = 0;
    this.stunT = 0;
    this.blocking = false;
    this.guardT = 99;
    this.flash = 0;
    this.combo = 0;
    this.comboT = 0;
    this.wins = 0;
    this.downT = 0;
    this.prev = {};
  }
  Fighter.prototype.reset = function (x, face) {
    this.hp = this.maxHp; this.meter = 0; this.x = x; this.vx = 0; this.face = face;
    this.state = 'idle'; this.t = 0; this.anim = 0; this.attack = null; this.hurtT = 0;
    this.stunT = 0; this.blocking = false; this.guardT = 99; this.flash = 0;
    this.combo = 0; this.comboT = 0; this.downT = 0;
  };
  Fighter.prototype.bodyBox = function () {
    return { x: this.x - 16, y: FEET_Y - 100, w: 32, h: 100 };
  };
  Fighter.prototype.canAct = function () {
    return this.state !== 'hurt' && this.state !== 'down' && this.state !== 'win' &&
      this.state !== 'ko' && this.stunT <= 0 && !this.attack;
  };

  function FightingGame(canvas, bridge) {
    this.canvas = canvas || null;
    this.bridge = bridge || {};
    this.buf = document.createElement('canvas');
    this.buf.width = AW; this.buf.height = AH;
    this.ctx2 = this.buf.getContext('2d');
    this.sprites = new SpriteCache();
    this.fx = new FX();
    this.rng = makeRng(12345);
    this.frame = 0;
    this.prevInput = {};
    this.score = 0;
    this.gameOver = false;
    this.destroyed = false;
    this.shake = 0; this.shakeX = 0; this.shakeY = 0;
    this.hitstop = 0;
    this.flashWhite = 0;
    this.slowmo = 0;
    this.banner = null;
    this.bannerT = 0;
    this.time = 0;
    this.phase = 'select';
    this.phaseT = 0;
    this.selIdx = 0;
    this.matchRound = 1;
    this.roundWins = [0, 0];
    this.roundTime = 30 * 60;
    this.timer = this.roundTime;
    this.crowd = [];
    this.skyline = [];
    this.seed = 1;
    this.buildStage(1);
    this.players = [new Fighter(CHARS[0], true), new Fighter(CHARS[1], false)];
    this.players[0].x = 132; this.players[1].x = 228;
    this.players[0].face = 1; this.players[1].face = -1;
    this.fillCrowd(1);
  }
  FightingGame.prototype.buildStage = function (seed) {
    var r = makeRng(seed * 977 + 13);
    this.skyline = [];
    for (var i = 0; i < 26; i++) {
      this.skyline.push({
        x: i * 15 + r() * 6 - 12, w: 10 + r() * 12, h: 26 + r() * 62,
        col: r() < 0.5 ? '#241a3a' : '#2d2046',
        win: Math.floor(r() * 6) + 2, wc: r() < 0.4 ? '#ffcf6b' : '#7fe0c0'
      });
    }
  };
  FightingGame.prototype.fillCrowd = function (seed) {
    var r = makeRng(seed * 331 + 7);
    this.crowd = [];
    var i;
    for (i = 0; i < 15; i++) {   // back row, smaller and darker
      this.crowd.push({
        x: i * 25 + r() * 10, h: 15 + r() * 8, w: 7 + (r() * 2 | 0), ph: r() * 6.28,
        arm: r() < 0.2, back: true,
        col: ['#160f22', '#1a1226'][(r() * 2) | 0]
      });
    }
    for (i = 0; i < 13; i++) {   // front row
      this.crowd.push({
        x: 6 + i * 28 + r() * 9, h: 24 + r() * 10, w: 10 + (r() * 3 | 0), ph: r() * 6.28,
        arm: r() < 0.35, back: false,
        col: ['#0d0914', '#120c1c', '#180f20'][(r() * 3) | 0]
      });
    }
  };

  FightingGame.prototype.start = function (seed) {
    this.seed = (seed === undefined || seed === null) ? ((Math.random() * 1e9) | 0) : (seed | 0);
    this.rng = makeRng(this.seed || 1);
    this.buildStage(this.seed);
    this.fillCrowd(this.seed);
    this.frame = 0; this.score = 0; this.gameOver = false;
    this.phase = 'select'; this.phaseT = 0;
    this.selIdx = 0;
    this.matchRound = 1;
    this.roundWins = [0, 0];
    this.hitstop = 0; this.shake = 0; this.flashWhite = 0; this.slowmo = 0;
    this.banner = null; this.bannerT = 0;
    this.fx.clear();
    this.timer = this.roundTime;
    this.players[0] = new Fighter(CHARS[this.selIdx], true);
    this.players[1] = new Fighter(CHARS[(this.selIdx + 1) % CHARS.length], false);
    this.players[0].x = 132; this.players[1].x = 228;
    this.players[0].face = 1; this.players[1].face = -1;
    this.sprites = new SpriteCache();
    this.prevInput = {};
    this.selAutoT = 0;
  };

  FightingGame.prototype.getDebugState = function () {
    return {
      score: Math.round(this.score),
      lives: Math.max(0, 2 - this.roundWins[1]),
      gameOver: this.gameOver,
      frame: this.frame
    };
  };

  FightingGame.prototype.destroy = function () {
    this.destroyed = true;
    this.fx.clear();
    this.sprites = new SpriteCache();
  };

  FightingGame.prototype.sfx = function (n) {
    if (this.bridge && typeof this.bridge.playSfx === 'function') {
      try { this.bridge.playSfx(n); } catch (e) { /* audio optional */ }
    }
  };
  FightingGame.prototype.buzz = function (ms) {
    if (this.bridge && typeof this.bridge.vibrate === 'function') {
      try { this.bridge.vibrate(ms); } catch (e) { /* haptics optional */ }
    }
  };
  FightingGame.prototype.addScore = function (n) {
    if (!isFinite(n) || n === 0) return;
    if (this.gameOver) return;
    this.score += n;
    if (this.bridge && typeof this.bridge.addScore === 'function') {
      try { this.bridge.addScore(n); } catch (e) { /* scoring optional */ }
    }
  };
  function pressed(now, prev, k) { return !!now[k] && !prev[k]; }

  /* ------------------------------------------------------------------ update */
  FightingGame.prototype.update = function (dt) {
    if (this.destroyed || this.gameOver) return;
    if (!isFinite(dt) || dt <= 0) dt = 1 / 60;
    if (dt > 0.5) dt /= 1000;                 // tolerate ms-based dt
    dt = clamp(dt, 1 / 240, 1 / 30);
    var step = dt * 60;                        // frames of 1/60 s
    this.frame++;
    this.time += dt;
    var inp = {};
    if (this.bridge && typeof this.bridge.getInput === 'function') {
      try { inp = this.bridge.getInput() || {}; } catch (e) { inp = {}; }
    }
    var prev = this.prevInput;
    this.phaseT += step;

    // screen shake decay always runs
    this.shake *= Math.pow(0.86, step);
    if (this.shake < 0.2) this.shake = 0;
    var t = this.frame * 12.9898;
    this.shakeX = Math.sin(t) * this.shake;
    this.shakeY = Math.cos(t * 1.7) * this.shake;
    if (this.flashWhite > 0) this.flashWhite = Math.max(0, this.flashWhite - step * 0.08);
    this.fx.update();
    if (this.bannerT > 0) this.bannerT -= step;

    if (this.hitstop > 0) {
      this.hitstop -= step;
      this.prevInput = inp;
      return;
    }

    if (this.phase === 'select') { this.updateSelect(inp, prev, step); this.prevInput = inp; return; }
    if (this.phase === 'intro') {
      if (this.phaseT > 70) { this.phase = 'fight'; this.phaseT = 0; this.banner = 'FIGHT!'; this.bannerT = 50; this.sfx('fight'); }
      this.prevInput = inp;
      return;
    }
    if (this.phase === 'fight') { this.updateFight(inp, prev, step); this.prevInput = inp; return; }
    if (this.phase === 'ko' || this.phase === 'roundend') {
      this.updateFight(inp, prev, step, true);
      if (this.phaseT > (this.phase === 'ko' ? 80 : 60)) {
        this.phaseT = 0;
        if (this.phase === 'ko') { this.finishRound(); }
        else { this.nextRound(); }
      }
      this.prevInput = inp;
      return;
    }
    if (this.phase === 'matchover') {
      if (this.phaseT > 110) {
        this.gameOver = true;
        if (this.bridge && typeof this.bridge.onGameOver === 'function') {
          try { this.bridge.onGameOver(Math.round(this.score)); } catch (e) { /* ignore */ }
        }
      }
      this.prevInput = inp;
    }
  };

  FightingGame.prototype.updateSelect = function (inp, prev, step) {
    this.selAutoT = (this.selAutoT || 0) + step;
    if (pressed(inp, prev, 'left')) { this.selIdx = (this.selIdx + CHARS.length - 1) % CHARS.length; this.sfx('move'); }
    if (pressed(inp, prev, 'right')) { this.selIdx = (this.selIdx + 1) % CHARS.length; this.sfx('move'); }
    if (pressed(inp, prev, 'a') || pressed(inp, prev, 'b') || pressed(inp, prev, 'c') || this.selAutoT > 150) {
      this.confirmSelect();
    }
  };
  FightingGame.prototype.confirmSelect = function () {
    this.players[0] = new Fighter(CHARS[this.selIdx], true);
    this.players[1] = new Fighter(CHARS[(this.selIdx + 1 + ((this.rng() * 2) | 0)) % CHARS.length], false);
    if (this.players[1].cfg.id === this.players[0].cfg.id) this.players[1] = new Fighter(CHARS[(this.selIdx + 1) % CHARS.length], false);
    this.players[0].x = 132; this.players[1].x = 228;
    this.players[0].face = 1; this.players[1].face = -1;
    this.phase = 'intro'; this.phaseT = 0;
    this.banner = 'ROUND 1'; this.bannerT = 70;
    this.matchRound = 1; this.roundWins = [0, 0];
    this.timer = this.roundTime;
    this.sfx('start');
  };

  FightingGame.prototype.updateFight = function (inp, prev, step, frozen) {
    var pl = this.players[0], en = this.players[1];
    // timer
    if (!frozen) {
      this.timer -= step;
      if (this.timer <= 0) { this.timer = 0; this.endRound('time'); return; }
    }
    // player control
    var pInput = frozen ? {} : inp;
    var pPrev = frozen ? {} : prev;
    this.control(pl, pInput, pPrev, step, false);
    this.aiControl(en, pl, step);
    this.stepFighter(pl, en, step);
    this.stepFighter(en, pl, step);
    // push apart
    var dx = en.x - pl.x;
    var minD = 34;
    if (Math.abs(dx) < minD) {
      var push = (minD - Math.abs(dx)) * 0.5 * (dx >= 0 ? 1 : -1);
      pl.x -= push; en.x += push;
    }
    pl.x = clamp(pl.x, 74, 286 - 0);
    en.x = clamp(en.x, 74, 286);
    // facing
    if (!pl.attack && pl.state !== 'hurt') pl.face = (en.x >= pl.x) ? 1 : -1;
    if (!en.attack && en.state !== 'hurt') en.face = (pl.x >= en.x) ? 1 : -1;
    // combo decay
    [pl, en].forEach(function (f) {
      if (f.comboT > 0) { f.comboT -= step; if (f.comboT <= 0) f.combo = 0; }
    });
    // KO check
    if (pl.hp <= 0 || en.hp <= 0) this.endRound('ko');
  };

  FightingGame.prototype.control = function (f, inp, prev, step, isAI) {
    if (f.stunT > 0) { f.stunT -= step; f.state = f.stunT > 0 ? 'hurt' : 'idle'; }
    if (f.hurtT > 0) f.hurtT -= step;
    if (f.flash > 0) f.flash = Math.max(0, f.flash - step * 0.12);
    if (f.attack) {
      f.attack.f += step;
      var mv = MOVE[f.attack.type];
      var total = mv.startup + mv.active + mv.recover;
      if (f.attack.f > total) { f.attack = null; f.state = 'idle'; }
      f.x += f.vx * step;
      f.vx *= Math.pow(0.82, step);
      return;
    }
    if (f.state === 'hurt' || f.state === 'down' || f.state === 'ko' || f.state === 'win') {
      f.x += f.vx * step; f.vx *= Math.pow(0.8, step);
      if (f.state === 'down' && f.downT > 0) { f.downT -= step; if (f.downT <= 0) { f.state = 'idle'; } }
      return;
    }
    var back = f.face > 0 ? 'left' : 'right';
    var fwd = f.face > 0 ? 'right' : 'left';
    var blockingNow = !!inp[back];
    if (blockingNow && !f.blocking) f.guardT = 0;
    f.blocking = blockingNow;
    if (!blockingNow) f.guardT = 99; else f.guardT += step;

    var moving = false;
    if (!blockingNow) {
      if (inp[fwd]) { f.x += f.cfg.speed * step; moving = true; }
      if (inp[back] && !blockingNow) { }
      if (inp[back]) { f.x -= f.cfg.speed * 0.78 * step; moving = true; }
      if (inp.up) { /* no jump: 2D plane */ }
    }
    f.x = clamp(f.x, 70, 290);
    var blocked = blockingNow;
    f.state = blocked ? 'block' : (moving ? 'walk' : 'idle');
    if (blocked) f.state = 'block';

    // attacks
    var canAtk = !blocked;
    if (canAtk && pressed(inp, prev, 'c') && f.meter >= 100) {
      f.meter -= 100; this.startAttack(f, 'special'); return;
    }
    if (canAtk && pressed(inp, prev, 'b')) { this.startAttack(f, 'strong'); return; }
    if (canAtk && pressed(inp, prev, 'a')) { this.startAttack(f, inp.down ? 'low' : 'weak'); return; }
    f.anim += step * (moving ? 0.22 : 0.09);
  };

  FightingGame.prototype.startAttack = function (f, type) {
    f.attack = { type: type, f: 0, hit: false, whiffed: false };
    f.state = 'attack';
    f.vx = type === 'special' ? 2.4 * f.face : (type === 'strong' ? 0.9 * f.face : 0.4 * f.face);
    this.sfx(type === 'special' ? 'special' : 'swing');
    if (type === 'special') { f.meter = 0; this.fx.ring(f.x + 12 * f.face, FEET_Y - 62, '#ffe08a', 6); this.flashWhite = 0.5; }
  };

  FightingGame.prototype.stepFighter = function (f, o, step) {
    if (!f.attack) return;
    var mv = MOVE[f.attack.type];
    var atk = f.attack;
    var bodyStart = mv.startup, bodyEnd = mv.startup + mv.active;
    if (atk.f >= bodyStart && atk.f <= bodyEnd && !atk.hit) {
      var hitX = f.x + (mv.reach * f.cfg.reach) * f.face;
      var ob = o.bodyBox();
      var reachBox = { x: Math.min(f.x, hitX) - 12, w: Math.abs(hitX - f.x) + 24, y: FEET_Y - 96, h: 96 };
      if (ob.x < reachBox.x + reachBox.w && ob.x + ob.w > reachBox.x &&
          ob.y < reachBox.y + reachBox.h && ob.y + ob.h > reachBox.y) {
        atk.hit = true;
        this.resolveHit(f, o, mv, hitX);
      }
    }
    if (atk.f > bodyEnd && !atk.hit && !atk.whiffed) atk.whiffed = true;
  };

  FightingGame.prototype.resolveHit = function (att, def, mv, hitX) {
    var isParry = false;
    var facingAttacker = (att.x > def.x) ? (def.face > 0) : (def.face < 0);
    var guarding = def.blocking && def.state === 'block' && facingAttacker && mv.type !== 'special';
    if (guarding && def.guardT <= 9 && def.meter >= 0) isParry = true;

    var contactX = clamp(hitX, def.x - 14, def.x + 14);
    var contactY = FEET_Y - 60;

    if (isParry) {
      this.hitstop = 12;
      this.shake = 8;
      this.flashWhite = 0.85;
      def.meter = Math.min(100, def.meter + 26);
      att.stunT = 34; att.state = 'hurt'; att.attack = null; att.vx = -2.2 * att.face;
      def.combo = 0;
      this.fx.spark(contactX, contactY, 16, this.rng, { colors: ['#ffffff', '#b9f2ff', '#7fe0c0'], speed: 4 });
      this.fx.ring(contactX, contactY, '#b9f2ff', 6);
      this.banner = 'PARRY!'; this.bannerT = 45;
      this.addScore(320);
      this.sfx('parry'); this.buzz(40);
      return;
    }

    var dmg = Math.round(mv.dmg * att.cfg.power * (guarding ? 0.16 : 1));
    if (def.state === 'down') dmg = Math.round(dmg * 0.5);
    def.hp = Math.max(0, def.hp - dmg);
    def.flash = 1;
    def.meter = Math.min(100, def.meter + (guarding ? 2 : 5));
    att.meter = Math.min(100, att.meter + (att.attack && att.attack.type === 'special' ? 0 : 6));

    this.hitstop = guarding ? Math.round(mv.hitstop * 0.6) : mv.hitstop;
    this.shake = guarding ? mv.shake * 0.5 : mv.shake;
    var n = guarding ? 5 : (mv.type === 'special' ? 22 : 12);
    this.fx.spark(contactX, contactY + (this.rng() * 10 - 5), n, this.rng, {
      colors: this.rng() < 0.5 ? ['#fff7c0', '#ffd23f', '#ff7a2f'] : ['#ffffff', '#ffd0d0', '#ff3d5a'],
      speed: guarding ? 1.6 : 3.4
    });
    this.fx.dust(contactX, FEET_Y - 2, guarding ? 2 : 5, this.rng, att.face);
    if (!guarding) this.fx.ring(contactX, contactY, '#ffe08a', 4);

    if (guarding) {
      def.x -= 10 * (att.face > 0 ? -1 : 1) * 0.2;
      this.sfx('guard');
    } else {
      def.state = 'hurt';
      def.hurtT = mv.stun;
      def.stunT = mv.stun;
      def.attack = null;
      def.vx = (mv.type === 'special' ? 3.4 : 1.6) * att.face;
      def.x += 0;
      att.combo += 1;
      att.comboT = 70;
      this.sfx(mv.sfx);
      this.buzz(mv.type === 'special' ? 90 : 30);
      var bonus = att.combo > 1 ? (att.combo - 1) * 18 : 0;
      this.addScore(dmg * 12 + bonus);
      if (mv.type === 'special') {
        // launch
        def.state = 'down';
        def.downT = 42;
        this.slowmo = 24;
        this.flashWhite = 0.5;
      }
      if (def.hp <= 0) {
        def.state = 'down'; def.downT = 999;
        this.addScore(600);
      }
    }
  };

  FightingGame.prototype.aiControl = function (ai, pl, step) {
    ai.aiT = (ai.aiT || 0) - step;
    if (ai.aiT <= 0) {
      ai.aiT = 8 + this.rng() * 16;
      var d = Math.abs(pl.x - ai.x);
      var r = this.rng();
      ai.plan = 'idle';
      if (pl.attack && d < 80 && r < 0.42) ai.plan = 'block';
      else if (d > 78) ai.plan = 'approach';
      else if (d < 40) ai.plan = r < 0.3 ? 'back' : 'attack';
      else ai.plan = r < 0.62 ? 'attack' : (r < 0.8 ? 'approach' : 'block');
      if (ai.meter >= 100 && d < 110 && r < 0.5) ai.plan = 'special';
    }
    var inp = { left: false, right: false, up: false, down: false, a: false, b: false, c: false };
    var dirTo = (pl.x > ai.x) ? 'right' : 'left';
    var away = (dirTo === 'right') ? 'left' : 'right';
    var plan = ai.plan;
    if (plan === 'approach') inp[dirTo] = true;
    else if (plan === 'back') inp[away] = true;
    else if (plan === 'block') inp[away] = true;
    else if (plan === 'attack') {
      var d2 = Math.abs(pl.x - ai.x);
      if (d2 > 58) inp[dirTo] = true;
      else if (ai.aiAtkCd === undefined || ai.aiAtkCd <= 0) {
        var rr = this.rng();
        inp[rr < 0.62 ? 'a' : 'b'] = true;
        ai.aiAtkCd = 16 + this.rng() * 18;
      }
    } else if (plan === 'special') {
      inp.c = true;
    }
    if (ai.aiAtkCd > 0) ai.aiAtkCd -= step;
    this.control(ai, inp, ai.prevAi || {}, step, true);
    ai.prevAi = inp;
  };

  FightingGame.prototype.endRound = function (reason) {
    if (this.phase !== 'fight') return;
    var pl = this.players[0], en = this.players[1];
    var win;
    if (pl.hp <= 0 && en.hp <= 0) win = -1;
    else if (en.hp <= 0) win = 0;
    else if (pl.hp <= 0) win = 1;
    else win = (pl.hp > en.hp) ? 0 : (pl.hp < en.hp ? 1 : -1);
    this.lastWin = win;
    this.phase = 'ko'; this.phaseT = 0;
    this.banner = reason === 'time' ? 'TIME UP' : 'K.O.';
    this.bannerT = 60;
    this.slowmoT = 40;
    this.shake = 10;
    this.flashWhite = 0.7;
    this.sfx('ko');
    this.buzz(120);
    if (win === 0) { this.roundWins[0]++; this.addScore(1200); }
    else if (win === 1) { this.roundWins[1]++; }
    var loser = win === 0 ? en : (win === 1 ? pl : null);
    if (loser) { loser.state = 'down'; loser.downT = 999; }
    else { pl.state = 'down'; en.state = 'down'; }
    var winner = win === 0 ? pl : en;
    if (winner) winner.state = 'win';
    this.fx.spark(win === 0 ? en.x : pl.x, FEET_Y - 60, 26, this.rng, { speed: 4.5, life: 30 });
  };

  FightingGame.prototype.finishRound = function () {
    if (this.roundWins[0] >= 2 || this.roundWins[1] >= 2) {
      this.phase = 'matchover'; this.phaseT = 0;
      this.matchWon = this.roundWins[0] >= 2;
      this.banner = this.matchWon ? 'YOU WIN' : 'YOU LOSE';
      this.bannerT = 100;
      if (this.matchWon) this.addScore(2500);
      this.sfx(this.matchWon ? 'win' : 'lose');
    } else {
      this.phase = 'roundend'; this.phaseT = 0;
    }
  };

  FightingGame.prototype.nextRound = function () {
    this.matchRound++;
    var pl = this.players[0], en = this.players[1];
    var px = pl.x, ex = en.x;
    pl.reset(132, 1); en.reset(228, -1);
    this.timer = this.roundTime;
    this.phase = 'intro'; this.phaseT = 0;
    this.banner = 'ROUND ' + this.matchRound; this.bannerT = 70;
    this.fx.clear();
  };

  /* ------------------------------------------------------------------ RENDER */
  FightingGame.prototype.render = function (ctx) {
    if (!ctx) return;
    var g = this.ctx2;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, AW, AH);
    g.save();
    g.scale(0.5, 0.5);
    if (this.phase === 'select') this.drawSelect(g);
    else this.drawFight(g);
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

  var FLOOR_Y = 340, FEET_Y = 408, HORIZON_Y = 286;

  FightingGame.prototype.drawStage = function (g) {
    // ---- sky bands (sunset)
    var bands = ['#25123c', '#33144a', '#4a1852', '#6c2154', '#8f2f52', '#b6444c', '#d2624a', '#e88a4c'];
    for (var i = 0; i < bands.length; i++) {
      g.fillStyle = bands[i];
      g.fillRect(0, snap2(i * 34), W, 34);
    }
    // ---- sun with scanline cuts
    g.fillStyle = '#ffd36b';
    for (var sy = 0; sy < 96; sy += 4) {
      var half = Math.sqrt(Math.max(0, 46 * 46 - (sy - 48) * (sy - 48)));
      if (sy % 8 < 5) g.fillRect(snap2(88 - half), snap2(158 + sy), snap2(half * 2), 4);
    }
    // ---- far skyline
    for (var b = 0; b < this.skyline.length; b++) {
      var s2 = this.skyline[b];
      g.fillStyle = s2.col;
      g.fillRect(snap2(s2.x), snap2(HORIZON_Y - s2.h), snap2(s2.w), snap2(s2.h));
      var r = makeRng(b * 17 + 3);
      for (var wi = 0; wi < s2.win; wi++) {
        var wx = s2.x + 2 + r() * (s2.w - 4);
        var wy = HORIZON_Y - s2.h + 4 + r() * (s2.h - 8);
        if (r() < 0.75) { g.fillStyle = r() < 0.6 ? '#ffcf6b' : '#7fe0c0'; g.fillRect(snap2(wx), snap2(wy), 2, 2); }
      }
    }
    // ---- rooftop signboard with neon
    g.fillStyle = '#160d22';
    g.fillRect(snap2(176), 196, 176, 44);
    g.fillStyle = '#2b1a3a';
    g.fillRect(snap2(176), 196, 176, 2);
    var flick = (Math.sin(this.frame * 0.19) > -0.82) || (this.frame % 9 < 4);
    if (flick) {
      drawText(g, 'IRON FIST', 184, 202, '#ff5a7a', 3, true);
      drawText(g, 'IRON FIST', 184, 202, 'rgba(255,120,160,0.35)', 3);
      g.fillStyle = '#ff5a7a';
      g.fillRect(snap2(184), 226, snap2(textWidth('IRON FIST', 3) - 8), 2);
    } else {
      // 네온이 꺼진 순간에도 간판은 남는다 (죽은 글자 + 약한 잔광)
      drawText(g, 'IRON FIST', 184, 202, '#4a2436', 3);
      g.fillStyle = '#4a2436';
      g.fillRect(snap2(184), 226, snap2(textWidth('IRON FIST', 3) - 8), 2);
      g.globalAlpha = 0.18;
      drawText(g, 'IRON FIST', 184, 202, '#ff5a7a', 3);
      g.globalAlpha = 1;
    }
    // small side sign
    g.fillStyle = '#160d22';
    g.fillRect(8, 206, 64, 28);
    drawText(g, '199X', 14, 210, '#7fe0c0', 2, true);

    // ---- crowd (two rows of busts, bobbing)
    var cg = g.createLinearGradient(0, FLOOR_Y - 62, 0, FLOOR_Y);
    cg.addColorStop(0, 'rgba(255,150,90,0.02)');
    cg.addColorStop(0.6, 'rgba(255,150,90,0.16)');
    cg.addColorStop(1, 'rgba(120,60,110,0.30)');
    g.fillStyle = cg;
    g.fillRect(0, FLOOR_Y - 62, W, 62);
    // camera flashes in the crowd
    for (var fl = 0; fl < 3; fl++) {
      var ft = (this.frame * 37 + fl * 133) % 240;
      if (ft < 6) {
        g.globalAlpha = 0.7 * (1 - ft / 6);
        g.fillStyle = '#fff8e0';
        g.fillRect(snap2((fl * 137 + 40) % 350), snap2(FLOOR_Y - 40 + (fl * 7)), 4, 4);
        g.globalAlpha = 1;
      }
    }
    for (var c = 0; c < this.crowd.length; c++) {
      var p = this.crowd[c];
      var bob = Math.round(Math.sin(this.frame * 0.09 + p.ph) * 2);
      var bx = p.x, by = FLOOR_Y - p.h + bob;
      g.fillStyle = p.back ? '#0b0712' : p.col;
      // shoulders
      g.fillRect(snap2(bx), snap2(by + 8), snap2(p.w), snap2(p.h - 8));
      // head
      g.fillRect(snap2(bx + 1), snap2(by), 6, 8);
      // rim light from the stage behind
      g.fillStyle = p.back ? 'rgba(255,176,102,0.28)' : 'rgba(255,176,102,0.5)';
      g.fillRect(snap2(bx + 1), snap2(by), 6, 2);
      g.fillRect(snap2(bx), snap2(by + 8), snap2(p.w), 2);
      // occasional raised fist
      if (p.arm && (this.frame + p.ph * 40) % 90 < 40) {
        g.fillStyle = p.col;
        g.fillRect(snap2(bx + p.w - 3), snap2(by - 6), 3, 8);
      }
    }
    // ---- barrier rail
    g.fillStyle = '#3b2b4c';
    g.fillRect(0, FLOOR_Y - 6, W, 3);
    g.fillStyle = '#241a30';
    for (var px = 0; px < W; px += 46) g.fillRect(px, FLOOR_Y - 8, 3, 10);
    // ---- floor
    g.fillStyle = '#1a1226';
    g.fillRect(0, FLOOR_Y, W, H - FLOOR_Y);
    for (var row = 0; row < 9; row++) {
      var y0 = FLOOR_Y + Math.pow(row / 9, 1.8) * (H - FLOOR_Y);
      var y1 = FLOOR_Y + Math.pow((row + 1) / 9, 1.8) * (H - FLOOR_Y);
      g.fillStyle = row % 2 ? '#221830' : '#281c38';
      g.fillRect(0, snap2(y0), W, snap2(y1 - y0) + 2);
    }
    // vertical seams
    g.fillStyle = '#38294c';
    for (var k = -8; k <= 8; k++) {
      var x0 = 180 + k * 18, x1 = 180 + k * 74;
      g.beginPath();
      g.moveTo(snap2(x0), FLOOR_Y);
      g.lineTo(snap2(x1), H);
      g.lineTo(snap2(x1 + 2), H);
      g.lineTo(snap2(x0 + 1), FLOOR_Y);
      g.closePath();
      g.fill();
    }
    // stage light pool + edge highlight (cached gradient)
    if (!this._lg) {
      this._lg = g.createRadialGradient(180, 420, 10, 180, 420, 150);
      this._lg.addColorStop(0, 'rgba(255,220,150,0.16)');
      this._lg.addColorStop(1, 'rgba(255,220,150,0)');
    }
    g.fillStyle = this._lg;
    g.fillRect(0, FLOOR_Y, W, H - FLOOR_Y);
    g.fillStyle = '#4b3660';
    g.fillRect(0, FLOOR_Y - 2, W, 2);
    // vignette (cached)
    if (!this._vg) {
      this._vg = g.createRadialGradient(180, 250, 120, 180, 250, 300);
      this._vg.addColorStop(0, 'rgba(0,0,0,0)');
      this._vg.addColorStop(1, 'rgba(8,4,14,0.55)');
    }
    g.fillStyle = this._vg;
    g.fillRect(0, 0, W, H);
  };

  FightingGame.prototype.drawFighter = function (g, f, isPlayer) {
    var pose;
    var face = f.face;
    var animT = f.anim;
    if (f.state === 'down' || f.state === 'ko') pose = POSES.down;
    else if (f.state === 'win') pose = POSES.win;
    else if (f.state === 'hurt') pose = POSES.hurt;
    else if (f.state === 'block') pose = POSES.block;
    else if (f.attack) {
      var mv = MOVE[f.attack.type];
      var ph = f.attack.f;
      if (f.attack.type === 'weak' || f.attack.type === 'low') {
        pose = ph < mv.startup ? POSES.atk1_0 : (ph < mv.startup + mv.active ? POSES.atk1_1 : POSES.atk1_2);
      } else if (f.attack.type === 'strong') {
        pose = ph < mv.startup ? POSES.atk2_0 : (ph < mv.startup + mv.active ? POSES.atk2_1 : POSES.atk2_2);
      } else {
        pose = ph < mv.startup ? POSES.special_0 : POSES.special_1;
      }
    } else if (f.state === 'walk') {
      pose = (Math.floor(animT) % 2 === 0) ? POSES.walk0 : POSES.walk1;
    } else {
      pose = (Math.floor(animT) % 2 === 0) ? POSES.idle0 : POSES.idle1;
    }
    var sp = this.sprites.get(f.cfg, pose, face);
    var img = sp.img;
    // shadow
    g.globalAlpha = 0.35;
    g.fillStyle = '#0a0510';
    g.beginPath(); g.ellipse(snap2(f.x), FEET_Y + 2, 26, 6, 0, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 1;
    var dx = snap2(f.x - img.width);
    var dy = snap2(FEET_Y - (RIG_ANCHOR_Y - 2) * 2);
    if (f.flash > 0.45) g.drawImage(sp.white, dx, dy, img.width * 2, img.height * 2);
    else g.drawImage(img, dx, dy, img.width * 2, img.height * 2);
    // weapon trail for special
    if (f.attack && f.attack.type === 'special' && f.attack.f > 4 && f.attack.f < 18) {
      g.globalAlpha = 0.5;
      g.fillStyle = '#ffe08a';
      for (var i = 0; i < 3; i++) {
        var tx = f.x - (i + 1) * 14 * face;
        g.fillRect(snap2(tx), snap2(FEET_Y - 56 + i * 6), 12, 4);
      }
      g.globalAlpha = 1;
    }
  };

  FightingGame.prototype.drawHUD = function (g) {
    var pl = this.players[0], en = this.players[1];
    var self = this;
    // bars
    function bar(x, y, w, h, v, max, colA, colB, right) {
      g.fillStyle = '#0d0814';
      g.fillRect(snap2(x - 2), snap2(y - 2), snap2(w + 4), snap2(h + 4));
      g.fillStyle = '#3c2b4a';
      g.fillRect(snap2(x), snap2(y), snap2(w), snap2(h));
      var fw = snap2(w * clamp(v / max, 0, 1));
      var key = colA + colB + h;
      var grad = self._barG && self._barG[key];
      if (!grad) {
        grad = g.createLinearGradient(x, y, x, y + h);
        grad.addColorStop(0, colA); grad.addColorStop(1, colB);
        self._barG = self._barG || {};
        self._barG[key] = grad;
      }
      g.fillStyle = grad;
      if (right) g.fillRect(snap2(x + w - fw), snap2(y), fw, snap2(h));
      else g.fillRect(snap2(x), snap2(y), fw, snap2(h));
      g.fillStyle = 'rgba(255,255,255,0.25)';
      if (!right) g.fillRect(snap2(x), snap2(y), snap2(w), 2);
    }
    bar(14, 20, 140, 12, pl.hp, pl.maxHp, '#7fe0a0', '#2f9d6a', false);
    bar(W - 154, 20, 140, 12, en.hp, en.maxHp, '#ff9a6b', '#c33a4b', true);
    drawText(g, pl.cfg.name, 14, 6, '#fff3d0', 2, true);
    drawText(g, en.cfg.name, W - 16 - textWidth(en.cfg.name, 2), 6, '#fff3d0', 2, true);
    // round pips under each health bar
    for (var i = 0; i < 2; i++) {
      g.fillStyle = this.roundWins[0] > i ? '#ffd36b' : '#3c2b4a';
      g.fillRect(snap2(16 + i * 10), 36, 6, 6);
      g.fillStyle = this.roundWins[1] > i ? '#ff7a5a' : '#3c2b4a';
      g.fillRect(snap2(W - 22 - i * 10), 36, 6, 6);
    }
    // timer
    var secs = Math.ceil(this.timer / 60);
    var tcol = secs <= 5 ? '#ff5a5a' : '#fff3d0';
    var ts = String(secs);
    drawText(g, ts, 180 - textWidth(ts, 3) / 2, 34, tcol, 3, true);
    // meter
    var mx = 14, my = H - 22;
    g.fillStyle = '#0d0814'; g.fillRect(mx - 2, my - 2, 108, 14);
    g.fillStyle = '#2a1f38'; g.fillRect(mx, my, 104, 10);
    g.fillStyle = pl.meter >= 100 ? (this.frame % 12 < 6 ? '#fff3a0' : '#ffd23f') : '#8f7bd8';
    g.fillRect(mx, my, snap2(104 * pl.meter / 100), 10);
    drawText(g, pl.meter >= 100 ? 'SPECIAL OK' : 'SPECIAL', mx, my - 14, pl.meter >= 100 ? '#ffd23f' : '#8f7bd8', 2, true);
    // score
    var sc = String(Math.round(this.score)).padStart(7, '0');
    drawText(g, sc, W - 16 - textWidth(sc, 2), H - 20, '#fff3d0', 2, true);

    // banners
    if (this.banner && this.bannerT > 0) {
      var bx = this.banner;
      var unit = bx.length > 8 ? 3 : 4;
      var bw = textWidth(bx, unit);
      var by = 120;
      g.globalAlpha = clamp(this.bannerT / 12, 0, 1);
      g.fillStyle = '#120a18';
      g.fillRect(snap2(180 - bw / 2 - 8), snap2(by - 8), snap2(bw + 16), snap2(7 * unit + 16));
      drawText(g, bx, 180 - bw / 2, by, '#ffe08a', unit, true);
      g.globalAlpha = 1;
    }
  };

  FightingGame.prototype.drawFight = function (g) {
    g.save();
    g.translate(snap2(this.shakeX), snap2(this.shakeY));
    this.drawStage(g);
    var pl = this.players[0], en = this.players[1];
    // draw the further fighter first
    if (pl.x < en.x) { this.drawFighter(g, pl, true); this.drawFighter(g, en, false); }
    else { this.drawFighter(g, en, false); this.drawFighter(g, pl, true); }
    this.fx.draw(g);
    g.restore();

    if (this.flashWhite > 0) {
      g.globalAlpha = clamp(this.flashWhite, 0, 0.8);
      g.fillStyle = '#fff8e0';
      g.fillRect(0, 0, W, H);
      g.globalAlpha = 1;
    }
    this.drawHUD(g);
  };

  FightingGame.prototype.drawSelect = function (g) {
    // backdrop
    for (var i = 0; i < 16; i++) {
      g.fillStyle = i % 2 ? '#140d20' : '#190f26';
      g.fillRect(0, snap2(i * 30), W, 30);
    }
    g.fillStyle = 'rgba(255,60,90,0.07)';
    for (var s2 = 0; s2 < 9; s2++) {
      g.fillRect(0, snap2(20 + s2 * 26 + Math.sin(this.frame * 0.03 + s2) * 5), W, 4);
    }
    // title
    drawTextShadow(g, 'IRON', 26, 22, '#ff5a7a', 6, '#3a0a1c');
    drawTextShadow(g, 'FIST', 196, 22, '#ffd36b', 6, '#3a1a08');
    drawText(g, '199X', 180 - textWidth('199X', 3) / 2, 72, '#7fe0c0', 3, true);
    g.fillStyle = '#ff5a7a';
    g.fillRect(snap2(90), 66, 60, 2);
    g.fillRect(snap2(210), 66, 60, 2);
    drawText(g, 'SELECT YOUR FIGHTER', 180 - textWidth('SELECT YOUR FIGHTER', 2) / 2, 100, '#b9a6d8', 2, true);

    var cardW = 100, gap = 12;
    var totalW = CHARS.length * cardW + (CHARS.length - 1) * gap;
    var startX = 180 - totalW / 2;
    for (var c = 0; c < CHARS.length; c++) {
      var ch = CHARS[c];
      var cx = startX + c * (cardW + gap);
      var sel = c === this.selIdx;
      g.fillStyle = sel ? '#2b1a3e' : '#170f22';
      g.fillRect(snap2(cx), 124, cardW, 272);
      g.fillStyle = sel ? '#3a2450' : '#1e1430';
      g.fillRect(snap2(cx), 124, cardW, 6);
      g.strokeStyle = sel ? (this.frame % 30 < 15 ? '#ffd36b' : '#ffe9a8') : '#33244a';
      g.lineWidth = 4;
      g.strokeRect(snap2(cx) + 2, 126, cardW - 4, 268);
      // portrait (exact half scale keeps pixels square)
      var pose = sel && (this.frame >> 4) % 2 === 0 ? POSES.win : POSES.idle0;
      var sp = this.sprites.get(ch, pose, 1);
      var pw = sp.img.width * 2, ph = sp.img.height * 2;
      g.save();
      g.beginPath(); g.rect(snap2(cx) + 3, 128, cardW - 6, 190); g.clip();
      g.fillStyle = '#1b1129';
      g.fillRect(snap2(cx) + 3, 128, cardW - 6, 190);
      // spotlight behind the fighter
      g.globalAlpha = 0.18; g.fillStyle = ch.accent;
      g.beginPath(); g.ellipse(snap2(cx + cardW / 2), 300, 42, 20, 0, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 1;
      g.drawImage(sp.img, snap2(cx + cardW / 2 - pw / 2), snap2(318 - ph + 6), snap2(pw), snap2(ph));
      g.restore();
      // name plate
      g.fillStyle = sel ? '#4a2f66' : '#241735';
      g.fillRect(snap2(cx + 4), 322, cardW - 8, 22);
      drawText(g, ch.name, cx + cardW / 2 - textWidth(ch.name, 2) / 2, 325, sel ? '#ffd36b' : '#cdbde8', 2, true);
      drawText(g, ch.style, cx + cardW / 2 - textWidth(ch.style, 2) / 2, 345, '#8f7bd8', 2);
      // stat pips
      var stats = [['PWR', ch.power / 1.3], ['SPD', (ch.speed - 1.6) / 1.2], ['HP', (ch.hp - 85) / 30]];
      for (var st = 0; st < stats.length; st++) {
        drawText(g, stats[st][0], cx + 8, 362 + st * 9, '#b9a6d8', 2);
        for (var pi = 0; pi < 5; pi++) {
          g.fillStyle = pi < Math.max(1, Math.round(clamp(stats[st][1], 0.1, 1) * 5)) ? (sel ? '#ffd36b' : '#8f7bd8') : '#2e2142';
          g.fillRect(snap2(cx + 50 + pi * 8), snap2(362 + st * 9 + 2), 6, 6);
        }
      }
      if (sel) {
        drawText(g, '<', cx + 4, 300, '#ffd36b', 2);
        drawText(g, '>', cx + cardW - 14, 300, '#ffd36b', 2);
      }
    }
    if ((this.frame >> 4) % 2 === 0) {
      drawText(g, 'PUSH A TO FIGHT', 180 - textWidth('PUSH A TO FIGHT', 2) / 2, 400, '#fff3d0', 2, true);
    }
    drawText(g, 'HOLD BACK TO GUARD', 180 - textWidth('HOLD BACK TO GUARD', 2) / 2, 424, '#6b5a8a', 2);
    drawText(g, 'TAP GUARD TO PARRY', 180 - textWidth('TAP GUARD TO PARRY', 2) / 2, 442, '#6b5a8a', 2);
    drawText(g, 'A LIGHT  B HEAVY  C SPECIAL', 180 - textWidth('A LIGHT  B HEAVY  C SPECIAL', 2) / 2, 460, '#4e3f6a', 2);
  };

  /* ---------------------------------------------------------------- register */
  function makeDemoFrames() {
    var frames = [];
    var t = 0;
    var pattern = [
      { right: true }, { right: true }, { a: true }, {}, {}, { a: true }, { a: true },
      { left: true }, { left: true }, { b: true }, {}, {}, {}, { right: true }, { right: true },
      { down: true, a: true }, {}, { c: true }, {}, {}, { right: true }, { a: true }, { a: true }
    ];
    for (var loop = 0; loop < 9; loop++) {
      for (var i = 0; i < pattern.length; i++) {
        frames.push({ t: Math.round(t / 60 * 1000) / 1000, input: { left: !!pattern[i].left, right: !!pattern[i].right, up: !!pattern[i].up, down: !!pattern[i].down, a: !!pattern[i].a, b: !!pattern[i].b, c: !!pattern[i].c } });
        t += 7;
      }
      t += 20;
    }
    return frames;
  }

  window.MY_ARCADE_GAMES = window.MY_ARCADE_GAMES || [];
  window.MY_ARCADE_GAMES.push({
    id: 'iron-fist-199x',
    genre: 'FIGHTING',
    title: '아이언 피스트 199X',
    tagline: '3판 2선승 · 가드와 패링으로 상대의 리듬을 끊어라',
    accent: '#ff5a7a',
    sticker: {
      controls: '좌우 이동 · 뒤로 당기면 가드, 가드 막 누르면 패링 · A 약공격 / B 강공격 / 아래+A 낮은킥 / C 필살기(게이지 100)',
      secrets: [
        '상대 공격이 닿는 순간 가드를 새로 누르면 패링 — 상대가 34프레임 경직되고 게이지가 26 찬다.',
        '낮은킥(아래+A)은 가드를 뚫고 0.5배로 들어간다.',
        '필살기(C)는 게이지 100에서만. 3판 2선승이라 1라운드는 일부러 내주고 게이지를 모아도 된다.'
      ]
    },
    demoFrames: makeDemoFrames(),
    create: function (canvas, bridge) { return new FightingGame(canvas, bridge); }
  });
})();
