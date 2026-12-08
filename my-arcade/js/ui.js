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
  var cabPreviewRefs = [];

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function num(n) { return (n || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function fmtDate(d) {
    var t = new Date(); var td = S.todayKey();
    if (d === td) return '오늘';
    var p = d.split('-');
    return Number(p[1]) + '월 ' + Number(p[2]) + '일';
  }
  function gameMeta(id) {
    var mod = D.findGame(id);
    var base = D.GAMES[id] || {};
    return {
      id: id, mod: mod,
      title: mod ? mod.title : (base.title || id.toUpperCase()),
      genre: mod ? mod.genre : (base.genre || id.toUpperCase()),
      tagline: mod ? mod.tagline : (base.line || ''),
      accent: (mod && mod.accent) || base.accent || '#e3a93c',
      sticker: mod ? mod.sticker : { controls: base.how || '', secrets: base.secrets || [] },
      cab: base.cab || '#7e2b25', cabDark: base.cabDark || '#48160f',
      rank: base.rank || 9, players: base.players || 0, since: base.since || '',
      line: base.line || '', tips: base.tips || []
    };
  }
  function availableGames() {
    return D.ORDER.map(gameMeta);
  }
  function activeGames() {
    return availableGames().filter(function (g) { return !!g.mod; });
  }
  function luminance(hex) {
    if (!hex || hex[0] !== '#' || hex.length < 7) return 0;
    var n = parseInt(hex.slice(1), 16);
    return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114;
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
      $('decor-filter').style.display = decorTab === 'skin' ? 'none' : '';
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
    UI.renderAll();
  };

  UI.makeDust = function () {
    var box = $('dust'); if (!box) return;
    box.innerHTML = '';
    for (var i = 0; i < 16; i++) {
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

  /* ── 헤더/레벨 ─────────────────────────────────────────── */
  UI.renderHud = function () {
    var st = S.get();
    if (el.coins) el.coins.textContent = st.coins;
    if (el.tickets) el.tickets.textContent = st.tickets;
  };

  UI.renderLevel = function () {
    var lv = S.levelInfo();
    $('lv-name').textContent = lv.name;
    $('lv-badge').textContent = 'Lv.' + lv.lv;
    $('lv-desc').textContent = lv.desc;
    $('xp-fill').style.width = Math.round(lv.progress * 100) + '%';
    document.getElementById('app').setAttribute('data-level', lv.lv);
    var st = S.get();
    var bestAll = 0;
    Object.keys(st.best).forEach(function (k) { bestAll = Math.max(bestAll, st.best[k]); });
    $('stat-plays').textContent = st.plays;
    $('stat-best').textContent = num(bestAll);
    $('stat-streak').textContent = st.stats.streak || 0;
    var grade = st.plays >= 100 ? '이 오락실의 주인' : st.plays >= 40 ? '주인과 아는 사이' : st.plays >= 15 ? '오래된 단골' : st.plays >= 5 ? '단골' : '첫 방문';
    var ge = document.getElementById('stat-grade');
    if (ge) ge.textContent = grade;
    var sign = $('neon-sign');
    if (sign) sign.style.setProperty('--light', lv.light);
  };

  /* ── 로비 ─────────────────────────────────────────────── */
  UI.renderLobby = function () {
    UI.renderHud(); UI.renderLevel();
    var st = S.get();
    var now = Date.now() / 1000;
    el.cabRow.innerHTML = '';
    availableGames().forEach(function (g) {
      var seedTop = S.worldTop(g.id);
      var best = Math.max(st.best[g.id] || 0, seedTop ? seedTop.score : 0);
      var mrg = g.cab || g.accent;
      var light = luminance(mrg) > 145;
      var live = g.mod ? (1 + Math.floor(Math.abs(Math.sin(now / 37 + g.rank)) * 4)) : 0;
      var art = document.createElement('button');
      art.type = 'button';
      art.className = 'cab' + (g.mod ? '' : ' is-off') + (st.legendary[g.id] ? ' is-legend' : '');
      art.style.setProperty('--acc', g.accent);
      art.style.setProperty('--mrg', mrg);
      art.className += light ? ' is-light' : '';
      art.setAttribute('data-cab', g.id);
      art.innerHTML =
        '<div class="cab-marquee"><span class="cab-title">' + esc(g.title) + '</span></div>' +
        '<div class="cab-screen"><canvas width="160" height="120" data-genre="' + esc(g.genre) + '"></canvas>' +
        '<div class="cab-scan"></div><div class="cab-glass"></div>' +
        '<span class="cab-live">' + (g.mod ? live + '명' : '정비중') + '</span></div>' +
        '<div class="cab-body"><span class="cab-genre">' + esc(g.genre) + '</span>' +
        '<span class="cab-best">BEST ' + num(best) + '</span></div>' +
        '<div class="cab-deck"><span class="stick"></span><span class="deck-btn-dot a"></span><span class="deck-btn-dot b"></span><span class="deck-btn-dot c"></span>' +
        '<span class="cab-sticker">' + (g.since ? g.since : '') + ' · ' + (g.rank ? '인기 ' + g.rank : '') + '</span></div>' +
        (st.legendary[g.id] ? '<span class="cab-legend">전설</span>' : '');
      art.addEventListener('click', function () { UI.openCabinet(g.id); });
      el.cabRow.appendChild(art);
    });
    $('hall-note').textContent = availableGames().length + '대 · 지금 ' + activeGames().length + '대 가동 중';

    // 최고 점수 보드 (전체 톱5, 게임별 최고)
    var list = [];
    D.ORDER.forEach(function (id) {
      var top = S.worldTop(id);
      if (top) list.push({ initials: top.initials, game: gameMeta(id).title, score: top.score });
    });
    list.sort(function (a, b) { return b.score - a.score; });
    el.topBoard.innerHTML = list.slice(0, 5).map(function (r, i) {
      return '<li><span class="tb-rank">' + (i + 1) + '</span><span class="tb-name">' + esc(r.initials) + '</span>' +
        '<span class="tb-game">' + esc(r.game) + '</span><span class="tb-score">' + num(r.score) + '</span></li>';
    }).join('');
    var placeCount = Object.keys(st.placed).length;
    $('room-note').textContent = '장식 ' + placeCount + '개 · ' + (placeCount ? '단골이 하나둘 늘었다' : '벽이 비어 있다');
    var changer = $('changer-note');
    if (changer) changer.textContent = st.daily.freeClaim ? '오늘은 받았어요' : '오늘 몫 5개';
    var tip = D.TIPS[Math.floor(Date.now() / 86400000) % D.TIPS.length];
    $('tip-text').textContent = tip;
    var recent = S.get().ranks.filter(function (r) { return r.mine; }).sort(function (a, b) { return b.ts - a.ts; }).slice(0, 3);
    var rl = document.getElementById('recent-list');
    if (rl) {
      rl.innerHTML = recent.length ? recent.map(function (r) {
        return '<li><span class="rl-game">' + esc(gameMeta(r.game).title) + '</span><span class="rl-score">' + num(r.score) + '</span><span class="rl-when">' + fmtDate(r.date) + '</span></li>';
      }).join('') : '<li class="rl-empty">아직 남긴 기록이 없다.</li>';
    }
    var skins = st.settings.skin || 'skin-stock';
    Array.prototype.forEach.call(el.cabRow.children, function (c) {
      c.setAttribute('data-skin', skins);
    });
    cabPreviewRefs = Array.prototype.slice.call(el.cabRow.querySelectorAll('canvas'));
    UI.renderRoomMini();
  };

  UI.renderRoomMini = function () {
    var c = $('room-mini'); if (!c) return;
    var st = S.get();
    Art.room(c.getContext('2d'), c.width, c.height, { t: Date.now() / 1000, theme: st.settings.theme, placed: st.placed });
  };

  /* ── 미리보기 루프 ─────────────────────────────────────── */
  var lastPreview = 0;
  UI.tick = function (ts) {
    if (ts - lastPreview < 95) return;
    lastPreview = ts;
    var t = ts / 1000;
    if (document.visibilityState !== 'visible') return;
    if (current !== 'game') {
      var cs = document.querySelectorAll('canvas[data-genre]');
      for (var i = 0; i < cs.length; i++) {
        var cv = cs[i];
        if (!cv.offsetParent) continue;
        Art.preview(cv.getContext('2d'), cv.getAttribute('data-genre'), t, 0);
      }
    }
    if (current === 'lobby') {
      var mini0 = $('room-mini');
      if (mini0) Art.room(mini0.getContext('2d'), mini0.width, mini0.height, { t: t, theme: S.get().settings.theme, placed: S.get().placed });
    }
    if (current === 'decor') {
      var room = $('room-full');
      if (room) Art.room(room.getContext('2d'), room.width, room.height, {
        t: t, theme: S.get().settings.theme, placed: S.get().placed,
        highlight: selectedDecor ? decorKind(selectedDecor) : null
      });
    }
    // 상점 카드와 경품·뽑기 시트의 장식 그림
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
    UI.renderHud(); UI.renderLevel();
    if (current === 'lobby') UI.renderLobby();
    if (current === 'decor') UI.renderDecor();
    if (current === 'daily') UI.renderDaily();
    if (current === 'archive') UI.renderArchive();
    if (current === 'rank') UI.renderRank();
  };

  /* ── 토스트/시트/모달 ─────────────────────────────────── */
  UI.toast = function (msg, kind) {
    var t = document.createElement('div');
    t.className = 'toast' + (kind === 'bad' ? ' is-bad' : kind === 'good' ? ' is-good' : '');
    t.innerHTML = msg;
    el.toasts.appendChild(t);
    setTimeout(function () { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; }, 2200);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 2600);
  };

  UI.openSheet = function (html) {
    el.sheet.hidden = false;
    el.sheet.innerHTML = '<div class="sheet-inner"><div class="sheet-head"><h3 id="sheet-title">MY ARCADE</h3>' +
      '<button type="button" class="sheet-close" data-sheet-close>닫기</button></div><div id="sheet-body">' + html + '</div></div>';
    el.sheet.querySelector('[data-sheet-close]').addEventListener('click', UI.closeSheet);
    el.sheet.querySelectorAll('[data-sheet-close]').forEach(function (b) {
      if (b !== el.sheet.querySelector('.sheet-close')) b.addEventListener('click', UI.closeSheet);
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

  /* ── 게임기 상세 ───────────────────────────────────────── */
  UI.openCabinet = function (id) {
    var g = gameMeta(id), st = S.get();
    if (!g.mod) {
      UI.openSheet('<div class="cab-detail"><div class="cd-marquee" style="--mrg:' + g.cab + '"><span class="cd-title">' + esc(g.title) + '</span><span class="cd-genre">' + esc(g.genre) + '</span></div>' +
        '<p class="cd-tag">아직 정비 중인 기계입니다. 곧 문을 엽니다.</p></div>');
      return;
    }
    var best = st.best[id] || 0;
    var top3 = S.ranks({ game: id, limit: 3 });
    var html = '<div class="cab-detail' + (luminance(g.cab) > 145 ? ' is-light' : '') + '" style="--acc:' + g.accent + ';--mrg:' + g.cab + '">' +
      '<div class="cd-marquee"><span class="cd-title">' + esc(g.title) + '</span><span class="cd-genre">' + esc(g.genre) + ' · ' + g.since + '</span></div>' +
      '<div class="cd-screen"><canvas width="320" height="240" data-genre="' + esc(g.genre) + '"></canvas></div>' +
      '<p class="cd-tag">' + esc(g.tagline) + '</p>' +
      '<div class="cd-stats">' +
      '<div class="cd-stat"><span>내 최고</span><b>' + num(best) + '</b></div>' +
      '<div class="cd-stat"><span>1위</span><b>' + (top3[0] ? num(top3[0].score) : '-') + '</b></div>' +
      '<div class="cd-stat"><span>동전</span><b>1개</b></div></div>' +
      '<div class="sticker"><h4>조작 스티커</h4><p>' + esc(g.sticker.controls) + '</p>' +
      '<h4 style="margin-top:6px">비밀 기술</h4><ul>' + g.sticker.secrets.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul></div>' +
      '<div class="cd-top3">' + top3.map(function (r, i) { return '<div><b>' + (i + 1) + '. ' + esc(r.initials) + '</b><span>' + num(r.score) + '</span></div>'; }).join('') + '</div>' +
      (st.legendary[id] ? '<div class="legend-item is-on" style="margin:6px 0"><span class="legend-badge">전설</span><span style="flex:1">' + esc(st.legendary[id].title) + '</span><span>' + num(st.legendary[id].score) + '</span></div>' : '') +
      '<div class="cd-btns">' +
      '<button type="button" class="btn btn-primary" data-play="' + id + '">동전 1개 넣고 시작</button>' +
      '<button type="button" class="btn" data-demo="' + id + '">구경하기 (고수 플레이)</button>' +
      '<button type="button" class="btn btn-ghost" data-coin="' + id + '">동전 충전</button>' +
      '</div></div>';
    UI.openSheet(html);
    $('sheet-title').textContent = g.title;
    var playBtn = el.sheet.querySelector('[data-play]');
    playBtn.disabled = st.coins < 1;
    playBtn.addEventListener('click', function () { w.ArcadeCore.play(id); UI.closeSheet(); });
    el.sheet.querySelector('[data-demo]').addEventListener('click', function () { w.ArcadeCore.demo(id); UI.closeSheet(); });
    el.sheet.querySelector('[data-coin]').addEventListener('click', function () { UI.openChanger(); });
  };

  /* ── 동전 교환기 ───────────────────────────────────────── */
  UI.openChanger = function () {
    var st = S.get();
    var html = '<div class="changer">' +
      '<div style="display:flex;gap:12px;align-items:center;margin-bottom:10px">' +
      '<div style="width:54px;height:74px;background:linear-gradient(#4a4a42,#24241e);border:3px solid #000;box-shadow:inset 0 3px 0 rgba(255,255,255,.14),0 4px 0 #000;position:relative">' +
      '<i style="position:absolute;left:9px;right:9px;top:10px;height:10px;background:#f0c050;box-shadow:0 0 10px rgba(240,192,80,.5)"></i>' +
      '<i style="position:absolute;left:14px;bottom:10px;width:14px;height:6px;background:#0a0a08"></i></div>' +
      '<div style="font-family:var(--tiny);font-size:10px;line-height:1.7;color:var(--dim)">동전은 게임 한 판에 1개.<br>하루 한 번 무료로 받을 수 있습니다.<br>광고를 보면 3개를 더 채웁니다.</div></div>' +
      '<div class="cd-stats"><div class="cd-stat"><span>지금 동전</span><b>' + st.coins + '</b></div>' +
      '<div class="cd-stat"><span>연속 출석</span><b>' + (st.stats.streak || 0) + '일</b></div>' +
      '<div class="cd-stat"><span>티켓</span><b>' + st.tickets + '</b></div></div>' +
      '<div class="cd-btns">' +
      '<button type="button" class="btn btn-primary" data-free ' + (st.daily.freeClaim ? 'disabled' : '') + '>' + (st.daily.freeClaim ? '오늘 몫은 받았습니다' : '무료 동전 5개 받기') + '</button>' +
      '<button type="button" class="btn" data-ad>광고 보고 동전 3개</button>' +
      '<button type="button" class="btn btn-ghost" data-close>닫기</button>' +
      '</div><p class="ov-note" style="margin-top:8px">동전으로 점수를 사는 건 없습니다. 동전은 판을 시작하는 데만 씁니다.</p></div>';
    UI.openSheet(html);
    $('sheet-title').textContent = '동전 교환기';
    var free = el.sheet.querySelector('[data-free]');
    if (free) free.addEventListener('click', UI.claimFreeCoins);
    el.sheet.querySelector('[data-ad]').addEventListener('click', function () {
      w.ArcadeAds.showRewarded('coins').then(function (ok) {
        if (ok) { S.addCoins(3); UI.toast('동전 3개를 받았어요', 'good'); UI.renderAll(); UI.openChanger(); }
      });
    });
    el.sheet.querySelector('[data-close]').addEventListener('click', UI.closeSheet);
  };

  UI.openPrize = function () {
    var st = S.get(), lv = S.levelInfo().tier;
    var items = D.DECOR.filter(function (d) { return st.unlocked.indexOf(d.id) < 0; }).slice(0, 6);
    var html = '<p class="sound-note">티켓 ' + st.tickets + '장. 장식은 판을 해도 점수를 바꾸지 않습니다.<br>게임에서 번 티켓으로만 바꿀 수 있습니다.</p>';
    if (!items.length) {
      html += '<p class="archive-note">교환할 수 있는 장식이 없습니다. 방이 꽉 찼네요.</p>';
    } else {
      html += '<div class="decor-list" style="grid-template-columns:repeat(2,1fr)">' + items.map(function (d) {
        var locked = d.tier > lv;
        return '<div class="decor-card' + (locked ? ' is-locked' : '') + '">' +
          '<canvas class="dc-art" width="120" height="90" data-decor="' + d.id + '"></canvas>' +
          '<div class="dc-top"><b>' + esc(d.name) + '</b><span class="dc-kind">' + kindName(d.kind) + '</span></div>' +
          '<div class="dc-foot">' + (locked ? '<span class="dc-lock">Lv.' + d.tier + '</span>' : '<span class="dc-price">' + d.price + '</span>') +
          '<button type="button" class="btn btn-sm" data-pbuy="' + d.id + '"' + (locked || st.tickets < d.price ? ' disabled' : '') + '>교환</button></div></div>';
      }).join('') + '</div>';
    }
    html += '<div class="cd-btns"><button type="button" class="btn btn-primary" id="prize-gacha">경품 뽑기 (티켓 10장)</button>' +
      '<button type="button" class="btn btn-ghost" data-sheet-close>닫기</button></div>';
    UI.openSheet(html);
    $('sheet-title').textContent = '경품 교환소';
    el.sheet.querySelectorAll('[data-pbuy]').forEach(function (b) {
      b.addEventListener('click', function () {
        var r = S.buy(b.getAttribute('data-pbuy'));
        if (r.ok) {
          w.ArcadeAudio.play('ticket');
          UI.toast('<b>' + esc(r.item.name) + '</b>을(를) 받았습니다', 'good');
          selectedDecor = r.item.id; UI.refreshAll(); UI.openPrize();
        } else UI.toast(r.reason, 'bad');
      });
    });
    var g = el.sheet.querySelector('#prize-gacha');
    if (g) g.addEventListener('click', UI.doGacha);
  };

  UI.claimFreeCoins = function () {
    var r = S.claimDailyCoins();
    if (!r) { UI.toast('오늘 몫은 이미 받았어요'); return; }
    w.ArcadeAudio.play('coin');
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
      t: Date.now() / 1000, theme: st.settings.theme, placed: st.placed,
      highlight: selectedDecor ? decorKind(selectedDecor) : null
    });
    $('decor-hint').textContent = selectedDecor
      ? '「' + itemName(selectedDecor) + '」 놓을 자리를 누르세요'
      : '자리를 누르면 그 자리에 맞는 물건을 고를 수 있어요';
    var list = $('decor-list');
    list.innerHTML = '';
    if (decorTab === 'shop') {
      var gacha = document.createElement('div');
      gacha.className = 'gacha-banner';
      gacha.style.gridColumn = '1 / -1';
      gacha.innerHTML = '<div class="gb-left"><b>경품 뽑기</b><span>티켓 10장 · 아직 없는 장식 하나</span></div>' +
        '<button type="button" class="btn btn-sm btn-primary" id="btn-gacha">뽑기</button>';
      list.appendChild(gacha);
      gacha.querySelector('#btn-gacha').addEventListener('click', UI.doGacha);
    }
    if (decorTab === 'skin') {
      D.CAB_SKINS.forEach(function (sk) {
        list.appendChild(skinCard(sk, st));
      });
      var legends = D.ORDER.filter(function (id) { return st.legendary[id]; });
      if (legends.length) {
        var ld = document.createElement('div');
        ld.className = 'archive-note';
        ld.style.gridColumn = '1 / -1';
        ld.textContent = '전설 기록을 세운 기계는 황금 마감이 함께 열립니다.';
        list.appendChild(ld);
      }
      return;
    }
    var items = D.DECOR.filter(function (d) {
      if (decorTab === 'own' && st.unlocked.indexOf(d.id) < 0) return false;
      if (decorFilter !== 'all' && d.kind !== decorFilter) return false;
      return true;
    });
    if (!items.length) {
      list.innerHTML = '<p class="archive-note">아직 산 물건이 없습니다. 상점에서 티켓으로 바꾸세요.</p>';
      return;
    }
    items.forEach(function (item) {
      var owned = st.unlocked.indexOf(item.id) >= 0;
      var locked = item.tier > lv.tier;
      var card = document.createElement('div');
      card.className = 'decor-card' + (owned ? ' is-owned' : '') + (selectedDecor === item.id ? ' is-place' : '') + (locked ? ' is-locked' : '');
      card.innerHTML =
        '<canvas class="dc-art" width="120" height="90" data-decor="' + item.id + '"></canvas>' +
        '<div class="dc-top"><b>' + esc(item.name) + '</b><span class="dc-kind">' + kindName(item.kind) + '</span></div>' +
        '<p class="dc-desc">' + esc(item.desc) + '</p>' +
        '<div class="dc-foot">' +
        (owned ? '<span class="dc-own">보유</span>' : locked ? '<span class="dc-lock">Lv.' + item.tier + ' 해금</span>' : '<span class="dc-price">' + item.price + '</span>') +
        (owned
          ? '<button type="button" class="btn btn-sm" data-place="' + item.id + '">' + (selectedDecor === item.id ? '고르는 중' : '놓기') + '</button>'
          : '<button type="button" class="btn btn-sm" data-buy="' + item.id + '"' + (locked ? ' disabled' : '') + '>사기</button>') +
        '</div>';
      list.appendChild(card);
    });
    list.querySelectorAll('[data-buy]').forEach(function (b) {
      b.addEventListener('click', function () {
        var r = S.buy(b.getAttribute('data-buy'));
        if (r.ok) {
          w.ArcadeAudio.play('ticket');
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
    w.ArcadeAudio.play('levelup');
    UI.openSheet('<div style="text-align:center"><p style="font-family:var(--tiny);font-size:10px;color:var(--dim);margin:10px 0">뽑기 결과</p>' +
      '<canvas width="160" height="120" data-decor="' + item.id + '" style="width:160px;height:120px;image-rendering:pixelated;border:2px solid #000;background:#0a0d09"></canvas>' +
      '<h3 style="font-family:var(--title);font-size:16px;color:var(--amber2);margin:10px 0 4px">' + esc(item.name) + '</h3>' +
      '<p style="font-family:var(--tiny);font-size:10px;color:var(--dim);line-height:1.7">' + esc(item.desc) + '</p>' +
      '<div class="cd-btns"><button type="button" class="btn btn-primary" id="gacha-place">지금 놓기</button>' +
      '<button type="button" class="btn btn-ghost" data-sheet-close>닫기</button></div></div>');
    $('sheet-title').textContent = '뽑기';
    var pb = el.sheet.querySelector('#gacha-place');
    if (pb) pb.addEventListener('click', function () {
      selectedDecor = item.id; decorTab = 'shop'; UI.closeSheet(); UI.renderDecor();
      UI.toast('놓을 자리를 골라 주세요');
    });
    UI.refreshAll();
  };

  function itemName(id) {
    var n = '';
    D.DECOR.forEach(function (d) { if (d.id === id) n = d.name; });
    D.CAB_SKINS.forEach(function (d) { if (d.id === id) n = d.name; });
    return n;
  }
  function decorKind(id) {
    var k = null;
    D.DECOR.forEach(function (d) { if (d.id === id) k = d.kind; });
    return k;
  }
  function kindName(k) {
    return ({ sign: '간판', wall: '벽', floor: '바닥', ceiling: '천장', cabinet: '캐비닛' })[k] || k;
  }

  function skinCard(sk, st) {
    var card = document.createElement('div');
    var owned = st.unlocked.indexOf(sk.id) >= 0;
    var cur = (st.settings.skin || 'skin-stock') === sk.id;
    card.className = 'decor-card' + (owned ? ' is-owned' : '') + (cur ? ' is-place' : '');
    card.innerHTML = '<div class="dc-top"><b>' + esc(sk.name) + '</b><span class="dc-kind">캐비닛</span></div>' +
      '<p class="dc-desc">' + esc(sk.desc) + '</p>' +
      '<div class="dc-foot">' + (owned ? '<span class="dc-own">보유</span>' : '<span class="dc-price">' + sk.price + '</span>') +
      (owned ? '<button type="button" class="btn btn-sm" data-skin="' + sk.id + '"' + (cur ? ' disabled' : '') + '>' + (cur ? '적용중' : '적용') + '</button>'
        : '<button type="button" class="btn btn-sm" data-buyskin="' + sk.id + '"' + (sk.tier > S.levelInfo().tier ? ' disabled' : '') + '>사기</button>') +
      '</div>';
    card.querySelector('[data-skin]') && card.querySelector('[data-skin]').addEventListener('click', function () {
      st.settings.skin = sk.id; S.saveSoon(); UI.refreshAll(); w.ArcadeAudio.play('select');
    });
    card.querySelector('[data-buyskin]') && card.querySelector('[data-buyskin]').addEventListener('click', function () {
      var r = S.buy(sk.id);
      if (r.ok) { UI.toast('캐비닛 마감을 샀어요', 'good'); st.settings.skin = sk.id; S.saveSoon(); UI.refreshAll(); }
      else UI.toast(r.reason, 'bad');
    });
    return card;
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
        selectedDecor = null; w.ArcadeAudio.play('ticket');
        UI.toast('놓았어요'); UI.renderDecor(); UI.renderLobby();
      } else UI.toast('이 자리에는 놓을 수 없어요', 'bad');
      return;
    }
    if (st.placed[hit]) {
      var id = st.placed[hit];
      UI.openSheet('<div style="font-family:var(--tiny);font-size:10px;line-height:1.7;color:var(--ink2)">' +
        '<b style="color:var(--amber2)">' + esc(itemName(id)) + '</b>이(가) 이 자리에 있습니다.</div>' +
        '<div class="cd-btns"><button class="btn" data-swap>다른 물건으로 바꾸기</button>' +
        '<button class="btn btn-ghost" data-remove>치우기</button></div>');
      $('sheet-title').textContent = '자리';
      el.sheet.querySelector('[data-swap]').addEventListener('click', function () {
        S.place(hit, null); S.saveSoon(); UI.closeSheet(); UI.renderDecor();
        UI.toast('비웠어요. 상점에서 새로 골라 보세요');
      });
      el.sheet.querySelector('[data-remove]').addEventListener('click', function () {
        S.place(hit, null); UI.closeSheet(); UI.renderDecor(); UI.renderLobby(); w.ArcadeAudio.play('select');
      });
      return;
    }
    var kind = Art.SLOT_KIND[hit];
    var own = D.DECOR.filter(function (d) { return d.kind === kind && st.unlocked.indexOf(d.id) >= 0; });
    if (!own.length) {
      UI.toast(kindName(kind) + '에 놓을 물건이 없어요. 상점에서 사세요');
      decorTab = 'shop'; UI.renderDecor();
      return;
    }
    UI.openSheet('<p class="archive-note">' + kindName(kind) + ' 자리에 놓을 물건</p><div class="decor-list" style="grid-template-columns:repeat(2,1fr)">' +
      own.map(function (d) {
        return '<button type="button" class="decor-card" data-pick="' + d.id + '"><b>' + esc(d.name) + '</b><span class="dc-desc">' + esc(d.desc) + '</span></button>';
      }).join('') + '</div>');
    $('sheet-title').textContent = kindName(kind) + ' 고르기';
    el.sheet.querySelectorAll('[data-pick]').forEach(function (b) {
      b.addEventListener('click', function () {
        S.place(hit, b.getAttribute('data-pick'));
        UI.closeSheet(); UI.renderDecor(); UI.renderLobby(); w.ArcadeAudio.play('ticket');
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
    var pick = avail[Math.floor((d.getDate() + d.getMonth() * 3) % Math.max(1, avail.length))] || gameMeta('shooting');
    $('daily-reco').innerHTML =
      '<div class="dr-kicker">오늘의 추천</div>' +
      '<div class="dr-title">' + esc(pick.title) + '</div>' +
      '<p class="dr-line">' + esc(pick.tagline || pick.line) + '</p>' +
      '<div class="dr-foot"><button type="button" class="btn btn-primary" data-play="' + pick.id + '">한 판 하기</button>' +
      '<span style="font-family:var(--tiny);font-size:9px;color:var(--dim)">동전 1개</span></div>';
    $('daily-reco').querySelector('[data-play]').addEventListener('click', function () { w.ArcadeCore.play(pick.id); });

    var list = $('mission-list');
    list.innerHTML = '';
    var doneCount = 0;
    daily.missions.forEach(function (m) {
      var val = S.missionValue(m.type);
      var done = Math.min(val, m.need);
      var complete = val >= m.need;
      if (complete) doneCount++;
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
          w.ArcadeAudio.play('ticket');
          UI.toast('동전 ' + r.coins + ' · 티켓 ' + r.tickets + '을 받았어요', 'good');
          UI.refreshAll();
        }
      });
    });
    var streak = st.stats.streak || 0;
    $('streak-note').textContent = '연속 ' + streak + '일';
    $('streak-row').innerHTML = Array.apply(null, { length: 7 }).map(function (_, i) {
      var on = i < Math.min(7, streak);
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
    w.ArcadeAudio.play('levelup');
    UI.toast('보너스 동전 3개를 받았어요', 'good');
    UI.renderAll();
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
        if (post) { w.ArcadeAudio.play('select'); UI.renderArchive(); UI.toast('이야기를 올렸어요'); }
        else UI.toast('두 글자 이상 써 주세요', 'bad');
      });
      bindPosts(body);
    } else {
      var tips = st.posts.filter(function (p) { return p.kind === 'tip'; });
      var html2 = '<p class="archive-note">기계 옆에 붙어 있던 공략들. 직접 아는 것도 남길 수 있습니다.</p>';
      D.ORDER.forEach(function (id) {
        var g = gameMeta(id);
        var mine = tips.filter(function (p) { return p.game === id; });
        html2 += '<section class="tipcard"><div class="tipcard-head"><b>' + esc(g.title) + '</b><span>' + esc(g.genre) + '</span></div>' +
          '<ul>' + (g.tips && g.tips.length ? g.tips : (g.sticker && g.sticker.secrets) || []).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' +
          (mine.length ? '<div class="tipcard-user">' + mine.map(postHtml).join('') + '</div>' : '') + '</section>';
      });
      html2 += '<form class="board-form" id="tip-form"><div class="bf-row">' +
        '<select id="tip-game" class="rank-select">' + D.ORDER.map(function (id) { return '<option value="' + id + '">' + esc(gameMeta(id).title) + '</option>'; }).join('') + '</select>' +
        '<input class="initials" id="tip-name" maxlength="3" value="' + esc(st.initials) + '" aria-label="이니셜"></div>' +
        '<textarea id="tip-body" maxlength="220" placeholder="이 기계의 공략 한 줄"></textarea>' +
        '<div class="bf-row"><button type="submit" class="btn btn-sm btn-primary">공략 올리기</button>' +
        '<span style="font-family:var(--tiny);font-size:9px;color:var(--dim)">' + tips.length + '개의 공략</span></div></form>';
      body.innerHTML = html2;
      $('tip-form').addEventListener('submit', function (e) {
        e.preventDefault();
        var p = S.addPost($('tip-name').value, $('tip-body').value, 'tip', $('tip-game').value);
        if (p) { w.ArcadeAudio.play('select'); UI.renderArchive(); UI.toast('공략을 올렸어요'); }
        else UI.toast('두 글자 이상 써 주세요', 'bad');
      });
      bindPosts(body);
    }
  };

  function postHtml(p) {
    return '<article class="post" data-post="' + p.id + '">' +
      '<div class="post-head"><span class="post-name">' + esc(p.name) + '</span><span class="post-date">' + fmtDate(p.date) + '</span>' +
      (p.game ? '<span class="post-tag">' + esc(gameMeta(p.game).title) + '</span>' : '') + '</div>' +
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
          w.ArcadeAudio.play('button'); UI.renderArchive();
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
      sel.innerHTML = D.ORDER.map(function (id) { return '<option value="' + id + '">' + esc(gameMeta(id).title) + '</option>'; }).join('');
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
          '<span class="r-game">' + esc(gameMeta(r.game).title) + '</span>' +
          '<span class="r-score">' + num(r.score) + '</span></div>';
      }).join('') : '<div class="rank-empty">아직 기록이 없습니다. 첫 판을 남겨 보세요.</div>') + '</div>';

    var legends = D.ORDER.map(function (id) {
      var g = gameMeta(id), lg = st.legendary[id], top = S.worldTop(id);
      return '<div class="legend-item' + (lg ? ' is-on' : '') + '"><span class="legend-badge">' + (lg ? '전설' : '1위') + '</span>' +
        '<span style="flex:1">' + esc(g.title) + '</span>' +
        '<span>' + (lg ? esc(lg.title) : '최고 ' + num(top ? top.score : 0) + ' 넘으면 해금') + '</span></div>';
    }).join('');
    $('legend-panel').innerHTML = '<div class="panel-head"><h3>전설의 고수</h3><span style="font-family:var(--tiny);font-size:9px;color:var(--dim)">게임별 1위</span></div><div class="legend-list">' + legends + '</div>';
  };

  /* ── 설정 ─────────────────────────────────────────────── */
  UI.openSettings = function () {
    var st = S.get(), s = st.settings;
    UI.openSheet(
      '<div class="set-list">' +
      setRow('bgm', '배경음', '오락실 칩튠', s.bgm) +
      setRow('sfx', '효과음', '버튼, 동전, 폭발', s.sfx) +
      setRow('vibrate', '진동', '휴대폰에서만', s.vibrate) +
      setRow('crt', '주사선 필터', 'CRT 느낌', s.crt) +
      '<div class="set-row"><div class="set-label">시대 분위기<small>1998년 오락실 색감과 소리</small></div>' +
      '<div class="seg" data-seg="theme"><button data-v="modern" class="' + (s.theme !== '1998' ? 'is-on' : '') + '">지금</button><button data-v="1998" class="' + (s.theme === '1998' ? 'is-on' : '') + '">1998</button></div></div>' +
      '<div class="set-row"><div class="set-label">화면 비율<small>게임 화면 늘리기</small></div>' +
      '<div class="seg" data-seg="ratio"><button data-v="3:4" class="' + (s.ratio === '3:4' ? 'is-on' : '') + '">3:4</button><button data-v="4:3" class="' + (s.ratio === '4:3' ? 'is-on' : '') + '">4:3</button><button data-v="fill" class="' + (s.ratio === 'fill' ? 'is-on' : '') + '">꽉</button></div></div>' +
      '<div class="set-row"><div class="set-label">내 이니셜<small>랭킹에 남는 세 글자</small></div>' +
      '<input id="set-initials" maxlength="3" value="' + esc(st.initials) + '" style="width:70px;padding:4px;background:#080b07;border:1px solid var(--line2);color:var(--amber2);font-family:var(--mono);text-align:center;text-transform:uppercase;letter-spacing:.2em">' +
      '</div>' +
      '<div class="set-row"><div class="set-label">데이터<small>저장된 기록과 장식을 지웁니다</small></div><button type="button" class="btn btn-sm btn-danger" id="btn-reset">초기화</button></div>' +
      '</div>' +
      '<p class="sound-note" style="margin-top:10px">MY ARCADE · 저장은 이 기기 안에만 됩니다. 계정도, 서버도 없습니다.<br>게임 6종과 사운드는 전부 이 앱을 위해 새로 만들었습니다.</p>'
    );
    $('sheet-title').textContent = '설정';
    function sync() {
      Array.prototype.forEach.call(el.sheet.querySelectorAll('[data-toggle]'), function (b) {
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
    el.sheet.querySelectorAll('[data-seg]').forEach(function (seg) {
      seg.querySelectorAll('button').forEach(function (b) {
        b.addEventListener('click', function () {
          var key = seg.getAttribute('data-seg'), val = b.getAttribute('data-v'), st2 = S.get();
          if (key === 'theme') {
            st2.settings.theme = val;
            $('app').setAttribute('data-era', val);
            w.ArcadeAudio.setEra(val);
            UI.toast(val === '1998' ? '1998년으로 돌아갔습니다' : '지금으로 돌아왔습니다');
          } else {
            st2.settings.ratio = val;
            UI.applyRatio();
          }
          S.saveSoon();
          seg.querySelectorAll('button').forEach(function (x) { x.classList.toggle('is-on', x === b); });
        });
      });
    });
    var ini = el.sheet.querySelector('#set-initials');
    ini.addEventListener('change', function () {
      if (S.setInitials(ini.value)) { UI.toast('이니셜 저장'); UI.refreshAll(); }
      else UI.toast('영문 세 글자로', 'bad');
    });
    el.sheet.querySelector('#btn-reset').addEventListener('click', function () {
      UI.confirm('정말 지울까요?', '기록, 티켓, 장식, 게시글이 모두 사라집니다. 되돌릴 수 없습니다.', '지우기', true).then(function (ok) {
        if (ok) { S.resetAll(); UI.closeSheet(); UI.renderAll(); UI.toast('처음 상태로 돌아갔습니다'); }
      });
    });
  };

  function setRow(key, label, sub, on) {
    return '<div class="set-row"><div class="set-label">' + label + '<small>' + sub + '</small></div>' +
      '<button type="button" class="switch' + (on ? ' is-on' : '') + '" data-toggle="' + key + '" role="switch" aria-checked="' + (on ? 'true' : 'false') + '" aria-label="' + label + '"></button></div>';
  }

  UI.applyRatio = function () {
    var r = S.get().settings.ratio;
    var b = $('bezel');
    if (b) b.setAttribute('data-ratio', r);
    var btn = $('btn-ratio');
    if (btn) btn.textContent = '화면 ' + (r === 'fill' ? '꽉' : r);
  };

  /* ── 사운드 보드 ───────────────────────────────────────── */
  UI.openSoundBoard = function () {
    var list = w.ArcadeAudio.labels.map(function (l) {
      return '<button type="button" class="sound-btn" data-sfx="' + l[0] + '"><b>' + esc(l[1]) + '</b><span>' + esc(l[2]) + '</span></button>';
    }).join('');
    UI.openSheet('<p class="sound-note">직접 합성한 칩튠입니다. 눌러서 들어 보세요.<br>배경음은 로비와 게임에서 다르게 흐릅니다. 1998 모드에서는 조금 느려집니다.</p>' +
      '<div class="sound-list">' + list + '</div>' +
      '<div class="cd-btns" style="margin-top:10px"><button type="button" class="btn" id="bgm-toggle">배경음 ' + (S.get().settings.bgm ? '끄기' : '켜기') + '</button></div>');
    $('sheet-title').textContent = '오락실 소리 보관소';
    el.sheet.querySelectorAll('[data-sfx]').forEach(function (b) {
      b.addEventListener('click', function () { w.ArcadeAudio.init(); w.ArcadeAudio.play(b.getAttribute('data-sfx')); });
    });
    el.sheet.querySelector('#bgm-toggle').addEventListener('click', function () {
      var s = S.get().settings; s.bgm = !s.bgm; S.saveSoon();
      w.ArcadeAudio.setEnabled(s.bgm);
      this.textContent = '배경음 ' + (s.bgm ? '끄기' : '켜기');
      UI.renderHud();
    });
    S.get().settings.soundSeen = true; S.saveSoon();
  };

  /* ── 전체 ─────────────────────────────────────────────── */
  UI.renderAll = function () {
    UI.renderHud(); UI.renderLevel(); UI.renderLobby();
    if (current === 'decor') UI.renderDecor();
    if (current === 'daily') UI.renderDaily();
    if (current === 'archive') UI.renderArchive();
    if (current === 'rank') UI.renderRank();
  };

  UI.gameMeta = gameMeta;
  UI.availableGames = availableGames;
  UI.activeGames = activeGames;
  UI.num = num;
  UI.esc = esc;

  w.ArcadeUI = UI;
})(window);
