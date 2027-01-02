/* ============================================================
   鸣依 · 个人主页脚本
   随机一言 / 壁纸(站长提供) / 搜图(返回图片) / 音乐播放器 / 设备检测
   ============================================================ */
(function () {
  'use strict';

  /* ---------- API 配置 ----------
     s01s 的 API Key 不再写在前端代码里：
     由本站的 /api/s01s.php 在服务端带 Key 转发（源码开源时不包含密钥）。 */
  function apiTarget(path) {
    return 'https://myi.j3.ink/api/s01s.php?path=' + encodeURIComponent(path);
  }
  function corsTip() {
    return '接口暂时连不上，稍后再试。';
  }

  /* ---------- 随机一言（s01s API，失败回退 hitokoto）· 打字机动效 ---------- */
  var qText = document.getElementById('quoteText');
  var qTimer = null, qSeq = 0, qReq = 0;
  function qStopType() {
    if (qTimer) { clearInterval(qTimer); qTimer = null; }
    qSeq++;
    if (qText) qText.classList.remove('typing');
  }
  function setQuote(s) {                 /* 打字机：一字一字打出来 */
    if (!qText) return;
    qStopType();
    var str = String(s === undefined || s === null ? '' : s);
    var seq = qSeq, i = 0;
    qText.textContent = '';
    qText.classList.add('typing');
    qTimer = setInterval(function () {
      if (seq !== qSeq) return;
      qText.textContent = str.slice(0, ++i);
      if (i >= str.length) { clearInterval(qTimer); qTimer = null; qText.classList.remove('typing'); }
    }, 45);
  }
  function loadQuote() {
    qStopType();
    var my = ++qReq;
    if (qText) qText.textContent = '正在获取一言…';
    fetch(apiTarget('/v1/yiyan'))
      .then(function (r) {
        return r.text().then(function (txt) {
          try { return JSON.parse(txt); } catch (e) { return txt; }   /* 这个接口有时直接返回纯文本 */
        });
      })
      .then(function (j) {
        if (my !== qReq) return;
        var t = (j && j.data && (j.data.text || j.data.hitokoto || j.data.word || j.data.yiyan)) || j.text || j.hitokoto || j.yiyan || (typeof j === 'string' ? j : '');
        if (t) setQuote('「' + t + '」'); else throw new Error('empty');
      })
      .catch(function () {
        if (my !== qReq) return;
        fetch('https://v1.hitokoto.cn/?encode=json')
          .then(function (r) { return r.json(); })
          .then(function (j) { if (my === qReq) setQuote('「' + j.hitokoto + '」' + (j.from ? ' — ' + j.from : '')); })
          .catch(function () { if (my === qReq) setQuote('「今日も、少しずつ。」'); });
      });
  }
  loadQuote();
  var qBtn = document.getElementById('quoteRefresh');
  if (qBtn) qBtn.addEventListener('click', loadQuote);

  /* ---------- 壁纸（站长提供：把图片放进 wallpapers/ 并在这里登记） ---------- */
  var WALLPAPERS = [
    'wallpapers/1.jpg', 'wallpapers/2.jpg', 'wallpapers/3.png', 'wallpapers/4.jpg'
  ];
  var wallGrid = document.getElementById('wallGrid');
  var lb = document.getElementById('lightbox'), lbImg = document.getElementById('lbImg');
  function showLightbox(src) { if (lbImg) { lbImg.src = src; lb.classList.add('on'); } }
  function loadWalls() {
    if (!wallGrid) return;
    wallGrid.innerHTML = '';
    if (!WALLPAPERS.length) {
      var em = document.createElement('div');
      em.className = 'wall-empty';
      em.textContent = '站长精选壁纸 · 敬请期待';
      wallGrid.appendChild(em);
      return;
    }
    WALLPAPERS.forEach(function (src, idx) {
      var a = document.createElement('a');
      a.href = 'javascript:void(0)';
      var img = document.createElement('img');
      img.alt = '壁纸 ' + (idx + 1);
      img.loading = 'lazy';
      img.src = src;
      a.appendChild(img);
      a.addEventListener('click', function () { showLightbox(src); });
      wallGrid.appendChild(a);
    });
  }
  loadWalls();
  if (lb) lb.addEventListener('click', function () { lb.classList.remove('on'); });

  /* ---------- 搜图（返回图片 → 直接显示图片墙） ---------- */
  function callApi(path, body) {
    return fetch(apiTarget(path), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }).then(function (r) {
      return r.text().then(function (t) { var j; try { j = JSON.parse(t); } catch (e) { j = t; } return { status: r.status, body: j }; });
    });
  }
  /* 从任意 JSON 里挖出图片 URL */
  function extractImages(obj) {
    var urls = [];
    function push(u) { if (u && urls.indexOf(u) === -1) urls.push(u); }
    (function walk(o) {
      if (!o) return;
      if (typeof o === 'string') {
        var m = o.match(/https?:\/\/[^\s"'<>\\]+/g);
        if (m) m.forEach(function (u) {
          if (/\.(jpe?g|png|webp|gif)(\?|$)/i.test(u) || /(image|img|photo|pic)/i.test(u)) push(u);
        });
        return;
      }
      if (Array.isArray(o)) { o.forEach(walk); return; }
      if (typeof o === 'object') { Object.keys(o).forEach(function (k) { walk(o[k]); }); }
    })(obj);
    return urls;
  }
  var dtOut = document.getElementById('dtOut');
  var spiralWrap = document.getElementById('spiralWrap');
  var dtStatus = document.getElementById('dtStatus');
  var spiralStage = document.getElementById('spiralStage');
  var SP = { items: [], scroll: 0, vel: 0, drag: false, ly: 0, active: false };
  function clearSearch() {
    SP.active = false; SP.drag = false; SP.items = []; SP.scroll = 0; SP.vel = 0;
    if (!dtOut) return;
    dtOut.innerHTML = '';
    if (spiralWrap) spiralWrap.classList.remove('show');
    if (dtStatus) dtStatus.textContent = '';
  }
  function dtMsg(text) {
    if (dtStatus) dtStatus.textContent = text;
  }
  /* ---- 螺旋舞台：固定板块内拖拽，照片沿螺旋移动，出边缘渐变淡出 ---- */
  function layoutSpiral() {
    if (!spiralStage || !dtOut) return;
    var H = spiralStage.clientHeight || 440;
    var GAP = 62, R = 92, WAVE = 130;
    for (var i = 0; i < SP.items.length; i++) {
      var a = SP.items[i];
      var off = i * GAP - SP.scroll;
      var ang = off / WAVE;
      var x = Math.sin(ang) * R;
      var depth = Math.cos(ang);
      var sc = 0.7 + 0.3 * (depth + 1) / 2;
      var d = Math.abs(off), half = H / 2;
      var fade = 1 - Math.max(0, d - half * 0.52) / (half * 0.55);
      if (fade < 0) fade = 0; if (fade > 1) fade = 1;
      a.style.transform = 'translate(-50%,-50%) translate(' + x.toFixed(1) + 'px,' + off.toFixed(1) + 'px) scale(' + sc.toFixed(3) + ')';
      a.style.opacity = fade.toFixed(3);
      a.style.zIndex = String(2000 - Math.round(d));
      a.style.pointerEvents = fade < 0.12 ? 'none' : 'auto';
    }
  }
  function clampScroll() {
    var max = Math.max(0, (SP.items.length - 1) * 62);
    if (SP.scroll < -40) SP.scroll = -40;
    if (SP.scroll > max + 40) SP.scroll = max + 40;
  }
  var sraf = null;
  function spiralLoop() {
    if (!SP.active) { sraf = null; return; }
    sraf = requestAnimationFrame(spiralLoop);
    if (!SP.drag) {
      SP.scroll += SP.vel; SP.vel *= 0.94;
      if (Math.abs(SP.vel) < 0.02) SP.vel = 0;
      clampScroll();
    }
    layoutSpiral();
  }
  function startSpiral() { SP.active = true; if (!sraf) sraf = requestAnimationFrame(spiralLoop); }
  if (spiralStage) {
    spiralStage.addEventListener('pointerdown', function (e) {
      if (!SP.active) return;
      SP.drag = true; SP.ly = e.clientY; SP.vel = 0;
      try { spiralStage.setPointerCapture(e.pointerId); } catch (err) {}
      spiralStage.classList.add('dragging');
      e.preventDefault();
    });
    spiralStage.addEventListener('pointermove', function (e) {
      if (!SP.drag) return;
      var dy = e.clientY - SP.ly; SP.ly = e.clientY;
      SP.scroll -= dy; SP.vel = -dy * 0.45;
      clampScroll(); layoutSpiral();
    });
    function spUp() { if (!SP.drag) return; SP.drag = false; spiralStage.classList.remove('dragging'); }
    spiralStage.addEventListener('pointerup', spUp);
    spiralStage.addEventListener('pointercancel', spUp);
    spiralStage.addEventListener('wheel', function (e) {
      if (!SP.active) return;
      e.preventDefault();
      SP.scroll += e.deltaY * 0.9; SP.vel = e.deltaY * 0.25;
      clampScroll(); layoutSpiral();
    }, { passive: false });
  }
  function renderSearchImages(imgs) {
    if (!dtOut) return;
    clearSearch();
    var count = Math.min(imgs.length, 40);
    for (var i = 0; i < count; i++) {
      (function (u, idx) {
        var a = document.createElement('a');
        a.href = 'javascript:void(0)';
        var img = document.createElement('img');
        img.src = u;
        img.loading = 'lazy';
        img.alt = '搜索结果';
        img.onerror = function () { a.remove(); };
        a.appendChild(img);
        a.addEventListener('click', function () { showLightbox(u); });
        dtOut.appendChild(a);
        SP.items.push(a);
      })(imgs[i], i);
    }
    SP.scroll = 0; SP.vel = 0;
    if (spiralWrap) spiralWrap.classList.add('show');
    startSpiral();
    layoutSpiral();
  }
  var dtRun = document.getElementById('dtRun');
  if (dtRun) dtRun.addEventListener('click', function () {
    var msgEl = document.getElementById('dtMsg');
    var q = (msgEl ? msgEl.value : '').trim();
    if (!q) { clearSearch(); dtMsg('请输入关键词'); return; }
    clearSearch(); dtMsg('搜索中…');
    callApi('/v1/dt-st', { msg: q })
      .then(function (res) {
        var imgs = extractImages(res.body);
        if (imgs.length) renderSearchImages(imgs);
        else dtMsg('没有找到图片。' + JSON.stringify(res.body).slice(0, 200));
      })
      .catch(function () {
        dtMsg(corsTip());
      });
  });

  /* ---------- 搜视频（s01s /v1/zyxl：点击 → 弹窗播放） ---------- */
  var vsRun = document.getElementById('vsRun');
  var vsModal = document.getElementById('vsModal');
  var vsBack = document.getElementById('vsBack');
  var vsClose = document.getElementById('vsClose');
  var vsLoad = document.getElementById('vsLoad');
  var vsVideo = document.getElementById('vsVideo');
  var vsMsgEl = document.getElementById('vsMsg');
  var vsOpen = false, vsTicket = 0;

  function vsShowMsg(t) {
    if (!vsMsgEl) return;
    vsMsgEl.textContent = t;
    vsMsgEl.hidden = false;
    if (vsLoad) vsLoad.hidden = true;
  }
  function openVs() {
    if (!vsModal || vsOpen) return;
    vsOpen = true;
    vsModal.hidden = false;
    document.body.classList.add('modal-open');
    try { history.pushState({ vsModal: 1 }, ''); } catch (e) {}
  }
  function closeVs(fromPop) {
    if (!vsOpen) return;
    vsOpen = false;
    vsModal.hidden = true;
    document.body.classList.remove('modal-open');
    if (vsVideo) { try { vsVideo.pause(); } catch (e) {} }
    if (!fromPop) {
      try { if (history.state && history.state.vsModal) history.back(); } catch (e) {}
    }
  }
  if (vsBack) vsBack.addEventListener('click', function () { closeVs(false); });
  if (vsClose) vsClose.addEventListener('click', function () { closeVs(false); });
  window.addEventListener('popstate', function () { if (vsOpen) closeVs(true); });
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && vsOpen) closeVs(false); });
  if (vsVideo) {
    vsVideo.addEventListener('loadeddata', function () { if (vsLoad) vsLoad.hidden = true; });
    vsVideo.addEventListener('error', function () {
      if (vsOpen && vsVideo.getAttribute('src')) vsShowMsg('视频加载失败，再点一次「搜视频」换一条试试。');
    });
  }
  if (vsRun) vsRun.addEventListener('click', function () {
    openVs();
    if (!vsModal) return;
    var ticket = ++vsTicket;
    if (vsMsgEl) { vsMsgEl.hidden = true; vsMsgEl.textContent = ''; }
    if (vsLoad) vsLoad.hidden = false;
    if (vsVideo) {
      try { vsVideo.pause(); } catch (e) {}
      vsVideo.removeAttribute('src');
      try { vsVideo.load(); } catch (e) {}
    }
    callApi('/v1/zyxl', {})
      .then(function (res) {
        if (ticket !== vsTicket) return;
        var body = res.body;
        var url = body && body.data && body.data.video_url;
        if (res.status === 200 && url) {
          if (vsVideo) {
            vsVideo.src = url;
            vsVideo.load();
            var p = vsVideo.play();
            if (p && p.catch) p.catch(function () {});
          }
        } else {
          vsShowMsg('没拿到视频：' + JSON.stringify(body).slice(0, 200));
        }
      })
      .catch(function () {
        if (ticket !== vsTicket) return;
        vsShowMsg(corsTip());
      });
  });

  /* ---------- 滚动入场动效 ---------- */
  (function () {
    if (!('IntersectionObserver' in window)) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var els = document.querySelectorAll('.content > section, .content > .chead');
    if (!els.length) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.06, rootMargin: '0px 0px -6% 0px' });
    els.forEach(function (el, i) {
      el.classList.add('reveal');
      el.style.transitionDelay = Math.min((i % 5) * 45, 180) + 'ms';
      io.observe(el);
    });
  })();

  /* ---------- 复制按钮 ---------- */
  function copyText(t, btn) {
    function ok() { var o = btn.textContent; btn.textContent = '已复制 ✓'; setTimeout(function () { btn.textContent = o; }, 1200); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok).catch(function () {});
    else { var ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); ok(); } catch (e) {} ta.remove(); }
  }
  document.querySelectorAll('[data-copy]').forEach(function (b) {
    b.addEventListener('click', function () { copyText(b.getAttribute('data-copy'), b); });
  });
})();

