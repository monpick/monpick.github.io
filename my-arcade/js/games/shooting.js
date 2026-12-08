/* SHOOTING — STAR BREAKER
   세로 스크롤 슈팅. 360×480 논리 화면.
   배경 3겹 시차 스크롤 · 적 6종 + 보스 · 큰 적탄 · 다단계 폭발 · 아이템 드롭.
   조작: 플레이 영역 상대 드래그(기본) / 십자키(옵션) · 터치 중 초당 8발
   A 폭탄(전탄 제거 + 1초 무적) · B 집중(50% 속도 + 6×6 판정점) · C 일시정지(core) */
(function () {
  'use strict';
  window.MY_ARCADE_GAMES = window.MY_ARCADE_GAMES || [];
  var Art = window.ArcadeArt;

  var W = 360, H = 480;
  var EDGE = 8;             // 가장자리 안쪽 8px에서 정지
  var FIRE_RATE = 1 / 8;    // 초당 8발
  var HITBOX = 6;           // 중앙 6×6 피격 판정
  var PLAY_TOP = 44;        // HUD 아래

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function art(key) { var A = window.ArcadeAssets; return A && A.spr ? A.spr(key) : null; }

  /* 적 정의: hp, 크기, 점수, 스프라이트 */
  var KINDS = {
    drone:  { hp: 3,  r: 15, score: 120, spr: 'drone',  scale: 2 },
    diver:  { hp: 4,  r: 15, score: 180, spr: 'diver',  scale: 2 },
    turret: { hp: 7,  r: 17, score: 260, spr: 'turret', scale: 2 },
    mid:    { hp: 22, r: 28, score: 900, spr: 'mid',    scale: 2 },
    fast:   { hp: 2,  r: 11, score: 150, spr: 'fast',   scale: 2 }
  };

  function create(canvas, bridge) {
    var ctx = canvas.getContext('2d');
    var rnd = Math.random;
    var st = null;

    /* 스테이지 → 난이도 계수 (1스테이지 1.0, 이후 완만하게 상승) */
    function diff() {
      var w = Math.max(0, st.wave - 1);
      return {
        hp: 1 + 0.30 * w,
        spd: Math.min(1.75, 1 + 0.075 * w),
        rate: Math.min(2.6, 1 + 0.16 * w),
        bspd: Math.min(1.7, 1 + 0.07 * w),
        spawn: Math.max(0.28, 1.3 - 0.09 * w)
      };
    }

    function reset(seed) {
      rnd = mulberry32(seed || 1);
      st = {
        t: 0, frame: 0, score: 0, lives: 3, gameOver: false, overSent: false,
        player: { x: W / 2, y: H - 96, inv: 2, power: 1, cool: 0, flame: 0, dead: 0, focus: false },
        bullets: [], ebullets: [], enemies: [], parts: [], rings: [], items: [],
        far: [], near: [], big: [],
        bombs: 2, bombT: 0, wave: 1, waveT: 0, spawnT: 0.8, boss: null, bossWarn: 0,
        shake: 0, hitstop: 0, combo: 0, comboT: 0, maxCombo: 0,
        msg: 'STAGE 1', msgT: 1.6, kills: 0, bossKills: 0, flash: 0, warnScan: 0, stageFlash: 0
      };
      /* Layer 1 — 먼 별 (작고 희미, 느림) */
      for (var i = 0; i < 46; i++) st.far.push({ x: rnd() * W, y: rnd() * H, s: rnd() < 0.3 ? 2 : 1, a: 0.18 + rnd() * 0.28 });
      /* Layer 2 — 가까운 별 (중간) */
      for (var j = 0; j < 26; j++) st.near.push({ x: rnd() * W, y: rnd() * H, s: 1 + (rnd() < 0.4 ? 1 : 0), a: 0.5 + rnd() * 0.4 });
      /* Layer 3 — 행성·구조물·잔해 (빠름) */
      for (var k = 0; k < 4; k++) st.big.push(newBig(k));
    }

    function newBig(idx) {
      var types = ['planet', 'station', 'debris', 'debris'];
      var type = types[idx % types.length];
      var rr = [];
      for (var q = 0; q < 7; q++) rr.push(0.68 + rnd() * 0.5);
      return {
        type: type, x: 30 + rnd() * (W - 60), y: -80 - rnd() * 220,
        v: type === 'planet' ? 16 + rnd() * 10 : type === 'station' ? 44 + rnd() * 16 : 60 + rnd() * 40,
        r: type === 'planet' ? 22 + rnd() * 16 : type === 'station' ? 14 + rnd() * 8 : 5 + rnd() * 6,
        rot: rnd() * 6, a: 0.45 + rnd() * 0.45, rr: rr
      };
    }

    function addPart(x, y, n, color, spd, size) {
      for (var i = 0; i < n; i++) {
        var a = rnd() * Math.PI * 2, v = (spd || 90) * (0.25 + rnd());
        st.parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.25 + rnd() * 0.55, max: 0.8, c: color, s: size || (1 + rnd() * 2) });
      }
    }
    /* 다단계 폭발: 섬광 링 → 파편 → 연기 */
    function boom(x, y, big) {
      st.rings.push({ x: x, y: y, r: big ? 6 : 3, max: big ? 54 : 22, t: 0.34, c: big ? '#ffe6a0' : '#f5d76e' });
      if (big) st.rings.push({ x: x, y: y, r: 10, max: 78, t: 0.5, c: '#f07a3c' });
      addPart(x, y, big ? 26 : 10, big ? '#ffe6a0' : '#f5d76e', big ? 200 : 120, big ? 3 : 2);
      addPart(x, y, big ? 16 : 6, '#e0553c', big ? 150 : 90, 2);
      addPart(x, y, big ? 12 : 4, '#5a5a52', big ? 70 : 45, big ? 3 : 2);
      st.shake = Math.max(st.shake, big ? 13 : 5);
      bridge.playSfx('explode');
      bridge.vibrate(big ? 24 : 9);
    }

    /* 파워 1~8 — 단계마다 실제 화력이 달라진다.
       1: 한 발 / 2: 3갈래 / 3: 중앙 2연발 + 양옆 2발 / 4: 5갈래 / 5: 7갈래
       6~8: 레이저 모드 (굵기·데미지·색이 단계별로 강해진다) */
    var LASER = { 6: { w: 9, dps: 30, col: '#7fe0ff' }, 7: { w: 14, dps: 46, col: '#d8a0ff' }, 8: { w: 19, dps: 66, col: '#ffe08a' } };

    function fire() {
      var p = st.player;
      if (p.cool > 0 || p.dead > 0) return;
      var lv = p.power;
      p.cool = lv >= 6 ? 0.11 : lv >= 5 ? 0.098 : lv >= 3 ? 0.108 : FIRE_RATE;
      function shot(dx, vx, dmg) {
        st.bullets.push({ x: p.x + dx, y: p.y - 14, vx: vx || 0, vy: -620, dmg: dmg || 1, big: !!dmg && dmg > 1, life: 1.1 });
      }
      if (lv <= 1) {
        shot(0, 0);
      } else if (lv === 2) {
        shot(0, 0); shot(-8, -60); shot(8, 60);
      } else if (lv === 3) {
        shot(-4, 0, 2); shot(4, 0, 2); shot(-11, -110); shot(11, 110);
      } else if (lv === 4) {
        shot(0, 0, 2); shot(-8, -60); shot(8, 60); shot(-14, -200); shot(14, 200);
      } else if (lv === 5) {
        shot(0, 0, 2); shot(-8, -60); shot(8, 60); shot(-14, -200); shot(14, 200); shot(-21, -340); shot(21, 340);
      } else {
        /* 레이저 모드 — 중앙 빔은 update에서 상시 판정, 여기서는 좌우 보조탄만 */
        shot(-11, -70); shot(11, 70);
      }
      st.flash = Math.max(st.flash, lv >= 6 ? 0.06 : 0.04);
    }

    /* 레이저 — 화면 위쪽까지 뚫는 관통 빔. 적·보스 모두 정확히 맞는다. */
    function laserHit(dt) {
      var p = st.player;
      if (!st.firing || p.power < 6 || p.dead > 0) return;
      var L = LASER[p.power];
      var hw = L.w / 2;
      var top = PLAY_TOP;
      var any = false;
      for (var i = 0; i < st.enemies.length; i++) {
        var en = st.enemies[i];
        if (en.dead) continue;
        if (en.y > p.y - 8 || en.y < top - en.r) continue;
        if (Math.abs(en.x - p.x) < hw + en.r * 0.9) {
          en.hp -= L.dps * dt; en.flash = 0.06;
          any = true;
          if (rnd() < dt * 26) addPart(en.x + (rnd() - 0.5) * en.r, en.y + en.r * 0.5, 1, L.col, 90, 1);
          if (en.hp <= 0) {
            st.enemies.splice(i, 1); i--;
            st.kills++;
            st.combo = Math.min(99, st.combo + 1); st.comboT = 2.2;
            st.maxCombo = Math.max(st.maxCombo, st.combo);
            var mult = 1 + Math.min(3, Math.floor(st.combo / 6));
            st.score += en.score * mult;
            boom(en.x, en.y, en.type === 'mid');
            if (en.type === 'mid') { st.items.push({ x: en.x - 10, y: en.y, vy: 62, kind: 'P', t: 0 }); st.items.push({ x: en.x + 10, y: en.y, vy: 62, kind: 'B', t: 0 }); }
            else if (rnd() < 0.14) st.items.push({ x: en.x, y: en.y, vy: 66, kind: rnd() < 0.62 ? 'P' : 'B', t: 0 });
          }
        }
      }
      var bo = st.boss;
      if (bo && !bo.dead && !bo.entering && bo.y > top - 40) {
        if (Math.abs(bo.x - p.x) < hw + 66) {
          bo.hp -= L.dps * dt; bo.flash = 0.06;
          any = true;
          if (rnd() < dt * 30) addPart(bo.x + (rnd() - 0.5) * 80, bo.y + (rnd() - 0.5) * 40, 1, L.col, 130, 2);
        }
      }
      if (any) {
        st.shake = Math.max(st.shake, p.power >= 8 ? 2.4 : 1.4);
        st.flash = Math.max(st.flash, 0.02);
      }
    }

    function bomb() {
      var p = st.player;
      if (st.bombs <= 0 || st.bombT > 0 || p.dead > 0 || st.gameOver) return; // 중복 입력 무시
      st.bombs -= 1;
      st.bombT = 1.0;              // 사용 후 1초 무적
      p.inv = Math.max(p.inv, 1.0);
      st.ebullets.length = 0;      // 화면 내 적탄 전부 제거
      st.enemies.forEach(function (e) { e.hp -= 6; e.flash = 0.22; });
      if (st.boss) { st.boss.hp -= 34; st.boss.flash = 0.28; }
      st.shake = 16; st.hitstop = 0.07;
      st.msg = 'BOMB'; st.msgT = 0.55;
      st.rings.push({ x: p.x, y: p.y, r: 10, max: 260, t: 0.55, c: '#7fe0c8' });
      addPart(p.x, p.y, 40, '#7fe0c8', 260, 2);
      bridge.playSfx('explode'); bridge.vibrate(50);
    }

    function spawn(type, x) {
      var k = KINDS[type];
      var d = diff();
      var hp = Math.max(1, Math.round(k.hp * d.hp));
      var e = {
        type: type, x: x == null ? 40 + rnd() * (W - 80) : x, y: -34, t: 0,
        hp: hp, maxHp: hp,
        r: k.r, score: k.score, spr: k.spr, scale: k.scale, flash: 0, fireT: 0.8 + rnd(),
        phase: rnd() * 6, vx: 0, vy: 60 * d.spd, spd: d.spd, bs: d.bspd, rate: d.rate
      };
      if (type === 'diver') { e.vy = 96 * d.spd; }
      if (type === 'turret') { e.vy = 46 * d.spd; }
      if (type === 'mid') { e.vy = 52 * d.spd; e.stopY = 70 + rnd() * 50; }
      if (type === 'fast') { e.vy = 210 * Math.min(1.5, d.spd); e.x = 30 + rnd() * (W - 60); }
      st.enemies.push(e);
    }

    function spawnBoss() {
      var w = st.wave;
      var hp = Math.round(110 + 70 * w + 12 * w * w);
      st.boss = {
        x: W / 2, y: -80, t: 0, hp: hp, max: hp, pat: (w - 1) % 3, fireT: 1.7, dir: 1,
        dead: false, entering: true, flash: 0, deathT: 0,
        spiral: rnd() * 6.28, burst: 0, laser: null, rush: 0, vy: 0,
        speed: Math.min(92, 42 + w * 6), hue: (w - 1) % 3
      };
      st.bossWarn = 2.4; st.msg = 'WARNING'; st.msgT = 2.2;
      bridge.playSfx('bosswarn'); bridge.vibrate([40, 60, 40]);
    }

    /* 보스 패턴 — 스테이지가 올라갈수록 종류·탄수·탄속이 늘어난다 */
    function bossPattern(bo) {
      var p = st.player, wv = st.wave;
      var cd = Math.max(0.52, 1 - 0.05 * (wv - 1));
      if (bo.burst > 0) {
        for (var a2 = 0; a2 < 2; a2++) {
          var ang = bo.spiral + a2 * Math.PI;
          st.ebullets.push({ x: bo.x, y: bo.y + 20, vx: Math.cos(ang) * (112 + wv * 4), vy: Math.sin(ang) * (112 + wv * 4), r: 5, big: false, c: '#d88ae8' });
        }
        bo.spiral += 0.4;
        bo.burst -= 1;
        bo.fireT = bo.burst > 0 ? 0.1 : 1.15 * cd;
        return;
      }
      var avail = wv >= 4 ? 5 : wv >= 3 ? 4 : wv >= 2 ? 3 : 3;
      bo.pat = (bo.pat + 1) % avail;
      if (bo.pat === 0) {
        /* 부채꼴 탄막 — 스테이지마다 탄 수 증가 */
        var n = Math.min(21, 9 + wv * 2);
        for (var i = 0; i < n; i++) {
          var a = Math.PI * (0.1 + 0.8 * i / (n - 1));
          st.ebullets.push({ x: bo.x, y: bo.y + 26, vx: Math.cos(a) * (130 + wv * 5), vy: Math.sin(a) * (130 + wv * 5), r: 6, big: true, c: '#e86a5a' });
        }
        bo.fireT = 1.55 * cd;
      } else if (bo.pat === 1) {
        /* 조준 탄 — 플레이어를 향해 부채꼴로 */
        var dx = p.x - bo.x, dy = p.y - bo.y;
        var base = Math.atan2(dy, dx);
        var k = 3 + Math.min(5, wv);
        for (var j = 0; j < k; j++) {
          var ca = base + (j - (k - 1) / 2) * 0.16;
          st.ebullets.push({ x: bo.x, y: bo.y + 26, vx: Math.cos(ca) * (168 + wv * 8), vy: Math.sin(ca) * (168 + wv * 8), r: 5, big: false, c: '#f0c060' });
        }
        bo.fireT = Math.max(0.55, 1.05 - 0.05 * wv) * cd;
      } else if (bo.pat === 2) {
        /* 양쪽 주포 고속탄 */
        [-52, 52].forEach(function (sx) {
          st.ebullets.push({ x: bo.x + sx, y: bo.y + 16, vx: 0, vy: 205 + wv * 9, r: 10, big: true, c: '#f0a03c' });
        });
        bo.fireT = Math.max(0.5, 0.78 - 0.03 * wv) * cd;
      } else if (bo.pat === 3) {
        /* 회전 나선 탄막 */
        bo.burst = 12 + wv * 2;
        bo.fireT = 0.1;
      } else {
        /* 레이저 / 급강하 */
        if (bo.diving || rnd() < 0.45) {
          bo.diving = true; bo.diveT = 0; bo.diveTarget = Math.min(170, p.y - 70); bo.fireT = 0.2;
        } else {
          bo.laser = { t: 0, x: bo.x }; bo.fireT = 0.1;
        }
      }
    }

    /* 보스 격파 → 다음 스테이지. 반드시 한 번만 호출된다. */
    function finishBoss() {
      if (!st.boss) return;
      st.boss = null;
      st.wave += 1;
      st.waveT = 0;
      st.spawnT = 1.1;
      st.bossWarn = 0;
      st.ebullets.length = 0;
      st.enemies.length = 0;
      st.bombs = Math.min(5, st.bombs + 1);
      st.msg = 'STAGE ' + st.wave;
      st.msgT = 1.8;
      st.stageFlash = 0.5;
      bridge.playSfx('clear');
      bridge.vibrate(30);
    }

    function enemyShoot(e, aimed) {
      if (st.ebullets.length > 260) return;
      var p = st.player;
      var bs = e.bs || 1;
      if (aimed && e.type === 'turret') {
        var dx = p.x - e.x, dy = p.y - e.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
        st.ebullets.push({ x: e.x, y: e.y + 12, vx: dx / d * 165 * bs, vy: dy / d * 165 * bs, r: 5, big: false, c: '#f0a03c' });
      } else if (e.type === 'mid') {
        for (var i = -1; i <= 1; i++) st.ebullets.push({ x: e.x, y: e.y + 14, vx: i * 85 * bs, vy: 140 * bs, r: 5, big: false, c: '#e86a5a' });
      } else {
        for (var j = -1; j <= 1; j++) st.ebullets.push({ x: e.x, y: e.y + 10, vx: j * 72 * bs, vy: 145 * bs, r: 4, big: false, c: '#8a8ade' });
      }
    }

    function hitPlayer() {
      var p = st.player;
      if (p.inv > 0 || p.dead > 0 || st.gameOver) return;
      st.lives -= 1;
      p.dead = 0.5;                 // 폭발 연출 0.5초
      p.inv = 2.5;                  // 부활 후 2초 무적 (깜빡임)
      p.power = Math.max(1, p.power - 2);
      st.bombT = 0;
      boom(p.x, p.y, true);
      st.shake = 20; st.combo = 0;
      bridge.vibrate(60);
      if (st.lives <= 0) {
        st.gameOver = true;
        bridge.playSfx('gameover');
        if (!st.overSent) { st.overSent = true; bridge.onGameOver(st.score); }
      }
    }

    function hitP(b) {
      /* 중앙 6×6 점 판정 */
      var p = st.player;
      var hx = HITBOX / 2 + (b.big ? b.r * 0.6 : b.r * 0.35);
      return Math.abs(b.x - p.x) < hx && Math.abs(b.y - p.y) < hx;
    }

    function updateBig(dt) {
      var i, o;
      for (i = st.big.length - 1; i >= 0; i--) {
        o = st.big[i];
        o.y += o.v * dt;
        if (o.y > H + 120) { st.big[i] = newBig(Math.floor(rnd() * 4)); st.big[i].y = -140 - rnd() * 160; }
      }
    }

    function moveAll(a) { for (var i = 0; i < a.length; i++) a[i].y += a[i].v * 0.06; }

    function update(dt) {
      if (!st) return;
      if (st.gameOver) { st.t += dt; return; }
      if (st.hitstop > 0) { st.hitstop -= dt; dt *= 0.15; }
      st.t += dt; st.frame++;
      var p = st.player;
      var input = bridge.getInput();
      var touch = bridge.touch();
      var focus = !!input.b && p.dead <= 0;
      p.focus = focus;
      var speedMul = focus ? 0.5 : 1;
      st.flash = Math.max(0, st.flash - dt * 4);

      if (p.dead > 0) {
        p.dead -= dt;
        if (p.dead <= 0) { p.dead = 0; p.x = W / 2; p.y = H - 96; }
      } else {
        /* 드래그: 손가락이 움직인 만큼만 → 손가락 아래를 가리지 않는다 */
        if (touch.active && (touch.dx || touch.dy)) {
          p.x += touch.dx * speedMul;
          p.y += touch.dy * speedMul;
        }
        var mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        var my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
        if (mx || my) {
          p.x += mx * 225 * speedMul * dt;
          p.y += my * 210 * speedMul * dt;
        }
      }
      /* 가장자리 8px 안쪽에서 정지 (튀지 않는다) */
      p.x = clamp(p.x, EDGE + 8, W - EDGE - 8);
      p.y = clamp(p.y, PLAY_TOP + 8, H - EDGE - 10);
      p.inv = Math.max(0, p.inv - dt);
      p.cool = Math.max(0, p.cool - dt);
      p.flame = (p.flame + dt * 20) % 4;
      st.bombT = Math.max(0, st.bombT - dt);

      if (bridge.hit('a')) bomb();
      var moving = input.left || input.right || input.up || input.down;
      st.firing = (touch.active || moving) && p.dead <= 0;
      if (st.firing) fire();
      if (st.firing) laserHit(dt);

      if (st.comboT > 0) { st.comboT -= dt; if (st.comboT <= 0) st.combo = 0; }

      /* 배경 3레이어 */
      var i, s;
      for (i = 0; i < st.far.length; i++) { s = st.far[i]; s.y += (9 + s.s * 4) * dt; if (s.y > H) { s.y = -2; s.x = rnd() * W; } }
      for (i = 0; i < st.near.length; i++) { s = st.near[i]; s.y += (34 + s.s * 10) * dt; if (s.y > H) { s.y = -3; s.x = rnd() * W; } }
      updateBig(dt);

      /* 웨이브 */
      st.waveT += dt;
      if (!st.boss) {
        var dcur = diff();
        st.spawnT -= dt;
        if (st.spawnT <= 0 && st.enemies.length < 12) {
          var r = rnd();
          var midChance = Math.min(0.22, 0.05 + st.wave * 0.025);
          if (r < midChance) spawn('mid');
          else if (r < midChance + 0.18) spawn('fast');
          else spawn(r < 0.52 ? 'drone' : r < 0.8 ? 'diver' : 'turret');
          st.spawnT = dcur.spawn;
        }
        var bossAfter = Math.max(12, 17 - st.wave * 1.2);
        if (st.waveT > bossAfter) { spawnBoss(); st.waveT = 0; }
      } else if (st.bossWarn > 0) {
        st.bossWarn -= dt;
        st.warnScan = (st.warnScan + dt * 8) % H;
      }

      /* 내 탄 */
      for (var b = st.bullets.length - 1; b >= 0; b--) {
        var bu = st.bullets[b];
        bu.x += bu.vx * dt; bu.y += bu.vy * dt; bu.life -= dt;
        if (bu.y < -20 || bu.x < -20 || bu.x > W + 20 || bu.life <= 0) st.bullets.splice(b, 1);
      }

      /* 적 */
      for (var e = st.enemies.length - 1; e >= 0; e--) {
        var en = st.enemies[e];
        en.t += dt;
        if (en.type === 'drone') { en.x += Math.sin(en.t * 2.2 + en.phase) * 62 * dt; en.y += en.vy * dt; }
        else if (en.type === 'diver') { en.y += en.vy * dt; en.x += clamp(p.x - en.x, -1, 1) * 52 * dt; }
        else if (en.type === 'turret') { en.y += en.vy * dt; en.fireT -= dt; if (en.fireT <= 0 && en.y > 30) { enemyShoot(en, true); en.fireT = 1.5; } }
        else if (en.type === 'mid') {
          if (en.y < en.stopY) en.y += en.vy * dt; else en.x += Math.sin(en.t * 1.3) * 60 * dt;
          en.fireT -= dt;
          if (en.fireT <= 0) { enemyShoot(en, false); en.fireT = 1.7; }
        } else if (en.type === 'fast') { en.y += en.vy * dt; }
        if (en.flash > 0) en.flash -= dt;
        if (en.type !== 'turret' && en.type !== 'mid' && rnd() < dt * 0.5) enemyShoot(en, false);
        if (en.y > H + 40) { st.enemies.splice(e, 1); continue; }
        for (var bi = st.bullets.length - 1; bi >= 0; bi--) {
          var bl = st.bullets[bi];
          if (Math.abs(bl.x - en.x) < en.r + 3 && Math.abs(bl.y - en.y) < en.r + 7) {
            en.hp -= bl.dmg; en.flash = 0.09;
            st.bullets.splice(bi, 1);
            addPart(bl.x, bl.y, 2, '#f5f0d8', 40, 1);
            if (en.hp <= 0) {
              st.enemies.splice(e, 1);
              st.kills++;
              st.combo = Math.min(99, st.combo + 1); st.comboT = 2.2;
              st.maxCombo = Math.max(st.maxCombo, st.combo);
              var mult = 1 + Math.min(3, Math.floor(st.combo / 6));
              st.score += en.score * mult;
              boom(en.x, en.y, en.type === 'mid');
              if (en.type === 'mid') { st.items.push({ x: en.x - 10, y: en.y, vy: 62, kind: 'P', t: 0 }); st.items.push({ x: en.x + 10, y: en.y, vy: 62, kind: 'B', t: 0 }); }
              else if (rnd() < 0.14) st.items.push({ x: en.x, y: en.y, vy: 66, kind: rnd() < 0.62 ? 'P' : 'B', t: 0 });
            }
            break;
          }
        }
        if (st.enemies[e] !== en) continue;
        if (en.y > 16 && p.dead <= 0) {
          var adx = en.x - p.x, ady = en.y - p.y;
          if (adx * adx + ady * ady < (en.r + 7) * (en.r + 7)) hitPlayer();
        }
      }

      /* 보스 */
      if (st.boss) {
        var bo = st.boss;
        bo.t += dt;
        if (bo.entering) {
          bo.y += 56 * dt;
          if (bo.y >= 112) { bo.y = 112; bo.entering = false; }
        } else if (!bo.dead) {
          /* 레이저 (later stages) */
          if (bo.laser) {
            bo.laser.t += dt;
            if (bo.laser.t > 1.7) bo.laser = null;
            else if (bo.laser.t > 0.9 && bo.laser.t < 1.5 && p.dead <= 0) {
              if (Math.abs(p.x - bo.laser.x) < 17 && p.y > bo.y - 20) hitPlayer();
            }
          }
          /* 이동: 좌우 순찰 + 가끔 급강하 */
          if (bo.diving) {
            bo.diveT += dt;
            var ty = bo.diveTarget || 150;
            bo.y += ((bo.diveT < 0.55 ? ty : 112) - bo.y) * Math.min(1, dt * 3.4);
            bo.x += (p.x - bo.x) * Math.min(1, dt * 1.7);
            if (bo.diveT > 1.35) { bo.diving = false; bo.fireT = 0.6; }
          } else {
            bo.x += bo.dir * bo.speed * dt;
            if (bo.x < 80) bo.dir = 1;
            if (bo.x > W - 80) bo.dir = -1;
            bo.fireT -= dt;
            if (bo.fireT <= 0) bossPattern(bo);
          }
          if (bo.flash > 0) bo.flash -= dt;
          for (var bb = st.bullets.length - 1; bb >= 0; bb--) {
            var bul = st.bullets[bb];
            if (Math.abs(bul.x - bo.x) < 82 && bul.y > bo.y - 62 && bul.y < bo.y + 44) {
              bo.hp -= bul.dmg; bo.flash = 0.07; st.bullets.splice(bb, 1);
              addPart(bul.x, bul.y, 2, '#f5f0d8', 30, 1);
            }
          }
          if (bo.hp <= 0 && !bo.dead) {
            bo.dead = true; bo.deathT = 0; bo.laser = null; bo.diving = false;
            st.score += 3200 + st.wave * 700;
            for (var ep = 0; ep < 10; ep++) {
              addPart(bo.x + (rnd() - 0.5) * 160, bo.y + (rnd() - 0.5) * 70, 8, '#ffe6a0', 180, 3);
            }
            boom(bo.x, bo.y, true); st.shake = 26; st.hitstop = 0.18;
            st.bossKills++;
            st.items.push({ x: bo.x - 30, y: bo.y, vy: 58, kind: 'P', t: 0 });
            st.items.push({ x: bo.x + 30, y: bo.y, vy: 58, kind: 'B', t: 0 });
          }
        } else {
          bo.deathT += dt;
          if (bo.deathT < 1.1 && rnd() < dt * 8) boom(bo.x + (rnd() - 0.5) * 130, bo.y + (rnd() - 0.5) * 50, false);
          if (bo.deathT > 1.2) finishBoss();
        }
      }

      /* 적 탄 — 화면 밖이면 즉시 삭제 */
      for (var eb = st.ebullets.length - 1; eb >= 0; eb--) {
        var ebu = st.ebullets[eb];
        ebu.x += ebu.vx * dt; ebu.y += ebu.vy * dt;
        if (ebu.y > H + 16 || ebu.y < -16 || ebu.x < -16 || ebu.x > W + 16) { st.ebullets.splice(eb, 1); continue; }
        if (p.dead <= 0 && hitP(ebu)) { st.ebullets.splice(eb, 1); hitPlayer(); }
      }
      if (st.boss && st.boss.y > 20 && st.bossWarn <= 0 && !st.boss.dead && p.dead <= 0) {
        if (Math.abs(st.boss.x - p.x) < 58 && Math.abs(st.boss.y - p.y) < 30) hitPlayer();
      }

      /* 아이템 */
      for (var pw = st.items.length - 1; pw >= 0; pw--) {
        var po = st.items[pw]; po.t += dt; po.y += po.vy * dt;
        if (po.y > H + 12) { st.items.splice(pw, 1); continue; }
        var pdx = po.x - p.x, pdy = po.y - p.y;
        if (pdx * pdx + pdy * pdy < 26 * 26) {
          if (po.kind === 'P') {
            if (p.power >= 8) { st.score += 500; st.msg = 'MAX POWER +500'; }
            else { p.power = Math.min(8, p.power + 1); st.msg = p.power >= 8 ? 'MAX POWER' : 'POWER ' + p.power; }
          } else { st.bombs = Math.min(5, st.bombs + 1); st.msg = 'BOMB +1'; }
          st.msgT = 0.55; st.items.splice(pw, 1);
          st.rings.push({ x: p.x, y: p.y, r: 4, max: 30, t: 0.3, c: po.kind === 'P' ? '#7fe0c8' : '#f0a03c' });
          bridge.playSfx('powerup');
        }
      }

      for (var pt = st.parts.length - 1; pt >= 0; pt--) {
        var pa = st.parts[pt];
        pa.x += pa.vx * dt; pa.y += pa.vy * dt; pa.vx *= 0.96; pa.vy *= 0.96; pa.life -= dt;
        if (pa.life <= 0) st.parts.splice(pt, 1);
      }
      for (var ri = st.rings.length - 1; ri >= 0; ri--) {
        var rg = st.rings[ri]; rg.t -= dt;
        rg.r += (rg.max - rg.r) * Math.min(1, dt * 12);
        if (rg.t <= 0) st.rings.splice(ri, 1);
      }
      st.shake *= 0.86;
      st.stageFlash = Math.max(0, st.stageFlash - dt);
      if (st.msgT > 0) st.msgT -= dt;
    }

    /* ── 그리기 ── */
    function drawBackground(dt) {
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#03070e'); g.addColorStop(0.55, '#071a28'); g.addColorStop(1, '#0a0c18');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      /* 성운 */
      var neb = ctx.createRadialGradient(W * 0.7, H * 0.28, 10, W * 0.7, H * 0.28, 210);
      neb.addColorStop(0, 'rgba(50,140,170,0.18)'); neb.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = neb; ctx.fillRect(0, 0, W, H);
      var neb2 = ctx.createRadialGradient(W * 0.18, H * 0.72, 10, W * 0.18, H * 0.72, 170);
      neb2.addColorStop(0, 'rgba(90,60,140,0.14)'); neb2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = neb2; ctx.fillRect(0, 0, W, H);

      /* Layer 1 — 먼 별 */
      for (var i = 0; i < st.far.length; i++) {
        var s = st.far[i];
        ctx.globalAlpha = s.a;
        ctx.fillStyle = '#8fb8d8';
        ctx.fillRect(s.x | 0, s.y | 0, s.s, s.s);
      }
      /* Layer 2 — 가까운 별 (꼬리) */
      for (var j = 0; j < st.near.length; j++) {
        var n = st.near[j];
        ctx.globalAlpha = n.a;
        ctx.fillStyle = '#dff2ff';
        ctx.fillRect(n.x | 0, n.y | 0, n.s, n.s);
        ctx.globalAlpha = n.a * 0.35;
        ctx.fillRect(n.x | 0, (n.y - 3) | 0, n.s, 2);
      }
      ctx.globalAlpha = 1;

      /* Layer 3 — 행성·구조물·잔해 */
      for (var k = 0; k < st.big.length; k++) {
        var o = st.big[k];
        if (o.y < -120 || o.y > H + 140) continue;
        var pim = o.type === 'planet' ? art('planet') : o.type === 'station' ? art('station') : null;
        if (pim && o.type !== 'debris') {
          var pw = o.r * (o.type === 'planet' ? 3.6 : 3.0);
          var ph = pw * (pim.naturalHeight / pim.naturalWidth);
          ctx.save();
          ctx.globalAlpha = o.a * 0.45;
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(pim, o.x - pw / 2, o.y - ph / 2, pw, ph);
          ctx.restore();
        } else {
          /* 잔해 — 굴러가는 암석 덩어리 (각진 다면체 + 명암) */
          var rad = o.r * 1.5, rr = o.rr || [1, 1, 1, 1, 1, 1, 1];
          var pts = [];
          for (var q = 0; q < 7; q++) {
            var ang = q / 7 * Math.PI * 2 + o.rot;
            pts.push([o.x + Math.cos(ang) * rad * rr[q], o.y + Math.sin(ang) * rad * 0.85 * rr[q]]);
          }
          ctx.globalAlpha = o.a * 0.85;
          ctx.beginPath();
          pts.forEach(function (pt, i) { if (i === 0) ctx.moveTo(pt[0], pt[1]); else ctx.lineTo(pt[0], pt[1]); });
          ctx.closePath();
          ctx.fillStyle = '#3c4852'; ctx.fill();
          /* 아래·오른쪽 면은 그늘 */
          ctx.beginPath();
          ctx.moveTo(o.x, o.y);
          for (var q2 = 0; q2 < 7; q2++) {
            var a2 = q2 / 7 * Math.PI * 2 + o.rot;
            if (a2 > 0.2 && a2 < Math.PI * 1.05) ctx.lineTo(o.x + Math.cos(a2) * rad * rr[q2], o.y + Math.sin(a2) * rad * 0.85 * rr[q2]);
          }
          ctx.closePath(); ctx.fillStyle = '#232c34'; ctx.fill();
          /* 위·왼쪽 면의 빛 */
          ctx.fillStyle = '#5c6d78';
          ctx.fillRect((o.x - rad * 0.4) | 0, (o.y - rad * 0.5) | 0, 2, 1);
          ctx.fillRect((o.x - rad * 0.55) | 0, (o.y - rad * 0.3) | 0, 1, 2);
          ctx.globalAlpha = 1;
        }
      }
    }

    var BOSS_CV = {};
    function bossCanvas(bo) {
      var im = art('boss_ship');
      if (!im) return null;
      var key = 'b' + bo.hue;
      if (BOSS_CV[key]) return BOSS_CV[key];
      var cv = document.createElement('canvas');
      cv.width = im.naturalWidth; cv.height = im.naturalHeight;
      var c = cv.getContext('2d');
      c.imageSmoothingEnabled = false;
      c.drawImage(im, 0, 0);
      var tint = bo.hue === 1 ? 'rgba(255,90,50,.28)' : bo.hue === 2 ? 'rgba(90,255,215,.24)' : null;
      if (tint) {
        c.globalCompositeOperation = 'source-atop';
        c.fillStyle = tint; c.fillRect(0, 0, cv.width, cv.height);
        c.globalCompositeOperation = 'destination-in';
        c.drawImage(im, 0, 0);
      }
      BOSS_CV[key] = cv;
      return cv;
    }

    function drawBoss(bo) {
      var cv = bossCanvas(bo);
      var sc = 1 + Math.min(0.16, 0.03 * (st.wave - 1));
      if (cv) {
        var w2 = cv.width * sc, h2 = cv.height * sc;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        if (bo.flash > 0) ctx.globalAlpha = 0.7;
        ctx.drawImage(cv, bo.x - w2 / 2, bo.y - h2 * 0.42, w2, h2);
        if (bo.flash > 0) {
          ctx.globalAlpha = 0.5;
          ctx.drawImage(cv, bo.x - w2 / 2, bo.y - h2 * 0.42, w2, h2);
        }
        ctx.restore();
        /* 코어 발광 */
        ctx.save();
        ctx.globalAlpha = 0.3 + 0.22 * Math.sin(st.t * 6);
        var g = ctx.createRadialGradient(bo.x, bo.y + 4, 2, bo.x, bo.y + 4, 38);
        g.addColorStop(0, 'rgba(255,120,90,.7)'); g.addColorStop(1, 'rgba(255,80,60,0)');
        ctx.fillStyle = g; ctx.fillRect(bo.x - 44, bo.y - 40, 88, 88);
        ctx.restore();
      } else {
        ctx.fillStyle = '#3a1e44';
        ctx.fillRect(bo.x - 60, bo.y - 40, 120, 70);
        ctx.fillStyle = '#ff5a4a';
        ctx.fillRect(bo.x - 10, bo.y - 8, 20, 16);
      }
      /* 레이저 예고선 · 발사 */
      if (bo.laser) {
        var lt = bo.laser.t, lx = bo.laser.x;
        ctx.save();
        if (lt < 0.9) {
          ctx.globalAlpha = 0.25 + 0.35 * Math.abs(Math.sin(lt * 14));
          ctx.fillStyle = '#ff8a6a';
          ctx.fillRect(lx - 1, bo.y, 2, H - bo.y);
          ctx.globalAlpha = 0.5;
          ctx.fillRect(lx - 9, bo.y + 8, 18, 3);
        } else if (lt < 1.5) {
          var beam = 1 - Math.abs(lt - 1.2) / 0.3;
          ctx.globalAlpha = 0.85;
          ctx.fillStyle = '#ffd8b0';
          ctx.fillRect(lx - 8 * beam, bo.y, 16 * beam, H - bo.y);
          ctx.globalAlpha = 0.45;
          ctx.fillStyle = '#ff5a3a';
          ctx.fillRect(lx - 18 * beam, bo.y, 36 * beam, H - bo.y);
        }
        ctx.restore();
      }
    }

    function render() {
      ctx.save();
      ctx.clearRect(0, 0, W, H);
      if (!st) { ctx.restore(); return; }
      var sh = st.shake;
      ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
      drawBackground();

      /* 아이템 */
      st.items.forEach(function (po) {
        var bob = Math.sin(po.t * 7) * 2;
        var col = po.kind === 'P' ? '#7fe0c8' : '#f0a03c';
        ctx.globalAlpha = 0.35; ctx.fillStyle = col;
        ctx.fillRect(po.x - 10, po.y - 10 + bob, 20, 20);
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#06121a'; ctx.fillRect(po.x - 8, po.y - 8 + bob, 16, 16);
        ctx.fillStyle = col; ctx.fillRect(po.x - 7, po.y - 7 + bob, 14, 14);
        ctx.fillStyle = '#0a1218'; ctx.font = 'bold 11px "GalmuriMono11", monospace';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(po.kind, po.x, po.y + bob + 1);
        ctx.fillStyle = 'rgba(255,255,255,.7)';
        ctx.fillRect(po.x - 5, po.y - 5 + bob, 2, 2);
      });

      /* 적탄 — 큰 탄은 2단 광채 */
      st.ebullets.forEach(function (b) {
        if (b.big) {
          ctx.globalAlpha = 0.3; ctx.fillStyle = b.c;
          ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 4, 0, 7); ctx.fill();
          ctx.globalAlpha = 1;
        }
        ctx.fillStyle = b.c;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff4e0';
        ctx.fillRect(b.x - b.r * 0.3, b.y - b.r * 0.6, b.r * 0.6, b.r * 0.5);
        ctx.fillStyle = 'rgba(0,0,0,.25)';
        ctx.fillRect(b.x - b.r * 0.6, b.y + b.r * 0.2, b.r * 1.2, b.r * 0.35);
      });
      /* 내 탄 — 강화탄은 더 크고 밝다 */
      st.bullets.forEach(function (b) {
        var k = b.big ? (b.dmg >= 3 ? 2.0 : 1.5) : 1;
        ctx.globalAlpha = 0.35; ctx.fillStyle = '#7fe0c8';
        ctx.fillRect(b.x - 3 * k, b.y - 12 * k, 6 * k, 14 * k);
        ctx.globalAlpha = 1;
        ctx.fillStyle = b.big ? '#fff0c0' : '#f5e6a0'; ctx.fillRect(b.x - 2 * k, b.y - 10 * k, 4 * k, 12 * k);
        ctx.fillStyle = '#fffdf0'; ctx.fillRect(b.x - 1, b.y - 10 * k, 1 * k, 5 * k);
      });

      /* 적 */
      st.enemies.forEach(function (e) {
        var w2 = Art.sprSize(e.spr);
        if (e.flash > 0) {
          ctx.globalAlpha = 0.85;
          Art.sprite(ctx, e.spr, e.x - w2.w * e.scale / 2, e.y - w2.h * e.scale / 2, e.scale, false, true);
          ctx.globalAlpha = 1;
        }
        Art.sprite(ctx, e.spr, e.x - w2.w * e.scale / 2, e.y - w2.h * e.scale / 2, e.scale, false);
        /* 엔진 불빛 */
        ctx.globalAlpha = 0.5 + 0.3 * Math.sin(st.t * 14 + e.phase);
        ctx.fillStyle = e.type === 'mid' ? '#ffb060' : '#8ad8ff';
        ctx.fillRect(e.x - 3, e.y + w2.h * e.scale / 2 - 1, 6, 3);
        ctx.globalAlpha = 1;
        if (e.type === 'mid' && e.hp < e.maxHp) {
          ctx.fillStyle = '#2a0a10'; ctx.fillRect(e.x - 26, e.y - 30, 52, 4);
          ctx.fillStyle = '#e0553c'; ctx.fillRect(e.x - 26, e.y - 30, 52 * (e.hp / e.maxHp), 4);
        }
      });

      if (st.boss) drawBoss(st.boss);

      /* 플레이어 */
      var p = st.player;
      if (!st.gameOver && p.dead <= 0) {
        var blink = p.inv > 0 && Math.floor(st.t * 14) % 2 === 0;
        if (blink) ctx.globalAlpha = 0.35;
        {
          var f = 6 + (p.flame | 0) * 3;
          ctx.globalAlpha *= 1;
          ctx.save();
          ctx.globalAlpha = blink ? 0.16 : 0.55; ctx.fillStyle = '#7fe0c8';
          ctx.fillRect(p.x - 4, p.y + 8, 8, f + 3);
          ctx.globalAlpha = blink ? 0.3 : 0.9; ctx.fillStyle = '#d8fff4';
          ctx.fillRect(p.x - 2, p.y + 8, 4, f);
          ctx.restore();
          ctx.globalAlpha = blink ? 0.35 : 1;
          Art.sprite(ctx, 'ship', p.x - 17, p.y - 18, 2, false);
          ctx.globalAlpha = 1;
          if (p.inv > 0) {
            ctx.globalAlpha = 0.25 + 0.15 * Math.sin(st.t * 20);
            ctx.strokeStyle = '#7fe0c8'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(p.x, p.y, 24, 0, 7); ctx.stroke();
            ctx.globalAlpha = 1;
          }
        }
      }

      /* 레이저 빔 (파워 6~8) — 기체 위에서 화면 끝까지 */
      if (st.firing && p.power >= 6 && p.dead <= 0) {
        var LS = LASER[p.power], lw = LS.w, ltop = PLAY_TOP, lbot = p.y - 14;
        var pulse = 0.5 + 0.5 * Math.sin(st.t * 22);
        ctx.save();
        ctx.globalAlpha = 0.16 + 0.08 * pulse;
        ctx.fillStyle = LS.col;
        ctx.fillRect(p.x - lw * 1.7 / 2, ltop, lw * 1.7, lbot - ltop);
        ctx.globalAlpha = 0.55 + 0.12 * pulse;
        ctx.fillRect(p.x - lw / 2, ltop, lw, lbot - ltop);
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = LS.col;
        ctx.fillRect(p.x - lw * 0.28, ltop, lw * 0.56, lbot - ltop);
        ctx.fillStyle = '#fff'; ctx.globalAlpha = 0.85;
        ctx.fillRect(p.x - 1.5, ltop, 3, lbot - ltop);
        /* 위로 흐르는 마디 */
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = '#fff';
        for (var ly = ltop + ((st.t * 260) % 24); ly < lbot; ly += 24) ctx.fillRect(p.x - lw / 2, ly, lw, 2);
        /* 머즐 섬광 */
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = LS.col;
        ctx.beginPath(); ctx.arc(p.x, lbot + 4, 6 + pulse * 3, 0, 7); ctx.fill();
        if (p.power >= 8) {
          ctx.globalAlpha = 0.55 + 0.3 * pulse;
          ctx.fillStyle = '#fff6d0';
          ctx.fillRect(p.x - 20, ltop, 2, 18);
          ctx.fillRect(p.x + 18, ltop, 2, 18);
        }
        ctx.restore();
      }

      /* 폭발 링·파편 */
      st.rings.forEach(function (rg) {
        ctx.globalAlpha = Math.max(0, rg.t * 2.2);
        ctx.strokeStyle = rg.c; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(rg.x, rg.y, rg.r, 0, 7); ctx.stroke();
        ctx.globalAlpha = 1;
      });
      st.parts.forEach(function (a) {
        ctx.globalAlpha = Math.max(0, a.life / a.max);
        ctx.fillStyle = a.c; ctx.fillRect(a.x | 0, a.y | 0, a.s, a.s);
      });
      ctx.globalAlpha = 1;

      /* 폭탄 섬광 */
      if (st.bombT > 0) {
        ctx.globalAlpha = Math.min(0.32, st.bombT * 0.3) * (0.7 + 0.3 * Math.sin(st.t * 24));
        ctx.fillStyle = '#7fe0c8'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
      }

      /* 집중 모드: 6×6 판정점 */
      if (p.dead <= 0 && p.focus) {
        ctx.strokeStyle = 'rgba(255,255,255,.65)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(p.x, p.y, 14, 0, 7); ctx.stroke();
        ctx.fillStyle = '#ff5a4a'; ctx.fillRect(p.x - HITBOX / 2, p.y - HITBOX / 2, HITBOX, HITBOX);
        ctx.fillStyle = '#fff'; ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
      }

      /* 손가락 위치 (기체를 가리지 않는다) */
      var pt2 = bridge.pointer ? bridge.pointer() : null;
      if (pt2 && pt2.active) {
        ctx.globalAlpha = 0.3;
        ctx.strokeStyle = '#b8ffe8'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(pt2.x, pt2.y, 16, 0, 7); ctx.stroke();
        ctx.beginPath(); ctx.arc(pt2.x, pt2.y, 3, 0, 7); ctx.stroke();
        ctx.globalAlpha = 1;
      }

      /* HUD: 목숨·파워·폭탄 — 배경이 비치지 않게 진하게 */
      ctx.fillStyle = 'rgba(4,10,14,.84)'; ctx.fillRect(0, 0, W, 40);
      ctx.fillStyle = 'rgba(120,200,210,.22)'; ctx.fillRect(0, 39, W, 1);
      ctx.fillStyle = '#7a94a4'; ctx.font = '8px "GalmuriMono11", monospace'; ctx.textAlign = 'left';
      ctx.fillText('1P', 10, 12);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f0c060';
      ctx.font = 'bold 10px "GalmuriMono11", monospace';
      ctx.fillText('STAGE ' + st.wave, W / 2, 13);
      for (var li = 0; li < Math.max(0, st.lives); li++) {
        ctx.fillStyle = '#d8d0b0';
        ctx.beginPath();
        ctx.moveTo(14 + li * 14, 30); ctx.lineTo(8 + li * 14, 22);
        ctx.lineTo(14 + li * 14, 16); ctx.lineTo(20 + li * 14, 22); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#8a8070'; ctx.fillRect(13 + li * 14, 21, 2, 2);
      }
      /* 파워 게이지 8칸 */
      for (var pi = 0; pi < 8; pi++) {
        ctx.fillStyle = pi < p.power ? (pi < 5 ? '#7fe0c8' : pi < 7 ? '#c8a0ff' : '#f0c060') : '#1e3038';
        ctx.fillRect(10 + pi * 8, 34, 6, 4);
      }
      ctx.fillStyle = '#9ad8c8'; ctx.font = '8px "GalmuriMono11", monospace'; ctx.textAlign = 'left';
      ctx.fillText('PWR ' + p.power + '/8', 78, 38);
      if (p.power >= 8) {
        ctx.fillStyle = '#f0c060'; ctx.font = 'bold 8px "GalmuriMono11", monospace';
        ctx.fillText('MAX', 124, 38);
      }
      ctx.fillStyle = '#f0a03c'; ctx.font = '9px "GalmuriMono11", monospace'; ctx.textAlign = 'right';
      ctx.fillText('BOMB ' + st.bombs, W - 10, 24);
      ctx.fillStyle = '#8a9aa6'; ctx.font = '7px "GalmuriMono11", monospace';
      ctx.fillText('SCORE ' + String(Math.max(st.score, 0)).padStart(6, '0'), W - 10, 34);

      /* 보스 HP */
      if (st.boss && !st.boss.entering) {
        var ratio = Math.max(0, st.boss.hp / st.boss.max);
        ctx.fillStyle = '#2a0a14'; ctx.fillRect(40, 46, W - 80, 7);
        ctx.fillStyle = ratio > 0.35 ? '#e0553c' : '#f0a03c'; ctx.fillRect(40, 46, (W - 80) * ratio, 7);
        ctx.strokeStyle = '#f0c060'; ctx.lineWidth = 1; ctx.strokeRect(39.5, 45.5, W - 79, 8);
        ctx.fillStyle = '#ffd8a0'; ctx.font = '8px "GalmuriMono11", monospace'; ctx.textAlign = 'center';
        ctx.fillText('DREADNOUGHT', W / 2, 43);
      }

      /* 콤보 */
      if (st.combo >= 6) {
        ctx.fillStyle = '#f0c060'; ctx.font = 'bold 13px "GalmuriMono11", monospace'; ctx.textAlign = 'left';
        ctx.fillText('x' + (1 + Math.min(3, Math.floor(st.combo / 6))) + '  ' + st.combo + ' HIT', 10, 58);
      }

      /* 메시지 */
      if (st.msgT > 0) {
        ctx.globalAlpha = Math.min(1, st.msgT * 2);
        ctx.fillStyle = '#f0d8a0'; ctx.font = 'bold 20px "GalmuriMono11", monospace'; ctx.textAlign = 'center';
        ctx.fillText(st.msg, W / 2, 150);
        ctx.globalAlpha = 1;
      }
      /* 보스 경고: 붉은 조명 + 스캔 라인 + 테두리 경고 */
      if (st.bossWarn > 0) {
        ctx.globalAlpha = 0.10 + 0.07 * Math.sin(st.t * 16);
        ctx.fillStyle = '#e0553c'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = '#ff6a4a'; ctx.fillRect(0, st.warnScan, W, 2);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = 'rgba(255,110,70,' + (0.4 + 0.4 * Math.sin(st.t * 12)) + ')';
        ctx.lineWidth = 4; ctx.strokeRect(4, 4, W - 8, H - 8);
      }
      /* 피격 섬광 */
      if (st.flash > 0) { ctx.fillStyle = 'rgba(255,245,220,' + Math.min(0.2, st.flash) + ')'; ctx.fillRect(0, 0, W, H); }
      /* 스테이지 전환 섬광 */
      if (st.stageFlash > 0) {
        ctx.globalAlpha = Math.min(0.5, st.stageFlash * 0.8);
        ctx.fillStyle = '#ffeec0'; ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 1;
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
        st.lives = 1; st.gameOver = false; st.overSent = false;
        st.ebullets.length = 0; st.bombT = 1;
        st.player.x = W / 2; st.player.y = H - 96; st.player.inv = 3; st.player.dead = 0;
        st.shake = 0; st.enemies.length = 0; st.boss = null; st.waveT = 0;
      },
      getRunInfo: function () {
        return st ? { maxCombo: st.maxCombo, bossKills: st.bossKills, stage: st.wave, power: st.player.power } : { maxCombo: 0, bossKills: 0, stage: 1 };
      },
      /* 테스트용 — 화면 상태를 그대로 읽고 보스 HP만 직접 떨어뜨린다 */
      _debug: function () {
        if (!st) return null;
        return {
          power: st.player.power, firing: !!st.firing, px: Math.round(st.player.x), py: Math.round(st.player.y),
          wave: st.wave, boss: st.boss ? st.boss.hp : null, bossDead: st.boss ? !!st.boss.dead : null,
          bossEntering: st.boss ? !!st.boss.entering : null, bossPat: st.boss ? st.boss.pat : null,
          gameOver: st.gameOver, lives: st.lives, enemies: st.enemies.length, ebullets: st.ebullets.length,
          frame: st.frame, score: st.score
        };
      },
      _killBoss: function () { if (st && st.boss && !st.boss.dead) st.boss.hp = 0; return !!st && !!st.boss; },
      _setPlayerInv: function (v) { if (st) st.player.inv = v; },
      _setPower: function (v) { if (st) st.player.power = Math.max(1, Math.min(8, v | 0)); return st ? st.player.power : 0; },
      _spawn: function (type, x) { if (st) spawn(type || 'drone', x == null ? st.player.x : x); },
      _drop: function (kind) { if (st) st.items.push({ x: st.player.x, y: st.player.y - 8, vy: 0, kind: kind || 'P', t: 0 }); },
      _bullets: function () { return st ? st.bullets.length : 0; }
    };
  }

  var demo = [];
  (function () {
    for (var f = 0; f < 80; f++) {
      var t = f * 0.4;
      var input = { left: false, right: false, up: false, down: false, a: false, b: false, c: false };
      var ph = Math.sin(t * 0.7);
      input.left = ph < -0.35; input.right = ph > 0.35;
      input.up = Math.sin(t * 0.31) > 0.6;
      input.a = true;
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
      controls: '이동: 플레이 영역 드래그 / 발사: 닿아 있는 동안 연사 / A 폭탄 · B 집중 · C 일시정지',
      secrets: ['보스가 붉게 물들면 3초 뒤 전탄 발사. 그때 폭탄.', '3만 점마다 잔기 하나. 죽기 직전에 쏘면 더 붙는다.']
    },
    demoFrames: demo,
    create: create
  });
})();
