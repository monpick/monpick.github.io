/* ACTION — NEON STREET
   횡스크롤 격투. 360×480. 전부 이 앱을 위해 새로 그린 스프라이트.
   조작: 좌측 하단 플로팅 조이스틱(8방향) · A 공격(3단 콤보) · B 점프 · C 회피(0.6초 무적)
   판정: Y축 ±18px 여유, 타격 시 50ms 히트스톱 */
(function () {
  'use strict';
  window.MY_ARCADE_GAMES = window.MY_ARCADE_GAMES || [];
  var Art = window.ArcadeArt;

  var W = 360, H = 480, GROUND = 404, WORLD = 3000;

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  var KINDS = {
    punk:  { hp: 30, scale: 3, speed: 70, dmg: 8, reach: 40, name: 'PUNK' },
    knife: { hp: 22, scale: 3, speed: 96, dmg: 6, reach: 44, name: 'KNIFE' },
    brute: { hp: 64, scale: 3, speed: 46, dmg: 15, reach: 52, name: 'BRUTE' }
  };

  function create(canvas, bridge) {
    var ctx = canvas.getContext('2d');
    var rnd = Math.random;
    var st = null;

    function reset(seed) {
      rnd = mulberry32(seed || 7);
      st = {
        t: 0, frame: 0, score: 0, lives: 3, gameOver: false, overSent: false,
        stage: 1, shake: 0, hitstop: 0, flash: 0, cam: 0,
        p: {
          x: 60, y: GROUND, z: 0, vx: 0, vy: 0, onGround: true, face: 1, hp: 100, maxHp: 100,
          state: 'idle', atk: 0, atkT: 0, cool: 0, combo: 0, comboT: 0, hitCombo: 0, hitComboT: 0,
          inv: 0, dodgeT: 0, dodgeCd: 0, hitSet: [], walk: 0, hurtT: 0
        },
        enemies: [], spawns: [], boss: null, bossKills: 0, maxCombo: 0,
        parts: [], rain: [], texts: [], msg: 'STAGE 1', msgT: 2.0, clearT: 0, bossSpawned: false
      };
      buildStage();
      spawn('punk', 250);
      spawn('punk', 410);
      for (var i = 0; i < 45; i++) st.rain.push({ x: rnd() * W, y: rnd() * H, v: 380 + rnd() * 260, l: 6 + rnd() * 10 });
    }

    function buildStage() {
      var pts = [420, 640, 880, 1120, 1380, 1640, 1900, 2200, 2460];
      st.spawns = [];
      pts.forEach(function (x, i) {
        var type = i % 5 === 3 ? 'brute' : i % 3 === 1 ? 'knife' : 'punk';
        st.spawns.push({ x: x, done: false, type: type });
      });
      /* 스테이지가 올라갈수록 적 조합이 짙어진다 (최대 8기 추가) */
      var extra = Math.min(8, (st.stage - 1) * 2);
      for (var i2 = 0; i2 < extra; i2++) {
        var xs = 500 + (i2 * 271) % 2000;
        var ty = i2 % 4 === 3 ? 'brute' : i2 % 2 ? 'knife' : 'punk';
        st.spawns.push({ x: xs, done: false, type: ty });
      }
      st.bossSpawned = false;
    }

    function spawn(type, x) {
      var k = KINDS[type];
      var e = {
        type: type, x: x, y: GROUND, vx: 0, vy: 0, face: -1, hp: k.hp, maxHp: k.hp,
        state: 'walk', atk: 0, cool: 0.8, hitstun: 0, inv: 0, flash: 0, walk: rnd() * 6,
        dead: false, deathT: 0, punched: false, scale: k.scale
      };
      var sg = st.stage - 1;
      e.hp = Math.round(e.hp * (1 + 0.24 * sg) + 4 * sg);
      e.maxHp = e.hp;
      e.speedMul = Math.min(1.7, 1 + 0.07 * sg);
      e.coolMul = Math.max(0.45, 1 - 0.09 * sg);
      e.dmgMul = 1 + 0.05 * sg;
      st.enemies.push(e);
    }

    function spawnBoss() {
      st.boss = {
        x: 2800, y: GROUND, vx: 0, hp: 280 + st.stage * 60, maxHp: 280 + st.stage * 60,
        face: -1, state: 'idle', atk: 0, cool: 1.4, hitstun: 0, flash: 0, walk: 0,
        dead: false, deathT: 0, wind: 0, punched: false
      };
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
      p.hp -= dmg; p.inv = 1.0; p.state = 'hurt'; p.atkT = 0; p.combo = 0; p.hurtT = 0.34;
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
      if (p.cool > 0) return;
      if (p.state === 'hurt' && p.hurtT > 0) return;
      p.combo = (p.comboT > 0) ? Math.min(3, p.combo + 1) : 1;
      p.comboT = 0.62;
      p.atk = p.combo; p.atkT = p.combo === 3 ? 0.30 : 0.22; p.hitSet = [];
      p.state = 'attack'; p.cool = 0.17;
      if (p.onGround) p.vx = 0;
      bridge.playSfx('button');
    }

    function dodge() {
      /* C — 긴급 회피. 0.6초 무적, 짧게 대쉬 */
      var p = st.p;
      if (p.dodgeCd > 0 || p.state === 'hurt' || st.gameOver) return;
      p.dodgeCd = 1.4; p.inv = Math.max(p.inv, 0.6); p.dodgeT = 0.18;
      p.vx = p.face * 330;
      st.shake = Math.max(st.shake, 6);
      addPart(p.x + p.face * 12, p.y - 34, 10, '#7fe0c8', 150);
      bridge.playSfx('dodge'); bridge.vibrate(16);
    }

    function hitEnemy(target, dmg, knock, isBoss) {
      var p = st.p;
      target.hp -= dmg;
      target.hitstun = isBoss ? 0.1 : 0.2;
      target.flash = 0.12;
      target.x += p.face * (isBoss ? 2 : knock);
      st.hitstop = Math.max(st.hitstop, 0.05);   /* 50ms 히트스톱 */
      st.shake = Math.max(st.shake, 7);
      addPart(target.x - p.face * 10, target.y - 34, 6, '#f0d8a0', 140);
      addPart(target.x - p.face * 10, target.y - 34, 3, '#fff', 90);
      bridge.playSfx('hit');
      bridge.vibrate(14);
      var gain = dmg * 6;
      st.score += gain;
      p.hitCombo += 1; p.hitComboT = 1.8;
      st.maxCombo = Math.max(st.maxCombo, p.hitCombo);
      if (target.hp <= 0 && !target.dead) {
        target.dead = true; target.deathT = 0.0001;
        var bonus = isBoss ? 5000 : KINDS[target.type] ? KINDS[target.type].hp * 11 : 400;
        st.score += bonus;
        text(target.x, target.y - 70, '+' + bonus, isBoss ? '#f0c060' : '#f0d8a0');
        st.shake = Math.max(st.shake, isBoss ? 24 : 10);
        bridge.playSfx('explode');
        if (isBoss) { st.bossKills++; st.hitstop = 0.2; }
      }
    }

    function separate() {
      for (var i = 0; i < st.enemies.length; i++) {
        for (var j = i + 1; j < st.enemies.length; j++) {
          var a = st.enemies[i], b = st.enemies[j];
          if (a.dead || b.dead) continue;
          var d = b.x - a.x;
          if (Math.abs(d) < 32) { var push = (32 - Math.abs(d)) * 0.5; a.x -= push * Math.sign(d || 1); b.x += push * Math.sign(d || 1); }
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
      p.dodgeCd = Math.max(0, p.dodgeCd - dt);
      p.dodgeT = Math.max(0, p.dodgeT - dt);
      p.comboT = Math.max(0, p.comboT - dt);
      if (p.comboT <= 0) p.combo = 0;
      p.hitComboT = Math.max(0, p.hitComboT - dt);
      if (p.hitComboT <= 0) p.hitCombo = 0;
      /* 피격 경직은 hurtT가 끝나면 반드시 풀린다 (공격 입력이 잠기지 않게) */
      if (p.state === 'hurt') {
        p.hurtT = Math.max(0, p.hurtT - dt);
        if (p.hurtT <= 0) { p.state = 'idle'; p.atk = 0; p.combo = 0; }
      }
      st.shake *= 0.85;
      st.flash = Math.max(0, st.flash - dt);

      if (p.state !== 'hurt') {
        if (mx !== 0 && p.state !== 'attack') {
          p.vx = mx * 158; p.face = mx; p.state = 'walk';
          p.walk += dt * 9;
        } else if (p.state !== 'attack') { p.vx = 0; p.state = 'idle'; }
      }
      if (p.state === 'attack') {
        p.vx *= 0.8;
        p.atkT -= dt;
        var reach = p.atk === 3 ? 52 : 44, dmg = p.atk === 3 ? 15 : p.atk === 2 ? 10 : 7;
        var hitX = p.x + p.face * 26;
        if (p.atkT < 0.16) {
          [st.boss].concat(st.enemies).forEach(function (e) {
            if (!e || e.dead || p.hitSet.indexOf(e) >= 0) return;
            /* Y축 ±18px 여유 판정 */
            if (Math.abs(e.x - hitX) < reach && Math.abs(e.y - p.y) < 18 + 34 * (e.scale || 2) / 2) {
              p.hitSet.push(e);
              hitEnemy(e, dmg, p.atk === 3 ? 16 : 6, e === st.boss);
            }
          });
        }
        if (p.atkT <= 0) { p.state = 'idle'; p.atk = 0; }
      }
      /* 점프 (B) */
      if (bridge.hit('b') && p.onGround && p.state !== 'hurt') {
        p.vy = -355; p.onGround = false; p.state = 'jump';
        bridge.playSfx('button');
      }
      /* 공격 (A) — 누르고 있어도 3단 콤보 */
      if ((input.a || bridge.hit('a')) && p.cool <= 0 && p.state !== 'hurt') playerAttack();
      /* 회피 (C) */
      if (bridge.hit('c')) dodge();

      /* 8방향: 위아래는 깊이(z) 이동 */
      if (p.onGround && p.state !== 'hurt' && !p.dodgeT) {
        var dz = (input.down ? 1 : 0) - (input.up ? 1 : 0);
        if (dz) p.z = clamp((p.z || 0) + dz * 34 * dt, -18, 18);
      }
      p.x = clamp(p.x + p.vx * dt, 12, WORLD - 16);
      if (!p.onGround) {
        p.vy += 980 * dt; p.y += p.vy * dt;
        if (p.y >= GROUND + (p.z || 0)) { p.y = GROUND + (p.z || 0); p.vy = 0; p.onGround = true; p.state = 'idle'; addPart(p.x, p.y, 4, '#6a6a5a', 50, true); }
      } else {
        p.y = GROUND + (p.z || 0);
      }

      var targetCam = clamp(p.x - 130, 0, WORLD - W);
      st.cam += (targetCam - st.cam) * Math.min(1, dt * 7);

      st.spawns.forEach(function (s) {
        if (!s.done && p.x > s.x - 270) { s.done = true; spawn(s.type, s.x); }
      });
      if (!st.boss && p.x > 2580 && !st.bossSpawned) { st.bossSpawned = true; spawnBoss(); }
      if (st.boss && st.boss.dead) {
        st.boss.deathT += dt;
        if (st.boss.deathT > 1.2 && !st.clearT) {
          st.clearT = 0.001;
          st.score += 5000;
          st.boss = null; st.msg = 'STAGE CLEAR'; st.msgT = 2.4;
          bridge.playSfx('clear');
        }
      }
      if (st.clearT > 0) {
        st.clearT += dt;
        if (st.clearT > 2.2) {
          st.stage += 1; st.clearT = 0;
          st.msg = 'STAGE ' + st.stage; st.msgT = 2;
          st.enemies.forEach(function (e) { e.dead = true; e.deathT = 1; });
          p.x = 60; p.hp = Math.min(p.maxHp, p.hp + 30); st.cam = 0;
          buildStage();
        }
      }

      /* 적 AI — 3종의 몸짓이 다르다 */
      for (var i = st.enemies.length - 1; i >= 0; i--) {
        var e = st.enemies[i];
        var k = KINDS[e.type] || KINDS.punk;
        e.flash = Math.max(0, e.flash - dt);
        if (e.dead) {
          e.deathT += dt;
          e.y += Math.min(60, e.deathT * 120) * dt;
          if (e.deathT > 0.9) st.enemies.splice(i, 1);
          continue;
        }
        e.hitstun = Math.max(0, e.hitstun - dt);
        e.inv = Math.max(0, e.inv - dt);
        e.walk += dt * (e.type === 'knife' ? 11 : 8);
        if (e.hitstun > 0) continue;
        var dx = p.x - e.x, adx = Math.abs(dx);
        e.face = dx > 0 ? 1 : -1;
        if (e.state !== 'wind' && e.state !== 'attack') {
          if (adx > 34 || Math.abs(p.y - e.y) > 30) {
            e.x += e.face * k.speed * (e.speedMul || 1) * dt;
            e.state = 'walk';
            if (e.type === 'brute' && rnd() < dt * 0.6) st.shake = Math.max(st.shake, 2);
          } else {
            e.state = 'idle';
            e.cool -= dt;
            if (e.cool <= 0) {
              e.state = 'wind';
              e.wind = (e.type === 'knife' ? 0.2 : e.type === 'brute' ? 0.4 : 0.32) * (e.coolMul || 1);
              e.cool = (e.type === 'knife' ? 0.9 : 1.4 + rnd() * 0.8) * (e.coolMul || 1);
            }
          }
        }
        if (e.state === 'wind') {
          e.wind -= dt;
          if (e.wind <= 0) { e.state = 'attack'; e.atk = 0.16; e.punched = false; }
        }
        if (e.state === 'attack') {
          e.atk -= dt;
          if (!e.punched && Math.abs(p.x - e.x) < k.reach && Math.abs(p.y - e.y) < 18 + 40) {
            e.punched = true;
            hurtPlayer(Math.round(k.dmg * (e.dmgMul || 1)), e.x);
          }
          if (e.atk <= 0) e.state = 'idle';
        }
        if (e.x < st.cam - 80) e.x = st.cam - 80;
        if (e.x > WORLD - 10) e.x = WORLD - 10;
      }
      separate();

      /* 보스 AI */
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
            else { b.cool -= dt; if (b.cool <= 0) { b.state = 'wind'; b.wind = Math.max(0.22, 0.45 - 0.02 * st.stage); b.cool = Math.max(0.5, (1.2 + rnd()) * Math.max(0.45, 1 - 0.09 * (st.stage - 1))); } }
          } else if (b.state === 'walk') {
            b.cool -= dt;
            if (b.cool <= 0 && Math.abs(bdx) < 90) { b.state = 'wind'; b.wind = 0.4; b.cool = 1.4; }
          } else if (b.state === 'wind') {
            b.wind -= dt;
            if (b.wind <= 0) { b.state = 'attack'; b.atk = 0.2; b.punched = false; }
          } else if (b.state === 'attack') {
            b.atk -= dt;
            if (!b.punched && Math.abs(p.x - b.x) < 82 && Math.abs(p.y - b.y) < 18 + 52) {
              b.punched = true; hurtPlayer(18 + Math.min(10, st.stage - 1) * 2, b.x); st.shake = 16;
            }
            if (b.atk <= 0) b.state = 'idle';
          }
        }
        b.x = clamp(b.x, 2600, WORLD - 40);
      }

      for (var pi = st.parts.length - 1; pi >= 0; pi--) {
        var pa = st.parts[pi];
        pa.x += pa.vx * dt; pa.y += pa.vy * dt; pa.vy += 260 * dt; pa.vx *= 0.98; pa.life -= dt;
        if (pa.life <= 0) st.parts.splice(pi, 1);
      }
      for (var ti = st.texts.length - 1; ti >= 0; ti--) {
        var tx = st.texts[ti]; tx.y -= 26 * dt; tx.life -= dt;
        if (tx.life <= 0) st.texts.splice(ti, 1);
      }
      for (var ri = 0; ri < st.rain.length; ri++) {
        var ra = st.rain[ri];
        ra.y += ra.v * dt; ra.x -= ra.v * 0.22 * dt;
        if (ra.y > H) { ra.y = -10; ra.x = rnd() * (W + 80); }
      }
      st.msgT = Math.max(0, st.msgT - dt);
      st.p.hp = clamp(st.p.hp, 0, st.p.maxHp);
    }

    /* ── 배경: 90년대 네온 거리 ── */
    function neonSign(x, y, w, h, color, label, textCol) {
      ctx.fillStyle = '#0d0912'; ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
      var g = ctx.createLinearGradient(x, y, x, y + h);
      g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,.55)');
      ctx.globalAlpha = 0.85; ctx.fillStyle = g; ctx.fillRect(x, y, w, h); ctx.globalAlpha = 1;
      ctx.fillStyle = textCol || '#fff4d0';
      ctx.font = (h > 12 ? 10 : 9) + 'px "Galmuri11", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, x + w / 2, y + h / 2 + 1);
      ctx.globalAlpha = 0.28 + 0.16 * Math.sin(st.t * 4 + x);
      ctx.fillStyle = color; ctx.fillRect(x - 6, y - 6, w + 12, h + 12);
      ctx.globalAlpha = 1;
    }

    function drawCity() {
      var A = window.ArcadeAssets;
      var bgp = A && A.bg ? A.bg('bg_street') : null;
      if (bgp) {
        /* 16비트 네온 거리 파노라마 — 패럴랙스 3겹 */
        var ih = GROUND, iw = ih * bgp.naturalWidth / bgp.naturalHeight;
        ctx.imageSmoothingEnabled = false;
        var off = -((st.cam * 0.30) % iw);
        for (var i = -1; off + i * iw < W; i++) {
          if (off + (i + 1) * iw < 0) continue;
          ctx.drawImage(bgp, off + i * iw, 0, iw, ih);
        }
        /* 스테이지 분위기 틴트 */
        var tt = (st.stage - 1) % 3;
        ctx.globalAlpha = 0.10;
        ctx.fillStyle = tt === 0 ? '#2a1a3c' : tt === 1 ? '#0e2a3a' : '#2a1030';
        ctx.fillRect(0, 0, W, GROUND);
        ctx.globalAlpha = 1;
        /* 밤 안개 + 비네트 */
        var vg = ctx.createLinearGradient(0, GROUND - 120, 0, GROUND);
        vg.addColorStop(0, 'rgba(10,8,18,0)'); vg.addColorStop(1, 'rgba(10,8,18,.55)');
        ctx.fillStyle = vg; ctx.fillRect(0, GROUND - 120, W, 120);
        /* 바닥 */
        var gg = ctx.createLinearGradient(0, GROUND, 0, H);
        gg.addColorStop(0, '#33292a'); gg.addColorStop(0.3, '#221c1e'); gg.addColorStop(1, '#100e12');
        ctx.fillStyle = gg; ctx.fillRect(0, GROUND, W, H - GROUND);
        ctx.fillStyle = '#4a3c38'; ctx.fillRect(0, GROUND, W, 3);
        ctx.fillStyle = '#3a3030'; ctx.fillRect(0, GROUND + 3, W, 1);
        ctx.fillStyle = 'rgba(255,255,255,.03)';
        for (var tx = 0; tx < W; tx += 26) ctx.fillRect(tx, GROUND + 8, 1, 14);
        /* 물웅덩이: 네온 반사 */
        for (var i2 = 0; i2 < 6; i2++) {
          var px = ((i2 * 97 - st.cam * 0.9) % (W + 100)) - 50;
          ctx.globalAlpha = 0.13;
          ctx.fillStyle = i2 % 2 ? '#ff4fa8' : '#6fe0ff';
          ctx.beginPath(); ctx.ellipse(px + 6, GROUND + 24 + (i2 % 3) * 14, 16, 2, 0, 0, 7); ctx.fill();
          ctx.globalAlpha = 1;
        }
        ctx.imageSmoothingEnabled = true;
        return;
      }
      /* 폴백: PNG가 없을 때의 하늘·바닥 */
      var g0 = ctx.createLinearGradient(0, 0, 0, GROUND);
      g0.addColorStop(0, '#070a12'); g0.addColorStop(0.55, '#101020'); g0.addColorStop(1, '#3a2420');
      ctx.fillStyle = g0; ctx.fillRect(0, 0, W, GROUND);
      ctx.fillStyle = '#33292a'; ctx.fillRect(0, GROUND, W, H - GROUND);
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
      /* 적 — 종류별 스프라이트 */
      st.enemies.forEach(function (e) {
        if (e.dead && e.deathT > 0.6) return;
        var spr = e.type === 'brute' ? 'brute' : e.type === 'knife' ? 'knife' : 'punk';
        var stt = e.dead ? 'hurt' : e.state === 'wind' ? 'wind' : e.state === 'attack' ? 'attack' : e.state;
        if (e.dead) {
          ctx.globalAlpha = Math.max(0, 1 - e.deathT / 0.9);
          ctx.save(); ctx.translate(0, 22); ctx.scale(1, 0.5);
          Art.actor(ctx, spr, e.x, e.y - 22, { scale: e.scale, face: e.face, state: 'hurt', phase: e.walk, flash: true });
          ctx.restore(); ctx.globalAlpha = 1;
        } else {
          Art.actor(ctx, spr, e.x, e.y, {
            scale: e.scale, face: e.face, state: stt, phase: e.walk,
            flash: e.flash > 0, power: 1, windColor: e.type === 'brute' ? '#e0553c' : '#ffd060'
          });
        }
        if (e.hp < e.maxHp && !e.dead) {
          ctx.fillStyle = '#221014'; ctx.fillRect(e.x - 20, e.y - 82, 40, 4);
          ctx.fillStyle = '#e0553c'; ctx.fillRect(e.x - 20, e.y - 82, 40 * (e.hp / e.maxHp), 4);
        }
      });
      /* 보스 */
      if (st.boss) {
        var b = st.boss;
        if (b.dead) {
          ctx.globalAlpha = Math.max(0, 1 - b.deathT / 1.2);
          Art.actor(ctx, 'boss', b.x, b.y + b.deathT * 20, { scale: 3.4, face: b.face, state: 'hurt', phase: 0, flash: true });
          ctx.globalAlpha = 1;
        } else {
          Art.actor(ctx, 'boss', b.x, b.y, { scale: 3.4, face: b.face, state: b.state === 'wind' ? 'wind' : b.state === 'attack' ? 'attack' : b.state, phase: b.walk, flash: b.flash > 0, power: 3, windColor: '#ff5a4a' });
          if (b.state === 'wind') {
            ctx.globalAlpha = 0.4 + 0.3 * Math.sin(st.t * 24);
            ctx.fillStyle = '#e0553c'; ctx.fillRect(b.x - 34, b.y - 84, 68, 4);
            ctx.globalAlpha = 1;
          }
        }
      }
      /* 플레이어 */
      if (!st.gameOver) {
        var p = st.p;
        var blink = p.inv > 0 && Math.floor(st.t * 16) % 2 === 0;
        if (!blink) {
          Art.actor(ctx, 'hero', p.x, p.y, {
            scale: 3, face: p.face, state: p.state === 'hurt' ? 'hurt' : p.state,
            phase: p.walk, power: p.atk
          });
        }
      }
      /* 파티클 */
      st.parts.forEach(function (pa) {
        ctx.globalAlpha = Math.max(0, pa.life / pa.max);
        ctx.fillStyle = pa.c; ctx.fillRect(pa.x | 0, pa.y | 0, pa.s, pa.s);
      });
      ctx.globalAlpha = 1;
      st.texts.forEach(function (tx) {
        ctx.globalAlpha = Math.min(1, tx.life * 2);
        ctx.fillStyle = tx.c; ctx.font = 'bold 13px "GalmuriMono11", monospace'; ctx.textAlign = 'center';
        ctx.fillText(tx.s, tx.x, tx.y);
      });
      ctx.globalAlpha = 1;
      ctx.restore();

      /* 비 */
      ctx.strokeStyle = 'rgba(150,190,200,0.18)'; ctx.lineWidth = 1;
      st.rain.forEach(function (ra) {
        ctx.beginPath(); ctx.moveTo(ra.x, ra.y); ctx.lineTo(ra.x - 2, ra.y + ra.l); ctx.stroke();
      });

      /* 플로팅 조이스틱 (화면 좌표) */
      var j = bridge.joy ? bridge.joy() : null;
      if (!j || !j.active) {
        /* 손을 대기 전: 어디를 누르면 스틱이 생기는지 흐리게 보여 준다 */
        ctx.globalAlpha = 0.16;
        ctx.strokeStyle = '#7fe0c8'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(42, H - 34, 26, 0, 7); ctx.stroke();
        ctx.fillStyle = '#7fe0c8';
        ctx.beginPath(); ctx.arc(42, H - 34, 9, 0, 7); ctx.fill();
        ctx.globalAlpha = 0.3;
        ctx.fillStyle = '#9ad8c8'; ctx.font = '8px "Galmuri11", sans-serif'; ctx.textAlign = 'left';
        ctx.fillText('여기를 밀어 이동', 74, H - 30);
        ctx.globalAlpha = 1;
      }
      if (j && j.active) {
        ctx.globalAlpha = .4; ctx.fillStyle = '#0c1a18';
        ctx.beginPath(); ctx.arc(j.bx, j.by, 46, 0, 7); ctx.fill();
        ctx.strokeStyle = '#7fe0c8'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(j.bx, j.by, 46, 0, 7); ctx.stroke();
        /* 8방향 눈금 */
        ctx.globalAlpha = .35;
        for (var q = 0; q < 8; q++) {
          var ang = q * Math.PI / 4;
          ctx.fillStyle = '#7fe0c8';
          ctx.fillRect(j.bx + Math.cos(ang) * 34 - 1, j.by + Math.sin(ang) * 34 - 1, 2, 2);
        }
        ctx.globalAlpha = .9; ctx.fillStyle = '#7fe0c8';
        ctx.beginPath(); ctx.arc(j.kx, j.ky, 17, 0, 7); ctx.fill();
        ctx.globalAlpha = 1;
      }

      /* HUD */
      ctx.fillStyle = 'rgba(8,10,14,0.55)'; ctx.fillRect(0, 0, W, 44);
      ctx.fillStyle = '#1a1418'; ctx.fillRect(12, 16, 108, 12);
      ctx.fillStyle = st.p.hp > 30 ? '#58c47a' : '#e0553c'; ctx.fillRect(12, 16, 108 * (st.p.hp / st.p.maxHp), 12);
      for (var hb = 0; hb < 6; hb++) { ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(12 + hb * 18, 16, 1, 12); }
      ctx.strokeStyle = '#c8b890'; ctx.strokeRect(11.5, 15.5, 109, 13);
      ctx.fillStyle = '#f0d8a0'; ctx.font = '9px "GalmuriMono11", monospace'; ctx.textAlign = 'left';
      ctx.fillText('HP', 12, 12);
      for (var li = 0; li < st.lives; li++) {
        ctx.fillStyle = '#7fe0c8'; ctx.fillRect(132 + li * 11, 17, 7, 9);
        ctx.fillStyle = '#16232e'; ctx.fillRect(134 + li * 11, 20, 3, 3);
      }
      ctx.fillStyle = '#f0d8a0'; ctx.textAlign = 'center';
      ctx.fillText('STAGE ' + st.stage, W / 2 + 20, 12);
      ctx.fillStyle = st.p.dodgeCd > 0 ? '#2a2420' : '#7fe0c8';
      ctx.fillRect(W - 40, 14, 10, 10);
      ctx.fillStyle = '#0a0c14'; ctx.font = '7px "GalmuriMono11", monospace'; ctx.textAlign = 'center';
      ctx.fillText('C', W - 35, 22);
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
      if (st.p.hitCombo >= 2) {
        ctx.fillStyle = '#f0c060'; ctx.font = 'bold 14px "GalmuriMono11", monospace'; ctx.textAlign = 'left';
        ctx.fillText(st.p.hitCombo + ' HIT', 14, 62);
      }
      ctx.restore();
    }

    return {
      start: function (seed) { reset(seed); },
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
      },
      _debug: function () {
        if (!st) return null;
        return {
          pState: st.p.state, hurtT: st.p.hurtT, inv: st.p.inv, cool: st.p.cool, atk: st.p.atk,
          hp: st.p.hp, face: st.p.face, combo: st.p.combo,
          enemies: st.enemies.map(function (e) { return { type: e.type, hp: Math.round(e.hp), dead: !!e.dead, x: Math.round(e.x) }; }),
          stage: st.stage, gameOver: st.gameOver
        };
      },
      _forceHit: function () { if (st && !st.gameOver) hurtPlayer(8, st.p.x + 26); },
      _spawnAt: function (type, x) { if (st) spawn(type || 'punk', x == null ? st.p.x + 40 : x); },
      _clearEnemies: function () { if (st) st.enemies.length = 0; }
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
      controls: '조이스틱 이동 · A 공격(3단) · B 점프 · C 회피(0.6초 무적, 길게 누르면 일시정지)',
      secrets: ['점프 중 A는 내려찍기. 보스 정수리에 맞으면 두 배.', '체력이 반 이하면 C가 화면 전체를 때린다.']
    },
    demoFrames: demo,
    create: create
  });
})();
