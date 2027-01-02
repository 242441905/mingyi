/* ===========================================================
   Backdrop · 液态玻璃实验 —— 交互脚本
   约束：动画只写 transform / CSS 变量；尺寸只在初始化与
   窗口变化时测量；拖拽用 pointer 事件 + rAF 合并。
   =========================================================== */
(function () {
  'use strict';

  var root = document.documentElement;
  var TIER_KEY = 'backdrop-tier';
  var REDUCED = root.classList.contains('reduced');
  var remeasure = [];

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  /* ---------------- 性能档位 ---------------- */
  var TIER_TEXT = {
    high: 'blur 16px · sat 170%',
    mid: 'blur 8px · sat 150%',
    off: 'blur 0 · 无玻璃'
  };
  var tierBtns = Array.prototype.slice.call(document.querySelectorAll('[data-tier-btn]'));
  var tierStat = document.querySelector('[data-tier-stat]');

  function applyTier(t) {
    if (t !== 'mid' && t !== 'off') t = 'high';
    if (t === 'high') root.removeAttribute('data-tier');
    else root.setAttribute('data-tier', t);

    tierBtns.forEach(function (b) {
      var on = b.getAttribute('data-tier-btn') === t;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (tierStat) tierStat.textContent = TIER_TEXT[t];
    try { localStorage.setItem(TIER_KEY, t); } catch (e) {}
  }

  tierBtns.forEach(function (b) {
    b.addEventListener('click', function () {
      applyTier(b.getAttribute('data-tier-btn'));
    });
  });
  applyTier(root.getAttribute('data-tier') || 'high');

  /* ---------------- 01 液态玻璃镜片 ---------------- */
  var stage = document.querySelector('[data-stage]');
  var lens = document.querySelector('[data-lens]');

  if (stage && lens) {
    var sw = 0, sh = 0, lw = 120, lh = 120;
    var cur = { x: 0, y: 0 };
    var dst = { x: 0, y: 0 };
    var raf = 0, dragging = false;
    var startX = 0, startY = 0, baseX = 0, baseY = 0;
    var placed = false;

    var paintLens = function () {
      lens.style.setProperty('--lx', cur.x.toFixed(1) + 'px');
      lens.style.setProperty('--ly', cur.y.toFixed(1) + 'px');
      var maxX = Math.max(1, sw - lw);
      lens.setAttribute('aria-valuenow', String(Math.round(cur.x / maxX * 100)));
    };

    var tick = function () {
      raf = 0;
      if (REDUCED) {
        cur.x = dst.x;
        cur.y = dst.y;
        paintLens();
        return;
      }
      var dx = dst.x - cur.x;
      var dy = dst.y - cur.y;
      if (Math.abs(dx) < 0.4 && Math.abs(dy) < 0.4) {
        cur.x = dst.x;
        cur.y = dst.y;
        paintLens();
        return;
      }
      cur.x += dx * 0.28;
      cur.y += dy * 0.28;
      paintLens();
      raf = requestAnimationFrame(tick);
    };

    var runLens = function () {
      if (!raf) raf = requestAnimationFrame(tick);
    };

    var measureLens = function () {
      sw = stage.clientWidth;
      sh = stage.clientHeight;
      lw = lens.offsetWidth || 120;
      lh = lens.offsetHeight || 120;

      stage.style.setProperty('--sw', sw + 'px');
      stage.style.setProperty('--sh', sh + 'px');

      var maxX = Math.max(0, sw - lw);
      var maxY = Math.max(0, sh - lh);

      if (!placed) {
        cur.x = dst.x = maxX * 0.5;
        cur.y = dst.y = maxY * 0.5;
        placed = true;
      }
      dst.x = clamp(dst.x, 0, maxX);
      dst.y = clamp(dst.y, 0, maxY);
      cur.x = clamp(cur.x, 0, maxX);
      cur.y = clamp(cur.y, 0, maxY);
      paintLens();
    };
    remeasure.push(measureLens);

    lens.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      dragging = true;
      lens.classList.add('is-drag');
      if (lens.setPointerCapture) {
        try { lens.setPointerCapture(e.pointerId); } catch (err) {}
      }
      startX = e.clientX;
      startY = e.clientY;
      baseX = cur.x;
      baseY = cur.y;
      e.preventDefault();
    });

    lens.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      var maxX = Math.max(0, sw - lw);
      var maxY = Math.max(0, sh - lh);
      dst.x = clamp(baseX + (e.clientX - startX), 0, maxX);
      dst.y = clamp(baseY + (e.clientY - startY), 0, maxY);
      runLens();
    });

    var endLens = function () {
      if (!dragging) return;
      dragging = false;
      lens.classList.remove('is-drag');
    };
    lens.addEventListener('pointerup', endLens);
    lens.addEventListener('pointercancel', endLens);

    lens.addEventListener('keydown', function (e) {
      var step = e.shiftKey ? 40 : 14;
      var maxX = Math.max(0, sw - lw);
      var maxY = Math.max(0, sh - lh);
      if (e.key === 'ArrowLeft') dst.x = clamp(dst.x - step, 0, maxX);
      else if (e.key === 'ArrowRight') dst.x = clamp(dst.x + step, 0, maxX);
      else if (e.key === 'ArrowUp') dst.y = clamp(dst.y - step, 0, maxY);
      else if (e.key === 'ArrowDown') dst.y = clamp(dst.y + step, 0, maxY);
      else return;
      e.preventDefault();
      runLens();
    });

    measureLens();
    window.addEventListener('load', measureLens);
    window.addEventListener('orientationchange', measureLens);
  }

  /* ---------------- 02 玻璃底栏 ---------------- */
  var gbar = document.querySelector('[data-gbar]');
  if (gbar) {
    var pill = gbar.querySelector('[data-gbar-pill]');
    var gbtns = Array.prototype.slice.call(gbar.querySelectorAll('[data-gbar-btn]'));

    gbtns.forEach(function (b, i) {
      b.addEventListener('click', function () {
        gbtns.forEach(function (o) { o.classList.toggle('is-active', o === b); });
        if (pill) pill.style.setProperty('--i', String(i));
      });
    });
  }

  /* ---------------- 03 玻璃抽屉 ---------------- */
  var sheet = document.querySelector('[data-sheet]');
  if (sheet) {
    var grip = sheet.querySelector('[data-sheet-grip]');
    var sheetToggle = sheet.querySelector('[data-sheet-toggle]');
    var isOpen = false;
    var sDragging = false;
    var startY = 0;
    var pullY = 0;

    var setTy = function (v) {
      sheet.style.setProperty('--ty', v.toFixed(1) + 'px');
    };

    var setOpen = function (v) {
      isOpen = v;
      sheet.classList.toggle('is-open', v);
      sheet.classList.remove('is-drag');
      setTy(0);
      if (sheetToggle) sheetToggle.textContent = v ? '收起' : '展开';
      if (grip) grip.setAttribute('aria-expanded', v ? 'true' : 'false');
    };

    if (grip) {
      grip.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        sDragging = true;
        startY = e.clientY;
        pullY = 0;
        sheet.classList.add('is-drag');
        if (grip.setPointerCapture) {
          try { grip.setPointerCapture(e.pointerId); } catch (err) {}
        }
        e.preventDefault();
      });

      grip.addEventListener('pointermove', function (e) {
        if (!sDragging) return;
        var dy = e.clientY - startY;
        dy = isOpen ? clamp(dy, -60, 400) : clamp(dy, -400, 90);
        pullY = dy;
        setTy(dy);
      });

      var endSheet = function () {
        if (!sDragging) return;
        sDragging = false;
        sheet.classList.remove('is-drag');
        if (isOpen) {
          if (pullY > 90) setOpen(false);
          else setTy(0);
        } else {
          if (pullY < -60) setOpen(true);
          else setTy(0);
        }
      };
      grip.addEventListener('pointerup', endSheet);
      grip.addEventListener('pointercancel', endSheet);

      grip.addEventListener('click', function () {
        if (Math.abs(pullY) > 6) return;
        setOpen(!isOpen);
      });

      grip.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowUp') {
          e.preventDefault();
          setOpen(true);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          setOpen(false);
        }
      });
    }

    if (sheetToggle) {
      sheetToggle.addEventListener('click', function () { setOpen(!isOpen); });
    }

    setOpen(false);
  }

  /* ---------------- 04 玻璃滑块 ---------------- */
  var slider = document.querySelector('[data-slider]');
  if (slider) {
    var track = slider.querySelector('.slider__track');
    var sliderVal = document.querySelector('[data-slider-val]');
    var p = 0.42;
    var trackW = 0;
    var pulling = false;

    var paintSlider = function () {
      slider.style.setProperty('--p', p.toFixed(4));
      slider.style.setProperty('--tx', (p * trackW - 15).toFixed(1) + 'px');
      var pc = Math.round(p * 100);
      if (sliderVal) sliderVal.textContent = String(pc);
      slider.setAttribute('aria-valuenow', String(pc));
    };

    var measureSlider = function () {
      trackW = track ? track.clientWidth : 0;
      paintSlider();
    };
    remeasure.push(measureSlider);

    var fromX = function (clientX) {
      if (!track) return;
      var r = track.getBoundingClientRect();
      p = clamp((clientX - r.left) / Math.max(1, r.width), 0, 1);
      paintSlider();
    };

    slider.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pulling = true;
      if (slider.setPointerCapture) {
        try { slider.setPointerCapture(e.pointerId); } catch (err) {}
      }
      fromX(e.clientX);
      e.preventDefault();
    });

    slider.addEventListener('pointermove', function (e) {
      if (pulling) fromX(e.clientX);
    });

    var endSlider = function () { pulling = false; };
    slider.addEventListener('pointerup', endSlider);
    slider.addEventListener('pointercancel', endSlider);

    slider.addEventListener('keydown', function (e) {
      var step = e.shiftKey ? 0.1 : 0.04;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') p = clamp(p - step, 0, 1);
      else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') p = clamp(p + step, 0, 1);
      else if (e.key === 'Home') p = 0;
      else if (e.key === 'End') p = 1;
      else return;
      e.preventDefault();
      paintSlider();
    });

    measureSlider();
    window.addEventListener('load', measureSlider);
  }

  /* ---------------- 尺寸变化统一重测（防抖） ---------------- */
  var rzTimer = 0;
  var remeasureAll = function () {
    for (var i = 0; i < remeasure.length; i++) {
      try { remeasure[i](); } catch (e) {}
    }
  };
  window.addEventListener('resize', function () {
    if (rzTimer) return;
    rzTimer = setTimeout(function () {
      rzTimer = 0;
      remeasureAll();
    }, 160);
  });
})();
