/* ACTION — NEON STREET
   횡스크롤 격투. 360×480, 자체 제작. */
(function () {
  'use strict';
  window.MY_ARCADE_GAMES = window.MY_ARCADE_GAMES || [];

  var W = 360, H = 480, GROUND = 402, WORLD = 3000;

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
    var st = null, prev = { a: false, b: false, c: false };

    function reset(seed) {
      rnd = mulberry32(seed || 7);
      st = {
        t: 0, frame: 0, score: 0, lives: 3, gameOver: false, overSent: false,
        stage: 1, shake: 0, hitstop: 0, flash: 0, cam: 0, camShake: 0,
        p: { x: 60, y: GROUND, vx: 0, vy: 0, onGround: true, face: 1, hp: 100, maxHp: 100,
          state: 'idle', atk: 0, atkT: 0, cool: 0, combo: 0, comboT: 0, hitCombo: 0, hitComboT: 0, inv: 0, special: 2, hitSet: [] },
        enemies: [], spawns: [], boss: null, bossKills: 0, maxCombo: 0,
        parts: [], rain: [], texts: [], msg: 'STAGE 1', msgT: 2.0, clearT: 0
      };
      buildStage();
      // 시작부터 두 명이 기다린다 (빈 거리 방지)
      spawn('punk', 250);
      spawn('punk', 410);
      for (var i = 0; i < 45; i++) st.rain.push({ x: rnd() * W, y: rnd() * H, v: 380 + rnd() * 260, l: 6 + rnd() * 10 });
    }

    function buildStage() {
      var pts = [420, 640, 880, 1120, 1380, 1640, 1900, 2200, 2460];
      st.spawns = [];
      pts.forEach(function (x, i) {
        st.spawns.push({ x: x, done: false, type: i % 4 === 3 ? 'brute' : 'punk' });
      });
      if (st.stage > 1) {
        st.spawns.push({ x: 1600, done: false, type: 'brute' });
        st.spawns.push({ x: 2320, done: false, type: 'punk' });
      }
    }

    function spawn(type, x) {
      var e = { type: type, x: x, y: GROUND, vx: 0, vy: 0, face: -1, hp: 30, maxHp: 30,
        state: 'walk', atk: 0, cool: 0.8, hitstun: 0, inv: 0, flash: 0, walk: rnd() * 6,
        dead: false, deathT: 0, punched: false, scale: 1 };
      if (type === 'brute') { e.hp = 60; e.maxHp = 60; e.scale = 1.25; }
      if (st.stage > 1) { e.hp += 8 * (st.stage - 1); e.maxHp = e.hp; }
      st.enemies.push(e);
    }

    function spawnBoss() {
      st.boss = { x: 2800, y: GROUND, vx: 0, hp: 260 + st.stage * 60, maxHp: 260 + st.stage * 60,
        face: -1, state: 'idle', atk: 0, cool: 1.4, hitstun: 0, flash: 0, walk: 0, dead: false, deathT: 0, wind: 0, punched: false };
      st.msg = 'BOSS'; st.msgT = 2;
      bridge.playSfx('bosswarn');
    }

    function addPart(x, y, n, c, spd, up) {
      for (var i = 0; i < n; i++) {
        var a = up ? -Math.PI / 2 + (rnd() - 0.5) * 1.8 : rnd() * Math.PI * 2;
        var v = spd * (0.4 + rnd());
        st.parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.3 + rnd() * 0.4, max: 0.7, c: c, s: 1 + rnd() * 2 });
      }
    }

    function text(x, y, s, c) { st.texts.push({ x: x, y: y, s: s, c: c || '#f0d8a0', life: 0.7 }); }

    function hurtPlayer(dmg, fromX) {
      var p = st.p;
      if (p.inv > 0 || st.gameOver) return;
      p.hp -= dmg; p.inv = 1.0; p.state = 'hurt'; p.atkT = 0; p.combo = 0;
      p.x += p.x < fromX ? -12 : 12;
      st.shake = 10; st.hitstop = 0.05; st.flash = 0.12;
      bridge.playSfx('hit'); bridge.vibrate(30);
      addPart(p.x, p.y - 30, 8, '#e0553c', 120, true);
      if (p.hp <= 0) {
        p.hp = 0; st.lives -= 1; p.inv = 2; p.state = 'idle';
        st.shake = 22; bridge.vibrate([40, 40, 40]);
        if (st.lives <= 0) {
          st.gameOver = true;
          if (!st.overSent) { st.overSent = true; bridge.playSfx('gameover'); bridge.onGameOver(st.score); }
        } else { p.hp = 100; p.x = Math.max(20, p.x - 40); }
      }
    }

    function playerAttack() {
      var p = st.p;
      if (p.cool > 0 || p.state === 'hurt') return;
      p.combo = (p.comboT > 0) ? Math.min(3, p.combo + 1) : 1;
      p.comboT = 0.62;
      p.atk = p.combo; p.atkT = p.combo === 3 ? 0.30 : 0.22; p.hitSet = [];
      p.state = 'attack'; p.cool = 0.17;
      if (p.onGround) p.vx = 0;
      bridge.playSfx('button');
    }

    function special() {
      var p = st.p;
      if (p.special <= 0 || p.cool > 0) return;
      p.special -= 1; p.cool = 0.6; p.atk = 4; p.atkT = 0.42; p.hitSet = [];
      st.shake = 16; st.hitstop = 0.09; st.flash = 0.16;
      addPart(p.x + p.face * 30, p.y - 34, 20, '#7fe0c8', 190);
      bridge.playSfx('powerup'); bridge.vibrate(50);
    }

    function hitEnemy(target, dmg, knock, isBoss) {
      var p = st.p;
      target.hp -= dmg;
      target.hitstun = isBoss ? 0.1 : 0.2;
      target.flash = 0.12;
      target.x += p.face * (isBoss ? 2 : knock);
      st.hitstop = Math.max(st.hitstop, 0.055);
      st.shake = Math.max(st.shake, 7);
      addPart(target.x - p.face * 10, target.y - 34, 6, '#f0d8a0', 140);
      addPart(target.x - p.face * 10, target.y - 34, 3, '#fff', 90);
      bridge.playSfx('hit');
      bridge.vibrate(14);
      var gain = dmg * 6;
      st.score += gain; bridge.addScore(gain);
      p.hitCombo += 1; p.hitComboT = 1.8;
      st.maxCombo = Math.max(st.maxCombo, p.hitCombo);
      if (target.hp <= 0 && !target.dead) {
        target.dead = true; target.deathT = 0.0001;
        var bonus = isBoss ? 5000 : target.type === 'brute' ? 800 : 400;
        st.score += bonus; bridge.addScore(bonus);
        text(target.x, target.y - 70, '+' + bonus, isBoss ? '#f0c060' : '#f0d8a0');
        st.shake = Math.max(st.shake, isBoss ? 24 : 10);
        bridge.playSfx('explode');
        if (isBoss) { st.bossKills++; st.hitstop = 0.2; }
      }
    }

    function separate() {
      // 적끼리 겹치지 않게
      for (var i = 0; i < st.enemies.length; i++) {
        for (var j = i + 1; j < st.enemies.length; j++) {
          var a = st.enemies[i], b = st.enemies[j];
          if (a.dead || b.dead) continue;
          var d = b.x - a.x;
          if (Math.abs(d) < 18) { var push = (18 - Math.abs(d)) * 0.5; a.x -= push * Math.sign(d || 1); b.x += push * Math.sign(d || 1); }
        }
      }
    }

    function update(dt) {
      if (!st) return;
      if (st.gameOver) { st.t += dt; st.frame++; return; }
      if (st.hitstop > 0) { st.hitstop -= dt; dt *= 0.12; }
      st.t += dt; st.frame++;
      var p = st.p, input = bridge.getInput();
      var mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      p.inv = Math.max(0, p.inv - dt);
      p.cool = Math.max(0, p.cool - dt);
      p.comboT = Math.max(0, p.comboT - dt);
      if (p.comboT <= 0) p.combo = 0;
      p.hitComboT = Math.max(0, p.hitComboT - dt);
      if (p.hitComboT <= 0) p.hitCombo = 0;
      st.shake *= 0.85;
      st.flash = Math.max(0, st.flash - dt);

      if (p.state !== 'hurt') {
        if (mx !== 0 && p.state !== 'attack') {
          p.vx = mx * 155; p.face = mx; p.state = 'walk';
          p.walk = (p.walk || 0) + dt * 9;
        } else if (p.state !== 'attack') { p.vx = 0; p.state = 'idle'; }
      }
      if (p.state === 'attack') {
        p.vx *= 0.8;
        p.atkT -= dt;
        // 타격 판정 (한 번만)
        var reach = p.atk === 3 ? 46 : 38, dmg = p.atk === 3 ? 14 : p.atk === 2 ? 9 : 7;
        var hitX = p.x + p.face * 24;
        if (p.atkT < 0.16 && p.atk !== 4) {
          [st.boss].concat(st.enemies).forEach(function (e) {
            if (!e || e.dead || p.hitSet.indexOf(e) >= 0) return;
            if (Math.abs(e.x - hitX) < reach && Math.abs(e.y - p.y) < 60) {
              p.hitSet.push(e);
              hitEnemy(e, dmg, p.atk === 3 ? 14 : 5, e === st.boss);
            }
          });
        }
        if (p.atk === 4) {
          // 필살기: 전방 전체
          [st.boss].concat(st.enemies).forEach(function (e) {
            if (!e || e.dead || p.hitSet.indexOf(e) >= 0) return;
            if (Math.abs(e.x - p.x) < 120 && Math.abs(e.y - p.y) < 70) {
              p.hitSet.push(e);
              hitEnemy(e, 16, 18, e === st.boss);
            }
          });
          if (rnd() < 0.5) addPart(p.x + p.face * (20 + rnd() * 100), p.y - 40 + rnd() * 30, 2, '#7fe0c8', 100);
        }
        if (p.atkT <= 0) { p.state = 'idle'; p.atk = 0; }
      }
      // 점프
      if (input.b && p.onGround && p.state !== 'hurt' && !prev.b) {
        p.vy = -355; p.onGround = false; p.state = 'jump';
        bridge.playSfx('button');
      }
      if (input.a && p.cool <= 0 && p.state !== 'hurt') playerAttack();
      if (input.c && !prev.c) special();
      p.x = clamp(p.x + p.vx * dt, 12, WORLD - 16);
      if (!p.onGround) {
        p.vy += 980 * dt; p.y += p.vy * dt;
        if (p.y >= GROUND) { p.y = GROUND; p.vy = 0; p.onGround = true; p.state = 'idle'; addPart(p.x, GROUND, 4, '#6a6a5a', 50, true); }
      }
      p.walk = p.walk || 0;

      // 카메라
      var targetCam = clamp(p.x - 130, 0, WORLD - W);
      st.cam += (targetCam - st.cam) * Math.min(1, dt * 7);

      // 스폰
      st.spawns.forEach(function (s) {
        if (!s.done && p.x > s.x - 260) { s.done = true; spawn(s.type, s.x); }
      });
      if (!st.boss && p.x > 2580 && !st.bossSpawned) { st.bossSpawned = true; spawnBoss(); }
      if (st.boss && st.boss.dead) {
        st.boss.deathT += dt;
        if (st.boss.deathT > 1.2 && !st.clearT) {
          st.clearT = 0.001;
          st.score += 5000; bridge.addScore(5000);
          st.boss = null; st.msg = 'STAGE CLEAR'; st.msgT = 2.4;
          bridge.playSfx('clear');
        }
      }
      if (st.clearT > 0) {
        st.clearT += dt;
        if (st.clearT > 2.2) {
          st.stage += 1; st.clearT = 0; st.bossSpawned = false; st.msg = 'STAGE ' + st.stage; st.msgT = 2;
          st.enemies.forEach(function (e) { e.dead = true; e.deathT = 1; });
          p.x = 60; p.hp = Math.min(p.maxHp, p.hp + 30); st.cam = 0;
          buildStage();
        }
      }

      // 적 AI
      for (var i = st.enemies.length - 1; i >= 0; i--) {
        var e = st.enemies[i];
        e.flash = Math.max(0, e.flash - dt);
        if (e.dead) {
          e.deathT += dt;
          e.y += Math.min(60, e.deathT * 120) * dt;
          if (e.deathT > 0.9) st.enemies.splice(i, 1);
          continue;
        }
        e.hitstun = Math.max(0, e.hitstun - dt);
        e.inv = Math.max(0, e.inv - dt);
        e.walk += dt * 8;
        if (e.hitstun > 0) continue;
        var dx = p.x - e.x, adx = Math.abs(dx);
        e.face = dx > 0 ? 1 : -1;
        // 플레이어가 뒤에 있으면 따라온다
        if (e.state !== 'wind' && e.state !== 'attack') {
          if (adx > 34 || Math.abs(p.y - e.y) > 30) {
            var spd = e.type === 'brute' ? 52 : 66;
            e.x += e.face * spd * dt;
            e.state = 'walk';
            if (e.type === 'brute' && rnd() < dt * 0.6) st.shake = Math.max(st.shake, 2);
          } else {
            e.state = 'idle';
            e.cool -= dt;
            if (e.cool <= 0) {
              e.state = 'wind'; e.wind = 0.32; e.cool = 1.4 + rnd() * 0.8;
            }
          }
        }
        if (e.state === 'wind') {
          e.wind -= dt;
          if (e.wind <= 0) { e.state = 'attack'; e.atk = 0.16; e.punched = false; }
        }
        if (e.state === 'attack') {
          e.atk -= dt;
          if (!e.punched && Math.abs(p.x - e.x) < 44 && Math.abs(p.y - e.y) < 56) {
            e.punched = true;
            hurtPlayer(e.type === 'brute' ? 14 : 9, e.x);
          }
          if (e.atk <= 0) e.state = 'idle';
        }
        // 적이 화면 밖으로 너무 나가면
        if (e.x < st.cam - 80) e.x = st.cam - 80;
        if (e.x > WORLD - 10) e.x = WORLD - 10;
      }
      separate();

      // 보스 AI
      if (st.boss && !st.boss.dead) {
        var b = st.boss;
        b.flash = Math.max(0, b.flash - dt);
        b.walk += dt * 4;
        var bdx = p.x - b.x;
        b.face = bdx > 0 ? 1 : -1;
        b.hitstun = Math.max(0, b.hitstun - dt);
        if (b.hitstun <= 0) {
          if (b.state === 'idle') {
            if (Math.abs(bdx) > 80) { b.x += b.face * 52 * dt; b.state = 'walk'; }
            else { b.cool -= dt; if (b.cool <= 0) { b.state = 'wind'; b.wind = 0.45; b.cool = 1.2 + rnd(); } }
          } else if (b.state === 'walk') {
            b.cool -= dt;
            if (b.cool <= 0 && Math.abs(bdx) < 90) { b.state = 'wind'; b.wind = 0.4; b.cool = 1.4; }
          } else if (b.state === 'wind') {
            b.wind -= dt;
            if (b.wind <= 0) { b.state = 'attack'; b.atk = 0.2; b.punched = false; }
          } else if (b.state === 'attack') {
            b.atk -= dt;
            if (!b.punched && Math.abs(p.x - b.x) < 78 && Math.abs(p.y - b.y) < 70) {
              b.punched = true; hurtPlayer(18, b.x); st.shake = 16;
            }
            if (b.atk <= 0) b.state = 'idle';
          }
        }
        b.x = clamp(b.x, 2600, WORLD - 40);
      }

      // 파티클
      for (var pi = st.parts.length - 1; pi >= 0; pi--) {
        var pa = st.parts[pi];
        pa.x += pa.vx * dt; pa.y += pa.vy * dt; pa.vy += 260 * dt; pa.vx *= 0.98; pa.life -= dt;
        if (pa.life <= 0) st.parts.splice(pi, 1);
      }
      for (var ti = st.texts.length - 1; ti >= 0; ti--) {
        var tx = st.texts[ti]; tx.y -= 26 * dt; tx.life -= dt;
        if (tx.life <= 0) st.texts.splice(ti, 1);
      }
      // 비
      for (var ri = 0; ri < st.rain.length; ri++) {
        var ra = st.rain[ri];
        ra.y += ra.v * dt; ra.x -= ra.v * 0.22 * dt;
        if (ra.y > H) { ra.y = -10; ra.x = rnd() * (W + 80); }
      }
      st.msgT = Math.max(0, st.msgT - dt);
      prev.a = input.a; prev.b = input.b; prev.c = input.c;
      st.p.hp = clamp(st.p.hp, 0, st.p.maxHp);
    }

    function drawCity() {
      // 하늘
      var g = ctx.createLinearGradient(0, 0, 0, GROUND);
      g.addColorStop(0, '#070a12'); g.addColorStop(0.45, '#101020'); g.addColorStop(0.8, '#241a1c'); g.addColorStop(1, '#3a2420');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, GROUND);
      // 구름
      ctx.globalAlpha = .18;
      ctx.fillStyle = '#48506a';
      for (var cl = 0; cl < 3; cl++) {
        var cx0 = ((cl * 170 - st.cam * .04 + st.t * 1.5) % (W + 200)) - 80;
        ctx.beginPath(); ctx.ellipse(cx0, 62 + cl * 18, 62, 9, 0, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.ellipse(cx0 + 34, 58 + cl * 18, 34, 7, 0, 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1;
      // 달
      var mg = ctx.createRadialGradient(292, 74, 16, 292, 74, 58);
      mg.addColorStop(0, 'rgba(240,225,180,.22)'); mg.addColorStop(1, 'rgba(240,225,180,0)');
      ctx.fillStyle = mg; ctx.fillRect(232, 14, 120, 120);
      ctx.fillStyle = '#e8dcc0'; ctx.beginPath(); ctx.arc(292, 74, 22, 0, 7); ctx.fill();
      ctx.fillStyle = '#d0c4a8'; ctx.beginPath(); ctx.arc(286, 70, 4, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(298, 84, 6, 0, 7); ctx.fill();
      // 별
      for (var s0 = 0; s0 < 18; s0++) {
        ctx.globalAlpha = .3 + (s0 % 3) * .2;
        ctx.fillStyle = '#cfd8e8';
        ctx.fillRect((s0 * 41 + 13) % W, (s0 * 23) % 110, 1, 1);
      }
      ctx.globalAlpha = 1;

      // 원경 빌딩
      var par = st.cam * 0.12;
      for (var i = 0; i < 11; i++) {
        var bx = ((i * 57 - par) % (W + 140)) - 50;
        var bh = 100 + (i * 47) % 115;
        var by = GROUND - bh;
        ctx.fillStyle = i % 2 ? '#10131f' : '#0c0f1a';
        ctx.fillRect(bx, by, 48, bh);
        if (i % 3 === 0) { ctx.fillRect(bx + 10, by - 12, 2, 12); ctx.fillStyle = '#e0553c'; ctx.fillRect(bx + 9, by - 14, 4, 3); }
        if (i % 4 === 0) { ctx.fillStyle = '#0c0f1a'; ctx.fillRect(bx + 28, by - 20, 14, 10); ctx.fillRect(bx + 30, by - 26, 10, 6); }
        for (var wy = 0; wy < 16; wy++) for (var wx = 0; wx < 3; wx++) {
          if ((i + wy * 2 + wx) % 5 === 0) {
            ctx.fillStyle = (i + wy) % 3 ? '#c8952e' : '#5a8a94';
            ctx.fillRect(bx + 6 + wx * 13, by + 8 + wy * 9, 4, 5);
          }
        }
      }
      // 중경 빌딩 + 네온
      var par2 = st.cam * 0.4;
      for (var j = 0; j < 8; j++) {
        var bx2 = ((j * 88 - par2) % (W + 170)) - 70;
        var bh2 = 150 + (j * 61) % 105;
        var by2 = GROUND - bh2;
        ctx.fillStyle = j % 2 ? '#171a24' : '#1c1a22';
        ctx.fillRect(bx2, by2, 68, bh2);
        ctx.fillStyle = '#242832';
        ctx.fillRect(bx2, by2, 68, 3);
        for (var wy2 = 0; wy2 < 15; wy2++) for (var wx2 = 0; wx2 < 4; wx2++) {
          if ((j * 3 + wy2 + wx2 * 2) % 4 === 0) {
            ctx.fillStyle = (j + wx2) % 3 === 0 ? '#f0c060' : '#8ab8c0';
            ctx.globalAlpha = .65 + .25 * Math.sin(st.t * 2 + j + wy2);
            ctx.fillRect(bx2 + 7 + wx2 * 15, by2 + 10 + wy2 * 12, 6, 6);
            ctx.globalAlpha = 1;
          }
        }
        // 세로 네온
        if (j % 3 === 0) {
          var nc = j % 2 ? '#e0553c' : '#58c47a';
          ctx.globalAlpha = .5 + .3 * Math.sin(st.t * 3 + j);
          ctx.fillStyle = nc;
          ctx.fillRect(bx2 + 56, by2 + 18, 4, 10);
          ctx.fillRect(bx2 + 56, by2 + 32, 4, 6);
          ctx.fillRect(bx2 + 56, by2 + 42, 4, 12);
          ctx.globalAlpha = 1;
        }
        // 처마
        ctx.fillStyle = '#0e1016';
        ctx.fillRect(bx2 - 2, GROUND - 26, 72, 26);
      }
      // 가게 앞 (어닝, 셔터)
      var par3 = st.cam * 0.8;
      for (var k2 = 0; k2 < 6; k2++) {
        var sx = ((k2 * 132 - par3) % (W + 240)) - 120;
        var sw = 104;
        // 셔터
        ctx.fillStyle = '#1a1c20'; ctx.fillRect(sx + 8, GROUND - 88, sw - 16, 62);
        ctx.fillStyle = '#22252a';
        for (var sh = 0; sh < 8; sh++) ctx.fillRect(sx + 8, GROUND - 86 + sh * 7, sw - 16, 2);
        // 어닝
        ctx.fillStyle = k2 % 2 ? '#7a2e28' : '#2e4a3a';
        ctx.beginPath();
        ctx.moveTo(sx, GROUND - 92); ctx.lineTo(sx + sw, GROUND - 92);
        ctx.lineTo(sx + sw - 10, GROUND - 78); ctx.lineTo(sx + 10, GROUND - 78);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.08)';
        for (var aw = 0; aw < 6; aw++) ctx.fillRect(sx + 6 + aw * 18, GROUND - 91, 8, 12);
        // 간판
        ctx.fillStyle = '#0e1012'; ctx.fillRect(sx + 12, GROUND - 106, 52, 12);
        ctx.fillStyle = k2 % 2 ? '#e0a03c' : '#7fd8c0';
        ctx.globalAlpha = .55 + .25 * Math.sin(st.t * 2.4 + k2);
        ctx.fillRect(sx + 16, GROUND - 103, 6, 6); ctx.fillRect(sx + 26, GROUND - 103, 10, 6);
        ctx.fillRect(sx + 40, GROUND - 103, 18, 3);
        ctx.globalAlpha = 1;
        // 문
        ctx.fillStyle = '#0a0b0d'; ctx.fillRect(sx + sw - 30, GROUND - 60, 20, 60);
        ctx.fillStyle = '#2a2a26'; ctx.fillRect(sx + sw - 26, GROUND - 54, 12, 18);
      }
      // 가로등
      var lampStep = 190;
      for (var k = -1; k < 4; k++) {
        var lx = (k * lampStep - (st.cam % lampStep));
        ctx.fillStyle = '#2a2a26'; ctx.fillRect(lx, GROUND - 150, 3, 150);
        ctx.fillStyle = '#3a3a32'; ctx.fillRect(lx - 10, GROUND - 152, 23, 4);
        ctx.fillStyle = '#f5d48a'; ctx.fillRect(lx - 8, GROUND - 148, 18, 4);
        var lg = ctx.createRadialGradient(lx + 1, GROUND - 146, 2, lx + 1, GROUND - 146, 90);
        lg.addColorStop(0, 'rgba(245,200,110,.18)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = lg; ctx.fillRect(lx - 90, GROUND - 240, 185, 240);
        // 전선
        ctx.strokeStyle = 'rgba(20,22,26,.9)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(lx, GROUND - 148); ctx.quadraticCurveTo(lx + 95, GROUND - 128, lx + 190, GROUND - 148); ctx.stroke();
      }
      // 바닥
      var gg = ctx.createLinearGradient(0, GROUND, 0, H);
      gg.addColorStop(0, '#33292a'); gg.addColorStop(0.3, '#221c1e'); gg.addColorStop(1, '#100e12');
      ctx.fillStyle = gg; ctx.fillRect(0, GROUND, W, H - GROUND);
      ctx.fillStyle = '#4a3c38'; ctx.fillRect(0, GROUND, W, 3);
      ctx.fillStyle = '#3a3030'; ctx.fillRect(0, GROUND + 3, W, 1);
      // 보도 타일
      ctx.fillStyle = 'rgba(255,255,255,.03)';
      for (var tx = 0; tx < W; tx += 26) ctx.fillRect(tx, GROUND + 8, 1, 14);
      // 맨홀
      for (var mh = 0; mh < 3; mh++) {
        var mx = ((mh * 220 - st.cam * 0.9) % (W + 120)) - 60;
        ctx.fillStyle = '#1a181a'; ctx.beginPath(); ctx.ellipse(mx, GROUND + 30, 20, 5, 0, 0, 7); ctx.fill();
        ctx.strokeStyle = '#3a3638'; ctx.stroke();
      }
      // 웅덩이
      for (var i2 = 0; i2 < 6; i2++) {
        var px = ((i2 * 97 - st.cam * 0.9) % (W + 100)) - 50;
        ctx.fillStyle = 'rgba(245,190,110,.07)';
        ctx.beginPath(); ctx.ellipse(px, GROUND + 24 + (i2 % 3) * 14, 28, 4, 0, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(120,200,220,.04)';
        ctx.beginPath(); ctx.ellipse(px + 8, GROUND + 25 + (i2 % 3) * 14, 12, 2, 0, 0, 7); ctx.fill();
      }
      // 안개
      var fg2 = ctx.createLinearGradient(0, GROUND - 40, 0, GROUND + 10);
      fg2.addColorStop(0, 'rgba(40,30,40,0)'); fg2.addColorStop(1, 'rgba(40,26,30,.35)');
      ctx.fillStyle = fg2; ctx.fillRect(0, GROUND - 40, W, 50);
    }

    function drawPerson(x, y, face, state, atk, walk, col, scale, flash) {
      scale = scale || 1;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(face * scale, scale);
      var bob = state === 'walk' ? Math.sin(walk) * 2 : 0;
      var skin = flash ? '#ffffff' : '#e0b088';
      // 그림자
      ctx.globalAlpha = 0.3; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(0, 0, 16, 4, 0, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
      // 다리
      ctx.fillStyle = col.dark;
      if (state === 'walk') {
        ctx.fillRect(-7, -22 + bob, 6, 22); ctx.fillRect(2, -22 - bob, 6, 22);
      } else { ctx.fillRect(-7, -22, 6, 22); ctx.fillRect(2, -22, 6, 22); }
      // 몸통
      ctx.fillStyle = flash ? '#fff' : col.body;
      ctx.fillRect(-9, -50 + bob, 18, 30);
      ctx.fillStyle = flash ? '#fff' : col.trim;
      ctx.fillRect(-9, -50 + bob, 18, 4);
      // 팔
      var armY = -46 + bob;
      if (state === 'attack') {
        var ext = atk === 3 ? 24 : 18;
        ctx.fillStyle = skin;
        ctx.fillRect(6, armY, ext, 6);
        ctx.fillRect(6 + ext, armY - 2, 6, 10);
        ctx.fillStyle = '#f5f0d8'; ctx.globalAlpha = 0.5;
        ctx.fillRect(6 + ext + 8, armY - 4, 10, 2);
        ctx.globalAlpha = 1;
      } else if (state === 'wind') {
        ctx.fillStyle = skin; ctx.fillRect(2, armY - 4, 8, 6);
      } else {
        ctx.fillStyle = skin;
        ctx.fillRect(6, armY, 6, 16); ctx.fillRect(-12, armY, 6, 16);
      }
      // 머리
      ctx.fillStyle = skin; ctx.fillRect(-7, -66 + bob, 14, 15);
      ctx.fillStyle = col.hair; ctx.fillRect(-8, -67 + bob, 16, 6);
      ctx.fillRect(-8, -62 + bob, 3, 8);
      ctx.fillStyle = '#2a1a18'; ctx.fillRect(3, -59 + bob, 2, 3);
      ctx.restore();
    }

    function render() {
      ctx.save();
      ctx.clearRect(0, 0, W, H);
      if (!st) { ctx.restore(); return; }
      var sh = st.shake;
      ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
      drawCity();

      ctx.save();
      ctx.translate(-st.cam, 0);
      // 월드 경계 표시
      ctx.fillStyle = '#1a1618'; ctx.fillRect(WORLD, 0, 40, H);
      // 적
      st.enemies.forEach(function (e) {
        if (e.dead && e.deathT > 0.6) return;
        var col = e.type === 'brute' ? { body: '#5a4430', dark: '#2e2218', trim: '#c8a060', hair: '#1a1410' }
          : { body: '#8a3038', dark: '#3a1a1e', trim: '#e0553c', hair: '#201418' };
        drawPerson(e.x, e.y, e.face, e.state, e.state === 'attack' ? 1 : 0, e.walk, col, e.scale, e.flash > 0);
        if (e.hp < e.maxHp && !e.dead) {
          ctx.fillStyle = '#221014'; ctx.fillRect(e.x - 16, e.y - 84 * e.scale, 32, 4);
          ctx.fillStyle = '#e0553c'; ctx.fillRect(e.x - 16, e.y - 84 * e.scale, 32 * (e.hp / e.maxHp), 4);
        }
      });
      // 보스
      if (st.boss) {
        var b = st.boss;
        if (b.dead) {
          ctx.globalAlpha = Math.max(0, 1 - b.deathT / 1.2);
          drawPerson(b.x, b.y + b.deathT * 20, b.face, 'hurt', 0, 0, { body: '#3a2a44', dark: '#1e1622', trim: '#e0b040', hair: '#121014' }, 1.6, true);
          ctx.globalAlpha = 1;
        } else {
          drawPerson(b.x, b.y, b.face, b.state === 'wind' ? 'walk' : b.state, b.state === 'attack' ? 3 : 0, b.walk, { body: '#3a2a44', dark: '#1e1622', trim: '#e0b040', hair: '#121014' }, 1.6, b.flash > 0);
          if (b.state === 'wind') {
            ctx.globalAlpha = 0.4 + 0.3 * Math.sin(st.t * 24);
            ctx.fillStyle = '#e0553c'; ctx.fillRect(b.x - 30, b.y - 130, 60, 4);
            ctx.globalAlpha = 1;
          }
        }
      }
      // 플레이어
      if (!st.gameOver) {
        var p = st.p;
        var blink = p.inv > 0 && Math.floor(st.t * 16) % 2 === 0;
        if (!blink) drawPerson(p.x, p.y, p.face, p.state, p.atk, p.walk, { body: '#2a4a6a', dark: '#16232e', trim: '#7fe0c8', hair: '#1a1414' }, 1, false);
      }
      // 파티클
      st.parts.forEach(function (pa) {
        ctx.globalAlpha = Math.max(0, pa.life / pa.max);
        ctx.fillStyle = pa.c; ctx.fillRect(pa.x | 0, pa.y | 0, pa.s, pa.s);
      });
      ctx.globalAlpha = 1;
      // 텍스트
      st.texts.forEach(function (tx) {
        ctx.globalAlpha = Math.min(1, tx.life * 2);
        ctx.fillStyle = tx.c; ctx.font = 'bold 13px "GalmuriMono11", monospace'; ctx.textAlign = 'center';
        ctx.fillText(tx.s, tx.x, tx.y);
      });
      ctx.globalAlpha = 1;
      ctx.restore();

      // 비
      ctx.strokeStyle = 'rgba(150,190,200,0.18)'; ctx.lineWidth = 1;
      st.rain.forEach(function (ra) {
        ctx.beginPath(); ctx.moveTo(ra.x, ra.y); ctx.lineTo(ra.x - 2, ra.y + ra.l); ctx.stroke();
      });

      // HUD
      ctx.fillStyle = 'rgba(8,10,14,0.55)'; ctx.fillRect(0, 0, W, 44);
      ctx.fillStyle = '#1a1418'; ctx.fillRect(12, 14, 108, 12);
      ctx.fillStyle = st.p.hp > 30 ? '#58c47a' : '#e0553c'; ctx.fillRect(12, 14, 108 * (st.p.hp / st.p.maxHp), 12);
      ctx.strokeStyle = '#c8b890'; ctx.strokeRect(11.5, 13.5, 109, 13);
      ctx.fillStyle = '#f0d8a0'; ctx.font = '9px "GalmuriMono11", monospace'; ctx.textAlign = 'left';
      ctx.fillText('HP', 12, 10);
      for (var li = 0; li < st.lives; li++) {
        ctx.fillStyle = '#7fe0c8'; ctx.fillRect(132 + li * 11, 15, 7, 9);
        ctx.fillStyle = '#16232e'; ctx.fillRect(134 + li * 11, 18, 3, 3);
      }
      ctx.fillStyle = '#f0d8a0'; ctx.textAlign = 'center';
      ctx.fillText('STAGE ' + st.stage, W / 2 + 20, 10);
      // 필살기
      for (var si = 0; si < 2; si++) {
        ctx.fillStyle = si < st.p.special ? '#f0a03c' : '#2a2420';
        ctx.fillRect(W - 40 + si * 14, 12, 10, 10);
      }
      // 보스 HP
      if (st.boss && !st.boss.dead) {
        var br = st.boss.hp / st.boss.maxHp;
        ctx.fillStyle = '#1a1014'; ctx.fillRect(30, 50, W - 60, 8);
        ctx.fillStyle = '#e0553c'; ctx.fillRect(30, 50, (W - 60) * br, 8);
        ctx.strokeStyle = '#f0c060'; ctx.strokeRect(29.5, 49.5, W - 59, 9);
        ctx.fillStyle = '#f0c060'; ctx.font = '8px "GalmuriMono11", monospace'; ctx.textAlign = 'center';
        ctx.fillText('IRON JAW', W / 2, 47);
      }
      if (st.msgT > 0) {
        ctx.globalAlpha = Math.min(1, st.msgT);
        ctx.fillStyle = '#f0d8a0'; ctx.font = 'bold 22px "GalmuriMono11", monospace'; ctx.textAlign = 'center';
        ctx.fillText(st.msg, W / 2, 180);
        ctx.globalAlpha = 1;
      }
      if (st.flash > 0) { ctx.fillStyle = 'rgba(255,240,200,' + st.flash * 1.5 + ')'; ctx.fillRect(0, 0, W, H); }
      // 콤보
      if (st.p.hitCombo >= 2) {
        ctx.fillStyle = '#f0c060'; ctx.font = 'bold 14px "GalmuriMono11", monospace'; ctx.textAlign = 'left';
        ctx.fillText(st.p.hitCombo + ' HIT', 14, 62);
      }
      ctx.restore();
    }

    return {
      start: function (seed) { prev = { a: false, b: false, c: false }; reset(seed); },
      update: update,
      render: render,
      destroy: function () { st = null; },
      getDebugState: function () { return { score: st ? st.score : 0, lives: st ? st.lives : 0, gameOver: st ? st.gameOver : true, frame: st ? st.frame : 0 }; },
      continueGame: function () {
        if (!st) return;
        st.lives = 1; st.gameOver = false; st.overSent = false;
        st.p.hp = 100; st.p.inv = 3; st.p.state = 'idle'; st.hitstop = 0;
      },
      getRunInfo: function () {
        return st ? { maxCombo: st.maxCombo, bossKills: st.bossKills, stage: st.stage,
          x: Math.round(st.p.x), hp: Math.round(st.p.hp), enemies: st.enemies.length, boss: !!st.boss, state: st.p.state } : { maxCombo: 0, bossKills: 0, stage: 1 };
      }
    };
  }

  var demo = [];
  (function () {
    for (var f = 0; f < 60; f++) {
      var t = f * 0.5;
      var input = { left: false, right: true, up: false, down: false, a: false, b: false, c: false };
      input.a = (f % 4 === 0);
      input.b = (f % 17 === 0);
      input.c = (f % 37 === 0);
      demo.push({ t: t, input: input });
    }
  })();

  window.MY_ARCADE_GAMES.push({
    id: 'action', genre: 'ACTION', title: 'NEON STREET', tagline: '네온이 꺼지기 전에',
    accent: '#e0553c',
    sticker: {
      controls: '이동: 좌우 / 공격: A 연타 / 점프: B / 필살기: C',
      secrets: ['점프 중 A는 내려찍기. 보스 정수리에 맞으면 두 배.', '체력이 반 이하면 C가 화면 전체를 때린다.']
    },
    demoFrames: demo,
    create: create
  });
})();
