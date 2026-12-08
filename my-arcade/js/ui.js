/* MY ARCADE — UI
   로비·상점·보관소·랭킹·설정을 그리고, 게임 세션은 core.js가 맡는다. */
(function (w) {
  'use strict';
  var D = w.ARCADE_DATA, S = w.ArcadeStore, Art = w.ArcadeArt;
  var UI = {};
  var el = {};
  var current = 'lobby';
  var selectedDecor = null;
  var decorTab = 'shop';
  var decorFilter = 'all';
  var archiveTab = 'book';
  var rankTab = 'all';
  var rankGame = 'shooting';

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function num(n) { return (n || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function six(n) { return S.six(n); }
  function fmtDate(d) {
    var td = S.todayKey();
    if (d === td) return '오늘';
    var p = String(d || '').split('-');
    if (p.length < 3) return d || '';
    return Number(p[1]) + '월 ' + Number(p[2]) + '일';
  }
  function meta(id) { return D.BY_ID[id] || { id: id, title: id, genre: '', accent: '#e3a93c' }; }
  function luminance(hex) {
    if (!hex || hex[0] !== '#' || hex.length < 7) return 0;
    var n = parseInt(hex.slice(1), 16);
    return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114;
  }
  function activeGames() { return D.ORDER.map(meta).filter(function (g) { return g.state === 'open'; }); }
  function allGames() { return D.ORDER.map(meta); }

  /* ── 영업시간 ─────────────────────────────────────────── */
  function hoursNow() {
    var h = new Date().getHours();
    if (h >= 10 && h < 22) return D.HOURS[0];
    if (h >= 22 || h < 2) return D.HOURS[1];
    return D.HOURS[2];
  }
  function applyHours() {
    var m = hoursNow();
    var app = $('app');
    if (app.getAttribute('data-hours') !== m.id) {
      app.setAttribute('data-hours', m.id);
      if (w.ArcadeAudio) w.ArcadeAudio.setHours(m.id);
    }
    ['hours-badge', 'mini-hours'].forEach(function (id) {
      var e = $(id);
      if (e) { e.textContent = m.label; e.title = m.note; }
    });
  }

  UI.init = function () {
    el.coins = $('hud-coins'); el.tickets = $('hud-tickets');
    el.cabRow = $('cab-row'); el.topBoard = $('top-board');
    el.sheet = $('sheet'); el.modal = $('modal'); el.toasts = $('toasts');

    document.addEventListener('click', function (e) {
      var nav = e.target.closest('[data-nav]');
      if (nav) { e.preventDefault(); UI.show(nav.getAttribute('data-nav')); }
    });
    $('btn-settings').addEventListener('click', UI.openSettings);
    $('btn-sound').addEventListener('click', UI.openSoundBoard);
    $('room-card').addEventListener('click', function () { UI.show('decor'); });
    $('prop-changer').addEventListener('click', UI.openChanger);
    $('prop-prize').addEventListener('click', UI.openPrize);
    $('btn-free-coins').addEventListener('click', UI.claimFreeCoins);
    $('mission-bonus').addEventListener('click', UI.claimBonus);
    $('banner-mini').addEventListener('click', UI.expandBanner);
    $('initials-save').addEventListener('click', function () {
      var v = $('initials-input').value;
      if (S.setInitials(v)) { UI.toast('이니셜을 ' + S.get().initials + '(으)로 저장했어요'); UI.refreshAll(); }
      else UI.toast('영문 세 글자로 넣어 주세요', 'bad');
    });
    $('rank-game').addEventListener('change', function () { rankGame = this.value; UI.renderRank(); });
    $('decor-tabs').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      decorTab = b.getAttribute('data-tab');
      Array.prototype.forEach.call(this.children, function (c) { c.classList.toggle('is-on', c === b); });
      $('decor-filter').style.display = (decorTab === 'skin' || decorTab === 'prize') ? 'none' : '';
      UI.renderDecor();
    });
    $('decor-filter').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      decorFilter = b.getAttribute('data-kind');
      Array.prototype.forEach.call(this.children, function (c) { c.classList.toggle('is-on', c === b); });
      UI.renderDecor();
    });
    $('archive-tabs').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      archiveTab = b.getAttribute('data-tab');
      Array.prototype.forEach.call(this.children, function (c) { c.classList.toggle('is-on', c === b); });
      UI.renderArchive();
    });
    $('rank-tabs').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      rankTab = b.getAttribute('data-tab');
      Array.prototype.forEach.call(this.children, function (c) { c.classList.toggle('is-on', c === b); });
      $('rank-game').style.display = rankTab === 'game' ? '' : 'none';
      UI.renderRank();
    });
    $('btn-clear-room').addEventListener('click', function () {
      var st = S.get();
      if (!Object.keys(st.placed).length) { UI.toast('치울 게 없어요'); return; }
      st.placed = {}; S.saveSoon(); UI.renderDecor(); UI.renderLobby(); UI.toast('방을 비웠어요');
    });
    $('room-full').addEventListener('click', UI.onRoomClick);
    $('rank-game').style.display = 'none';
    UI.makeDust();
    UI.applyLook();
    UI.renderAll();
    setInterval(function () { applyHours(); }, 30000);
  };

  /* ── 첫 진입 인트로 ─────────────────────────────────────
     A: 밤의 오락실 문 → C: 1998 부팅·동전 슬롯.
     아무 곳이나 한 번 탭하면 즉시 로비로 (첫 실행 → 첫 플레이 4탭 이하). */
  UI.intro = function (onDone) {
    var el = $('intro');
    var done = false;
    if (!el) { onDone && onDone(); return; }
    var seen = false;
    try { seen = sessionStorage.getItem('myarcade.intro2') === '1'; } catch (e) { }
    if (seen) { el.hidden = true; onDone && onDone(); return; }
    try { sessionStorage.setItem('myarcade.intro2', '1'); } catch (e) { }

    var door = $('intro-door-img');
    if (door && w.ArcadeAssets) {
      var m = w.ArcadeAssets.manifest.bg.intro_door;
      if (m) door.style.backgroundImage = 'url(' + w.ArcadeAssets.root() + m.file + '?v=20261209d)';
    }
    el.hidden = false;
    el.classList.add('is-door');
    var t1 = setTimeout(function () { el.classList.remove('is-door'); el.classList.add('is-boot'); }, 1500);
    var t2 = setTimeout(function () { finish(); }, 3400);

    function finish() {
      if (done) return;
      done = true;
      clearTimeout(t1); clearTimeout(t2);
      el.hidden = true;
      el.classList.remove('is-door', 'is-boot');
      el.removeEventListener('pointerdown', finish, true);
      el.removeEventListener('keydown', finish, true);
      if (w.ArcadeAudio) { try { w.ArcadeAudio.init(); w.ArcadeAudio.play('insert'); } catch (e) { } }
      onDone && onDone();
    }
    el.addEventListener('pointerdown', finish, true);
    el.addEventListener('keydown', finish, true);
    var skip = $('intro-skip');
    if (skip) skip.addEventListener('click', function (e) { e.stopPropagation(); finish(); });
  };

  /* 첫 진입 3초만 크게, 그 뒤 72px 카드 */
  UI.bannerIntro = function () {
    var b = $('banner'), key = 'myarcade.intro';
    var seen = false;
    try { seen = sessionStorage.getItem(key) === '1'; } catch (e) { }
    if (seen) { b.classList.remove('is-intro'); return; }
    b.classList.add('is-intro');
    try { sessionStorage.setItem(key, '1'); } catch (e) { }
    setTimeout(function () { b.classList.remove('is-intro'); }, 3000);
  };
  UI.expandBanner = function () {
    var b = $('banner');
    b.classList.add('is-intro');
    clearTimeout(UI._bt);
    UI._bt = setTimeout(function () { b.classList.remove('is-intro'); }, 6000);
  };

  UI.makeDust = function () {
    var box = $('dust'); if (!box) return;
    box.innerHTML = '';
    for (var i = 0; i < 14; i++) {
      var d = document.createElement('i');
      d.className = 'dust-dot';
      d.style.left = (Math.random() * 100) + '%';
      d.style.top = (40 + Math.random() * 60) + '%';
      d.style.animationDuration = (10 + Math.random() * 14) + 's';
      d.style.animationDelay = (-Math.random() * 12) + 's';
      d.style.opacity = (0.15 + Math.random() * 0.35);
      box.appendChild(d);
    }
  };

  UI.applyLook = function () {
    var st = S.get(), app = $('app');
    app.setAttribute('data-era', st.settings.theme);
    app.setAttribute('data-crt', st.settings.crt ? 'on' : 'off');
    app.setAttribute('data-level', S.levelInfo().lv);
    app.style.setProperty('--scan', String(st.settings.scanlines == null ? .55 : st.settings.scanlines));
    var area = $('play-area');
    if (area) area.setAttribute('data-ratio', st.settings.ratio || '3:4');
    applyHours();
    if (current === 'game' && w.ArcadeCore && w.ArcadeCore.fit) w.ArcadeCore.fit();
  };

  /* ── 헤더/배너 ─────────────────────────────────────────── */
  UI.renderHud = function () {
    var st = S.get();
    if (el.coins) el.coins.textContent = st.coins;
    if (el.tickets) el.tickets.textContent = st.tickets;
  };

  UI.renderBanner = function () {
    var lv = S.levelInfo(), st = S.get();
    $('lv-name').textContent = lv.name;
    $('lv-badge').textContent = 'Lv.' + lv.lv;
    $('lv-desc').textContent = lv.desc;
    $('xp-fill').style.width = Math.round(lv.progress * 100) + '%';
    $('mini-name').textContent = lv.name;
    $('mini-lv').textContent = 'Lv.' + lv.lv;
    $('stat-plays').textContent = st.plays;
    var bestAll = UI.myBestAll();
    $('stat-best').textContent = bestAll ? six(bestAll) : '---';
    $('stat-streak').textContent = st.stats.streak || 0;
    $('stat-grade').textContent = st.plays >= 100 ? '이 오락실의 주인' : st.plays >= 40 ? '주인과 아는 사이' : st.plays >= 15 ? '오래된 단골' : st.plays >= 5 ? '단골' : '첫 방문';
    $('app').setAttribute('data-level', lv.lv);
    applyHours();
  };

  UI.myBestAll = function () {
    var st = S.get(), best = 0;
    D.ORDER.forEach(function (id) { best = Math.max(best, st.best[id] || 0); });
    return best;
  };

  /* ── 로비 ─────────────────────────────────────────────── */
  UI.renderLobby = function () {
    UI.renderHud(); UI.renderBanner();
    var st = S.get();
    el.cabRow.innerHTML = '';

    allGames().forEach(function (g) {
      var isOpen = g.state === 'open';
      var mine = st.best[g.id] || 0;
      var mrg = g.cab || g.accent;
      var card = document.createElement('button');
      card.type = 'button';
      var rareNow = S.mysteryUnlocked();
      var isRare = g.state === 'rare' && rareNow;
      card.className = 'cab' + (isOpen ? '' : ' is-off') + (luminance(mrg) > 145 ? ' is-light' : '') +
        (isRare ? ' is-rare' : '') + (st.legendary[g.id] ? ' is-legend' : '');
      card.style.setProperty('--acc', g.accent);
      card.style.setProperty('--mrg', mrg);
      card.setAttribute('data-cab', g.id);
      card.setAttribute('data-skin', st.settings.skin || 'skin-stock');
      var lightInk = luminance(mrg) > 150;
      if (lightInk) card.classList.add('is-light-ink');
      card.innerHTML =
        '<span class="cab-stage">' +
        '<canvas class="cab-art" width="240" height="340" data-cabart="' + esc(g.id) + '"' +
        (isOpen ? '' : ' data-off="1"') + ' aria-label="' + esc(g.title) + ' 캐비닛"></canvas>' +
        '<span class="cab-title">' + esc(g.title) + '</span>' +
        '<span class="cab-live">' + (isOpen ? g.players + '명' : 'OFF') + '</span>' +
        (isOpen ? '' : '<span class="cab-off"><b>' + (isRare ? '희귀 기기' : '점검 중') + '</b><span>' +
          esc(isRare ? '해금 완료 · 다음 입고' : (g.unlock ? g.unlock.text : '곧 입고')) + '</span></span>') +
        '</span>' +
        '<div class="cab-meta"><span class="cab-genre">' + esc(g.genre) + ' · ' + esc(g.since) + '</span>' +
        '<span class="cab-best' + (mine ? '' : ' is-empty') + '"><em>BEST</em> ' + (mine ? six(mine) : '---') + '</span></div>';
      card.addEventListener('click', function () { UI.pickCabinet(g.id); });
      el.cabRow.appendChild(card);
    });

    var active = activeGames().length;
    $('hall-count').textContent = '가동 ' + active + '대 · 입고 예정 ' + (D.ORDER.length - active) + '대';
    $('dock-cabs').textContent = '기계 ' + D.ORDER.length + '대';

    /* 이달의 전설 */
    var m = S.monthlyLegend(), mb = $('monthly-body');
    if (mb) {
      mb.innerHTML = m
        ? '<span class="monthly-badge">이달</span><span class="monthly-name">' + esc(m.initials) + '</span>' +
          '<span class="monthly-score">' + six(m.score) + '</span>'
        : '<span class="monthly-sub">이번 달 기록이 아직 없습니다. 첫 기록을 남겨 보세요.</span>';
    }

    /* 기계별 1위 */
    var list = [];
    D.ORDER.forEach(function (id) {
      if (meta(id).state !== 'open') return;
      var top = S.worldTop(id);
      if (top) list.push({ initials: top.initials, game: meta(id).title, score: top.score });
    });
    list.sort(function (a, b) { return b.score - a.score; });
    el.topBoard.innerHTML = list.slice(0, 5).map(function (r, i) {
      return '<li><span class="tb-rank">' + (i + 1) + '</span><span class="tb-name">' + esc(r.initials) + '</span>' +
        '<span class="tb-game">' + esc(r.game) + '</span><span class="tb-score">' + six(r.score) + '</span></li>';
    }).join('');

    var placeCount = Object.keys(st.placed).length;
    $('room-note').textContent = '장식 ' + placeCount + '개 · ' + (placeCount ? '단골이 하나둘 늘었다' : '벽이 비어 있다');
    var changer = $('changer-note');
    if (changer) changer.textContent = st.daily.freeClaim ? '오늘은 받았어요' : '오늘 몫 5개';
    var tip = D.TIPS[Math.floor(Date.now() / 86400000) % D.TIPS.length];
    $('tip-text').textContent = tip;

    var recent = (st.history || []).slice(0, 3);
    var rl = $('recent-list');
    if (rl) {
      rl.innerHTML = recent.length ? recent.map(function (r) {
        return '<li><span class="rl-game">' + esc(meta(r.game).title) + '</span><span class="rl-score">' + six(r.score) + '</span>' +
          '<span class="rl-when">' + esc(fmtDate(r.date)) + '</span></li>';
      }).join('') : '<li class="rl-empty">아직 남긴 기록이 없다.</li>';
    }
    UI.renderRoomMini();

    /* 희귀 기기 첫 등장 알림 */
    var first = S.markRareSeen();
    if (first) setTimeout(function () { UI.toast('희귀 기기 <b>' + esc(first.title) + '</b>이(가) 창고에서 나왔습니다', 'good'); }, 500);
  };

  UI.renderRoomMini = function () {
    var c = $('room-mini'); if (!c) return;
    var st = S.get();
    Art.room(c.getContext('2d'), c.width, c.height, { t: Date.now() / 1000, theme: st.settings.theme, placed: st.placed, skin: st.settings.skin });
  };

  /* ── 미리보기 루프 ─────────────────────────────────────── */
  var lastPreview = 0;
  UI.tick = function (ts) {
    if (ts - lastPreview < 100) return;
    lastPreview = ts;
    var t = ts / 1000;
    if (document.visibilityState !== 'visible') return;
    if (current !== 'game') {
      var cs = document.querySelectorAll('canvas[data-cabart]');
      for (var i = 0; i < cs.length; i++) {
        var cv = cs[i];
        if (!cv.offsetParent) continue;
        var c2 = cv.getContext('2d');
        c2.clearRect(0, 0, cv.width, cv.height);
        Art.cabinet(c2, cv.getAttribute('data-cabart'), {
          t: t + i * 3.1, s: cv.width / 120,
          skin: S.get().settings.skin || 'skin-stock',
          off: cv.getAttribute('data-off') === '1'
        });
      }
    }
    if (current === 'lobby') {
      var mini0 = $('room-mini');
      if (mini0) Art.room(mini0.getContext('2d'), mini0.width, mini0.height, { t: t, theme: S.get().settings.theme, placed: S.get().placed, skin: S.get().settings.skin });
    }
    if (current === 'decor') {
      var room = $('room-full');
      if (room) Art.room(room.getContext('2d'), room.width, room.height, {
        t: t, theme: S.get().settings.theme, placed: S.get().placed, skin: S.get().settings.skin,
        highlight: selectedDecor ? decorKind(selectedDecor) : null
      });
    }
    var dcs = document.querySelectorAll('canvas[data-decor]');
    for (var d = 0; d < dcs.length; d++) {
      var dc = dcs[d];
      if (!dc.offsetParent) continue;
      var ctx = dc.getContext('2d');
      ctx.clearRect(0, 0, dc.width, dc.height);
      Art.decor(ctx, dc.getAttribute('data-decor'), 0, 0, dc.width, dc.height, t);
    }
  };

  /* ── 화면 전환 ─────────────────────────────────────────── */
  UI.show = function (name) {
    current = name;
    var app = $('app');
    app.setAttribute('data-screen', name);
    Array.prototype.forEach.call(document.querySelectorAll('.screen'), function (s) {
      s.classList.toggle('is-on', s.id === 'screen-' + name);
    });
    Array.prototype.forEach.call(document.querySelectorAll('.dock-btn'), function (b) {
      b.classList.toggle('is-on', b.getAttribute('data-nav') === name);
    });
    UI.closeSheet();
    if (name === 'lobby') UI.renderLobby();
    if (name === 'decor') UI.renderDecor();
    if (name === 'daily') UI.renderDaily();
    if (name === 'archive') UI.renderArchive();
    if (name === 'rank') UI.renderRank();
    window.scrollTo(0, 0);
  };

  UI.refreshAll = function () {
    UI.renderHud(); UI.renderBanner();
    if (current === 'lobby') UI.renderLobby();
    if (current === 'decor') UI.renderDecor();
    if (current === 'daily') UI.renderDaily();
    if (current === 'archive') UI.renderArchive();
    if (current === 'rank') UI.renderRank();
  };

  UI.notifyCoins = function (n) {
    if (n > 0) UI.toast('동전 <b>' + n + '개</b>가 저절로 채워졌어요', 'good');
  };

  /* ── 토스트/시트/모달 ─────────────────────────────────── */
  UI.toast = function (msg, kind) {
    if (!el.toasts) return;
    while (el.toasts.children.length >= 3) el.toasts.removeChild(el.toasts.firstChild);
    var t = document.createElement('div');
    t.className = 'toast' + (kind === 'bad' ? ' is-bad' : kind === 'good' ? ' is-good' : '');
    t.innerHTML = msg;
    el.toasts.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 2000);
  };

  UI.openSheet = function (html, title) {
    el.sheet.hidden = false;
    el.sheet.innerHTML = '<div class="sheet-inner"><div class="sheet-head"><h3 id="sheet-title">' + esc(title || 'MY ARCADE') + '</h3>' +
      '<button type="button" class="sheet-close" data-sheet-close>닫기</button></div><div id="sheet-body">' + html + '</div></div>';
    el.sheet.querySelector('.sheet-close').addEventListener('click', UI.closeSheet);
    el.sheet.querySelectorAll('[data-sheet-close]').forEach(function (b) {
      if (!b.classList.contains('sheet-close')) b.addEventListener('click', UI.closeSheet);
    });
    el.sheet.addEventListener('click', function (e) { if (e.target === el.sheet) UI.closeSheet(); }, { once: true });
  };
  UI.closeSheet = function () { if (!el.sheet) return; el.sheet.hidden = true; el.sheet.innerHTML = ''; };

  UI.confirm = function (title, body, okLabel, danger) {
    return new Promise(function (resolve) {
      el.modal.innerHTML = '<div class="ad-modal"><div class="ad-card"><div class="ad-head"><span class="ad-reason">' + esc(title) + '</span></div>' +
        '<div style="padding:12px 10px;font-family:var(--tiny);font-size:10px;color:var(--ink2);line-height:1.7">' + esc(body) + '</div>' +
        '<div class="ad-foot"><button type="button" class="btn btn-ghost" data-no>취소</button>' +
        '<button type="button" class="btn ' + (danger ? 'btn-danger' : 'btn-primary') + '" data-yes>' + esc(okLabel || '확인') + '</button></div></div></div>';
      function done(v) { el.modal.innerHTML = ''; resolve(v); }
      el.modal.querySelector('[data-no]').addEventListener('click', function () { done(false); });
      el.modal.querySelector('[data-yes]').addEventListener('click', function () { done(true); });
    });
  };

  /* ── 기계 선택 ─────────────────────────────────────────── */
  UI.pickCabinet = function (id) {
    var g = meta(id), st = S.get();
    if (g.state !== 'open') {
      var rare = g.state === 'rare' && S.mysteryUnlocked();
      UI.openSheet(
        '<div class="cab-detail' + (luminance(g.cab) > 145 ? ' is-light' : '') + '" style="--acc:' + g.accent + ';--mrg:' + g.cab + '">' +
        '<div class="cd-marquee"><span class="cd-title">' + esc(g.title) + '</span><span class="cd-genre">' + esc(g.genre) + ' · ' + esc(g.since) + '</span></div>' +
        '<p class="cd-tag">' + esc(g.line) + '</p>' +
        '<div class="locked-note">' + (rare
          ? '희귀 기기입니다. 창고에서 꺼내 놓았고, 다음 업데이트에 불이 들어옵니다.<br>발견 보상으로 티켓 3장을 받았습니다.'
          : '아직 문을 열지 않았습니다. ' + esc(g.unlock ? g.unlock.text : '곧 입고') + '.<br>오락실 레벨을 올리면 이 자리에 들어옵니다.') + '</div>' +
        '<div class="cd-stats"><div class="cd-stat"><span>내 최고</span><b>' + (st.best[id] ? six(st.best[id]) : '---') + '</b></div>' +
        '<div class="cd-stat"><span>1위</span><b>' + (S.worldTop(id) ? six(S.worldTop(id).score) : '---') + '</b></div>' +
        '<div class="cd-stat"><span>상태</span><b>' + (rare ? '희귀' : '점검') + '</b></div></div>' +
        '<div class="cd-btns"><button type="button" class="btn" data-sheet-close>닫기</button></div></div>',
        g.title);
      return;
    }
    w.ArcadeCore.open(id);
  };

  /* ── 동전 교환기 ───────────────────────────────────────── */
  UI.openChanger = function () {
    var st = S.get();
    var mins = Math.ceil(S.nextRechargeIn() / 60000);
    var html = '<div class="changer">' +
      '<div style="display:flex;gap:10px;align-items:center;margin-bottom:10px">' +
      '<div class="coin-machine" style="width:46px;height:64px;position:relative;border:2px solid #0a0a08;background:linear-gradient(#4a4a42,#24241e)">' +
      '<i style="position:absolute;left:8px;right:8px;top:9px;height:8px;background:#f0c050;box-shadow:0 0 10px rgba(240,192,80,.5)"></i>' +
      '<i style="position:absolute;left:12px;bottom:9px;width:12px;height:5px;background:#0a0a08"></i></div>' +
      '<div style="font-family:var(--tiny);font-size:10px;line-height:1.7;color:var(--dim)">동전은 게임 한 판에 1개.<br>하루 한 번 무료로 받고, 30분마다 1개가 저절로 채워집니다.<br>광고를 보면 3개를 더 채웁니다.</div></div>' +
      '<div class="cd-stats"><div class="cd-stat"><span>지금 동전</span><b>' + st.coins + '</b></div>' +
      '<div class="cd-stat"><span>연속 출석</span><b>' + (st.stats.streak || 0) + '일</b></div>' +
      '<div class="cd-stat"><span>티켓</span><b>' + st.tickets + '</b></div></div>' +
      '<p class="sound-note">다음 자동 충전까지 약 ' + mins + '분</p>' +
      '<div class="cd-btns">' +
      '<button type="button" class="btn btn-primary" data-free ' + (st.daily.freeClaim ? 'disabled' : '') + '>' + (st.daily.freeClaim ? '오늘 몫은 받았습니다' : '출석 동전 5개 받기') + '</button>' +
      '<button type="button" class="btn" data-ad>광고 보고 동전 3개</button>' +
      '<button type="button" class="btn btn-ghost" data-sheet-close>닫기</button>' +
      '</div><p class="ov-note" style="margin-top:8px">동전으로 점수를 사는 건 없습니다. 동전은 판을 시작하는 데만 씁니다.</p></div>';
    UI.openSheet(html, '동전 교환기');
    var free = el.sheet.querySelector('[data-free]');
    if (free) free.addEventListener('click', UI.claimFreeCoins);
    el.sheet.querySelector('[data-ad]').addEventListener('click', function () {
      w.ArcadeAds.showRewarded('coins').then(function (ok) {
        if (ok) { S.addCoins(3); UI.toast('동전 3개를 받았어요', 'good'); UI.refreshAll(); UI.openChanger(); }
      });
    });
  };

  UI.claimFreeCoins = function () {
    var r = S.claimDailyCoins();
    if (!r) { UI.toast('오늘 몫은 이미 받았어요'); return; }
    if (w.ArcadeAudio) w.ArcadeAudio.play('coin');
    var stage = el.sheet.querySelector('.changer');
    if (stage) {
      for (var i = 0; i < 6; i++) {
        var c = document.createElement('i');
        c.className = 'coin-burst';
        c.style.setProperty('--tx', (Math.random() * 120 - 60) + 'px');
        c.style.setProperty('--ty', (-40 - Math.random() * 70) + 'px');
        c.style.left = (40 + Math.random() * 20) + '%';
        c.style.animationDelay = (i * 0.05) + 's';
        stage.appendChild(c);
        setTimeout((function (n) { return function () { if (n.parentNode) n.parentNode.removeChild(n); }; })(c), 1200);
      }
    }
    UI.toast('동전 <b>' + r.coins + '개</b>를 받았어요' + (r.streak > 1 ? ' · ' + r.streak + '일 연속' : ''), 'good');
    UI.refreshAll();
    if (!el.sheet.hidden) UI.openChanger();
  };

  /* ── 경품 교환소 (티켓 → 한정 장식) ─────────────────────── */
  UI.prizeItems = function () {
    return D.DECOR.filter(function (d) { return d.limited; })
      .concat(D.CAB_SKINS.filter(function (d) { return d.limited; }));
  };
  UI.openPrize = function () {
    var st = S.get();
    var items = UI.prizeItems();
    var html = '<p class="sound-note">게임에서 번 티켓으로만 바꿀 수 있는 한정 장식입니다.<br>판을 끝내면 티켓이 쌓입니다. 지금 <b style="color:var(--amber2)">' + st.tickets + '</b>장.</p>' +
      '<div class="prize-grid">' + items.map(function (d) {
        var owned = S.owns(d.id);
        return '<div class="prize-card">' +
          (d.kind ? '<canvas width="120" height="90" data-decor="' + d.id + '"></canvas>' : '<div style="height:90px;display:grid;place-items:center;background:#2a2010;border:1px solid #6a5018;font-family:var(--tiny);font-size:10px;color:var(--amber2)">캐비닛 마감</div>') +
          '<h4>' + esc(d.name) + '</h4><p>' + esc(d.desc) + '</p>' +
          '<div class="prize-foot"><span class="prize-price">T ' + d.price + '</span>' +
          '<button type="button" class="btn-buy" data-prize="' + d.id + '"' + (owned || st.tickets < d.price ? ' disabled' : '') + '>' + (owned ? '보유' : '교환') + '</button></div></div>';
      }).join('') + '</div>' +
      '<div class="cd-btns"><button type="button" class="btn btn-ghost" data-sheet-close>닫기</button></div>';
    UI.openSheet(html, '경품 교환소');
    el.sheet.querySelectorAll('[data-prize]').forEach(function (b) {
      b.addEventListener('click', function () {
        var r = S.exchange(b.getAttribute('data-prize'));
        if (r.ok) {
          if (w.ArcadeAudio) w.ArcadeAudio.play('levelup');
          UI.toast('<b>' + esc(r.item.name) + '</b>을(를) 받았습니다', 'good');
          UI.refreshAll(); UI.openPrize();
        } else UI.toast(r.reason, 'bad');
      });
    });
  };

  /* ── 꾸미기 ───────────────────────────────────────────── */
  UI.selectDecor = function (id) {
    selectedDecor = selectedDecor === id ? null : id;
    UI.renderDecor();
    if (selectedDecor) UI.toast('놓을 자리를 눌러 주세요');
  };

  UI.renderDecor = function () {
    UI.renderHud();
    var st = S.get(), lv = S.levelInfo();
    var room = $('room-full');
    if (room) Art.room(room.getContext('2d'), room.width, room.height, {
      t: Date.now() / 1000, theme: st.settings.theme, placed: st.placed, skin: st.settings.skin,
      highlight: selectedDecor ? decorKind(selectedDecor) : null
    });
    $('decor-hint').textContent = selectedDecor
      ? '「' + itemName(selectedDecor) + '」 놓을 자리를 누르세요'
      : '자리를 누르면 그 자리에 맞는 물건을 고를 수 있어요';
    var list = $('decor-list');
    list.innerHTML = '';

    if (decorTab === 'prize') {
      var items = UI.prizeItems();
      items.forEach(function (d) {
        var owned = S.owns(d.id);
        var card = document.createElement('div');
        card.className = 'decor-card is-limited' + (owned ? ' is-owned' : '');
        card.innerHTML =
          '<canvas class="dc-art" width="120" height="90" data-decor="' + d.id + '"></canvas>' +
          '<div class="dc-top"><b>' + esc(d.name) + '</b><span class="dc-tag">한정</span></div>' +
          '<p class="dc-desc">' + esc(d.desc) + '</p>' +
          '<div class="dc-foot"><span class="dc-price">' + d.price + '</span>' +
          '<button type="button" class="btn-buy" data-prize="' + d.id + '"' + (owned || st.tickets < d.price ? ' disabled' : '') + '>' + (owned ? '보유' : '교환') + '</button></div>';
        list.appendChild(card);
      });
      list.querySelectorAll('[data-prize]').forEach(function (b) {
        b.addEventListener('click', function () {
          var r = S.exchange(b.getAttribute('data-prize'));
          if (r.ok) { if (w.ArcadeAudio) w.ArcadeAudio.play('levelup'); UI.toast('<b>' + esc(r.item.name) + '</b>을(를) 받았습니다', 'good'); UI.refreshAll(); }
          else UI.toast(r.reason, 'bad');
        });
      });
      return;
    }

    if (decorTab === 'skin') {
      D.CAB_SKINS.forEach(function (sk) {
        var owned = S.owns(sk.id), cur = (st.settings.skin || 'skin-stock') === sk.id;
        var card = document.createElement('div');
        card.className = 'decor-card' + (owned ? ' is-owned' : '') + (cur ? ' is-place' : '') + (sk.limited ? ' is-limited' : '');
        card.innerHTML = '<div class="dc-top"><b>' + esc(sk.name) + '</b><span class="dc-kind">캐비닛</span></div>' +
          '<p class="dc-desc">' + esc(sk.desc) + '</p>' +
          '<div class="dc-foot">' + (owned ? '<span class="dc-own">보유</span>' : '<span class="dc-price">' + sk.price + '</span>') +
          (owned ? '<button type="button" class="btn-buy" data-skin="' + sk.id + '"' + (cur ? ' disabled' : '') + '>' + (cur ? '적용중' : '적용') + '</button>'
            : sk.limited
              ? '<button type="button" class="btn-buy" data-prize="' + sk.id + '">교환</button>'
              : '<button type="button" class="btn-buy" data-buyskin="' + sk.id + '"' + (sk.tier > lv.tier ? ' disabled' : '') + '>' + (sk.tier > lv.tier ? 'Lv.' + sk.tier : '사기') + '</button>') +
          '</div>';
        card.querySelector('[data-skin]') && card.querySelector('[data-skin]').addEventListener('click', function () {
          st.settings.skin = sk.id; S.saveSoon(); UI.refreshAll(); if (w.ArcadeAudio) w.ArcadeAudio.play('select');
        });
        card.querySelector('[data-buyskin]') && card.querySelector('[data-buyskin]').addEventListener('click', function () {
          var r = S.buy(sk.id);
          if (r.ok) { UI.toast('캐비닛 마감을 샀어요', 'good'); st.settings.skin = sk.id; S.saveSoon(); UI.refreshAll(); }
          else UI.toast(r.reason, 'bad');
        });
        list.appendChild(card);
      });
      return;
    }

    if (decorTab === 'shop') {
      var gacha = document.createElement('div');
      gacha.className = 'gacha-banner';
      gacha.innerHTML = '<div class="gb-left"><b>경품 뽑기</b><span>티켓 10장 · 아직 없는 장식 하나</span></div>' +
        '<button type="button" class="btn btn-sm btn-primary" id="btn-gacha">뽑기</button>';
      list.appendChild(gacha);
      gacha.querySelector('#btn-gacha').addEventListener('click', UI.doGacha);
    }

    var items2 = D.DECOR.filter(function (d) {
      if (d.limited) return false;
      if (decorTab === 'own' && !S.owns(d.id)) return false;
      if (decorFilter !== 'all' && d.kind !== decorFilter) return false;
      return true;
    });
    if (!items2.length) {
      var p = document.createElement('p');
      p.className = 'archive-note';
      p.style.gridColumn = '1 / -1';
      p.textContent = decorTab === 'own' ? '아직 산 물건이 없습니다. 상점에서 티켓으로 바꾸세요.' : '이 자리에 놓을 물건이 없습니다.';
      list.appendChild(p);
      return;
    }
    items2.forEach(function (item) {
      var owned = S.owns(item.id), locked = item.tier > lv.tier;
      var card = document.createElement('div');
      card.className = 'decor-card' + (owned ? ' is-owned' : '') + (selectedDecor === item.id ? ' is-place' : '') + (locked ? ' is-locked' : '');
      card.innerHTML =
        '<canvas class="dc-art" width="120" height="90" data-decor="' + item.id + '"></canvas>' +
        '<div class="dc-top"><b>' + esc(item.name) + '</b><span class="dc-kind">' + kindName(item.kind) + '</span></div>' +
        '<p class="dc-desc">' + esc(item.desc) + '</p>' +
        '<div class="dc-foot">' +
        (owned ? '<span class="dc-own">보유</span>' : locked ? '<span class="dc-lock">Lv.' + item.tier + ' 해금</span>' : '<span class="dc-price">' + item.price + '</span>') +
        (owned
          ? '<button type="button" class="btn-buy" data-place="' + item.id + '">' + (selectedDecor === item.id ? '고르는 중' : '놓기') + '</button>'
          : '<button type="button" class="btn-buy" data-buy="' + item.id + '"' + (locked ? ' disabled' : '') + '>' + (locked ? '잠김' : '사기') + '</button>') +
        '</div>';
      list.appendChild(card);
    });
    list.querySelectorAll('[data-buy]').forEach(function (b) {
      b.addEventListener('click', function () {
        var r = S.buy(b.getAttribute('data-buy'));
        if (r.ok) {
          if (w.ArcadeAudio) w.ArcadeAudio.play('ticket');
          UI.toast('<b>' + esc(r.item.name) + '</b>을(를) 샀어요. 이제 놓을 수 있습니다.', 'good');
          selectedDecor = r.item.id;
          UI.refreshAll();
        } else UI.toast(r.reason, 'bad');
      });
    });
    list.querySelectorAll('[data-place]').forEach(function (b) {
      b.addEventListener('click', function () { UI.selectDecor(b.getAttribute('data-place')); });
    });
  };

  UI.doGacha = function () {
    var st = S.get();
    if (st.tickets < 10) { UI.toast('티켓이 모자라요. 한 판 더 하세요', 'bad'); return; }
    var item = S.gacha();
    if (!item) { UI.toast('더 뽑을 장식이 없어요'); return; }
    if (item.need) { UI.toast('티켓이 모자라요', 'bad'); return; }
    if (item.empty) { UI.toast('이미 다 모았습니다'); return; }
    if (w.ArcadeAudio) w.ArcadeAudio.play('levelup');
    UI.openSheet('<div style="text-align:center"><p class="sound-note">뽑기 결과</p>' +
      '<canvas width="160" height="120" data-decor="' + item.id + '" style="width:160px;height:120px;image-rendering:pixelated;border:2px solid #000;background:#0a0d09"></canvas>' +
      '<h3 style="font-family:var(--title);font-size:16px;color:var(--amber2);margin:10px 0 4px">' + esc(item.name) + '</h3>' +
      '<p class="sound-note">' + esc(item.desc) + '</p>' +
      '<div class="cd-btns"><button type="button" class="btn btn-primary" id="gacha-place">지금 놓기</button>' +
      '<button type="button" class="btn btn-ghost" data-sheet-close>닫기</button></div></div>', '뽑기');
    var pb = el.sheet.querySelector('#gacha-place');
    if (pb) pb.addEventListener('click', function () {
      selectedDecor = item.id; decorTab = 'shop'; UI.closeSheet(); UI.show('decor'); UI.renderDecor();
      UI.toast('놓을 자리를 골라 주세요');
    });
    UI.refreshAll();
  };

  function itemName(id) {
    var it = S.findItem(id);
    return it ? it.name : '';
  }
  function decorKind(id) {
    var it = D.DECOR.filter(function (d) { return d.id === id; })[0];
    return it ? it.kind : null;
  }
  function kindName(k) {
    return ({ sign: '간판', wall: '벽', floor: '바닥', ceiling: '천장', cabinet: '캐비닛' })[k] || k;
  }

  UI.onRoomClick = function (e) {
    var c = $('room-full');
    var r = c.getBoundingClientRect();
    var lx = (e.clientX - r.left) / r.width * 320;
    var ly = (e.clientY - r.top) / r.height * 200;
    var hit = null;
    Object.keys(Art.SLOTS).forEach(function (k) {
      var s = Art.SLOTS[k];
      if (lx >= s.x && lx <= s.x + s.w && ly >= s.y && ly <= s.y + s.h) hit = k;
    });
    if (!hit) return;
    var st = S.get();
    if (selectedDecor) {
      if (S.place(hit, selectedDecor)) {
        selectedDecor = null; if (w.ArcadeAudio) w.ArcadeAudio.play('ticket');
        UI.toast('놓았어요'); UI.renderDecor(); UI.renderLobby();
      } else UI.toast('이 자리에는 놓을 수 없어요', 'bad');
      return;
    }
    if (st.placed[hit]) {
      var id = st.placed[hit];
      UI.openSheet('<div style="font-family:var(--tiny);font-size:11px;line-height:1.7;color:var(--ink2)">' +
        '<b style="color:var(--amber2)">' + esc(itemName(id)) + '</b>이(가) 이 자리에 있습니다.</div>' +
        '<div class="cd-btns"><button class="btn" data-swap>다른 물건으로 바꾸기</button>' +
        '<button class="btn btn-ghost" data-remove>치우기</button></div>', '자리');
      el.sheet.querySelector('[data-swap]').addEventListener('click', function () {
        S.place(hit, null); S.saveSoon(); UI.closeSheet(); UI.renderDecor();
        UI.toast('비웠어요. 상점에서 새로 골라 보세요');
      });
      el.sheet.querySelector('[data-remove]').addEventListener('click', function () {
        S.place(hit, null); UI.closeSheet(); UI.renderDecor(); UI.renderLobby(); if (w.ArcadeAudio) w.ArcadeAudio.play('select');
      });
      return;
    }
    var kind = Art.SLOT_KIND[hit];
    var own = D.DECOR.filter(function (d) { return d.kind === kind && S.owns(d.id); });
    if (!own.length) {
      UI.toast(kindName(kind) + '에 놓을 물건이 없어요. 상점에서 사세요');
      decorTab = 'shop'; UI.renderDecor();
      return;
    }
    UI.openSheet('<p class="archive-note">' + kindName(kind) + ' 자리에 놓을 물건</p><div class="decor-list" style="grid-template-columns:repeat(2,1fr)">' +
      own.map(function (d) {
        return '<button type="button" class="decor-card" data-pick="' + d.id + '"><b>' + esc(d.name) + '</b><span class="dc-desc">' + esc(d.desc) + '</span></button>';
      }).join('') + '</div>', kindName(kind) + ' 고르기');
    el.sheet.querySelectorAll('[data-pick]').forEach(function (b) {
      b.addEventListener('click', function () {
        S.place(hit, b.getAttribute('data-pick'));
        UI.closeSheet(); UI.renderDecor(); UI.renderLobby(); if (w.ArcadeAudio) w.ArcadeAudio.play('ticket');
      });
    });
  };

  /* ── 오늘 ─────────────────────────────────────────────── */
  UI.renderDaily = function () {
    UI.renderHud();
    var st = S.get(), daily = S.ensureDaily();
    var d = new Date();
    var days = ['일', '월', '화', '수', '목', '금', '토'];
    $('daily-date').textContent = d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + days[d.getDay()] + '요일';
    var avail = activeGames();
    var pick = avail[Math.floor((d.getDate() + d.getMonth() * 3) % Math.max(1, avail.length))] || meta('shooting');
    $('daily-reco').innerHTML =
      '<div class="dr-kicker">오늘의 추천</div>' +
      '<div class="dr-title">' + esc(pick.title) + '</div>' +
      '<p class="dr-line">' + esc(pick.line) + '</p>' +
      '<div class="dr-foot"><button type="button" class="btn btn-primary" data-play="' + pick.id + '">한 판 하기</button>' +
      '<span style="font-family:var(--tiny);font-size:9px;color:var(--dim)">동전 1개</span></div>';
    $('daily-reco').querySelector('[data-play]').addEventListener('click', function () { w.ArcadeCore.open(pick.id); });

    var list = $('mission-list');
    list.innerHTML = '';
    daily.missions.forEach(function (m) {
      var val = S.missionValue(m.type);
      var done = Math.min(val, m.need);
      var complete = val >= m.need;
      var claimed = daily.claimed.indexOf(m.id) >= 0;
      var div = document.createElement('div');
      div.className = 'mission' + (complete ? ' is-done' : '');
      div.innerHTML = '<span class="m-label">' + esc(m.label) + '</span>' +
        '<span class="m-prog">' + done + ' / ' + m.need + '</span>' +
        '<span class="m-bar"><i style="width:' + Math.round(complete ? 100 : val / m.need * 100) + '%"></i></span>' +
        '<span class="m-reward"><span>동전 ' + m.reward.coins + ' · 티켓 ' + m.reward.tickets + '</span>' +
        '<button type="button" class="m-claim" data-claim="' + m.id + '"' + (!complete || claimed ? ' disabled' : '') + '>' + (claimed ? '완료' : '받기') + '</button></span>';
      list.appendChild(div);
    });
    $('mission-count').textContent = daily.claimed.length + ' / ' + daily.missions.length;
    $('mission-note').textContent = S.allMissionsClaimed() ? '오늘 미션은 다 했습니다' : '셋 다 받으면 보너스 동전 3개';
    var bonusBtn = $('mission-bonus');
    var allDone = daily.missions.length > 0 && daily.missions.every(function (m) { return S.missionDone(m); });
    bonusBtn.disabled = !allDone || daily.bonusClaimed;
    bonusBtn.textContent = daily.bonusClaimed ? '보너스 받음' : '보너스 받기';
    list.querySelectorAll('[data-claim]').forEach(function (b) {
      b.addEventListener('click', function () {
        var r = S.claimMission(b.getAttribute('data-claim'));
        if (r) {
          if (w.ArcadeAudio) w.ArcadeAudio.play('ticket');
          UI.toast('동전 ' + r.coins + ' · 티켓 ' + r.tickets + '을 받았어요', 'good');
          UI.refreshAll();
        }
      });
    });
    var streak = st.stats.streak || 0;
    $('streak-note').textContent = '연속 ' + streak + '일';
    $('streak-row').innerHTML = Array.apply(null, { length: 7 }).map(function (_, i) {
      var on = i < Math.min(7, streak % 7 === 0 && streak > 0 ? 7 : streak);
      return '<i class="' + (on ? 'on' : '') + '">' + (i + 1) + '</i>';
    }).join('');
    var fb = $('btn-free-coins');
    fb.disabled = !!st.daily.freeClaim;
    fb.textContent = st.daily.freeClaim ? '오늘 동전은 받았습니다' : '오늘 동전 5개 받기';
    $('daily-tip').innerHTML = '<div class="panel-head"><h3>오늘의 한 줄</h3></div><p>' + esc(D.TIPS[(d.getDate() * 3) % D.TIPS.length]) + '</p>';
  };

  UI.claimBonus = function () {
    var st = S.get(), daily = st.daily;
    var allDone = daily.missions.length > 0 && daily.missions.every(function (m) { return S.missionDone(m); });
    if (daily.bonusClaimed || !allDone) return;
    daily.bonusClaimed = true; S.addCoins(3); S.saveSoon();
    if (w.ArcadeAudio) w.ArcadeAudio.play('levelup');
    UI.toast('보너스 동전 3개를 받았어요', 'good');
    UI.refreshAll();
  };

  /* ── 보관소 ───────────────────────────────────────────── */
  UI.renderArchive = function () {
    var body = $('archive-body');
    var st = S.get();
    if (archiveTab === 'book') {
      body.innerHTML = '<div class="book-list">' + D.ARCHIVE.map(function (b) {
        return '<article class="book-card"><div class="book-cover"><span>' + esc(b.year) + '</span></div>' +
          '<div class="book-body"><h3>' + esc(b.title) + '</h3><p class="book-meta">' + esc(b.maker) + ' · ' + esc(b.genre) + '</p>' +
          '<p>' + esc(b.story) + '</p><p class="book-now">' + esc(b.now) + '</p></div></article>';
      }).join('') + '</div>';
    } else if (archiveTab === 'snack') {
      body.innerHTML = '<div class="snack-list">' + D.SNACKS.map(function (s) {
        return '<article class="snack-card"><h3>' + esc(s.title) + '</h3><p>' + esc(s.body) + '</p></article>';
      }).join('') + '</div>';
    } else if (archiveTab === 'board') {
      var html = '<form class="board-form" id="post-form">' +
        '<div class="bf-row"><input class="initials" id="post-name" maxlength="3" value="' + esc(st.initials) + '" aria-label="이니셜">' +
        '<span style="font-family:var(--tiny);font-size:9px;color:var(--dim)">세 글자. 실명은 쓰지 마세요.</span></div>' +
        '<textarea id="post-text" maxlength="220" placeholder="그때 그 오락실 이야기"></textarea>' +
        '<div class="bf-row"><button type="submit" class="btn btn-sm btn-primary">올리기</button>' +
        '<span style="font-family:var(--tiny);font-size:9px;color:var(--dim)">' + st.posts.filter(function (p) { return p.kind !== 'tip'; }).length + '개의 이야기</span></div></form>';
      html += st.posts.filter(function (p) { return p.kind !== 'tip'; }).map(postHtml).join('');
      body.innerHTML = html;
      $('post-form').addEventListener('submit', function (e) {
        e.preventDefault();
        var post = S.addPost($('post-name').value, $('post-text').value, 'memory');
        if (post) { if (w.ArcadeAudio) w.ArcadeAudio.play('select'); UI.renderArchive(); UI.toast('이야기를 올렸어요'); }
        else UI.toast('두 글자 이상 써 주세요', 'bad');
      });
      bindPosts(body);
    } else {
      var tips = st.posts.filter(function (p) { return p.kind === 'tip'; });
      var html2 = '<p class="archive-note">기계 옆에 붙어 있던 공략들. 직접 아는 것도 남길 수 있습니다.</p>';
      D.ORDER.forEach(function (id) {
        var g = meta(id);
        if (g.state !== 'open') return;
        var mine = tips.filter(function (p) { return p.game === id; });
        html2 += '<section class="tipcard"><div class="tipcard-head"><b>' + esc(g.title) + '</b><span>' + esc(g.genre) + '</span></div>' +
          '<ul>' + (g.tips && g.tips.length ? g.tips : []).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' +
          (mine.length ? '<div class="tipcard-user">' + mine.map(postHtml).join('') + '</div>' : '') + '</section>';
      });
      html2 += '<form class="board-form" id="tip-form"><div class="bf-row">' +
        '<select id="tip-game" class="rank-select">' + activeGames().map(function (g) { return '<option value="' + g.id + '">' + esc(g.title) + '</option>'; }).join('') + '</select>' +
        '<input class="initials" id="tip-name" maxlength="3" value="' + esc(st.initials) + '" aria-label="이니셜"></div>' +
        '<textarea id="tip-body" maxlength="220" placeholder="이 기계의 공략 한 줄"></textarea>' +
        '<div class="bf-row"><button type="submit" class="btn btn-sm btn-primary">공략 올리기</button>' +
        '<span style="font-family:var(--tiny);font-size:9px;color:var(--dim)">' + tips.length + '개의 공략</span></div></form>';
      body.innerHTML = html2;
      $('tip-form').addEventListener('submit', function (e) {
        e.preventDefault();
        var p = S.addPost($('tip-name').value, $('tip-body').value, 'tip', $('tip-game').value);
        if (p) { if (w.ArcadeAudio) w.ArcadeAudio.play('select'); UI.renderArchive(); UI.toast('공략을 올렸어요'); }
        else UI.toast('두 글자 이상 써 주세요', 'bad');
      });
      bindPosts(body);
    }
  };

  function postHtml(p) {
    return '<article class="post" data-post="' + p.id + '">' +
      '<div class="post-head"><span class="post-name">' + esc(p.name) + '</span><span class="post-date">' + fmtDate(p.date) + '</span>' +
      (p.game ? '<span class="post-tag">' + esc(meta(p.game).title) + '</span>' : '') + '</div>' +
      '<p class="post-text">' + esc(p.text) + '</p>' +
      '<div class="post-foot"><button type="button" class="post-like' + (p.liked ? ' is-on' : '') + '" data-like="' + p.id + '">마음 ' + (p.likes || 0) + '</button>' +
      '<span style="font-family:var(--tiny);font-size:9px;color:var(--dim)">댓글 ' + p.comments.length + '</span></div>' +
      '<div class="comments">' + p.comments.map(function (c) {
        return '<div class="comment"><b>' + esc(c.name) + '</b><span>' + esc(c.text) + '</span></div>';
      }).join('') +
      '<form class="comment-form" data-cform="' + p.id + '"><input maxlength="140" placeholder="한 줄 남기기" aria-label="댓글"><button type="submit">남기기</button></form>' +
      '</div></article>';
  }
  function bindPosts(root) {
    root.querySelectorAll('[data-like]').forEach(function (b) {
      b.addEventListener('click', function () { S.likePost(b.getAttribute('data-like')); UI.renderArchive(); });
    });
    root.querySelectorAll('[data-cform]').forEach(function (f) {
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        var input = f.querySelector('input');
        if (S.addComment(f.getAttribute('data-cform'), S.get().initials, input.value)) {
          if (w.ArcadeAudio) w.ArcadeAudio.play('button'); UI.renderArchive();
        }
      });
    });
  }

  /* ── 랭킹 ─────────────────────────────────────────────── */
  UI.renderRank = function () {
    var st = S.get();
    $('initials-input').value = st.initials;
    var sel = $('rank-game');
    if (!sel.options.length) {
      sel.innerHTML = D.ORDER.map(function (id) { return '<option value="' + id + '">' + esc(meta(id).title) + '</option>'; }).join('');
    }
    var filter = {};
    if (rankTab === 'game') filter.game = rankGame;
    if (rankTab === 'today') filter.today = true;
    if (rankTab === 'season') filter.season = true;
    var list = S.ranks(Object.assign({ limit: 30 }, filter));
    var body = $('rank-body');
    body.innerHTML = '<div class="rank-table"><div class="rank-row is-head"><span>#</span><span>이니셜</span><span>게임</span><span style="text-align:right">점수</span></div>' +
      (list.length ? list.map(function (r, i) {
        return '<div class="rank-row' + (r.mine ? ' is-mine' : '') + '">' +
          '<span class="r-no">' + (i + 1) + '</span>' +
          '<span class="r-name">' + esc(r.initials) + '</span>' +
          '<span class="r-game">' + esc(meta(r.game).title) + '</span>' +
          '<span class="r-score">' + six(r.score) + '</span></div>';
      }).join('') : '<div class="rank-empty">아직 기록이 없습니다. 첫 판을 남겨 보세요.</div>') + '</div>';

    var legends = D.ORDER.map(function (id) {
      var g = meta(id), lg = st.legendary[id], top = S.worldTop(id);
      return '<div class="legend-item' + (lg ? ' is-on' : '') + '"><span class="legend-badge">' + (lg ? '전설' : '1위') + '</span>' +
        '<span style="flex:1">' + esc(g.title) + '</span>' +
        '<span>' + (lg ? esc(lg.title) : '최고 ' + (top ? six(top.score) : '---') + ' 넘으면 해금') + '</span></div>';
    }).join('');
    $('legend-panel').innerHTML = '<div class="panel-head"><h3>전설의 고수</h3><span class="panel-note">게임별 1위</span></div><div class="legend-list">' + legends + '</div>';
  };

  /* ── 설정 ─────────────────────────────────────────────── */
  UI.openSettings = function () {
    var st = S.get(), s = st.settings;
    var dpr = w.devicePixelRatio || 1;
    UI.openSheet(
      '<div class="set-list">' +
      setRow('bgm', '배경음', '오락실 칩튠 · 영업시간에 따라 바뀝니다', s.bgm) +
      '<div class="set-row col"><div class="set-label">배경음 트랙<small>바로 바뀝니다 · 첫 터치 뒤부터 들립니다</small></div>' + bgmChips() + '</div>' +
      setRow('sfx', '효과음', '버튼, 동전, 폭발', s.sfx) +
      setRow('vibrate', '진동', '휴대폰에서만', s.vibrate) +
      setRow('crt', '주사선 필터', 'CRT 느낌 (끄면 또렷하게)', s.crt) +
      '<div class="set-row"><div class="set-label">주사선 강도<small>0이면 주사선 없이 또렷하게</small></div>' +
      '<div class="range-row"><input type="range" id="scan-range" min="0" max="1" step="0.05" value="' + (s.scanlines == null ? .55 : s.scanlines) + '"><output id="scan-out">' + Math.round((s.scanlines == null ? .55 : s.scanlines) * 100) + '%</output></div></div>' +
      '<div class="set-row"><div class="set-label">슈팅 조작<small>드래그가 기본. 십자키는 옵션</small></div>' +
      '<div class="seg" data-seg="shootControl"><button data-v="drag" class="' + (s.shootControl !== 'dpad' ? 'is-on' : '') + '">드래그</button><button data-v="dpad" class="' + (s.shootControl === 'dpad' ? 'is-on' : '') + '">십자키</button></div></div>' +
      '<div class="set-row"><div class="set-label">드래그 감도<small>슈팅 이동 배율</small></div>' +
      '<div class="seg" data-seg="sensitivity"><button data-v="0.8" class="' + (s.sensitivity === 0.8 ? 'is-on' : '') + '">느림</button><button data-v="1" class="' + (s.sensitivity === 1 ? 'is-on' : '') + '">보통</button><button data-v="1.3" class="' + (s.sensitivity === 1.3 ? 'is-on' : '') + '">빠름</button></div></div>' +
      '<div class="set-row"><div class="set-label">화면 비율<small>게임 화면 늘리기</small></div>' +
      '<div class="seg" data-seg="ratio"><button data-v="3:4" class="' + (s.ratio === '3:4' ? 'is-on' : '') + '">3:4</button><button data-v="4:3" class="' + (s.ratio === '4:3' ? 'is-on' : '') + '">4:3</button><button data-v="fill" class="' + (s.ratio === 'fill' ? 'is-on' : '') + '">꽉</button></div></div>' +
      '<div class="set-row"><div class="set-label">시대 분위기<small>1998년 색감과 소리</small></div>' +
      '<div class="seg" data-seg="theme"><button data-v="modern" class="' + (s.theme !== '1998' ? 'is-on' : '') + '">지금</button><button data-v="1998" class="' + (s.theme === '1998' ? 'is-on' : '') + '">1998</button></div></div>' +
      '<div class="set-row"><div class="set-label">픽셀 배율<small>화면 배율 ' + dpr.toFixed(2) + '배 · 픽셀을 각지게 그립니다</small></div>' +
      '<span style="font-family:var(--mono);font-size:10px;color:var(--teal)">선명</span></div>' +
      '<div class="set-row"><div class="set-label">내 이니셜<small>랭킹에 남는 세 글자</small></div>' +
      '<input id="set-initials" maxlength="3" value="' + esc(st.initials) + '" style="width:72px;padding:5px;background:#080b07;border:1px solid var(--line2);color:var(--amber2);font-family:var(--mono);text-align:center;text-transform:uppercase;letter-spacing:.2em">' +
      '</div>' +
      '<div class="set-row col"><div class="set-label">백업 코드<small>기기를 바꿀 때 이 한 줄을 옮기면 기록·동전·장식이 그대로 살아납니다</small></div>' +
      '<textarea id="backup-code" rows="3" spellcheck="false" placeholder="내 코드 만들기를 누르거나, 받은 코드를 붙여넣으세요"></textarea>' +
      '<div class="cd-btns"><button type="button" class="btn btn-sm" id="btn-backup-gen">내 코드 만들기 · 복사</button><button type="button" class="btn btn-sm" id="btn-backup-restore">이 코드로 복원</button></div>' +
      '<p class="set-hint" id="backup-msg">서버에 아무것도 올라가지 않습니다. 이 기기 안에서만 만들어집니다.</p></div>' +
      '<div class="set-row"><div class="set-label">데이터<small>저장된 기록과 장식을 지웁니다</small></div><button type="button" class="btn btn-sm btn-danger" id="btn-reset">초기화</button></div>' +
      '</div>' +
      '<p class="sound-note" style="margin-top:10px">MY ARCADE · 저장은 이 기기 안에만 됩니다. 계정도, 서버도 없습니다.<br>게임 3종과 사운드는 전부 이 앱을 위해 새로 만들었습니다.</p>',
      '설정');
    function sync() {
      el.sheet.querySelectorAll('[data-toggle]').forEach(function (b) {
        b.classList.toggle('is-on', !!S.get().settings[b.getAttribute('data-toggle')]);
      });
    }
    el.sheet.querySelectorAll('[data-toggle]').forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-toggle'), st2 = S.get();
        st2.settings[k] = !st2.settings[k]; S.saveSoon();
        if (k === 'bgm') w.ArcadeAudio.setEnabled(st2.settings.bgm);
        if (k === 'sfx') w.ArcadeAudio.play('button');
        if (k === 'crt') $('app').setAttribute('data-crt', st2.settings.crt ? 'on' : 'off');
        sync(); UI.toast('설정을 바꿨어요');
      });
    });
    var range = el.sheet.querySelector('#scan-range');
    range.addEventListener('input', function () {
      var v = parseFloat(this.value);
      S.get().settings.scanlines = v; S.saveSoon();
      $('app').style.setProperty('--scan', String(v));
      el.sheet.querySelector('#scan-out').value = Math.round(v * 100) + '%';
    });
    el.sheet.querySelectorAll('[data-seg]').forEach(function (seg) {
      seg.querySelectorAll('button').forEach(function (b) {
        b.addEventListener('click', function () {
          var key = seg.getAttribute('data-seg'), val = b.getAttribute('data-v'), st2 = S.get();
          if (key === 'theme') {
            st2.settings.theme = val;
            $('app').setAttribute('data-era', val);
            w.ArcadeAudio.setEra(val);
            UI.toast(val === '1998' ? '1998년으로 돌아갔습니다' : '지금으로 돌아왔습니다');
          } else if (key === 'shootControl') {
            st2.settings.shootControl = val;
            UI.toast(val === 'dpad' ? '십자키 모드로 바꿨어요' : '드래그 모드로 바꿨어요');
          } else if (key === 'sensitivity') {
            st2.settings.sensitivity = parseFloat(val);
            UI.toast('감도 ' + (val === '1' ? '보통' : val === '0.8' ? '느림' : '빠름'));
          } else {
            st2.settings.ratio = val;
            UI.applyLook();
          }
          S.saveSoon();
          seg.querySelectorAll('button').forEach(function (x) { x.classList.toggle('is-on', x === b); });
        });
      });
    });
    bindBgm(el.sheet);
    var tex = el.sheet.querySelector('#backup-code');
    var bmsg = el.sheet.querySelector('#backup-msg');
    el.sheet.querySelector('#btn-backup-gen').addEventListener('click', function () {
      var code = S.backupCode();
      tex.value = code;
      try { tex.select(); } catch (e) { }
      var done = false;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(code).then(function () { }, function () { });
          done = true;
        }
      } catch (e) { }
      try { if (document.execCommand) done = document.execCommand('copy') || done; } catch (e) { }
      if (bmsg) bmsg.textContent = done ? '복사했습니다. 안전한 곳에 붙여 두세요.' : '코드가 아래에 있습니다. 길게 눌러 복사하세요.';
      UI.toast('백업 코드를 만들었어요');
    });
    el.sheet.querySelector('#btn-backup-restore').addEventListener('click', function () {
      var r = S.restoreCode(tex.value);
      if (r.ok) {
        if (bmsg) bmsg.textContent = r.msg;
        UI.refreshAll();
        if (w.ArcadeAudio) { w.ArcadeAudio.setBgm(S.get().settings.bgmTrack || 'auto'); w.ArcadeAudio.setEnabled(S.get().settings.bgm); }
        UI.toast('복원했습니다');
      } else {
        if (bmsg) bmsg.textContent = r.msg;
        UI.toast(r.msg, 'bad');
      }
    });
    var ini = el.sheet.querySelector('#set-initials');
    ini.addEventListener('change', function () {
      if (S.setInitials(ini.value)) { UI.toast('이니셜 저장'); UI.refreshAll(); }
      else UI.toast('영문 세 글자로', 'bad');
    });
    el.sheet.querySelector('#btn-reset').addEventListener('click', function () {
      UI.confirm('정말 지울까요?', '기록, 티켓, 장식, 게시글이 모두 사라집니다. 되돌릴 수 없습니다.', '지우기', true).then(function (ok) {
        if (ok) { S.resetAll(); UI.closeSheet(); UI.refreshAll(); UI.toast('처음 상태로 돌아갔습니다'); }
      });
    });
  };

  /* ── 배경음 선택 (자동 + ①~④) ─────────────────────────── */
  function bgmChips() {
    var cur = S.get().settings.bgmTrack || 'auto';
    var opts = (w.ArcadeAudio && w.ArcadeAudio.bgmOptions) || [];
    return '<div class="bgm-grid">' + opts.map(function (o) {
      return '<button type="button" class="bgm-chip' + (o.id === cur ? ' is-on' : '') + '" data-bgm="' + o.id + '">' +
        '<b>' + esc(o.name) + '</b><span>' + esc(o.desc) + '</span></button>';
    }).join('') + '</div>';
  }
  function bindBgm(root) {
    root.querySelectorAll('[data-bgm]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-bgm');
        var st = S.get();
        st.settings.bgmTrack = id; S.saveSoon();
        if (w.ArcadeAudio) {
          w.ArcadeAudio.init();
          if (!st.settings.bgm) { st.settings.bgm = true; S.saveSoon(); w.ArcadeAudio.setEnabled(true); }
          w.ArcadeAudio.setBgm(id);
          w.ArcadeAudio.play('select');
        }
        root.querySelectorAll('[data-bgm]').forEach(function (x) { x.classList.toggle('is-on', x === b); });
        var label = b.querySelector('b').textContent;
        UI.toast(id === 'auto' ? '배경음 자동 모드' : '배경음 · ' + label);
      });
    });
  }

  function setRow(key, label, sub, on) {
    return '<div class="set-row"><div class="set-label">' + label + '<small>' + sub + '</small></div>' +
      '<button type="button" class="switch' + (on ? ' is-on' : '') + '" data-toggle="' + key + '" role="switch" aria-checked="' + (on ? 'true' : 'false') + '" aria-label="' + label + '"></button></div>';
  }

  /* ── 사운드 보드 ───────────────────────────────────────── */
  UI.openSoundBoard = function () {
    var list = w.ArcadeAudio.labels.map(function (l) {
      return '<button type="button" class="sound-btn" data-sfx="' + l[0] + '"><b>' + esc(l[1]) + '</b><span>' + esc(l[2]) + '</span></button>';
    }).join('');
    UI.openSheet('<p class="sound-note">직접 합성한 칩튠입니다. 눌러서 들어 보세요.<br>배경음은 네 가지 중에 고르거나, 화면에 맞춰 자동으로 바뀌게 할 수 있습니다.</p>' +
      '<div class="set-row col" style="margin-bottom:8px"><div class="set-label">배경음 트랙<small>고르면 바로 바뀝니다</small></div>' + bgmChips() + '</div>' +
      '<div class="sound-list">' + list + '</div>' +
      '<div class="cd-btns" style="margin-top:10px"><button type="button" class="btn" id="bgm-toggle">배경음 ' + (S.get().settings.bgm ? '끄기' : '켜기') + '</button></div>',
      '오락실 소리 보관소');
    el.sheet.querySelectorAll('[data-sfx]').forEach(function (b) {
      b.addEventListener('click', function () { w.ArcadeAudio.init(); w.ArcadeAudio.play(b.getAttribute('data-sfx')); });
    });
    bindBgm(el.sheet);
    el.sheet.querySelector('#bgm-toggle').addEventListener('click', function () {
      var s = S.get().settings; s.bgm = !s.bgm; S.saveSoon();
      w.ArcadeAudio.setEnabled(s.bgm);
      this.textContent = '배경음 ' + (s.bgm ? '끄기' : '켜기');
    });
    S.get().settings.soundSeen = true; S.saveSoon();
  };

  /* ── 전체 ─────────────────────────────────────────────── */
  UI.renderAll = function () {
    UI.renderHud(); UI.renderBanner(); UI.renderLobby();
    if (current === 'decor') UI.renderDecor();
    if (current === 'daily') UI.renderDaily();
    if (current === 'archive') UI.renderArchive();
    if (current === 'rank') UI.renderRank();
  };

  UI.gameMeta = meta;
  UI.activeGames = activeGames;
  UI.allGames = allGames;
  UI.hoursNow = hoursNow;
  UI.num = num;
  UI.six = six;
  UI.esc = esc;
  UI.current = function () { return current; };

  w.ArcadeUI = UI;
})(window);
