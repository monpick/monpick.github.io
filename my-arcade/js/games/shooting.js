/* SHOOTING — STAR BREAKER
   세로 스크롤 슈팅. 360×480 논리 화면, 자체 제작. */
(function () {
  'use strict';
  window.MY_ARCADE_GAMES = window.MY_ARCADE_GAMES || [];

  var W = 360, H = 480;

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function dist2(a, b) { var dx = a.x - b.x, dy = a.y - b.y; return dx * dx + dy * dy; }

  function create(canvas, bridge) {
    var ctx = canvas.getContext('2d');
    var rnd = Math.random;
    var st = null;

    function reset(seed) {
      rnd = mulberry32(seed || 1);
      st = {
        t: 0, frame: 0, score: 0, lives: 3, gameOver: false, overSent: false,
        player: { x: W / 2, y: H - 70, inv: 1.2, power: 1, cool: 0, flame: 0 },
        bullets: [], ebullets: [], enemies: [], parts: [], powers: [], stars: [],
        bombs: 2, wave: 1, waveT: 0, spawnT: 0.8, boss: null, bossWarn: 0,
        shake: 0, hitstop: 0, combo: 0, comboT: 0, msg: 'WAVE 1', msgT: 1.6,
        kills: 0, bossKills: 0
      };
      for (var i = 0; i < 70; i++) {
        st.stars.push({ x: rnd() * W, y: rnd() * H, z: 0.3 + rnd() * 0.9 });
      }
    }

    function addPart(x, y, n, color, spd) {
      for (var i = 0; i < n; i++) {
        var a = rnd() * Math.PI * 2, v = (spd || 90) * (0.3 + rnd());
        st.parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.25 + rnd() * 0.5, max: 0.75, c: color, s: 1 + rnd() * 2 });
      }
    }

    function burst(x, y, big) {
      addPart(x, y, big ? 26 : 12, big ? '#f5d76e' : '#f0a03c', big ? 170 : 110);
      addPart(x, y, big ? 12 : 5, '#e0553c', big ? 120 : 80);
      st.shake = Math.max(st.shake, big ? 14 : 6);
      bridge.playSfx('explode');
      bridge.vibrate(big ? 30 : 12);
    }

    function fire() {
      var p = st.player;
      if (p.cool > 0) return;
      p.cool = 0.105;
      var lv = p.power;
      var dmg = 1;
      function shot(dx, vx) {
        st.bullets.push({ x: p.x + dx, y: p.y - 12, vx: vx || 0, vy: -540, dmg: dmg, life: 1.4 });
      }
      shot(0, 0);
      if (lv >= 2) { shot(-7, -45); shot(7, 45); }
      if (lv >= 4) { shot(-11, -120); shot(11, 120); }
      bridge.playSfx('button');
    }

    function spawnEnemy(type) {
      var e = { type: type, x: 40 + rnd() * (W - 80), y: -30, t: 0, hp: 1, r: 12, fireT: 1 + rnd(), alive: true, vx: 0, vy: 60 };
      if (type === 'diver') { e.hp = 2; e.vy = 85; }
      if (type === 'turret') { e.hp = 3; e.vy = 45; e.r = 14; }
      if (st.wave > 3) e.hp += 1;
      st.enemies.push(e);
    }

    function spawnBoss() {
      st.boss = {
        x: W / 2, y: -70, t: 0, hp: 70 + st.wave * 22, max: 70 + st.wave * 22,
        phase: 0, fireT: 1.6, dir: 1, dead: false, entering: true
      };
      st.bossWarn = 2.4;
      st.msg = 'WARNING'; st.msgT = 2.2;
      bridge.playSfx('bosswarn');
      bridge.vibrate([40, 60, 40]);
    }

    function enemyShoot(e, aimed) {
      if (aimed) {
        var p = st.player, dx = p.x - e.x, dy = p.y - e.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
        st.ebullets.push({ x: e.x, y: e.y + 8, vx: dx / d * 150, vy: dy / d * 150, r: 4, c: '#f0a03c' });
      } else {
        for (var i = -1; i <= 1; i++) {
          st.ebullets.push({ x: e.x, y: e.y + 8, vx: i * 70, vy: 130, r: 4, c: '#e86a5a' });
        }
      }
    }

    function hitPlayer() {
      var p = st.player;
      if (p.inv > 0 || st.gameOver) return;
      p.inv = 2.0;
      st.lives -= 1;
      st.parts.length = 0;
      burst(p.x, p.y, true);
      p.power = Math.max(1, p.power - 2);
      st.combo = 0;
      bridge.vibrate(60);
      if (st.lives <= 0) {
        st.gameOver = true;
        bridge.playSfx('gameover');
        if (!st.overSent) { st.overSent = true; bridge.onGameOver(st.score); }
      } else {
        p.x = W / 2; p.y = H - 70;
      }
    }

    function addScore(n) { st.score += n; bridge.addScore(n); }

    function update(dt) {
      if (!st) return;
      if (st.gameOver) { st.t += dt; return; }
      if (st.hitstop > 0) { st.hitstop -= dt; dt *= 0.15; }
      st.t += dt; st.frame++;
      var p = st.player;
      var input = bridge.getInput();
      var mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      var my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
      p.x = clamp(p.x + mx * 215 * dt, 16, W - 16);
      p.y = clamp(p.y + my * 200 * dt, 120, H - 30);
      p.inv = Math.max(0, p.inv - dt);
      p.cool = Math.max(0, p.cool - dt);
      p.flame = (p.flame + dt * 20) % 4;
      if (input.a || input.b) fire();
      if (input.c && st.bombs > 0) {
        st.bombs -= 1;
        st.ebullets.length = 0;
        st.enemies.forEach(function (e) { e.hp -= 8; e.flash = 0.2; });
        if (st.boss) { st.boss.hp -= 25; st.boss.flash = 0.2; st.hitstop = 0.08; }
        st.shake = 18; st.msg = 'BOMB'; st.msgT = 0.7;
        addPart(p.x, p.y, 40, '#7fe0c8', 220);
        bridge.playSfx('explode'); bridge.vibrate(50);
      }
      if (st.comboT > 0) { st.comboT -= dt; if (st.comboT <= 0) st.combo = 0; }

      // 별
      for (var i = 0; i < st.stars.length; i++) {
        var s = st.stars[i];
        s.y += (18 + s.z * 90) * dt;
        if (s.y > H) { s.y = -2; s.x = rnd() * W; }
      }

      // 스폰
      st.waveT += dt;
      if (!st.boss) {
        st.spawnT -= dt;
        if (st.spawnT <= 0) {
          var r = rnd();
          spawnEnemy(r < 0.62 ? 'drone' : r < 0.86 ? 'diver' : 'turret');
          st.spawnT = Math.max(0.32, 1.05 - st.wave * 0.08);
        }
        if (st.waveT > 24 && st.wave >= 2) { spawnBoss(); st.waveT = 0; }
      } else if (st.bossWarn > 0) st.bossWarn -= dt;

      // 아군 탄
      for (var b = st.bullets.length - 1; b >= 0; b--) {
        var bu = st.bullets[b];
        bu.x += bu.vx * dt; bu.y += bu.vy * dt; bu.life -= dt;
        if (bu.y < -20 || bu.x < -20 || bu.x > W + 20 || bu.life <= 0) st.bullets.splice(b, 1);
      }
      // 적
      for (var e = st.enemies.length - 1; e >= 0; e--) {
        var en = st.enemies[e];
        en.t += dt;
        if (en.type === 'drone') { en.x = en.x + Math.sin(en.t * 2.4) * 55 * dt; en.y += en.vy * dt; }
        else if (en.type === 'diver') {
          en.y += en.vy * dt;
          var dx = p.x - en.x; en.x += clamp(dx, -1, 1) * 42 * dt;
        } else {
          en.y += en.vy * dt;
          en.fireT -= dt;
          if (en.fireT <= 0 && en.y > 30) { enemyShoot(en, true); en.fireT = 1.6; }
        }
        if (en.flash > 0) en.flash -= dt;
        if (en.type !== 'turret') {
          if (rnd() < dt * 0.6) enemyShoot(en, false);
        }
        if (en.y > H + 30) { st.enemies.splice(e, 1); continue; }
        // 충돌: 내 탄
        for (var bi = st.bullets.length - 1; bi >= 0; bi--) {
          var bl = st.bullets[bi];
          if (dist2(bl, en) < (en.r * en.r + 60)) {
            en.hp -= bl.dmg; en.flash = 0.1;
            st.bullets.splice(bi, 1);
            addPart(bl.x, bl.y, 3, '#f5f0d8', 40);
            if (en.hp <= 0) {
              en.alive = false; st.enemies.splice(e, 1);
              st.kills++;
              st.combo = Math.min(99, st.combo + 1); st.comboT = 2.2;
              var mult = 1 + Math.min(3, Math.floor(st.combo / 5));
              addScore((en.type === 'turret' ? 250 : en.type === 'diver' ? 150 : 100) * mult);
              burst(en.x, en.y, false);
              if (rnd() < 0.13) st.powers.push({ x: en.x, y: en.y, vy: 70, kind: rnd() < 0.6 ? 'P' : 'B', t: 0 });
            }
            break;
          }
        }
        if (st.enemies[e] !== en) continue;
        if (en.y > 20 && dist2(en, p) < 220) { hitPlayer(); }
      }
      // 보스
      if (st.boss) {
        var bo = st.boss;
        bo.t += dt;
        if (bo.entering) {
          bo.y += 55 * dt;
          if (bo.y >= 78) { bo.y = 78; bo.entering = false; }
        } else if (!bo.dead) {
          bo.x += bo.dir * 42 * dt;
          if (bo.x < 70) bo.dir = 1; if (bo.x > W - 70) bo.dir = -1;
          bo.fireT -= dt;
          if (bo.fireT <= 0) {
            bo.phase = (bo.phase + 1) % 3;
            if (bo.phase === 0) {
              for (var q = 0; q < 9; q++) {
                var a = Math.PI * (0.15 + q * 0.09);
                st.ebullets.push({ x: bo.x, y: bo.y + 20, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, r: 5, c: '#e86a5a' });
              }
              bo.fireT = 1.5;
            } else if (bo.phase === 1) {
              var pp = st.player, ddx = pp.x - bo.x, ddy = pp.y - bo.y, dd = Math.sqrt(ddx * ddx + ddy * ddy) || 1;
              for (var k = -2; k <= 2; k++) {
                st.ebullets.push({ x: bo.x, y: bo.y + 20, vx: ddx / dd * 170 + k * 24, vy: ddy / dd * 170, r: 4, c: '#f0c060' });
              }
              bo.fireT = 1.0;
            } else {
              st.ebullets.push({ x: bo.x - 40, y: bo.y + 10, vx: 0, vy: 190, r: 9, c: '#f0a03c' });
              st.ebullets.push({ x: bo.x + 40, y: bo.y + 10, vx: 0, vy: 190, r: 9, c: '#f0a03c' });
              bo.fireT = 0.7;
            }
            bridge.playSfx('bosswarn');
          }
          if (bo.flash > 0) bo.flash -= dt;
          // 보스 피격
          for (var bb = st.bullets.length - 1; bb >= 0; bb--) {
            var bul = st.bullets[bb];
            if (bul.x > bo.x - 56 && bul.x < bo.x + 56 && bul.y > bo.y - 30 && bul.y < bo.y + 30) {
              bo.hp -= bul.dmg; bo.flash = 0.08; st.bullets.splice(bb, 1);
              addPart(bul.x, bul.y, 2, '#f5f0d8', 30);
            }
          }
          if (bo.hp <= 0 && !bo.dead) {
            bo.dead = true; st.bossKills++;
            addScore(3000 + st.wave * 400);
            for (var ep = 0; ep < 8; ep++) addPart(bo.x + (rnd() - 0.5) * 100, bo.y + (rnd() - 0.5) * 50, 8, '#f5d76e', 160);
            burst(bo.x, bo.y, true); st.shake = 26; st.hitstop = 0.16;
            st.boss = null; st.wave += 1; st.waveT = 0; st.spawnT = 0.9;
            st.msg = 'WAVE ' + st.wave; st.msgT = 1.6;
            st.powers.push({ x: bo.x - 26, y: bo.y, vy: 60, kind: 'P', t: 0 });
            st.powers.push({ x: bo.x + 26, y: bo.y, vy: 60, kind: 'B', t: 0 });
          }
        }
      }
      // 적 탄
      for (var eb = st.ebullets.length - 1; eb >= 0; eb--) {
        var ebu = st.ebullets[eb];
        ebu.x += ebu.vx * dt; ebu.y += ebu.vy * dt;
        if (ebu.y > H + 12 || ebu.y < -12 || ebu.x < -12 || ebu.x > W + 12) { st.ebullets.splice(eb, 1); continue; }
        if (dist2(ebu, p) < 100 + ebu.r * ebu.r) { st.ebullets.splice(eb, 1); hitPlayer(); }
      }
      if (st.boss && st.boss.y > 20 && dist2(st.boss, p) < 2200) hitPlayer();
      // 파워업
      for (var pw = st.powers.length - 1; pw >= 0; pw--) {
        var po = st.powers[pw]; po.t += dt; po.y += po.vy * dt;
        if (po.y > H + 12) { st.powers.splice(pw, 1); continue; }
        if (dist2(po, p) < 420) {
          if (po.kind === 'P') { p.power = Math.min(4, p.power + 1); st.msg = 'POWER ' + p.power; }
          else { st.bombs = Math.min(4, st.bombs + 1); st.msg = 'BOMB +1'; }
          st.msgT = 0.7; st.powers.splice(pw, 1);
          bridge.playSfx('powerup');
        }
      }
      // 파티클
      for (var pt = st.parts.length - 1; pt >= 0; pt--) {
        var pa = st.parts[pt];
        pa.x += pa.vx * dt; pa.y += pa.vy * dt; pa.vx *= 0.97; pa.vy *= 0.97; pa.life -= dt;
        if (pa.life <= 0) st.parts.splice(pt, 1);
      }
      st.shake *= 0.86;
      if (st.msgT > 0) st.msgT -= dt;
      if (st.waveT > 26 && st.wave < 2) { st.wave = 2; st.waveT = 0; }
    }

    function render() {
      ctx.save();
      ctx.clearRect(0, 0, W, H);
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#040b12'); g.addColorStop(0.65, '#071620'); g.addColorStop(1, '#0a0d16');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // 성운
      var neb = ctx.createRadialGradient(W * 0.68, H * 0.25, 8, W * 0.68, H * 0.25, 190);
      neb.addColorStop(0, 'rgba(60,140,160,0.16)'); neb.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = neb; ctx.fillRect(0, 0, W, H);

      var sh = st ? st.shake : 0;
      ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);

      if (!st) { ctx.restore(); return; }
      // 별
      st.stars.forEach(function (s) {
        ctx.globalAlpha = 0.3 + s.z * 0.6;
        ctx.fillStyle = s.z > 0.9 ? '#cfe8f0' : '#5d8ea0';
        ctx.fillRect(s.x | 0, s.y | 0, s.z > 0.9 ? 2 : 1, s.z > 0.9 ? 2 : 1);
      });
      ctx.globalAlpha = 1;

      // 파워업
      st.powers.forEach(function (po) {
        var bob = Math.sin(po.t * 6) * 2;
        ctx.fillStyle = po.kind === 'P' ? '#7fe0c8' : '#f0a03c';
        ctx.fillRect(po.x - 7, po.y - 7 + bob, 14, 14);
        ctx.fillStyle = '#071018'; ctx.font = 'bold 10px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(po.kind, po.x, po.y + bob + 1);
        ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(po.x - 5, po.y - 5 + bob, 3, 3);
      });

      // 적 탄
      st.ebullets.forEach(function (b) {
        ctx.fillStyle = b.c; ctx.fillRect(b.x - b.r / 2, b.y - b.r, b.r, b.r * 2);
        ctx.fillStyle = '#fff'; ctx.fillRect(b.x - 1, b.y - b.r + 1, 2, 2);
      });
      // 내 탄
      st.bullets.forEach(function (b) {
        ctx.fillStyle = '#f5e6a0'; ctx.fillRect(b.x - 1.5, b.y - 9, 3, 10);
        ctx.fillStyle = '#fffdf0'; ctx.fillRect(b.x - 0.5, b.y - 9, 1, 5);
      });

      // 적
      st.enemies.forEach(function (e) {
        var fl = e.flash > 0;
        if (e.type === 'drone') {
          ctx.fillStyle = fl ? '#fff' : '#c0453a';
          ctx.beginPath(); ctx.moveTo(e.x, e.y + 11); ctx.lineTo(e.x - 13, e.y - 4); ctx.lineTo(e.x - 6, e.y - 10);
          ctx.lineTo(e.x + 6, e.y - 10); ctx.lineTo(e.x + 13, e.y - 4); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#f0c060'; ctx.fillRect(e.x - 3, e.y - 4, 6, 4);
          ctx.fillStyle = '#2a1010'; ctx.fillRect(e.x - 8, e.y - 7, 3, 3); ctx.fillRect(e.x + 5, e.y - 7, 3, 3);
        } else if (e.type === 'diver') {
          ctx.fillStyle = fl ? '#fff' : '#8a3a8a';
          ctx.beginPath(); ctx.moveTo(e.x, e.y + 13); ctx.lineTo(e.x - 11, e.y - 2); ctx.lineTo(e.x - 4, e.y - 12);
          ctx.lineTo(e.x + 4, e.y - 12); ctx.lineTo(e.x + 11, e.y - 2); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#f0a03c'; ctx.fillRect(e.x - 2, e.y - 6, 4, 8);
        } else {
          ctx.fillStyle = fl ? '#fff' : '#4a5a70';
          ctx.fillRect(e.x - 13, e.y - 9, 26, 18);
          ctx.fillStyle = '#2a3444'; ctx.fillRect(e.x - 13, e.y + 5, 26, 4);
          ctx.fillStyle = fl ? '#fff' : '#e0553c'; ctx.fillRect(e.x - 5, e.y - 4, 10, 8);
          ctx.fillStyle = '#101820'; ctx.fillRect(e.x - 2, e.y - 2, 4, 4);
        }
      });

      // 보스
      if (st.boss) {
        var bo = st.boss;
        ctx.fillStyle = bo.flash > 0 ? '#ffffff' : '#8a2a30';
        ctx.beginPath();
        ctx.moveTo(bo.x, bo.y + 34); ctx.lineTo(bo.x - 58, bo.y + 10); ctx.lineTo(bo.x - 46, bo.y - 20);
        ctx.lineTo(bo.x - 16, bo.y - 32); ctx.lineTo(bo.x + 16, bo.y - 32); ctx.lineTo(bo.x + 46, bo.y - 20);
        ctx.lineTo(bo.x + 58, bo.y + 10); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#2a0c10'; ctx.fillRect(bo.x - 40, bo.y - 8, 80, 20);
        ctx.fillStyle = '#f0c060'; ctx.fillRect(bo.x - 26, bo.y - 2, 12, 8); ctx.fillRect(bo.x + 14, bo.y - 2, 12, 8);
        ctx.fillStyle = '#fff0c0'; ctx.fillRect(bo.x - 22, bo.y + 1, 3, 3); ctx.fillRect(bo.x + 18, bo.y + 1, 3, 3);
        ctx.fillStyle = '#5a1a20'; ctx.fillRect(bo.x - 10, bo.y + 16, 20, 6);
        var ratio = Math.max(0, bo.hp / bo.max);
        ctx.fillStyle = '#2a1014'; ctx.fillRect(30, 16, W - 60, 8);
        ctx.fillStyle = ratio > 0.4 ? '#e0553c' : '#f0a03c'; ctx.fillRect(30, 16, (W - 60) * ratio, 8);
        ctx.strokeStyle = '#f0c060'; ctx.strokeRect(29.5, 15.5, W - 59, 9);
        ctx.fillStyle = '#f0d8a0'; ctx.font = '9px "GalmuriMono11", monospace'; ctx.textAlign = 'center';
        ctx.fillText('BOSS', W / 2, 12);
      }

      // 플레이어
      var p = st.player;
      if (!st.gameOver) {
        var blink = p.inv > 0 && Math.floor(st.t * 14) % 2 === 0;
        if (!blink) {
          ctx.save();
          ctx.translate(p.x, p.y);
          // 엔진 불꽃
          var f = 6 + (p.flame | 0) * 2;
          ctx.fillStyle = '#7fe0c8'; ctx.fillRect(-3, 8, 6, f);
          ctx.fillStyle = '#d8fff4'; ctx.fillRect(-1, 8, 2, f * 0.6);
          ctx.fillStyle = '#d8d0b0';
          ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(-12, 8); ctx.lineTo(-5, 6); ctx.lineTo(0, 10);
          ctx.lineTo(5, 6); ctx.lineTo(12, 8); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#4a6a78'; ctx.fillRect(-9, 2, 18, 4);
          ctx.fillStyle = '#7fe0c8'; ctx.fillRect(-3, -6, 6, 8);
          ctx.fillStyle = '#f0f0e0'; ctx.fillRect(-1, -10, 2, 5);
          ctx.restore();
        }
        // 파워
        for (var pi = 0; pi < p.power; pi++) {
          ctx.fillStyle = pi < p.power ? '#7fe0c8' : '#244'; ctx.fillRect(14 + pi * 9, H - 18, 6, 6);
        }
        // 잔기
        for (var li = 0; li < st.lives; li++) {
          ctx.fillStyle = '#d8d0b0';
          ctx.beginPath(); ctx.moveTo(18 + li * 14, H - 34); ctx.lineTo(12 + li * 14, H - 26);
          ctx.lineTo(18 + li * 14, H - 20); ctx.lineTo(24 + li * 14, H - 26); ctx.closePath(); ctx.fill();
        }
        // 폭탄
        ctx.fillStyle = '#f0a03c'; ctx.font = '9px "GalmuriMono11", monospace'; ctx.textAlign = 'right';
        ctx.fillText('BOMB ' + st.bombs, W - 14, H - 26);
      }

      // 파티클
      st.parts.forEach(function (a) {
        ctx.globalAlpha = Math.max(0, a.life / a.max);
        ctx.fillStyle = a.c; ctx.fillRect(a.x | 0, a.y | 0, a.s, a.s);
      });
      ctx.globalAlpha = 1;

      // 메시지
      if (st.msgT > 0) {
        ctx.globalAlpha = Math.min(1, st.msgT * 2);
        ctx.fillStyle = '#f0d8a0'; ctx.font = 'bold 20px "GalmuriMono11", monospace'; ctx.textAlign = 'center';
        ctx.fillText(st.msg, W / 2, 130);
        ctx.globalAlpha = 1;
      }
      if (st.bossWarn > 0) {
        ctx.globalAlpha = 0.12 + 0.1 * Math.sin(st.t * 18);
        ctx.fillStyle = '#e0553c'; ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 1;
      }
      // 콤보
      if (st.combo >= 5) {
        ctx.fillStyle = '#f0c060'; ctx.font = 'bold 13px "GalmuriMono11", monospace'; ctx.textAlign = 'left';
        ctx.fillText('x' + (1 + Math.min(3, Math.floor(st.combo / 5))) + '  ' + st.combo + ' HIT', 14, 40);
      }
      ctx.restore();
    }

    return {
      start: function (seed) { reset(seed); },
      update: update,
      render: render,
      destroy: function () { st = null; },
      getDebugState: function () {
        return { score: st ? st.score : 0, lives: st ? st.lives : 0, gameOver: st ? st.gameOver : true, frame: st ? st.frame : 0 };
      },
      continueGame: function () {
        if (!st) return;
        st.lives = 1; st.gameOver = false; st.overSent = false; st.ebullets.length = 0;
        st.player.x = W / 2; st.player.y = H - 70; st.player.inv = 3; st.shake = 0;
      },
      getRunInfo: function () {
        return st ? { maxCombo: st.combo, bossKills: st.bossKills, wave: st.wave,
          enemies: st.enemies.length, bullets: st.bullets.length, ebullets: st.ebullets.length, power: st.player.power } : { maxCombo: 0, bossKills: 0, wave: 1 };
      }
    };
  }

  var demo = [];
  (function () {
    for (var f = 0; f < 60; f++) {
      var t = f * 0.5;
      var input = { left: false, right: false, up: false, down: false, a: true, b: false, c: false };
      var ph = Math.sin(t * 0.7);
      input.left = ph < -0.3; input.right = ph > 0.3;
      input.up = Math.sin(t * 0.31) > 0.5;
      input.c = (f % 29 === 0);
      demo.push({ t: t, input: input });
    }
  })();

  window.MY_ARCADE_GAMES.push({
    id: 'shooting',
    genre: 'SHOOTING',
    title: 'STAR BREAKER',
    tagline: '별을 부수러 온 사람들',
    accent: '#f0a03c',
    sticker: {
      controls: '이동: 방향키 / 발사: A (누르고 있으면 연사) / 폭탄: C',
      secrets: ['보스가 붉게 물들면 3초 뒤 전탄 발사. 그때 폭탄.', '3만 점마다 잔기 하나. 죽기 직전에 쏘면 더 붙는다.']
    },
    demoFrames: demo,
    create: create
  });
})();
