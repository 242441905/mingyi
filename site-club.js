/* ============================================================
   鸣依 · 社区（Like 后台 open API）
   - 账号：注册 / 登录 / 我（/user/register /user/login/password /users/me）
   - 签到：/checkin /checkin/calendar
   - 论坛：/community/posts（需在 Like 后台的「接口管理」里开启）
   - 消息：/messages（同上，需开启）
   ============================================================ */
(function () {
  'use strict';

  /* App ID / Client Key 不放在前端：由本站 /api/like.php 在服务端补上 */
  var BASE = 'https://myi.j3.ink/api/like.php?path=';

  var $ = function (id) { return document.getElementById(id); };

  var state = { token: '', user: null, device: '' };
  try { state.token = localStorage.getItem('mayoiLC.token') || ''; } catch (e) {}
  try { state.user = JSON.parse(localStorage.getItem('mayoiLC.user') || 'null'); } catch (e) {}
  try {
    state.device = localStorage.getItem('mayoiLC.device') || '';
    if (!state.device) {
      state.device = 'mayoi-web-' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
      localStorage.setItem('mayoiLC.device', state.device);
    }
  } catch (e) { state.device = 'mayoi-web-anon'; }

  function saveAuth() {
    try {
      if (state.token) localStorage.setItem('mayoiLC.token', state.token);
      else localStorage.removeItem('mayoiLC.token');
      localStorage.setItem('mayoiLC.user', JSON.stringify(state.user || null));
    } catch (e) {}
  }

  function api(method, path, body) {
    var headers = { 'Accept': 'application/json' };
    if (state.token) headers['Authorization'] = 'Bearer ' + state.token;
    var opt = { method: method, headers: headers };
    if (body !== undefined) { headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    return fetch(BASE + encodeURIComponent(path), opt).then(function (r) {
      return r.text().then(function (t) {
        var j = null;
        try { j = JSON.parse(t); } catch (e) {}
        if (!j) throw new Error('HTTP ' + r.status);
        if (j.code !== 0) {
          var err = new Error(j.message || ('code ' + j.code));
          err.code = j.code;
          throw err;
        }
        return (j.data === undefined) ? j : j.data;
      });
    });
  }

  /* ---------- 账号 UI ---------- */
  var clubUserBox = $('clubUser');
  var clubUserName = $('clubUserName');
  var clubUserMeta = $('clubUserMeta');
  var clubLoginBox = $('clubLoginBox');
  var clubInputName = $('clubInputName');
  var clubInputPass = $('clubInputPass');
  var clubLoginBtn = $('clubLoginBtn');
  var clubRegBtn = $('clubRegBtn');
  var clubLogoutBtn = $('clubLogoutBtn');
  var clubAuthMsg = $('clubAuthMsg');
  var clubCheckinBtn = $('clubCheckinBtn');
  var clubCheckinInfo = $('clubCheckinInfo');

  var clubProfile = $('clubProfile');
  var clubRefreshBtn = $('clubRefreshBtn');
  var cpUid = $('cpUid'), cpNick = $('cpNick'), cpEmail = $('cpEmail'), cpBalance = $('cpBalance');
  var cpQuota = $('cpQuota'), cpVip = $('cpVip'), cpCreated = $('cpCreated'), cpLast = $('cpLast');

  function fmtDate(sec) {
    if (!sec) return '-';
    var d = new Date(sec * 1000);
    function p(n) { return n < 10 ? '0' + n : '' + n; }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function setText(el, v) { if (el) el.textContent = v; }
  function renderProfile(u) {
    if (!clubProfile) return;
    if (!u) { clubProfile.hidden = true; return; }
    clubProfile.hidden = false;
    setText(cpUid, String(u.uid === undefined ? '-' : u.uid));
    setText(cpNick, u.nickname || '-');
    setText(cpEmail, u.email ? ('已绑定 · ' + u.email) : '未绑定');
    setText(cpBalance, String(u.balance === undefined ? 0 : u.balance));
    setText(cpQuota, String(u.quota === undefined ? 0 : u.quota));
    setText(cpVip, u.vip_until ? fmtDate(u.vip_until) : '无');
    setText(cpCreated, fmtDate(u.created));
    setText(cpLast, fmtDate(u.last_login));
  }

  function authMsg(t) { if (clubAuthMsg) clubAuthMsg.textContent = t || ''; }

  function renderAuth() {
    var u = state.user;
    if (state.token && u) {
      if (clubUserName) clubUserName.textContent = '@' + (u.username || u.nickname || '用户');
      if (clubUserMeta) clubUserMeta.textContent = 'UID ' + (u.uid || '-') + ' · 积分 ' + (u.quota || 0) + ' · 余额 ' + (u.balance || 0);
      if (clubLoginBox) clubLoginBox.hidden = true;
      if (clubLogoutBtn) clubLogoutBtn.hidden = false;
      if (clubRefreshBtn) clubRefreshBtn.hidden = false;
      renderProfile(u);
    } else {
      if (clubUserName) clubUserName.textContent = '未登录';
      if (clubUserMeta) clubUserMeta.textContent = '登录后可签到、发帖、看消息';
      if (clubLoginBox) clubLoginBox.hidden = false;
      if (clubLogoutBtn) clubLogoutBtn.hidden = true;
      if (clubRefreshBtn) clubRefreshBtn.hidden = true;
      renderProfile(null);
    }
  }

  function doAuth(kind) {
    var un = (clubInputName && clubInputName.value || '').trim();
    var pw = (clubInputPass && clubInputPass.value || '');
    if (!un || !pw) { authMsg('请输入用户名和密码'); return; }
    if (kind === 'reg' && pw.length < 8) { authMsg('密码至少 8 位'); return; }
    authMsg(kind === 'reg' ? '正在注册…' : '正在登录…');
    var p = (kind === 'reg')
      ? api('POST', '/user/register', { username: un, password: pw, device_id: state.device })
      : api('POST', '/user/login/password', { username: un, password: pw, device_id: state.device });
    p.then(function (d) {
      state.token = d.access_token;
      state.user = d.user;
      saveAuth();
      renderAuth();
      authMsg(kind === 'reg' ? '注册成功，已登录' : '登录成功');
      refreshMe();
      refreshAll();
    }).catch(function (e) { authMsg('失败：' + e.message); });
  }

  function refreshMe() {
    if (!state.token) return;
    api('GET', '/users/me').then(function (d) {
      state.user = d;
      saveAuth();
      renderAuth();
    }).catch(function (e) {
      if (e.code === 40100) { state.token = ''; state.user = null; saveAuth(); renderAuth(); }
      else authMsg('资料刷新失败：' + e.message);
    });
  }
  if (clubRefreshBtn) clubRefreshBtn.addEventListener('click', function () { refreshMe(); authMsg('已刷新资料'); });

  if (clubLoginBtn) clubLoginBtn.addEventListener('click', function () { doAuth('login'); });
  if (clubRegBtn) clubRegBtn.addEventListener('click', function () { doAuth('reg'); });
  if (clubInputPass) clubInputPass.addEventListener('keydown', function (e) { if (e.key === 'Enter') doAuth('login'); });
  if (clubLogoutBtn) clubLogoutBtn.addEventListener('click', function () {
    api('POST', '/user/logout').catch(function () {});
    state.token = ''; state.user = null;
    saveAuth(); renderAuth(); authMsg('已退出登录');
    loadCheckin(); loadMessages();
  });

  /* ----------签到 ---------- */
  function dayKeyLocal(d) {
    function p(n) { return n < 10 ? '0' + n : '' + n; }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function loadCheckin() {
    if (!clubCheckinInfo) return;
    if (!state.token) {
      clubCheckinInfo.textContent = '登录后可以签到';
      if (clubCheckinBtn) { clubCheckinBtn.disabled = true; clubCheckinBtn.textContent = '每日签到'; }
      return;
    }
    api('GET', '/checkin/calendar').then(function (d) {
      var days = d.days || [];
      var total = d.total_days || days.length;
      var today = dayKeyLocal(new Date());
      var todayChecked = false;
      days.forEach(function (x) { if (x.day === today && x.checked) todayChecked = true; });
      clubCheckinInfo.textContent = '本月已签到 ' + total + ' 天' + (todayChecked ? ' · 今天已签' : '');
      if (clubCheckinBtn) {
        clubCheckinBtn.disabled = todayChecked;
        clubCheckinBtn.textContent = todayChecked ? '今天已签到' : '每日签到';
      }
    }).catch(function (e) {
      if (e.code === 40100) { state.token = ''; state.user = null; saveAuth(); renderAuth(); }
      clubCheckinInfo.textContent = '签到信息加载失败：' + e.message;
    });
  }
  if (clubCheckinBtn) clubCheckinBtn.addEventListener('click', function () {
    if (!state.token) { authMsg('请先登录再签到'); return; }
    clubCheckinBtn.disabled = true;
    api('POST', '/checkin', {}).then(function (d) {
      clubCheckinInfo.textContent = '签到成功 已连续 ' + (d.days || 1) + ' 天' + (d.rewards && d.rewards.length ? ' · 获得 ' + d.rewards.length + ' 项奖励' : '');
      clubCheckinBtn.textContent = '今天已签到';
    }).catch(function (e) {
      clubCheckinInfo.textContent = '签到失败：' + e.message;
      clubCheckinBtn.disabled = false;
    });
  });

  /* ---------- 论坛帖子 ---------- */
  var postsBox = $('clubPostsList');
  function loadPosts() {
    if (!postsBox) return;
    postsBox.innerHTML = '<p class="club-sub">加载中…</p>';
    api('GET', '/community/posts?page=1&page_size=10').then(function (d) {
      var arr = Array.isArray(d) ? d : (d.list || d.items || d.posts || []);
      if (!arr.length) { postsBox.innerHTML = '<p class="club-sub">还没有帖子</p>'; return; }
      postsBox.innerHTML = '';
      arr.forEach(function (p) {
        var item = document.createElement('div');
        item.className = 'club-item clickable';
        var b = document.createElement('b');
        b.textContent = p.title || ('帖子 #' + (p.id || ''));
        var sp = document.createElement('span');
        var author = (p.author && p.author.nickname) || (p.user && (p.user.nickname || p.user.username)) || '匿名';
        sp.textContent = author + ' · 赞 ' + (p.like_count || 0) + ' · 评 ' + (p.comment_count || 0);
        item.dataset.author = author;
        item.dataset.created = p.created || 0;
        item.dataset.likes = p.like_count || 0;
        var pp = document.createElement('p');
        pp.textContent = String(p.content || '').slice(0, 80);
        item.appendChild(b); item.appendChild(sp); item.appendChild(pp);
        item.addEventListener('click', function () { openPost(p.id); });
        postsBox.appendChild(item);
      });
    }).catch(function (e) {
      if (e.code === 40300) {
        postsBox.innerHTML = '<p class="club-sub">「社区帖子」接口未开启：到 Like 后台 → 应用配置 → 接口管理，把社区相关接口打开后再刷新。</p>';
      } else {
        postsBox.innerHTML = '<p class="club-sub">帖子加载失败：' + e.message + '</p>';
      }
    });
  }

  /* ---------- 帖子详情 / 评论 / 点赞 ---------- */
  var postDetail = $('clubPostDetail');

  function fmtDateTime(sec) {
    if (!sec) return '';
    var d = new Date(sec * 1000);
    function p(n) { return n < 10 ? '0' + n : '' + n; }
    return (d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function openPost(id) {
    if (!postDetail) return;
    postDetail.hidden = false;
    postDetail.innerHTML = '<p class="club-sub">加载中…</p>';

    Promise.all([
      api('GET', '/community/posts/' + id),
      api('GET', '/community/posts/' + id + '/comments?page=1&page_size=50').catch(function () { return []; })
    ]).then(function (res) {
      var p = res[0] || {};
      var csRaw = res[1];
      var comments = Array.isArray(csRaw) ? csRaw : (csRaw.list || csRaw.items || csRaw.comments || []);
      postDetail.innerHTML = '';

      var h = document.createElement('h4'); h.textContent = p.title || '帖子';
      postDetail.appendChild(h);

      var meta = document.createElement('div'); meta.className = 'club-meta';
      var who = (p.author && p.author.nickname) || '匿名';
      meta.textContent = who + ' · ' + fmtDateTime(p.created) + ' · 赞 ' + (p.like_count || 0) + ' · 评论 ' + (p.comment_count === undefined ? comments.length : p.comment_count);
      postDetail.appendChild(meta);

      if (p.status && p.status !== 'published' && p.status !== 'active') {
        var st = document.createElement('div'); st.className = 'club-meta';
        st.textContent = '状态：' + p.status + '（待审核的帖子不会公开显示）';
        postDetail.appendChild(st);
      }

      var body = document.createElement('div'); body.className = 'club-body'; body.textContent = p.content || '';
      postDetail.appendChild(body);

      var acts = document.createElement('div'); acts.className = 'club-acts';
      var likeBtn = document.createElement('button'); likeBtn.className = 'mini-btn'; likeBtn.textContent = '赞 ' + (p.like_count || 0);
      likeBtn.addEventListener('click', function () {
        if (!state.token) { alert('请先登录再点赞'); return; }
        api('POST', '/community/posts/' + id + '/like', {}).then(function (d) {
          var cnt = (d && d.like_count !== undefined) ? d.like_count : ((p.like_count || 0) + 1);
          likeBtn.textContent = '已赞 ' + cnt;
        }).catch(function (e) { likeBtn.textContent = '点赞失败：' + e.message; });
      });
      acts.appendChild(likeBtn);
      postDetail.appendChild(acts);

      var cTitle = document.createElement('div'); cTitle.className = 'club-meta'; cTitle.textContent = '评论（' + comments.length + '）';
      postDetail.appendChild(cTitle);

      comments.forEach(function (c) {
        var item = document.createElement('div'); item.className = 'club-comment';
        var cb = document.createElement('b'); cb.textContent = (c.author && c.author.nickname) || '匿名';
        var ct = document.createElement('span'); ct.textContent = ' ' + fmtDateTime(c.created);
        var cp = document.createElement('p'); cp.textContent = c.content || '';
        item.appendChild(cb); item.appendChild(ct); item.appendChild(cp);
        postDetail.appendChild(item);
      });

      var ta = document.createElement('textarea'); ta.className = 'club-comment-input'; ta.rows = 2; ta.placeholder = '写评论…';
      var cbtn = document.createElement('button'); cbtn.className = 'mini-btn'; cbtn.textContent = '发评论';
      var cmsg = document.createElement('p'); cmsg.className = 'club-msg';
      cbtn.addEventListener('click', function () {
        if (!state.token) { cmsg.textContent = '请先登录再评论'; return; }
        var txt = (ta.value || '').trim();
        if (!txt) { cmsg.textContent = '请输入评论内容'; return; }
        cmsg.textContent = '发送中…';
        api('POST', '/community/posts/' + id + '/comments', { content: txt }).then(function () {
          ta.value = '';
          cmsg.textContent = '评论成功';
          openPost(id);
          loadPosts();
        }).catch(function (e) { cmsg.textContent = '评论失败：' + e.message; });
      });
      postDetail.appendChild(ta); postDetail.appendChild(cbtn); postDetail.appendChild(cmsg);
    }).catch(function (e) {
      postDetail.innerHTML = '<p class="club-sub">帖子加载失败：' + e.message + '</p>';
    });
  }

  var postBtn = $('clubPostBtn');
  if (postBtn) postBtn.addEventListener('click', function () {
    var titleEl = $('clubPostTitle'), contentEl = $('clubPostContent'), postMsg = $('clubPostMsg');
    if (!state.token) { if (postMsg) postMsg.textContent = '请先登录再发帖'; return; }
    var title = (titleEl && titleEl.value || '').trim();
    var content = (contentEl && contentEl.value || '').trim();
    if (!title) { if (postMsg) postMsg.textContent = '请填写标题'; return; }
    if (postMsg) postMsg.textContent = '发布中…';
    api('POST', '/community/posts', { title: title, content: content }).then(function () {
      if (postMsg) postMsg.textContent = '发布成功（如需审核，等后台审核通过才公开）';
      if (titleEl) titleEl.value = '';
      if (contentEl) contentEl.value = '';
      loadPosts();
    }).catch(function (e) {
      if (postMsg) postMsg.textContent = '发布失败：' + e.message + (e.code === 40300 ? '（接口未开启）' : '');
    });
  });

  /* ---------- 消息 / 站内信 ---------- */
  var msgBox = $('clubMsgList');
  function loadMessages() {
    if (!msgBox) return;
    if (!state.token) { msgBox.innerHTML = '<p class="club-sub">登录后查看消息</p>'; return; }
    msgBox.innerHTML = '<p class="club-sub">加载中…</p>';
    api('GET', '/messages').then(function (d) {
      var arr = Array.isArray(d) ? d : (d.list || d.items || d.messages || []);
      if (!arr.length) { msgBox.innerHTML = '<p class="club-sub">暂时没有消息</p>'; return; }
      msgBox.innerHTML = '';
      arr.slice(0, 8).forEach(function (m) {
        var item = document.createElement('div');
        item.className = 'club-item';
        var b = document.createElement('b');
        b.textContent = m.title || m.subject || '消息';
        var pp = document.createElement('p');
        pp.textContent = String(m.content || m.body || '').slice(0, 80);
        item.appendChild(b); item.appendChild(pp);
        msgBox.appendChild(item);
      });
    }).catch(function (e) {
      if (e.code === 40300) {
        msgBox.innerHTML = '<p class="club-sub">「站内信」接口未开启：到 Like 后台 → 应用配置 → 接口管理里打开。</p>';
      } else {
        msgBox.innerHTML = '<p class="club-sub">消息加载失败：' + e.message + '</p>';
      }
    });
  }

  function refreshAll() { loadCheckin(); loadPosts(); loadMessages(); }

  /* ---------- 启动 ---------- */
  renderAuth();
  if (state.token) refreshMe();
  loadCheckin();
  loadPosts();
  loadMessages();
})();
