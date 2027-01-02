/* ============================================================
   鸣依 · 入场页脚本（时钟 / 进入转场）
   ============================================================ */
(function () {
  'use strict';

  /* 时钟 */
  var clockEl = document.getElementById('epClock');
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function tick() {
    if (!clockEl) return;
    var d = new Date();
    clockEl.textContent = pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  tick();
  setInterval(tick, 10000);

  /* 进入主站：幕布转场 */
  var enter = document.getElementById('epEnter');
  var fade = document.getElementById('epFade');
  var going = false;
  function go() {
    if (going) return;
    going = true;
    document.body.classList.add('leaving');
    if (fade) fade.classList.add('go');
    setTimeout(function () { location.href = 'home.html'; }, 880);
  }
  if (enter) enter.addEventListener('click', function (e) { e.preventDefault(); go(); });
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); }
  });
})();
