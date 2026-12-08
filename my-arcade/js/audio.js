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

  /* ── 배경음 ─────────────────────────────────────────────── */
  // 각 트랙: [step, midi, length(step), voice]
  var TRACKS = {
    lobby: {
      tempo: 96, len: 64,
      lead: [
        [0, 76, 2], [2, 79, 2], [4, 81, 2], [6, 79, 2], [8, 76, 4], [12, 72, 2], [14, 74, 2],
        [16, 76, 2], [18, 79, 2], [20, 83, 2], [22, 81, 2], [24, 79, 6], [30, 76, 2],
        [32, 74, 2], [34, 76, 2], [36, 79, 4], [40, 81, 2], [42, 79, 2], [44, 76, 4],
        [48, 72, 2], [50, 74, 2], [52, 76, 2], [54, 79, 2], [56, 81, 4], [60, 79, 2], [62, 74, 2]
      ],
      bass: [
        [0, 40, 4], [4, 47, 4], [8, 45, 4], [12, 43, 4], [16, 40, 4], [20, 47, 4], [24, 45, 4], [28, 43, 4],
        [32, 38, 4], [36, 45, 4], [40, 43, 4], [44, 41, 4], [48, 36, 4], [52, 43, 4], [56, 45, 4], [60, 43, 4]
      ]
    },
    game: {
      tempo: 142, len: 32,
      lead: [
        [0, 81, 1], [1, 84, 1], [2, 88, 2], [4, 84, 1], [5, 81, 1], [6, 79, 2],
        [8, 81, 1], [9, 84, 1], [10, 86, 2], [12, 84, 2], [14, 79, 2],
        [16, 77, 1], [17, 81, 1], [18, 84, 2], [20, 86, 1], [21, 84, 1], [22, 81, 2],
        [24, 79, 2], [26, 77, 2], [28, 76, 2], [30, 74, 2]
      ],
      bass: [
        [0, 45, 2], [2, 45, 2], [4, 52, 2], [6, 45, 2], [8, 43, 2], [10, 43, 2], [12, 50, 2], [14, 43, 2],
        [16, 41, 2], [18, 41, 2], [20, 48, 2], [22, 41, 2], [24, 40, 2], [26, 40, 2], [28, 47, 2], [30, 47, 2]
      ]
    },
    /* 심야 — 조명이 반쯤 꺼진 시간의 느린 로비 */
    late: {
      tempo: 74, len: 48,
      lead: [
        [0, 72, 4], [4, 75, 4], [8, 79, 6], [14, 77, 2], [16, 72, 4],
        [20, 70, 4], [24, 67, 6], [30, 70, 2], [32, 72, 4], [36, 75, 4],
        [40, 77, 6], [46, 72, 2]
      ],
      bass: [
        [0, 36, 8], [8, 43, 8], [16, 41, 8], [24, 38, 8], [32, 36, 8], [40, 43, 8]
      ]
    },
    /* 마감 — 문 닫은 방에서 새는 소리 */
    closed: {
      tempo: 62, len: 48,
      lead: [
        [0, 69, 6], [6, 72, 6], [12, 76, 8], [20, 74, 4], [24, 72, 8],
        [32, 69, 6], [38, 67, 10]
      ],
      bass: [
        [0, 45, 12], [12, 41, 12], [24, 43, 12], [36, 45, 12]
      ]
    },
    retro: {
      tempo: 88, len: 48,
      lead: [
        [0, 69, 3], [3, 72, 3], [6, 76, 4], [10, 74, 2], [12, 72, 4],
        [16, 69, 3], [19, 67, 3], [22, 69, 4], [26, 72, 2], [28, 76, 4],
        [32, 74, 3], [35, 72, 3], [38, 69, 4], [42, 67, 6]
      ],
      bass: [
        [0, 45, 6], [6, 52, 8], [14, 45, 2],
        [16, 43, 6], [22, 50, 8], [30, 43, 2],
        [32, 41, 6], [38, 48, 6], [44, 43, 4]
      ]
    }
  };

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

  function schedule() {
    if (!ctx || !track) return;
    var data = TRACKS[track] || TRACKS.lobby;
    var stepDur = 60 / data.tempo / 2; // 8분음표
    while (nextTime < ctx.currentTime + 0.5) {
      var s = step % data.len;
      data.lead.forEach(function (e) {
        if (e[0] === s) voice(e[1], e[2] * stepDur * 0.95, 0.055, track === 'retro' ? 'triangle' : 'square', nextTime);
      });
      data.bass.forEach(function (e) {
        if (e[0] === s) voice(e[1], e[2] * stepDur * 0.9, 0.06, 'triangle', nextTime);
      });
      if (s % 4 === 0) {
        var nn = ctx.createBufferSource(); nn.buffer = noiseBuf;
        var ng = ctx.createGain(), nf = ctx.createBiquadFilter();
        nf.type = 'highpass'; nf.frequency.value = 5000;
        ng.gain.setValueAtTime(0.025, nextTime); ng.gain.exponentialRampToValueAtTime(0.0001, nextTime + 0.04);
        nn.connect(nf); nf.connect(ng); ng.connect(musicBus); nn.start(nextTime); nn.stop(nextTime + 0.05);
      }
      if (track === 'game' && s % 8 === 4) {
        var n2 = ctx.createBufferSource(); n2.buffer = noiseBuf;
        var g2 = ctx.createGain(), f2 = ctx.createBiquadFilter();
        f2.type = 'bandpass'; f2.frequency.value = 1800;
        g2.gain.setValueAtTime(0.05, nextTime); g2.gain.exponentialRampToValueAtTime(0.0001, nextTime + 0.09);
        n2.connect(f2); f2.connect(g2); g2.connect(musicBus); n2.start(nextTime); n2.stop(nextTime + 0.1);
      }
      nextTime += stepDur; step++;
    }
  }

  function startLoop() {
    if (musicTimer || !ctx || !armed) return;
    nextTime = ctx.currentTime + 0.08; step = 0;
    musicBus.gain.cancelScheduledValues(ctx.currentTime);
    musicBus.gain.setValueAtTime(0.0001, ctx.currentTime);
    musicBus.gain.exponentialRampToValueAtTime(0.5, ctx.currentTime + 0.6);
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

  function resolveTrack() {
    if (want === 'game') return 'game';
    if (era === '1998') return 'retro';
    if (hours === 'late') return 'late';
    if (hours === 'closed') return 'closed';
    return 'lobby';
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
      if (want === 'lobby') { var same = track; track = null; if (same) API.setTrack('lobby'); }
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
      setTimeout(function () { if (track && enabled) startLoop(); }, 320);
    },
    getTrack: function () { return want; },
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
