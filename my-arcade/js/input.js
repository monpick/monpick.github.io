/* MY ARCADE — input
   손가락(포인터)·키보드·화면 버튼을 한 곳에서 모은다.
   게임은 bridge.getInput() / bridge.touch() 만 본다.

   모드
   - drag   : 플레이 영역 어디든 잡고 끌면 그만큼 이동 (슈팅)
   - swipe  : 좌우로 밀면 한 칸, 톡 치면 회전, 아래로 밀면 소프트드롭 (퍼즐)
   - joystick: 왼쪽 아래에 손가락을 대면 그 자리에 8방향 스틱 (액션) */
(function (w) {
  'use strict';

  var MODE = 'drag';
  var SENS = 1;
  var surface = null, rect = null;

  var keys = { left: false, right: false, up: false, down: false, a: false, b: false, c: false };
  var btn = { a: false, b: false, c: false };
  var press = { a: false, b: false, c: false, up: false, down: false, left: false, right: false };

  var ptr = {
    id: null, active: false,
    x: 0, y: 0, sx: 0, sy: 0, lx: 0, ly: 0,
    t0: 0, moved: 0
  };
  var acc = { dx: 0, dy: 0, hx: 0, hy: 0, cells: 0, drop: 0, vdy: 0 };
  var tapPending = null;
  var softDown = false;
  var flickPending = false;
  var DROP_STEP = 28;          /* 아래로 28px당 한 칸 — 손가락이 내려온 만큼만 */

  var joy = { active: false, bx: 0, by: 0, kx: 0, ky: 0, ax: 0, ay: 0, dx: 0, dy: 0 };

  function toLogical(e) {
    if (!surface) return { x: 0, y: 0 };
    rect = surface.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / Math.max(1, rect.width) * 360,
      y: (e.clientY - rect.top) / Math.max(1, rect.height) * 480
    };
  }

  function setMoved() { ptr.moved = Math.sqrt((ptr.x - ptr.sx) * (ptr.x - ptr.sx) + (ptr.y - ptr.sy) * (ptr.y - ptr.sy)); }

  function down(e) {
    if (ptr.active) return;                 // 첫 손가락만
    var p = toLogical(e);
    ptr.id = e.pointerId; ptr.active = true;
    ptr.x = ptr.sx = ptr.lx = p.x; ptr.y = ptr.sy = ptr.ly = p.y;
    ptr.t0 = performance.now(); ptr.moved = 0;
    acc.dx = acc.dy = acc.hx = acc.hy = 0; acc.cells = 0; acc.drop = 0; acc.vdy = 0;
    softDown = false; flickPending = false;
    if (MODE === 'joystick' && p.x < 250) {
      joy.active = true; joy.bx = p.x; joy.by = p.y; joy.kx = p.x; joy.ky = p.y;
      joy.ax = 0; joy.ay = 0; joy.dx = 0; joy.dy = 0;
    } else {
      joy.active = false;
    }
    if (surface) { try { surface.setPointerCapture(e.pointerId); } catch (err) { } }
    e.preventDefault();
  }

  function move(e) {
    if (!ptr.active || e.pointerId !== ptr.id) return;
    var p = toLogical(e);
    var dx = p.x - ptr.lx, dy = p.y - ptr.ly;
    ptr.x = p.x; ptr.y = p.y; ptr.lx = p.x; ptr.ly = p.y;
    setMoved();
    if (MODE === 'dpad') return;   // 십자키 모드에서는 화면 끌기를 쓰지 않는다
    if (MODE === 'joystick' && joy.active) {
      var vx = p.x - joy.bx, vy = p.y - joy.by;
      var len = Math.sqrt(vx * vx + vy * vy), R = 46;
      if (len > R) { vx = vx / len * R; vy = vy / len * R; }
      joy.kx = joy.bx + vx; joy.ky = joy.by + vy;
      var nx = vx / R, ny = vy / R;
      // 8방향으로 딱 떨어지게 (살짝 흔들려도 대각선이 흔들리지 않게)
      var th = Math.PI / 8;
      var ang = Math.atan2(ny, nx);
      ang = Math.round(ang / th) * th;
      var mag = Math.min(1, Math.sqrt(nx * nx + ny * ny));
      joy.ax = Math.abs(Math.cos(ang)) > 0.3 ? (Math.cos(ang) > 0 ? 1 : -1) : 0;
      joy.ay = Math.abs(Math.sin(ang)) > 0.3 ? (Math.sin(ang) > 0 ? 1 : -1) : 0;
      if (mag < 0.16) { joy.ax = 0; joy.ay = 0; }
      joy.dx = joy.ax; joy.dy = joy.ay;
      return;
    }

    acc.dx += dx; acc.dy += dy;
    if (MODE === 'swipe') {
      acc.hx += dx;
      var STEP = 22;
      while (acc.hx >= STEP) { acc.cells += 1; acc.hx -= STEP; }
      while (acc.hx <= -STEP) { acc.cells -= 1; acc.hx += STEP; }
      /* 아래로 내려온 거리만큼만 한 칸씩 — 12px는 손떨림 여유 */
      if (p.y - ptr.sy > 12) {
        acc.vdy += dy > 0 ? dy : 0;
        while (acc.vdy >= DROP_STEP) { acc.drop += 1; acc.vdy -= DROP_STEP; }
      }
      softDown = false;
    }
  }

  function up(e) {
    if (!ptr.active || (e && e.pointerId !== ptr.id)) return;
    var now = performance.now(), dur = now - ptr.t0;
    var quick = dur < 320;
    if (quick && ptr.moved < 12 && !(MODE === 'swipe' && acc.cells !== 0)) {
      tapPending = { x: ptr.sx, y: ptr.sy };
    }
    /* 의도적인 빠른 아래 플릭만 하드드롭 (충분한 거리 + 수직 우세 + 빠른 속도) */
    if (MODE === 'swipe') {
      var tdy = ptr.y - ptr.sy, tdx = Math.abs(ptr.x - ptr.sx);
      if (dur < 240 && tdy > 150 && tdy > tdx * 2.2 && tdy / Math.max(1, dur) > 0.85) {
        flickPending = true;
      }
    }
    ptr.active = false; ptr.id = null;
    joy.active = false; joy.ax = joy.ay = 0; joy.dx = joy.dy = 0;
    softDown = false;
  }

  function cancel() {
    ptr.active = false; ptr.id = null;
    joy.active = false; joy.ax = joy.ay = 0; joy.dx = joy.dy = 0;
    softDown = false;
  }

  var API = {
    bind: function (el) {
      API.unbind();
      surface = el;
      if (!surface) return;
      surface.addEventListener('pointerdown', down, { passive: false });
      surface.addEventListener('pointermove', move, { passive: false });
      surface.addEventListener('pointerup', up);
      surface.addEventListener('pointercancel', cancel);
      surface.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    },
    unbind: function () {
      if (!surface) return;
      surface.removeEventListener('pointerdown', down);
      surface.removeEventListener('pointermove', move);
      surface.removeEventListener('pointerup', up);
      surface.removeEventListener('pointercancel', cancel);
      surface = null;
      cancel();
    },
    setProfile: function (o) {
      o = o || {};
      MODE = (o.mode === 'swipe' || o.mode === 'joystick' || o.mode === 'dpad') ? o.mode : 'drag';
      SENS = o.sens || 1;
      API.reset();
    },
    mode: function () { return MODE; },
    sens: function () { return SENS; },

    /* 키보드 */
    key: function (code, isDown) {
      var map = {
        ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
        ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
        KeyZ: 'a', KeyJ: 'a', Space: 'a',
        KeyX: 'b', KeyK: 'b',
        KeyC: 'c', KeyL: 'c'
      };
      var k = map[code];
      if (!k) return false;
      if (keys[k] === isDown) return true;
      keys[k] = isDown;
      if (isDown) press[k] = true;
      return true;
    },

    /* 화면 버튼 */
    button: function (k, isDown) {
      if (!(k in btn)) return;
      if (btn[k] === isDown) return;
      btn[k] = isDown;
      if (isDown) press[k] = true;
    },
    held: function (k) { return !!(keys[k] || btn[k]); },
    /* 한 번 누름 (누른 순간을 한 번만 돌려준다) */
    hit: function (k) { if (press[k]) { press[k] = false; return true; } return false; },
    anyHit: function () {
      for (var k in press) if (press[k]) return k;
      return null;
    },

    /* 합쳐진 입력 — 게임이 매 프레임 읽는다 */
    input: function () {
      return {
        left: !!(keys.left || btn.left || joy.ax < 0),
        right: !!(keys.right || btn.right || joy.ax > 0),
        up: !!(keys.up || btn.up || joy.ay < 0),
        down: !!(keys.down || btn.down || joy.ay > 0),
        a: !!(keys.a || btn.a),
        b: !!(keys.b || btn.b),
        c: !!(keys.c || btn.c)
      };
    },

    /* 손가락 상태 — 한 번 읽으면 이동량/탭/칸수는 비워진다 */
    touch: function () {
      var o = {
        active: ptr.active,
        x: ptr.x, y: ptr.y, sx: ptr.sx, sy: ptr.sy,
        dx: acc.dx * SENS, dy: acc.dy * SENS,
        cells: acc.cells,
        drop: acc.drop,
        hard: flickPending,
        soft: softDown,
        tap: tapPending,
        joy: { active: joy.active, bx: joy.bx, by: joy.by, kx: joy.kx, ky: joy.ky, ax: joy.ax, ay: joy.ay }
      };
      acc.dx = 0; acc.dy = 0; acc.cells = 0; acc.drop = 0; tapPending = null; flickPending = false;
      return o;
    },
    peek: function () { return { tap: tapPending, dx: acc.dx, dy: acc.dy, cells: acc.cells }; },
    /* 상태만 보기 (소모하지 않음) — 조이스틱·손가락 위치 그리기용 */
    joyState: function () { return { active: joy.active, bx: joy.bx, by: joy.by, kx: joy.kx, ky: joy.ky, ax: joy.ax, ay: joy.ay }; },
    pointer: function () { return { active: ptr.active, x: ptr.x, y: ptr.y }; },

    reset: function () {
      cancel();
      acc.dx = acc.dy = acc.hx = acc.hy = 0; acc.cells = 0; acc.drop = 0; acc.vdy = 0;
      tapPending = null; flickPending = false;
      for (var k in press) press[k] = false;
      keys = { left: false, right: false, up: false, down: false, a: false, b: false, c: false };
      btn = { a: false, b: false, c: false };
    }
  };

  w.ArcadeInput = API;
})(window);
