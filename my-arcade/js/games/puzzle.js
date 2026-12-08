/* PUZZLE — PIXEL BLOCKER
   같은 색 네 개를 붙여 터뜨리는 낙하 퍼즐. 360×480.
   블록마다 질감(보석/상자/금속판)·입체 그림자·제거 시 픽셀 폭발.
   조작: 좌우로 밀면 한 칸 · 톡 치면 회전 · 아래로 밀면 소프트드롭
   A 하드드롭 · B 홀드 · C 일시정지(core가 처리) */
(function () {
  'use strict';
  window.MY_ARCADE_GAMES = window.MY_ARCADE_GAMES || [];
  var Art = window.ArcadeArt;

  var W = 360, H = 480, COLS = 6, ROWS = 11, CELL = 34;
  var BX = 76, BY = 64;
  var LOCK_DELAY = 0.3;
  var COLORS = 5;

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function col(v) { return v % 10; }
  function isStar(v) { return v > 10; }

  function create(canvas, bridge) {
    var ctx = canvas.getContext('2d');
    var rnd = Math.random;
    var st = null;

    function reset(seed) {
      rnd = mulberry32(seed || 3);
      st = {
        t: 0, frame: 0, score: 0, lives: 3, gameOver: false, overSent: false,
        board: [], piece: null, next: null, next2: null, hold: null, holdUsed: false,
        chain: 0, maxChain: 0, chainT: 0, pops: [], parts: [], shake: 0, hitstop: 0,
        time: 120, dropT: 0, lockT: 0, lockMax: LOCK_DELAY, grounded: false,
        phase: 'fall', msg: 'READY', msgT: 1.0, cleared: 0, combo: 0, danger: 0,
        dasT: 0, dasDir: 0, level: 1, totalClears: 0, softT: 0, flashCell: null,
        stage: 1, garbNext: 24, levelT: 0
      };
      for (var y = 0; y < ROWS; y++) { st.board.push([]); for (var x = 0; x < COLS; x++) st.board[y].push(0); }
      st.next = newPiece(); st.next2 = newPiece();
      spawn();
    }

    function newPiece() {
      var a = 1 + Math.floor(rnd() * COLORS), b = 1 + Math.floor(rnd() * COLORS);
      /* 별블록: 가끔 한 칸이 반짝이는 특수 블록 */
      if (rnd() < 0.10) a += 10;
      else if (rnd() < 0.10) b += 10;
      return { a: a, b: b, x: 2, y: 0, rot: 0 };
    }
    function cellsOf(p) {
      if (!p) return [];
      var d = [[0, -1], [1, 0], [0, 1], [-1, 0]][p.rot % 4];
      return [{ x: p.x, y: p.y, c: p.a }, { x: p.x + d[0], y: p.y + d[1], c: p.b }];
    }
    function valid(p) {
      var cs = cellsOf(p);
      for (var i = 0; i < cs.length; i++) {
        var c = cs[i];
        if (c.x < 0 || c.x >= COLS || c.y >= ROWS) return false;
        if (c.y >= 0 && st.board[c.y][c.x]) return false;
      }
      return true;
    }
    function spawn() {
      st.piece = st.next;
      st.next = st.next2;
      st.next2 = newPiece();
      st.piece.x = 2; st.piece.y = 0; st.piece.rot = 0;
      st.dropT = 0; st.lockT = 0; st.grounded = false; st.phase = 'fall';
      st.holdUsed = false;
      if (!valid(st.piece)) {
        st.phase = 'over'; st.gameOver = true;
        bridge.playSfx('gameover');
        if (!st.overSent) { st.overSent = true; bridge.onGameOver(st.score); }
      }
    }

    function lock() {
      var p = st.piece;
      if (!p) return;
      var cs = cellsOf(p), overflow = false;
      cs.forEach(function (c) {
        if (c.y < 0) { overflow = true; return; }
        if (c.y < ROWS && c.x >= 0 && c.x < COLS) st.board[c.y][c.x] = c.c;
      });
      st.piece = null;
      st.pops.length = 0;
      var chain = resolve();
      if (chain > 1) {
        st.maxChain = Math.max(st.maxChain, chain);
        st.combo = chain; st.chainT = 1.4;
        bridge.playSfx('combo');
        st.shake = Math.max(st.shake, 6 + chain * 2);
      }
      if (overflow) {
        st.gameOver = true; st.phase = 'over';
        bridge.playSfx('gameover');
        if (!st.overSent) { st.overSent = true; bridge.onGameOver(st.score); }
        return;
      }
      /* 클리어 누적 → 레벨 상승(낙하 가속·방해 블록) */
      var lv = 1 + Math.floor(st.totalClears / 16);
      if (lv > st.level) {
        st.level = Math.min(14, lv);
        st.stage = st.level;
        st.msg = 'LEVEL ' + st.level; st.msgT = 1.2;
        st.shake = Math.max(st.shake, 6);
        bridge.playSfx('powerup');
      }
      if (st.totalClears >= st.garbNext) {
        st.garbNext += Math.max(9, 24 - st.level * 2);
        addGarbage();
      }
      st.phase = 'resolve'; st.lockT = LOCK_DELAY;
    }

    /* 방해 블록 한 줄 — 바닥에서 밀려 올라온다 (구멍 1~2칸) */
    function addGarbage() {
      st.board.shift();
      var row = [];
      var h1 = Math.floor(rnd() * COLS);
      var h2 = st.level >= 4 ? (h1 + 1 + Math.floor(rnd() * (COLS - 1))) % COLS : -1;
      for (var x = 0; x < COLS; x++) {
        var empty = (x === h1 || x === h2);
        row.push(empty ? 0 : 1 + Math.floor(rnd() * COLORS));
      }
      st.board.push(row);
      st.msg = '방해 블록'; st.msgT = 0.9;
      st.shake = Math.max(st.shake, 5);
      bridge.vibrate(18);
    }

    function resolve() {
      var chain = 0, guard = 0;
      while (guard++ < 24) {
        var groups = findGroups();
        if (!groups.length) break;
        chain++;
        var total = 0, stars = 0;
        groups.forEach(function (g) {
          g.forEach(function (cell) {
            st.board[cell.y][cell.x] = 0;
            total++;
            if (isStar(cell.c)) stars++;
            st.pops.push({ x: cell.x, y: cell.y, c: col(cell.c), star: isStar(cell.c), t: 0.3 });
            /* 픽셀 폭발: 블록 조각이 사방으로 */
            for (var i = 0; i < 5; i++) {
              st.parts.push({
                x: BX + cell.x * CELL + CELL / 2, y: BY + cell.y * CELL + CELL / 2,
                vx: (rnd() - 0.5) * 200, vy: -40 - rnd() * 150, life: 0.35 + rnd() * 0.35, max: 0.7,
                c: ['#ff8a68', '#ffd87a', '#8ae0a0', '#8ab8ee', '#d08ae8'][col(cell.c) - 1],
                s: 2 + rnd() * 3
              });
            }
            st.parts.push({
              x: BX + cell.x * CELL + CELL / 2, y: BY + cell.y * CELL + CELL / 2,
              vx: (rnd() - 0.5) * 30, vy: -20, life: 0.18, max: 0.2, c: '#fffbe0', s: 8 + rnd() * 6
            });
          });
        });
        st.score += Math.round(total * 110 * chain + (chain > 1 ? chain * 220 : 0) + stars * 300);
        st.totalClears += total;
        if (total >= 5) st.time = Math.min(180, st.time + 1.5);
        if (chain >= 4) st.time = Math.min(180, st.time + 3);
        if (stars) { st.msg = 'STAR +' + stars; st.msgT = 0.7; }
        st.cleared = total;
        gravity();
      }
      if (chain) {
        st.hitstop = 0.05 + chain * 0.02;
        st.shake = Math.max(st.shake, 3 + chain * 2);
        bridge.vibrate(8 + chain * 4);
      }
      return chain;
    }

    function findGroups() {
      var seen = [], groups = [];
      for (var y = 0; y < ROWS; y++) { seen.push([]); for (var x = 0; x < COLS; x++) seen[y].push(false); }
      for (var yy = 0; yy < ROWS; yy++) {
        for (var xx = 0; xx < COLS; xx++) {
          var v = st.board[yy][xx];
          if (!v || seen[yy][xx]) continue;
          var c = col(v);
          var q = [{ x: xx, y: yy }], group = [];
          seen[yy][xx] = true;
          while (q.length) {
            var p = q.pop(); group.push({ x: p.x, y: p.y, c: st.board[p.y][p.x] });
            var nb = [[1, 0], [-1, 0], [0, 1], [0, -1]];
            for (var i = 0; i < 4; i++) {
              var nx = p.x + nb[i][0], ny = p.y + nb[i][1];
              if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) continue;
              if (seen[ny][nx]) continue;
              if (col(st.board[ny][nx]) === c) { seen[ny][nx] = true; q.push({ x: nx, y: ny }); }
            }
          }
          if (group.length >= 4) groups.push(group);
        }
      }
      return groups;
    }

    function gravity() {
      for (var x = 0; x < COLS; x++) {
        var write = ROWS - 1;
        for (var y = ROWS - 1; y >= 0; y--) {
          if (st.board[y][x]) {
            if (write !== y) { st.board[write][x] = st.board[y][x]; st.board[y][x] = 0; }
            write--;
          }
        }
      }
    }

    function move(dx) {
      if (!st.piece || st.phase !== 'fall') return false;
      var p = { x: st.piece.x + dx, y: st.piece.y, rot: st.piece.rot, a: st.piece.a, b: st.piece.b };
      if (valid(p)) {
        st.piece.x += dx;
        if (st.grounded) st.lockT = st.lockMax;
        bridge.playSfx('drag');
        return true;
      }
      return false;
    }
    function rotate() {
      if (!st.piece || st.phase !== 'fall') return;
      var r = (st.piece.rot + 1) % 4;
      var p = { x: st.piece.x, y: st.piece.y, rot: r, a: st.piece.a, b: st.piece.b };
      if (valid(p)) { st.piece.rot = r; if (st.grounded) st.lockT = st.lockMax; bridge.playSfx('button'); return; }
      for (var k = 1; k <= 2; k++) {
        p.x = st.piece.x + (k === 1 ? -1 : 1);
        if (valid(p)) { st.piece.x = p.x; st.piece.rot = r; bridge.playSfx('button'); return; }
      }
    }
    function holdPiece() {
      if (!st.piece || st.holdUsed || st.phase !== 'fall') return;
      var cur = { a: st.piece.a, b: st.piece.b };
      if (st.hold) {
        var h = st.hold;
        st.hold = cur;
        st.piece = { a: h.a, b: h.b, x: 2, y: 0, rot: 0 };
      } else {
        st.hold = cur;
        st.piece = st.next;
        st.next = st.next2; st.next2 = newPiece();
        st.piece.x = 2; st.piece.y = 0; st.piece.rot = 0;
      }
      st.holdUsed = true;
      st.grounded = false; st.lockT = 0; st.dropT = 0;
      bridge.playSfx('hold');
    }
    function hardDrop() {
      if (!st.piece || st.phase !== 'fall') return;
      var n = 0;
      while (true) {
        var p = { x: st.piece.x, y: st.piece.y + 1, rot: st.piece.rot, a: st.piece.a, b: st.piece.b };
        if (!valid(p)) break;
        st.piece.y += 1; n++;
      }
      st.score += n * 2;
      st.shake = Math.max(st.shake, 3 + n * 0.3);
      lock();
    }
    function softStep() {
      var p = { x: st.piece.x, y: st.piece.y + 1, rot: st.piece.rot, a: st.piece.a, b: st.piece.b };
      if (valid(p)) { st.piece.y += 1; st.score += 1; st.dropT = 0; return true; }
      return false;
    }

    function update(dt) {
      if (!st) return;
      if (st.gameOver) { st.t += dt; st.frame++; return; }
      if (st.hitstop > 0) { st.hitstop -= dt; dt *= 0.2; }
      st.t += dt; st.frame++;
      st.chainT = Math.max(0, st.chainT - dt);
      st.shake *= 0.85;

      var input = bridge.getInput();
      var touch = bridge.touch();
      /* 눌림은 매 프레임 여기서 한 번만 소비한다.
         쌓아 두면 조각이 굳는 동안 누른 A가 다음 조각을 즉시 내려버린다. */
      var hA = bridge.hit('a'), hB = bridge.hit('b'), hC = bridge.hit('c'), hUp = bridge.hit('up');

      st.time -= dt;
      if (st.time <= 0) {
        st.time = 0; st.gameOver = true; st.phase = 'over';
        bridge.playSfx('gameover');
        if (!st.overSent) { st.overSent = true; bridge.onGameOver(st.score); }
        return;
      }

      if (st.phase === 'resolve') {
        st.lockT -= dt;
        if (st.lockT <= 0) { st.phase = 'fall'; spawn(); }
      } else if (st.phase === 'fall' && st.piece) {
        /* 좌우 스와이프: 1칸 스냅 */
        if (touch.cells) {
          var n = touch.cells;
          for (var i = 0; i < Math.abs(n); i++) move(n > 0 ? 1 : -1);
        }
        /* 톡 치면 회전 */
        if (touch.tap) rotate();
        /* 아래로 끈 만큼만 한 칸씩 내려온다 (28px당 1칸) */
        if (touch.drop) {
          var dn = Math.min(6, Math.abs(touch.drop));
          for (var di = 0; di < dn; di++) softStep();
        }
        /* 의도적인 빠른 아래 플릭일 때만 즉시 내리기 */
        if (touch.hard) hardDrop();
        /* 아주 짧은 키 입력도 한 칸은 반드시 움직인다 */
        if (bridge.hit('left')) move(-1);
        if (bridge.hit('right')) move(1);
        /* 키보드 DAS */
        var dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        if (dir !== 0) {
          /* 첫 칸은 위의 hit()이 이미 옮겼다 — 여기서 또 옮기면 두 칸이 된다 */
          if (st.dasDir !== dir) { st.dasDir = dir; st.dasT = 0; }
          else {
            st.dasT += dt;
            if (st.dasT > 0.16) { move(dir); st.dasT = 0.07; }
          }
        } else { st.dasDir = 0; st.dasT = 0; }

        if (hUp) rotate();
        if (hA || hC) hardDrop();
        if (hB) holdPiece();

        if (st.piece && st.phase === 'fall') {
          var grounded = !valid({ x: st.piece.x, y: st.piece.y + 1, rot: st.piece.rot, a: st.piece.a, b: st.piece.b });
          st.grounded = grounded;

          /* ↓ 키를 누르고 있을 때만 연속 소프트드롭 (터치는 거리 기반) */
          if (input.down) {
            st.softT += dt;
            if (st.softT > 0.05) { st.softT = 0; if (!softStep()) st.dropT = 99; }
          } else st.softT = 0;

          var interval = Math.max(0.075, 0.66 - st.level * 0.055 - (120 - st.time) * 0.0012);
          st.dropT += dt;
          while (st.dropT > interval && st.piece) {
            st.dropT -= interval;
            if (grounded) break;
            var np = { x: st.piece.x, y: st.piece.y + 1, rot: st.piece.rot, a: st.piece.a, b: st.piece.b };
            if (valid(np)) st.piece.y += 1;
            else break;
          }
          /* 착지 후 0.3초 유예 */
          if (st.grounded) {
            st.lockT -= dt;
            if (st.lockT <= 0) lock();
          } else {
            st.lockT = st.lockMax;
          }
        }
      }

      for (var pi = st.parts.length - 1; pi >= 0; pi--) {
        var pa = st.parts[pi];
        pa.x += pa.vx * dt; pa.y += pa.vy * dt; pa.vy += 320 * dt; pa.life -= dt;
        if (pa.life <= 0) st.parts.splice(pi, 1);
      }
      for (var pj = st.pops.length - 1; pj >= 0; pj--) {
        st.pops[pj].t -= dt;
        if (st.pops[pj].t <= 0) st.pops.splice(pj, 1);
      }
      st.msgT = Math.max(0, st.msgT - dt);
      var top = ROWS;
      for (var y2 = 0; y2 < ROWS; y2++) { for (var x2 = 0; x2 < COLS; x2++) if (st.board[y2][x2]) { top = y2; y2 = ROWS; break; } }
      st.danger = clamp(1 - (top / ROWS), 0, 1);
    }

    function drawBlock(cx, cy, v, alpha, size) {
      if (!v) return;
      var s = size || CELL;
      ctx.globalAlpha = alpha == null ? 1 : alpha;
      Art.block(ctx, cx, cy, s, col(v), isStar(v) ? 'star' : '');
      ctx.globalAlpha = 1;
    }

    function render() {
      ctx.save();
      if (!st) { ctx.restore(); return; }
      var sh = st.shake;
      ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
      /* 배경 */
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#0c1710'); g.addColorStop(1, '#060a07');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 0.35;
      for (var gx = 0; gx < W; gx += 24) { ctx.fillStyle = '#0e1711'; ctx.fillRect(gx, 0, 1, H); }
      ctx.globalAlpha = 1;

      /* 무대: 캐비닛 안쪽 패널 */
      ctx.fillStyle = '#08100b';
      ctx.fillRect(BX - 12, BY - 12, COLS * CELL + 24, ROWS * CELL + 24);
      ctx.strokeStyle = '#1e2e22'; ctx.lineWidth = 2;
      ctx.strokeRect(BX - 11, BY - 11, COLS * CELL + 22, ROWS * CELL + 22);
      /* 리벳 */
      [[BX - 8, BY - 8], [BX + COLS * CELL + 3, BY - 8], [BX - 8, BY + ROWS * CELL + 3], [BX + COLS * CELL + 3, BY + ROWS * CELL + 3]].forEach(function (p) {
        ctx.fillStyle = '#2a3a2c'; ctx.fillRect(p[0], p[1], 4, 4);
        ctx.fillStyle = '#4a5a4c'; ctx.fillRect(p[0], p[1], 2, 2);
      });

      /* 보드 격자 */
      ctx.fillStyle = '#0a140d'; ctx.fillRect(BX, BY, COLS * CELL, ROWS * CELL);
      for (var y = 0; y < ROWS; y++) {
        for (var x = 0; x < COLS; x++) {
          ctx.fillStyle = (x + y) % 2 ? '#0b1610' : '#0d1912';
          ctx.fillRect(BX + x * CELL, BY + y * CELL, CELL, CELL);
          ctx.strokeStyle = 'rgba(44,66,50,0.30)'; ctx.lineWidth = 1;
          ctx.strokeRect(BX + x * CELL + .5, BY + y * CELL + .5, CELL - 1, CELL - 1);
        }
      }
      /* 위험선 */
      ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(224,85,60,.28)';
      ctx.beginPath(); ctx.moveTo(BX, BY + CELL * 2 + .5); ctx.lineTo(BX + COLS * CELL, BY + CELL * 2 + .5); ctx.stroke(); ctx.restore();

      for (var yy = 0; yy < ROWS; yy++) for (var xx = 0; xx < COLS; xx++) {
        if (st.board[yy][xx]) drawBlock(BX + xx * CELL, BY + yy * CELL, st.board[yy][xx]);
      }

      /* 터지는 칸: 흰 섬광 + 남은 조각 */
      st.pops.forEach(function (p) {
        var a = Math.max(0, p.t / 0.3);
        var cx = BX + p.x * CELL, cy = BY + p.y * CELL;
        ctx.globalAlpha = a;
        ctx.fillStyle = p.star ? '#fff6c0' : '#fffbe8';
        var s2 = CELL * (1 + (1 - a) * 0.35);
        ctx.fillRect(cx + CELL / 2 - s2 / 2, cy + CELL / 2 - s2 / 2, s2, s2);
        ctx.globalAlpha = a * 0.6;
        Art.block(ctx, cx, cy, CELL, p.c, '');
        ctx.globalAlpha = 1;
      });

      /* 떨어지는 조각 + 착지 예고 */
      if (st.piece && st.phase === 'fall') {
        var test = { x: st.piece.x, y: st.piece.y, rot: st.piece.rot, a: st.piece.a, b: st.piece.b };
        while (true) { var t2 = { x: test.x, y: test.y + 1, rot: test.rot, a: test.a, b: test.b }; if (!valid(t2)) break; test.y++; }
        cellsOf(test).forEach(function (c) { if (c.y >= 0) drawBlock(BX + c.x * CELL, BY + c.y * CELL, c.c, 0.18); });
        cellsOf(st.piece).forEach(function (c) { if (c.y >= 0) drawBlock(BX + c.x * CELL, BY + c.y * CELL, c.c); });
      }

      st.parts.forEach(function (pa) {
        ctx.globalAlpha = Math.max(0, pa.life / pa.max);
        ctx.fillStyle = pa.c; ctx.fillRect(pa.x | 0, pa.y | 0, pa.s, pa.s);
      });
      ctx.globalAlpha = 1;

      /* TIME 게이지 */
      ctx.fillStyle = '#1a241c'; ctx.fillRect(12, 16, W - 24, 8);
      var ratio = st.time / 120;
      ctx.fillStyle = ratio > 0.25 ? '#58c47a' : '#e0553c';
      ctx.fillRect(12, 16, (W - 24) * clamp(ratio, 0, 1), 8);
      for (var tk = 0; tk < 12; tk++) { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(12 + tk * (W - 24) / 12, 16, 1, 8); }
      ctx.strokeStyle = '#3a4a3c'; ctx.lineWidth = 1; ctx.strokeRect(11.5, 15.5, W - 23, 9);
      ctx.fillStyle = '#e8e0c0'; ctx.font = '8px "Galmuri11", sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('TIME', 12, 12);
      /* 남은 초 — 게이지 끝과 겹치지 않게 어두운 판 위에 */
      ctx.fillStyle = 'rgba(6,14,9,.9)';
      ctx.fillRect(W - 54, 3, 42, 11);
      ctx.fillStyle = '#e8e0c0'; ctx.textAlign = 'right';
      ctx.fillText(Math.ceil(st.time) + '초', W - 15, 12);

      /* NEXT 2 — 보드 프레임(오른쪽 292)과 겹치지 않게 296부터 */
      ctx.fillStyle = '#8aa08a'; ctx.font = '8px "GalmuriMono11", monospace'; ctx.textAlign = 'center';
      ctx.fillText('NEXT', 322, 42);
      [[st.next, 48], [st.next2, 104]].forEach(function (pair) {
        var p = pair[0], y0 = pair[1];
        ctx.fillStyle = '#0a140d'; ctx.fillRect(296, y0, 52, 50);
        ctx.strokeStyle = '#233426'; ctx.strokeRect(295.5, y0 - .5, 53, 51);
        if (p) {
          drawBlock(304, y0 + 5, p.a, 1, 15);
          drawBlock(319, y0 + 20, p.b, 1, 15);
        }
      });

      /* HOLD */
      ctx.fillStyle = '#8aa08a'; ctx.font = '8px "GalmuriMono11", monospace'; ctx.textAlign = 'center';
      ctx.fillText('HOLD', 34, 42);
      ctx.fillStyle = '#0a140d'; ctx.fillRect(8, 48, 52, 52);
      ctx.strokeStyle = st.holdUsed ? '#3a2a18' : '#233426'; ctx.strokeRect(7.5, 47.5, 53, 53);
      if (st.hold) { drawBlock(18, 56, st.hold.a, st.holdUsed ? 0.5 : 1, 15); drawBlock(33, 71, st.hold.b, st.holdUsed ? 0.5 : 1, 15); }

      /* CHAIN / CLEAR */
      ctx.fillStyle = '#8aa08a'; ctx.font = '8px "GalmuriMono11", monospace';
      ctx.fillText('CHAIN', 34, 122);
      if (st.chainT > 0) {
        ctx.globalAlpha = Math.min(1, st.chainT * 2);
        ctx.fillStyle = '#f0c060'; ctx.font = 'bold 20px "Galmuri11", sans-serif';
        ctx.fillText(st.combo + '연쇄', 34, 146);
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = '#8aa08a'; ctx.font = '8px "GalmuriMono11", monospace';
      ctx.fillText('LEVEL', 34, 212);
      ctx.fillStyle = '#f0c060'; ctx.font = 'bold 13px "GalmuriMono11", monospace';
      ctx.fillText(st.level, 34, 230);
      ctx.fillStyle = '#8aa08a'; ctx.font = '8px "GalmuriMono11", monospace';
      ctx.fillText('CLEAR', 34, 170);
      ctx.fillStyle = '#e8e0c0'; ctx.font = '12px "GalmuriMono11", monospace';
      ctx.fillText(st.totalClears, 34, 186);

      if (st.danger > 0.62) {
        ctx.globalAlpha = 0.12 + 0.08 * Math.sin(st.t * 10);
        ctx.fillStyle = '#e0553c'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
      }
      if (st.msgT > 0) {
        ctx.font = 'bold 18px "GalmuriMono11", monospace'; ctx.textAlign = 'center';
        var tw = ctx.measureText(st.msg).width;
        ctx.globalAlpha = Math.min(1, st.msgT * 1.8);
        ctx.fillStyle = 'rgba(4,10,7,.82)';
        ctx.fillRect(W / 2 - tw / 2 - 7, 206, tw + 14, 24);
        ctx.globalAlpha = Math.min(1, st.msgT * 1.5);
        ctx.fillStyle = '#ffe6a8';
        ctx.fillText(st.msg, W / 2, 226);
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = 'rgba(232,224,192,0.45)'; ctx.font = '9px "Galmuri11", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('밀어 이동 · 톡 회전 · 아래로 소프트드롭', W / 2, H - 22);
      ctx.restore();
    }

    return {
      start: function (seed) { reset(seed); },
      update: update,
      render: render,
      destroy: function () { st = null; },
      getDebugState: function () { return { score: st ? st.score : 0, lives: st ? st.lives : 0, gameOver: st ? st.gameOver : true, frame: st ? st.frame : 0 }; },
      _debug: function () {
        if (!st) return null;
        var filled = 0;
        for (var y = 0; y < ROWS; y++) for (var x = 0; x < COLS; x++) if (st.board[y][x]) filled++;
        return {
          level: st.level, stage: st.stage, clears: st.totalClears, chain: st.combo, maxChain: st.maxChain,
          time: Math.round(st.time * 10) / 10, phase: st.phase, filled: filled, grounded: st.grounded,
          piece: st.piece ? { x: st.piece.x, y: st.piece.y, rot: st.piece.rot } : null,
          hold: !!st.hold, holdUsed: st.holdUsed, score: st.score, gameOver: st.gameOver,
          garbNext: st.garbNext, board: st.board.map(function (r) { return r.slice(); })
        };
      },
      /* 테스트용 — 레벨업·방해줄 연출을 바로 확인한다 */
      _setClears: function (n) { if (!st) return; st.totalClears = n; st.garbNext = Math.max(1, n); return st.totalClears; },
      continueGame: function () {
        if (!st) return;
        /* 컨티뉴는 새 판 — 쌓인 블록을 모두 비우고 시작해야
           스폰 자리 부족으로 곧바로 다시 게임오버가 되지 않는다. */
        for (var y2 = 0; y2 < ROWS; y2++) for (var x2 = 0; x2 < COLS; x2++) st.board[y2][x2] = 0;
        st.gameOver = false; st.overSent = false; st.time = Math.min(180, Math.max(60, st.time) + 30);
        st.piece = null; st.phase = 'fall'; st.hitstop = 0; st.lockT = 0;
        st.chain = 0; st.combo = 0; st.chainT = 0; st.pops.length = 0;
        st.hold = null; st.holdUsed = false;
        spawn();
      },
      getRunInfo: function () { return { maxCombo: st ? st.maxChain : 0, bossKills: 0, stage: st ? st.level : 1, level: st ? st.level : 1 }; }
    };
  }

  var demo = [];
  (function () {
    for (var f = 0; f < 80; f++) {
      var t = f * 0.4;
      var input = { left: false, right: false, up: false, down: false, a: false, b: false, c: false };
      input.left = Math.sin(t * 1.3) < -0.4;
      input.right = Math.sin(t * 1.3) > 0.5;
      input.down = (f % 9 === 0);
      if (f % 5 === 0) input.up = true;
      demo.push({ t: t, input: input });
    }
  })();

  window.MY_ARCADE_GAMES.push({
    id: 'puzzle', genre: 'PUZZLE', title: 'PIXEL BLOCKER', tagline: '네 개가 붙으면 터진다',
    accent: '#58c47a',
    sticker: {
      controls: '좌우 밀기: 이동 · 톡 치기: 회전 · 아래로 밀면 그만큼 소프트드롭 / A·C 하드드롭 · B 홀드 · C 길게 일시정지',
      secrets: ['한 번에 다섯 개를 터트리면 다음 블록이 반짝인다.', '연쇄 5콤보에서 남은 시간이 3초 늘어난다.']
    },
    demoFrames: demo,
    create: create
  });
})();
