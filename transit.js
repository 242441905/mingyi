/* ============================================================
   页面切换 · 水墨展开过渡（home <-> club）
   - 点击 club.html / home.html 链接：从点击点水墨扩散铺满 → 跳转
   - 新页面加载：墨层从中心收拢揭开（无缝衔接）
   ============================================================ */
(function () {
  'use strict';

  var veil = document.createElement('div');
  veil.className = 'ink-veil';
  veil.id = 'inkVeil';
  document.body.appendChild(veil);

  /* 墨迹边缘的粗糙感（SVG 位移滤镜） */
  var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.style.position = 'absolute';
  svg.style.width = '0';
  svg.style.height = '0';
  svg.innerHTML =
    '<filter id="inkEdge" x="-15%" y="-15%" width="130%" height="130%">' +
    '<feTurbulence type="fractalNoise" baseFrequency="0.013 0.017" numOctaves="2" seed="8" result="t"/>' +
    '<feDisplacementMap in="SourceGraphic" in2="t" scale="42" xChannelSelector="R" yChannelSelector="G"/>' +
    '</filter>';
  document.body.appendChild(svg);
  veil.style.filter = 'url(#inkEdge)';

  var busy = false;

  function exitTo(x, y, url) {
    if (busy) return;
    busy = true;
    try { sessionStorage.setItem('inkNav', '1'); } catch (e) {}

    veil.style.transition = 'none';
    veil.style.opacity = '1';
    veil.style.clipPath = 'circle(0px at ' + x + 'px ' + y + 'px)';

    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        veil.style.transition = 'clip-path .72s cubic-bezier(.67, 0, .22, 1)';
        veil.style.clipPath = 'circle(160vmax at ' + x + 'px ' + y + 'px)';
      });
    });

    setTimeout(function () { location.href = url; }, 760);
  }

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target && e.target.closest ? e.target.closest('a') : null;
    if (!a) return;
    var href = a.getAttribute('href') || '';
    if (a.target && a.target !== '_self') return;
    if (href.indexOf('http') !== 0 && /\.html(?:[?#]|$)/.test(href)) {
      e.preventDefault();
      var x = e.clientX || window.innerWidth / 2;
      var y = e.clientY || window.innerHeight / 2;
      exitTo(x, y, href);
    }
  });

  /* 进入页面：墨层从中心收拢揭开 */
  var fromNav = false;
  try { fromNav = sessionStorage.getItem('inkNav') === '1'; sessionStorage.removeItem('inkNav'); } catch (e) {}

  if (fromNav) {
    veil.style.transition = 'none';
    veil.style.opacity = '1';
    veil.style.clipPath = 'circle(160vmax at 50% 50%)';
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        veil.style.transition = 'clip-path .8s cubic-bezier(.67, 0, .22, 1), opacity .45s ease .35s';
        veil.style.clipPath = 'circle(0% at 50% 50%)';
        veil.style.opacity = '0';
      });
    });
    setTimeout(function () { veil.style.clipPath = 'circle(0px at 50% 50%)'; }, 900);
  }
})();