/* MY ARCADE — save / economy / ranking
   localStorage 하나에 전부 넣는다. 서버 없음, 계정 없음. */
(function (w) {
  'use strict';

  var D = w.ARCADE_DATA;
  var KEY = 'myarcade.save.v1';
  var SAVE_VER = 1;

  function todayKey(d) {
    var x = d ? new Date(d) : new Date();
    return x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate());
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function seasonKey() {
    var n = new Date(), y = n.getFullYear(), m = n.getMonth() + 1;
    var s = m === 12 ? 4 : m <= 2 ? 1 : m <= 5 ? 2 : m <= 8 ? 3 : 4;
    return y + ' 시즌' + s;
  }
  function daysAgo(n) {
    var d = new Date(); d.setDate(d.getDate() - n);
    return todayKey(d);
  }
  function hashStr(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

  function seedPosts() {
    var out = D.POSTS.map(function (p) {
      return { id: p.id, kind: 'memory', name: p.name, date: daysAgo(p.when), text: p.text, likes: p.likes || 0,
        comments: (p.comments || []).map(function (c, i) { return { id: p.id + '-c' + i, name: c.name, date: daysAgo(p.when), text: c.text }; }) };
    });
    (D.TIP_POSTS || []).forEach(function (p) {
      out.push({ id: p.id, kind: 'tip', game: p.game, name: p.name, date: daysAgo(p.when), text: p.text, likes: p.likes || 0,
        comments: (p.comments || []).map(function (c, i) { return { id: p.id + '-c' + i, name: c.name, date: daysAgo(p.when), text: c.text }; }) });
    });
    return out;
  }

  function seedRanks() {
    var season = seasonKey();
    var out = [];
    D.SEED_RANKS.forEach(function (e, i) {
      var today = i % 4 === 0;
      out.push({ initials: e.initials, game: e.game, score: e.score, date: today ? todayKey() : daysAgo(1 + (i % 9)), season: season, ts: Date.now() - (i + 1) * 3600000, seed: true });
    });
    return out;
  }

  function defaults() {
    return {
      v: SAVE_VER, coins: 5, tickets: 0, xp: 0, plays: 0, totalScore: 0,
      best: {}, legendary: {}, unlocked: ['skin-stock'], placed: {}, skins: {},
      settings: {
        bgm: true, sfx: true, vibrate: true, crt: true, ratio: '3:4', theme: 'modern',
        pad: { x: 0, y: 0, s: 1 }, btns: { x: 0, y: 0, s: 1 }, soundSeen: false
      },
      initials: 'AAA',
      daily: { date: '', freeClaim: false, missions: [], claimed: [], progress: {}, ticketsToday: 0 },
      stats: { streak: 0, lastFree: '', playsByGame: {}, maxCombo: 0, bosses: 0, noContinue: 0 },
      ranks: seedRanks(),
      posts: seedPosts(),
      achievements: [],
      seenTips: []
    };
  }

  var S = null, saveTimer = null;

  function merge(base, loaded) {
    if (!loaded || typeof loaded !== 'object') return base;
    if (loaded.v !== SAVE_VER) return base;
    // 얕은 병합으로 새 기본값이 빠지지 않게
    var out = base;
    Object.keys(loaded).forEach(function (k) {
      if (k === 'settings' || k === 'daily' || k === 'stats') {
        out[k] = Object.assign({}, base[k], loaded[k] || {});
        if (k === 'settings') out[k].pad = Object.assign({}, base.settings.pad, (loaded.settings || {}).pad || {});
        if (k === 'settings') out[k].btns = Object.assign({}, base.settings.btns, (loaded.settings || {}).btns || {});
      } else out[k] = loaded[k];
    });
    if (!out.ranks || !out.ranks.length) out.ranks = seedRanks();
    if (!out.posts || !out.posts.length) out.posts = seedPosts();
    return out;
  }

  function load() {
    if (S) return S;
    var raw = null;
    try { raw = w.localStorage.getItem(KEY); } catch (e) { raw = null; }
    var base = defaults();
    if (raw) {
      try { S = merge(base, JSON.parse(raw)); } catch (e) { S = base; }
    } else S = base;
    ensureDaily();
    return S;
  }

  function save() {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    try { w.localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { }
  }
  function saveSoon() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { saveTimer = null; save(); }, 180);
  }

  /* ── 레벨 ─────────────────────────────────────────────── */
  function levelInfo() {
    var st = load(), xp = st.xp, cur = D.LEVELS[0], next = null;
    for (var i = 0; i < D.LEVELS.length; i++) {
      if (xp >= D.LEVELS[i].xp) { cur = D.LEVELS[i]; next = D.LEVELS[i + 1] || null; }
    }
    return {
      lv: cur.lv, name: cur.name, tier: cur.tier, light: cur.light, desc: cur.desc,
      xp: xp, need: next ? next.xp : cur.xp, next: next,
      progress: next ? clamp((xp - cur.xp) / (next.xp - cur.xp), 0, 1) : 1
    };
  }

  function addXp(n) {
    var st = load(), before = levelInfo().lv;
    st.xp += Math.max(0, Math.round(n));
    var after = levelInfo().lv, unlocked = [];
    if (after > before) {
      unlocked = refreshUnlocks();
      st.coins += 3 * (after - before);
      st.tickets += 2 * (after - before);
      saveSoon();
    } else saveSoon();
    return { leveled: after > before, from: before, to: after, unlocked: unlocked };
  }

  function refreshUnlocks() {
    // 레벨은 '살 수 있는 권리'만 연다. 물건은 티켓으로 산다.
    var lv = levelInfo().tier, got = [];
    D.DECOR.forEach(function (d) { if (d.tier === lv) got.push(d.id); });
    D.CAB_SKINS.forEach(function (d) { if (d.tier === lv) got.push(d.id); });
    saveSoon();
    return got;
  }

  /* ── 재화 ─────────────────────────────────────────────── */
  function addCoins(n) { load().coins = Math.max(0, load().coins + n); saveSoon(); }
  function spendCoins(n) {
    var st = load(); if (st.coins < n) return false;
    st.coins -= n; saveSoon(); return true;
  }
  function addTickets(n) {
    var st = load(); st.tickets = Math.max(0, st.tickets + n); st.daily.ticketsToday += n; saveSoon();
  }
  function spendTickets(n) {
    var st = load(); if (st.tickets < n) return false;
    st.tickets -= n; saveSoon(); return true;
  }

  /* ── 일일 ─────────────────────────────────────────────── */
  function ensureDaily() {
    var st = load(), tk = todayKey();
    if (st.daily.date === tk) return st.daily;
    var seed = hashStr(tk), pool = D.MISSIONS.slice();
    var picked = [];
    for (var i = 0; i < 3 && pool.length; i++) {
      var idx = (seed + i * 7) % pool.length;
      picked.push(pool.splice(idx, 1)[0]);
    }
    st.daily = {
      date: tk, freeClaim: false,
      missions: picked.map(function (m) { return { id: m.id, need: m.need, label: m.label, reward: m.reward, type: missionType(m.id) }; }),
      claimed: [], progress: {}, ticketsToday: 0
    };
    saveSoon();
    return st.daily;
  }

  function missionType(id) {
    if (id === 'm-play3') return 'plays';
    if (id === 'm-score10000' || id === 'm-score20000' || id === 'm-score5000') return 'bestScore';
    if (id === 'm-combo8') return 'maxCombo';
    if (id === 'm-nocontinue') return 'noContinue';
    if (id === 'm-boss') return 'boss';
    if (id === 'm-twogames') return 'games';
    if (id === 'm-tickets5') return 'tickets';
    if (id === 'm-cabinet') return 'decor';
    return 'plays';
  }

  function missionValue(type) {
    var st = load(), p = st.daily.progress;
    if (type === 'tickets') return st.daily.ticketsToday;
    if (type === 'games') return (p.games || []).length;
    if (type === 'decor') return Object.keys(st.placed).length;
    return p[type] || 0;
  }
  function missionDone(m) { return missionValue(m.type) >= m.need; }

  function recordRun(run) {
    // run: {game, score, continues, maxCombo, bossKills, stage, initials}
    var st = load(); ensureDaily();
    var p = st.daily.progress;
    p.plays = (p.plays || 0) + 1;
    p.bestScore = Math.max(p.bestScore || 0, run.score || 0);
    p.maxCombo = Math.max(p.maxCombo || 0, run.maxCombo || 0);
    if (!run.continues) p.noContinue = (p.noContinue || 0) + 1;
    p.boss = (p.boss || 0) + (run.bossKills || 0);
    p.games = p.games || [];
    if (p.games.indexOf(run.game) < 0) p.games.push(run.game);

    st.plays += 1;
    st.totalScore += run.score || 0;
    st.stats.playsByGame[run.game] = (st.stats.playsByGame[run.game] || 0) + 1;
    st.stats.maxCombo = Math.max(st.stats.maxCombo || 0, run.maxCombo || 0);
    st.stats.bosses = (st.stats.bosses || 0) + (run.bossKills || 0);
    if (!run.continues) st.stats.noContinue = (st.stats.noContinue || 0) + 1;

    var prevBest = st.best[run.game] || 0;
    var isBest = (run.score || 0) > prevBest;
    if (isBest) st.best[run.game] = run.score;

    var tickets = Math.max(run.score >= 1200 ? 1 : 0, Math.floor((run.score || 0) / 1800)) + (run.bossKills || 0) * 2;
    if (tickets) addTickets(tickets);
    var xp = 10 + Math.min(140, Math.floor((run.score || 0) / 350)) + (run.bossKills || 0) * 8;
    var lvl = addXp(xp);
    saveSoon();
    return { isBest: isBest, prevBest: prevBest, tickets: tickets, xp: xp, level: lvl };
  }

  function claimMission(id) {
    var st = load(), m = null;
    st.daily.missions.forEach(function (x) { if (x.id === id) m = x; });
    if (!m || st.daily.claimed.indexOf(id) >= 0 || !missionDone(m)) return null;
    st.daily.claimed.push(id);
    st.coins += m.reward.coins || 0;
    st.tickets += m.reward.tickets || 0;
    st.daily.ticketsToday += m.reward.tickets || 0;
    saveSoon();
    return m.reward;
  }
  function allMissionsClaimed() {
    var st = load(); return st.daily.missions.length > 0 && st.daily.claimed.length >= st.daily.missions.length;
  }

  function claimDailyCoins() {
    var st = load(), tk = todayKey();
    if (st.daily.freeClaim || st.daily.date !== tk) return null;
    var streak = 1;
    if (st.stats.lastFree === daysAgo(1)) streak = (st.stats.streak || 1) + 1;
    st.stats.streak = streak;
    st.stats.lastFree = tk;
    st.daily.freeClaim = true;
    var amount = 5 + Math.min(3, streak - 1);
    st.coins += amount;
    st.daily.freeClaimAt = Date.now();
    saveSoon();
    return { coins: amount, streak: streak };
  }

  /* ── 랭킹 ─────────────────────────────────────────────── */
  function addRank(entry) {
    var st = load();
    var e = { initials: (entry.initials || st.initials || 'ACE').toUpperCase().slice(0, 3), game: entry.game, score: entry.score | 0,
      date: todayKey(), season: seasonKey(), ts: Date.now(), mine: true };
    st.ranks.push(e);
    st.initials = e.initials;
    if (st.ranks.length > 600) st.ranks = st.ranks.slice(-600);
    saveSoon();
    return e;
  }

  function ranks(filter) {
    var st = load(), f = filter || {};
    var list = st.ranks.filter(function (r) {
      if (f.game && r.game !== f.game) return false;
      if (f.today && r.date !== todayKey()) return false;
      if (f.season && r.season !== seasonKey()) return false;
      return true;
    });
    var seen = {};
    list.sort(function (a, b) { return b.score - a.score; });
    list = list.filter(function (r) {
      var k = r.initials + '|' + r.game;
      if (seen[k]) return false; seen[k] = 1; return true;
    });
    return list.slice(0, f.limit || 10);
  }

  function worldTop(game) {
    var list = ranks({ game: game, limit: 1 });
    return list.length ? list[0] : null;
  }

  function legendCheck(game, score) {
    var top = worldTop(game);
    if (!top) return false;
    var st = load();
    // 씨앗 기록보다 높고, 내 기록 중 최고일 때만
    if (score > top.score && !st.legendary[game]) {
      st.legendary[game] = { score: score, date: todayKey(), title: D.LEGEND_TITLES[game] || '전설의 고수' };
      st.unlocked.push('legend-' + game);
      st.coins += 4;
      st.tickets += 4;
      saveSoon();
      return true;
    }
    return false;
  }

  /* ── 장식 ─────────────────────────────────────────────── */
  function owns(id) { return load().unlocked.indexOf(id) >= 0; }
  function buy(id) {
    var st = load(), item = null;
    D.DECOR.forEach(function (d) { if (d.id === id) item = d; });
    D.CAB_SKINS.forEach(function (d) { if (d.id === id) item = d; });
    if (!item) return { ok: false, reason: '없는 물건' };
    if (owns(id)) return { ok: false, reason: '이미 있음' };
    if (item.tier > levelInfo().tier) return { ok: false, reason: '레벨이 모자람' };
    if (st.tickets < item.price) return { ok: false, reason: '티켓이 모자람' };
    st.tickets -= item.price;
    st.unlocked.push(id);
    saveSoon();
    return { ok: true, item: item };
  }

  function slotKind(id) {
    var item = null;
    D.DECOR.forEach(function (d) { if (d.id === id) item = d; });
    return item ? item.kind : null;
  }

  function place(slot, id) {
    var st = load();
    if (id == null) { delete st.placed[slot]; saveSoon(); return true; }
    if (!owns(id)) return false;
    var kind = slotKind(id), need = w.ArcadeArt.SLOT_KIND[slot];
    if (!kind || kind !== need) return false;
    // 같은 아이템이 다른 슬롯에 있으면 옮긴다
    Object.keys(st.placed).forEach(function (k) { if (st.placed[k] === id) delete st.placed[k]; });
    st.placed[slot] = id;
    saveSoon();
    return true;
  }

  function gacha() {
    var st = load(), lv = levelInfo().tier;
    var pool = D.DECOR.filter(function (d) { return d.tier <= lv && !owns(d.id); });
    if (!pool.length) return null;
    if (st.tickets < 10) return { need: 10 };
    st.tickets -= 10;
    var pick = pool[Math.floor(Math.random() * pool.length)];
    st.unlocked.push(pick.id);
    saveSoon();
    return pick;
  }

  /* ── 게시판 ───────────────────────────────────────────── */
  function addPost(name, text, kind, game) {
    var st = load(), t = (text || '').trim().slice(0, 220);
    if (t.length < 2) return null;
    var initials = (name || st.initials || 'AAA').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3) || 'AAA';
    var post = { id: 'p' + Date.now(), kind: kind || 'memory', game: game || null, name: initials, date: todayKey(), text: t, likes: 0, comments: [], mine: true };
    st.posts.unshift(post);
    saveSoon();
    return post;
  }
  function addComment(postId, name, text) {
    var st = load(), t = (text || '').trim().slice(0, 140);
    if (t.length < 1) return null;
    var post = null;
    st.posts.forEach(function (p) { if (p.id === postId) post = p; });
    if (!post) return null;
    var initials = (name || st.initials || 'AAA').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3) || 'AAA';
    var c = { id: 'c' + Date.now() + Math.floor(Math.random() * 99), name: initials, date: todayKey(), text: t, mine: true };
    post.comments.push(c);
    saveSoon();
    return c;
  }
  function likePost(postId) {
    var st = load(), post = null;
    st.posts.forEach(function (p) { if (p.id === postId) post = p; });
    if (!post || post.liked) return;
    post.liked = true; post.likes = (post.likes || 0) + 1; saveSoon();
  }

  function setInitials(v) {
    var s = (v || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
    if (!s) return false;
    load().initials = s; saveSoon(); return true;
  }

  function resetAll() {
    S = defaults(); ensureDaily(); save();
  }

  w.ArcadeStore = {
    get: load, save: save, saveSoon: saveSoon,
    levelInfo: levelInfo, addXp: addXp, refreshUnlocks: refreshUnlocks,
    addCoins: addCoins, spendCoins: spendCoins, addTickets: addTickets, spendTickets: spendTickets,
    ensureDaily: ensureDaily, missionValue: missionValue, missionDone: missionDone,
    recordRun: recordRun, claimMission: claimMission, allMissionsClaimed: allMissionsClaimed,
    claimDailyCoins: claimDailyCoins,
    addRank: addRank, ranks: ranks, worldTop: worldTop, legendCheck: legendCheck,
    owns: owns, buy: buy, place: place, gacha: gacha, slotKind: slotKind,
    addPost: addPost, addComment: addComment, likePost: likePost, setInitials: setInitials,
    resetAll: resetAll, todayKey: todayKey, seasonKey: seasonKey
  };
})(window);
