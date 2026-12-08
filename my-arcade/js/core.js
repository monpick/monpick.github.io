/* MY ARCADE — core
   게임 로더, 세션 진행(동전/컨티뉴/기록), 입력, 화면 루프. */
(function (w) {
  'use strict';

  var D = w.ARCADE_DATA, S = w.ArcadeStore, UI = w.ArcadeUI, Audio = w.ArcadeAudio, Art = w.ArcadeArt;
  var FILES = ['shooting', 'action', 'puzzle', 'fighting', 'racing', 'classic'];
  var session = null;
  var input = { left: false, right: false, up: false, down: false, a: false, b: false, c: false };
  var held = { left: false, right: false, up: false, down: false, a: false, b: false, c: false };
  var releaseTimers = {};
  var keys = {};
  var lastTs = 0;
  var audioReady = false;
  var pending = 0;

  /* ── 로더 ─────────────────────────────────────────────── */
  function loadGames() {
    return Promise.all(FILES.map(function (name) {
      return new Promise(function (resolve) {
        function inject() {
          var s = document.createElement('script');
          s.src = 'js/games/' + name + '.js';
          s.async = false;
          s.onload = resolve; s.onerror = resolve;
          document.head.appendChild(s);
        }
        // 아직 없는 기계는 404를 콘솔에 남기지 않도록 먼저 확인한다
        if (w.fetch) {
          fetch('js/games/' + name + '.js', { method: 'HEAD', cache: 'no-store' })
            .then(function (r) { if (r.status === 404) resolve(); else inject(); })
            .catch(inject);
        } else inject();
      });
    }));
  }

  function gameModule(id) { return D.findGame(id); }

  /* ── 설정 반영 ─────────────────────────────────────────── */
  function applySettings() {
    var st = S.get(), s = st.settings;
    var app = document.getElementById('app');
    app.setAttribute('data-era', s.theme);
    app.setAttribute('data-crt', s.crt ? 'on' : 'off');
    Audio.setEnabled(!!s.bgm);
    UI.applyRatio();
    applyPad();
  }

  function applyPad() {
    var s = S.get().settings;
    var dpad = document.getElementById('dpad'), btns = document.getElementById('abtns');
    if (dpad) {
      dpad.style.setProperty('--dx', (s.pad.x || 0) + 'px');
      dpad.style.setProperty('--dy', (s.pad.y || 0) + 'px');
      dpad.style.setProperty('--s', s.pad.s || 1);
    }
    if (btns) {
      btns.style.setProperty('--dx', (s.btns.x || 0) + 'px');
      btns.style.setProperty('--dy', (s.btns.y || 0) + 'px');
      btns.style.setProperty('--s', s.btns.s || 1);
    }
  }

  /* ── 메인 루프 ─────────────────────────────────────────── */
  function loop(ts) {
    var dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0;
    lastTs = ts;
    UI.tick(ts);
    if (session) {
      if (session.state === 'demo') demoStep(dt);
      else if (session.state === 'play') {
        if (session.paused) {
          if (session.instance) session.instance.render(session.ctx);
        } else {
          if (session.instance) {
            session.instance.update(dt);
            session.instance.render(session.ctx);
            updateScoreHud();
          }
        }
      } else if (session.state === 'continue' && session.adPause) {
        if (session.instance) session.instance.render(session.ctx);
      } else if (session.state === 'continue') {
        session.continueLeft -= dt;
        var n = Math.ceil(Math.max(0, session.continueLeft));
        if (n !== session.lastCount) {
          session.lastCount = n;
          var cEl = document.getElementById('ov-count');
          if (cEl) cEl.textContent = n > 0 ? n : '0';
          if (n > 0) Audio.play('tick');
        }
        if (session.continueLeft <= 0) finishRun();
        if (session.instance) session.instance.render(session.ctx);
      } else if (session.state === 'insert') {
        drawAttract(ts / 1000);
      } else if (session.instance) {
        session.instance.render(session.ctx);
      }
    }
    requestAnimationFrame(loop);
  }

  var attractT = 0;
  function drawAttract(t) {
    if (!session || !session.ctx) return;
    var ctx = session.ctx;
    ctx.save();
    ctx.fillStyle = '#050d0b'; ctx.fillRect(0, 0, 360, 480);
    Art.preview(ctx, session.genre, t, 0);
    ctx.restore();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, 380, 360, 100);
    ctx.fillStyle = 'rgba(240,220,170,0.55)';
    ctx.font = '11px "GalmuriMono11", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('CREDIT 0', 180, 440);
  }

  /* ── 입력 ─────────────────────────────────────────────── */
  function press(k) {
    held[k] = true; input[k] = true;
    if (releaseTimers[k]) { clearTimeout(releaseTimers[k]); releaseTimers[k] = null; }
  }
  // 짧은 탭도 최소 한 프레임은 엔진에 닿도록 45ms 늦게 뗀다
  function releaseKey(k) {
    held[k] = false;
    if (releaseTimers[k]) clearTimeout(releaseTimers[k]);
    releaseTimers[k] = setTimeout(function () {
      releaseTimers[k] = null;
      if (!held[k]) input[k] = false;
    }, 45);
  }

  function setKey(code, down) {
    var map = {
      ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
      ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
      KeyZ: 'a', KeyJ: 'a', Space: 'a',
      KeyX: 'b', KeyK: 'b',
      KeyC: 'c', KeyL: 'c'
    };
    var k = map[code];
    if (!k) return false;
    if (keys[code] === down) return true;
    keys[code] = down;
    if (down) press(k); else releaseKey(k);
    return true;
  }

  function bindInput() {
    window.addEventListener('keydown', function (e) {
      if (e.code === 'Enter') {
        if (session && session.state === 'insert') { e.preventDefault(); insertCoin(); return; }
        if (session && session.state === 'results') { e.preventDefault(); again(); return; }
      }
      if (setKey(e.code, true)) e.preventDefault();
    });
    window.addEventListener('keyup', function (e) { if (setKey(e.code, false)) e.preventDefault(); });
    window.addEventListener('blur', function () {
      Object.keys(input).forEach(function (k) { held[k] = false; input[k] = false; if (releaseTimers[k]) { clearTimeout(releaseTimers[k]); releaseTimers[k] = null; } });
      keys = {};
    });

    var zone = document.getElementById('pad-zone');
    if (!zone) return;
    var active = {};
    zone.addEventListener('pointerdown', function (e) {
      var b = e.target.closest('.pad-btn, .abtn');
      if (!b || zone.classList.contains('is-edit')) return;
      e.preventDefault();
      var k = b.getAttribute('data-k');
      if (!k) return;
      active[e.pointerId] = b;
      press(k); b.classList.add('is-down');
      try { b.setPointerCapture(e.pointerId); } catch (err) { }
    });
    function release(e) {
      var b = active[e.pointerId];
      if (!b) return;
      var k = b.getAttribute('data-k');
      releaseKey(k); b.classList.remove('is-down');
      delete active[e.pointerId];
    }
    zone.addEventListener('pointerup', release);
    zone.addEventListener('pointercancel', release);
    zone.addEventListener('pointerleave', function (e) {
      if (active[e.pointerId] && e.pointerType === 'mouse') release(e);
    });
    zone.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  function setInputButtonsEnabled(on) {
    document.querySelectorAll('.pad-btn, .abtn').forEach(function (b) {
      b.style.opacity = on ? '' : '.4';
    });
  }

  /* ── 브리지 ─────────────────────────────────────────────── */
  function makeBridge() {
    return {
      addScore: function (n) { if (session) session.pendingScore += (n || 0); },
      onGameOver: function (finalScore) {
        if (!session) return;
        if (session.state === 'demo') { session.demoOver = true; return; }
        if (session.state !== 'play') return;
        handleGameOver(finalScore);
      },
      playSfx: function (name) {
        if (S.get().settings.sfx) Audio.play(name);
      },
      vibrate: function (ms) {
        if (!S.get().settings.vibrate) return;
        if (navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) { } }
      },
      getInput: function () {
        if (session && session.state === 'demo') return session.demoInput;
        return input;
      }
    };
  }

  /* ── 게임 화면 준비 ───────────────────────────────────── */
  function prepare(id, mode) {
    var g = UI.gameMeta(id);
    if (!g.mod) { UI.toast('아직 정비 중인 기계입니다'); return null; }
    var canvas = document.getElementById('game-canvas');
    if (canvas.width !== 360) { canvas.width = 360; canvas.height = 480; }
    session = {
      id: id, game: g.mod, genre: g.genre, mode: mode, canvas: canvas,
      ctx: canvas.getContext('2d'), instance: null, bridge: null,
      state: 'insert', paused: false, coinUsed: 0, continues: 0,
      pendingScore: 0, carry: 0, finalScore: 0, finalized: false, rankSaved: false,
      continueLeft: 0, lastCount: 0, demoInput: { left: false, right: false, up: false, down: false, a: false, b: false, c: false },
      demoT: 0, demoOver: false, demoIndex: 0, legend: false, rec: null, seed: (Date.now() % 1e9) | 0
    };
    document.getElementById('game-name').textContent = g.title;
    document.getElementById('game-sub').textContent = g.genre;
    document.getElementById('frame-title').textContent = g.title;
    var top = S.worldTop(id);
    var best = Math.max(S.get().best[id] || 0, top ? top.score : 0);
    document.getElementById('frame-high').textContent = 'HI ' + String(best).padStart(6, '0');
    document.getElementById('cab-frame').style.setProperty('--acc', g.accent);
    document.getElementById('game-score').textContent = '0';
    UI.show('game');
    UI.applyRatio();
    applyPad();
    setInputButtonsEnabled(mode === 'play');
    if (mode === 'demo') startDemo(); else showInsert();
    return session;
  }

  function showInsert() {
    if (!session) return;
    session.state = 'insert';
    var st = S.get();
    var html = '<div class="ov-inner">' +
      '<div class="ov-kicker">1P · ' + UI.esc(session.genre) + '</div>' +
      '<div class="ov-title">' + UI.esc(session.game.title) + '</div>' +
      '<p class="ov-sub">' + UI.esc(session.game.tagline || '') + '</p>' +
      '<div class="ov-insert">INSERT COIN</div>' +
      '<p class="ov-note">동전 ' + st.coins + '개 · 한 판에 1개</p>' +
      '<div class="ov-btns">' +
      '<button type="button" class="btn btn-primary" data-act="insert"' + (st.coins < 1 ? ' disabled' : '') + '>동전 1개 넣고 시작</button>' +
      (st.coins < 1 ? '<button type="button" class="btn" data-act="ad">광고 보고 동전 3개</button>' : '') +
      '<button type="button" class="btn btn-ghost" data-act="exit">나가기</button>' +
      '</div></div>';
    overlay(html, 'insert');
    bindAct('insert', insertCoin);
    bindAct('ad', function () {
      w.ArcadeAds.showRewarded('coins').then(function (ok) {
        if (ok) { S.addCoins(3); UI.renderHud(); showInsert(); Audio.play('coin'); }
      });
    });
    bindAct('exit', leave);
  }

  function insertCoin() {
    if (!session) return;
    if (session.state !== 'insert' && session.state !== 'results' && session.state !== 'continue') return;
    if (!S.spendCoins(1)) {
      UI.toast('동전이 없어요. 교환기에서 받으세요', 'bad');
      return;
    }
    Audio.init(); Audio.play('coin');
    UI.renderHud();
    if (session.state === 'continue') { doContinue(); return; }
    startPlay();
  }

  function startPlay() {
    if (!session) return;
    session.state = 'play'; session.paused = false;
    session.coinUsed += 1;
    session.finalized = false; session.rankSaved = false;
    session.continues = 0; session.carry = 0; session.finalScore = 0;
    session.pendingScore = 0;
    if (!session.instance) session.instance = session.game.create(session.canvas, session.bridge || (session.bridge = makeBridge()));
    session.instance.start(session.seed + session.coinUsed * 7919);
    session.instance.render(session.ctx);
    hideOverlay();
    Audio.setTrack('game');
    updateScoreHud();
    setInputButtonsEnabled(true);
    Object.keys(input).forEach(function (k) { input[k] = false; });
  }

  function startDemo() {
    if (!session) return;
    session.state = 'demo'; session.paused = false;
    if (!session.instance) session.instance = session.game.create(session.canvas, session.bridge || (session.bridge = makeBridge()));
    session.instance.start(4242);
    session.demoT = 0; session.demoOver = false; session.demoIndex = 0;
    hideOverlay();
    var bar = document.createElement('div');
    bar.className = 'ov-demo';
    bar.id = 'demo-bar';
    bar.innerHTML = '<span>고수 플레이 · 구경 중</span><button type="button" class="deck-btn" id="demo-stop">그만 보기</button>';
    document.getElementById('bezel').appendChild(bar);
    document.getElementById('demo-stop').addEventListener('click', leave);
    Audio.setTrack('game');
    updateScoreHud();
    setInputButtonsEnabled(false);
  }

  function demoStep(dt) {
    if (!session || !session.instance) return;
    session.demoT += dt;
    var frames = session.game.demoFrames || [];
    if (!frames.length) { session.instance.update(dt); session.instance.render(session.ctx); return; }
    var last = frames[frames.length - 1];
    if (session.demoT > last.t + 4) {
      session.demoT = 0; session.instance.start(4242 + (session.demoIndex += 1));
    }
    var f = frames[0].input;
    for (var i = 0; i < frames.length; i++) { if (frames[i].t <= session.demoT) f = frames[i].input; else break; }
    session.demoInput = f;
    if (session.demoOver) {
      session.demoOver = false; session.demoT = 0;
      session.instance.start(4242 + (++session.demoIndex));
    }
    if (!session.paused) session.instance.update(dt);
    session.instance.render(session.ctx);
    updateScoreHud();
  }

  /* ── 게임오버 / 컨티뉴 ─────────────────────────────────── */
  function handleGameOver(raw) {
    if (!session) return;
    var dbg = session.instance ? session.instance.getDebugState() : { score: raw };
    var total = session.carry + (dbg.score || raw || 0);
    session.finalScore = total;
    session.state = 'continue';
    session.continueLeft = 9.0;
    session.lastCount = 9;
    session.pendingScore = 0;
    var st = S.get();
    var html = '<div class="ov-inner">' +
      '<div class="ov-kicker">GAME OVER</div>' +
      '<div class="ov-title">CONTINUE?</div>' +
      '<div class="ov-count" id="ov-count">9</div>' +
      '<p class="ov-sub">점수는 그대로 이어집니다.<br>동전 1개, 또는 광고 한 번.</p>' +
      '<div class="ov-btns">' +
      '<button type="button" class="btn btn-primary" data-act="cont"' + (st.coins < 1 ? ' disabled' : '') + '>동전 1개 넣고 계속</button>' +
      (st.coins < 1 ? '<button type="button" class="btn" data-act="adcont">광고 보고 계속</button>' : '') +
      '<button type="button" class="btn btn-ghost" data-act="stop">여기서 끝내기</button>' +
      '</div></div>';
    overlay(html);
    bindAct('cont', function () {
      if (!S.spendCoins(1)) { UI.toast('동전이 없어요', 'bad'); return; }
      Audio.init(); Audio.play('coin'); UI.renderHud();
      doContinue();
    });
    bindAct('adcont', function () {
      session.adPause = true;
      w.ArcadeAds.showRewarded('continue').then(function (ok) {
        session.adPause = false;
        if (ok) doContinue(); else { session.continueLeft = Math.max(session.continueLeft, 5); }
      });
    });
    bindAct('stop', finishRun);
    Audio.play('gameover');
    updateScoreHud();
  }

  function doContinue() {
    if (!session) return;
    session.continues += 1;
    session.state = 'play'; session.paused = false;
    if (session.instance && session.instance.continueGame) {
      session.instance.continueGame();
    } else {
      session.carry = session.finalScore || 0;
      session.instance.start((session.seed + session.continues * 104729) | 0);
    }
    hideOverlay();
    Audio.setTrack('game');
    Audio.play('continue');
    updateScoreHud();
  }

  function finishRun() {
    if (!session || session.finalized) return;
    session.finalized = true;
    var dbg = session.instance ? session.instance.getDebugState() : { score: 0 };
    var score = session.carry + (dbg.score || 0);
    if (!score && session.finalScore) score = session.finalScore;
    session.finalScore = score;
    var info = session.instance && session.instance.getRunInfo ? session.instance.getRunInfo() : {};
    var rec = S.recordRun({
      game: session.id, score: score, continues: session.continues,
      maxCombo: info.maxCombo || 0, bossKills: info.bossKills || 0, stage: info.stage || 1
    });
    session.rec = rec;
    session.state = 'results';
    var st = S.get();
    overlay(resultsHtml(score, rec, st));
    bindAct('again', function () { saveRank(); again(); });
    bindAct('exit', function () { saveRank(); leave(); });
    var ini = document.getElementById('res-initials');
    if (ini) {
      ini.addEventListener('input', function () { this.value = this.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3); });
      ini.addEventListener('change', function () { if (this.value) S.setInitials(this.value); });
    }
    if (rec.level && rec.level.leveled) {
      Audio.play('levelup');
      var lvNow = S.levelInfo();
      setTimeout(function () {
        UI.toast('오락실이 <b>' + UI.esc(lvNow.name) + '</b>(으)로 올라갔습니다', 'good');
        if (rec.level.unlocked && rec.level.unlocked.length) {
          UI.toast('새 장식 ' + rec.level.unlocked.length + '종이 상점에 들어왔습니다', 'good');
        }
      }, 400);
    }
  }

  function resultsHtml(score, rec, st) {
    var best = st.best[session.id] || 0;
    var missions = [];
    (st.daily.missions || []).forEach(function (m) {
      if (S.missionDone(m) && st.daily.claimed.indexOf(m.id) < 0) missions.push(m.label);
    });
    return '<div class="ov-inner">' +
      '<div class="ov-kicker">GAME OVER</div>' +
      '<div class="ov-title">' + (rec.isBest && score > 0 ? 'NEW RECORD' : '기록') + '</div>' +
      '<div class="ov-big">' + UI.num(score) + '</div>' +
      (rec.isBest && score > 0 ? '<p class="ov-sub" style="margin-top:4px">내 최고 기록을 넘었습니다</p>' : '<p class="ov-sub" style="margin-top:4px">내 최고 ' + UI.num(best) + '</p>') +
      '<div class="ov-panel">' +
      '<div><span>티켓</span><b>+' + rec.tickets + '</b></div>' +
      '<div><span>경험</span><b>+' + rec.xp + '</b></div>' +
      '<div><span>이어하기</span><b>' + (session.continues ? session.continues + '회' : '없음') + '</b></div>' +
      '</div>' +
      (missions.length ? '<p class="ov-note">미션 달성: ' + UI.esc(missions.join(', ')) + '</p>' : '') +
      '<label class="ov-initials"><span>이니셜</span><input id="res-initials" maxlength="3" value="' + UI.esc(st.initials) + '" autocomplete="off"></label>' +
      '<div class="ov-btns">' +
      '<button type="button" class="btn btn-primary" data-act="again">한 판 더</button>' +
      '<button type="button" class="btn btn-ghost" data-act="exit">나가기</button>' +
      '</div></div>';
  }

  function saveRank() {
    if (!session || session.rankSaved) return;
    session.rankSaved = true;
    var score = session.finalScore || 0;
    var iniEl = document.getElementById('res-initials');
    if (iniEl && iniEl.value) S.setInitials(iniEl.value);
    if (score <= 0) return;
    var legend = S.legendCheck(session.id, score);
    S.addRank({ initials: S.get().initials, game: session.id, score: score });
    if (legend) {
      session.legend = true;
      Audio.play('clear');
      var t = S.get().legendary[session.id];
      setTimeout(function () { UI.toast('전설의 고수 · <b>' + UI.esc(t.title) + '</b> 해금', 'good'); }, 600);
    }
  }

  function again() {
    if (!session) return;
    saveRank();
    if (S.get().coins < 1) {
      showInsert();
      UI.toast('동전이 없어요. 교환기에서 받거나 광고를 보세요', 'bad');
      return;
    }
    if (!S.spendCoins(1)) { showInsert(); return; }
    Audio.play('coin'); UI.renderHud();
    session.finalized = false; session.rankSaved = false; session.continues = 0;
    session.carry = 0; session.pendingScore = 0; session.finalScore = 0;
    session.seed = (session.seed * 1103515245 + 12345) & 0x7fffffff;
    startPlay();
  }

  function overlay(html, tone) {
    var o = document.getElementById('game-overlay');
    if (!o) return;
    o.hidden = false;
    o.style.background = tone === 'insert' ? 'rgba(4,6,5,.74)' : '';
    o.innerHTML = html;
  }
  function hideOverlay() {
    var o = document.getElementById('game-overlay');
    if (o) { o.hidden = true; o.innerHTML = ''; }
  }
  function bindAct(act, fn) {
    var o = document.getElementById('game-overlay');
    if (!o) return;
    var b = o.querySelector('[data-act="' + act + '"]');
    if (b) b.addEventListener('click', fn);
  }

  function updateScoreHud() {
    if (!session) return;
    var dbg = session.instance ? session.instance.getDebugState() : null;
    var sc = session.carry + (dbg ? dbg.score : 0);
    var e = document.getElementById('game-score');
    if (e) e.textContent = UI.num(sc);
  }

  /* ── 나가기 ───────────────────────────────────────────── */
  function leave() {
    if (!session) { UI.show('lobby'); return; }
    if (session.state === 'continue' && !session.finalized) {
      finishRun(); saveRank(); teardown(); return;
    }
    if (session.state === 'play' && !session.finalized) {
      session.paused = true;
      var html = '<div class="ov-inner"><div class="ov-kicker">잠깐</div><div class="ov-title">그만할까요?</div>' +
        '<p class="ov-sub">지금 나가면 이 판은 여기서 기록됩니다.<br>점수 ' + UI.num(session.carry + (session.instance ? session.instance.getDebugState().score : 0)) + '</p>' +
        '<div class="ov-btns"><button type="button" class="btn btn-primary" data-act="stay">계속하기</button>' +
        '<button type="button" class="btn" data-act="quit">나가기</button></div></div>';
      overlay(html);
      bindAct('stay', function () { session.paused = false; hideOverlay(); });
      bindAct('quit', function () { finishRun(); saveRank(); teardown(); });
      return;
    }
    saveRank();
    teardown();
  }

  function teardown() {
    setInputButtonsEnabled(true);
    if (session && session.instance && session.instance.destroy) {
      try { session.instance.destroy(); } catch (e) { }
    }
    session = null;
    hideOverlay();
    var bar = document.getElementById('demo-bar');
    if (bar) bar.remove();
    Audio.setTrack('lobby');
    UI.show('lobby');
    UI.renderAll();
  }

  /* ── 패드 편집 ─────────────────────────────────────────── */
  function bindPadEditor() {
    var btn = document.getElementById('btn-pad-edit');
    var bar = document.getElementById('pad-edit-bar');
    var zone = document.getElementById('pad-zone');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var on = zone.classList.toggle('is-edit');
      bar.hidden = !on;
      btn.classList.toggle('is-on', on);
      if (on) UI.toast('십자와 버튼을 끌어서 옮기세요');
    });
    document.getElementById('pad-done').addEventListener('click', function () {
      zone.classList.remove('is-edit'); bar.hidden = true; btn.classList.remove('is-on');
      S.saveSoon(); UI.toast('버튼 위치를 저장했어요');
    });
    document.getElementById('pad-reset').addEventListener('click', function () {
      var s = S.get().settings;
      s.pad = { x: 0, y: 0, s: 1 }; s.btns = { x: 0, y: 0, s: 1 };
      S.saveSoon(); applyPad();
      document.getElementById('pad-scale').value = 1;
      document.getElementById('btn-scale').value = 1;
      UI.toast('처음 자리로 돌아갔습니다');
    });
    document.getElementById('pad-scale').addEventListener('input', function () {
      S.get().settings.pad.s = parseFloat(this.value); S.saveSoon(); applyPad();
    });
    document.getElementById('btn-scale').addEventListener('input', function () {
      S.get().settings.btns.s = parseFloat(this.value); S.saveSoon(); applyPad();
    });
    document.getElementById('pad-scale').value = S.get().settings.pad.s || 1;
    document.getElementById('btn-scale').value = S.get().settings.btns.s || 1;

    function drag(el, key) {
      var startX = 0, startY = 0, baseX = 0, baseY = 0, dragging = false;
      el.addEventListener('pointerdown', function (e) {
        if (!zone.classList.contains('is-edit')) return;
        e.preventDefault(); dragging = true;
        startX = e.clientX; startY = e.clientY;
        baseX = S.get().settings[key].x || 0; baseY = S.get().settings[key].y || 0;
        el.setPointerCapture(e.pointerId);
      });
      el.addEventListener('pointermove', function (e) {
        if (!dragging) return;
        var s = S.get().settings[key];
        s.x = Math.round(baseX + (e.clientX - startX));
        s.y = Math.round(baseY + (e.clientY - startY));
        applyPad();
      });
      el.addEventListener('pointerup', function () { dragging = false; S.saveSoon(); });
      el.addEventListener('pointercancel', function () { dragging = false; S.saveSoon(); });
    }
    drag(document.getElementById('dpad'), 'pad');
    drag(document.getElementById('abtns'), 'btns');
  }

  /* ── 화면 버튼 ─────────────────────────────────────────── */
  function bindGameButtons() {
    document.getElementById('btn-exit').addEventListener('click', leave);
    document.getElementById('btn-pause').addEventListener('click', function () {
      if (!session || session.state !== 'play') return;
      session.paused = true;
      overlay('<div class="ov-inner"><div class="ov-title">PAUSED</div><p class="ov-sub">잠시 멈췄습니다.</p>' +
        '<div class="ov-btns"><button type="button" class="btn btn-primary" data-act="resume">계속하기</button>' +
        '<button type="button" class="btn btn-ghost" data-act="quit">나가기</button></div></div>');
      bindAct('resume', function () { session.paused = false; hideOverlay(); });
      bindAct('quit', function () { session.paused = false; leave(); });
    });
    document.getElementById('btn-ratio').addEventListener('click', function () {
      var s = S.get().settings, order = ['3:4', '4:3', 'fill'];
      s.ratio = order[(order.indexOf(s.ratio) + 1) % 3]; S.saveSoon(); UI.applyRatio();
      Audio.play('select');
    });
    document.getElementById('btn-crt').addEventListener('click', function () {
      var s = S.get().settings; s.crt = !s.crt; S.saveSoon();
      document.getElementById('app').setAttribute('data-crt', s.crt ? 'on' : 'off');
      this.textContent = '주사선 ' + (s.crt ? '켬' : '끔');
      Audio.play('select');
    });
    document.getElementById('btn-sticker').addEventListener('click', function () {
      if (!session) return;
      var g = session.game;
      UI.openSheet('<div class="sticker"><h4>조작</h4><p>' + UI.esc(g.sticker.controls) + '</p>' +
        '<h4 style="margin-top:6px">비밀 기술</h4><ul>' + g.sticker.secrets.map(function (s) { return '<li>' + UI.esc(s) + '</li>'; }).join('') + '</ul></div>');
      document.getElementById('sheet-title').textContent = g.title + ' 스티커';
    });
  }

  function updateCrtButton() {
    var b = document.getElementById('btn-crt');
    if (b) b.textContent = '주사선 ' + (S.get().settings.crt ? '켬' : '끔');
  }

  /* ── 외부 API ─────────────────────────────────────────── */
  var API = {
    play: function (id) {
      if (!gameModule(id)) { UI.toast('아직 정비 중인 기계입니다'); return; }
      if (session) teardown();
      prepare(id, 'play');
    },
    demo: function (id) {
      if (!gameModule(id)) { UI.toast('아직 정비 중인 기계입니다'); return; }
      if (session) teardown();
      prepare(id, 'demo');
    },
    leave: leave,
    insertCoin: insertCoin,
    showScreen: function (n) { UI.show(n); },
    refresh: function () { UI.refreshAll(); },
    _state: function () {
      if (!session) return null;
      var dbg = session.instance ? session.instance.getDebugState() : null;
      return {
        id: session.id, state: session.state, paused: session.paused,
        score: session.carry + (dbg ? dbg.score : 0), coins: S.get().coins,
        continues: session.continues, finalized: session.finalized,
        legend: session.legend, paused: session.paused, input: Object.assign({}, input), debug: dbg
      };
    },
    _forceOver: function () {
      if (!session || !session.instance) return false;
      var dbg = session.instance.getDebugState();
      session.paused = true;
      handleGameOver(dbg.score);
      return true;
    },
    _finish: function () { finishRun(); return API._state(); }
  };

  /* ── 부팅 ─────────────────────────────────────────────── */
  function boot() {
    loadGames().then(function () {
      UI.init();
      applySettings();
      updateCrtButton();
      bindInput();
      bindGameButtons();
      bindPadEditor();
      document.addEventListener('pointerdown', function once() {
        if (!audioReady) { audioReady = true; Audio.init(); Audio.setEnabled(S.get().settings.bgm); }
        var current = document.getElementById('app').getAttribute('data-screen');
        Audio.setTrack(current === 'game' ? 'game' : 'lobby');
        document.removeEventListener('pointerdown', once);
      });
      document.addEventListener('visibilitychange', function () {
        if (document.hidden && session && session.state === 'play') {
          session.paused = true;
          overlay('<div class="ov-inner"><div class="ov-title">PAUSED</div><p class="ov-sub">잠시 멈췄습니다.</p>' +
            '<div class="ov-btns"><button type="button" class="btn btn-primary" data-act="resume">계속하기</button></div></div>');
          bindAct('resume', function () { session.paused = false; hideOverlay(); });
        }
      });
      requestAnimationFrame(loop);
      // 첫 화면에 미리 그려 둔다
      setTimeout(function () { UI.renderAll(); }, 60);
    });
  }

  w.ArcadeCore = API;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);