/* ============================================================
   设备检测：手机端 / 电脑端 自动适配（加 body class）
   ============================================================ */
(function () {
  function detect() {
    var mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
      || Math.min(window.innerWidth, window.innerHeight) < 700
      || (window.matchMedia && matchMedia('(pointer:coarse)').matches);
    document.body.classList.toggle('is-mobile', !!mobile);
    document.body.classList.toggle('is-desktop', !mobile);
  }
  detect();
  window.addEventListener('resize', detect, { passive: true });
})();

/* ============================================================
   音乐播放器（本地 Clear · 歌词可选 LRC · 进度条 · 折叠展开）
   ============================================================ */
(function () {
  var tracks = [
    { src: 'audio/m03.mp3', name: 'Clear', artist: '鸣依 · BGM' }
  ];
  var cur = 0, loopMode = 0; // 0 列表循环 · 1 单曲循环
  var audio = new Audio();
  audio.preload = 'metadata';
  audio.volume = 0.6;

  var el = function (id) { return document.getElementById(id); };
  var card = el('musicCard'), trkName = el('trkName'), trkArtist = el('trkArtist');
  var curT = el('curT'), durT = el('durT'), mBar = el('mBar'), mFill = el('mFill'), mThumb = el('mThumb');
  var mPlay = el('mPlay'), mPrev = el('mPrev'), mNext = el('mNext'), mLoop = el('mLoop'), mListBtn = el('mListBtn'), mList = el('mList');
  var mLyrBtn = el('mLyrBtn'), mLyric = el('mLyric'), mLyricIn = el('mLyricIn');
  if (!card) return;

  /* ---------- 折叠 / 展开：平时只显示小条，点击展开其余内容 ---------- */
  var musicHead = el('musicHead');
  function setExpanded(open) {
    card.classList.toggle('open', !!open);
    if (musicHead) musicHead.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  if (musicHead) {
    musicHead.addEventListener('click', function () { setExpanded(!card.classList.contains('open')); });
    musicHead.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setExpanded(!card.classList.contains('open')); }
    });
  }

  /* ---------- 歌词（本地 LRC：audio/m03.lrc，可选；纯静态就能用） ---------- */
  var LYRIC = [], lyrIdx = -1;
  function parseLrc(raw) {
    var arr = [];
    raw.split('\n').forEach(function (line) {
      var m = line.match(/^\[(\d+):(\d+)(?:[.:](\d+))?\]\s*(.*)$/);
      if (m) {
        var t = (+m[1]) * 60 + (+m[2]) + (m[3] ? parseFloat('0.' + m[3]) : 0);
        arr.push({ t: t, text: m[4].trim() });
      }
    });
    arr.sort(function (a, b) { return a.t - b.t; });
    LYRIC = arr; lyrIdx = -1;
  }
  function renderLrc() {
    if (!mLyricIn) return;
    if (!LYRIC.length) { mLyricIn.innerHTML = '<p class="lyr-tip">暂无歌词</p>'; return; }
    mLyricIn.innerHTML = '';
    LYRIC.forEach(function (l) {
      var p = document.createElement('p');
      p.textContent = l.text || '· · ·';
      mLyricIn.appendChild(p);
    });
  }
  function syncLrc() {
    if (!LYRIC.length || !mLyricIn) return;
    var t = audio.currentTime, idx = -1;
    for (var i = 0; i < LYRIC.length; i++) { if (LYRIC[i].t <= t) idx = i; else break; }
    if (idx !== lyrIdx) {
      lyrIdx = idx;
      var ps = mLyricIn.children;
      for (var k = 0; k < ps.length; k++) ps[k].classList.toggle('on', k === idx);
      var c = ps[idx];
      if (c && mLyric && !mLyric.hidden) mLyricIn.scrollTop = c.offsetTop - mLyricIn.clientHeight / 2 + c.clientHeight / 2;
    }
  }
  (function initLrc() {
    if (!mLyricIn) return;
    mLyricIn.innerHTML = '<p class="lyr-tip">加载歌词…</p>';
    fetch('audio/m03.lrc').then(function (r) {
      if (!r.ok) throw new Error('no lrc');
      return r.text();
    }).then(function (txt) { parseLrc(txt); renderLrc(); })
      .catch(function () { mLyricIn.innerHTML = '<p class="lyr-tip">暂无歌词 · 把 LRC 文件放到 audio/m03.lrc 即可显示</p>'; });
  })();
  function setLyrOpen(open) {
    if (mLyric) mLyric.hidden = !open;
    if (mLyrBtn) mLyrBtn.classList.toggle('on', !!open);
  }
  if (mLyrBtn) mLyrBtn.addEventListener('click', function () { setLyrOpen(mLyric.hidden); });
  setLyrOpen(true);

  function fmt(t) {
    if (!isFinite(t) || t < 0) t = 0;
    var m = Math.floor(t / 60), s = Math.floor(t % 60);
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  function setTrack(i, autoplay) {
    cur = (i + tracks.length) % tracks.length;
    audio.src = tracks[cur].src;
    if (trkName) trkName.textContent = tracks[cur].name;
    if (trkArtist) trkArtist.textContent = tracks[cur].artist;
    if (curT) curT.textContent = '0:00';
    if (durT) durT.textContent = '0:00';
    if (mFill) mFill.style.width = '0%';
    if (mThumb) mThumb.style.left = '0%';
    renderList();
    if (autoplay) audio.play().catch(function () {});
  }
  function renderList() {
    if (!mList) return;
    mList.innerHTML = '';
    tracks.forEach(function (t, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = i === cur ? 'cur' : '';
      b.innerHTML = '<span class="num">0' + (i + 1) + '</span>' + t.name;
      b.addEventListener('click', function () { setTrack(i, true); });
      mList.appendChild(b);
    });
  }
  function updatePlayUI() {
    var playing = !audio.paused;
    card.classList.toggle('playing', playing);
    if (mPlay) mPlay.innerHTML = playing ? '<i class="mico pause"></i>' : '<i class="mico play"></i>';
  }
  if (mPlay) mPlay.addEventListener('click', function () {
    if (audio.paused) audio.play().catch(function () {}); else audio.pause();
  });
  if (mPrev) mPrev.addEventListener('click', function () {
    if (audio.currentTime > 3) { audio.currentTime = 0; return; }
    audio.currentTime = 0;
  });
  if (mNext) mNext.addEventListener('click', function () {
    if (audio.currentTime > 3) { audio.currentTime = 0; return; }
    audio.currentTime = 0;
  });
  if (mLoop) mLoop.addEventListener('click', function () {
    loopMode = (loopMode + 1) % 2; // 列表 / 单曲
    mLoop.textContent = loopMode === 0 ? '循环' : '单曲';
    mLoop.title = loopMode === 0 ? '列表循环' : '单曲循环';
    mLoop.classList.toggle('on', loopMode === 1);
  });
  if (mListBtn) mListBtn.addEventListener('click', function () {
    if (mList) mList.hidden = !mList.hidden;
  });
  function seekFromEvent(e) {
    var r = mBar.getBoundingClientRect();
    var x = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
    var k = Math.max(0, Math.min(1, x / r.width));
    if (isFinite(audio.duration)) audio.currentTime = k * audio.duration;
  }
  if (mBar) {
    var dragging = false;
    mBar.addEventListener('mousedown', function (e) { dragging = true; seekFromEvent(e); });
    window.addEventListener('mousemove', function (e) { if (dragging) seekFromEvent(e); });
    window.addEventListener('mouseup', function () { dragging = false; });
    mBar.addEventListener('touchstart', function (e) { seekFromEvent(e); }, { passive: true });
    mBar.addEventListener('touchmove', function (e) { seekFromEvent(e); e.preventDefault(); }, { passive: false });
  }
  audio.addEventListener('timeupdate', function () {
    var d = audio.duration;
    if (curT) curT.textContent = fmt(audio.currentTime);
    if (isFinite(d) && d > 0) {
      var p = (audio.currentTime / d) * 100;
      if (mFill) mFill.style.width = p + '%';
      if (mThumb) mThumb.style.left = p + '%';
    }
    syncLrc();
  });
  audio.addEventListener('loadedmetadata', function () {
    if (durT) durT.textContent = fmt(audio.duration);
  });
  audio.addEventListener('play', updatePlayUI);
  audio.addEventListener('pause', updatePlayUI);
  audio.addEventListener('ended', function () {
    if (loopMode === 1) { audio.currentTime = 0; audio.play().catch(function () {}); }
    else { audio.currentTime = 0; audio.play().catch(function () {}); }
  });
  setTrack(0, false);
})();

