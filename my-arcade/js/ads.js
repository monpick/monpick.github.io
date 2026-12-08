/* MY ARCADE — 보상형 광고 브리지
   웹에서는 3초짜리 시뮬레이션 모달, Capacitor에서는 AdMob 리워드 광고로 넘긴다.
   보상은 코인 보충과 컨티뉴에만 쓴다. 점수나 랭킹은 광고로 살 수 없다. */
(function (w) {
  'use strict';

  var REASONS = {
    coins: { title: '동전 보충', desc: '광고를 보면 동전 3개를 받습니다.', reward: 3 },
    continue: { title: '이어하기', desc: '광고를 보면 이번 판을 이어서 합니다.', reward: 0 }
  };

  var TEST_IDS = {
    android: 'ca-app-pub-3940256099942544/5224354917',
    ios: 'ca-app-pub-3940256099942544/1712485313'
  };
  // 실제 배포 시 아래 두 값을 AdMob 콘솔에서 만든 리워드 광고 단위 ID로 바꾼다.
  var UNIT_IDS = { android: TEST_IDS.android, ios: TEST_IDS.ios };

  function nativeAdmob() {
    var C = w.Capacitor;
    if (!C || !C.isNativePlatform || !C.isNativePlatform()) return null;
    return (C.Plugins && C.Plugins.AdMob) || null;
  }

  function wait(ms) { return new Promise(function (res) { setTimeout(res, ms); }); }

  function webRewarded(reason) {
    return new Promise(function (resolve) {
      var info = REASONS[reason] || REASONS.coins;
      var host = document.getElementById('modal');
      var wrap = document.createElement('div');
      wrap.className = 'ad-modal';
      wrap.innerHTML =
        '<div class="ad-card">' +
        '<div class="ad-head"><span class="ad-tag">광고</span><span class="ad-reason"></span></div>' +
        '<div class="ad-stage">' +
        '<div class="ad-pixels" aria-hidden="true"></div>' +
        '<div class="ad-line">잠시만 기다려 주세요</div>' +
        '<div class="ad-bar"><i></i></div>' +
        '<div class="ad-count">3</div>' +
        '</div>' +
        '<div class="ad-foot"><button class="btn btn-ghost ad-cancel" type="button">그만두기</button>' +
        '<button class="btn btn-primary ad-claim" type="button" disabled>보상 받기</button></div>' +
        '<p class="ad-note"></p>' +
        '</div>';
      wrap.querySelector('.ad-reason').textContent = info.title;
      wrap.querySelector('.ad-note').textContent = info.desc;
      host.innerHTML = '';
      host.appendChild(wrap);
      host.classList.add('is-open');

      var left = 3, count = wrap.querySelector('.ad-count'), bar = wrap.querySelector('.ad-bar i');
      var claim = wrap.querySelector('.ad-claim'), cancel = wrap.querySelector('.ad-cancel');
      var done = false;
      bar.style.width = '0%';

      function finish(ok) {
        if (done) return; done = true;
        host.classList.remove('is-open');
        host.innerHTML = '';
        resolve(ok);
      }
      var timer = setInterval(function () {
        left -= 1;
        count.textContent = left > 0 ? left : '0';
        bar.style.width = ((3 - left) / 3 * 100) + '%';
        if (left <= 0) {
          clearInterval(timer);
          count.textContent = '준비됨';
          wrap.querySelector('.ad-line').textContent = '광고 시청 완료';
          claim.disabled = false;
          claim.focus({ preventScroll: true });
        }
      }, 1000);
      claim.addEventListener('click', function () { finish(true); });
      cancel.addEventListener('click', function () { clearInterval(timer); finish(false); });
    });
  }

  var ArcadeAds = {
    isNative: function () { return !!nativeAdmob(); },
    reasons: REASONS,
    showRewarded: function (reason) {
      var admob = nativeAdmob();
      if (!admob) return webRewarded(reason);
      return (async function () {
        try {
          var platform = w.Capacitor.getPlatform ? w.Capacitor.getPlatform() : 'android';
          var adId = platform === 'ios' ? UNIT_IDS.ios : UNIT_IDS.android;
          await admob.prepareRewardAd({ adId: adId, isTesting: true });
          var rewarded = false;
          var listener = await admob.addListener('onRewarded', function () { rewarded = true; });
          await admob.showRewardAd();
          await wait(120);
          if (listener && listener.remove) listener.remove();
          return rewarded;
        } catch (e) {
          return webRewarded(reason);
        }
      })();
    }
  };

  w.ArcadeAds = ArcadeAds;
})(window);
