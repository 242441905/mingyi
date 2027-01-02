/* ============================================================
   鸣依 · 社区 App 交互层（tab / 搜索 / 分类 / 头像 / 昵称 / 浮层）
   ============================================================ */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  /* ---------- 顶部 tab ---------- */
  var tabBtns = document.querySelectorAll('.ca-tabs button');
  function showPanel(name) {
    tabBtns.forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === name); });
    ['community', 'shop', 'messages'].forEach(function (n) {
      var p = $('panel-' + n);
      if (p) p.hidden = (n !== name);
    });
  }
  tabBtns.forEach(function (b) {
    b.addEventListener('click', function () { showPanel(b.getAttribute('data-tab')); });
  });

  /* ---------- 浮层（资料：水滴展开 / 收拢 + 粒子） ---------- */
  function dropOrigin(box) {
    var ab = $('caAvatarBtn');
    var abr = ab ? ab.getBoundingClientRect() : null;
    var br = box.getBoundingClientRect();
    var gx = abr ? abr.left + abr.width / 2 : window.innerWidth - 24;
    var gy = abr ? abr.top + abr.height / 2 : 24;
    return { x: Math.round(gx - br.left), y: Math.round(gy - br.top), gx: gx, gy: gy };
  }
  function dropBurst(x, y, inward) {
    var n = 14;
    for (var i = 0; i < n; i++) {
      var p = document.createElement('span');
      p.className = 'drop-particle';
      var a = (Math.PI * 2) * i / n + Math.random() * 0.4;
      var r = 26 + Math.random() * 34;
      var dx = Math.cos(a) * r, dy = Math.sin(a) * r;
      p.style.left = x + 'px';
      p.style.top = y + 'px';
      document.body.appendChild(p);
      try {
        var kf = inward
          ? [{ transform: 'translate(-50%,-50%) translate(' + dx + 'px,' + dy + 'px) scale(.4)', opacity: 0 },
             { transform: 'translate(-50%,-50%) scale(1)', opacity: .9 }]
          : [{ transform: 'translate(-50%,-50%) scale(1)', opacity: .9 },
             { transform: 'translate(-50%,-50%) translate(' + dx + 'px,' + dy + 'px) scale(.2)', opacity: 0 }];
        p.animate(kf, { duration: 520, easing: 'cubic-bezier(.2,.8,.3,1)' });
      } catch (e) {}
      (function (el) { setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 640); })(p);
    }
  }
  function waterOpen(box) {
    var o = dropOrigin(box);
    var R = Math.ceil(Math.max(box.offsetWidth, box.offsetHeight) * 1.8) + 40;
    box.style.animation = 'none';
    try {
      box.animate([
        { clipPath: 'circle(0px at ' + o.x + 'px ' + o.y + 'px)', opacity: .4 },
        { clipPath: 'circle(' + R + 'px at ' + o.x + 'px ' + o.y + 'px)', opacity: 1 }
      ], { duration: 520, easing: 'cubic-bezier(.2,.9,.3,1)' });
    } catch (e) {}
    dropBurst(o.gx, o.gy, false);
  }
  function waterClose(box, done) {
    var o = dropOrigin(box);
    var R = Math.ceil(Math.max(box.offsetWidth, box.offsetHeight) * 1.8) + 40;
    var finished = false;
    function fin() { if (finished) return; finished = true; done(); }
    try {
      var a = box.animate([
        { clipPath: 'circle(' + R + 'px at ' + o.x + 'px ' + o.y + 'px)', opacity: 1 },
        { clipPath: 'circle(0px at ' + o.x + 'px ' + o.y + 'px)', opacity: .35 }
      ], { duration: 420, easing: 'cubic-bezier(.6,0,.9,.3)' });
      a.onfinish = fin;
      setTimeout(fin, 460);
    } catch (e) { fin(); }
    dropBurst(o.gx, o.gy, true);
  }
  function openSheet(id) {
    var s = $(id); if (!s) return;
    s.hidden = false;
    if (id === 'caSheet') {
      var box = s.querySelector('.ca-sheet-box');
      if (box) waterOpen(box);
    }
  }
  function closeSheet(id) {
    var s = $(id); if (!s || s.hidden) return;
    if (id === 'caSheet') {
      var box = s.querySelector('.ca-sheet-box');
      if (box) { waterClose(box, function () { s.hidden = true; }); return; }
    }
    s.hidden = true;
  }
  document.querySelectorAll('[data-close]').forEach(function (el) {
    el.addEventListener('click', function () { closeSheet(el.getAttribute('data-close')); });
  });
  var avatarBtn = $('caAvatarBtn');
  if (avatarBtn) avatarBtn.addEventListener('click', function () { openSheet('caSheet'); syncNameInput(); });
  var composeOpen = $('caComposeOpen');
  if (composeOpen) composeOpen.addEventListener('click', function () { openSheet('caCompose'); });
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { closeSheet('caSheet'); closeSheet('caCompose'); }
  });

  /* ---------- 身份（头像 / 昵称，本机） ---------- */
  function getUser() {
    try { return JSON.parse(localStorage.getItem('mayoiLC.user') || 'null'); } catch (e) { return null; }
  }
  function getDisplayName() {
    var dn = '';
    try { dn = localStorage.getItem('mayoiLC.displayName') || ''; } catch (e) {}
    if (dn) return dn;
    var u = getUser();
    return u ? (u.nickname || u.username || '') : '';
  }
  function getHue() {
    var h = 0;
    try { h = parseInt(localStorage.getItem('mayoiLC.avatarHue') || '', 10) || 0; } catch (e) {}
    return h || 222;
  }
  function getImg() {
    try { return localStorage.getItem('mayoiLC.avatarImg') || ''; } catch (e) { return ''; }
  }

  function paintSmallAvatar() {
    var el = $('caAvatarEl');
    if (!el) return;
    var img = getImg();
    var name = getDisplayName() || 'M';
    var letter = (name.trim().charAt(0) || 'M').toUpperCase();
    var hue = getHue();
    el.innerHTML = '';
    if (img) {
      var im = document.createElement('img');
      im.alt = '';
      im.src = img;
      el.appendChild(im);
      el.style.background = '#2a2f45';
    } else {
      el.textContent = letter;
      el.style.color = '#fff';
      el.style.background = 'hsl(' + hue + ', 62%, 46%)';
    }
  }

  function paintBigAvatar() {
    var big = $('caAvBig');
    var letr = $('caAvLetter');
    if (!big || !letr) return;
    var img = getImg();
    var name = getDisplayName() || 'M';
    var letter = (name.trim().charAt(0) || 'M').toUpperCase();
    var hue = getHue();
    if (img) {
      big.style.backgroundImage = 'url(' + img + ')';
      big.style.backgroundSize = 'cover';
      big.style.backgroundPosition = 'center';
      letr.style.display = 'none';
    } else {
      big.style.backgroundImage = 'none';
      big.style.background = 'hsl(' + hue + ', 62%, 46%)';
      letr.style.display = '';
      letr.textContent = letter;
    }
  }

  function renderIdentity() {
    paintSmallAvatar();
    paintBigAvatar();
    var nm = getDisplayName();
    var nl = $('caNameLine');
    if (nl) nl.textContent = nm || '未登录';
    var u = getUser();
    var ul = $('caUidLine');
    if (ul) {
      ul.textContent = u
        ? ('UID ' + (u.uid === undefined ? '-' : u.uid) + ' · 积分 ' + (u.quota || 0) + ' · 余额 ' + (u.balance || 0) + (u.email ? ' · 邮箱已绑定' : ' · 未绑定邮箱'))
        : '登录后可签到、发帖、看消息';
    }
    var bb = $('caBindBox');
    var cp = $('cpEmail');
    var bound = !!(u && u.email) || (cp && cp.textContent.indexOf('已绑定') === 0);
    if (bb) bb.hidden = !(u && !bound);
  }

  function syncNameInput() {
    var inp = $('caDisplayName');
    if (inp) inp.value = getDisplayName();
  }

  /* 颜色选择 */
  document.querySelectorAll('.ca-hues > button').forEach(function (b) {
    b.addEventListener('click', function () {
      try { localStorage.setItem('mayoiLC.avatarHue', b.getAttribute('data-hue')); } catch (e) {}
      try { localStorage.removeItem('mayoiLC.avatarImg'); } catch (e) {}
      renderIdentity();
    });
  });

  /* 上传头像图片 → 缩到 128 存 dataURL */
  var af = $('caAvatarFile');
  if (af) af.addEventListener('change', function () {
    var f = af.files && af.files[0];
    if (!f) return;
    var fr = new FileReader();
    fr.onload = function () {
      var img = new Image();
      img.onload = function () {
        var size = 128;
        var c = document.createElement('canvas');
        c.width = size; c.height = size;
        var ctx = c.getContext('2d');
        var s = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
        try {
          localStorage.setItem('mayoiLC.avatarImg', c.toDataURL('image/jpeg', 0.82));
        } catch (e) {}
        renderIdentity();
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(f);
  });

  /* 保存昵称（本机显示） */
  var nameSave = $('caNameSave');
  if (nameSave) nameSave.addEventListener('click', function () {
    var inp = $('caDisplayName');
    var v = (inp && inp.value || '').trim().slice(0, 20);
    try {
      if (v) localStorage.setItem('mayoiLC.displayName', v);
      else localStorage.removeItem('mayoiLC.displayName');
    } catch (e) {}
    renderIdentity();
  });

  /* ---------- 绑定邮箱 ---------- */
  function lcApi(path, body) {
    var tk = '';
    try { tk = localStorage.getItem('mayoiLC.token') || ''; } catch (e) {}
    var headers = { 'Content-Type': 'application/json' };
    if (tk) headers['Authorization'] = 'Bearer ' + tk;
    return fetch('https://myi.j3.ink/api/like.php?path=' + encodeURIComponent(path), {
      method: 'POST', headers: headers,
      body: JSON.stringify(body || {})
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || j.code !== 0) throw new Error((j && j.message) || ('code ' + (j && j.code)));
      return j.data;
    });
  }
  var bindMsg = $('caBindMsg');
  function bmsg(t) { if (bindMsg) bindMsg.textContent = t || ''; }
  var bindSend = $('caBindSend');
  if (bindSend) bindSend.addEventListener('click', function () {
    var em = ($('caBindEmail') && $('caBindEmail').value || '').trim();
    var pw = ($('caBindPass') && $('caBindPass').value || '');
    if (!em || !pw) { bmsg('请填邮箱和当前密码'); return; }
    bmsg('发送中…');
    lcApi('/user/email/bind', { email: em, password: pw }).then(function (d) {
      bmsg((d && d.message) ? d.message : '验证码已发送，请查收邮箱');
    }).catch(function (e) { bmsg('发送失败：' + e.message); });
  });
  var bindDo = $('caBindDo');
  if (bindDo) bindDo.addEventListener('click', function () {
    var em = ($('caBindEmail') && $('caBindEmail').value || '').trim();
    var pw = ($('caBindPass') && $('caBindPass').value || '');
    var code = ($('caBindCode') && $('caBindCode').value || '').trim();
    if (!em || !pw || !code) { bmsg('邮箱、密码、验证码都要填'); return; }
    bmsg('绑定中…');
    lcApi('/user/email/bind', { email: em, code: code, password: pw }).then(function () {
      bmsg('绑定成功');
      try {
        var u = getUser();
        if (u) { u.email = em; localStorage.setItem('mayoiLC.user', JSON.stringify(u)); }
      } catch (e) {}
      var bb = $('caBindBox');
      if (bb) bb.hidden = true;
      setTimeout(function () { location.reload(); }, 700);
    }).catch(function (e) { bmsg('绑定失败：' + e.message); });
  });

  /* ---------- 搜索 + 分类 ---------- */
  var search = $('caSearch');
  var list = $('clubPostsList');
  var chips = document.querySelectorAll('#caChips button');
  var cat = 'all';

  function applyCatalog() {
    if (!list) return;
    var q = (search && search.value || '').trim().toLowerCase();
    var items = Array.prototype.slice.call(list.querySelectorAll('.club-item'));
    items.forEach(function (it, i) { it.style.order = i; it.hidden = false; });

    if (q) {
      items.forEach(function (it) {
        if (it.textContent.toLowerCase().indexOf(q) === -1) it.hidden = true;
      });
    }
    if (cat === 'mine') {
      var u = getUser();
      var nm = u ? (u.nickname || u.username || '') : '';
      items.forEach(function (it) {
        if (!nm || it.dataset.author !== nm) it.hidden = true;
      });
    } else if (cat === 'new') {
      items.slice().sort(function (a, b) {
        return (+b.dataset.created || 0) - (+a.dataset.created || 0);
      }).forEach(function (it, i) { it.style.order = i; });
    } else if (cat === 'hot') {
      items.slice().sort(function (a, b) {
        return (+b.dataset.likes || 0) - (+a.dataset.likes || 0);
      }).forEach(function (it, i) { it.style.order = i; });
    }
  }

  chips.forEach(function (b) {
    b.addEventListener('click', function () {
      cat = b.getAttribute('data-cat');
      chips.forEach(function (x) { x.classList.toggle('on', x === b); });
      applyCatalog();
    });
  });
  if (search) search.addEventListener('input', applyCatalog);

  if (list && window.MutationObserver) {
    var mo = new MutationObserver(function () { applyCatalog(); });
    mo.observe(list, { childList: true, subtree: false });
  }

  /* ---------- 启动 + 轮询（登录状态变化） ---------- */
  renderIdentity();
  var lastUser = localStorage.getItem('mayoiLC.user') || '';
  var lastDn = localStorage.getItem('mayoiLC.displayName') || '';
  setInterval(function () {
    var nowUser = localStorage.getItem('mayoiLC.user') || '';
    var nowDn = localStorage.getItem('mayoiLC.displayName') || '';
    if (nowUser !== lastUser || nowDn !== lastDn) {
      lastUser = nowUser; lastDn = nowDn;
      renderIdentity();
      applyCatalog();
    }
  }, 700);
})();