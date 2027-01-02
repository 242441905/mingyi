/* ===========================================================
   断线回响 OFFLINE ECHO
   原创网格游戏：你每走一步都会留下轨迹，
   紫色的「回声」沿着轨迹追上来，撞到就断线。
   —— 回合制走格 + 回溯追猎，与恐龙跳 / 冲浪完全不同。
   =========================================================== */

(function () {
  'use strict';

  /* ---------------- 常量 ---------------- */
  var N = 9;                       // 9×9 棋盘
  var DELAYS = [10, 8, 7, 6, 5];   // 每道回声的延迟（步）
  var ECHO_EVERY = 3;              // 每吃 3 个光核多一道回声
  var PULSE_EVERY = 5;             // 每吃 5 个光核补 1 次脉冲
  var PULSE_START = 2;
  var PULSE_MAX = 3;
  var KEY_BEST = 'echo-best';
  var KEY_PAD = 'echo-pad';
  var KEY_SOUND = 'echo-sound';
  var MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

  /* ---------------- DOM ---------------- */
  function $(id) { return document.getElementById(id); }

  var canvas = $('board');
  var ctx = canvas.getContext('2d');
  var stage = $('stage');
  var overlay = $('overlay');
  var panelK = $('panelK');
  var panelTitle = $('panelTitle');
  var panelDesc = $('panelDesc');
  var panelList = $('panelList');
  var panelStats = $('panelStats');
  var panelBtn = $('panelBtn');
  var panelHint = $('panelHint');
  var hintEl = $('hint');
  var hudScore = $('hudScore');
  var hudBest = $('hudBest');
  var hudEcho = $('hudEcho');
  var hudPulse = $('hudPulse');
  var hudPulseNum = $('hudPulseNum');
  var btnSound = $('btnSound');
  var btnHelp = $('btnHelp');
  var padEl = $('pad');
  var padPulse = $('padPulse');

  /* ---------------- 状态 ---------------- */
  var G = {
    mode: 'ready',                 // ready | playing | paused | over | help
    helpFrom: 'ready',
    player: { x: 4, y: 4, fx: 4, fy: 4 },
    history: [{ x: 4, y: 4 }],
    step: 0,
    total: 0,
    echoes: [],
    orb: { x: 4, y: 2, fx: 4, fy: 2, born: 0 },
    score: 0,
    orbs: 0,
    pulses: PULSE_START,
    particles: [],
    ripples: [],
    floaters: [],
    shake: 0,
    flash: 0,
    hover: null,
    overReason: '',
    newRecord: false
  };

  var W = 0, C = 0, dpr = 1, bgGrad = null;
  var clock = 0;
  var lastFrame = 0;
  var soundOn = true;
  var padMode = 'auto';
  var hintTimer = 0;
  var hintLock = 0;

  /* ---------------- 小工具 ---------------- */
  function store(k, v) {
    try {
      if (v === null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    } catch (e) {}
  }

  function load(k, d) {
    try {
      var v = localStorage.getItem(k);
      return v === null ? d : v;
    } catch (e) { return d; }
  }

  function isTouch() {
    return (window.matchMedia && window.matchMedia('(hover: none), (pointer: coarse)').matches) ||
      (navigator.maxTouchPoints || 0) > 0;
  }

  /* ---------------- 音效（WebAudio 合成，无外部音频文件） ---------------- */
  var actx = null;

  function audio() {
    if (!soundOn) return null;
    if (!actx) {
      var Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      try { actx = new Ctor(); } catch (e) { return null; }
    }
    if (actx.state === 'suspended') { try { actx.resume(); } catch (e) {} }
    return actx;
  }

  function tone(freq, dur, type, vol, to, delay) {
    var ac = audio();
    if (!ac) return;
    try {
      var t0 = ac.currentTime + (delay || 0);
      var o = ac.createOscillator();
      var g = ac.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      if (to) o.frequency.exponentialRampToValueAtTime(Math.max(30, to), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.04, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(ac.destination);
      o.start(t0); o.stop(t0 + dur + 0.03);
    } catch (e) {}
  }

  var SFX = {
    step: function () { tone(300, 0.04, 'triangle', 0.012, 240); },
    orb: function () { tone(760, 0.09, 'sine', 0.06, 1140); tone(1140, 0.12, 'sine', 0.04, 1450, 0.06); },
    pulse: function () { tone(120, 0.42, 'sawtooth', 0.05, 48); tone(440, 0.18, 'triangle', 0.022, 90, 0.02); },
    bump: function () { tone(110, 0.06, 'square', 0.025, 80); },
    die: function () { tone(300, 0.16, 'square', 0.05, 170); tone(170, 0.5, 'triangle', 0.06, 55, 0.1); },
    echo: function () { tone(520, 0.28, 'triangle', 0.035, 300); },
    ui: function () { tone(520, 0.06, 'sine', 0.03, 660); }
  };

  /* ---------------- 尺寸 ---------------- */
  function layout() {
    var play = stage.parentElement;
    var playW = play.clientWidth || 320;
    var vh = window.innerHeight;

    var barH = document.querySelector('.bar').offsetHeight;
    var hudH = document.querySelector('.hud').offsetHeight;
    var padH = (getComputedStyle(padEl).display === 'none') ? 0 : padEl.offsetHeight;
    var hintH = hintEl.offsetHeight;
    var sideH = window.innerWidth <= 900 ? (document.querySelector('.side').offsetHeight + 14) : 0;
    var footH = document.querySelector('.foot').offsetHeight;
    var gaps = window.innerWidth <= 900 ? 46 + (padH ? 12 : 0) : 80;

    var maxH = vh - barH - hudH - padH - hintH - sideH - footH - gaps;
    var size = Math.min(playW, 560, Math.max(220, maxH));

    if (window.innerWidth <= 900) size = Math.min(playW, Math.max(210, maxH));

    size = Math.round(size);
    document.documentElement.style.setProperty('--board', size + 'px');
    resizeCanvas(size);
  }

  function resizeCanvas(size) {
    size = Math.max(200, Math.round(size));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    W = size;
    C = size / N;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    bgGrad = ctx.createRadialGradient(W * 0.5, W * 0.36, 0, W * 0.5, W * 0.5, W * 0.78);
    bgGrad.addColorStop(0, 'rgba(79, 230, 255, 0.07)');
    bgGrad.addColorStop(0.55, 'rgba(169, 139, 255, 0.03)');
    bgGrad.addColorStop(1, 'rgba(5, 8, 13, 0)');
  }

  /* ---------------- 流程 ---------------- */
  function reset() {
    G.player = { x: 4, y: 4, fx: 4, fy: 4 };
    G.history = [{ x: 4, y: 4 }];
    G.step = 0;
    G.total = 0;
    G.echoes = [{ delay: DELAYS[0], x: 4, y: 4, fx: 4, fy: 4, alive: false, alpha: 0 }];
    G.score = 0;
    G.orbs = 0;
    G.pulses = PULSE_START;
    G.particles.length = 0;
    G.ripples.length = 0;
    G.floaters.length = 0;
    G.shake = 0;
    G.flash = 0;
    G.hover = null;
    G.overReason = '';
    G.newRecord = false;
    spawnOrb(true);
    updateHud();
  }

  function start() {
    reset();
    G.mode = 'playing';
    hideOverlay();
    audio();
    SFX.ui();
    setHint('方向键 / WASD 移动 ·吃掉金色光核', 1600);
    if (panelBtn.blur) panelBtn.blur();
  }

  function pause() {
    if (G.mode !== 'playing') return;
    G.mode = 'paused';
    showPanel('paused');
    SFX.ui();
  }

  function resume() {
    if (G.mode !== 'paused') return;
    G.mode = 'playing';
    hideOverlay();
  }

  function die(reason) {
    if (G.mode !== 'playing') return;
    G.mode = 'over';
    G.overReason = reason || 'echo';
    G.shake = 16;
    G.flash = 1;
    SFX.die();
    burst(G.player.x, G.player.y, '255, 107, 127', 26);
    G.newRecord = G.score > G.best;
    if (G.newRecord) {
      G.best = G.score;
      store(KEY_BEST, String(G.best));
    }
    updateHud();
    showPanel('over');
  }

  /* ---------------- 回声与光核 ---------------- */
  function syncEchoes() {
    for (var i = 0; i < G.echoes.length; i++) {
      var e = G.echoes[i];
      var idx = G.step - e.delay;
      if (idx >= 0 && idx < G.history.length) {
        var h = G.history[idx];
        e.x = h.x;
        e.y = h.y;
        e.alive = true;
      } else {
        e.alive = false;
      }
    }

    // 若回声正好压住光核，把光核挪到别处，避免必死局面
    if (G.orb && echoAt(G.orb.x, G.orb.y)) spawnOrb(false);
  }

  function echoAt(x, y) {
    for (var i = 0; i < G.echoes.length; i++) {
      var e = G.echoes[i];
      if (e.alive && e.x === x && e.y === y) return true;
    }
    return false;
  }

  function spawnOrb(first) {
    var cells = [];
    for (var y = 0; y < N; y++) {
      for (var x = 0; x < N; x++) {
        if (x === G.player.x && y === G.player.y) continue;
        if (echoAt(x, y)) continue;
        cells.push({ x: x, y: y });
      }
    }
    if (!cells.length) return;

    var far = [];
    for (var i = 0; i < cells.length; i++) {
      var d = Math.abs(cells[i].x - G.player.x) + Math.abs(cells[i].y - G.player.y);
      if (d >= 2) far.push(cells[i]);
    }
    var pool = far.length ? far : cells;
    var pick = pool[Math.floor(Math.random() * pool.length)];
    G.orb = { x: pick.x, y: pick.y, fx: pick.x, fy: pick.y, born: clock };
  }

  function addEcho() {
    if (G.echoes.length >= DELAYS.length) return;
    var delay = DELAYS[G.echoes.length];
    var guard = 0;
    while (guard < 8) {
      var idx = G.step - delay;
      var h = idx >= 0 ? G.history[idx] : null;
      if (!h) break;
      if (h.x === G.player.x && h.y === G.player.y) { delay++; guard++; continue; }
      break;
    }
    var at = G.step - delay;
    var pos = at >= 0 ? G.history[at] : { x: G.player.x, y: G.player.y };
    G.echoes.push({
      delay: delay,
      x: pos.x, y: pos.y,
      fx: pos.x, fy: pos.y,
      alive: at >= 0,
      alpha: 0
    });
    SFX.echo();
    G.ripples.push({ x: G.player.x, y: G.player.y, r: 0.2, life: 1, max: 1, color: '169, 139, 255', speed: 9 });
    setHint('回声 +1 ·它记住了你更早的路', 1800);
  }

  function collect() {
    G.score += 100;
    G.orbs++;
    G.shake = Math.max(G.shake, 4);
    SFX.orb();
    burst(G.orb.x, G.orb.y, '255, 207, 107', 20);
    G.ripples.push({ x: G.orb.x, y: G.orb.y, r: 0.2, life: 1, max: 1, color: '255, 207, 107', speed: 8 });
    G.floaters.push({ x: G.orb.x, y: G.orb.y, text: '+100', life: 1, max: 1 });

    if (G.orbs % PULSE_EVERY === 0 && G.pulses < PULSE_MAX) {
      G.pulses++;
      setHint('回响脉冲 +1', 1200);
    }
    if (G.orbs % ECHO_EVERY === 0) {
      addEcho();
    }
    spawnOrb(false);
    updateHud();
  }

  function canMove() {
    var dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];
    for (var i = 0; i < 4; i++) {
      var x = G.player.x + dirs[i][0];
      var y = G.player.y + dirs[i][1];
      if (x < 0 || y < 0 || x >= N || y >= N) continue;
      if (!echoAt(x, y)) return true;
    }
    return false;
  }

  /* ---------------- 输入 ---------------- */
  function move(dx, dy) {
    if (G.mode === 'ready') start();
    if (G.mode !== 'playing') return;

    var nx = G.player.x + dx;
    var ny = G.player.y + dy;

    if (nx < 0 || ny < 0 || nx >= N || ny >= N) {
      G.shake = Math.max(G.shake, 3);
      SFX.bump();
      setHint('那边是断线的边界', 900, 'alert');
      return;
    }

    // 不能踩进回声所在的格
    if (echoAt(nx, ny)) {
      G.player.x = nx;
      G.player.y = ny;
      die('echo');
      return;
    }

    G.player.x = nx;
    G.player.y = ny;
    G.step++;
    G.total++;
    G.history.push({ x: nx, y: ny });
    syncEchoes();

    // 回声追到了你身上
    if (echoAt(nx, ny)) {
      die('echo');
      return;
    }

    if (nx === G.orb.x && ny === G.orb.y) {
      collect();
    } else {
      SFX.step();
    }

    if (!canMove()) {
      if (G.pulses > 0) {
        setHint('四面都被围住 ·按「脉冲」抹掉过去', 2400, 'danger');
      } else {
        die('trap');
      }
    } else {
      updateHud();
    }
  }

  function moveDir(name) {
    var map = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    var d = map[name];
    if (d) move(d[0], d[1]);
  }

  function usePulse() {
    if (G.mode === 'ready') { start(); return; }
    if (G.mode !== 'playing') return;

    if (G.pulses <= 0) {
      SFX.bump();
      setHint('脉冲已用完 ·再吃光核补充', 1400, 'danger');
      return;
    }

    G.pulses--;
    G.history = [{ x: G.player.x, y: G.player.y }];
    G.step = 0;

    for (var i = 0; i < G.echoes.length; i++) {
      G.echoes[i].alive = false;
    }

    G.ripples.push({ x: G.player.x, y: G.player.y, r: 0.3, life: 1.4, max: 1.4, color: '169, 139, 255', speed: 12 });
    G.ripples.push({ x: G.player.x, y: G.player.y, r: 0.1, life: 1.1, max: 1.1, color: '79, 230, 255', speed: 16 });
    G.shake = Math.max(G.shake, 7);
    SFX.pulse();
    burst(G.player.x, G.player.y, '169, 139, 255', 26);
    setHint('过去被抹掉了 ·回声会晚几步再出现', 2200);
    updateHud();
  }

  /* ---------------- 面板 ---------------- */
  var panelMode = 'ready';

  function statBlock(a, av, b, bv, c, cv) {
    return '<div><span>' + a + '</span><b>' + av + '</b></div>' +
      '<div><span>' + b + '</span><b>' + bv + '</b></div>' +
      '<div><span>' + c + '</span><b>' + cv + '</b></div>';
  }

  function showPanel(kind) {
    panelMode = kind;
    overlay.classList.add('is-on');

    if (kind === 'ready') {
      panelK.textContent = 'OFFLINE ECHO';
      panelTitle.textContent = '断线回响';
      panelDesc.textContent = '断网之后，你的影子还在走。';
      panelList.hidden = false;
      panelList.innerHTML =
        '<li>方向键 / WASD 走一格，吃掉金色光核</li>' +
        '<li>紫色「回声」会重演你几秒前的路线</li>' +
        '<li>空格释放脉冲，把过去的轨迹抹掉</li>';
      panelStats.hidden = true;
      panelBtn.textContent = '开始游戏';
      panelHint.textContent = isTouch() ? '下方方向键可操作，也可在棋盘上滑动' : '也可以直接点棋盘上相邻的格子';
    } else if (kind === 'paused') {
      panelK.textContent = 'PAUSED';
      panelTitle.textContent = '暂停';
      panelDesc.textContent = '回声停在原地，等你回来。';
      panelList.hidden = true;
      panelStats.hidden = false;
      panelStats.innerHTML = statBlock('本局得分', G.score, '最高分', G.best, '光核', G.orbs);
      panelBtn.textContent = '继续游戏';
      panelHint.textContent = '按 P / Esc 也可以继续';
    } else if (kind === 'over') {
      panelK.textContent = 'SIGNAL LOST';
      panelTitle.textContent = G.overReason === 'trap' ? '被过去围住' : '断线';
      panelDesc.textContent = G.overReason === 'trap'
        ? '四个方向都被自己的回声堵死了。'
        : '你撞上了几秒前的自己。';
      panelList.hidden = true;
      panelStats.hidden = false;
      panelStats.innerHTML = statBlock('本局得分', G.score, '最高分', G.best, '光核', G.orbs) +
        (G.newRecord ? '<div class="is-new">NEW RECORD</div>' : '');
      panelBtn.textContent = '再来一局';
      panelHint.textContent = '按 R 或空格直接重开';
    } else if (kind === 'help') {
      panelK.textContent = 'HOW TO PLAY';
      panelTitle.textContent = '怎么玩';
      panelDesc.textContent = '这是一个用「过去」追你的走格游戏。';
      panelList.hidden = false;
      panelList.innerHTML =
        '<li>每走一格都会留下轨迹；紫色回声按延迟沿轨迹重演。</li>' +
        '<li>不能走进回声所在的格子，被追上也会断线。</li>' +
        '<li>金色光核 +100 分；每 3 个多一道回声，每 5 个补一次脉冲。</li>' +
        '<li>脉冲会清空轨迹、让所有回声退回暗处，但次数有限。</li>' +
        '<li>键盘：方向键 / WASD 移动，空格脉冲，P 暂停，R 重开。</li>' +
        '<li>触屏：下方方向键，或直接在棋盘上点 / 滑动。</li>';
      panelStats.hidden = true;
      panelBtn.textContent = '回到游戏';
      panelHint.textContent = '按 H 或 ? 也可以打开这个说明';
    }
  }

  function hideOverlay() {
    overlay.classList.remove('is-on');
  }

  function openHelp() {
    if (G.mode === 'help') return;
    G.helpFrom = G.mode;
    if (G.mode === 'playing') G.mode = 'paused';
    G.mode = 'help';
    showPanel('help');
    SFX.ui();
  }

  function closeHelp() {
    if (G.mode !== 'help') return;
    if (G.helpFrom === 'playing') {
      G.mode = 'playing';
      hideOverlay();
    } else if (G.helpFrom === 'paused') {
      G.mode = 'paused';
      showPanel('paused');
    } else if (G.helpFrom === 'over') {
      G.mode = 'over';
      showPanel('over');
    } else {
      G.mode = 'ready';
      showPanel('ready');
    }
  }

  function panelAction() {
    if (panelMode === 'ready' || panelMode === 'over') {
      start();
    } else if (panelMode === 'paused') {
      resume();
      SFX.ui();
    } else if (panelMode === 'help') {
      closeHelp();
      SFX.ui();
    }
  }

  /* ---------------- HUD / 提示 ---------------- */
  function updateHud() {
    hudScore.textContent = String(G.score);
    hudBest.textContent = String(Math.max(G.best || 0, G.score));
    hudEcho.textContent = String(G.echoes.length);
    hudPulseNum.textContent = String(G.pulses);
    hudPulse.classList.toggle('is-empty', G.pulses <= 0);
  }

  function setHint(text, ms, kind) {
    hintEl.textContent = text;
    hintEl.className = 'hint mono' + (kind ? ' is-' + kind : '');
    hintLock = ms ? performance.now() + ms : 0;
    if (hintTimer) clearTimeout(hintTimer);
    if (ms) {
      hintTimer = setTimeout(function () {
        hintLock = 0;
        refreshHint();
      }, ms);
    }
  }

  function refreshHint() {
    if (performance.now() < hintLock) return;
    if (G.mode !== 'playing') return;

    var text;
    var cls = 'hint mono';
    if (!canMove()) {
      text = '没有路了 ·按脉冲（空格）脱身';
      cls = 'hint mono is-danger';
    } else {
      text = '第 ' + G.total + ' 步 ·回声 ' + G.echoes.length + ' 道 ·脉冲剩 ' + G.pulses;
    }
    if (hintEl.textContent !== text) hintEl.textContent = text;
    if (hintEl.className !== cls) hintEl.className = cls;
  }

  /* ---------------- 粒子 ---------------- */
  function burst(gx, gy, rgb, count) {
    var n = count || 16;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = 0.6 + Math.random() * 2.4;
      G.particles.push({
        x: gx + 0.5,
        y: gy + 0.5,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0.45 + Math.random() * 0.45,
        max: 0.9,
        rgb: rgb,
        size: 0.05 + Math.random() * 0.07
      });
    }
  }

  /* ---------------- 主循环 ---------------- */
  function loop(now) {
    requestAnimationFrame(loop);
    if (!lastFrame) lastFrame = now;
    var dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    clock = now / 1000;

    update(dt);
    draw();
  }

  function update(dt) {
    var k = 1 - Math.exp(-16 * dt);
    var i;

    G.player.fx += (G.player.x - G.player.fx) * k;
    G.player.fy += (G.player.y - G.player.fy) * k;

    for (i = 0; i < G.echoes.length; i++) {
      var e = G.echoes[i];
      e.fx += (e.x - e.fx) * k;
      e.fy += (e.y - e.fy) * k;
      var target = e.alive ? 1 : 0;
      e.alpha += (target - e.alpha) * Math.min(1, dt * 9);
    }

    var o = G.orb;
    o.fx += (o.x - o.fx) * Math.min(1, dt * 12);
    o.fy += (o.y - o.fy) * Math.min(1, dt * 12);

    for (i = G.particles.length - 1; i >= 0; i--) {
      var p = G.particles[i];
      p.life -= dt;
      if (p.life <= 0) { G.particles.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.05, dt);
      p.vy *= Math.pow(0.05, dt);
    }

    for (i = G.ripples.length - 1; i >= 0; i--) {
      var r = G.ripples[i];
      r.life -= dt;
      if (r.life <= 0) { G.ripples.splice(i, 1); continue; }
      r.r += dt * r.speed;
    }

    for (i = G.floaters.length - 1; i >= 0; i--) {
      var f = G.floaters[i];
      f.life -= dt * 1.4;
      if (f.life <= 0) G.floaters.splice(i, 1);
    }

    G.shake *= Math.pow(0.002, dt);
    G.flash *= Math.pow(0.02, dt);

    if (G.mode === 'playing') refreshHint();
  }

  /* ---------------- 绘制 ---------------- */
  function draw() {
    if (!W) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, W);

    ctx.save();
    if (G.shake > 0.3) {
      ctx.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake);
    }

    ctx.fillStyle = '#060a11';
    ctx.fillRect(-24, -24, W + 48, W + 48);
    if (bgGrad) {
      ctx.fillStyle = bgGrad;
      ctx.fillRect(-24, -24, W + 48, W + 48);
    }

    drawGrid();
    drawTrail();
    drawOrb();
    drawEchoes();
    drawPlayer();
    drawHover();
    drawParticles();
    drawRipples();
    drawFloaters();

    ctx.restore();

    if (G.flash > 0.01) {
      ctx.fillStyle = 'rgba(255, 80, 105, ' + (G.flash * 0.3).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, W);
    }
  }

  function rr(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawGrid() {
    ctx.save();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(120, 180, 210, 0.085)';
    ctx.beginPath();
    for (var i = 1; i < N; i++) {
      var p = Math.round(i * C) + 0.5;
      ctx.moveTo(p, 0);
      ctx.lineTo(p, W);
      ctx.moveTo(0, p);
      ctx.lineTo(W, p);
    }
    ctx.stroke();

    ctx.fillStyle = 'rgba(120, 180, 210, 0.13)';
    for (var y = 0; y < N; y++) {
      for (var x = 0; x < N; x++) {
        ctx.fillRect((x + 0.5) * C - 0.75, (y + 0.5) * C - 0.75, 1.5, 1.5);
      }
    }

    ctx.strokeStyle = 'rgba(79, 230, 255, 0.16)';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, W - 1, W - 1);

    ctx.strokeStyle = 'rgba(79, 230, 255, 0.7)';
    ctx.lineWidth = 2;
    var L = Math.min(C * 0.55, 26);
    ctx.beginPath();
    ctx.moveTo(0, L); ctx.lineTo(0, 0); ctx.lineTo(L, 0);
    ctx.moveTo(W - L, 0); ctx.lineTo(W, 0); ctx.lineTo(W, L);
    ctx.moveTo(W, W - L); ctx.lineTo(W, W); ctx.lineTo(W - L, W);
    ctx.moveTo(L, W); ctx.lineTo(0, W); ctx.lineTo(0, W - L);
    ctx.stroke();
    ctx.restore();
  }

  function drawTrail() {
    var len = G.history.length;
    var n = Math.min(len - 1, 14);
    for (var i = 1; i <= n; i++) {
      var p = G.history[len - 1 - i];
      var a = (1 - i / (n + 1)) * 0.22;
      ctx.fillStyle = 'rgba(79, 230, 255, ' + a.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc((p.x + 0.5) * C, (p.y + 0.5) * C, C * 0.075, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawOrb() {
    var x = (G.orb.fx + 0.5) * C;
    var y = (G.orb.fy + 0.5) * C;
    var pulse = 0.5 + 0.5 * Math.sin(clock * 3.4);

    ctx.save();
    var halo = ctx.createRadialGradient(x, y, 0, x, y, C * 0.55);
    halo.addColorStop(0, 'rgba(255, 207, 107, 0.42)');
    halo.addColorStop(0.5, 'rgba(255, 180, 80, 0.10)');
    halo.addColorStop(1, 'rgba(255, 180, 80, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y, C * 0.55, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 207, 107, ' + (0.26 + 0.30 * pulse).toFixed(3) + ')';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x, y, C * (0.26 + 0.05 * pulse), 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 224, 160, ' + (0.30 + 0.25 * pulse).toFixed(3) + ')';
    ctx.lineWidth = 1;
    var L = C * 0.38;
    ctx.beginPath();
    ctx.moveTo(x - L, y); ctx.lineTo(x - L * 0.45, y);
    ctx.moveTo(x + L * 0.45, y); ctx.lineTo(x + L, y);
    ctx.moveTo(x, y - L); ctx.lineTo(x, y - L * 0.45);
    ctx.moveTo(x, y + L * 0.45); ctx.lineTo(x, y + L);
    ctx.stroke();

    ctx.fillStyle = '#ffe7ae';
    ctx.shadowColor = 'rgba(255, 207, 107, 0.9)';
    ctx.shadowBlur = C * 0.55;
    ctx.beginPath();
    ctx.arc(x, y, C * 0.105, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawEchoes() {
    for (var i = 0; i < G.echoes.length; i++) {
      var e = G.echoes[i];
      var a = e.alpha;
      if (a < 0.02) continue;

      var x = (e.fx + 0.5) * C;
      var y = (e.fy + 0.5) * C;
      var s = C * 0.62;

      ctx.save();
      ctx.globalAlpha = a;
      ctx.shadowColor = 'rgba(169, 139, 255, 0.8)';
      ctx.shadowBlur = C * 0.55;
      ctx.fillStyle = 'rgba(105, 72, 190, 0.20)';
      rr(x - s / 2, y - s / 2, s, s, C * 0.16);
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(196, 170, 255, 0.9)';
      ctx.stroke();
      ctx.restore();

      // 内部斜纹
      ctx.save();
      ctx.globalAlpha = a * 0.55;
      rr(x - s / 2, y - s / 2, s, s, C * 0.16);
      ctx.clip();
      ctx.strokeStyle = 'rgba(190, 160, 255, 0.5)';
      ctx.lineWidth = 1;
      var step = Math.max(6, C * 0.14);
      for (var k = -s; k < s * 2; k += step) {
        ctx.beginPath();
        ctx.moveTo(x - s / 2 + k, y - s / 2);
        ctx.lineTo(x - s / 2 + k - s, y + s / 2);
        ctx.stroke();
      }
      ctx.restore();

      // 延迟数字
      ctx.save();
      ctx.globalAlpha = Math.min(1, a * 0.9);
      ctx.fillStyle = 'rgba(215, 200, 255, 0.8)';
      ctx.font = '600 ' + Math.round(C * 0.2) + 'px ' + MONO;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('-' + e.delay, x, y + 1);
      ctx.restore();
    }
  }

  function drawPlayer() {
    var p = G.player;
    var x = (p.fx + 0.5) * C;
    var y = (p.fy + 0.5) * C;
    var s = C * 0.55;
    var pulse = 0.5 + 0.5 * Math.sin(clock * 4);

    ctx.save();
    var halo = ctx.createRadialGradient(x, y, 0, x, y, C * 0.7);
    halo.addColorStop(0, 'rgba(79, 230, 255, ' + (0.20 + 0.08 * pulse).toFixed(3) + ')');
    halo.addColorStop(0.55, 'rgba(79, 230, 255, 0.06)');
    halo.addColorStop(1, 'rgba(79, 230, 255, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y, C * 0.7, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowColor = 'rgba(79, 230, 255, 0.95)';
    ctx.shadowBlur = C * (0.45 + 0.18 * pulse);
    var g = ctx.createLinearGradient(x - s / 2, y - s / 2, x + s / 2, y + s / 2);
    g.addColorStop(0, '#eaffff');
    g.addColorStop(0.5, '#7df3ff');
    g.addColorStop(1, '#2bb6d8');
    ctx.fillStyle = g;
    rr(x - s / 2, y - s / 2, s, s, C * 0.15);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.fillStyle = 'rgba(4, 20, 26, 0.9)';
    rr(x - s * 0.19, y - s * 0.19, s * 0.38, s * 0.38, C * 0.06);
    ctx.fill();
    ctx.restore();

    // 旋转的四段弧
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(clock * 0.8);
    ctx.strokeStyle = 'rgba(79, 230, 255, 0.45)';
    ctx.lineWidth = 1;
    for (var i = 0; i < 4; i++) {
      var a0 = i * Math.PI / 2 + 0.35;
      ctx.beginPath();
      ctx.arc(0, 0, C * 0.42, a0, a0 + 0.42);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawHover() {
    if (!G.hover || G.mode !== 'playing') return;
    var hx = G.hover.x;
    var hy = G.hover.y;
    var d = Math.abs(hx - G.player.x) + Math.abs(hy - G.player.y);
    if (d !== 1 || echoAt(hx, hy)) return;

    var x = hx * C;
    var y = hy * C;
    ctx.save();
    ctx.fillStyle = 'rgba(79, 230, 255, 0.06)';
    ctx.fillRect(x, y, C, C);
    ctx.strokeStyle = 'rgba(79, 230, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(x + 1.5, y + 1.5, C - 3, C - 3);
    ctx.setLineDash([]);
    ctx.restore();
  }

  function drawParticles() {
    for (var i = 0; i < G.particles.length; i++) {
      var p = G.particles[i];
      var a = Math.max(0, p.life / p.max);
      ctx.fillStyle = 'rgba(' + p.rgb + ', ' + a.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(p.x * C, p.y * C, p.size * C, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawRipples() {
    for (var i = 0; i < G.ripples.length; i++) {
      var r = G.ripples[i];
      var a = Math.max(0, r.life / r.max);
      ctx.strokeStyle = 'rgba(' + r.color + ', ' + (a * 0.55).toFixed(3) + ')';
      ctx.lineWidth = 2 * a + 0.5;
      ctx.beginPath();
      ctx.arc((r.x + 0.5) * C, (r.y + 0.5) * C, r.r * C, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawFloaters() {
    for (var i = 0; i < G.floaters.length; i++) {
      var f = G.floaters[i];
      var a = Math.max(0, f.life / f.max);
      var x = (f.x + 0.5) * C;
      var y = (f.y + 0.5) * C - (1 - f.life) * C * 1.4;
      ctx.fillStyle = 'rgba(255, 235, 180, ' + a.toFixed(3) + ')';
      ctx.font = '700 ' + Math.round(C * 0.26) + 'px ' + MONO;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(f.text, x, y);
    }
  }

  /* ---------------- 事件 ---------------- */
  var lastKey = 0;
  var resizeTimer = 0;

  function cellAt(ev) {
    var r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    var x = Math.floor((ev.clientX - r.left) / r.width * N);
    var y = Math.floor((ev.clientY - r.top) / r.height * N);
    if (x < 0 || y < 0 || x >= N || y >= N) return null;
    return { x: x, y: y };
  }

  function onKey(e) {
    var k = e.key;
    var tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    var isSpace = (k === ' ' || k === 'Spacebar');
    if (isSpace || k === 'ArrowUp' || k === 'ArrowDown' || k === 'ArrowLeft' || k === 'ArrowRight') {
      e.preventDefault();
    }

    if (k === 'r' || k === 'R') { start(); return; }

    if (k === 'p' || k === 'P' || k === 'Escape') {
      if (G.mode === 'playing') pause();
      else if (G.mode === 'paused') resume();
      else if (G.mode === 'help') closeHelp();
      return;
    }

    if (k === 'h' || k === 'H' || k === '?') {
      if (G.mode === 'help') closeHelp();
      else openHelp();
      return;
    }

    if (k === 'v' || k === 'V') { togglePad(); return; }

    if (G.mode === 'help' || G.mode === 'paused') return;

    var dir = null;
    if (k === 'ArrowUp' || k === 'w' || k === 'W') dir = 'up';
    else if (k === 'ArrowDown' || k === 's' || k === 'S') dir = 'down';
    else if (k === 'ArrowLeft' || k === 'a' || k === 'A') dir = 'left';
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') dir = 'right';

    if (dir) {
      var now = performance.now();
      if (now - lastKey < 90) return;
      lastKey = now;
      moveDir(dir);
      return;
    }

    if (isSpace) {
      if (G.mode === 'ready' || G.mode === 'over') start();
      else if (G.mode === 'playing') usePulse();
    }
  }

  function toggleSound() {
    soundOn = !soundOn;
    store(KEY_SOUND, soundOn ? '1' : '0');
    btnSound.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
    if (soundOn) { audio(); SFX.ui(); }
  }

  function togglePad() {
    padMode = padMode === 'auto' ? 'on' : (padMode === 'on' ? 'off' : 'auto');
    store(KEY_PAD, padMode);
    applyPad();
    var label = padMode === 'auto'
      ? (isTouch() ? '自动 · 显示' : '自动 · 隐藏')
      : (padMode === 'on' ? '始终显示' : '隐藏');
    setHint('虚拟方向键：' + label, 1500);
  }

  function applyPad() {
    // 只在窄屏 + 触屏时自动显示虚拟键；宽屏桌面即使支持触摸也交给键盘鼠标
    var touchLike = isTouch() && window.innerWidth <= 1024;
    var show = padMode === 'on' || (padMode === 'auto' && touchLike);
    document.body.classList.toggle('pad-on', show);
    layout();
  }

  function bindUI() {
    panelBtn.addEventListener('click', panelAction);
    btnHelp.addEventListener('click', function () {
      if (G.mode === 'help') closeHelp();
      else openHelp();
    });
    btnSound.addEventListener('click', toggleSound);
    hudPulse.addEventListener('click', usePulse);
    padPulse.addEventListener('click', function (e) {
      e.preventDefault();
      usePulse();
    });

    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(applyPad, 120);
    });
    window.addEventListener('orientationchange', function () {
      setTimeout(applyPad, 200);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && G.mode === 'playing') pause();
    });
  }

  function bindPad() {
    var btns = padEl.querySelectorAll('[data-dir]');
    for (var i = 0; i < btns.length; i++) {
      (function (btn) {
        btn.addEventListener('pointerdown', function (e) {
          if (e.cancelable) e.preventDefault();
          var d = btn.getAttribute('data-dir');
          if (d) moveDir(d);
          btn.classList.add('is-hit');
          setTimeout(function () { btn.classList.remove('is-hit'); }, 110);
        }, { passive: false });
      })(btns[i]);
    }
  }

  function bindBoard() {
    var down = null;

    canvas.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'touch') G.hover = cellAt(e);
      down = { x: e.clientX, y: e.clientY };
      if (canvas.setPointerCapture) {
        try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      }
    });

    canvas.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'touch') G.hover = cellAt(e);
    });

    canvas.addEventListener('pointerleave', function () { G.hover = null; });

    canvas.addEventListener('pointerup', function (e) {
      if (!down) return;
      var dx = e.clientX - down.x;
      var dy = e.clientY - down.y;
      down = null;
      if (G.mode !== 'playing') return;

      if (Math.sqrt(dx * dx + dy * dy) > 26) {
        if (Math.abs(dx) > Math.abs(dy)) moveDir(dx > 0 ? 'right' : 'left');
        else moveDir(dy > 0 ? 'down' : 'up');
        return;
      }

      var c = cellAt(e);
      if (!c) return;
      var mx = c.x - G.player.x;
      var my = c.y - G.player.y;
      if (Math.abs(mx) + Math.abs(my) === 1) move(mx, my);
      else if (mx !== 0 || my !== 0) setHint('只能走到相邻的格子', 1100, 'alert');
    });

    canvas.addEventListener('pointercancel', function () { down = null; });
  }

  /* ---------------- 启动 ---------------- */
  function init() {
    G.best = parseInt(load(KEY_BEST, '0'), 10) || 0;
    soundOn = load(KEY_SOUND, '1') !== '0';
    padMode = load(KEY_PAD, 'auto');
    if (padMode !== 'on' && padMode !== 'off') padMode = 'auto';
    btnSound.setAttribute('aria-pressed', soundOn ? 'true' : 'false');

    bindUI();
    bindPad();
    bindBoard();

    reset();
    showPanel('ready');
    updateHud();

    applyPad();
    layout();
    setTimeout(layout, 80);

    requestAnimationFrame(loop);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();