/* ============================================================
   作品 · 互动画廊（轮播 / 自动播放 / 手势 / 灯箱）
   ============================================================ */
(function () {
  var DATA = [
    { t: '海与风', en: 'SEA / WIND', d: '海边的银发少女，风起的时候，她第一次听见了远方。', tags: ['海边', '银发', '风'], src: 'images/01.jpg' },
    { t: '闭眼', en: 'CLOSE / BREATH', d: '抬起头，闭上眼。世界安静了三秒钟。', tags: ['仰望', '呼吸', '安静'], src: 'images/02.jpg' },
    { t: '雪刃', en: 'FROST / BLADE', d: '霜白长发，刀锋未出鞘。她和雪一样，冷得刚好。', tags: ['霜', '刀', '雪'], src: 'images/03.jpg' }
  ];
  var slides = document.querySelectorAll('#gStage .g-slide');
  var dots = document.querySelectorAll('#gDots i');
  var thumbs = document.querySelectorAll('#gThumbs button');
  var gCount = document.getElementById('gCount');
  var gTitle = document.getElementById('gTitle'), gEn = document.getElementById('gEn'), gDesc = document.getElementById('gDesc'), gTags = document.getElementById('gTags');
  var stage = document.getElementById('gStage');
  var cur = 0, timer = null;
  if (!stage || !slides.length) return;
  var lb2 = document.getElementById('lightbox'), lbImg2 = document.getElementById('lbImg');
  function openZoom() { if (lbImg2 && lb2) { lbImg2.src = DATA[cur].src; lb2.classList.add('on'); } }

  function setSlide(i) {
    cur = (i + DATA.length) % DATA.length;
    slides.forEach(function (s, k) { s.classList.toggle('on', k === cur); });
    dots.forEach(function (d, k) { d.classList.toggle('on', k === cur); });
    thumbs.forEach(function (t, k) { t.classList.toggle('on', k === cur); });
    gCount.textContent = '0' + (cur + 1) + ' / 0' + DATA.length;
    gTitle.textContent = DATA[cur].t;
    gEn.textContent = DATA[cur].en;
    gDesc.textContent = DATA[cur].d;
    gTags.innerHTML = '';
    DATA[cur].tags.forEach(function (tg) {
      var sp = document.createElement('span');
      sp.textContent = tg;
      gTags.appendChild(sp);
    });
  }
  function next() { setSlide(cur + 1); }
  function prev() { setSlide(cur - 1); }
  function play() { if (timer) clearInterval(timer); timer = setInterval(next, 4500); }
  function stop() { if (timer) { clearInterval(timer); timer = null; } }

  document.getElementById('gNext').addEventListener('click', function (e) { e.stopPropagation(); next(); play(); });
  document.getElementById('gPrev').addEventListener('click', function (e) { e.stopPropagation(); prev(); play(); });
  dots.forEach(function (d) { d.addEventListener('click', function (e) { e.stopPropagation(); setSlide(+d.dataset.i); play(); }); });
  thumbs.forEach(function (t) { t.addEventListener('click', function () { setSlide(+t.dataset.i); play(); }); });
  stage.addEventListener('click', function (e) {
    if (e.target.closest('.g-arrow') || e.target.closest('.g-dots')) return;
    openZoom();
  });
  stage.addEventListener('mouseenter', stop);
  stage.addEventListener('mouseleave', play);
  /* 手势滑动 */
  var sx = 0;
  stage.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; stop(); }, { passive: true });
  stage.addEventListener('touchend', function (e) {
    var dx = e.changedTouches[0].clientX - sx;
    if (dx > 40) prev(); else if (dx < -40) next();
    play();
  }, { passive: true });
  /* 键盘左右 */
  window.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') { prev(); play(); }
    if (e.key === 'ArrowRight') { next(); play(); }
    if (e.key === 'Escape' && lb2) lb2.classList.remove('on');
  });
  setSlide(0);
  play();
})();

