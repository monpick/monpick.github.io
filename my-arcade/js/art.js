/* MY ARCADE — art
   16비트 픽셀 느낌의 절차적 드로잉. 외부 이미지 없이 전부 여기서 그린다. */
(function (w) {
  'use strict';

  function r(ctx, x, y, ww, hh, c) { ctx.fillStyle = c; ctx.fillRect(x, y, ww, hh); }
  function rgba(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967295; }

  /* ── 캐비닛 화면 미리보기 160×120 ─────────────────────────── */
  function preview(ctx, genre, t, hue) {
    var W = 160, H = 120;
    var cw = (ctx.canvas && ctx.canvas.width) || W;
    var ch = (ctx.canvas && ctx.canvas.height) || H;
    ctx.save();
    ctx.scale(cw / W, ch / H);
    ctx.clearRect(0, 0, W, H);
    var k = genre || 'SHOOTING';
    if (k === 'SHOOTING') {
      r(ctx, 0, 0, W, H, '#060d14');
      for (var i = 0; i < 26; i++) {
        var sx = (i * 53 + t * (7 + (i % 5) * 5)) % W;
        var sy = (i * 37 + t * (14 + i % 7)) % H;
        r(ctx, sx | 0, sy | 0, 1, 1, i % 4 ? '#3d5f75' : '#a8d8e8');
      }
      r(ctx, 80, 34, 26, 3, '#5a2a2a');
      r(ctx, 68, 37, 50, 8, '#d8402f');
      r(ctx, 74, 40, 8, 3, '#f0c060'); r(ctx, 90, 40, 8, 3, '#f0c060');
      r(ctx, 79, 82, 6, 12, '#7fe0c8'); r(ctx, 88, 86, 6, 10, '#7fe0c8');
      r(ctx, 85, 72, 4, 10, '#e8e4d0');
      r(ctx, 85, 62, 2, 10, '#f5d76e');
      for (var b = 0; b < 3; b++) {
        var bx = 30 + ((t * 26 + b * 47) % 100), by = 20 + b * 16;
        r(ctx, bx, by, 2, 2, '#f0a03c'); r(ctx, bx, by + 3, 2, 2, '#f0a03c');
      }
      if ((t * 2 | 0) % 5 === 0) { r(ctx, 24, 66, 3, 3, '#f5f0d8'); r(ctx, 132, 30, 3, 3, '#f5f0d8'); }
      ctx.globalAlpha = .35; r(ctx, 0, 108, W, 12, '#0a1a22'); ctx.globalAlpha = 1;
      r(ctx, 4, 110, 3, 3, '#e0553c'); r(ctx, 9, 110, 3, 3, '#e0553c');
      r(ctx, 148, 110, 8, 3, '#7fe0c8');
    } else if (k === 'ACTION') {
      r(ctx, 0, 0, W, H, '#0a0c16');
      r(ctx, 0, 26, W, 4, '#151a2c');
      var city = ['#141a30', '#1a2038', '#101528'];
      for (var c = 0; c < 7; c++) {
        var bw = 18 + (c * 13) % 16, bh = 22 + (c * 29) % 30;
        r(ctx, c * 24 - 4, 30 - bh, bw, bh, city[c % 3]);
        for (var wy = 0; wy < 4; wy++) for (var wx = 0; wx < 3; wx++) {
          if ((c + wy + wx) % 3 === 0) r(ctx, c * 24 + 2 + wx * 5, 32 - bh + wy * 6, 2, 3, '#e0b040');
        }
      }
      // 네온 간판
      ctx.fillStyle = '#e0553c'; ctx.font = '9px monospace'; ctx.fillText('HOTEL', 104, 44);
      ctx.strokeStyle = '#e0553c'; ctx.lineWidth = 1; ctx.globalAlpha = .5; ctx.strokeRect(102, 35, 40, 12); ctx.globalAlpha = 1;
      r(ctx, 0, 96, W, 24, '#131422');
      for (var s = -1; s < 10; s++) { r(ctx, s * 22 + (t * 10 % 22), 102, 13, 1, '#2b2f48'); }
      // 캐릭터
      var bob = Math.sin(t * 6) * 1 | 0;
      r(ctx, 38, 76 + bob, 10, 16, '#e8dcc0');
      r(ctx, 40, 70 + bob, 7, 7, '#f0c8a0');
      r(ctx, 39, 71 + bob, 8, 3, '#2a1d18');
      r(ctx, 36, 78 + bob, 4, 9, '#e8dcc0'); r(ctx, 34, 86 + bob, 4, 6, '#f0c8a0');
      r(ctx, 34, 92 + bob, 5, 3, '#2b2f48'); r(ctx, 42, 92 + bob, 5, 3, '#2b2f48');
      // 적
      var ex = 100 - (t * 14 % 40);
      r(ctx, ex, 78, 11, 15, '#b84838');
      r(ctx, ex + 2, 72, 7, 7, '#e0a878');
      r(ctx, ex - 4, 80, 4, 8, '#b84838'); r(ctx, ex + 11, 80, 4, 8, '#b84838');
      if ((t * 3 | 0) % 6 < 2) {
        r(ctx, 54, 77, 12, 2, '#f5f0d8'); r(ctx, 62, 74, 4, 3, '#f0c060');
        r(ctx, 58, 72, 2, 2, '#ffffff');
      }
      ctx.globalAlpha = .3; r(ctx, 0, 108, W, 12, '#080a10'); ctx.globalAlpha = 1;
      r(ctx, 96, 111, 40, 3, '#3a1d1d'); r(ctx, 96, 111, 22, 3, '#e0553c');
    } else if (k === 'PUZZLE') {
      r(ctx, 0, 0, W, H, '#0d1410');
      r(ctx, 34, 8, 92, 104, '#111b15');
      ctx.strokeStyle = '#223327'; ctx.strokeRect(33.5, 7.5, 93, 105);
      var cols = ['#e0553c', '#f0b040', '#58c47a', '#5a9ad8'];
      var gx = 38, gy = 14, cell = 14;
      var stack = [3, 4, 2, 5, 3, 4];
      for (var col = 0; col < 6; col++) {
        for (var row = 0; row < stack[col]; row++) {
          var cc = cols[(col * 3 + row * 5) % 4];
          r(ctx, gx + col * cell + 1, gy + 88 - row * cell, 12, 12, cc);
          r(ctx, gx + col * cell + 3, gy + 90 - row * cell, 4, 3, rgba('#ffffff', .35));
        }
      }
      var fall = (t * 22) % 84;
      var fx = 38 + ((t * 1.6 | 0) % 4) * cell;
      r(ctx, fx + 1, gy + fall, 12, 12, cols[(t | 0) % 4]);
      r(ctx, fx + 1, gy + fall + cell, 12, 12, cols[((t | 0) + 2) % 4]);
      if ((t * 4 | 0) % 4 === 0) {
        for (var p = 0; p < 6; p++) r(ctx, 50 + p * 3, 70 - (p % 3) * 6, 2, 2, '#f5f0d8');
      }
      r(ctx, 4, 4, 26, 8, '#1a2a1e'); r(ctx, 6, 6, 12, 4, '#58c47a');
      r(ctx, 130, 4, 26, 8, '#1a2a1e'); r(ctx, 132, 6, 8, 4, '#f0b040');
    } else if (k === 'FIGHTING') {
      r(ctx, 0, 0, W, H, '#100b12');
      r(ctx, 0, 0, W, 34, '#1a1220');
      r(ctx, 0, 92, W, 28, '#170f18');
      ctx.fillStyle = '#3a2333'; ctx.fillRect(0, 90, W, 3);
      // 관중
      for (var g = 0; g < 14; g++) { var gx2 = g * 12 + 2; r(ctx, gx2, 84 + (g % 3), 8, 8, g % 2 ? '#221a28' : '#2a1f30'); r(ctx, gx2 + 2, 86 + (g % 3), 4, 4, '#3a2a38'); }
      // 파이터 1
      var p1 = 42, b1 = Math.sin(t * 7) * 2 | 0;
      r(ctx, p1, 50 + b1, 9, 15, '#e8dcc0');
      r(ctx, p1 + 1, 43 + b1, 7, 7, '#f0c8a0'); r(ctx, p1, 44 + b1, 9, 2, '#2a1d18');
      r(ctx, p1 + 9, 52 + b1, 12, 4, '#f0c8a0');
      r(ctx, p1 + 2, 65 + b1, 4, 16, '#2b3a5c'); r(ctx, p1 + 6, 65 + b1, 4, 16, '#2b3a5c');
      // 파이터 2
      var p2 = 106, b2 = Math.cos(t * 7) * 2 | 0;
      r(ctx, p2, 48 + b2, 10, 16, '#c0453a');
      r(ctx, p2 + 2, 41 + b2, 7, 7, '#d8a070'); r(ctx, p2 + 2, 42 + b2, 7, 2, '#20140f');
      r(ctx, p2 - 11, 52 + b2, 12, 4, '#d8a070');
      r(ctx, p2 + 2, 64 + b2, 4, 17, '#3a2020'); r(ctx, p2 + 7, 64 + b2, 4, 17, '#3a2020');
      // 타격
      if ((t * 3 | 0) % 4 < 2) {
        r(ctx, 64, 52, 18, 3, '#f5f0d8'); r(ctx, 78, 46, 8, 3, '#f0c060'); r(ctx, 80, 58, 8, 3, '#f0c060');
        ctx.globalAlpha = .5; r(ctx, 60, 50, 3, 7, '#f5f0d8'); ctx.globalAlpha = 1;
      }
      r(ctx, 10, 8, 62, 4, '#2a1a22'); r(ctx, 10, 8, 40, 4, '#e0553c');
      r(ctx, 88, 8, 62, 4, '#2a1a22'); r(ctx, 88, 8, 26, 4, '#5a9ad8');
    } else if (k === 'RACING') {
      r(ctx, 0, 0, W, 52, '#070d16');
      for (var st = 0; st < 20; st++) r(ctx, (st * 37 + t * 4) % W, (st * 11) % 48, 1, 1, '#31445c');
      r(ctx, 0, 52, W, 18, '#121a20');
      for (var m = 0; m < 9; m++) { var mx = m * 20 - (t * 18 % 20); r(ctx, mx, 54, 12, 12, m % 2 ? '#1a2228' : '#141c22'); }
      // 도로
      ctx.fillStyle = '#1c2226'; ctx.beginPath(); ctx.moveTo(30, 70); ctx.lineTo(0, 120); ctx.lineTo(160, 120); ctx.lineTo(130, 70); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#3a4448'; ctx.beginPath(); ctx.moveTo(30, 70); ctx.lineTo(0, 120); ctx.moveTo(130, 70); ctx.lineTo(160, 120); ctx.stroke();
      for (var d = 0; d < 7; d++) {
        var p = ((d + t * 2.2) % 7) / 7, yy = 72 + p * p * 48, hh = 2 + p * 6;
        r(ctx, 80 - p * 2, yy, 2 + p * 5, hh, '#d8d0b0');
      }
      // 자동차
      var carx = 80 + Math.sin(t * 1.8) * 22;
      r(ctx, carx - 12, 96, 24, 10, '#c84838'); r(ctx, carx - 8, 92, 16, 6, '#e0553c');
      r(ctx, carx - 7, 93, 5, 4, '#9cc8d8'); r(ctx, carx + 2, 93, 5, 4, '#9cc8d8');
      r(ctx, carx - 14, 99, 3, 4, '#0a0a0a'); r(ctx, carx + 11, 99, 3, 4, '#0a0a0a');
      r(ctx, carx - 9, 106, 6, 2, '#f0c060'); r(ctx, carx + 3, 106, 6, 2, '#f0c060');
      r(ctx, 4, 8, 30, 9, '#111a20'); r(ctx, 6, 10, 18, 5, '#e0b040');
      r(ctx, 126, 8, 30, 9, '#111a20'); r(ctx, 128, 10, 20, 5, '#58c47a');
    } else {
      r(ctx, 0, 0, W, H, '#0a110b');
      for (var q = 0; q < 12; q++) r(ctx, (q * 29 + 5), (q * 17 + 9) % 80, 1, 1, '#31402a');
      r(ctx, 0, 96, W, 24, '#131a10');
      var tiles = [0, 40, 74, 116, 140];
      for (var tt = 0; tt < tiles.length; tt++) {
        var tx = tiles[tt] - (t * 12 % 160);
        if (tx < -40) tx += 200;
        r(ctx, tx, 88, 26, 8, '#3e4a2a'); r(ctx, tx, 88, 26, 2, '#5c6e3a');
        for (var sp = 0; sp < 3; sp++) r(ctx, tx + 4 + sp * 7, 78, 2, 10, '#4a5a30');
      }
      var jx = 50 + Math.sin(t * 2.2) * 20;
      var jy = 60 + Math.abs(Math.sin(t * 4)) * -12;
      r(ctx, jx, jy, 8, 11, '#e8dcc0'); r(ctx, jx + 1, jy - 6, 6, 6, '#f0c8a0');
      r(ctx, jx - 3, jy + 2, 3, 6, '#e8dcc0'); r(ctx, jx + 8, jy + 2, 3, 6, '#e8dcc0');
      r(ctx, jx + 1, jy + 11, 3, 5, '#2b3a5c'); r(ctx, jx + 5, jy + 11, 3, 5, '#2b3a5c');
      for (var cn = 0; cn < 3; cn++) {
        var cx = 90 + cn * 16, cy = 58 + Math.sin(t * 4 + cn) * 3;
        r(ctx, cx, cy, 5, 5, '#f0c060'); r(ctx, cx + 1, cy + 1, 3, 3, '#f5e6a0');
      }
      r(ctx, 130, 34, 16, 20, '#6b2f2a'); r(ctx, 132, 30, 12, 5, '#c0453a');
      r(ctx, 133, 38, 3, 3, '#f0c060'); r(ctx, 139, 38, 3, 3, '#f0c060');
    }
    ctx.restore();
  }

  /* ── 장식 아이템 ───────────────────────────────────────────── */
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

  function decor(ctx, id, x, y, ww, hh, t, opt) {
    t = t || 0; opt = opt || {};
    ctx.save();
    var ix = x, iy = y, iw = ww, ih = hh;
    switch (id) {
      case 'neon-open':
        r(ctx, ix, iy, iw, ih, '#171a12');
        ctx.strokeStyle = '#2c2f22'; ctx.strokeRect(ix + .5, iy + .5, iw - 1, ih - 1);
        neonText(ctx, 'OPEN', ix + iw / 2, iy + ih / 2, opt.color || '#f05a3c', Math.max(9, ih * .34), t, 1);
        break;
      case 'neon-game':
        r(ctx, ix, iy, iw, ih, '#0f1a14');
        ctx.strokeStyle = '#22322a'; ctx.strokeRect(ix + .5, iy + .5, iw - 1, ih - 1);
        neonText(ctx, 'GAME', ix + iw / 2, iy + ih / 2, '#5ce0a0', Math.max(9, ih * .34), t, 2);
        break;
      case 'neon-coin':
        r(ctx, ix, iy, iw, ih, '#1a1710');
        ctx.strokeStyle = '#33291a'; ctx.strokeRect(ix + .5, iy + .5, iw - 1, ih - 1);
        neonText(ctx, 'COIN', ix + iw / 2, iy + ih / 2, '#f0c040', Math.max(9, ih * .32), t, 3);
        break;
      case 'neon-name':
        r(ctx, ix, iy, iw, ih, '#141018');
        ctx.strokeStyle = '#342a3a'; ctx.strokeRect(ix + .5, iy + .5, iw - 1, ih - 1);
        neonText(ctx, 'MY ARCADE', ix + iw / 2, iy + ih / 2, '#e86a9a', Math.max(8, ih * .26), t, 4);
        break;
      case 'poster-star': {
        r(ctx, ix, iy, iw, ih, '#1b1610');
        r(ctx, ix + 2, iy + 2, iw - 4, ih - 4, '#2a2038');
        for (var s = 0; s < 9; s++) r(ctx, ix + 4 + (s * 11) % (iw - 8), iy + 4 + (s * 17) % (ih - 14), 1, 1, '#e8e0c0');
        r(ctx, ix + iw * .4, iy + ih * .45, iw * .2, ih * .26, '#c8c0a8');
        r(ctx, ix + iw * .4, iy + ih * .35, iw * .2, ih * .12, '#d8402f');
        r(ctx, ix + iw * .18, iy + ih * .72, iw * .64, 2, '#e0b040');
        break;
      }
      case 'poster-fist': {
        r(ctx, ix, iy, iw, ih, '#1a1210');
        r(ctx, ix + 2, iy + 2, iw - 4, ih - 4, '#301a16');
        r(ctx, ix + iw * .3, iy + ih * .3, iw * .4, ih * .36, '#d8a070');
        r(ctx, ix + iw * .26, iy + ih * .42, iw * .48, ih * .16, '#c89060');
        r(ctx, ix + iw * .34, iy + ih * .16, iw * .32, 3, '#e0553c');
        r(ctx, ix + iw * .3, iy + ih * .78, iw * .4, 2, '#e0553c');
        break;
      }
      case 'poster-turbo': {
        r(ctx, ix, iy, iw, ih, '#0c1218');
        r(ctx, ix + 2, iy + 2, iw - 4, ih - 4, '#101a24');
        r(ctx, ix + 3, iy + ih * .62, iw - 6, 2, '#3a4a56');
        var cx = ix + iw * .5 + Math.sin(t * 1.5) * 4;
        r(ctx, cx - iw * .12, iy + ih * .5, iw * .24, ih * .10, '#e0b040');
        r(ctx, cx - iw * .16, iy + ih * .54, iw * .32, ih * .04, '#c05030');
        r(ctx, ix + iw * .15, iy + ih * .2, iw * .7, 2, '#f0c060');
        break;
      }
      case 'poster-dungeon': {
        r(ctx, ix, iy, iw, ih, '#12100c');
        r(ctx, ix + 2, iy + 2, iw - 4, ih - 4, '#1e1a12');
        r(ctx, ix + iw * .3, iy + ih * .55, iw * .4, ih * .22, '#3a3020');
        r(ctx, ix + iw * .42, iy + ih * .3, iw * .16, ih * .3, '#e8dcc0');
        r(ctx, ix + iw * .44, iy + ih * .24, iw * .12, ih * .1, '#f0c8a0');
        r(ctx, ix + iw * .18, iy + ih * .42, 4, 6, '#e08030');
        r(ctx, ix + iw * .18, iy + ih * .38, 3, 4, '#f0c060');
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
        r(ctx, ix + iw * .15, iy + ih * .08, iw * .7, ih * .84, '#1c1a14');
        r(ctx, ix + iw * .18, iy + ih * .1, iw * .64, ih * .8, '#2a2820');
        ctx.fillStyle = '#15140f'; ctx.beginPath(); ctx.arc(ix + iw / 2, iy + ih * .36, iw * .16, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.arc(ix + iw / 2, iy + ih * .7, iw * .1, 0, 7); ctx.fill();
        r(ctx, ix + iw * .46, iy + ih * .34, 2, 2, '#3a3830');
        break;
      }
      case 'wall-tile': {
        for (var ty = 0; ty < 4; ty++) for (var tx2 = 0; tx2 < 3; tx2++) {
          r(ctx, ix + tx2 * iw / 3, iy + ty * ih / 4, iw / 3 - 1, ih / 4 - 1, (ty + tx2) % 2 ? '#c8c0a4' : '#bcb498');
        }
        break;
      }
      case 'floor-gacha': {
        var gw = iw * .7, gx = ix + (iw - gw) / 2;
        r(ctx, gx, iy + ih * .12, gw, ih * .48, '#b8d8d0');
        ctx.globalAlpha = .55; r(ctx, gx + 2, iy + ih * .14, gw - 4, ih * .12, '#e8f4f0'); ctx.globalAlpha = 1;
        var caps = [['#e0553c', .3], ['#f0b040', .55], ['#58c47a', .8], ['#5a9ad8', .45], ['#e08a3c', .7]];
        for (var c2 = 0; c2 < 5; c2++) {
          var cxp = gx + 4 + (c2 * 7 + (t * 2) % 5) % (gw - 10), cyp = iy + ih * (.2 + (c2 % 3) * .12);
          ctx.fillStyle = caps[c2][0]; ctx.beginPath(); ctx.arc(cxp, cyp, 2.2, 0, 7); ctx.fill();
        }
        r(ctx, gx, iy + ih * .58, gw, ih * .32, '#c84030');
        r(ctx, gx + gw * .2, iy + ih * .63, gw * .6, ih * .1, '#2a1410');
        r(ctx, gx + gw * .3, iy + ih * .66, gw * .4, 2, '#f0c060');
        r(ctx, gx + gw * .35, iy + ih * .82, gw * .3, 2, '#8a2a20');
        break;
      }
      case 'floor-snack': {
        r(ctx, ix + iw * .12, iy + ih * .04, iw * .76, ih * .92, '#a83428');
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
        r(ctx, ix + iw * .05, iy + ih * .3, iw * .9, ih * .5, '#5a4630');
        r(ctx, ix + iw * .05, iy + ih * .3, iw * .9, ih * .12, '#6e5638');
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
        r(ctx, ix + (iw - potW) / 2, iy + ih * .62, potW, ih * .28, '#8a4a30');
        r(ctx, ix + (iw - potW) / 2, iy + ih * .62, potW, ih * .06, '#a85a38');
        for (var lf = 0; lf < 5; lf++) {
          var ang = -1.9 + lf * .48, len = ih * (.26 + (lf % 2) * .08);
          ctx.strokeStyle = lf % 2 ? '#4a7a3a' : '#3d6a30'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(ix + iw / 2, iy + ih * .64);
          ctx.quadraticCurveTo(ix + iw / 2 + Math.cos(ang) * len * .6, iy + ih * .64 + Math.sin(ang) * len * .8,
            ix + iw / 2 + Math.cos(ang) * len, iy + ih * .64 + Math.sin(ang) * len); ctx.stroke();
        }
        break;
      }
      case 'floor-stool': {
        r(ctx, ix + iw * .2, iy + ih * .42, iw * .6, ih * .16, '#c84a38');
        r(ctx, ix + iw * .2, iy + ih * .42, iw * .6, ih * .05, '#e06048');
        r(ctx, ix + iw * .24, iy + ih * .58, iw * .08, ih * .3, '#a83a2c');
        r(ctx, ix + iw * .68, iy + ih * .58, iw * .08, ih * .3, '#a83a2c');
        r(ctx, ix + iw * .3, iy + ih * .82, iw * .4, 2, '#7a2a20');
        break;
      }
      case 'floor-counter': {
        r(ctx, ix + iw * .04, iy + ih * .42, iw * .92, ih * .44, '#5a4630');
        r(ctx, ix + iw * .04, iy + ih * .42, iw * .92, ih * .08, '#7a6040');
        r(ctx, ix + iw * .08, iy + ih * .18, iw * .84, ih * .26, '#a8c8c0');
        ctx.globalAlpha = .5; r(ctx, ix + iw * .1, iy + ih * .2, iw * .3, ih * .1, '#ffffff'); ctx.globalAlpha = 1;
        for (var cn2 = 0; cn2 < 6; cn2++) r(ctx, ix + iw * .14 + cn2 * iw * .1, iy + ih * .32 + (cn2 % 2) * 3, 4, 2, '#e0b040');
        r(ctx, ix + iw * .4, iy + ih * .58, iw * .2, ih * .08, '#2a1e14');
        break;
      }
      case 'floor-carpet': {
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
    var warm = theme === '1998';
    var s = Math.min(ww / 320, hh / 200);
    ctx.save();
    ctx.clearRect(0, 0, ww, hh);
    ctx.translate((ww - 320 * s) / 2, (hh - 200 * s) / 2);
    ctx.scale(s, s);
    ctx.beginPath(); ctx.rect(0, 0, 320, 200); ctx.clip();

    // 벽
    var wallTop = warm ? '#2a2016' : '#1a211b';
    var wallBot = warm ? '#1c1610' : '#11160f';
    var wg = ctx.createLinearGradient(0, 0, 0, 132);
    wg.addColorStop(0, wallTop); wg.addColorStop(1, wallBot);
    ctx.fillStyle = wg; ctx.fillRect(0, 0, 320, 132);
    // 벽 패널
    for (var px = 0; px < 320; px += 40) {
      ctx.fillStyle = warm ? 'rgba(255,220,170,.035)' : 'rgba(190,240,220,.03)';
      ctx.fillRect(px, 0, 1, 132);
      ctx.fillStyle = warm ? 'rgba(0,0,0,.18)' : 'rgba(0,0,0,.22)';
      ctx.fillRect(px + 39, 0, 1, 132);
    }
    // 상단 몰딩
    r(ctx, 0, 0, 320, 7, warm ? '#3a2a18' : '#2a352c');
    r(ctx, 0, 7, 320, 2, warm ? '#4a3620' : '#33413a');
    // 걸레받이
    r(ctx, 0, 112, 320, 18, warm ? '#2e2318' : '#1e2720');
    r(ctx, 0, 112, 320, 2, warm ? '#453420' : '#2f3d33');
    // 벽 얼룩
    for (var st = 0; st < 9; st++) {
      ctx.fillStyle = 'rgba(0,0,0,.08)';
      ctx.beginPath(); ctx.ellipse(20 + (st * 53) % 300, 30 + (st * 31) % 90, 12 + st % 9, 5, 0, 0, 7); ctx.fill();
    }

    // 천장 조명
    [70, 250].forEach(function (lx) {
      ctx.fillStyle = warm ? 'rgba(255,200,120,.16)' : 'rgba(200,255,230,.13)';
      ctx.beginPath(); ctx.moveTo(lx - 18, 18); ctx.lineTo(lx - 46, 118); ctx.lineTo(lx + 46, 118); ctx.lineTo(lx + 18, 18); ctx.fill();
      r(ctx, lx - 16, 8, 32, 5, warm ? '#e8d8b0' : '#dfe8d8');
      r(ctx, lx - 16, 13, 32, 3, warm ? '#b8a078' : '#a8b8a8');
      r(ctx, lx - 2, 2, 4, 7, warm ? '#6a5a40' : '#5a6a5c');
    });

    // 바닥
    var fg = ctx.createLinearGradient(0, 130, 0, 200);
    fg.addColorStop(0, warm ? '#3a2c1c' : '#232d24');
    fg.addColorStop(1, warm ? '#1a1208' : '#0e150f');
    ctx.fillStyle = fg; ctx.fillRect(0, 130, 320, 70);
    // 체크 카펫 (원근)
    for (var row = 0; row < 6; row++) {
      var y0 = 130 + row * row * 2.2 + row * 3;
      var hh2 = 4 + row * 1.6;
      for (var col = -8; col < 16; col++) {
        var spread = 1 + row * 0.11;
        var x0 = 160 + col * 20 * spread - 10 * spread;
        var ww2 = 20 * spread;
        if (x0 > 320 || x0 + ww2 < 0) continue;
        ctx.fillStyle = ((row + col) % 2 === 0) ? (warm ? 'rgba(120,70,30,.22)' : 'rgba(40,90,78,.28)')
          : (warm ? 'rgba(200,160,90,.07)' : 'rgba(120,200,170,.05)');
        ctx.fillRect(x0, y0, ww2, hh2);
      }
    }
    // 바닥 반사
    ctx.globalAlpha = .08; r(ctx, 0, 130, 320, 12, '#ffffff'); ctx.globalAlpha = 1;

    // 캐비닛 세 대
    var cabs = [
      { x: 34, m: '#8a2f28', scr: '#123038' },
      { x: 124, m: '#2a3a5c', scr: '#2a1030' },
      { x: 214, m: '#2f4a2f', scr: '#102a18' }
    ];
    cabs.forEach(function (c, i) {
      var bx = c.x, by = 96, bw = 72, bh = 38;
      // 바닥 그림자
      ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.ellipse(bx + bw / 2, by + bh + 4, 38, 5, 0, 0, 7); ctx.fill();
      // 옆면
      r(ctx, bx - 3, by + 2, 3, bh, '#070a07');
      // 몸통
      r(ctx, bx, by, bw, bh, '#141410');
      // 마키
      r(ctx, bx + 3, by + 2, bw - 6, 8, c.m);
      r(ctx, bx + 3, by + 2, bw - 6, 2, 'rgba(255,255,255,.22)');
      // 화면
      r(ctx, bx + 7, by + 12, bw - 14, 15, '#050807');
      r(ctx, bx + 8, by + 13, bw - 16, 13, c.scr);
      ctx.globalAlpha = .5 + .2 * Math.sin(t * 2 + i);
      r(ctx, bx + 10, by + 15, 3, 2, '#7fe0c8');
      r(ctx, bx + 16, by + 19, 6, 1, '#f0c060');
      r(ctx, bx + 20, by + 22, 6, 1, '#e0553c');
      ctx.globalAlpha = 1;
      // 조작대
      r(ctx, bx + 3, by + 28, bw - 6, 10, '#1d1c16');
      ctx.fillStyle = '#4a4a3e'; ctx.beginPath(); ctx.arc(bx + 13, by + 33, 2, 0, 7); ctx.fill();
      r(ctx, bx + 13, by + 29, 1, 4, '#8a8a72');
      r(ctx, bx + 22, by + 32, 3, 3, '#c8452f');
      r(ctx, bx + 27, by + 32, 3, 3, '#e0a838');
      r(ctx, bx + 32, by + 32, 3, 3, '#4fc0a8');
      // 하단
      r(ctx, bx + 3, by + 38 - 1, bw - 6, 1, '#000');
    });

    // 벽 슬롯
    var placed = o.placed || {};
    ['wall1', 'wall2', 'wall3', 'wall4'].forEach(function (k) {
      var sl = SLOTS[k], item = placed[k];
      if (item) decor(ctx, item, sl.x, sl.y, sl.w, sl.h, t, { color: o.accent });
    });
    // 간판·천장
    ['ceil1', 'ceil2', 'sign'].forEach(function (k) {
      var sl = SLOTS[k], item = placed[k];
      if (item) decor(ctx, item, sl.x, sl.y, sl.w, sl.h, t, { color: o.accent });
    });
    // 바닥 아이템
    ['floor1', 'floor2', 'floor3', 'floor4', 'floor5'].forEach(function (k) {
      var sl = SLOTS[k], item = placed[k];
      if (item) decor(ctx, item, sl.x, sl.y, sl.w, sl.h, t, { color: o.accent });
    });

    // 배치 힌트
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

    // 조명 번짐
    var g = ctx.createRadialGradient(160, 20, 5, 160, 90, 210);
    g.addColorStop(0, warm ? 'rgba(255,190,90,.10)' : 'rgba(120,240,210,.07)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 320, 200);

    // 비네트
    var vg = ctx.createRadialGradient(160, 100, 60, 160, 100, 210);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.45)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, 320, 200);
    ctx.restore();
  }

  /* ── 티켓/동전 같은 작은 아이콘 ───────────────────────────── */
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

  w.ArcadeArt = { preview: preview, decor: decor, room: room, SLOTS: SLOTS, SLOT_KIND: SLOT_KIND, coin: coin, ticket: ticket, hash: hash, rgba: rgba };
})(window);
