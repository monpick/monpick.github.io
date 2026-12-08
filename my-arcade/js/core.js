/* MY ARCADE — core
   게임 로더, 동전 투입(S2), 컨티뉴·이니셜(S3), 입력, 화면 루프. */
(function (w) {
  'use strict';

  var D = w.ARCADE_DATA, S = w.ArcadeStore, UI = w.ArcadeUI, Audio = w.ArcadeAudio, Input = w.ArcadeInput;
  var FILES = ['shooting', 'action', 'puzzle'];   // 1차 가동 3대만 싣는다 (나머지는 창고)
  var V = '20261209f';                            // 게임 스크립트 캐시 무효화
  var session = null;
  var audioReady = false;
  var lastTs = 0;

  var PROFILE = {
    shooting: { mode: 'drag', labels: ['폭탄', '집중', '일시정지'], hint: '끌어서 이동\n닿아 있으면 연사' },
    puzzle: { mode: 'swipe', labels: ['하드드롭', '홀드', '내리기'], hint: '밀어서 이동\n톡 쳐서 회전\nC 길게 = 일시정지' },
    action: { mode: 'joystick', labels: ['공격', '점프', '회피'], hint: '왼쪽 아래를 누르면\n스틱이 생깁니다' }
  };

  /* ── 로더 ─────────────────────────────────────────────── */
  function loadGames() {
    return Promise.all(FILES.map(function (name) {
      return new Promise(function (resolve) {
        function inject() {
          var s = document.createElement('script');
          s.src = 'js/games/' + name + '.js?v=' + V;
          s.async = false;
          s.onload = resolve; s.onerror = resolve;
          document.head.appendChild(s);
        }
        if (w.fetch) {
          fetch('js/games/' + name + '.js', { method: 'HEAD', cache: 'no-store' })
            .then(function (r) { if (r.status === 404) resolve(); else inject(); })
            .catch(inject);
        } else inject();
      });
    }));
  }

  /* ── 화면 준비 ─────────────────────────────────────────── */
  function dpr() { return Math.min(3, Math.max(1, w.devicePixelRatio || 1)); }

  /* 플레이 영역을 3:4(또는 4:3)로 정확히 맞춘다 — 캔버스가 늘어나지 않게 */
  function fitPlayArea() {
    var wrap = document.querySelector('.play-wrap');
    var area = document.getElementById('play-area');
    if (!wrap || !area) return;
    var r = S.get().settings.ratio || '3:4';
    var aw = wrap.clientWidth - 12, ah = wrap.clientHeight - 8;
    if (aw <= 0 || ah <= 0) return;
    if (r === 'fill') { area.style.width = '100%'; area.style.height = '100%'; return; }
    var ar = r === '4:3' ? 4 / 3 : 3 / 4;
    var ww = Math.min(aw, ah * ar);
    area.style.width = Math.round(ww) + 'px';
    area.style.height = Math.round(ww / ar) + 'px';
  }

  function setupCanvas(canvas) {
    var d = dpr();
    canvas.width = 360 * d; canvas.height = 480 * d;
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.imageSmoothingEnabled = false;
    return ctx;
  }

  function meta(id) { return D.BY_ID[id]; }

  function open(id) {
    var g = meta(id);
    if (!g) return;
    if (g.state !== 'open') { UI.pickCabinet(id); return; }
    var mod = D.findGame(id);
    if (!mod) { UI.toast('아직 정비 중인 기계입니다'); return; }
    if (session) teardown(true);

    var canvas = document.getElementById('game-canvas');
    var ctx = setupCanvas(canvas);
    session = {
      id: id, meta: g, mod: mod, canvas: canvas, ctx: ctx,
      state: 'insert', paused: false, demo: true, demoT: 0, demoIndex: 0,
      demoInput: blank(), instance: null, bridge: null,
      seed: (Date.now() % 1e9) | 0, carry: 0, continues: 0,
      finalScore: 0, finalFor: 0, rankEntry: null, override: null,
      contEndAt: 0, contLeft: 9, contLast: 9, hiddenAt: 0,
      goUntil: 0, countNext: 0,
      initials: ['A', 'A', 'A'], iniSlot: 0, usedCoins: 0
    };
    document.getElementById('game-name').textContent = g.title;
    document.getElementById('game-sub').textContent = g.genre;
    document.getElementById('frame-title').textContent = g.title;
    var top = S.worldTop(id);
    document.getElementById('frame-high').textContent = '1P HI ' + UI.six(top ? top.score : 0);
    document.getElementById('game-score').textContent = '000000';

    var labels = PROFILE[id] ? PROFILE[id].labels : ['A', 'B', 'C'];
    var btns = document.querySelectorAll('#abtns .abtn span');
    for (var i = 0; i < btns.length; i++) if (labels[i]) btns[i].textContent = labels[i];
    var hint = document.getElementById('pad-hint');
    if (hint) hint.textContent = PROFILE[id] ? PROFILE[id].hint : '';

    var dpad = document.getElementById('dpad');
    var useDpad = id === 'shooting' && S.get().settings.shootControl === 'dpad';
    if (dpad) dpad.hidden = !useDpad;
    if (hint) hint.style.display = (id === 'shooting' && !useDpad) ? '' : (id === 'puzzle' ? '' : 'none');

    var mode = useDpad ? 'dpad' : (PROFILE[id] ? PROFILE[id].mode : 'drag');
    Input.setProfile({ mode: mode, sens: S.get().settings.sensitivity || 1 });

    UI.show('game');
    UI.closeSheet();
    var area = document.getElementById('play-area');
    area.classList.remove('is-power'); void area.offsetWidth; area.classList.add('is-power');
    setTimeout(function () { if (area) area.classList.remove('is-power'); }, 460);
    UI.applyLook();
    bindSurface();
    startDemo();
    showInsert();
    requestAnimationFrame(fitPlayArea);
    setTimeout(fitPlayArea, 120);
  }

  function blank() { return { left: false, right: false, up: false, down: false, a: false, b: false, c: false }; }

  var bound = false;
  function bindSurface() {
    if (bound) return;
    Input.bind(document.getElementById('game-canvas'));
    bound = true;
  }

  /* ── 브리지 ─────────────────────────────────────────────── */
  function bridge() {
    return {
      addScore: function (n) { },
      onGameOver: function (finalScore) {
        if (!session) return;
        if (session.demo) { session.demoOver = true; return; }
        if (session.state !== 'play') return;
        handleGameOver(finalScore);
      },
      playSfx: function (name) { if (S.get().settings.sfx) Audio.play(name); },
      vibrate: function (ms) {
        if (!S.get().settings.vibrate) return;
        if (navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) { } }
      },
      getInput: function () {
        if (session && session.demo) return session.demoInput;
        return Input.input();
      },
      held: function (k) {
        if (session && session.demo) return !!session.demoInput[k];
        return Input.held(k);
      },
      hit: function (k) { return session && session.demo ? false : Input.hit(k); },
      touch: function () {
        if (session && session.demo) return { active: false, x: 0, y: 0, sx: 0, sy: 0, dx: 0, dy: 0, cells: 0, drop: 0, hard: false, soft: false, tap: null, joy: { active: false, ax: 0, ay: 0, bx: 0, by: 0, kx: 0, ky: 0 } };
        return Input.touch();
      },
      settings: function () { return S.get().settings; },
      joy: function () { return Input.joyState(); },
      pointer: function () { return Input.pointer(); }
    };
  }

  /* ── S2 · 동전 투입 ───────────────────────────────────── */
  function startDemo() {
    if (!session) return;
    session.demo = true; session.state = 'insert';
    session.demoT = 0; session.demoIndex = 0; session.demoOver = false;
    session.instance = session.mod.create(session.canvas, session.bridge || (session.bridge = bridge()));
    session.instance.start(4242);
    Input.reset();
  }

  function demoStep(dt) {
    var s = session;
    if (!s || !s.instance) return;
    s.demoT += dt;
    var frames = s.mod.demoFrames || [];
    if (frames.length) {
      var last = frames[frames.length - 1];
      if (s.demoT > last.t + 5) { s.demoT = 0; s.demoIndex++; s.instance.start(4242 + s.demoIndex); }
      var f = frames[0].input;
      for (var i = 0; i < frames.length; i++) { if (frames[i].t <= s.demoT) f = frames[i].input; else break; }
      s.demoInput = f;
    }
    if (s.demoOver) { s.demoOver = false; s.demoT = 0; s.demoIndex++; s.instance.start(4242 + s.demoIndex); }
    s.instance.update(dt);
    s.instance.render(s.ctx);
    paintScore();
  }

  function showInsert() {
    if (!session) return;
    var st = S.get(), coins = st.coins;
    session.state = 'insert';
    session.demo = true;
    var html = '<div class="ov ov-s2">' +
      '<div class="ov-kicker">1P · ' + UI.esc(session.meta.genre) + '</div>' +
      '<div class="ov-title">' + UI.esc(session.meta.title) + '</div>' +
      '<p class="ov-tag">' + UI.esc(session.meta.tagline) + '</p>' +
      '<div class="ov-insert">INSERT COIN</div>' +
      '<p class="ov-note">동전 ' + coins + '개 · 한 판에 1개</p>' +
      '<div class="ov-btns">' +
      (coins > 0
        ? '<button type="button" class="btn btn-primary" data-act="insert">100원 넣기</button>'
        : '<button type="button" class="btn btn-primary" data-act="need">코인 부족 · 뽑기 / 출석</button>') +
      '<button type="button" class="btn btn-ghost" data-act="exit">나가기</button>' +
      '</div></div>';
    overlay(html, { bg: 'rgba(4,6,5,.62)' });
    bindAct('insert', insertCoin);
    bindAct('need', function () {
      UI.toast('동전이 없습니다. 출석으로 받거나 30분 충전을 기다리세요', 'bad');
      UI.openChanger();
    });
    bindAct('exit', leave);
  }

  function insertCoin() {
    if (!session) return;
    if (session.state !== 'insert' && session.state !== 'ready') return;
    if (!S.spendCoins(1)) {
      UI.toast('동전이 없어요. 뽑기 / 출석으로 받으세요', 'bad');
      Audio.play('deny');
      showInsert();
      return;
    }
    Audio.init();
    Audio.play('insert');
    dropCoin();
    session.usedCoins += 1;
    UI.renderHud();
    showReady();
  }

  function dropCoin() {
    var area = document.getElementById('play-area');
    if (!area) return;
    var c = document.createElement('i');
    c.className = 'coin-fall';
    area.appendChild(c);
    setTimeout(function () { if (c.parentNode) c.parentNode.removeChild(c); }, 700);
  }

  function showReady() {
    if (!session) return;
    session.state = 'ready';
    session.demo = true;
    var html = '<div class="ov ov-ready">' +
      '<div class="ov-kicker">1P · ' + UI.esc(session.meta.genre) + '</div>' +
      '<div class="ov-title">' + UI.esc(session.meta.title) + '</div>' +
      '<span class="ov-press">PRESS START</span>' +
      '<p class="ov-note">동전 1개 투입 완료 · 화면을 눌러 시작</p>' +
      '<div class="ov-btns"><button type="button" class="btn btn-primary" data-act="start">PRESS START</button>' +
      '<button type="button" class="btn btn-ghost" data-act="exit">나가기</button></div></div>';
    overlay(html, { bg: 'rgba(4,6,5,.5)' });
    bindAct('start', pressStart);
    bindAct('exit', leave);
    Audio.play('press');
    /* 화면 아무 데나 눌러도 시작 */
    var o = document.getElementById('game-overlay');
    o.addEventListener('click', function (e) {
      if (e.target.closest('button')) return;
      if (session && session.state === 'ready') pressStart();
    }, { once: true });
  }

  function pressStart() {
    if (!session) return;
    if (session.state !== 'ready') return;
    session.demo = false;
    session.state = 'play';
    session.paused = false;
    session.carry = 0; session.continues = 0; session.finalScore = 0; session.override = null;
    session.instance.start(session.seed);
    hideOverlay();
    UI.renderHud();
    paintScore();
    setBtns(true);
    Input.reset();
  }

  /* ── 루프 ─────────────────────────────────────────────── */
  function loop(ts) {
    var dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0;
    lastTs = ts;
    UI.tick(ts);
    var s = session;
    if (s && s.ctx) {
      s.ctx.setTransform(dpr(), 0, 0, dpr(), 0, 0);
      if (s.state === 'insert' || s.state === 'ready') demoStep(dt);
      else if (s.state === 'play') {
        if (!s.paused && s.instance) { s.instance.update(dt); s.instance.render(s.ctx); paintScore(); }
        else if (s.instance) s.instance.render(s.ctx);
      } else if (s.state === 'pause') {
        if (s.instance) s.instance.render(s.ctx);
      } else if (s.state === 'count') {
        if (s.instance) s.instance.render(s.ctx);
        if (ts >= s.countNext) {
          s.countLeft -= 1;
          if (s.countLeft <= 0) { s.state = 'play'; s.paused = false; hideOverlay(); Input.reset(); }
          else { showCount(s.countLeft); s.countNext = ts + 1000; Audio.play('tick'); }
        }
      } else if (s.state === 'continue') {
        if (s.instance) s.instance.render(s.ctx);
        updateContinue(ts);
      } else if (s.state === 'gameover') {
        if (s.instance) s.instance.render(s.ctx);
        if (ts >= s.goUntil) finishRun();
      } else if (s.instance) s.instance.render(s.ctx);
    }
    /* 화면 상태를 DOM에 반영 (플레이 중에는 동전구를 숨긴다) */
    if (s && s._uiState !== s.state) {
      s._uiState = s.state;
      var pa = document.getElementById('play-area');
      if (pa) pa.setAttribute('data-state', s.state);
    }
    requestAnimationFrame(loop);
  }

  function paintScore() {
    var s = session;
    if (!s) return;
    var dbg = s.instance ? s.instance.getDebugState() : null;
    var sc = (s.carry || 0) + (dbg ? (dbg.score || 0) : 0);
    if (s.override != null) sc = s.override;
    var e = document.getElementById('game-score');
    if (e) e.textContent = UI.six(sc);
    if (s.demo && s.instance) {
      var hi = document.getElementById('frame-high');
      if (hi) hi.textContent = '1P HI ' + UI.six(s.instance.getDebugState().score || 0);
    }
  }

  function setBtns(on) {
    document.querySelectorAll('#abtns .abtn').forEach(function (b) { b.classList.toggle('is-off', !on); });
  }

  /* ── S3 · 게임오버 → CONTINUE ─────────────────────────── */
  function handleGameOver(raw) {
    var s = session;
    if (!s) return;
    var dbg = s.instance ? s.instance.getDebugState() : { score: raw || 0 };
    var total = s.carry + (dbg.score || raw || 0);
    if (s.override != null) total = s.override;
    s.finalFor = total;
    s.state = 'continue';
    s.contEndAt = performance.now() + 9000;
    s.contLeft = 9; s.contLast = 9;
    s.paused = false;
    Audio.play('gameover');
    renderContinue();
  }

  function renderContinue() {
    var s = session, coins = S.get().coins;
    var html = '<div class="ov ov-cont">' +
      '<div class="ov-kicker">GAME OVER</div>' +
      '<div class="ov-title">CONTINUE?</div>' +
      '<div class="ov-count" id="ov-count">' + s.contLast + '</div>' +
      '<p class="ov-tag">점수 ' + UI.six(s.finalFor) + ' 그대로 이어집니다.<br>동전 1개로 계속할 수 있습니다.</p>' +
      '<div class="ov-btns">' +
      (coins > 0
        ? '<button type="button" class="btn btn-primary" data-act="cont">동전 1개로 계속</button>'
        : '<button type="button" class="btn" data-act="need">코인 부족 · 뽑기 / 출석</button>') +
      '<button type="button" class="btn btn-ghost" data-act="stop">여기서 끝내기</button>' +
      '</div>' +
      '<p class="ov-note">화면을 누르면 카운트가 빨라집니다</p></div>';
    overlay(html, { bg: 'rgba(4,6,5,.86)' });
    bindAct('cont', function () { if (doContinue(true)) { } });
    bindAct('need', function () { UI.toast('동전이 없습니다. 출석으로 받으세요', 'bad'); UI.openChanger(); });
    bindAct('stop', function () { s.contEndAt = performance.now() + 1; });
    var o = document.getElementById('game-overlay');
    o.addEventListener('click', function (e) {
      if (e.target.closest('button')) return;
      if (session && session.state === 'continue') {
        session.contEndAt -= 350;
        Audio.play('tick');
      }
    });
  }

  function updateContinue(ts) {
    var s = session;
    var now = performance.now();
    var left = Math.max(0, Math.ceil((s.contEndAt - now) / 1000));
    if (left !== s.contLast) {
      s.contLast = left;
      var el = document.getElementById('ov-count');
      if (el) el.textContent = left;
      if (left > 0) Audio.play('tick');
    }
    if (s.contEndAt - now <= 0) beginGameOver();
  }

  function doContinue(paid) {
    var s = session;
    if (!s) return false;
    if (paid) {
      if (!S.spendCoins(1)) { UI.toast('동전이 없어요', 'bad'); Audio.play('deny'); return false; }
      Audio.init(); Audio.play('insert'); UI.renderHud();
    }
    s.continues += 1;
    s.state = 'play'; s.paused = false;
    if (s.instance && s.instance.continueGame) s.instance.continueGame();
    else { s.carry = s.finalFor || 0; s.instance.start((s.seed + s.continues * 104729) | 0); }
    hideOverlay();
    paintScore();
    Audio.play('continue');
    Input.reset();
    return true;
  }

  function beginGameOver() {
    var s = session;
    if (s.state !== 'continue') return;
    s.state = 'gameover';
    s.goUntil = performance.now() + 1500;
    hideOverlay();
    overlay('<div class="ov"><div class="ov-gameover">GAME OVER</div>' +
      '<p class="ov-note" style="margin-top:8px">기록을 정리합니다</p></div>', { bg: 'rgba(4,6,5,.7)' });
    Audio.play('gameover');
  }

  function finishRun() {
    var s = session;
    if (!s) return;
    var dbg = s.instance ? s.instance.getDebugState() : { score: 0 };
    var score = s.override != null ? s.override : s.carry + (dbg.score || 0);
    if (!score && s.finalFor) score = s.finalFor;
    if (score < 0) score = 0;
    s.finalScore = score;
    var info = s.instance && s.instance.getRunInfo ? s.instance.getRunInfo() : {};
    var rec = S.recordRun({
      game: s.id, score: score, continues: s.continues,
      maxCombo: info.maxCombo || 0, bossKills: info.bossKills || 0, stage: info.stage || 1
    });
    s.rec = rec;
    s.state = 'results';
    var pos = score > 0 ? S.rankPosition(s.id, score) : 0;
    s.rankPos = pos;
    if (pos > 0) showInitials(rec);
    else showResults(null, rec);
  }

  /* ── 이니셜 ───────────────────────────────────────────── */
  function showInitials(rec) {
    var s = session;
    s.state = 'initials';
    var cur = (S.get().initials || 'AAA').toUpperCase().replace(/[^A-Z]/g, '');
    while (cur.length < 3) cur += 'A';
    s.initials = cur.slice(0, 3).split('');
    s.iniSlot = 0;
    var html = '<div class="ov ov-ini">' +
      '<div class="ov-kicker">RANK IN ' + s.rankPos + '</div>' +
      '<div class="ov-title">ENTER INITIALS</div>' +
      '<p class="ov-tag">기록 ' + UI.six(s.finalScore) + ' · 세 글자를 골라 확정하세요</p>' +
      '<div class="ini-row">' + [0, 1, 2].map(function (i) {
        return '<div class="ini-slot">' +
          '<button type="button" class="ini-arrow" data-up="' + i + '" aria-label="위로">▲</button>' +
          '<div class="ini-letter' + (i === 0 ? ' is-hot' : '') + '" data-slot="' + i + '">' + s.initials[i] + '</div>' +
          '<button type="button" class="ini-arrow" data-down="' + i + '" aria-label="아래로">▼</button>' +
          '</div>';
      }).join('') + '</div>' +
      '<p class="ini-hint">글자를 위아래로 밀거나 ▲▼를 누르세요</p>' +
      '<div class="ov-btns"><button type="button" class="btn btn-primary" data-act="confirm">이 이니셜로 확정</button></div></div>';
    overlay(html, { bg: 'rgba(4,6,5,.9)' });
    var root = document.getElementById('game-overlay');

    root.querySelectorAll('[data-up]').forEach(function (b) {
      b.addEventListener('click', function () { rollLetter(parseInt(b.getAttribute('data-up'), 10), 1); });
    });
    root.querySelectorAll('[data-down]').forEach(function (b) {
      b.addEventListener('click', function () { rollLetter(parseInt(b.getAttribute('data-down'), 10), -1); });
    });
    root.querySelectorAll('[data-slot]').forEach(function (el2) {
      var i = parseInt(el2.getAttribute('data-slot'), 10), sy = 0, down = false;
      el2.addEventListener('pointerdown', function (e) { down = true; sy = e.clientY; el2.setPointerCapture(e.pointerId); });
      el2.addEventListener('pointerup', function (e) {
        if (!down) return; down = false;
        var dy = e.clientY - sy;
        if (Math.abs(dy) > 10) rollLetter(i, dy < 0 ? 1 : -1);
      });
      el2.addEventListener('pointercancel', function () { down = false; });
    });
    bindAct('confirm', function () { confirmInitials(); });
  }

  function rollLetter(i, dir) {
    var s = session;
    if (!s || s.state !== 'initials') return;
    var c = s.initials[i].charCodeAt(0) - 65;
    c = (c + dir + 26) % 26;
    s.initials[i] = String.fromCharCode(65 + c);
    s.iniSlot = i;
    var root = document.getElementById('game-overlay');
    if (!root) return;
    root.querySelectorAll('[data-slot]').forEach(function (el2) {
      var idx = parseInt(el2.getAttribute('data-slot'), 10);
      el2.textContent = s.initials[idx];
      el2.classList.toggle('is-hot', idx === i);
    });
    Audio.play('select');
  }

  function confirmInitials() {
    var s = session;
    if (!s || s.state !== 'initials') return;
    var initials = s.initials.join('');
    S.setInitials(initials);
    s.rankEntry = S.addRank({ initials: initials, game: s.id, score: s.finalScore });
    var legend = S.legendCheck(s.id, s.finalScore);
    Audio.play('ticket');
    if (legend) setTimeout(function () { UI.toast('전설의 고수 · <b>' + UI.esc(S.get().legendary[s.id].title) + '</b> 해금', 'good'); }, 400);
    showResults(s.rankEntry, s.rec);
  }

  /* ── 결과 · TOP 5 ─────────────────────────────────────── */
  function showResults(entry, rec) {
    var s = session;
    if (!s) return;
    s.state = 'results';
    var top = S.top5(s.id);
    var rows = top.map(function (r, i) {
      if (!r) return '<div class="rank5-row is-empty"><span class="r5-no">' + (i + 1) + '</span><span class="r5-name">---</span><span></span><span class="r5-score">------</span></div>';
      var mine = entry && r.mine && r.ts === entry.ts;
      return '<div class="rank5-row' + (mine ? ' is-new' : '') + '">' +
        '<span class="r5-no">' + (i + 1) + '</span>' +
        '<span class="r5-name">' + UI.esc(r.initials) + '</span>' +
        '<span style="font-family:var(--tiny);font-size:8px;color:var(--dim)">' + (r.seed ? '오락실' : '나') + '</span>' +
        '<span class="r5-score">' + UI.six(r.score) + '</span></div>';
    }).join('');
    var missions = [];
    var st = S.get();
    (st.daily.missions || []).forEach(function (m) {
      if (S.missionDone(m) && st.daily.claimed.indexOf(m.id) < 0) missions.push(m.label);
    });
    var html = '<div class="ov ov-result">' +
      '<div class="ov-kicker">' + UI.esc(s.meta.title) + '</div>' +
      '<div class="ov-title">' + (rec && rec.isBest && s.finalScore > 0 ? 'NEW RECORD' : 'RESULT') + '</div>' +
      '<div class="ov-big">' + UI.six(s.finalScore) + '</div>' +
      '<p class="ov-note">내 최고 ' + UI.six(st.best[s.id] || 0) + ' · 이어하기 ' + (s.continues ? s.continues + '회' : '없음') +
      ' · 티켓 +' + (rec ? rec.tickets : 0) + '</p>' +
      '<div class="rank5"><div class="rank5-row rank5-head">' +
      '<span>#</span><span>이니셜</span><span></span><span style="text-align:right">SCORE</span></div>' +
      rows + '</div>' +
      (missions.length ? '<p class="ov-note">미션 달성: ' + UI.esc(missions.join(', ')) + '</p>' : '') +
      '<div class="ov-btns">' +
      '<button type="button" class="btn btn-primary" data-act="again">다시 하기 (동전 1)</button>' +
      '<button type="button" class="btn btn-ghost" data-act="exit">로비로</button>' +
      '</div></div>';
    overlay(html, { bg: 'rgba(4,6,5,.9)' });
    bindAct('again', again);
    bindAct('exit', leave);
    if (rec && rec.level && rec.level.leveled) {
      var lvNow = S.levelInfo();
      setTimeout(function () {
        UI.toast('오락실이 <b>' + UI.esc(lvNow.name) + '</b>(으)로 올라갔습니다', 'good');
        UI.renderHud(); UI.renderBanner();
      }, 500);
    }
  }

  function again() {
    var s = session;
    if (!s) return;
    if (!S.spendCoins(1)) {
      UI.toast('동전이 없어요. 출석으로 받으세요', 'bad');
      Audio.play('deny');
      UI.openChanger();
      return;
    }
    Audio.play('insert');
    UI.renderHud();
    s.carry = 0; s.continues = 0; s.finalScore = 0; s.override = null; s.rankEntry = null;
    s.seed = (s.seed * 1103515245 + 12345) & 0x7fffffff;
    s.state = 'play'; s.paused = false; s.demo = false;
    s.instance.start(s.seed);
    hideOverlay();
    paintScore();
    Input.reset();
  }

  /* ── 일시정지 ─────────────────────────────────────────── */
  function pauseGame(silent) {
    var s = session;
    if (!s || s.state !== 'play') return;
    s.state = 'pause';
    s.paused = true;
    if (silent) return;
    overlay('<div class="ov"><div class="ov-title">PAUSED</div>' +
      '<p class="ov-tag">잠시 멈췄습니다. 타이머도 함께 멈춥니다.</p>' +
      '<div class="ov-btns"><button type="button" class="btn btn-primary" data-act="resume">계속하기 (3-2-1)</button>' +
      '<button type="button" class="btn btn-ghost" data-act="quit">나가기</button></div></div>');
    bindAct('resume', resumeGame);
    bindAct('quit', function () { leave(true); });
  }

  function resumeGame() {
    var s = session;
    if (!s || s.state !== 'pause') return;
    s.state = 'count';
    s.countLeft = 4;
    s.countNext = performance.now() + 400;
    showCount(3);
    Audio.play('tick');
  }

  function showCount(n) {
    overlay('<div class="ov"><div class="ov-count">' + n + '</div>' +
      '<p class="ov-note">곧 시작합니다</p></div>', { bg: 'rgba(4,6,5,.55)' });
  }

  /* ── 오버레이 도우미 ─────────────────────────────────── */
  function overlay(html, opt) {
    var o = document.getElementById('game-overlay');
    if (!o) return;
    o.hidden = false;
    o.style.background = (opt && opt.bg) || '';
    o.innerHTML = html;
  }
  function hideOverlay() {
    var o = document.getElementById('game-overlay');
    if (o) { o.hidden = true; o.innerHTML = ''; o.style.background = ''; }
  }
  function bindAct(act, fn) {
    var o = document.getElementById('game-overlay');
    if (!o) return;
    var b = o.querySelector('[data-act="' + act + '"]');
    if (b) b.addEventListener('click', fn);
  }

  /* ── 나가기 ───────────────────────────────────────────── */
  function leave(force) {
    var s = session;
    if (!s) { UI.show('lobby'); return; }
    if (!force && (s.state === 'play' || s.state === 'count' || s.state === 'pause')) {
      var wasState = s.state;
      s.state = 'pause'; s.paused = true;
      overlay('<div class="ov"><div class="ov-kicker">잠깐</div><div class="ov-title">그만할까요?</div>' +
        '<p class="ov-tag">지금 나가면 이 판은 여기서 기록됩니다.</p>' +
        '<div class="ov-btns"><button type="button" class="btn btn-primary" data-act="stay">계속하기</button>' +
        '<button type="button" class="btn" data-act="quit">나가기</button></div></div>');
      bindAct('stay', function () {
        s.state = wasState === 'count' ? 'play' : wasState;
        s.paused = wasState === 'count';
        if (wasState === 'count') resumeGame(); else { s.paused = false; hideOverlay(); Input.reset(); }
      });
      bindAct('quit', function () { s.override = currentScore(); finishRun(); setTimeout(function () { teardown(); }, 20); });
      return;
    }
    if (!force && (s.state === 'continue')) { s.contEndAt = performance.now() + 1; return; }
    if (!force && (s.state === 'insert' || s.state === 'ready')) { teardown(); return; }
    if (!force && (s.state === 'initials' || s.state === 'results')) { teardown(); return; }
    teardown();
  }

  function currentScore() {
    var s = session;
    if (!s) return 0;
    var dbg = s.instance ? s.instance.getDebugState() : { score: 0 };
    return s.carry + (dbg.score || 0);
  }

  function teardown(silent) {
    Input.unbind();
    bound = false;
    if (session && session.instance && session.instance.destroy) {
      try { session.instance.destroy(); } catch (e) { }
    }
    session = null;
    hideOverlay();
    Audio.setTrack('lobby');
    UI.show('lobby');
    UI.refreshAll();
    if (!silent) UI.renderLobby();
  }

  /* ── 입력 ─────────────────────────────────────────────── */
  function onControl(k, down) {
    Input.button(k, down);
    var s = session;
    if (!s) return;
    if (k === 'c' && down) {
      if (s.state === 'play') {
        if (s.id === 'action') {
          clearTimeout(s.cHold);
          s.cHold = setTimeout(function () { if (session && session.state === 'play') pauseGame(); }, 460);
        } else if (s.id === 'puzzle') {
          /* 퍼즐: 짧게 누르면 즉시 내리기, 길게 누르면 일시정지 */
          clearTimeout(s.cHold);
          s.cHold = setTimeout(function () { if (session && session.state === 'play') pauseGame(); }, 520);
        } else {
          pauseGame();
        }
      }
    }
    if (k === 'c' && !down && s.cHold) { clearTimeout(s.cHold); s.cHold = null; }
  }

  function bindInputs() {
    window.addEventListener('keydown', function (e) {
      var s = session;
      if (e.code === 'Enter' || e.code === 'Space') {
        if (s && (s.state === 'insert' || s.state === 'ready')) { e.preventDefault(); if (s.state === 'insert') insertCoin(); else pressStart(); return; }
        if (s && s.state === 'results') { e.preventDefault(); again(); return; }
        if (s && s.state === 'gameover') { e.preventDefault(); return; }
      }
      if (e.code === 'Escape' && s) {
        if (s.state === 'play') { pauseGame(); e.preventDefault(); return; }
      }
      if (Input.key(e.code, true)) {
        if (e.code === 'KeyC' && session && session.state === 'play') onControl('c', true);
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', function (e) {
      if (Input.key(e.code, false)) {
        if (e.code === 'KeyC' && session) onControl('c', false);
        e.preventDefault();
      }
    });
    window.addEventListener('blur', function () { Input.reset(); if (session && session.state === 'play') pauseGame(); });

    var pad = document.getElementById('abtns');
    pad.addEventListener('pointerdown', function (e) {
      var b = e.target.closest('.abtn'); if (!b) return;
      e.preventDefault();
      onControl(b.getAttribute('data-k'), true);
      b.classList.add('is-down');
      try { b.setPointerCapture(e.pointerId); } catch (err) { }
    });
    function rel(e) {
      var b = e.target.closest('.abtn'); if (!b) return;
      var k = b.getAttribute('data-k');
      Input.button(k, false); b.classList.remove('is-down');
      if (k === 'c' && session && session.cHold) { clearTimeout(session.cHold); session.cHold = null; }
    }
    pad.addEventListener('pointerup', rel);
    pad.addEventListener('pointercancel', rel);

    var dpad = document.getElementById('dpad');
    dpad.addEventListener('pointerdown', function (e) {
      var b = e.target.closest('.pad-btn'); if (!b) return;
      e.preventDefault();
      Input.button(b.getAttribute('data-k'), true);
      b.classList.add('is-down');
      try { b.setPointerCapture(e.pointerId); } catch (err) { }
    });
    function drel(e) {
      var b = e.target.closest('.pad-btn'); if (!b) return;
      Input.button(b.getAttribute('data-k'), false); b.classList.remove('is-down');
    }
    dpad.addEventListener('pointerup', drel);
    dpad.addEventListener('pointercancel', drel);
  }

  function bindGameButtons() {
    document.getElementById('btn-exit').addEventListener('click', function () { leave(); });
    document.getElementById('btn-game-menu').addEventListener('click', function () {
      var s = session;
      if (!s) return;
      if (s.state === 'play') pauseGame();
      var g = s.meta;
      UI.openSheet('<div class="sticker"><h4>조작</h4><p>' + UI.esc(g.how) + '</p>' +
        '<h4 style="margin-top:6px">비밀 기술</h4><ul>' + (g.secrets || []).map(function (x) { return '<li>' + UI.esc(x) + '</li>'; }).join('') + '</ul></div>' +
        '<div class="set-list">' +
        '<div class="set-row"><div class="set-label">주사선 강도<small>게임 화면 필터</small></div>' +
        '<div class="range-row"><input type="range" id="game-scan" min="0" max="1" step="0.05" value="' + (S.get().settings.scanlines == null ? .55 : S.get().settings.scanlines) + '"><output id="game-scan-out">' + Math.round((S.get().settings.scanlines == null ? .55 : S.get().settings.scanlines) * 100) + '%</output></div></div>' +
        '<div class="set-row"><div class="set-label">화면 비율</div><div class="seg" id="game-ratio"><button data-v="3:4" class="' + (S.get().settings.ratio === '3:4' ? 'is-on' : '') + '">3:4</button><button data-v="4:3" class="' + (S.get().settings.ratio === '4:3' ? 'is-on' : '') + '">4:3</button><button data-v="fill" class="' + (S.get().settings.ratio === 'fill' ? 'is-on' : '') + '">꽉</button></div></div>' +
        (s.id === 'shooting' ? '<div class="set-row"><div class="set-label">조작</div><div class="seg" id="game-ctl"><button data-v="drag" class="' + (S.get().settings.shootControl !== 'dpad' ? 'is-on' : '') + '">드래그</button><button data-v="dpad" class="' + (S.get().settings.shootControl === 'dpad' ? 'is-on' : '') + '">십자키</button></div></div>' +
          '<div class="set-row"><div class="set-label">감도</div><div class="seg" id="game-sens"><button data-v="0.8" class="' + (S.get().settings.sensitivity === 0.8 ? 'is-on' : '') + '">느림</button><button data-v="1" class="' + (S.get().settings.sensitivity === 1 ? 'is-on' : '') + '">보통</button><button data-v="1.3" class="' + (S.get().settings.sensitivity === 1.3 ? 'is-on' : '') + '">빠름</button></div></div>' : '') +
        '</div>' +
        '<div class="cd-btns"><button type="button" class="btn btn-ghost" data-sheet-close>닫기</button></div>', g.title + ' 설정');
      var r = document.getElementById('game-scan');
      r.addEventListener('input', function () {
        S.get().settings.scanlines = parseFloat(this.value); S.saveSoon();
        document.getElementById('app').style.setProperty('--scan', this.value);
        document.getElementById('game-scan-out').value = Math.round(this.value * 100) + '%';
      });
      document.querySelectorAll('#game-ratio button').forEach(function (b) {
        b.addEventListener('click', function () {
          S.get().settings.ratio = b.getAttribute('data-v'); S.saveSoon(); UI.applyLook();
          document.querySelectorAll('#game-ratio button').forEach(function (x) { x.classList.toggle('is-on', x === b); });
        });
      });
      var ctl = document.getElementById('game-ctl');
      if (ctl) ctl.querySelectorAll('button').forEach(function (b) {
        b.addEventListener('click', function () {
          S.get().settings.shootControl = b.getAttribute('data-v'); S.saveSoon();
          document.getElementById('dpad').hidden = S.get().settings.shootControl !== 'dpad';
          Input.setProfile({ mode: S.get().settings.shootControl === 'dpad' ? 'dpad' : 'drag', sens: S.get().settings.sensitivity || 1 });
          ctl.querySelectorAll('button').forEach(function (x) { x.classList.toggle('is-on', x === b); });
        });
      });
      var sens = document.getElementById('game-sens');
      if (sens) sens.querySelectorAll('button').forEach(function (b) {
        b.addEventListener('click', function () {
          S.get().settings.sensitivity = parseFloat(b.getAttribute('data-v')); S.saveSoon();
          Input.setProfile({ mode: Input.mode(), sens: S.get().settings.sensitivity });
          sens.querySelectorAll('button').forEach(function (x) { x.classList.toggle('is-on', x === b); });
        });
      });
    });
  }

  /* ── 자동 정지 ─────────────────────────────────────────── */
  function bindAutoPause() {
    document.addEventListener('visibilitychange', function () {
      var s = session;
      if (document.hidden) {
        if (Audio && Audio.suspend) Audio.suspend();
        if (!s) return;
        s.realHiddenAt = performance.now();
        if (s.state === 'play') pauseGame();
      } else {
        if (Audio && Audio.resume && audioReady) Audio.resume();
        if (!s) return;
        var away = s.realHiddenAt ? performance.now() - s.realHiddenAt : 0;
        /* CONTIUNE 9초 타이머는 앱을 비운 시간만큼 늘려 준다 */
        if (s.state === 'continue' && away) s.contEndAt += away;
        s.realHiddenAt = 0;
      }
    });
    document.addEventListener('pagehide', function () {
      S.save();
      if (Audio && Audio.suspend) Audio.suspend();
    });
    document.addEventListener('pageshow', function () {
      if (Audio && Audio.resume && audioReady) Audio.resume();
    });
    function onRotate() {
      var s = session;
      if (s && s.state === 'play') pauseGame();
      UI.applyLook();
      fitPlayArea();
    }
    w.addEventListener('orientationchange', function () { setTimeout(onRotate, 220); });
    w.addEventListener('resize', function () { clearTimeout(w.__rot); w.__rot = setTimeout(onRotate, 260); });
  }

  /* ── 부팅 ─────────────────────────────────────────────── */
  function boot() {
    loadGames().then(function () {
      UI.init();
      /* 첫 진입 인트로 — 탭 한 번으로 즉시 로비 */
      UI.intro(function () { UI.bannerIntro(); });
      bindInputs();
      bindGameButtons();
      bindAutoPause();
      Audio.setHours(UI.hoursNow().id);
      updateCrtClass();

      document.addEventListener('pointerdown', function once() {
        if (!audioReady) {
          audioReady = true; Audio.init();
          Audio.setEnabled(S.get().settings.bgm);
          Audio.setEra(S.get().settings.theme);
          Audio.setHours(UI.hoursNow().id);
          if (Audio.setBgm) Audio.setBgm(S.get().settings.bgmTrack || 'auto');
          Audio.setTrack('lobby');
        }
        document.removeEventListener('pointerdown', once);
      }, { once: true });

      /* 동전 자동 충전 + 헤더 갱신 */
      setInterval(function () {
        var n = S.checkRecharge();
        if (n > 0) { UI.renderHud(); UI.notifyCoins(n); }
      }, 15000);

      /* 오프라인 캐시 (웹에서만 · Capacitor 웹뷰에서는 등록하지 않는다) */
      try {
        if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
          navigator.serviceWorker.register('sw.js').catch(function () { });
        }
      } catch (e) { }

      w.addEventListener('beforeunload', function () { S.save(); });
      requestAnimationFrame(loop);
      setTimeout(function () { UI.renderAll(); }, 40);
    });
  }

  function updateCrtClass() {
    var app = document.getElementById('app');
    app.setAttribute('data-crt', S.get().settings.crt ? 'on' : 'off');
  }

  /* ── 외부 API (테스트·디버그) ─────────────────────────── */
  var API = {
    open: open,
    leave: leave,
    insertCoin: insertCoin,
    pressStart: pressStart,
    showScreen: function (n) { UI.show(n); },
    _state: function () {
      if (!session) return null;
      var dbg = session.instance ? session.instance.getDebugState() : null;
      return {
        id: session.id, state: session.state, paused: session.paused,
        score: currentScore(), coins: S.get().coins, continues: session.continues,
        demoT: session.demoT, contLeft: Math.max(0, Math.ceil((session.contEndAt - performance.now()) / 1000)),
        rankPos: session.rankPos || 0, initials: session.initials.join(''),
        debug: dbg
      };
    },
    _forceOver: function (score) {
      if (!session) return false;
      if (score != null) session.override = score;
      session.demo = false;
      if (session.state !== 'play') { session.state = 'play'; session.paused = false; }
      handleGameOver();
      return true;
    },
    _tap: function () { if (session && session.state === 'continue') session.contEndAt -= 350; },
    _instance: function () { return session ? session.instance : null; },
    _pickInitials: function (s3) {
      if (!session) return false;
      (s3 || 'ACE').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3).split('').forEach(function (c, i) { session.initials[i] = c || 'A'; });
      return true;
    },
    _confirmInitials: confirmInitials,
    _again: again,
    _pause: pauseGame,
    _resume: resumeGame,
    fit: fitPlayArea
  };

  w.ArcadeCore = API;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);
