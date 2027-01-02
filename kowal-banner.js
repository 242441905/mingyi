/* ============================================================
   kowal宣传横幅：无缝滚动 + 关闭（7天不再显示）
   ============================================================ */
(function () {
  'use strict';
  var b = document.getElementById('kwBanner');
  if (!b) return;

  /* 把轨道内容复制一份，做无缝循环 */
  var track = b.querySelector('.kw-track');
  if (track) {
    track.innerHTML = track.innerHTML + track.innerHTML;
  }

  /* 关闭 */
  var x = document.getElementById('kwClose');
  if (x) x.addEventListener('click', function () {
    b.style.display = 'none';
    try { localStorage.setItem('kwBannerClosed', String(Date.now())); } catch (e) {}
  });

  /* 7 天内关闭过就不再显示 */
  try {
    var t = parseInt(localStorage.getItem('kwBannerClosed') || '0', 10) || 0;
    if (t && (Date.now() - t) < 7 * 86400000) b.style.display = 'none';
  } catch (e) {}

  /* 按内容长度调速度，读起来舒服一点 */
  if (track) {
    var w = track.scrollWidth || 0;
    if (w > 0) {
      var secs = Math.max(20, Math.round(w / 55));
      track.style.animationDuration = secs + 's';
    }
  }
})();