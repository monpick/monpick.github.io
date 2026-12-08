/* MY ARCADE — audio
   Web Audio로 직접 합성하는 칩튠. 외부 음원 파일 없음.
   모든 멜로디는 이 앱을 위해 새로 만든 것이다. */
(function (w) {
  'use strict';

  var ctx = null, master = null, sfxBus = null, musicBus = null, noiseBuf = null;
  var armed = false;
  var musicTimer = null, track = null, want = 'lobby', hours = 'open', step = 0, nextTime = 0, tempo = 104, enabled = true, era = 'modern';
  var T = {};

  function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }

  function unlock() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    if (!ctx) return;
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
    try {
      var sb = ctx.createBuffer(1, 1, 22050);
      var src = ctx.createBufferSource();
      src.buffer = sb;
      src.connect(ctx.destination);
      src.start(0);
    } catch (e) {}
  }

  function ensure() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    if (ctx) { if (ctx.state === 'suspended') unlock(); return true; }
    var AC = w.AudioContext || w.webkitAudioContext;
    if (!AC) return false;
    try { ctx = new AC(); } catch (e) { return false; }
    master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.85; sfxBus.connect(master);
    musicBus = ctx.createGain(); musicBus.gain.value = 0; musicBus.connect(master);
    var len = Math.floor(ctx.sampleRate * 0.4);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    unlock();
    return true;
  }

  function tone(freq, dur, type, vol, when, slideTo, dest) {
    if (!ctx) return;
    var t0 = when || ctx.currentTime;
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol == null ? 0.18 : vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dest || sfxBus || master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol, when, hp) {
    if (!ctx) return;
    var t0 = when || ctx.currentTime;
    var src = ctx.createBufferSource(); src.buffer = noiseBuf;
    var g = ctx.createGain(), f = ctx.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = hp || 800;
    g.gain.setValueAtTime(vol == null ? 0.15 : vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(sfxBus || master);
    src.start(t0); src.stop(t0 + dur);
  }

  var SFX = {
    coin: function () {
      var t = ctx.currentTime;
      tone(988, 0.07, 'square', 0.16, t);
      tone(1319, 0.16, 'square', 0.14, t + 0.07);
      tone(1976, 0.1, 'triangle', 0.08, t + 0.07);
    },
    start: function () {
      var t = ctx.currentTime, seq = [60, 64, 67, 72, 67, 72, 76];
      seq.forEach(function (n, i) { tone(midi(n), 0.09, 'square', 0.13, t + i * 0.07); });
      tone(152, 0.4, 'triangle', 0.12, t);
    },
    button: function () { tone(660, 0.035, 'square', 0.1); tone(990, 0.03, 'square', 0.05, ctx.currentTime + 0.02); },
    select: function () { tone(523, 0.05, 'square', 0.11); tone(784, 0.07, 'square', 0.09, ctx.currentTime + 0.05); },
    hit: function () { noise(0.06, 0.13, null, 1200); tone(180, 0.05, 'square', 0.1, null, 90); },
    explode: function () { noise(0.3, 0.22, null, 300); tone(110, 0.25, 'sawtooth', 0.1, null, 40); },
    combo: function () {
      var t = ctx.currentTime, seq = [72, 76, 79, 84];
      seq.forEach(function (n, i) { tone(midi(n), 0.06, 'square', 0.1, t + i * 0.045); });
    },
    powerup: function () { var t = ctx.currentTime; for (var i = 0; i < 6; i++) tone(midi(64 + i * 3), 0.05, 'square', 0.09, t + i * 0.04); },
    bosswarn: function () {
      var t = ctx.currentTime;
      for (var i = 0; i < 3; i++) { tone(midi(45), 0.16, 'sawtooth', 0.14, t + i * 0.34); tone(midi(46), 0.16, 'sawtooth', 0.1, t + i * 0.34); }
    },
    gameover: function () {
      var t = ctx.currentTime, seq = [67, 63, 60, 55];
      seq.forEach(function (n, i) { tone(midi(n), 0.26, 'triangle', 0.13, t + i * 0.2); });
      tone(midi(43), 0.9, 'sine', 0.1, t + 0.8);
    },
    ticket: function () { var t = ctx.currentTime; tone(1319, 0.06, 'triangle', 0.1, t); tone(1760, 0.12, 'triangle', 0.1, t + 0.06); },
    levelup: function () {
      var t = ctx.currentTime, seq = [60, 64, 67, 72, 76, 79, 84];
      seq.forEach(function (n, i) { tone(midi(n), 0.12, 'square', 0.12, t + i * 0.09); });
    },
    continue: function () { var t = ctx.currentTime; tone(midi(55), 0.12, 'square', 0.12, t); tone(midi(62), 0.12, 'square', 0.1, t + 0.14); tone(midi(67), 0.2, 'square', 0.1, t + 0.28); },
    clear: function () {
      var t = ctx.currentTime, seq = [72, 76, 79, 84, 79, 84, 88];
      seq.forEach(function (n, i) { tone(midi(n), 0.13, 'square', 0.13, t + i * 0.1); });
    },
    tick: function () { tone(1200, 0.025, 'square', 0.07); },
    deny: function () { tone(200, 0.12, 'square', 0.12, null, 140); },
    drag: function () { tone(440, 0.02, 'triangle', 0.05); },
    /* 동전이 슬롯으로 떨어질 때 — 짤랑 */
    insert: function () {
      var t = ctx.currentTime;
      tone(1760, 0.05, 'triangle', 0.12, t);
      tone(2349, 0.07, 'triangle', 0.09, t + 0.05);
      tone(1319, 0.05, 'square', 0.08, t + 0.12);
      tone(2093, 0.16, 'triangle', 0.1, t + 0.18);
      noise(0.09, 0.06, t + 0.02, 2600);
    },
    /* PRESS START */
    press: function () {
      var t = ctx.currentTime, seq = [72, 79, 84, 91];
      seq.forEach(function (n, i) { tone(midi(n), 0.08, 'square', 0.12, t + i * 0.05); });
    },
    dodge: function () { tone(520, 0.09, 'triangle', 0.1, null, 900); noise(0.06, 0.05, null, 1800); },
    focus: function () { tone(880, 0.04, 'sine', 0.06); },
    hold: function () { tone(392, 0.06, 'square', 0.09); tone(523, 0.06, 'square', 0.08, ctx.currentTime + 0.06); }
  };

  var LABELS = [
    ['coin', '동전 투입', '교환기에서 동전이 떨어질 때'],
    ['start', '게임 시작', 'INSERT COIN 뒤에 울리는 그 소리'],
    ['button', '버튼', 'A/B/C를 누를 때'],
    ['select', '메뉴 선택', '화면을 고를 때'],
    ['hit', '타격', '주먹이 들어갈 때'],
    ['explode', '폭발', '적이나 내 기체가 터질 때'],
    ['combo', '콤보', '연쇄가 이어질 때'],
    ['powerup', '파워업', '아이템을 먹었을 때'],
    ['bosswarn', '보스 경고', '보스가 등장하기 전'],
    ['gameover', '게임 오버', '잔기가 다 떨어졌을 때'],
    ['ticket', '티켓', '보상 티켓을 받을 때'],
    ['levelup', '레벨 업', '오락실 등급이 오를 때'],
    ['continue', '컨티뉴', '이어하기를 결정했을 때'],
    ['clear', '스테이지 클리어', '한 구간을 넘겼을 때'],
    ['tick', '카운트', '컨티뉴 9초가 줄어들 때'],
    ['deny', '거절', '코인이 모자랐을 때'],
    ['insert', '동전 떨어짐', '100원을 넣었을 때'],
    ['press', 'PRESS START', '시작 버튼이 켜질 때']
  ];

  /* ── 배경음 ───────────────────────────────────────────────
     네 가지 모두 장조·밝은 칩튠. 8분음표 1칸 = step.
     lead/bass: [step, midi, length] · chord: [step, [midi...], length] */
  var TRACKS = {
    /* ① 아케이드 팝 — C major, 120 BPM, 통통 튀는 신스팝 */
    t1: {
      name: 'ARCADE POP', bpm: 120, len: 32, leadType: 'square',
      lead: [
        [0, 79, 1], [1, 76, 1], [2, 72, 2], [4, 76, 1], [5, 79, 1], [6, 84, 2],
        [8, 83, 1], [9, 79, 1], [10, 74, 2], [12, 79, 1], [13, 83, 1], [14, 86, 2],
        [16, 84, 1], [17, 81, 1], [18, 76, 2], [20, 81, 1], [21, 84, 1], [22, 88, 2],
        [24, 86, 1], [25, 84, 1], [26, 81, 2], [28, 79, 2], [30, 76, 2]
      ],
      bass: [
        [0, 36, 2], [2, 48, 2], [4, 43, 2], [6, 48, 2], [8, 43, 2], [10, 55, 2], [12, 43, 2], [14, 55, 2],
        [16, 45, 2], [18, 57, 2], [20, 45, 2], [22, 57, 2], [24, 41, 2], [26, 53, 2], [28, 41, 2], [30, 53, 2]
      ],
      chord: [
        [2, [60, 64, 67], 1], [6, [60, 64, 67], 1], [10, [55, 59, 62], 1], [14, [55, 59, 62], 1],
        [18, [57, 60, 64], 1], [22, [57, 60, 64], 1], [26, [53, 57, 60], 1], [30, [53, 57, 60], 1]
      ],
      kick: [0, 4, 8, 12, 16, 20, 24, 28],
      hat: [2, 6, 10, 14, 18, 22, 26, 30]
    },
    /* ② 하이퍼 슈팅 — G major, 148 BPM, 달리는 16비트 */
    t2: {
      name: 'HYPER SHOT', bpm: 148, len: 32, leadType: 'square',
      lead: [
        [0, 79, 1], [1, 83, 1], [2, 86, 1], [3, 91, 1], [4, 86, 1], [5, 83, 1], [6, 79, 1], [7, 83, 1],
        [8, 81, 1], [9, 84, 1], [10, 88, 1], [11, 93, 1], [12, 88, 1], [13, 84, 1], [14, 81, 1], [15, 84, 1],
        [16, 83, 1], [17, 86, 1], [18, 90, 1], [19, 93, 1], [20, 90, 1], [21, 86, 1], [22, 83, 1], [23, 86, 1],
        [24, 84, 1], [25, 88, 1], [26, 91, 1], [27, 96, 1], [28, 91, 1], [29, 88, 1], [30, 84, 1], [31, 88, 1]
      ],
      bass: [
        [0, 43, 2], [2, 55, 2], [4, 43, 1], [5, 43, 1], [6, 55, 2],
        [8, 38, 2], [10, 50, 2], [12, 38, 1], [13, 38, 1], [14, 50, 2],
        [16, 40, 2], [18, 52, 2], [20, 40, 1], [21, 40, 1], [22, 52, 2],
        [24, 36, 2], [26, 48, 2], [28, 36, 1], [29, 36, 1], [30, 48, 2]
      ],
      chord: [
        [0, [59, 62, 67], 1], [4, [59, 62, 67], 1], [8, [50, 54, 57], 1], [12, [50, 54, 57], 1],
        [16, [52, 55, 59], 1], [20, [52, 55, 59], 1], [24, [48, 52, 55], 1], [28, [48, 52, 55], 1]
      ],
      kick: [0, 4, 8, 12, 16, 20, 24, 28],
      hat: [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25, 27, 29, 31]
    },
    /* ③ 시티 1998 — F major, 106 BPM, 따뜻한 시티팝 그루브 */
    t3: {
      name: 'CITY 1998', bpm: 106, len: 32, leadType: 'triangle',
      lead: [
        [0, 77, 2], [2, 81, 2], [4, 84, 3], [7, 81, 1], [8, 79, 2], [10, 76, 2], [12, 74, 4],
        [16, 77, 2], [18, 81, 2], [20, 86, 3], [23, 84, 1], [24, 81, 2], [26, 79, 2], [28, 76, 4]
      ],
      bass: [
        [0, 41, 4], [4, 48, 4], [8, 38, 4], [12, 45, 4], [16, 43, 4], [20, 50, 4], [24, 36, 4], [28, 43, 4]
      ],
      chord: [
        [0, [65, 69, 72, 76], 6], [8, [62, 65, 69, 72], 6], [16, [67, 70, 74, 77], 6], [24, [60, 64, 67, 71], 6]
      ],
      kick: [0, 8, 16, 24],
      hat: [4, 6, 12, 14, 20, 22, 28, 30]
    },
    /* ④ 펑키 레트로 — D major, 114 BPM, 통통 튀는 펑크 */
    t4: {
      name: 'FUNKY RETRO', bpm: 114, len: 32, leadType: 'square',
      lead: [
        [0, 74, 1], [1, 78, 1], [2, 81, 2], [4, 78, 1], [5, 74, 1], [6, 81, 2],
        [8, 83, 1], [9, 86, 1], [10, 83, 2], [12, 78, 2], [14, 74, 2],
        [16, 76, 1], [17, 79, 1], [18, 83, 2], [20, 86, 2], [22, 83, 2],
        [24, 81, 1], [25, 78, 1], [26, 74, 2], [28, 81, 2], [30, 86, 2]
      ],
      bass: [
        [0, 38, 1], [1, 38, 1], [3, 50, 1], [4, 38, 2], [6, 45, 2],
        [8, 45, 1], [9, 45, 1], [11, 57, 1], [12, 45, 2], [14, 52, 2],
        [16, 47, 1], [17, 47, 1], [19, 59, 1], [20, 47, 2], [22, 54, 2],
        [24, 43, 1], [25, 43, 1], [27, 55, 1], [28, 43, 2], [30, 50, 2]
      ],
      chord: [
        [2, [62, 66, 69], 1], [6, [62, 66, 69], 1], [10, [57, 61, 64], 1], [14, [57, 61, 64], 1],
        [18, [59, 62, 66], 1], [22, [59, 62, 66], 1], [26, [55, 59, 62], 1], [30, [55, 59, 62], 1]
      ],
      kick: [0, 4, 8, 12, 16, 20, 24, 28],
      hat: [2, 6, 10, 14, 18, 22, 26, 30]
    }
  };

  var BGM_OPTIONS = [
    { id: 'auto', name: '자동', desc: '화면과 시간대에 맞춰 바뀐다' },
    { id: '1', name: '아케이드 팝', desc: 'C장조 120 · 경쾌한 신스팝' },
    { id: '2', name: '하이퍼 슈팅', desc: 'G장조 148 · 달리는 비트' },
    { id: '3', name: '시티 1998', desc: 'F장조 106 · 따뜻한 시티팝' },
    { id: '4', name: '펑키 레트로', desc: 'D장조 114 · 통통 튀는 펑크' }
  ];
  var bgmChoice = 'auto';

  function voice(n, dur, vol, type, when) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(midi(n), when);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(vol, when + 0.01);
    g.gain.setValueAtTime(vol, Math.max(when + 0.02, when + dur * 0.55));
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g); g.connect(musicBus);
    o.start(when); o.stop(when + dur + 0.03);
  }

  function drum(when, kind) {
    if (!ctx) return;
    var o = ctx.createOscillator(), g = ctx.createGain();
    if (kind === 'kick') {
      o.type = 'sine';
      o.frequency.setValueAtTime(130, when);
      o.frequency.exponentialRampToValueAtTime(46, when + 0.11);
      g.gain.setValueAtTime(0.2, when);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.15);
      o.connect(g); g.connect(musicBus); o.start(when); o.stop(when + 0.17);
      return;
    }
    var nn = ctx.createBufferSource(); nn.buffer = noiseBuf;
    var ng = ctx.createGain(), nf = ctx.createBiquadFilter();
    nf.type = 'highpass'; nf.frequency.value = 6200;
    ng.gain.setValueAtTime(0.016, when);
    ng.gain.exponentialRampToValueAtTime(0.0001, when + 0.035);
    nn.connect(nf); nf.connect(ng); ng.connect(musicBus);
    nn.start(when); nn.stop(when + 0.04);
  }

  function schedule() {
    if (!ctx || !track) return;
    var data = TRACKS[track] || TRACKS.t1;
    var stepDur = 60 / data.bpm / 2; // 8분음표
    while (nextTime < ctx.currentTime + 0.5) {
      var s = step % data.len;
      (data.lead || []).forEach(function (e) {
        if (e[0] === s) voice(e[1], e[2] * stepDur * 0.95, 0.05, data.leadType || 'square', nextTime);
      });
      (data.bass || []).forEach(function (e) {
        if (e[0] === s) voice(e[1], e[2] * stepDur * 0.9, 0.055, 'triangle', nextTime);
      });
      (data.chord || []).forEach(function (e) {
        if (e[0] === s) e[1].forEach(function (n) { voice(n, e[2] * stepDur * 0.8, 0.022, 'triangle', nextTime); });
      });
      if (data.kick && data.kick.indexOf(s) >= 0) drum(nextTime, 'kick');
      if (data.hat && data.hat.indexOf(s) >= 0) drum(nextTime, 'hat');
      nextTime += stepDur; step++;
    }
  }

  function startLoop() {
    if (musicTimer || !ctx || !armed) return;
    nextTime = ctx.currentTime + 0.08; step = 0;
    musicBus.gain.cancelScheduledValues(ctx.currentTime);
    musicBus.gain.setValueAtTime(0.0001, ctx.currentTime);
    musicBus.gain.exponentialRampToValueAtTime(0.42, ctx.currentTime + 0.6);
    schedule();
    musicTimer = setInterval(schedule, 120);
  }
  function stopLoop() {
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
    if (ctx && musicBus) {
      musicBus.gain.cancelScheduledValues(ctx.currentTime);
      musicBus.gain.setValueAtTime(musicBus.gain.value, ctx.currentTime);
      musicBus.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.3);
    }
  }

  /* 자동 모드: 화면·시간대에 맞춰 ①~④ 중 고른다 */
  function resolveTrack() {
    if (bgmChoice !== 'auto') return 't' + bgmChoice;
    if (want === 'game') return 't2';
    if (era === '1998') return 't4';
    if (hours === 'late') return 't3';
    if (hours === 'closed') return 't3';
    return 't1';
  }

  var API = {
    init: function () { armed = true; var ok = ensure(); if (ok) { unlock(); API.setEnabled(API.isEnabled()); } return ok; },
    isEnabled: function () { return enabled; },
    setEnabled: function (on) {
      enabled = !!on;
      if (!enabled) { stopLoop(); return; }
      if (track) startLoop();
    },
    play: function (name) {
      if (!armed) return;                  // 첫 터치 전에는 소리 장치를 열지 않는다
      if (!ensure()) return;
      var f = SFX[name]; if (f) { try { f(); } catch (e) { } }
    },
    setEra: function (e) {
      era = e === '1998' ? '1998' : 'modern';
      if (want === 'lobby') { track = null; API.setTrack('lobby'); }
    },
    /* 영업 중 / 심야 / 마감 — 로비 배경음이 함께 바뀐다 */
    setHours: function (h) {
      var next = h === 'late' || h === 'closed' ? h : 'open';
      if (hours === next) return;
      hours = next;
      if (want === 'lobby') { track = null; API.setTrack('lobby'); }
    },
    getHours: function () { return hours; },
    setTrack: function (name) {
      want = name === 'game' ? 'game' : 'lobby';
      var target = resolveTrack();
      if (track === target) return;
      track = target;
      if (!enabled || !track) { stopLoop(); return; }
      if (!ensure()) return;
      stopLoop();
      // stopLoop가 페이드아웃을 예약하므로 다음 틱에 새로 시작
      setTimeout(function () { if (track && enabled) startLoop(); }, 300);
    },
    getTrack: function () { return want; },
    /* ── 배경음 선택 (①②③④ / 자동) ── */
    bgmOptions: BGM_OPTIONS,
    getBgm: function () { return bgmChoice; },
    setBgm: function (id) {
      id = String(id);
      if (!/^(auto|[1-4])$/.test(id)) id = 'auto';
      bgmChoice = id;
      var target = resolveTrack();
      if (!enabled) { track = target; return target; }
      track = target;
      if (!ensure()) return target;
      stopLoop();
      setTimeout(function () { if (track && enabled && armed) startLoop(); }, 120);
      return target;
    },
    /* 앱이 백그라운드로 갈 때 / 돌아올 때 */
    suspend: function () { stopLoop(); },
    resume: function () {
      if (!enabled) return;
      if (!ctx) return;
      unlock();
      if (!musicTimer && track) startLoop();
    },
    labels: LABELS,
    tone: tone,
    muted: function () { stopLoop(); }
  };

  ['touchstart', 'touchend', 'pointerdown', 'click'].forEach(function (ev) {
    w.addEventListener(ev, function () {
      if (!armed) API.init();
      else if (ctx && ctx.state === 'suspended') unlock();
    }, { capture: true, passive: true });
  });

  w.ArcadeAudio = API;
})(window);
