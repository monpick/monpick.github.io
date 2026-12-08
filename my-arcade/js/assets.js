/* MY ARCADE — assets
   인게임·로비가 함께 쓰는 PNG 픽셀 아트. 게임 로직보다 먼저 로드되고,
   실패한 이미지는 조용히 건너뛰어 코드 스프라이트로 되돌아간다. */
(function (w) {
  'use strict';

  /*MANIFEST_START*/
  var MANIFEST = {"sprites":{"ship":{"file":"assets/art/ship.png","w":30,"h":31},"drone":{"file":"assets/art/drone.png","w":26,"h":19},"diver":{"file":"assets/art/diver.png","w":22,"h":21},"turret":{"file":"assets/art/turret.png","w":30,"h":30},"mid":{"file":"assets/art/mid.png","w":52,"h":55},"fast":{"file":"assets/art/fast.png","w":9,"h":15},"boss_ship":{"file":"assets/art/boss_ship.png","w":190,"h":144},"planet":{"file":"assets/art/planet.png","w":166,"h":110},"station":{"file":"assets/art/station.png","w":65,"h":45},"hero_idle":{"file":"assets/art/hero_idle.png","w":28,"h":46},"hero_walk":{"file":"assets/art/hero_walk.png","w":24,"h":46},"hero_walk2":{"file":"assets/art/hero_walk2.png","w":24,"h":46},"hero_walk3":{"file":"assets/art/hero_walk3.png","w":24,"h":46},"hero_walk4":{"file":"assets/art/hero_walk4.png","w":24,"h":46},"hero_punch":{"file":"assets/art/hero_punch.png","w":43,"h":46},"punk":{"file":"assets/art/punk.png","w":31,"h":46},"knife":{"file":"assets/art/knife.png","w":19,"h":46},"brute":{"file":"assets/art/brute.png","w":35,"h":58},"street_boss":{"file":"assets/art/street_boss.png","w":36,"h":64},"tile_red":{"file":"assets/art/tile_red.png","w":44,"h":44},"tile_amber":{"file":"assets/art/tile_amber.png","w":44,"h":44},"tile_green":{"file":"assets/art/tile_green.png","w":44,"h":44},"tile_blue":{"file":"assets/art/tile_blue.png","w":44,"h":44},"tile_purple":{"file":"assets/art/tile_purple.png","w":44,"h":44}},"cabs":{"shooting":{"file":"assets/art/cab_shooting.png","w":102,"h":162,"hole":[0.2549,0.2346,0.4706,0.2469]},"puzzle":{"file":"assets/art/cab_puzzle.png","w":94,"h":162,"hole":[0.2234,0.2222,0.4787,0.216]},"action":{"file":"assets/art/cab_action.png","w":96,"h":162,"hole":[0.25,0.2407,0.4583,0.2284]},"fighting":{"file":"assets/art/cab_fighting.png","w":87,"h":162,"hole":[0.2759,0.1914,0.4598,0.2407]},"racing":{"file":"assets/art/cab_racing.png","w":98,"h":162,"hole":[0.2857,0.2037,0.4694,0.2654]},"classic":{"file":"assets/art/cab_classic.png","w":104,"h":162,"hole":[0.2788,0.2346,0.4519,0.2531]}},"bg":{"intro_door":{"file":"assets/art/intro_door.png","w":168,"h":252},"bg_street":{"file":"assets/art/bg_street.png","w":900,"h":427}}};
  /*MANIFEST_END*/

  var IMG = {};
  var okCount = 0, failCount = 0;
  var waited = [];

  function base() {
    try {
      var s = document.currentScript && document.currentScript.src;
      if (s) return s.replace(/js\/assets\.js.*$/, '');
    } catch (e) { /* noop */ }
    return '';
  }
  var ROOT = base();
  var VER = '?v=20261209d';

  function loadOne(key, src) {
    return new Promise(function (res) {
      var im = new Image();
      im.decoding = 'async';
      im.onload = function () {
        if (im.naturalWidth > 0) { IMG[key] = im; okCount++; }
        else failCount++;
        res(im.naturalWidth > 0);
      };
      im.onerror = function () { failCount++; res(false); };
      im.src = ROOT + src + VER;
    });
  }

  var jobs = [];
  Object.keys(MANIFEST.sprites).forEach(function (k) { jobs.push(loadOne('spr:' + k, MANIFEST.sprites[k].file)); });
  Object.keys(MANIFEST.cabs).forEach(function (k) { jobs.push(loadOne('cab:' + k, MANIFEST.cabs[k].file)); });
  Object.keys(MANIFEST.bg).forEach(function (k) { jobs.push(loadOne('bg:' + k, MANIFEST.bg[k].file)); });

  var done = false;
  Promise.all(jobs).then(function () {
    done = true;
    waited.forEach(function (fn) { fn(); });
    waited = [];
    try { w.dispatchEvent(new CustomEvent('arcade-assets-ready', { detail: { ok: okCount, fail: failCount } })); } catch (e) { /* noop */ }
  });

  var API = {
    manifest: MANIFEST,
    ready: function (fn) { if (done) fn(); else waited.push(fn); },
    isDone: function () { return done; },
    spr: function (key) { return IMG['spr:' + key] || null; },
    bg: function (key) { return IMG['bg:' + key] || null; },
    cab: function (id) {
      var im = IMG['cab:' + id];
      if (!im) return null;
      var m = MANIFEST.cabs[id];
      return { img: im, hole: m.hole, w: m.w, h: m.h };
    },
    root: function () { return ROOT; },
    stats: function () { return { ok: okCount, fail: failCount, total: jobs.length }; }
  };
  w.ArcadeAssets = API;
})(window);
