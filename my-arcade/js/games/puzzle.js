/* PUZZLE — PIXEL BLOCKER
   같은 색 네 개를 붙여 터뜨리는 낙하 퍼즐. 360×480, 자체 제작. */
(function () {
  'use strict';
  window.MY_ARCADE_GAMES = window.MY_ARCADE_GAMES || [];

  var W = 360, H = 480, COLS = 6, ROWS = 11, CELL = 34;
  var BX = 78, BY = 62;
  var COLORS = ['#e0553c', '#f0b040', '#58c47a', '#5a9ad8'];
  var DARK = ['#8a2a20', '#a06c18', '#2a7048', '#2a5a8a'];
  var LIGHT = ['#ff8a6a', '#ffd87a', '#8ae8a8', '#8ac0f0'];

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function create(canvas, bridge) {
    var ctx = canvas.getContext('2d');
    var rnd = Math.random;
    var st = null, prev = { a: false, b: false, c: false, left: false, right: false, down: false };

    function reset(seed) {
      rnd = mulberry32(seed || 3);
      st = {
        t: 0, frame: 0, score: 0, lives: 3, gameOver: false, overSent: false,
        board: [], piece: null, next: null, chain: 0, maxChain: 0, chainT: 0,
        pops: [], parts: [], shake: 0, hitstop: 0, time: 120, dropT: 0, lockT: 0,
        phase: 'fall', msg: 'READY', msgT: 1.2, cleared: 0, combo: 0, danger: 0,
        dasT: 0, dasDir: 0, level: 0, totalClears: 0
      };
      for (var y = 0; y < ROWS; y++) { st.board.push([]); for (var x = 0; x < COLS; x++) st.board[y].push(0); }
      st.next = newPiece();
      spawn();
    }

    function newPiece() {
      var a = 1 + Math.floor(rnd() * 4), b = 1 + Math.floor(rnd() * 4);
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
      st.piece.x = 2; st.piece.y = 0; st.piece.rot = 0;
      st.next = newPiece();
      st.dropT = 0; st.lockT = 0; st.phase = 'fall';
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
        st.combo = chain;
        st.chainT = 1.4;
        bridge.playSfx('combo');
        st.shake = Math.max(st.shake, 6 + chain * 2);
      }
      if (overflow) {
        st.gameOver = true; st.phase = 'over';
        bridge.playSfx('gameover');
        if (!st.overSent) { st.overSent = true; bridge.onGameOver(st.score); }
        return;
      }
      st.phase = 'resolve'; st.lockT = 0.30;
    }

    function resolve() {
      var chain = 0, guard = 0;
      while (guard++ < 24) {
        var groups = findGroups();
        if (!groups.length) break;
        chain++;
        var total = 0;
        groups.forEach(function (g) {
          g.forEach(function (cell) {
            st.board[cell.y][cell.x] = 0;
            total++;
            st.pops.push({ x: cell.x, y: cell.y, c: cell.c, t: 0.28 });
            for (var i = 0; i < 3; i++) {
              st.parts.push({ x: BX + cell.x * CELL + CELL / 2, y: BY + cell.y * CELL + CELL / 2,
                vx: (rnd() - 0.5) * 160, vy: -60 - rnd() * 120, life: 0.3 + rnd() * 0.3, max: 0.6,
                c: COLORS[cell.c - 1], s: 2 + rnd() * 2 });
            }
          });
        });
        var gain = Math.round(total * 110 * chain + (chain > 1 ? chain * 220 : 0));
        st.score += gain; bridge.addScore(gain);
        st.totalClears += total;
        if (total >= 5) st.time = Math.min(180, st.time + 1.5);
        if (chain >= 4) st.time = Math.min(180, st.time + 3);
        st.cleared = total;
        gravity();
      }
      if (chain) {
        st.hitstop = 0.05 + chain * 0.02;
        st.shake = Math.max(st.shake, 4 + chain * 2);
        bridge.vibrate(8 + chain * 4);
      }
      return chain;
    }

    function findGroups() {
      var seen = [], groups = [];
      for (var y = 0; y < ROWS; y++) { seen.push([]); for (var x = 0; x < COLS; x++) seen[y].push(false); }
      for (var yy = 0; yy < ROWS; yy++) {
        for (var xx = 0; xx < COLS; xx++) {
          var c = st.board[yy][xx];
          if (!c || seen[yy][xx]) continue;
          var q = [{ x: xx, y: yy }], group = [];
          seen[yy][xx] = true;
          while (q.length) {
            var p = q.pop(); group.push({ x: p.x, y: p.y, c: c });
            var nb = [[1, 0], [-1, 0], [0, 1], [0, -1]];
            for (var i = 0; i < 4; i++) {
              var nx = p.x + nb[i][0], ny = p.y + nb[i][1];
              if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) continue;
              if (seen[ny][nx]) continue;
              if (st.board[ny][nx] === c) { seen[ny][nx] = true; q.push({ x: nx, y: ny }); }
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
      if (!st.piece) return;
      var p = { x: st.piece.x + dx, y: st.piece.y, rot: st.piece.rot, a: st.piece.a, b: st.piece.b };
      if (valid(p)) { st.piece.x += dx; bridge.playSfx('button'); }
    }
    function rotate(dir) {
      if (!st.piece) return;
      var r = (st.piece.rot + (dir || 1) + 4) % 4;
      var p = { x: st.piece.x, y: st.piece.y, rot: r, a: st.piece.a, b: st.piece.b };
      if (valid(p)) { st.piece.rot = r; bridge.playSfx('button'); }
      else {
        for (var k = 1; k <= 2; k++) {
          p.x = st.piece.x + (k % 2 ? -1 : 1) * k;
          if (valid(p)) { st.piece.x = p.x; st.piece.rot = r; bridge.playSfx('button'); return; }
        }
      }
    }
    function swapColors() {
      if (!st.piece) return;
      var t = st.piece.a; st.piece.a = st.piece.b; st.piece.b = t;
      bridge.playSfx('select');
    }
    function hardDrop() {
      if (!st.piece) return;
      var n = 0;
      while (true) {
        var p = { x: st.piece.x, y: st.piece.y + 1, rot: st.piece.rot, a: st.piece.a, b: st.piece.b };
        if (!valid(p)) break;
        st.piece.y += 1; n++;
      }
      st.shake = Math.max(st.shake, 3 + n * 0.3);
      lock();
    }

    function update(dt) {
      if (!st) return;
      if (st.gameOver) { st.t += dt; st.frame++; return; }
      if (st.hitstop > 0) { st.hitstop -= dt; dt *= 0.2; }
      st.t += dt; st.frame++;
      st.chainT = Math.max(0, st.chainT - dt);
      st.shake *= 0.85;
      var input = bridge.getInput();

      // 타이머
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
        // 좌우 이동 (DAS)
        var dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        if (dir !== 0) {
          if (st.dasDir !== dir) { st.dasDir = dir; st.dasT = 0; move(dir); }
          else {
            st.dasT += dt;
            if (st.dasT > 0.16) { move(dir); st.dasT = 0.07; }
          }
        } else { st.dasDir = 0; st.dasT = 0; }

        if (input.a && !prev.a) rotate(1);
        if (input.c && !prev.c) swapColors();
        if (input.b && !prev.b) hardDrop();
        else if (st.piece) {
          var speed = input.down ? 18 : 1;
          st.dropT += dt * speed;
          var interval = Math.max(0.12, 0.62 - st.level * 0.03 - (120 - st.time) * 0.0015);
          while (st.dropT > interval && st.piece) {
            st.dropT -= interval;
            var np = { x: st.piece.x, y: st.piece.y + 1, rot: st.piece.rot, a: st.piece.a, b: st.piece.b };
            if (valid(np)) { st.piece.y += 1; if (input.down) { var gain = 1; st.score += gain; bridge.addScore(gain); } }
            else { lock(); }
          }
        }
      }

      // 파티클/팝
      for (var i = st.parts.length - 1; i >= 0; i--) {
        var pa = st.parts[i];
        pa.x += pa.vx * dt; pa.y += pa.vy * dt; pa.vy += 300 * dt; pa.life -= dt;
        if (pa.life <= 0) st.parts.splice(i, 1);
      }
      for (var j = st.pops.length - 1; j >= 0; j--) {
        st.pops[j].t -= dt;
        if (st.pops[j].t <= 0) st.pops.splice(j, 1);
      }
      st.msgT = Math.max(0, st.msgT - dt);
      // 위험도
      var top = ROWS;
      for (var y2 = 0; y2 < ROWS; y2++) { for (var x2 = 0; x2 < COLS; x2++) if (st.board[y2][x2]) { top = y2; y2 = ROWS; break; } }
      st.danger = clamp(1 - (top / ROWS), 0, 1);
      prev.a = input.a; prev.b = input.b; prev.c = input.c;
    }

    function block(cx, cy, ci, alpha) {
      var x = BX + cx * CELL, y = BY + cy * CELL;
      ctx.globalAlpha = alpha == null ? 1 : alpha;
      ctx.fillStyle = DARK[ci - 1]; ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
      ctx.fillStyle = COLORS[ci - 1]; ctx.fillRect(x + 2, y + 2, CELL - 4, CELL - 4);
      ctx.fillStyle = LIGHT[ci - 1]; ctx.fillRect(x + 3, y + 3, CELL - 8, 4);
      ctx.fillRect(x + 3, y + 3, 4, CELL - 8);
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x + 3, y + CELL - 7, CELL - 8, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x + CELL / 2 - 3, y + CELL / 2 - 3, 3, 3);
      ctx.globalAlpha = 1;
    }

    function render() {
      ctx.save();
      if (!st) { ctx.restore(); return; }
      var sh = st.shake;
      ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
      // 배경
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#101812'); g.addColorStop(1, '#070b08');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // 격자
      ctx.globalAlpha = 0.5;
      for (var gx = 0; gx < W; gx += 24) { ctx.fillStyle = '#0e150f'; ctx.fillRect(gx, 0, 1, H); }
      ctx.globalAlpha = 1;

      // 보드
      ctx.fillStyle = '#0a110b'; ctx.fillRect(BX - 6, BY - 6, COLS * CELL + 12, ROWS * CELL + 12);
      ctx.strokeStyle = '#2a3a2c'; ctx.lineWidth = 2; ctx.strokeRect(BX - 5, BY - 5, COLS * CELL + 10, ROWS * CELL + 10);
      ctx.fillStyle = '#0d1510'; ctx.fillRect(BX, BY, COLS * CELL, ROWS * CELL);
      // 위험선
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(224,85,60,.28)';
      ctx.beginPath(); ctx.moveTo(BX, BY + CELL * 2 + .5); ctx.lineTo(BX + COLS * CELL, BY + CELL * 2 + .5); ctx.stroke();
      ctx.restore();
      for (var y = 0; y < ROWS; y++) {
        for (var x = 0; x < COLS; x++) {
          ctx.fillStyle = (x + y) % 2 ? '#0c140f' : '#0e1711';
          ctx.fillRect(BX + x * CELL, BY + y * CELL, CELL, CELL);
          ctx.strokeStyle = 'rgba(40,60,45,0.35)'; ctx.strokeRect(BX + x * CELL + .5, BY + y * CELL + .5, CELL - 1, CELL - 1);
        }
      }
      // 고정 블록
      for (var yy = 0; yy < ROWS; yy++) for (var xx = 0; xx < COLS; xx++) {
        if (st.board[yy][xx]) block(xx, yy, st.board[yy][xx]);
      }
      // 팝
      st.pops.forEach(function (p) {
        var a = p.t / 0.28;
        ctx.globalAlpha = a;
        ctx.fillStyle = '#f5f0d8';
        var s = CELL * (1 + (1 - a) * 0.4);
        var cx = BX + p.x * CELL + CELL / 2, cy = BY + p.y * CELL + CELL / 2;
        ctx.fillRect(cx - s / 2, cy - s / 2, s, s);
        ctx.fillStyle = COLORS[p.c - 1]; ctx.fillRect(cx - s / 2 + 3, cy - s / 2 + 3, s - 6, s - 6);
        ctx.globalAlpha = 1;
      });
      // 현재 조각
      if (st.piece && st.phase === 'fall') {
        var cs = cellsOf(st.piece);
        // 낙하 위치 표시
        var test = { x: st.piece.x, y: st.piece.y, rot: st.piece.rot, a: st.piece.a, b: st.piece.b };
        while (true) { var t2 = { x: test.x, y: test.y + 1, rot: test.rot, a: test.a, b: test.b }; if (!valid(t2)) break; test.y++; }
        cellsOf(test).forEach(function (c) { if (c.y >= 0) block(c.x, c.y, c.c, 0.16); });
        cs.forEach(function (c) { if (c.y >= 0) block(c.x, c.y, c.c); });
        // 조각 그림자
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        cs.forEach(function (c) { ctx.fillRect(BX + c.x * CELL + 4, BY + c.y * CELL + CELL - 4, CELL - 8, 3); });
      }
      // 파티클
      st.parts.forEach(function (pa) {
        ctx.globalAlpha = Math.max(0, pa.life / pa.max);
        ctx.fillStyle = pa.c; ctx.fillRect(pa.x | 0, pa.y | 0, pa.s, pa.s);
      });
      ctx.globalAlpha = 1;

      // HUD: 시간
      ctx.fillStyle = '#1a241c'; ctx.fillRect(12, 12, W - 24, 10);
      var ratio = st.time / 120;
      ctx.fillStyle = ratio > 0.25 ? '#58c47a' : '#e0553c';
      ctx.fillRect(12, 12, (W - 24) * clamp(ratio, 0, 1), 10);
      ctx.strokeStyle = '#3a4a3c'; ctx.strokeRect(11.5, 11.5, W - 23, 11);
      ctx.fillStyle = '#e8e0c0'; ctx.font = '9px "GalmuriMono11", monospace'; ctx.textAlign = 'left';
      ctx.fillText('TIME', 12, 9);
      ctx.textAlign = 'right';
      ctx.fillText(Math.ceil(st.time) + '초', W - 12, 9);

      // NEXT
      ctx.fillStyle = '#0d1510'; ctx.fillRect(284, 56, 64, 74);
      ctx.strokeStyle = '#2a3a2c'; ctx.strokeRect(283.5, 55.5, 65, 75);
      ctx.fillStyle = '#7a8a76'; ctx.font = '8px "GalmuriMono11", monospace'; ctx.textAlign = 'center';
      ctx.fillText('NEXT', 316, 50);
      if (st.next) {
        ctx.save();
        ctx.translate(316, 90);
        ctx.scale(0.62, 0.62);
        ctx.fillStyle = DARK[st.next.a - 1]; ctx.fillRect(-28, -18, 28, 28);
        ctx.fillStyle = COLORS[st.next.a - 1]; ctx.fillRect(-27, -17, 26, 26);
        ctx.fillStyle = DARK[st.next.b - 1]; ctx.fillRect(0, 10, 28, 28);
        ctx.fillStyle = COLORS[st.next.b - 1]; ctx.fillRect(1, 11, 26, 26);
        ctx.fillStyle = LIGHT[st.next.a - 1]; ctx.fillRect(-27, -17, 22, 3);
        ctx.fillStyle = LIGHT[st.next.b - 1]; ctx.fillRect(1, 11, 22, 3);
        ctx.restore();
      }
      // 체인
      ctx.fillStyle = '#7a8a76'; ctx.font = '8px "GalmuriMono11", monospace'; ctx.textAlign = 'center';
      ctx.fillText('CHAIN', 44, 50);
      if (st.chainT > 0) {
        ctx.fillStyle = '#f0c060'; ctx.font = 'bold 24px "GalmuriMono11", monospace';
        ctx.globalAlpha = Math.min(1, st.chainT * 2);
        ctx.fillText(st.combo + '연쇄', 44, 78);
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = '#7a8a76'; ctx.font = '8px "GalmuriMono11", monospace';
      ctx.fillText('CLEAR', 44, 100);
      ctx.fillStyle = '#e8e0c0'; ctx.font = '12px "GalmuriMono11", monospace';
      ctx.fillText(st.totalClears, 44, 116);

      // 위험 표시
      if (st.danger > 0.62) {
        ctx.globalAlpha = 0.12 + 0.08 * Math.sin(st.t * 10);
        ctx.fillStyle = '#e0553c'; ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 1;
      }
      // 안내
      if (st.msgT > 0) {
        ctx.globalAlpha = Math.min(1, st.msgT);
        ctx.fillStyle = '#e8e0c0'; ctx.font = 'bold 18px "GalmuriMono11", monospace'; ctx.textAlign = 'center';
        ctx.fillText(st.msg, W / 2, 230);
        ctx.globalAlpha = 1;
      }
      // 조작 힌트
      ctx.fillStyle = 'rgba(232,224,192,0.35)'; ctx.font = '8px "GalmuriMono11", monospace'; ctx.textAlign = 'center';
      ctx.fillText('A 회전   B 즉시 낙하   C 색 바꾸기', W / 2, H - 8);
      ctx.restore();
    }

    return {
      start: function (seed) { prev = { a: false, b: false, c: false, left: false, right: false, down: false }; reset(seed); },
      update: update,
      render: render,
      destroy: function () { st = null; },
      getDebugState: function () { return { score: st ? st.score : 0, lives: st ? st.lives : 0, gameOver: st ? st.gameOver : true, frame: st ? st.frame : 0 }; },
      continueGame: function () {
        if (!st) return;
        st.gameOver = false; st.overSent = false; st.time = Math.min(180, st.time + 30);
        // 바닥 네 줄을 덜어 준다
        for (var y = ROWS - 4; y < ROWS; y++) for (var x = 0; x < COLS; x++) st.board[y][x] = 0;
        st.piece = null; st.phase = 'fall'; spawn();
        if (st.gameOver) {
          for (var y2 = 0; y2 < ROWS; y2++) for (var x2 = 0; x2 < COLS; x2++) st.board[y2][x2] = 0;
          st.gameOver = false; st.overSent = false; st.phase = 'fall'; spawn();
        }
      },
      getRunInfo: function () { return { maxCombo: st ? st.maxChain : 0, bossKills: 0, stage: 1 }; }
    };
  }

  var demo = [];
  (function () {
    for (var f = 0; f < 60; f++) {
      var t = f * 0.5;
      var input = { left: false, right: false, up: false, down: false, a: false, b: false, c: false };
      input.left = Math.sin(t * 1.3) < -0.4;
      input.right = Math.sin(t * 1.3) > 0.5;
      input.a = (f % 3 === 0);
      input.b = (f % 7 === 0);
      demo.push({ t: t, input: input });
    }
  })();

  window.MY_ARCADE_GAMES.push({
    id: 'puzzle', genre: 'PUZZLE', title: 'PIXEL BLOCKER', tagline: '네 개가 붙으면 터진다',
    accent: '#58c47a',
    sticker: {
      controls: '이동: 좌우 / 회전: A / 즉시 낙하: B / 색 바꾸기: C',
      secrets: ['한 번에 다섯 개를 터트리면 다음 블록이 반짝인다.', '연쇄 5콤보에서 남은 시간이 3초 늘어난다.']
    },
    demoFrames: demo,
    create: create
  });
})();