/* ============================================================
   顶部导航：搜索引擎（右上角）+ 分类滚动高亮
   ============================================================ */
(function () {
  var ENGINE_KEY = 'tb-engine';
  var ENGINES = [
    { name: 'Bing', url: 'https://www.bing.com/search?q=' },
    { name: '百度', url: 'https://www.baidu.com/s?wd=' },
    { name: 'Google', url: 'https://www.google.com/search?q=' }
  ];
  var engBtn = document.getElementById('tbEngine');
  var qInput = document.getElementById('tbQ');
  var goBtn = document.getElementById('tbGo');
  var sBtn = document.getElementById('tbSbtn');
  var topbar = document.getElementById('topbar');
  var ei = 0;
  try { var sv = localStorage.getItem(ENGINE_KEY); if (sv) ei = Math.max(0, ENGINES.findIndex(function (e) { return e.name === sv; })); } catch (e) { }
  function showEng() { if (engBtn) engBtn.textContent = ENGINES[ei].name; }
  showEng();
  if (engBtn) engBtn.addEventListener('click', function () {
    ei = (ei + 1) % ENGINES.length;
    showEng();
    try { localStorage.setItem(ENGINE_KEY, ENGINES[ei].name); } catch (e) { }
  });
  function doSearch() {
    var q = (qInput ? qInput.value : '').trim();
    if (!q) { if (qInput) qInput.focus(); return; }
    window.open(ENGINES[ei].url + encodeURIComponent(q), '_blank');
  }
  if (goBtn) goBtn.addEventListener('click', doSearch);
  if (qInput) qInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') doSearch(); });
  if (sBtn && topbar) sBtn.addEventListener('click', function () {
    topbar.classList.toggle('search-open');
    if (topbar.classList.contains('search-open') && qInput) setTimeout(function () { qInput.focus(); }, 60);
  });

  /* 分类滚动高亮（scrollspy） */
  var links = document.querySelectorAll('#tbLinks a');
  var targets = [];
  links.forEach(function (a) {
    var id = (a.getAttribute('href') || '').slice(1);
    var el = id ? document.getElementById(id) : null;
    if (el) targets.push({ a: a, el: el });
  });
  function spy() {
    var y = window.scrollY + 120, cur = null;
    targets.forEach(function (t) {
      if (t.el.getBoundingClientRect().top + window.scrollY <= y) cur = t;
    });
    links.forEach(function (a) { a.classList.remove('active'); });
    if (cur) cur.a.classList.add('active');
  }
  window.addEventListener('scroll', spy, { passive: true });
  spy();
})();

