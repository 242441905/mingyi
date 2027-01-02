/* ============================================================
   鸣依 · AI对话（参考 bobzhang.top 的 AI聊天窗，原生 JS 重写）
   - 右下角悬浮球 → 聊天窗：打招呼 / 发送 / 回复 / 每日限 30 次（本地计数）
   - 默认后端：bobzhang.top 的公开 /api/chat（跨域可用）
     想换成自己的接口：改下面 AI.url 即可（格式：POST {messages:[{role,content}]} → {status:'success', reply:'...'}）
   ============================================================ */
(function () {
  'use strict';

  var fab = document.getElementById('aiFab');
  var panel = document.getElementById('aiPanel');
  if (!fab || !panel) return;

  var msgsEl = document.getElementById('aiMsgs');
  var inputEl = document.getElementById('aiInput');
  var sendEl = document.getElementById('aiSend');
  var closeEl = document.getElementById('aiClose');

  /* ---------- 可改配置 ---------- */
  var AI = {
    url: 'https://bobzhang.top/api/chat',
    dailyLimit: 30
  };

  var GREETING = '你好呀！我是鸣依的数字分身～想了解这个站、编程、日语学习……尽管问我哈！';
  var NET_ERR = '[网络闪断] 啊咧，似乎连接不上我的本体了，稍后再试试～';

  /* 角色设定：把鸣依的资料告诉 AI（每次请求都带在最前面，不会显示出来） */
  var PROMPT = '（角色设定）接下来你扮演「鸣依」（MAYOI），这是她个人主页上的 AI数字分身。'
    + '鸣依：自学编程 × 日语学习者。2024年决定自学编程；2025年五十音过关、重学 CSS布局；2026年日语打卡成习惯，2026.07 手写出完整的静态个人站点。'
    + '技能：HTML/CSS 82%、JavaScript 56%、日语 48%、工具与记录 60%。'
    + '日语：五十音 90%，单词量 480 词（目标 N5→N4），语法 N5 进行中，每日打卡连续 12 天。'
    + '作品：《海与风》《闭眼》《雪刃》；站内入口：日记本、Backdrop 实验、Echo 音游。'
    + '联系：邮箱 242441905@qq.com，社交链接 link3.cc/taffy，爱发电 afdian.com/a/dendai。'
    + '要求：用中文、亲切、简短（1~2句话，不超过80字），不要说自己是 Bob Zhang，不知道的事不要瞎编。';

  /* ---------- 状态 ---------- */
  var history = [];   /* 对话记录 {role:'user'|'assistant', content} */
  var busy = false;
  var started = false;

  /* ---------- 小工具 ---------- */
  function dayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  function usedToday() {
    try {
      var o = JSON.parse(localStorage.getItem('mayoi-ai-limit30') || '{}');
      if (o.d !== dayKey()) return 0;
      return o.n | 0;
    } catch (e) { return 0; }
  }
  function addUsed() {
    try { localStorage.setItem('mayoi-ai-limit30', JSON.stringify({ d: dayKey(), n: usedToday() + 1 })); } catch (e) {}
  }
  function scrollBottom() { msgsEl.scrollTop = msgsEl.scrollHeight; }

  function push(role, text) {
    var row = document.createElement('div');
    row.className = 'ai-row ' + (role === 'user' ? 'user' : 'bot');
    var bub = document.createElement('div');
    bub.className = 'ai-bubble';
    bub.textContent = text;
    row.appendChild(bub);
    msgsEl.appendChild(row);
    scrollBottom();
  }

  var typingRow = null;
  function showTyping() {
    typingRow = document.createElement('div');
    typingRow.className = 'ai-row bot';
    var b = document.createElement('div');
    b.className = 'ai-bubble ai-typing';
    b.innerHTML = '<i></i><i></i><i></i>';
    typingRow.appendChild(b);
    msgsEl.appendChild(typingRow);
    scrollBottom();
  }
  function hideTyping() {
    if (typingRow && typingRow.parentNode) typingRow.parentNode.removeChild(typingRow);
    typingRow = null;
  }

  function updateSend() { sendEl.disabled = busy || !(inputEl.value || '').trim(); }
  function autoGrow() {
    inputEl.style.height = 'auto';
    inputEl.style.height = Math.min(inputEl.scrollHeight, 96) + 'px';
  }

  /* ---------- 打开 / 关闭 ---------- */
  function openChat() {
    panel.hidden = false;
    fab.classList.add('off');
    if (!started) {
      started = true;
      push('assistant', GREETING);
      history.push({ role: 'assistant', content: GREETING });
    }
    setTimeout(function () { inputEl.focus(); }, 120);
    scrollBottom();
  }
  function closeChat() {
    panel.hidden = true;
    fab.classList.remove('off');
  }
  fab.addEventListener('click', function () { if (panel.hidden) openChat(); else closeChat(); });
  closeEl.addEventListener('click', closeChat);
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !panel.hidden) closeChat();
  });

  /* ---------- 请求 AI ---------- */
  function askBob() {
    var msgs = [
      { role: 'user', content: PROMPT },
      { role: 'assistant', content: '好的，我就是鸣依。' }
    ];
    history.slice(-12).forEach(function (m) {
      msgs.push({ role: m.role === 'user' ? 'user' : 'assistant', content: m.content });
    });
    return fetch(AI.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: msgs })
    }).then(function (r) {
      if (r.status === 429) throw new Error('limit');
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (j) {
      if (j && j.status === 'success' && j.reply) return String(j.reply).trim();
      throw new Error('bad reply');
    });
  }

  /* 备用通道：bob 的接口被限流/挂了的时候，改走 Pollinations 的免费文本接口 */
  function askPollinations() {
    var lines = [];
    history.slice(-8).forEach(function (m) {
      lines.push((m.role === 'user' ? '访客' : '鸣依') + '：' + String(m.content).slice(0, 220));
    });
    lines.push('（以上是对话记录。请以「鸣依」的口吻、用中文、1~2句话回答最后一条访客消息）');
    var prompt = (PROMPT + ' ' + lines.join(' ')).replace(/\s+/g, ' ');
    return fetch('https://text.pollinations.ai/' + encodeURIComponent(prompt))
      .then(function (r) {
        if (!r.ok) throw new Error('polli ' + r.status);
        return r.text();
      })
      .then(function (t) {
        t = (t || '').trim();
        if (!t) throw new Error('empty');
        return t;
      });
  }

  function askAI() {
    return askBob().catch(function () { return askPollinations(); });
  }

  /* ---------- 发送 ---------- */
  function send() {
    if (busy) return;
    var text = (inputEl.value || '').trim();
    if (!text) return;

    if (usedToday() >= AI.dailyLimit) {
      push('assistant', '今天已经聊满 30 次啦～明天再来找我玩哈！');
      return;
    }

    inputEl.value = '';
    autoGrow();

    push('user', text);
    history.push({ role: 'user', content: text });
    busy = true;
    updateSend();
    showTyping();

    askAI().then(function (reply) {
      hideTyping();
      push('assistant', reply);
      history.push({ role: 'assistant', content: reply });
      addUsed();
    }).catch(function (err) {
      hideTyping();
      if (err && /limit/i.test(String(err.message))) push('assistant', 'AI 正在休息，稍等一会儿再来问我吧～');
      else push('assistant', NET_ERR);
    }).then(function () {
      busy = false;
      updateSend();
      scrollBottom();
    });
  }

  sendEl.addEventListener('click', send);
  inputEl.addEventListener('input', function () { autoGrow(); updateSend(); });
  inputEl.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
  });

  updateSend();
})();
