/* MY ARCADE — art
   전부 손으로 찍은 픽셀. 외부 이미지 없음.
   게임별 아트 패키지(캐릭터·배경·캐비닛)를 한 파일에서 같이 정의해서
   로비 캐비닛 미리보기와 인게임 그림체가 어긋나지 않게 한다.

   규칙
   - 모든 스프라이트는 어두운 외곽선(k)을 두르고 2~3단 명암(d/b/l)과 디더링을 넣는다.
   - 캐비닛은 평면 카드가 아니라 2.5D 입체: 측면 두께 + 사이드 아트 + 마퀴 조명 +
     브라운관 베젤/곡면 반사 + 조작 패널(조이스틱·버튼) + 받침대 + 바닥 그림자. */
(function (w) {
  'use strict';

  /* ── 기본 도구 ─────────────────────────────────────────── */
  function r(ctx, x, y, ww, hh, c) { ctx.fillStyle = c; ctx.fillRect(x, y, ww, hh); }
  function rgba(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967295; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* 디더링: 두 색을 체크무늬로 섞는다 (16비트 시대의 명암) */
  function dither(ctx, x, y, ww, hh, c, step) {
    step = step || 2;
    ctx.fillStyle = c;
    for (var yy = 0; yy < hh; yy += step) {
      for (var xx = (yy / step) % 2 ? 0 : step; xx < ww; xx += step * 2) {
        ctx.fillRect(x + xx, y + yy, step, step);
      }
    }
  }
  function poly(ctx, pts, c) {
    ctx.fillStyle = c; ctx.beginPath();
    for (var i = 0; i < pts.length; i++) ctx[i ? 'lineTo' : 'moveTo'](pts[i][0], pts[i][1]);
    ctx.closePath(); ctx.fill();
  }
  function ell(ctx, x, y, rx, ry, c) {
    ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.fill();
  }

  /* ── PNG 픽셀 아트 (assets/art/*.png) ─────────────────────
     로드된 PNG가 있으면 그쪽을 먼저 쓰고, 없으면 아래 문자 지도 스프라이트로 되돌아간다.
     PNG는 "문자 지도 1칸 = 2 CSS px"로 그려져 있어서 scale=2 호출과 크기가 맞는다. */
  var PNGCACHE = {};
  function pngOf(key) { var A = w.ArcadeAssets; return A && A.spr ? A.spr(key) : null; }
  function pngCanvas(key, white) {
    var im = pngOf(key);
    if (!im) return null;
    var ck = key + (white ? '#w' : '');
    if (PNGCACHE[ck]) return PNGCACHE[ck];
    if (!white) { PNGCACHE[ck] = im; return im; }
    var cv = document.createElement('canvas');
    cv.width = im.naturalWidth; cv.height = im.naturalHeight;
    var c = cv.getContext('2d');
    c.drawImage(im, 0, 0);
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, cv.width, cv.height);
    PNGCACHE[ck] = cv;
    return cv;
  }

  /* ── 스프라이트: 문자 지도 → 캔버스 캐시 ─────────────────
     '.' 투명 · k 외곽선 · d 어두운 명암 · b 기본 · l 밝은 명암 · w 하이라이트
     s 피부 · S 피부 그늘 · h 머리 · a 포인트1 · A 포인트2 · g 발광 */
  function normalize(map) {
    var wmax = 0;
    for (var i = 0; i < map.length; i++) wmax = Math.max(wmax, map[i].length);
    return map.map(function (row) { while (row.length < wmax) row += '.'; return row; });
  }

  var CACHE = {};
  function sprCanvas(name, spr, white) {
    var key = name + (white ? ':w' : '');
    if (CACHE[key]) return CACHE[key];
    var map = spr.map, h = map.length, ww = map[0].length;
    var cv = document.createElement('canvas');
    cv.width = ww; cv.height = h;
    var c = cv.getContext('2d');
    var pal = spr.pal;
    for (var y = 0; y < h; y++) {
      var row = map[y];
      for (var x = 0; x < ww; x++) {
        var ch = row[x];
        if (!ch || ch === '.') continue;
        var col = white ? '#ffffff' : pal[ch];
        if (!col) col = white ? '#ffffff' : '#ff00ff';
        c.fillStyle = col; c.fillRect(x, y, 1, 1);
      }
    }
    CACHE[key] = cv;
    return cv;
  }

  function sprite(ctx, name, x, y, scale, flip, white) {
    var pcv = pngCanvas(name, white);
    if (pcv) {
      var dw = pcv.width * scale / 2, dh = pcv.height * scale / 2;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      if (flip) {
        ctx.translate(x + dw, y);
        ctx.scale(-1, 1);
        ctx.drawImage(pcv, 0, 0, dw, dh);
      } else {
        ctx.drawImage(pcv, x, y, dw, dh);
      }
      ctx.restore();
      return;
    }
    var spr = SPR[name];
    if (!spr) return;
    var cv = sprCanvas(name, spr, white);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (flip) {
      ctx.translate(x + cv.width * scale, y);
      ctx.scale(-1, 1);
      ctx.drawImage(cv, 0, 0, cv.width * scale, cv.height * scale);
    } else {
      ctx.drawImage(cv, x, y, cv.width * scale, cv.height * scale);
    }
    ctx.restore();
  }
  function sprSize(name) {
    var im = pngOf(name);
    if (im) return { w: im.naturalWidth / 2, h: im.naturalHeight / 2 };
    var s = SPR[name];
    return s ? { w: s.map[0].length, h: s.map.length } : { w: 0, h: 0 };
  }
  /* 캐릭터 기본 그림이 어느 쪽을 보고 그려졌는가 (+1 오른쪽 / -1 왼쪽).
     호출하는 쪽은 언제나 face=+1(오른쪽) / -1(왼쪽)만 넘기고, 여기서 뒤집는다. */
  var BASE_FACE = {
    hero: 1, hero_idle: 1, hero_walk: 1, hero_punch: 1,
    punk: -1, knife: -1, brute: -1, boss: -1, street_boss: -1
  };
  var WALK_STEP = Math.PI / 2;   /* 걷기 4프레임 한 칸 */

  /* 상태 이름 → PNG 파일 접미사 (히어로만 상태별 그림이 있다) */
  function stateKey(name, state, phase) {
    /* 걷기: hero_walk + hero_walk2~4 를 위상에 맞춰 돌려 쓴다 */
    if (name === 'hero' && state === 'walk') {
      var f = Math.floor((phase || 0) / WALK_STEP) % 4;
      if (f > 0 && pngOf(name + '_walk' + (f + 1))) return name + '_walk' + (f + 1);
      if (pngOf(name + '_walk')) return name + '_walk';
    }
    var alt = state === 'attack' ? 'punch' : state;
    if (pngOf(name + '_' + alt)) return name + '_' + alt;
    if (pngOf(name + '_idle')) return name + '_idle';
    return name;
  }

  /* ── 게임별 팔레트 (캐비닛 테마) ────────────────────────── */
  var PAL = {
    shooting: {
      body: '#16273f', dark: '#0a1220', light: '#2c4768', seam: '#070d16',
      trim: '#6fe0ff', marquee1: '#7e2320', marquee2: '#e05a34', marqueeInk: '#ffe6b0',
      screen: '#03080f', glow: '#6fe0ff', decal: ['#6fe0ff', '#f0a03c', '#d8f4ff'], name: 'STAR BREAKER'
    },
    puzzle: {
      body: '#e3d2a8', dark: '#a08a60', light: '#fff8e2', seam: '#6c5c3e',
      trim: '#3fa06a', marquee1: '#f6ead0', marquee2: '#d8e8c4', marqueeInk: '#2c3a1e',
      screen: '#07120c', glow: '#8ae8a8', decal: ['#e0553c', '#f0b040', '#58c47a'], name: 'PIXEL BLOCKER'
    },
    action: {
      body: '#241338', dark: '#100820', light: '#40215c', seam: '#07030f',
      trim: '#ff4fa8', marquee1: '#3a0d2c', marquee2: '#e04a6a', marqueeInk: '#ffe0f0',
      screen: '#0a0612', glow: '#ff4fa8', decal: ['#ff4fa8', '#6fe0ff', '#f5d76e'], name: 'NEON STREET'
    },
    fighting: {
      body: '#3a1214', dark: '#190606', light: '#66201e', seam: '#0a0303',
      trim: '#e8c060', marquee1: '#5c0f12', marquee2: '#c89020', marqueeInk: '#ffe8b0',
      screen: '#0d0708', glow: '#e8c060', decal: ['#e0553c', '#e8c060', '#2a1010'], name: '아이언 피스트 199X'
    },
    racing: {
      body: '#1b2228', dark: '#090e12', light: '#39454e', seam: '#05080a',
      trim: '#ffd23c', marquee1: '#0e1620', marquee2: '#e0a01c', marqueeInk: '#fff0b0',
      screen: '#05090e', glow: '#ffd23c', decal: ['#ffd23c', '#e0553c', '#8ab8c8'], name: '터보 하이웨이 99'
    },
    classic: {
      body: '#3a2f20', dark: '#1a140c', light: '#5e4c30', seam: '#0c0804',
      trim: '#d0a050', marquee1: '#241a0e', marquee2: '#8a5a20', marqueeInk: '#ffe0a0',
      screen: '#070a06', glow: '#d0a050', decal: ['#d0a050', '#7a9a4a', '#c05a30'], name: '픽셀 던전 러너'
    }
  };

  /* ── 스프라이트 정의 ───────────────────────────────────── */
  var SKIN = '#e8b088', SKIN_S = '#b07a56', INK = '#0a0710';
  var SPR = {
    /* 슈팅 — 기체와 적 */
    ship: {
      pal: { k: INK, d: '#3a5a70', b: '#c8d8e0', l: '#ecf6ff', w: '#7fe0c8', g: '#7fe0c8', a: '#f0a03c' },
      map: normalize([
        '.......w.......',
        '......wlw......',
        '......lll......',
        '......lbl......',
        '.....llbll.....',
        '..k..llbll..k..',
        '.klk.llbll.klk.',
        '.klllbbblllk...',
        'klllbbbbblllk..',
        'kllbbbwbbbllk..',
        '.klbbbbbbblk...',
        '..kbbbbbbbk....',
        '...kbbbbbk.....',
        '...kddbddk.....',
        '..kddd.dddk....',
        '...kk.g.kk.....',
        '......g........'
      ])
    },
    drone: {
      pal: { k: INK, d: '#6a2a24', b: '#c0453a', l: '#e87a5a', a: '#f0c060', w: '#ffe0a0' },
      map: normalize([
        '..kk.....kk..',
        '.kaak...kaak.',
        '.kaaak.kaaak.',
        '..kkabbbakk..',
        '...kbbbbbk...',
        '..kbbwbbbbk..',
        '.kbblbbbbbk..',
        '.kbbbbbbbdbk.',
        '..kddbbbddk..',
        '...kkkkkkk...'
      ])
    },
    diver: {
      pal: { k: INK, d: '#3a1a5a', b: '#8a3aa8', l: '#c07ad8', a: '#f0a03c', w: '#ffe6c0' },
      map: normalize([
        '.k........k..',
        '.kk..kk..kk..',
        '.kdkkbbkkdk..',
        '..kdbllbdk...',
        '...kbbbbk....',
        '..kbwbbwbk...',
        '..kbbbbbbk...',
        '...kbbbbk....',
        '...kbddbk....',
        '..kk.kk.kk...',
        '.ka..kk..ak..'
      ])
    },
    turret: {
      pal: { k: INK, d: '#2a3440', b: '#5a6a7a', l: '#93a6b4', a: '#e0553c', w: '#f0c060' },
      map: normalize([
        '..kkkkkkkk..',
        '.kblllllbk..',
        'kblaaaabblk.',
        'kblawwabblk.',
        'kblaaaabblk.',
        '.kblllllbk..',
        '.kdbbbbbdk..',
        'kkddkkkddkk.',
        'kadkkkkdkak.',
        '.kk.....kk..'
      ])
    },
    mid: {
      pal: { k: INK, d: '#4a2018', b: '#a03a2e', l: '#e07a54', a: '#f0c060', w: '#fff0c0' },
      map: normalize([
        '....kkkkkkkk....',
        '..kkbbbbbbbbkk..',
        '.kbbllllllllbbk.',
        'kbbllaawwaallbbk',
        'kbbllawwwaallbbk',
        'kbbllaawwaallbbk',
        '.kbbllllllllbbk.',
        '..kbbbaaaabbbk..',
        '...kbbbbbbbbk...',
        '..kddkbbbbkddk..',
        '..kdk.kbbk.kdk..',
        '.kaak..kk..kaak.'
      ])
    },
    fast: {
      pal: { k: INK, d: '#7a5a10', b: '#f0c040', l: '#fff0a0', a: '#e0553c' },
      map: normalize([
        '....k....',
        '...kak...',
        '..kabak..',
        '.kalblak.',
        'kalllbllk',
        'kalblblak',
        '.kabbbak.',
        '..kaaak..',
        '...kkk...'
      ])
    },
    /* 액션 — 거리 */
    hero: {
      pal: { k: INK, h: '#1a1018', s: SKIN, S: SKIN_S, b: '#2fa892', d: '#176a5e', l: '#8af0d4', w: '#f2f0e4', p: '#2a3a6a', q: '#1a2444', a: '#f0c060' },
      map: normalize([
        '.....kkkkkk.....',
        '....khhhhhhk....',
        '...khhhhhhhhk...',
        '...khsssssshk...',
        '...khsksskshk...',
        '...khsssssshk...',
        '....ksssssk.....',
        '.....ksssk......',
        '...kkbbbbbkk....',
        '..kbbbbbbbbbk...',
        '..kbbsbsbsbbk...',
        '..kbbwwwwwbbk...',
        '..kbbwwwwwbbk...',
        '...kbbwwwbbk....',
        '...kdddddddk....',
        '...kpppppppk....',
        '...kpppppppk....',
        '...kpppkkppk....',
        '...kppk.kppk....',
        '...kppk.kppk....',
        '..kqqk...kqqk...',
        '..kkkk...kkkk...'
      ])
    },
    punk: {
      pal: { k: INK, h: '#20141c', s: SKIN, S: SKIN_S, b: '#b03048', d: '#701828', l: '#e86a7a', w: '#d8d0b0', a: '#f0c060', q: '#2a2436' },
      map: normalize([
        '......kkk.......',
        '.....kaaak......',
        '....kaaaak......',
        '...khhsssskk....',
        '...khskssksk....',
        '....ksssssk.....',
        '.....kssk.......',
        '...kkbbbbkk.....',
        '..kbbbbbbbbk....',
        '..kbbwbbwbbk....',
        '..kbbbbbbbbk....',
        '..kdbbsbbsbk....',
        '...kbbbbbbk.....',
        '...kddddddk.....',
        '...kqqqqqqk.....',
        '...kqqqkqqqk....',
        '...kqqk.kqqk....',
        '..kkkk...kkkk...'
      ])
    },
    knife: {
      pal: { k: INK, h: '#141018', s: SKIN, S: SKIN_S, b: '#3a4a6a', d: '#1c2438', l: '#7a92b8', w: '#c8d8e8', a: '#e8e8f0' },
      map: normalize([
        '.....kkkkk......',
        '....khhhhhk.....',
        '...khssssshk....',
        '...khskssshk....',
        '....ksssssk.....',
        '.....ksssk......',
        '...kkbbbbbkk....',
        '..kbbbbbbbbbk...',
        '..kbbbbbbbbbk...',
        '..kdbwbbwbbdk...',
        '..kdkbbbbbkdk...',
        '...kbbbbbbk.....',
        '...kddddddk.....',
        '...kddkkddk.....',
        '...kddk.kddk....',
        '..kkkk...kkkk...'
      ])
    },
    brute: {
      pal: { k: INK, h: '#201418', s: SKIN, S: SKIN_S, b: '#5a4430', d: '#33251a', l: '#8a6a48', w: '#c8a060', a: '#e0553c' },
      map: normalize([
        '......kkkkkk......',
        '....kkhhhhhhkk....',
        '...khhhhhhhhhhk...',
        '...khsssssssshk...',
        '...khsksssksshk...',
        '...khsssssssshk...',
        '....kssSSSSssk....',
        '.....kkkSSkkk.....',
        '...kkbbbbbbbbkk...',
        '..kbbbbbbbbbbbbk..',
        '.kbbdbbbbbbbbdbbk.',
        '.kbbdbbwwwwbbdbbk.',
        '.kbbdbbwwwwbbdbbk.',
        '.kdbdbbbbbbbbdbdk.',
        '..kkkbbbbbbbbkkk..',
        '...kddddddddddk...',
        '...kddddkkddddk...',
        '...kdddk..kdddk...',
        '..kdddkk..kkdddk..',
        '..kkkkk....kkkkk..'
      ])
    },
    boss: {
      pal: { k: INK, h: '#0c0810', s: '#c89070', S: '#8a5a44', b: '#3a2a52', d: '#1e1630', l: '#6a4a8a', w: '#e8c060', a: '#e0553c', A: '#7fe0c8' },
      map: normalize([
        '.......kkkkkkkk.......',
        '....kkkhhhhhhhhkkk....',
        '..kkhhhhhhhhhhhhhhkk..',
        '.khhhhhhhhhhhhhhhhhhk.',
        '.khhsssssssssssssshhk.',
        '.khsasksssssssksasshk.',
        '.khsssssssssssssssshk.',
        '.khsssSSSSSSSSSSsssk..',
        '..khsssSSSSSSSSsssk...',
        '...kkkssssssssskkk....',
        '..kkbbbbbbbbbbbbbbkk..',
        '.kbbbbbbbbbbbbbbbbbbk.',
        'kbblbbbbbbbbbbbbbbdbbk',
        'kbblbbaaabbbbaaabdbbbk',
        'kbblbbaaAabbaAaaabdbbk',
        'kbblbbaaabbbbaaabdbbbk',
        'kbblbbbbbbbbbbbbbdbbbk',
        'kbbdbbbbwwwwwwbbbdbbbk',
        '.kbbbbbbwwwwwwbbbbbbk.',
        '..kbbbbbbbbbbbbbbbbk..',
        '...kkbbbbbbbbbbbbkk...',
        '..kk.ddbbbbbbbbdd.kk..',
        '.ka..kddk....kddk..ak.',
        '.....kkkk....kkkk.....'
      ])
    },
    /* 격투 — 무술가 (거리 캐릭터와 실루엣부터 다르게) */
    karateka: {
      pal: { k: INK, h: '#141010', s: SKIN, S: SKIN_S, b: '#f0ece0', d: '#c0b8a4', l: '#ffffff', a: '#2a2a3a', w: '#8a1a1a' },
      map: normalize([
        '.......kkkk.......',
        '......khhhhk......',
        '......khhhhk......',
        '.....khsssshk.....',
        '.....khskssk......',
        '......kssssk......',
        '.......kssk.......',
        '....kkkbbbbbkk....',
        '...kbbbbbbbbbbk...',
        '..kbbbbwbbbbbbbk..',
        '..kbbbbwbbbbbbbk..',
        '..kdbsssssssbdk...',
        '...kkssssssskk....',
        '....kbbbbbbbk.....',
        '....kbbbbbbbk.....',
        '....kbbbbbbbk.....',
        '....kbbkbkbbk.....',
        '....kbbk.kbbk.....',
        '...kbbk...kbbk....',
        '...kkkk...kkkk....'
      ])
    },
    rival: {
      pal: { k: INK, h: '#241010', s: '#d8a078', S: '#a06a48', b: '#b83030', d: '#7a1a1a', l: '#e06060', a: '#e8c060', w: '#2a1010' },
      map: normalize([
        '.......kkkk.......',
        '.....kkhhhhkk.....',
        '.....khhhhhhk.....',
        '.....khsssshk.....',
        '.....khsskssk.....',
        '......kssssk......',
        '.......kssk.......',
        '...kkkbbbbbbkkk...',
        '..kbbbbbbbbbbbbk..',
        '..kbbbbbbbbbbbbk..',
        '..kbbbbbbbbbbbbk..',
        '..kdbbsbbbsbbdk...',
        '...kkssssssssk....',
        '....kbbbbbbbbk....',
        '....kbbbbbbbbk....',
        '....kbbbbbbbbk....',
        '....kbbk.kbbk.....',
        '....kbbk.kbbk.....',
        '...kbbk...kbbk....',
        '...kkkk...kkkk....'
      ])
    },
    master: {
      pal: { k: INK, h: '#0c0808', s: '#c89060', S: '#8a5a38', b: '#2a2a34', d: '#14141c', l: '#4a4a5a', a: '#e8c060', w: '#e8c060' },
      map: normalize([
        '........kkkkkk........',
        '......kkhhhhhhkk......',
        '.....khhhhhhhhhhk.....',
        '.....khhsssssshhk.....',
        '.....khsksssskshk.....',
        '......kssssssssk......',
        '.......kkSSSSkk.......',
        '....kkkbbbbbbbbkkk....',
        '..kkbbbbbbbbbbbbbbkk..',
        '.kbbbbbbbbbbbbbbbbbbk.',
        '.kbbbbbwwwbbwwwbbbbbk.',
        '.kbbbbbbbbbbbbbbbbbbk.',
        '.kbbbbbbbbbbbbbbbbdbk.',
        '..kbbbbbbbbbbbbbbbbk..',
        '...kkbbbbbbbbbbbbkk...',
        '....kddddddddddddk....',
        '....kddddddddddddk....',
        '....kdddkkkkdddddk....',
        '...kdddk....kdddk.....',
        '...kkkkk....kkkkk.....'
      ])
    },
    /* 레이싱 */
    car: {
      pal: { k: INK, b: '#c8302a', d: '#7a1410', l: '#f06a4a', w: '#9ad8f0', a: '#f0c060' },
      map: normalize([
        '.kkkkkkkkkk.',
        'kbbbbbbbbbbk',
        'kblbwwwblbbk',
        'kbbbbbbbbbbk',
        'kbddddddddbk',
        'kbaaaaaaaabk',
        '.kbbbbbbbbk.',
        '..kk.kk.kk..'
      ])
    },
    truck: {
      pal: { k: INK, b: '#3a4a5a', d: '#1a242e', l: '#6a8298', w: '#a8c0d0', a: '#e0a030' },
      map: normalize([
        '.kkkkkkkkkkkk.',
        'kbbbbbbbbbbbbk',
        'kbbwwwwwbbbbbk',
        'kbbwwwwwbbbbbk',
        'kbddddddddddbk',
        'kbaaaaaaaaadbk',
        '.kbbbbbbbbbbk.',
        '..kk.kk.kk.kk.'
      ])
    },
    /* 클래식 */
    runner: {
      pal: { k: INK, h: '#2a1a10', s: SKIN, S: SKIN_S, b: '#c05a30', d: '#7a2a14', l: '#e88a5a', w: '#e8dcc0', p: '#2a3a6a' },
      map: normalize([
        '.....kkkkk....',
        '....khhhhhk...',
        '....khssssk...',
        '....khskssk...',
        '.....ksssss...',
        '....kkbbbbbk..',
        '..kkbbbbbbbk..',
        '.kbbbbbbwbbk..',
        '.kbbbbbbbbbk..',
        '..kbbbbbbbk...',
        '...kpppppk....',
        '...kppkppk....',
        '..kppk.kppk...',
        '..kkk...kkk...'
      ])
    },
    slime: {
      pal: { k: INK, b: '#4a8a3a', d: '#2a5a20', l: '#7ac05a', w: '#e8f0c0' },
      map: normalize([
        '..kkkk..',
        '.kbbbbk.',
        'kbwbbbbk',
        'kbbbbbbk',
        'kdbbbbdk',
        'kkkkkkkk'
      ])
    },
    bat: {
      pal: { k: INK, b: '#5a3a6a', d: '#2a1a38', l: '#8a6a9a', w: '#e0c060' },
      map: normalize([
        'k..kkkk..k',
        'kkkbbbbkkk',
        'kbbwbbwbbk',
        'kbbbbbbbbk',
        '.kkbbbbkk.',
        '...kkkk...'
      ])
    }
  };

  /* ── 액터: 스프라이트 + 상태별 부가 동작 ─────────────────
     state: idle / walk / attack / hurt / jump / wind
     같은 스프라이트를 로비 미리보기와 인게임이 함께 쓴다. */
  function actor(ctx, name, x, y, o) {
    o = o || {};
    var scale = o.scale || 1, face = o.face === -1 ? -1 : 1;
    var st = o.state || 'idle', ph = o.phase || 0;
    var key = stateKey(name, st, ph);
    var png = !!pngOf(key);
    var size = sprSize(key);
    /* 기본 그림이 향한 쪽과 반대를 그려야 하면 뒤집는다 */
    var flip = face !== (png ? (BASE_FACE[name] || 1) : 1);
    /* 걷기 프레임은 발걸음 바운스가 그림에 들어 있어 따로 흔들지 않는다 */
    var walkFrame = st === 'walk' && key.indexOf(name + '_walk') === 0 && key !== name + '_walk' ? 2 : 0;
    var bob = st === 'walk' && !walkFrame ? Math.round(Math.sin(ph) * 1.5) : 0;
    var lean = st === 'attack' ? 2 * face : 0;
    var cy = y + bob;
    ctx.save();
    /* 바닥 그림자 — 걸음에 맞춰 폭과 진하기가 살짝 바뀐다 */
    if (o.shadow !== false) {
      var shPhase = st === 'walk' ? Math.sin(ph) : 0;
      var sw = size.w * scale * 0.36 * (1 + shPhase * 0.06) * (o.shadowW || 1);
      ctx.globalAlpha = 0.32 * (o.shadowA || 1);
      ell(ctx, x, y, sw, Math.max(2, scale * 2), '#000');
      ctx.globalAlpha = 1;
    }
    /* 공격 팔: 코드 스프라이트일 때만 스프라이트 앞에 덧그린다 */
    if (st === 'attack' && !png) {
      var reach = (o.power || 1) >= 3 ? 13 : 9;
      ctx.fillStyle = SPR[name] ? (SPR[name].pal.s || '#e8b088') : '#e8b088';
      ctx.fillRect(face > 0 ? x + (size.w - 6) * scale : x - (reach - 4) * scale + 2 * scale,
        cy - 16 * scale, reach * scale, 5 * scale);
      ctx.fillStyle = '#f5f0d8';
      ctx.fillRect(face > 0 ? x + (size.w - 6 + reach - 2) * scale : x - (reach + 2) * scale,
        cy - 18 * scale, 3 * scale, 9 * scale);
    }
    sprite(ctx, key, x - size.w * scale / 2 + lean, cy - size.h * scale + scale, scale, flip, !!o.white);
    if (o.glow) {
      /* 예비동작: 실루엣이 은은하게 빛난다 */
      ctx.globalAlpha = o.glow;
      sprite(ctx, key, x - size.w * scale / 2 + lean, cy - size.h * scale + scale, scale, flip, true);
      ctx.globalAlpha = 1;
    }
    if (o.flash) {
      ctx.globalAlpha = 0.85;
      sprite(ctx, key, x - size.w * scale / 2 + lean, cy - size.h * scale + scale, scale, flip, true);
      ctx.globalAlpha = 1;
    }
    /* 피격 시 붉은 틴트 */
    if (o.hurtTint) {
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = '#ff3020';
      ctx.fillRect(x - size.w * scale / 2 + lean, cy - size.h * scale, size.w * scale, size.h * scale);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  /* ── 퍼즐 블록 (미리보기·인게임 공용) ───────────────────── */
  var BLOCK = [
    { base: '#d8483a', dark: '#8a2418', light: '#ff8a68', hi: '#ffd0b0', shape: 'gem' },
    { base: '#e8a83a', dark: '#9a6414', light: '#ffd878', hi: '#fff0c0', shape: 'crate' },
    { base: '#4aa85e', dark: '#256a38', light: '#8ae0a0', hi: '#d8ffd8', shape: 'gem' },
    { base: '#4a7ac0', dark: '#244a80', light: '#8ab8ee', hi: '#d8ecff', shape: 'plate' },
    { base: '#a05ac0', dark: '#5a2a78', light: '#d08ae8', hi: '#f0d0ff', shape: 'crate' }
  ];
  function block(ctx, x, y, s, ci, kind) {
    var tkeys = ['tile_red', 'tile_amber', 'tile_green', 'tile_blue', 'tile_purple'];
    var tim = pngOf(tkeys[(ci - 1 + tkeys.length * 4) % tkeys.length]);
    if (tim) {
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tim, x, y, s, s);
      if (kind === 'star') {
        var sx2 = x + s * 0.66, sy2 = y + s * 0.3;
        r(ctx, sx2 - 2, sy2 - 2, 5, 5, '#fffbe0');
        r(ctx, sx2 - 1, sy2 - 1, 3, 3, '#ffffff');
      }
      ctx.restore();
      return;
    }
    var b = BLOCK[(ci - 1) % BLOCK.length];
    var pad = Math.max(1, Math.round(s * 0.04));
    /* 외곽선 */
    r(ctx, x, y, s, s, '#0a0c08');
    /* 그림자 (오른쪽·아래) */
    r(ctx, x + pad, y + pad, s - pad * 2, s - pad * 2, b.dark);
    /* 본체 */
    r(ctx, x + pad + 1, y + pad + 1, s - pad * 2 - 2, s - pad * 2 - 2, b.base);
    /* 위·왼쪽 하이라이트 */
    r(ctx, x + pad + 1, y + pad + 1, s - pad * 2 - 2, Math.max(2, s * 0.13), b.light);
    r(ctx, x + pad + 1, y + pad + 1, Math.max(2, s * 0.13), s - pad * 2 - 2, b.light);
    /* 아래 그늘 */
    r(ctx, x + pad + 1, y + s - pad - Math.max(2, s * 0.12), s - pad * 2 - 2, Math.max(2, s * 0.12), b.dark);
    if (b.shape === 'gem') {
      /* 보석면: 가운데 마름모 + 디더 */
      var cx = x + s / 2, cy = y + s / 2, rad = s * 0.22;
      poly(ctx, [[cx, cy - rad], [cx + rad * 0.7, cy], [cx, cy + rad], [cx - rad * 0.7, cy]], b.hi);
      dither(ctx, x + pad + 2, y + pad + 2, s - pad * 2 - 4, s - pad * 2 - 4, rgba(b.light, 0.25), Math.max(1, Math.round(s / 8)));
    } else if (b.shape === 'crate') {
      /* 나무 상자: 대각선 테두리 */
      r(ctx, x + pad + 2, y + pad + 2, s - pad * 2 - 4, 2, b.hi);
      r(ctx, x + pad + 2, y + s - pad - 4, s - pad * 2 - 4, 2, b.dark);
      for (var i = 0; i < 3; i++) r(ctx, x + pad + 3 + i * Math.round((s - pad * 2 - 6) / 3), y + pad + 3, 1, s - pad * 2 - 6, rgba(b.dark, 0.45));
    } else {
      /* 금속 판: 리벳 4개 */
      var rv = Math.max(1, Math.round(s * 0.07));
      [[x + pad + 3, y + pad + 3], [x + s - pad - 3 - rv, y + pad + 3],
       [x + pad + 3, y + s - pad - 3 - rv], [x + s - pad - 3 - rv, y + s - pad - 3 - rv]].forEach(function (p) {
        r(ctx, p[0], p[1], rv, rv, b.hi);
      });
      r(ctx, x + pad + 3, y + s / 2 - 1, s - pad * 2 - 6, Math.max(1, Math.round(s * 0.06)), rgba(b.dark, 0.6));
    }
    if (kind === 'star') {
      /* 특수 블록: 반짝이 */
      var sx = x + s * 0.66, sy = y + s * 0.3;
      r(ctx, sx - 2, sy - 2, 5, 5, '#fffbe0');
      r(ctx, sx - 1, sy - 1, 3, 3, '#ffffff');
    }
  }

  /* ── 게임별 미리보기 장면 (160×120) ─────────────────────── */
  function starLayer(ctx, t, W, H) { /* 슈팅 3겹 배경 — 인게임과 같은 함수 */ }

  var SCENES = {
    SHOOTING: function (ctx, t) {
      var W = 160, H = 120;
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#03070e'); g.addColorStop(0.6, '#071625'); g.addColorStop(1, '#0a1020');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      /* Layer 1 — 먼 별 (느림) */
      for (var i = 0; i < 34; i++) {
        var x1 = (i * 47 + t * 6) % W, y1 = (i * 29 + t * 9) % H;
        ctx.globalAlpha = 0.25 + (i % 3) * 0.12;
        r(ctx, x1 | 0, y1 | 0, 1, 1, '#7fa8c8');
      }
      /* Layer 2 — 가까운 별 (중간) */
      for (var j = 0; j < 18; j++) {
        var x2 = (j * 89 + t * 16) % W, y2 = (j * 53 + t * 22) % H;
        ctx.globalAlpha = 0.55 + (j % 2) * 0.3;
        r(ctx, x2 | 0, y2 | 0, 1 + (j % 2), 1 + (j % 2), '#cfe8ff');
      }
      ctx.globalAlpha = 1;
      /* Layer 3 — 행성과 잔해 (빠름) */
      var py = ((t * 34) % (H + 90)) - 60;
      ctx.save();
      ctx.globalAlpha = 0.9;
      ell(ctx, 126, py, 26, 26, '#1a3a52');
      ell(ctx, 124, py - 2, 23, 23, '#2a5a78');
      dither(ctx, 104, py - 20, 44, 40, 'rgba(120,220,240,.25)', 2);
      /* 행성 고리 */
      ctx.strokeStyle = '#4a8a9a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(126, py, 34, 8, -0.3, 0, 7); ctx.stroke();
      ctx.restore();
      /* 우주 구조물 */
      var sy = ((t * 52 + 40) % (H + 120)) - 80;
      r(ctx, 18, sy, 3, 34, '#2a3a44'); r(ctx, 12, sy + 6, 15, 4, '#3a5260');
      r(ctx, 14, sy + 18, 11, 3, '#22303a'); r(ctx, 20, sy - 4, 2, 8, '#4a6a78');
      ctx.globalAlpha = 0.6; r(ctx, 22, sy + 2, 2, 2, '#ff6a4a'); ctx.globalAlpha = 1;
      /* 잔해 */
      for (var k = 0; k < 3; k++) {
        var dx = 40 + k * 34, dy = ((t * 60 + k * 37) % (H + 40)) - 20;
        r(ctx, dx, dy, 4, 3, '#4a5a62'); r(ctx, dx - 1, dy + 3, 3, 2, '#2a3a42');
      }
      /* 적 편대 */
      sprite(ctx, 'drone', 34, 26 + Math.sin(t * 2) * 3, 1, false);
      sprite(ctx, 'diver', 104, 40 + Math.cos(t * 1.6) * 4, 1, true);
      sprite(ctx, 'turret', 70, 16, 1, false);
      /* 적탄 */
      r(ctx, 30, 42, 3, 6, '#ff8a5a'); r(ctx, 31, 43, 1, 2, '#fff0c0');
      r(ctx, 112, 58, 3, 6, '#f0c060'); r(ctx, 113, 59, 1, 2, '#fff0c0');
      /* 아군 기체 */
      var px = 80 + Math.sin(t * 1.2) * 26;
      ctx.globalAlpha = 0.5;
      r(ctx, px - 2, 100, 4, 8 + (Math.sin(t * 20) > 0 ? 3 : 0), '#7fe0c8');
      ctx.globalAlpha = 1;
      sprite(ctx, 'ship', px - 7, 76, 1, false);
      r(ctx, px, 66, 2, 8, '#f5e6a0'); r(ctx, px - 11, 62, 8, 2, '#f5e6a0');
      r(ctx, px + 3, 62, 8, 2, '#f5e6a0');
      /* 폭발 */
      var ft = (t * 3) % 1;
      if (ft < 0.4) {
        ctx.globalAlpha = 1 - ft / 0.4;
        r(ctx, 96, 30, 5, 5, '#fff0c0'); r(ctx, 94, 28, 3, 3, '#f0a03c'); r(ctx, 101, 33, 3, 3, '#e0553c');
        ctx.globalAlpha = 1;
      }
      /* 스캔라인 */
      ctx.globalAlpha = 0.18;
      for (var sy2 = 0; sy2 < H; sy2 += 2) r(ctx, 0, sy2, W, 1, '#000');
      ctx.globalAlpha = 1;
    },

    PUZZLE: function (ctx, t) {
      var W = 160, H = 120;
      r(ctx, 0, 0, W, H, '#08120c');
      /* 배경 격자 */
      ctx.globalAlpha = 0.5;
      for (var gx = 0; gx < W; gx += 10) r(ctx, gx, 0, 1, H, '#0d1a11');
      for (var gy = 0; gy < H; gy += 10) r(ctx, 0, gy, W, 1, '#0d1a11');
      ctx.globalAlpha = 1;
      /* 보드 */
      var bx = 24, by = 8, cw = 112, ch = 104, cell = 11;
      r(ctx, bx - 2, by - 2, cw + 4, ch + 4, '#0a0e0a');
      r(ctx, bx, by, cw, ch, '#0b140e');
      ctx.strokeStyle = '#26382a'; ctx.lineWidth = 1; ctx.strokeRect(bx + 0.5, by + 0.5, cw - 1, ch - 1);
      /* 쌓인 블록 — 게임과 같은 block() */
      var cols = 10, rows = 9;
      var stacks = [3, 5, 4, 6, 3, 5, 4, 2, 5, 3];
      for (var c = 0; c < cols; c++) {
        for (var rr = 0; rr < stacks[c]; rr++) {
          var ci = 1 + ((c * 3 + rr * 5 + 1) % 5);
          var y = by + (rows - 1 - rr) * cell;
          block(ctx, bx + c * cell, y, cell, ci, ((c + rr) % 7 === 0) ? 'star' : '');
        }
      }
      /* 떨어지는 조각 */
      var fall = ((t * 17) % 60);
      var fx = bx + 5 * cell;
      block(ctx, fx, by + fall, cell, 2, '');
      block(ctx, fx + cell, by + fall - cell, cell, 4, '');
      /* 터지는 중 */
      var ft = (t * 2.4) % 1;
      if (ft < 0.5) {
        var ex = bx + 7 * cell, ey = by + 6 * cell;
        ctx.globalAlpha = 1 - ft / 0.5;
        for (var p = 0; p < 7; p++) {
          var ang = p * 0.9 + t;
          r(ctx, ex + Math.cos(ang) * (4 + ft * 14), ey + Math.sin(ang) * (4 + ft * 14), 2, 2, p % 2 ? '#fff0c0' : '#e8a83a');
        }
        ctx.globalAlpha = 1;
      }
      /* NEXT */
      r(ctx, 140, 10, 16, 40, '#0b140e'); ctx.strokeStyle = '#26382a'; ctx.strokeRect(140.5, 10.5, 15, 39);
      block(ctx, 144, 14, 8, 3, ''); block(ctx, 144, 22, 8, 1, '');
      /* 스캔라인 */
      ctx.globalAlpha = 0.16;
      for (var sy = 0; sy < H; sy += 2) r(ctx, 0, sy, W, 1, '#000');
      ctx.globalAlpha = 1;
    },

    ACTION: function (ctx, t) {
      var W = 160, H = 120;
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#0a0612'); g.addColorStop(0.5, '#1a0a22'); g.addColorStop(0.78, '#2e1424'); g.addColorStop(1, '#160a12');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      /* 달 */
      ell(ctx, 126, 22, 9, 9, '#e8dcc0'); ell(ctx, 124, 20, 3, 3, '#d8c8a8');
      /* 원경 빌딩 */
      for (var i = 0; i < 9; i++) {
        var bh = 34 + (i * 37) % 30, bx = i * 19 - 6;
        r(ctx, bx, 74 - bh, 16, bh, i % 2 ? '#120d1e' : '#0d0916');
        for (var wy = 0; wy < 5; wy++) for (var wx = 0; wx < 2; wx++) {
          if ((i + wy * 3 + wx) % 4 === 0) { ctx.globalAlpha = 0.7; r(ctx, bx + 4 + wx * 7, 76 - bh + wy * 8, 2, 3, '#e0a040'); ctx.globalAlpha = 1; }
        }
      }
      /* 중경 네온 빌딩 */
      for (var j = 0; j < 5; j++) {
        var bx2 = j * 38 - 10, bh2 = 58 + (j * 23) % 34;
        r(ctx, bx2, 84 - bh2, 30, bh2, '#1a1226');
        r(ctx, bx2, 84 - bh2, 30, 2, '#3a2a48');
        /* 세로 네온 */
        var nc = j % 2 ? '#ff4fa8' : '#6fe0ff';
        ctx.globalAlpha = 0.55 + 0.3 * Math.sin(t * 3 + j);
        r(ctx, bx2 + 24, 84 - bh2 + 8, 3, 12, nc);
        r(ctx, bx2 + 24, 84 - bh2 + 24, 3, 6, nc);
        ctx.globalAlpha = 1;
        /* 간판 글자 */
        ctx.fillStyle = '#140c1e'; ctx.fillRect(bx2 + 3, 84 - bh2 + 10, 18, 9);
        ctx.fillStyle = nc; ctx.globalAlpha = 0.8;
        ctx.font = '8px "GalmuriMono11", monospace'; ctx.textAlign = 'left';
        ctx.fillText(j === 0 ? '24' : j === 1 ? 'BAR' : j === 2 ? 'HOT' : j === 3 ? 'GAME' : 'HOTEL', bx2 + 4, 84 - bh2 + 18);
        ctx.globalAlpha = 1;
      }
      /* 보도·도로 */
      r(ctx, 0, 84, W, 10, '#241820');
      for (var s = 0; s < 14; s++) r(ctx, s * 12 + (t * 9 % 12), 88, 6, 1, '#3a2a34');
      r(ctx, 0, 94, W, 26, '#1a1218');
      for (var l = 0; l < 8; l++) r(ctx, l * 22 + (t * 14 % 22), 106, 10, 2, '#4a3a30');
      /* 웅덩이 반사 */
      ctx.globalAlpha = 0.3; ell(ctx, 50, 100, 16, 2, '#ff4fa8'); ell(ctx, 108, 102, 12, 2, '#6fe0ff'); ctx.globalAlpha = 1;
      /* 인물 — 같은 스프라이트, 같은 크기 규칙 */
      var hx = 44 + Math.sin(t * 0.9) * 6;
      actor(ctx, 'hero', hx, 100, { scale: 1, face: 1, state: (t * 2 | 0) % 4 === 0 ? 'attack' : 'walk', phase: t * 8, shadow: false });
      actor(ctx, 'punk', 112 - Math.sin(t * 1.4) * 8, 100, { scale: 1, face: -1, state: 'walk', phase: t * 7 + 1, shadow: false });
      /* 타격 이펙트 */
      if ((t * 2 | 0) % 3 === 0) {
        ctx.globalAlpha = 0.8;
        r(ctx, 62, 72, 9, 2, '#fff0d0'); r(ctx, 68, 70, 5, 2, '#ffd060');
        ctx.globalAlpha = 1;
      }
      /* 비 */
      ctx.strokeStyle = 'rgba(160,200,210,.28)'; ctx.lineWidth = 1;
      for (var q = 0; q < 16; q++) {
        var rx = (q * 41 + t * 90) % W, ry = (q * 29 + t * 120) % H;
        ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 1, ry + 4); ctx.stroke();
      }
      ctx.globalAlpha = 0.16;
      for (var sy = 0; sy < H; sy += 2) r(ctx, 0, sy, W, 1, '#000');
      ctx.globalAlpha = 1;
    },

    FIGHTING: function (ctx, t) {
      var W = 160, H = 120;
      /* 노을 진 옥상 — 아이언 피스트의 무대와 같은 하늘 */
      var bands = ['#25123c', '#33144a', '#4a1852', '#6c2154', '#8f2f52', '#b6444c', '#d2624a', '#e88a4c'];
      for (var i = 0; i < bands.length; i++) {
        ctx.fillStyle = bands[i];
        ctx.fillRect(0, i * 12, W, 12);
      }
      /* 해 */
      ctx.fillStyle = '#ffd36b';
      for (var sy = 0; sy < 34; sy += 3) {
        var half = Math.sqrt(Math.max(0, 18 * 18 - (sy - 17) * (sy - 17)));
        if (sy % 6 < 4) ctx.fillRect(80 - half, 40 + sy, half * 2, 3);
      }
      /* 원경 스카이라인 */
      for (var b = 0; b < 10; b++) {
        var bh = 12 + (b * 13) % 22, bx = b * 17 - 4;
        ctx.fillStyle = b % 2 ? '#1c1030' : '#241436';
        ctx.fillRect(bx, 72 - bh, 15, bh);
        for (var wy = 0; wy < 4; wy++) if ((b + wy) % 3 === 0) ctx.fillRect(bx + 3 + (wy % 2) * 6, 74 - bh + wy * 5, 1, 2);
      }
      /* 옥상 바닥과 난간 */
      ctx.fillStyle = '#2a1830'; ctx.fillRect(0, 72, W, 10);
      ctx.fillStyle = '#3a2340'; ctx.fillRect(0, 72, W, 2);
      ctx.fillStyle = '#1a0f22'; ctx.fillRect(0, 82, W, 38);
      for (var rg = 0; rg < 9; rg++) ctx.fillRect(rg * 18, 60, 2, 12);
      ctx.fillRect(0, 58, W, 2);
      /* 관중 대신 네온 간판 */
      ctx.fillStyle = '#120a1e'; ctx.fillRect(96, 66, 46, 10);
      ctx.fillStyle = '#ffd36b'; ctx.font = '7px "GalmuriMono11", monospace'; ctx.textAlign = 'center';
      ctx.globalAlpha = 0.8 + 0.2 * Math.sin(t * 3);
      ctx.fillText('199X', 119, 74); ctx.globalAlpha = 1;
      /* 무술가 둘 — 거리 캐릭터와 실루엣부터 다르다 */
      actor(ctx, 'karateka', 66 + Math.sin(t * 1.1) * 2, 100, { scale: 1, face: 1, state: (t * 1.6 | 0) % 4 === 0 ? 'attack' : 'idle', phase: t * 6, shadow: false });
      actor(ctx, 'rival', 100 - Math.sin(t * 1.1) * 2, 100, { scale: 1, face: -1, state: 'idle', phase: t * 6 + 1, shadow: false });
      if ((t * 2 | 0) % 3 === 0) { ctx.globalAlpha = 0.85; r(ctx, 74, 66, 8, 2, '#fff0c0'); r(ctx, 79, 63, 4, 3, '#ffd060'); ctx.globalAlpha = 1; }
      ctx.globalAlpha = 0.14;
      for (var sy2 = 0; sy2 < H; sy2 += 2) r(ctx, 0, sy2, W, 1, '#000');
      ctx.globalAlpha = 1;
    },

    RACING: function (ctx, t) {
      var W = 160, H = 120;
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#050a12'); g.addColorStop(0.45, '#0e1a2a'); g.addColorStop(0.62, '#241a1e'); g.addColorStop(1, '#0a0a10');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      for (var i = 0; i < 24; i++) r(ctx, (i * 37 + t * 6) % W, (i * 13) % 54, 1, 1, '#3a4a60');
      /* 산 */
      ctx.fillStyle = '#0d1622';
      ctx.beginPath(); ctx.moveTo(0, 60); ctx.lineTo(30, 38); ctx.lineTo(58, 58); ctx.lineTo(88, 34); ctx.lineTo(120, 58); ctx.lineTo(160, 42); ctx.lineTo(160, 66); ctx.lineTo(0, 66); ctx.fill();
      /* 도로 */
      poly(ctx, [[58, 64], [102, 64], [160, 120], [0, 120]], '#181a1e');
      poly(ctx, [[58, 64], [64, 64], [22, 120], [0, 120]], '#242830');
      poly(ctx, [[96, 64], [102, 64], [160, 120], [138, 120]], '#242830');
      /* 중앙선 */
      for (var d = 0; d < 7; d++) {
        var p = ((d + t * 3) % 7) / 7, yy = 65 + p * p * 54, hh = 1 + p * 5;
        r(ctx, 80 - p * 1.5, yy, 1 + p * 3, hh, '#e8e0c0');
      }
      /* 가드레일 */
      for (var rl = 0; rl < 6; rl++) {
        var rp = ((rl + t * 2.4) % 6) / 6;
        var yy2 = 66 + rp * rp * 50, xx = 56 - rp * 46;
        r(ctx, xx, yy2, 5 + rp * 3, 1 + (rp > 0.5 ? 1 : 0), '#8a8a70');
        if (rl % 2) r(ctx, 160 - (xx + 5), yy2, 5, 1, '#8a8a70');
      }
      /* 속도선 */
      ctx.globalAlpha = 0.35;
      for (var s = 0; s < 10; s++) {
        var sx = (s % 2 ? 12 : 148) + Math.sin(s + t) * 3;
        r(ctx, sx, 70 + ((s * 9 + t * 60) % 46), 1, 6 + (s % 3) * 4, '#c8d8e8');
      }
      ctx.globalAlpha = 1;
      /* 자동차 */
      sprite(ctx, 'car', 62, 92, 3, false);
      sprite(ctx, 'truck', 26, 70, 2, false);
      ellipseTail(ctx, 80, 112, 22, 3, '#ff5030');
      ctx.globalAlpha = 0.16;
      for (var sy = 0; sy < H; sy += 2) r(ctx, 0, sy, W, 1, '#000');
      ctx.globalAlpha = 1;
    },

    CLASSIC: function (ctx, t) {
      var W = 160, H = 120;
      r(ctx, 0, 0, W, H, '#0a0d07');
      /* 던전 벽돌 */
      for (var y = 0; y < 84; y += 12) {
        for (var x = -8; x < W; x += 20) {
          var ox = (y / 12) % 2 ? 10 : 0;
          r(ctx, x + ox, y, 18, 10, '#1a1c12');
          r(ctx, x + ox, y, 18, 1, '#252818');
          r(ctx, x + ox, y + 10, 18, 1, '#0e100a');
        }
      }
      /* 횃불 */
      [30, 132].forEach(function (fx, i) {
        r(ctx, fx, 34, 3, 12, '#4a3a20');
        var fl = 2 + Math.sin(t * 9 + i * 2) * 1.5;
        ctx.globalAlpha = 0.9; r(ctx, fx - 2, 26 - fl, 6, 8 + fl, '#e07a20');
        r(ctx, fx - 1, 24 - fl, 3, 6, '#ffd060'); ctx.globalAlpha = 1;
        var lg = ctx.createRadialGradient(fx, 32, 2, fx, 32, 34);
        lg.addColorStop(0, 'rgba(255,180,80,.2)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = lg; ctx.fillRect(fx - 34, 0, 68, 68);
      });
      /* 바닥 */
      r(ctx, 0, 84, W, 36, '#1a160e'); r(ctx, 0, 84, W, 2, '#2e2616');
      for (var tl = 0; tl < 5; tl++) r(ctx, tl * 36, 90, 28, 3, '#241e12');
      /* 코인 */
      for (var c = 0; c < 3; c++) {
        var cy = 62 + Math.round(Math.sin(t * 3 + c) * 2);
        r(ctx, 92 + c * 12, cy, 5, 7, '#8a6418'); r(ctx, 93 + c * 12, cy + 1, 3, 5, '#f0c040');
      }
      /* 슬라임·박쥐 */
      sprite(ctx, 'slime', 112, 84, 1, false);
      sprite(ctx, 'bat', 42, 40 + Math.sin(t * 2) * 6, 1, false);
      /* 주자 */
      actor(ctx, 'runner', 62, 86, { scale: 1, face: 1, state: (Math.sin(t * 3) > 0 ? 'walk' : 'idle'), phase: t * 10, shadow: false });
      if (Math.sin(t * 2) > 0.4) { r(ctx, 64, 70, 23, 2, '#c8b890'); }
      ctx.globalAlpha = 0.16;
      for (var sy = 0; sy < H; sy += 2) r(ctx, 0, sy, W, 1, '#000');
      ctx.globalAlpha = 1;
    }
  };
  function ellipseTail(ctx, x, y, rx, ry, c) { ctx.globalAlpha = 0.35; ell(ctx, x, y, rx, ry, c); ctx.globalAlpha = 1; }

  /* 캐비닛 모니터에 장면을 채운다 (장면은 160×120 좌표계) */
  function scene(ctx, genre, t, x, y, ww, hh) {
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, ww, hh); ctx.clip();
    ctx.translate(x, y);
    ctx.scale(ww / 160, hh / 120);
    (SCENES[genre] || SCENES.SHOOTING)(ctx, t || 0);
    ctx.restore();
  }

  /* ── 2.5D 캐비닛 (논리 120×170) ─────────────────────────── */
  var CAB_W = 120, CAB_H = 170;

  function skinColors(skin, pal) {
    var o = { body: pal.body, dark: pal.dark, light: pal.light, seam: pal.seam, marquee1: pal.marquee1, marquee2: pal.marquee2 };
    if (skin === 'skin-wood') { o.body = '#4a3420'; o.dark = '#241708'; o.light = '#6a4a2c'; o.seam = '#150d05'; }
    else if (skin === 'skin-chrome') { o.body = '#8a98a4'; o.dark = '#3a4650'; o.light = '#cdd8e0'; o.seam = '#1a2228'; }
    else if (skin === 'skin-neon') { o.body = '#173a34'; o.dark = '#081c18'; o.light = '#2a6a5a'; o.seam = '#04100c'; }
    else if (skin === 'skin-gold') { o.body = '#7a5a18'; o.dark = '#3a2808'; o.light = '#c8a040'; o.seam = '#1a1004'; }
    return o;
  }

  function cabDecal(ctx, id, x, y, ww, hh, pal) {
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, ww, hh); ctx.clip();
    r(ctx, x, y, ww, hh, rgba(pal.dark, 1));
    /* 세로 그라데이션 */
    var vg = ctx.createLinearGradient(0, y, 0, y + hh);
    vg.addColorStop(0, rgba(pal.light, 0.35));
    vg.addColorStop(0.5, rgba(pal.body, 0.2));
    vg.addColorStop(1, 'rgba(0,0,0,.45)');
    ctx.fillStyle = vg; ctx.fillRect(x, y, ww, hh);
    var a = pal.decal[0], b = pal.decal[1], c = pal.decal[2];
    if (id === 'shooting') {
      /* 로켓 + 별자리 + 궤도 */
      var rx = x + ww / 2, ry = y + 26;
      r(ctx, rx - 4, ry - 10, 8, 2, a);
      r(ctx, rx - 3, ry - 8, 6, 10, '#d8ecff');
      r(ctx, rx - 2, ry - 14, 4, 4, b);
      r(ctx, rx - 3, ry + 2, 6, 3, a);
      r(ctx, rx - 2, ry + 5, 4, 4, c);
      r(ctx, rx - 1, ry + 9, 2, 5, b);
      for (var i = 0; i < 6; i++) {
        r(ctx, x + 2 + (i * 3) % (ww - 4), y + 52 + i * 11, 1, 1, i % 2 ? a : '#ffffff');
      }
      ctx.strokeStyle = rgba(a, 0.4); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x + 1, y + 58); ctx.lineTo(x + ww - 2, y + 78); ctx.lineTo(x + 2, y + 100); ctx.stroke();
      ctx.strokeStyle = rgba(b, 0.3);
      ctx.beginPath(); ctx.ellipse(rx, y + hh - 20, ww * 0.34, 3, 0.2, 0, 7); ctx.stroke();
      /* 작은 별 (측면 하단) */
      r(ctx, rx - 1, y + hh - 34, 1, 3, rgba(b, 0.8));
      r(ctx, rx - 2, y + hh - 33, 3, 1, rgba(b, 0.8));
    } else if (id === 'puzzle') {
      var cols = [b, a, c, '#7a8ad8', b];
      for (var k = 0; k < 7; k++) {
        var bx = x + 1 + (k % 2) * 3, by = y + 10 + k * 13;
        r(ctx, bx, by, ww - 2, 9, '#2a2418');
        r(ctx, bx + 1, by + 1, ww - 4, 7, cols[k % 4]);
        r(ctx, bx + 1, by + 1, ww - 4, 1, 'rgba(255,255,255,.55)');
      }
      r(ctx, x, y + hh - 10, ww, 3, rgba(pal.trim, 0.8));
    } else if (id === 'action') {
      /* 네온 스카이라인 */
      for (var j = 0; j < 4; j++) {
        var bh = 16 + (j * 17) % 34, bx2 = x + 1 + j * 2;
        r(ctx, bx2, y + hh - 24 - bh, 2, bh, 'rgba(10,6,16,.85)');
        if (j % 2) r(ctx, bx2, y + hh - 24 - bh - 4, 1, 4, rgba(a, 0.9));
      }
      r(ctx, x, y + hh - 24, ww, 2, rgba(b, 0.8));
      r(ctx, x, y + 8, 2, hh - 40, rgba(a, 0.7));
      r(ctx, x + ww - 3, y + 20, 2, hh - 60, rgba(b, 0.5));
      for (var k2 = 0; k2 < 5; k2++) r(ctx, x + 2, y + 44 + k2 * 15, 2, 2, rgba(a, 0.9));
    } else if (id === 'fighting') {
      /* 주먹 + 붉은 띠 */
      var fx = x + ww / 2, fy = y + 34;
      r(ctx, fx - 4, fy - 6, 8, 8, rgba(b, 0.9));
      r(ctx, fx - 5, fy + 2, 10, 5, rgba(b, 0.9));
      r(ctx, fx - 4, fy - 6, 8, 1, rgba(c, 0.9));
      r(ctx, x, y + 54, ww, 3, rgba(a, 0.9));
      r(ctx, x, y + 62, ww, 1, rgba(a, 0.5));
      for (var f2 = 0; f2 < 4; f2++) r(ctx, x + 2 + f2 * 2, y + 74 + f2 * 12, 1, 8, rgba(a, 0.45));
    } else if (id === 'racing') {
      for (var s2 = 0; s2 < 6; s2++) r(ctx, x, y + 12 + s2 * 14, ww, 1, rgba(a, 0.75));
      for (var ck = 0; ck < 6; ck++) r(ctx, x + (ck % 2) * (ww / 2), y + hh - 30 + ((ck / 2) | 0) * 4, ww / 2, 4, ck % 2 ? '#e8e8e8' : '#1a1a1a');
      r(ctx, x + 2, y + 40, ww - 4, 2, rgba(b, 0.8));
      r(ctx, x + 2, y + 48, ww - 4, 1, rgba(b, 0.5));
    } else {
      r(ctx, x + 1, y + 12, 2, hh - 30, rgba(a, 0.6));
      r(ctx, x + ww - 3, y + 12, 2, hh - 30, rgba(a, 0.6));
      ctx.strokeStyle = rgba(a, 0.65); ctx.beginPath(); ctx.arc(x + ww / 2, y + 14, ww / 2 - 1, Math.PI, 0); ctx.stroke();
      r(ctx, x + ww / 2 - 2, y + hh - 34, 4, 9, rgba(b, 0.55));
      r(ctx, x + ww / 2 - 1, y + 20, 2, 4, rgba(b, 0.9));
      for (var t2 = 0; t2 < 3; t2++) r(ctx, x + 2, y + 40 + t2 * 14, ww - 4, 1, rgba(a, 0.3));
    }
    /* 측면 앞 모서리 하이라이트 */
    r(ctx, x, y, 1, hh, rgba('#ffffff', 0.18));
    r(ctx, x + ww - 1, y, 1, hh, rgba('#000000', 0.55));
    ctx.restore();
  }

  /* ── 캐비닛 PNG (2.5D 일러스트) ───────────────────────────
     PNG는 화면(CRT)만 뚫려 있어서 그 구멍 뒤에 진짜 게임 장면을 그린다. */
  var SCENE_OF = { shooting: 'SHOOTING', puzzle: 'PUZZLE', action: 'ACTION', fighting: 'FIGHTING', racing: 'RACING', classic: 'CLASSIC' };
  var TINT = {
    'skin-wood': 'rgba(150,92,40,.42)', 'skin-chrome': 'rgba(160,200,225,.34)',
    'skin-neon': 'rgba(40,230,185,.34)', 'skin-gold': 'rgba(235,180,60,.40)'
  };
  var CABTINT = {};
  function cabTinted(id, skin, ac) {
    var tint = TINT[skin];
    if (!tint) return ac.img;
    var key = id + '|' + skin;
    if (CABTINT[key]) return CABTINT[key];
    var cv = document.createElement('canvas');
    cv.width = ac.img.naturalWidth; cv.height = ac.img.naturalHeight;
    var c = cv.getContext('2d');
    c.drawImage(ac.img, 0, 0);
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = tint; c.fillRect(0, 0, cv.width, cv.height);
    c.globalCompositeOperation = 'destination-in';
    c.drawImage(ac.img, 0, 0);
    CABTINT[key] = cv;
    return cv;
  }
  function drawCabPNG(ctx, id, opt, ac, s) {
    var t = opt.t || 0;
    var HH = 162, WW = ac.w * (HH / ac.h);
    var dx = 62 - WW / 2, dy = 164 - HH;
    /* 바닥그림자 */
    ctx.globalAlpha = 0.5; ell(ctx, 62, 166, WW * 0.44, 5.5, '#000');
    ctx.globalAlpha = 0.28; ell(ctx, 62, 166, WW * 0.28, 3, '#000');
    ctx.globalAlpha = 1;
    var hole = null;
    if (ac.hole) {
      var hx = dx + ac.hole[0] * WW, hy = dy + ac.hole[1] * HH;
      var hw = ac.hole[2] * WW, hh = ac.hole[3] * HH;
      hole = [hx, hy, hw, hh];
      ctx.save();
      ctx.beginPath(); ctx.rect(hx, hy, hw, hh); ctx.clip();
      if (opt.off) {
        r(ctx, hx, hy, hw, hh, '#05070a');
      } else {
        scene(ctx, SCENE_OF[id] || 'SHOOTING', t, hx, hy, hw, hh);
      }
      ctx.restore();
    }
    /* 캐비닛 본체 */
    ctx.imageSmoothingEnabled = s < 0.98;
    ctx.drawImage(cabTinted(id, opt.skin, ac), dx, dy, WW, HH);
    ctx.imageSmoothingEnabled = true;
    /* CRT 유리 반사·주사선 */
    if (hole) {
      ctx.save();
      ctx.beginPath(); ctx.rect(hole[0], hole[1], hole[2], hole[3]); ctx.clip();
      ctx.globalAlpha = 0.09;
      poly(ctx, [[hole[0], hole[1]], [hole[0] + hole[2] * 0.34, hole[1]],
        [hole[0] + hole[2] * 0.16, hole[1] + hole[3]], [hole[0], hole[1] + hole[3]]], '#cfefff');
      ctx.globalAlpha = 0.13;
      for (var sy = hole[1]; sy < hole[1] + hole[3]; sy += 2) r(ctx, hole[0], sy, hole[2], 1, '#000');
      ctx.globalAlpha = 1;
      ctx.restore();
    }
  }

  /* opt: { t, s, skin, off, light } — off면 모니터가 꺼진 채로 그린다 */
  function cabinet(ctx, id, opt) {
    opt = opt || {};
    var t = opt.t || 0, s = opt.s || 1;
    var pal = PAL[id] || PAL.shooting;
    var col = skinColors(opt.skin, pal);
    ctx.save();
    ctx.scale(s, s);
    var ac = (w.ArcadeAssets && w.ArcadeAssets.cab) ? w.ArcadeAssets.cab(id) : null;
    if (ac) { drawCabPNG(ctx, id, opt, ac, s); ctx.restore(); return; }

    /* 바닥 그림자 */
    ctx.globalAlpha = 0.55;
    ell(ctx, 62, 166, 48, 5.5, '#000');
    ctx.globalAlpha = 0.3;
    ell(ctx, 62, 166, 30, 3, '#000');
    ctx.globalAlpha = 1;

    /* ── 오른쪽 측면 (두께) ── */
    poly(ctx, [[103, 6], [117, 13], [117, 162], [103, 153]], col.dark);
    poly(ctx, [[103, 6], [117, 13], [117, 17], [103, 9]], rgba('#ffffff', 0.10));
    poly(ctx, [[103, 6], [117, 13], [117, 16], [103, 8]], col.seam);
    /* 사이드 아트 */
    cabDecal(ctx, id, 105, 18, 11, 132, pal);
    /* 측면 하단을 받침대에 맞춘다 */
    poly(ctx, [[103, 153], [117, 159], [117, 162], [103, 156]], rgba('#000000', 0.5));
    /* 측면 앞 모서리 (T몰딩) */
    r(ctx, 101, 8, 2, 146, rgba('#ffffff', 0.16));
    r(ctx, 102, 8, 1, 146, rgba('#000000', 0.35));

    /* ── 몸통 ── */
    r(ctx, 6, 10, 97, 146, col.body);
    r(ctx, 6, 10, 97, 2, col.light);
    r(ctx, 6, 10, 2, 146, rgba(col.light, 0.55));
    r(ctx, 101, 10, 2, 144, rgba('#000000', 0.45));
    /* 몸통 옆면 무늬 (수직 홈) */
    for (var gx = 10; gx < 100; gx += 18) r(ctx, gx, 106, 1, 10, rgba('#000000', 0.18));

    /* ── 마퀴 (간판) ── */
    poly(ctx, [[9, 5], [101, 5], [103, 8], [103, 26], [9, 26], [7, 23], [7, 8]], '#08080a');
    var mg = ctx.createLinearGradient(0, 7, 0, 24);
    mg.addColorStop(0, col.marquee1); mg.addColorStop(0.55, col.marquee2); mg.addColorStop(1, rgba('#000000', 0.45));
    ctx.fillStyle = mg; ctx.fillRect(10, 7, 90, 17);
    /* 마퀴 사선 하이라이트 */
    ctx.globalAlpha = 0.22; ctx.fillStyle = '#fff';
    poly(ctx, [[12, 7], [40, 7], [30, 24], [10, 24]], '#ffffff'); ctx.globalAlpha = 1;
    /* 마퀴 테두리 */
    r(ctx, 10, 7, 90, 1, rgba('#ffffff', 0.4));
    r(ctx, 10, 7, 1, 17, rgba('#ffffff', 0.3));
    r(ctx, 10, 23, 90, 1, rgba('#000000', 0.5));
    /* 마퀴 옆면 (빛이 측면까지 감싼다) */
    poly(ctx, [[103, 8], [110, 11], [110, 25], [103, 26]], rgba(col.marquee2, 0.5));
    r(ctx, 104, 9, 5, 2, rgba('#ffffff', 0.16));
    /* 전구 (마퀴 아래) */
    for (var b = 0; b < 11; b++) {
      var on = Math.sin(t * 4 + b * 0.7) > -0.35;
      r(ctx, 11 + b * 8, 24, 2, 2, on ? '#ffe6a0' : '#5a4a20');
      if (on) { ctx.globalAlpha = 0.35; r(ctx, 10 + b * 8, 23, 4, 4, rgba(pal.glow, 0.6)); ctx.globalAlpha = 1; }
    }
    /* 마퀴 빛 번짐 */
    ctx.globalAlpha = 0.14 + 0.03 * Math.sin(t * 2);
    ell(ctx, 55, 27, 48, 10, pal.glow);
    ctx.globalAlpha = 1;

    /* ── 브라운관 베젤 ── */
    r(ctx, 11, 28, 90, 70, '#0b0b0d');
    poly(ctx, [[13, 30], [99, 30], [101, 32], [101, 94], [99, 96], [13, 96], [11, 94], [11, 32]], '#141418');
    poly(ctx, [[14, 31], [98, 31], [99, 33], [99, 93], [98, 95], [14, 95], [13, 93], [13, 33]], '#1d1d22');
    /* 베젤 안쪽 그늘 */
    poly(ctx, [[16, 33], [96, 33], [97, 35], [97, 91], [96, 93], [16, 93], [15, 91], [15, 35]], '#08080a');
    /* 화면 */
    var sx = 17, sy = 35, sw = 78, sh = 58;
    r(ctx, sx, sy, sw, sh, pal.screen);
    /* 점검 중인 기계도 화면에 무슨 게임인지 흐릿하게 남긴다 */
    scene(ctx, id === 'shooting' ? 'SHOOTING' : id === 'puzzle' ? 'PUZZLE' : id === 'action' ? 'ACTION' : id === 'fighting' ? 'FIGHTING' : id === 'racing' ? 'RACING' : 'CLASSIC', t, sx, sy, sw, sh);
    if (opt.off) {
      ctx.globalAlpha = 0.44;
      r(ctx, sx, sy, sw, sh, '#050608');
      ctx.globalAlpha = 0.08;
      for (var n = 0; n < 26; n++) r(ctx, sx + (n * 17) % sw, sy + (n * 23) % sh, 1, 1, '#8aa0a8');
      ctx.globalAlpha = 1;
    }
    /* 주사선 */
    ctx.globalAlpha = 0.16;
    for (var sc = sy; sc < sy + sh; sc += 2) r(ctx, sx, sc, sw, 1, '#000');
    ctx.globalAlpha = 1;
    /* 곡면 반사 (CRT 유리) */
    ctx.globalAlpha = 0.055;
    poly(ctx, [[sx + 3, sy], [sx + 22, sy], [sx + 10, sy + sh], [sx - 3, sy + sh]], '#cfefff');
    ctx.globalAlpha = 0.03;
    poly(ctx, [[sx + 30, sy], [sx + 39, sy], [sx + 26, sy + sh], [sx + 17, sy + sh]], '#ffffff');
    ctx.globalAlpha = 1;
    /* 유리 전체를 살짝 밝게 */
    ctx.globalAlpha = 0.05;
    r(ctx, sx, sy, sw, sh, '#bfe8ff');
    ctx.globalAlpha = 1;
    /* 곡면 모서리 그늘 */
    ctx.globalAlpha = 0.35;
    poly(ctx, [[sx, sy], [sx + 4, sy], [sx, sy + 6]], '#000000');
    poly(ctx, [[sx + sw, sy], [sx + sw - 4, sy], [sx + sw, sy + 6]], '#000000');
    poly(ctx, [[sx, sy + sh], [sx + 4, sy + sh], [sx, sy + sh - 6]], '#000000');
    poly(ctx, [[sx + sw, sy + sh], [sx + sw - 4, sy + sh], [sx + sw, sy + sh - 6]], '#000000');
    ctx.globalAlpha = 1;

    /* ── 조작 패널 (원근) ── */
    poly(ctx, [[8, 99], [102, 99], [106, 106], [4, 106]], col.light);
    poly(ctx, [[8, 99], [102, 99], [103, 101], [7, 101]], rgba('#ffffff', 0.18));
    poly(ctx, [[4, 106], [106, 106], [106, 116], [4, 116]], col.dark);
    r(ctx, 4, 116, 102, 2, '#050505');
    /* 조이스틱 */
    var jx = 24, jy = 103;
    ctx.globalAlpha = 0.5; ell(ctx, jx, jy + 1, 7, 2, '#000'); ctx.globalAlpha = 1;
    r(ctx, jx - 5, jy - 1, 10, 3, '#2a2a30');
    r(ctx, jx - 1, jy - 6, 2, 5, '#9a9aa4');
    ell(ctx, jx, jy - 8, 3.2, 3.2, '#c8302a');
    r(ctx, jx - 1, jy - 10, 1, 1, '#ffb0a0');
    /* 버튼 3개 + 스타트 2개 */
    var cols2 = ['#d8483a', '#e8b03a', '#4ac0a0'];
    for (var i2 = 0; i2 < 3; i2++) {
      var bx3 = 50 + i2 * 13, by3 = 103;
      ctx.globalAlpha = 0.5; ell(ctx, bx3, by3 + 1, 5, 1.5, '#000'); ctx.globalAlpha = 1;
      ell(ctx, bx3, by3 - 1, 4.2, 3.6, rgba('#000000', 0.5));
      ell(ctx, bx3, by3 - 2, 3.6, 3, cols2[i2]);
      r(ctx, bx3 - 1, by3 - 4, 2, 1, rgba('#ffffff', 0.55));
    }
    for (var i3 = 0; i3 < 2; i3++) {
      r(ctx, 92 + i3 * 8, 102, 6, 3, '#d8d0b8');
      r(ctx, 92 + i3 * 8, 102, 6, 1, '#f6f0e0');
    }
    /* 패널 배선 */
    r(ctx, 6, 110, 98, 1, rgba('#000000', 0.25));

    /* ── 동전 투입구 ── */
    r(ctx, 40, 122, 40, 26, '#0a0a0c');
    r(ctx, 41, 123, 38, 24, '#2a2a2e');
    r(ctx, 41, 123, 38, 2, '#56565e');
    r(ctx, 42, 125, 36, 1, rgba('#000000', 0.6));
    /* 동전 슬롯 두 개 */
    r(ctx, 47, 129, 9, 3, '#050505'); r(ctx, 47, 129, 9, 1, '#7a7a82');
    r(ctx, 64, 129, 9, 3, '#050505'); r(ctx, 64, 129, 9, 1, '#7a7a82');
    r(ctx, 50, 133, 3, 2, '#0a0a0c'); r(ctx, 67, 133, 3, 2, '#0a0a0c');
    /* 가격 표시 */
    r(ctx, 58, 126, 4, 4, '#8a7a30');
    r(ctx, 59, 127, 2, 2, '#e8c05a');
    /* 반환구 */
    r(ctx, 51, 138, 18, 4, '#141418'); r(ctx, 51, 138, 18, 1, '#4a4a52');
    r(ctx, 52, 139, 16, 2, '#050505');
    /* 나사 */
    r(ctx, 43, 125, 1, 1, '#6a6a72'); r(ctx, 76, 125, 1, 1, '#6a6a72');
    r(ctx, 43, 144, 1, 1, '#6a6a72'); r(ctx, 76, 144, 1, 1, '#6a6a72');
    /* 화면 빛이 조작 패널에 번지게 */
    ctx.globalAlpha = 0.10 + 0.02 * Math.sin(t * 3);
    ell(ctx, 58, 104, 34, 8, pal.glow);
    ctx.globalAlpha = 1;

    /* ── 킥 패널 통풍구 ── */
    for (var v = 0; v < 6; v++) r(ctx, 16 + v * 13, 150, 8, 2, rgba('#000000', 0.35));
    r(ctx, 12, 144, 76, 1, rgba('#ffffff', 0.06));

    /* ── 받침대 ── */
    r(ctx, 4, 156, 102, 8, col.dark);
    r(ctx, 4, 156, 102, 2, rgba('#ffffff', 0.14));
    r(ctx, 4, 162, 102, 2, '#050505');
    poly(ctx, [[106, 156], [116, 159], [116, 162], [106, 162]], '#050505');

    /* ── 1998/희귀 표시 없음 — 상태는 DOM이 덮는다 ── */
    ctx.restore();
  }

  /* ── 캐비닛 위 장식(간판 등) 없이, 씬만 그리는 함수 ───── */
  function preview(ctx, genre, t) {
    var W = 160, H = 120;
    var cw = (ctx.canvas && ctx.canvas.width) || W;
    var ch = (ctx.canvas && ctx.canvas.height) || H;
    ctx.save();
    ctx.scale(cw / W, ch / H);
    ctx.clearRect(0, 0, W, H);
    scene(ctx, genre, t, 0, 0, W, H);
    ctx.restore();
  }

  /* ── 장식 아이템 ───────────────────────────────────────── */
  function neonText(ctx, text, x, y, color, size, t, seed) {
    ctx.save();
    ctx.font = (size || 10) + 'px "GalmuriMono11", monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var flick = 0.86 + Math.abs(Math.sin(t * 9 + seed)) * 0.14;
    if (Math.sin(t * 1.3 + seed) > 0.982) flick = 0.25;
    ctx.globalAlpha = flick * 0.55;
    ctx.shadowColor = color; ctx.shadowBlur = 8;
    ctx.fillStyle = color; ctx.fillText(text, x, y);
    ctx.globalAlpha = flick;
    ctx.shadowBlur = 2; ctx.fillText(text, x, y);
    ctx.restore();
  }
  function rim(ctx, x, y, ww, hh, color) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    r(ctx, x, y, ww, 1, color);
    r(ctx, x, y, 1, hh, color);
    ctx.globalAlpha = 0.25;
    r(ctx, x, y + hh - 1, ww, 1, color);
    r(ctx, x + ww - 1, y, 1, hh, color);
    ctx.restore();
  }

  var ART_ALIAS = { 'lim-neon-star': 'neon-name', 'lim-poster-gold': 'poster-star', 'lim-disco-hall': 'ceil-disco' };

  function decor(ctx, id, x, y, ww, hh, t, opt) {
    t = t || 0; opt = opt || {};
    id = ART_ALIAS[id] || id;
    ctx.save();
    var ix = x, iy = y, iw = ww, ih = hh;
    switch (id) {
      case 'neon-open':
        r(ctx, ix, iy, iw, ih, '#171a12');
        ctx.strokeStyle = '#2c2f22'; ctx.strokeRect(ix + .5, iy + .5, iw - 1, ih - 1);
        neonText(ctx, 'OPEN', ix + iw / 2, iy + ih / 2, opt.color || '#f05a3c', Math.max(9, ih * .34), t, 1);
        rim(ctx, ix, iy, iw, ih, '#8a6a3a');
        break;
      case 'neon-game':
        r(ctx, ix, iy, iw, ih, '#0f1a14');
        ctx.strokeStyle = '#22322a'; ctx.strokeRect(ix + .5, iy + .5, iw - 1, ih - 1);
        neonText(ctx, 'GAME', ix + iw / 2, iy + ih / 2, '#5ce0a0', Math.max(9, ih * .34), t, 2);
        rim(ctx, ix, iy, iw, ih, '#4a8a6a');
        break;
      case 'neon-coin':
        r(ctx, ix, iy, iw, ih, '#1a1710');
        ctx.strokeStyle = '#33291a'; ctx.strokeRect(ix + .5, iy + .5, iw - 1, ih - 1);
        neonText(ctx, 'COIN', ix + iw / 2, iy + ih / 2, '#f0c040', Math.max(9, ih * .32), t, 3);
        rim(ctx, ix, iy, iw, ih, '#8a7028');
        break;
      case 'neon-name':
        r(ctx, ix, iy, iw, ih, '#141018');
        ctx.strokeStyle = '#342a3a'; ctx.strokeRect(ix + .5, iy + .5, iw - 1, ih - 1);
        neonText(ctx, 'MY ARCADE', ix + iw / 2, iy + ih / 2, '#e86a9a', Math.max(8, ih * .26), t, 4);
        rim(ctx, ix, iy, iw, ih, '#8a5a72');
        break;
      case 'poster-star': {
        /* 은하 포스터: 남색 하늘 + 행성 + 제목 띠 */
        r(ctx, ix, iy, iw, ih, '#0a0812');
        var pg2 = ctx.createLinearGradient(0, iy, 0, iy + ih);
        pg2.addColorStop(0, '#241a3e'); pg2.addColorStop(0.6, '#121a34'); pg2.addColorStop(1, '#0a0c18');
        ctx.fillStyle = pg2; ctx.fillRect(ix + 2, iy + 2, iw - 4, ih - 4);
        for (var s = 0; s < 14; s++) {
          r(ctx, ix + 4 + (s * 13) % (iw - 8), iy + 4 + (s * 19) % (ih * 0.6), 1, 1, s % 3 ? '#8a9ac8' : '#e8eef8');
        }
        /* 행성 */
        ell(ctx, ix + iw * 0.62, iy + ih * 0.46, Math.min(iw, ih) * 0.19, Math.min(iw, ih) * 0.19, '#c8783a');
        ell(ctx, ix + iw * 0.6, iy + ih * 0.44, Math.min(iw, ih) * 0.15, Math.min(iw, ih) * 0.15, '#e0a05a');
        ctx.strokeStyle = '#e0b070'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(ix + iw * 0.62, iy + ih * 0.46, Math.min(iw, ih) * 0.3, Math.min(iw, ih) * 0.07, -0.3, 0, 7); ctx.stroke();
        /* 기체 */
        var sxp = ix + iw * 0.3, syp = iy + ih * 0.66;
        r(ctx, sxp - 1, syp - 5, 3, 9, '#e8f2ff');
        r(ctx, sxp - 4, syp + 1, 9, 2, '#8ad8f0');
        r(ctx, sxp - 2, syp + 3, 5, 2, '#f0a03c');
        /* 타이틀 띠 */
        r(ctx, ix + 2, iy + ih * 0.78, iw - 4, ih * 0.14, '#7a2018');
        r(ctx, ix + 3, iy + ih * 0.78 + 1, iw - 6, 1, '#e05a3c');
        ctx.save();
        ctx.font = Math.max(6, Math.round(ih * 0.11)) + 'px "GalmuriMono11", monospace';
        ctx.textAlign = 'center'; ctx.fillStyle = '#ffe0a0';
        ctx.fillText('STAR 1987', ix + iw / 2, iy + ih * 0.88);
        ctx.restore();
        rim(ctx, ix, iy, iw, ih, '#9a8a5a');
        break;
      }
      case 'poster-fist': {
        r(ctx, ix, iy, iw, ih, '#1a0c10');
        var fgd = ctx.createLinearGradient(0, iy, 0, iy + ih);
        fgd.addColorStop(0, '#4a1418'); fgd.addColorStop(1, '#1a080a');
        ctx.fillStyle = fgd; ctx.fillRect(ix + 2, iy + 2, iw - 4, ih - 4);
        /* 주먹 실루엇 */
        var mx = ix + iw * 0.52, my = iy + ih * 0.42, mr = Math.min(iw, ih) * 0.2;
        r(ctx, mx - mr * 1.1, my - mr, mr * 2.2, mr * 1.9, '#e8c060');
        r(ctx, mx - mr * 0.9, my - mr * 1.3, mr * 0.55, mr * 0.5, '#e8c060');
        r(ctx, mx - mr * 0.2, my - mr * 1.45, mr * 0.55, mr * 0.65, '#e8c060');
        r(ctx, mx + mr * 0.5, my - mr * 1.3, mr * 0.55, mr * 0.5, '#e8c060');
        r(ctx, mx - mr * 1.1, my + mr * 0.4, mr * 2.2, mr * 0.5, '#7a5a18');
        /* 대각선 띠 */
        r(ctx, ix + 2, iy + ih * 0.7, iw - 4, ih * 0.06, '#e0553c');
        ctx.save();
        ctx.font = Math.max(6, Math.round(ih * 0.12)) + 'px "GalmuriMono11", monospace';
        ctx.textAlign = 'center'; ctx.fillStyle = '#ffe8b0';
        ctx.fillText('3PAN 2WIN', ix + iw / 2, iy + ih * 0.84);
        ctx.restore();
        rim(ctx, ix, iy, iw, ih, '#8a5a44');
        break;
      }
      case 'poster-turbo': {
        r(ctx, ix, iy, iw, ih, '#080e14');
        var tg = ctx.createLinearGradient(0, iy, 0, iy + ih);
        tg.addColorStop(0, '#0e2036'); tg.addColorStop(0.55, '#241a2c'); tg.addColorStop(1, '#120c12');
        ctx.fillStyle = tg; ctx.fillRect(ix + 2, iy + 2, iw - 4, ih - 4);
        /* 원근 도로 */
        poly(ctx, [[ix + iw * 0.42, iy + ih * 0.42], [ix + iw * 0.58, iy + ih * 0.42], [ix + iw * 0.92, iy + ih], [ix + iw * 0.08, iy + ih]], '#1a1e28');
        for (var d2 = 0; d2 < 4; d2++) {
          var pp = d2 / 4 + (t * 0.3) % 0.25;
          r(ctx, ix + iw * (0.5 - 0.02 * pp), iy + ih * (0.45 + pp * 0.5), 2 + pp * 3, 1 + pp * 4, '#e8e0c0');
        }
        /* 자동차 */
        var cx2 = ix + iw * 0.5 + Math.sin(t * 1.2) * iw * 0.06;
        r(ctx, cx2 - iw * 0.1, iy + ih * 0.62, iw * 0.2, ih * 0.1, '#e0b040');
        r(ctx, cx2 - iw * 0.13, iy + ih * 0.68, iw * 0.26, ih * 0.05, '#c05030');
        r(ctx, cx2 - iw * 0.08, iy + ih * 0.6, iw * 0.16, ih * 0.03, '#a8e0f0');
        r(ctx, ix + 2, iy + ih * 0.82, iw - 4, ih * 0.1, '#101820');
        ctx.save();
        ctx.font = Math.max(6, Math.round(ih * 0.11)) + 'px "GalmuriMono11", monospace';
        ctx.textAlign = 'center'; ctx.fillStyle = '#f0c060';
        ctx.fillText('HWY 99', ix + iw / 2, iy + ih * 0.9);
        ctx.restore();
        rim(ctx, ix, iy, iw, ih, '#5a7a8a');
        break;
      }
      case 'poster-dungeon': {
        r(ctx, ix, iy, iw, ih, '#100e08');
        var dg2 = ctx.createLinearGradient(0, iy, 0, iy + ih);
        dg2.addColorStop(0, '#221c10'); dg2.addColorStop(1, '#0a0804');
        ctx.fillStyle = dg2; ctx.fillRect(ix + 2, iy + 2, iw - 4, ih - 4);
        /* 벽돌 */
        for (var by = 0; by < 4; by++) for (var bx3 = 0; bx3 < 3; bx3++) {
          r(ctx, ix + 3 + bx3 * (iw - 6) / 3, iy + 3 + by * ih * 0.16, (iw - 6) / 3 - 1, ih * 0.13, (by + bx3) % 2 ? '#2a2416' : '#221c10');
        }
        /* 횃불 */
        var fx3 = ix + iw * 0.24, fy3 = iy + ih * 0.36;
        r(ctx, fx3 - 1, fy3, 3, ih * 0.18, '#4a3a20');
        var fl2 = Math.sin(t * 9) * 1.5;
        r(ctx, fx3 - 2, fy3 - 5 - fl2, 5, 7 + fl2, '#e07a20');
        r(ctx, fx3 - 1, fy3 - 7 - fl2, 3, 5, '#ffd060');
        /* 주자 */
        var rx3 = ix + iw * 0.58, ry3 = iy + ih * 0.66;
        r(ctx, rx3 - 3, ry3 - 8, 6, 9, '#e8dcc0');
        r(ctx, rx3 - 2, ry3 - 13, 4, 5, '#f0c8a0');
        r(ctx, rx3 - 3, ry3 + 1, 3, 5, '#2b3a5c');
        r(ctx, rx3 + 1, ry3 + 1, 3, 5, '#2b3a5c');
        r(ctx, ix + 2, iy + ih * 0.84, iw - 4, ih * 0.09, '#241a0e');
        rim(ctx, ix, iy, iw, ih, '#7a6a3a');
        break;
      }
      case 'wall-clock': {
        var cx2 = ix + iw / 2, cy2 = iy + ih / 2, rr = Math.min(iw, ih) * .34;
        ctx.fillStyle = '#d8ceb0'; ctx.beginPath(); ctx.arc(cx2, cy2, rr, 0, 7); ctx.fill();
        ctx.fillStyle = '#2a2418'; ctx.beginPath(); ctx.arc(cx2, cy2, rr * .86, 0, 7); ctx.fill();
        ctx.strokeStyle = '#e8e0c8'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(cx2, cy2); ctx.lineTo(cx2 + Math.cos(t * .5 - 1.57) * rr * .55, cy2 + Math.sin(t * .5 - 1.57) * rr * .55); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx2, cy2); ctx.lineTo(cx2 + Math.cos(t * .04 - 1.57) * rr * .38, cy2 + Math.sin(t * .04 - 1.57) * rr * .38); ctx.stroke();
        r(ctx, cx2 - 1, cy2 - 1, 2, 2, '#e0553c');
        break;
      }
      case 'wall-speaker': {
        /* 어두운 벽에서도 보이게 밝은 테두리 */
        rim(ctx, ix + iw * .12, iy + ih * .06, iw * .76, ih * .88, '#c8b48a');
        r(ctx, ix + iw * .15, iy + ih * .08, iw * .7, ih * .84, '#1c1a14');
        r(ctx, ix + iw * .18, iy + ih * .1, iw * .64, ih * .8, '#2a2820');
        r(ctx, ix + iw * .18, iy + ih * .1, iw * .64, 1, '#4a4636');
        ctx.fillStyle = '#12110d'; ctx.beginPath(); ctx.arc(ix + iw / 2, iy + ih * .36, iw * .16, 0, 7); ctx.fill();
        ctx.fillStyle = '#3a382c'; ctx.beginPath(); ctx.arc(ix + iw / 2, iy + ih * .36, iw * .16, 0, 7); ctx.stroke();
        ctx.fillStyle = '#12110d'; ctx.beginPath(); ctx.arc(ix + iw / 2, iy + ih * .7, iw * .1, 0, 7); ctx.fill();
        r(ctx, ix + iw * .46, iy + ih * .34, 2, 2, '#6a6650');
        break;
      }
      case 'wall-tile': {
        for (var ty = 0; ty < 4; ty++) for (var tx2 = 0; tx2 < 3; tx2++) {
          var tile = (ty + tx2) % 2 ? '#d8d0b4' : '#c6bda0';
          r(ctx, ix + tx2 * iw / 3, iy + ty * ih / 4, iw / 3 - 1, ih / 4 - 1, tile);
          r(ctx, ix + tx2 * iw / 3, iy + ty * ih / 4, iw / 3 - 1, 1, '#f0e8d0');
          r(ctx, ix + tx2 * iw / 3, iy + ty * ih / 4 + ih / 4 - 2, iw / 3 - 1, 1, '#8a8068');
        }
        rim(ctx, ix, iy, iw, ih, '#f0e8cc');
        break;
      }
      case 'floor-gacha': {
        var gw = iw * .7, gx = ix + (iw - gw) / 2;
        rim(ctx, ix + 2, iy + 2, iw - 4, ih - 4, '#c8b48a');
        r(ctx, gx, iy + ih * .12, gw, ih * .48, '#b8d8d0');
        ctx.globalAlpha = .55; r(ctx, gx + 2, iy + ih * .14, gw - 4, ih * .12, '#e8f4f0'); ctx.globalAlpha = 1;
        var caps = [['#e0553c', .3], ['#f0b040', .55], ['#58c47a', .8], ['#5a9ad8', .45], ['#e08a3c', .7]];
        for (var c2 = 0; c2 < 5; c2++) {
          var cxp = gx + 4 + (c2 * 7 + (t * 2) % 5) % Math.max(1, gw - 10), cyp = iy + ih * (.2 + (c2 % 3) * .12);
          ctx.fillStyle = caps[c2][0]; ctx.beginPath(); ctx.arc(cxp, cyp, 2.2, 0, 7); ctx.fill();
        }
        r(ctx, gx, iy + ih * .58, gw, ih * .32, '#c84030');
        r(ctx, gx, iy + ih * .58, gw, 1, '#f07a5a');
        r(ctx, gx + gw * .2, iy + ih * .63, gw * .6, ih * .1, '#2a1410');
        r(ctx, gx + gw * .3, iy + ih * .66, gw * .4, 2, '#f0c060');
        r(ctx, gx + gw * .35, iy + ih * .82, gw * .3, 2, '#8a2a20');
        break;
      }
      case 'floor-snack': {
        rim(ctx, ix + iw * .1, iy + ih * .02, iw * .8, ih * .96, '#d8b48a');
        r(ctx, ix + iw * .12, iy + ih * .04, iw * .76, ih * .92, '#a83428');
        r(ctx, ix + iw * .12, iy + ih * .04, iw * .76, 2, '#e06a4a');
        r(ctx, ix + iw * .16, iy + ih * .1, iw * .68, ih * .38, '#d8e4dc');
        for (var sn = 0; sn < 6; sn++) {
          r(ctx, ix + iw * .2 + (sn % 3) * iw * .2, iy + ih * .15 + ((sn / 3) | 0) * ih * .16, iw * .14, ih * .11,
            ['#f0b040', '#e0553c', '#58c47a', '#e8e0c0', '#c87a3a', '#5a9ad8'][sn]);
        }
        r(ctx, ix + iw * .2, iy + ih * .58, iw * .6, ih * .2, '#2a0e0a');
        for (var bt = 0; bt < 3; bt++) r(ctx, ix + iw * .26 + bt * iw * .16, iy + ih * .62, iw * .1, ih * .1, '#d8ceb0');
        r(ctx, ix + iw * .3, iy + ih * .84, iw * .4, 2, '#f0c060');
        break;
      }
      case 'floor-sofa': {
        rim(ctx, ix + iw * .04, iy + ih * .28, iw * .92, ih * .54, '#c8a878');
        r(ctx, ix + iw * .05, iy + ih * .3, iw * .9, ih * .5, '#5a4630');
        r(ctx, ix + iw * .05, iy + ih * .3, iw * .9, ih * .12, '#7a6040');
        r(ctx, ix + iw * .1, iy + ih * .4, iw * .36, ih * .25, '#7a6038');
        r(ctx, ix + iw * .54, iy + ih * .4, iw * .36, ih * .25, '#7a6038');
        r(ctx, ix + iw * .05, iy + ih * .28, iw * .1, ih * .5, '#4a3a28');
        r(ctx, ix + iw * .85, iy + ih * .28, iw * .1, ih * .5, '#4a3a28');
        r(ctx, ix + iw * .08, iy + ih * .8, iw * .06, ih * .14, '#2a2018');
        r(ctx, ix + iw * .86, iy + ih * .8, iw * .06, ih * .14, '#2a2018');
        break;
      }
      case 'floor-planter': {
        var potW = iw * .5;
        rim(ctx, ix + (iw - potW) / 2, iy + ih * .6, potW, ih * .3, '#c87a4a');
        r(ctx, ix + (iw - potW) / 2, iy + ih * .62, potW, ih * .28, '#8a4a30');
        r(ctx, ix + (iw - potW) / 2, iy + ih * .62, potW, ih * .06, '#a85a38');
        for (var lf = 0; lf < 5; lf++) {
          var ang = -1.9 + lf * .48, len = ih * (.26 + (lf % 2) * .08);
          ctx.strokeStyle = lf % 2 ? '#5a9a48' : '#4a8a3a'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(ix + iw / 2, iy + ih * .64);
          ctx.quadraticCurveTo(ix + iw / 2 + Math.cos(ang) * len * .6, iy + ih * .64 + Math.sin(ang) * len * .8,
            ix + iw / 2 + Math.cos(ang) * len, iy + ih * .64 + Math.sin(ang) * len); ctx.stroke();
        }
        break;
      }
      case 'floor-stool': {
        rim(ctx, ix + iw * .18, iy + ih * .4, iw * .64, ih * .2, '#f07a5a');
        r(ctx, ix + iw * .2, iy + ih * .42, iw * .6, ih * .16, '#c84a38');
        r(ctx, ix + iw * .2, iy + ih * .42, iw * .6, ih * .05, '#e86048');
        r(ctx, ix + iw * .24, iy + ih * .58, iw * .08, ih * .3, '#a83a2c');
        r(ctx, ix + iw * .68, iy + ih * .58, iw * .08, ih * .3, '#a83a2c');
        r(ctx, ix + iw * .3, iy + ih * .82, iw * .4, 2, '#7a2a20');
        break;
      }
      case 'floor-counter': {
        rim(ctx, ix + iw * .03, iy + ih * .16, iw * .94, ih * .72, '#e0c89a');
        r(ctx, ix + iw * .04, iy + ih * .42, iw * .92, ih * .44, '#5a4630');
        r(ctx, ix + iw * .04, iy + ih * .42, iw * .92, ih * .08, '#7a6040');
        r(ctx, ix + iw * .08, iy + ih * .18, iw * .84, ih * .26, '#a8c8c0');
        ctx.globalAlpha = .5; r(ctx, ix + iw * .1, iy + ih * .2, iw * .3, ih * .1, '#ffffff'); ctx.globalAlpha = 1;
        for (var cn2 = 0; cn2 < 6; cn2++) r(ctx, ix + iw * .14 + cn2 * iw * .1, iy + ih * .32 + (cn2 % 2) * 3, 4, 2, '#e0b040');
        r(ctx, ix + iw * .4, iy + ih * .58, iw * .2, ih * .08, '#2a1e14');
        break;
      }
      case 'floor-carpet': {
        rim(ctx, ix + iw * .04, iy + ih * .54, iw * .92, ih * .36, '#4a8a7a');
        r(ctx, ix + iw * .05, iy + ih * .55, iw * .9, ih * .34, '#1e4a46');
        ctx.strokeStyle = '#2f6a60'; ctx.strokeRect(ix + iw * .1, iy + ih * .6, iw * .8, ih * .24);
        var scx = ix + iw * .5, scy = iy + ih * .72;
        ctx.fillStyle = '#c8833a'; ctx.beginPath();
        for (var i = 0; i < 10; i++) { var a = i * Math.PI / 5 - 1.57, rr2 = i % 2 ? 3 : 7; ctx.lineTo(scx + Math.cos(a) * rr2, scy + Math.sin(a) * rr2 * .7); }
        ctx.closePath(); ctx.fill();
        break;
      }
      case 'ceil-lamp': {
        ctx.save(); ctx.globalAlpha = .18; ctx.fillStyle = '#f0e0a0';
        ctx.beginPath(); ctx.moveTo(ix + iw * .35, iy + ih * .5); ctx.lineTo(ix + iw * .1, iy + ih); ctx.lineTo(ix + iw * .9, iy + ih); ctx.lineTo(ix + iw * .65, iy + ih * .5); ctx.fill(); ctx.restore();
        r(ctx, ix + iw * .15, iy + ih * .26, iw * .7, ih * .16, '#e8e4cc');
        r(ctx, ix + iw * .15, iy + ih * .42, iw * .7, ih * .08, '#c8c4a8');
        r(ctx, ix + iw * .4, iy + ih * .1, iw * .2, ih * .16, '#8a8a78');
        break;
      }
      case 'ceil-banner': {
        r(ctx, ix, iy, iw, ih * .2, '#2a2418');
        ctx.fillStyle = '#b83828'; ctx.beginPath();
        ctx.moveTo(ix + iw * .08, iy + ih * .16); ctx.lineTo(ix + iw * .92, iy + ih * .16);
        ctx.lineTo(ix + iw * .86, iy + ih * .9); ctx.lineTo(ix + iw * .5, iy + ih * .76); ctx.lineTo(ix + iw * .14, iy + ih * .9); ctx.closePath(); ctx.fill();
        r(ctx, ix + iw * .2, iy + ih * .32, iw * .6, 2, '#f0d8a0');
        r(ctx, ix + iw * .26, iy + ih * .45, iw * .48, 2, '#f0d8a0');
        r(ctx, ix + iw * .3, iy + ih * .58, iw * .4, 2, '#f0d8a0');
        break;
      }
      case 'ceil-disco': {
        var dcx = ix + iw / 2, dcy = iy + ih * .34, dr = Math.min(iw, ih) * .22;
        for (var f = 0; f < 10; f++) {
          ctx.fillStyle = ['#c8d0d8', '#8a94a0', '#e8eef0'][f % 3];
          ctx.beginPath(); ctx.moveTo(dcx, dcy);
          ctx.lineTo(dcx + Math.cos(f * .628 + t * .4) * dr, dcy + Math.sin(f * .628 + t * .4) * dr);
          ctx.lineTo(dcx + Math.cos(f * .628 + .628 + t * .4) * dr, dcy + Math.sin(f * .628 + .628 + t * .4) * dr);
          ctx.closePath(); ctx.fill();
        }
        r(ctx, dcx - 1, iy, 2, ih * .14, '#6a6a60');
        for (var sp2 = 0; sp2 < 5; sp2++) {
          ctx.globalAlpha = .35 + .25 * Math.sin(t * 2 + sp2);
          r(ctx, ix + (sp2 * 23 + t * 6) % iw, iy + ih * .66, 2, 2, ['#f0c060', '#7fe0c8', '#e0553c'][sp2 % 3]);
          ctx.globalAlpha = 1;
        }
        break;
      }
      default:
        r(ctx, ix, iy, iw, ih, '#2a2a24');
        ctx.strokeStyle = '#4a4a3e'; ctx.strokeRect(ix + .5, iy + .5, iw - 1, ih - 1);
    }
    ctx.restore();
  }

  /* ── 꾸미기 방 (320×200) ──────────────────────────────────── */
  var SLOTS = {
    sign:  { x: 104, y: 12, w: 112, h: 42, label: '간판' },
    ceil1: { x: 34, y: 6, w: 56, h: 30, label: '천장 왼쪽' },
    ceil2: { x: 230, y: 6, w: 56, h: 30, label: '천장 오른쪽' },
    wall1: { x: 18, y: 58, w: 42, h: 54, label: '벽 왼쪽' },
    wall2: { x: 68, y: 58, w: 42, h: 54, label: '벽 안쪽 왼쪽' },
    wall3: { x: 210, y: 58, w: 42, h: 54, label: '벽 안쪽 오른쪽' },
    wall4: { x: 260, y: 58, w: 42, h: 54, label: '벽 오른쪽' },
    floor1: { x: 10, y: 150, w: 54, h: 44, label: '바닥 1' },
    floor2: { x: 70, y: 150, w: 54, h: 44, label: '바닥 2' },
    floor3: { x: 133, y: 150, w: 54, h: 44, label: '바닥 3' },
    floor4: { x: 196, y: 150, w: 54, h: 44, label: '바닥 4' },
    floor5: { x: 256, y: 150, w: 54, h: 44, label: '바닥 5' }
  };
  var SLOT_KIND = { sign: 'sign', ceil1: 'ceiling', ceil2: 'ceiling', wall1: 'wall', wall2: 'wall', wall3: 'wall', wall4: 'wall', floor1: 'floor', floor2: 'floor', floor3: 'floor', floor4: 'floor', floor5: 'floor' };

  function room(ctx, ww, hh, o) {
    o = o || {};
    var t = o.t || 0, theme = o.theme || 'modern';
    var warm = theme === '1998' || theme === 'night';
    var s = Math.min(ww / 320, hh / 200);
    ctx.save();
    ctx.clearRect(0, 0, ww, hh);
    ctx.translate((ww - 320 * s) / 2, (hh - 200 * s) / 2);
    ctx.scale(s, s);
    ctx.beginPath(); ctx.rect(0, 0, 320, 200); ctx.clip();

    /* 벽 */
    var wg = ctx.createLinearGradient(0, 0, 0, 132);
    wg.addColorStop(0, warm ? '#2e2318' : '#1a211b');
    wg.addColorStop(1, warm ? '#1c1610' : '#11160f');
    ctx.fillStyle = wg; ctx.fillRect(0, 0, 320, 132);
    for (var px = 0; px < 320; px += 40) {
      ctx.fillStyle = warm ? 'rgba(255,220,170,.045)' : 'rgba(190,240,220,.035)';
      ctx.fillRect(px, 0, 1, 132);
      ctx.fillStyle = 'rgba(0,0,0,.22)';
      ctx.fillRect(px + 39, 0, 1, 132);
    }
    r(ctx, 0, 0, 320, 7, warm ? '#3a2a18' : '#2a352c');
    r(ctx, 0, 7, 320, 2, warm ? '#4a3620' : '#33413a');
    r(ctx, 0, 112, 320, 18, warm ? '#2e2318' : '#1e2720');
    r(ctx, 0, 112, 320, 2, warm ? '#453420' : '#2f3d33');

    /* 천장 조명 */
    [70, 250].forEach(function (lx) {
      ctx.fillStyle = warm ? 'rgba(255,200,120,.16)' : 'rgba(200,255,230,.13)';
      ctx.beginPath(); ctx.moveTo(lx - 18, 18); ctx.lineTo(lx - 46, 118); ctx.lineTo(lx + 46, 118); ctx.lineTo(lx + 18, 18); ctx.fill();
      /* 빛 줄기 디더 */
      dither(ctx, lx - 30, 20, 60, 90, warm ? 'rgba(255,220,160,.05)' : 'rgba(200,255,235,.04)', 3);
      r(ctx, lx - 16, 8, 32, 5, warm ? '#e8d8b0' : '#dfe8d8');
      r(ctx, lx - 16, 13, 32, 3, warm ? '#b8a078' : '#a8b8a8');
      r(ctx, lx - 2, 2, 4, 7, warm ? '#6a5a40' : '#5a6a5c');
    });

    /* 바닥 */
    var fg = ctx.createLinearGradient(0, 130, 0, 200);
    fg.addColorStop(0, warm ? '#3a2c1c' : '#232d24');
    fg.addColorStop(1, warm ? '#1a1208' : '#0e150f');
    ctx.fillStyle = fg; ctx.fillRect(0, 130, 320, 70);
    for (var row = 0; row < 6; row++) {
      var y0 = 130 + row * row * 2.2 + row * 3;
      var hh2 = 4 + row * 1.6;
      for (var col = -8; col < 16; col++) {
        var spread = 1 + row * 0.11;
        var x0 = 160 + col * 20 * spread - 10 * spread;
        var ww2 = 20 * spread;
        if (x0 > 320 || x0 + ww2 < 0) continue;
        ctx.fillStyle = ((row + col) % 2 === 0) ? (warm ? 'rgba(120,70,30,.26)' : 'rgba(40,90,78,.28)')
          : (warm ? 'rgba(200,160,90,.08)' : 'rgba(120,200,170,.05)');
        ctx.fillRect(x0, y0, ww2, hh2);
      }
    }

    /* 캐비닛 3대 — 로비와 같은 그림을 작게 */
    var cabs = [
      { x: 26, id: 'shooting' }, { x: 118, id: 'puzzle' }, { x: 210, id: 'action' }
    ];
    var pal0 = PAL;
    cabs.forEach(function (c) {
      /* 바닥에 비치는 불빛 */
      ctx.save();
      ctx.globalAlpha = 0.14;
      var sg = ctx.createRadialGradient(c.x + 22, 166, 2, c.x + 22, 166, 34);
      sg.addColorStop(0, (PAL[c.id] || PAL.shooting).glow);
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sg; ctx.fillRect(c.x - 14, 148, 72, 34);
      ctx.restore();
      ctx.save();
      ctx.translate(c.x, 96);
      cabinet(ctx, c.id, { t: t + c.x, s: 0.42, skin: o.skin || 'skin-stock' });
      ctx.restore();
    });

    /* 벽 슬롯 */
    var placed = o.placed || {};
    ['wall1', 'wall2', 'wall3', 'wall4', 'ceil1', 'ceil2', 'sign', 'floor1', 'floor2', 'floor3', 'floor4', 'floor5'].forEach(function (k) {
      var sl = SLOTS[k], item = placed[k];
      if (item) decor(ctx, item, sl.x, sl.y, sl.w, sl.h, t, { color: o.accent });
    });

    if (o.highlight) {
      Object.keys(SLOTS).forEach(function (k) {
        if (SLOT_KIND[k] !== o.highlight) return;
        var sl = SLOTS[k];
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = 'rgba(240,190,90,' + (0.55 + 0.25 * Math.sin(t * 4)) + ')';
        ctx.lineWidth = 1;
        ctx.strokeRect(sl.x + .5, sl.y + .5, sl.w - 1, sl.h - 1);
        ctx.restore();
      });
    }

    /* 조명 번짐 + 비네트 */
    var g = ctx.createRadialGradient(160, 20, 5, 160, 90, 210);
    g.addColorStop(0, warm ? 'rgba(255,190,90,.11)' : 'rgba(120,240,210,.07)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 320, 200);
    var vg = ctx.createRadialGradient(160, 100, 60, 160, 100, 210);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.45)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, 320, 200);
    ctx.restore();
  }

  /* ── 작은 아이콘 ───────────────────────────────────────── */
  function coin(ctx, x, y, rr) {
    ctx.fillStyle = '#c8952e'; ctx.beginPath(); ctx.arc(x, y, rr, 0, 7); ctx.fill();
    ctx.fillStyle = '#f0c050'; ctx.beginPath(); ctx.arc(x, y, rr * .82, 0, 7); ctx.fill();
    ctx.fillStyle = '#a87820'; ctx.fillRect(x - 1, y - rr * .45, 2, rr * .9);
    ctx.fillStyle = '#fff0c0'; ctx.fillRect(x - rr * .5, y - rr * .5, 2, 2);
  }
  function ticket(ctx, x, y, ww, hh) {
    r(ctx, x, y, ww, hh, '#d8b060');
    r(ctx, x + 2, y + 2, ww - 4, hh - 4, '#e8c878');
    r(ctx, x + ww * .18, y + 3, 1, hh - 6, '#a8843c');
    r(ctx, x + ww * .82, y + 3, 1, hh - 6, '#a8843c');
    r(ctx, x + ww * .3, y + hh * .4, ww * .4, 2, '#8a6a28');
  }

  w.ArcadeArt = {
    preview: preview, scene: scene, cabinet: cabinet, decor: decor, room: room,
    SLOTS: SLOTS, SLOT_KIND: SLOT_KIND, coin: coin, ticket: ticket, hash: hash, rgba: rgba,
    cabinetSize: { w: CAB_W, h: CAB_H }, pal: PAL, sprite: sprite, actor: actor, block: block,
    BLOCK: BLOCK, sprSize: sprSize, dither: dither
  };
})(window);