/* ============================================================
   相册 · 记忆墙  +  留言板（本地 localStorage）
   ============================================================ */
(function () {
  'use strict';
  /* 相册 */
  var AG = document.getElementById('albumGrid');
  var lb = document.getElementById('lightbox'), lbImg = document.getElementById('lbImg');
  var ALBUM = ['images/01.jpg', 'images/02.jpg', 'images/03.jpg',
    'wallpapers/1.jpg', 'wallpapers/2.jpg', 'wallpapers/3.png', 'wallpapers/4.jpg'];
  if (AG && lb && lbImg) {
    ALBUM.forEach(function (src) {
      var im = document.createElement('img');
      im.src = src; im.loading = 'lazy'; im.alt = '相册照片';
      im.addEventListener('click', function () { lbImg.src = src; lb.classList.add('on'); });
      AG.appendChild(im);
    });
  }
  /* 留言板 · GitHub Issues（labels: 留言） */
  var GH_REPO = '242441905/mingyi';
  var GH_LABEL = '留言';
  var listEl = document.getElementById('guestList');
  var nameEl = document.getElementById('gName'), msgEl = document.getElementById('gMsg'), btn = document.getElementById('gSend');
  function fmtTime(t) {
    var d = new Date(t);
    function p(n) { return n < 10 ? '0' + n : '' + n; }
    return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function renderIssues(arr) {
    if (!listEl) return;
    listEl.innerHTML = '';
    if (!arr.length) {
      var em = document.createElement('div');
      em.className = 'guest-empty';
      em.textContent = '还没有留言，来做第一个留下足迹的人吧';
      listEl.appendChild(em);
      return;
    }
    arr.forEach(function (it) {
      var item = document.createElement('div');
      item.className = 'guest-item';
      var gh = document.createElement('div');
      gh.className = 'gh';
      var nm = String(it.title || '').replace(/^留言[:：]\s*/, '') || '匿名';
      var b = document.createElement('b');
      b.textContent = nm + (it.user && it.user.login ? ' · @' + it.user.login : '');
      var tt = document.createElement('span');
      tt.textContent = fmtTime(it.created_at || Date.now());
      gh.appendChild(b); gh.appendChild(tt);
      var p = document.createElement('p');
      p.textContent = String(it.body || '').split('\n')[0] || '';
      item.appendChild(gh); item.appendChild(p);
      var a = document.createElement('a');
      a.className = 'guest-link';
      a.href = it.html_url || ('https://github.com/' + GH_REPO + '/issues');
      a.target = '_blank'; a.rel = 'noopener';
      a.textContent = '在 GitHub 查看 →';
      item.appendChild(a);
      listEl.appendChild(item);
    });
  }
  function loadIssues() {
    if (!listEl) return;
    listEl.innerHTML = '<div class="guest-empty">正在加载留言…</div>';
    fetch('https://api.github.com/repos/' + GH_REPO + '/issues?state=all&labels=' + encodeURIComponent(GH_LABEL) + '&per_page=30&sort=created&direction=desc', {
      headers: { 'Accept': 'application/vnd.github+json' }
    }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (arr) {
      renderIssues(arr || []);
    }).catch(function () {
      listEl.innerHTML = '<div class="guest-empty">留言加载失败，可到 GitHub Issues 查看 / 留言</div>';
    });
  }
  if (btn) btn.addEventListener('click', function () {
    var m = (msgEl && msgEl.value || '').trim();
    if (!m) { if (msgEl) msgEl.focus(); return; }
    var n = ((nameEl && nameEl.value) || '').trim().slice(0, 20) || '匿名';
    var title = '留言：' + n;
    var body = m.slice(0, 500) + '\n\n—— ' + n + '（来自主页留言板）';
    var url = 'https://github.com/' + GH_REPO + '/issues/new?labels=' + encodeURIComponent(GH_LABEL)
      + '&title=' + encodeURIComponent(title)
      + '&body=' + encodeURIComponent(body);
    window.open(url, '_blank', 'noopener');
  });
  loadIssues();
})();
