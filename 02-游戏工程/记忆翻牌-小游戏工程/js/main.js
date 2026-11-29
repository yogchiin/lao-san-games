// js/main.js —— 记忆翻牌 微信小游戏主逻辑
// 纯 canvas 渲染 + wx.onTouchStart，没有任何 DOM 操作。
// 玩法（与 H5 原版一致）：选难度 → 开局短暂预览全部牌面 → 盖牌开始 →
//   点两张翻牌，配对成功留下面朝上、失败翻回去；计时、步数实时显示；
//   每局 3 次提示（短暂亮出未配对的一对）；通关按用时和步数评 1–3 星。
// 布局（750 逻辑宽，竖屏，从上到下）：标题 → 数据条（用时/步数/已配对）
//   → 难度切换 → 牌阵 → 工具行（重新开始/提示/音效）→ 最佳成绩。
// 版权：名称、文案、牌面、配色、音效全部原创，不含任何他人素材。

var Cards = require('./cards.js');
var Levels = require('./levels.js');
var AudioFX = require('./audio.js');

var LW = 750; // 逻辑宽度（按 750×1334 竖屏布局）
var SAVE_KEY = 'ji_yi_fan_pai_save_v1';

// ---------- 流量主广告位（预留接入点，见 README“广告变现”一节） ----------
// 开通流量主后，把后台创建的广告位 ID 填进下面两个空字符串，再按
// showRewardedAdForHint / showInterstitialOnWin 里的 TODO 接入即可。
// 在填入真实 ID 之前，这两个函数直接放行，游戏玩法不受任何影响。
var AD_SLOTS = {
  rewardedHint: '',    // 激励视频广告位 ID：提示次数用完后，看广告得 1 次提示
  interstitialWin: ''  // 插屏广告位 ID：通关结算时展示
};

function showRewardedAdForHint(onDone) {
  // 接入点 1：提示用完后的激励视频（由 useHint 在 hintsLeft 为 0 时调用）。
  // TODO：填入 AD_SLOTS.rewardedHint 后，用 wx.createRewardedVideoAd 创建
  // 激励视频实例，onClose 里判断 isEnded 为 true 再调用 onDone() 补 1 次提示。
  if (typeof onDone === 'function') onDone();
}

function showInterstitialOnWin() {
  // 接入点 2：通关结算时的插屏广告（由 onWin 在结算面板弹出前调用）。
  // TODO：填入 AD_SLOTS.interstitialWin 后，用 wx.createInterstitialAd 创建
  // 插屏实例并调用 show()；展示失败时静默跳过，不影响结算面板。
}

function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function shuffle(arr) {
  for (var i = arr.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  return arr;
}
function fmtTime(s) {
  var m = Math.floor(s / 60);
  var r = s % 60;
  return m + ':' + (r < 10 ? '0' : '') + r;
}
// 圆角矩形路径（小游戏 canvas 不保证有 ctx.roundRect，自己画）
function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function Game() {
  var sys = wx.getSystemInfoSync();
  this.sys = sys;
  this.canvas = wx.createCanvas();
  this.canvas.width = sys.windowWidth * sys.pixelRatio;
  this.canvas.height = sys.windowHeight * sys.pixelRatio;
  this.ctx = this.canvas.getContext('2d');
  this.scale = this.canvas.width / LW;
  this.LH = this.canvas.height / this.scale;
  this.state = 'playing';
  this.level = 'easy';
  this.cfg = Levels.getConfig('easy');
  this.cards = [];
  this.firstIdx = -1;
  this.lock = true;
  this.previewing = false;
  this.started = false;
  this.startTime = 0;
  this.frozenSeconds = 0;
  this.moves = 0;
  this.matchedPairs = 0;
  this.hintsLeft = 3;
  this.stars = 0;
  this.isRecord = false;
  this.gameId = 0;
  this.toast = null;
  this.zones = [];
  this.confetti = [];
  this.save = this.loadSave();
  AudioFX.setEnabled(this.save.sound !== false);
  this.computeLayout();
  var self = this;
  wx.onTouchStart(function (e) { self.onTouch(e); });
  // 50ms 一帧：驱动翻牌动画、计时刷新、彩带下落
  setInterval(function () { self.tick(); }, 50);
  this.newGame('easy');
}

// ---------- 布局 ----------
Game.prototype.computeLayout = function () {
  var LH = this.LH;
  this.titleY = 74;
  this.taglineY = 118;
  this.statsY = 140;
  this.statsH = 76;
  this.levelsY = 232;
  this.levelsH = 64;
  this.tipY = 308;
  this.boardTop = 352;
  this.toolsY = LH - 178;
  this.toolsH = 64;
  this.bestY = LH - 92;
};

// 牌阵尺寸：按列数算宽、按剩余高度算高，取小者，保证三档难度都放得下
Game.prototype.computeBoard = function () {
  var cfg = this.cfg;
  var rows = (cfg.pairs * 2) / cfg.cols;
  var gap = cfg.cols === 5 ? 8 : 10;
  var availW = LW - 32;
  var availH = this.toolsY - this.boardTop - 12;
  var cw = (availW - (cfg.cols - 1) * gap) / cfg.cols;
  var ch = cw * 4 / 3;
  var totalH = rows * ch + (rows - 1) * gap;
  if (totalH > availH) {
    var s = availH / totalH;
    cw = Math.floor(cw * s);
    ch = Math.floor(ch * s);
    totalH = rows * ch + (rows - 1) * gap;
  }
  this.cardW = cw;
  this.cardH = ch;
  this.cardGap = gap;
  this.boardRows = rows;
  this.boardW = cfg.cols * cw + (cfg.cols - 1) * gap;
  this.boardX = (LW - this.boardW) / 2;
  this.boardY = this.boardTop + Math.max(0, (availH - totalH) / 2);
};

Game.prototype.cardRect = function (i) {
  var col = i % this.cfg.cols;
  var row = Math.floor(i / this.cfg.cols);
  return {
    x: this.boardX + col * (this.cardW + this.cardGap),
    y: this.boardY + row * (this.cardH + this.cardGap),
    w: this.cardW,
    h: this.cardH
  };
};

// ---------- 存档（最佳成绩 + 音效开关，存在本机） ----------
Game.prototype.loadSave = function () {
  var def = { best: {}, sound: true };
  try {
    var s = wx.getStorageSync(SAVE_KEY);
    if (s && typeof s === 'object') {
      return { best: s.best || {}, sound: s.sound !== false };
    }
  } catch (e) {}
  return def;
};
Game.prototype.persistSave = function () {
  try { wx.setStorageSync(SAVE_KEY, this.save); } catch (e) {}
};

// ---------- 开局 ----------
Game.prototype.newGame = function (levelKey) {
  this.gameId++;
  var gid = this.gameId;
  this.level = levelKey || this.level;
  this.cfg = Levels.getConfig(this.level);
  this.computeBoard();
  this.firstIdx = -1;
  this.lock = true;
  this.previewing = true;
  this.started = false;
  this.startTime = 0;
  this.frozenSeconds = 0;
  this.moves = 0;
  this.matchedPairs = 0;
  this.hintsLeft = 3;
  this.stars = 0;
  this.isRecord = false;
  this.state = 'playing';
  this.confetti = [];
  this.toast = null;

  var faces = Cards.TYPES.slice(0, this.cfg.pairs);
  var deck = shuffle(faces.concat(faces));
  this.cards = deck.map(function (type) {
    return { type: type, flipped: false, flip: 0, matched: false, matchedAt: 0, hinting: false };
  });

  // 开局预览：350ms 后全部翻开让玩家记住位置，预览时长到后再盖回去
  var self = this;
  setTimeout(function () {
    if (gid !== self.gameId) return;
    self.cards.forEach(function (c) { c.flipped = true; });
  }, 350);
  setTimeout(function () {
    if (gid !== self.gameId) return;
    self.cards.forEach(function (c) { c.flipped = false; });
    self.previewing = false;
    self.lock = false;
    self.draw();
  }, 350 + this.cfg.preview);
  this.draw();
};

Game.prototype.elapsed = function () {
  if (!this.started) return 0;
  if (this.state === 'win') return this.frozenSeconds;
  return Math.floor((Date.now() - this.startTime) / 1000);
};

Game.prototype.showToast = function (text) {
  this.toast = { text: text, until: Date.now() + 1500 };
  this.draw();
};

// ---------- 核心玩法 ----------
Game.prototype.onCard = function (idx) {
  if (this.lock || this.state !== 'playing') return;
  var card = this.cards[idx];
  if (!card || card.flipped || card.matched) return;
  if (!this.started) {
    this.started = true;
    this.startTime = Date.now();
  }
  card.flipped = true;
  AudioFX.flip();
  if (this.firstIdx < 0) {
    this.firstIdx = idx;
    return;
  }
  this.moves++;
  var a = this.cards[this.firstIdx];
  var b = card;
  var aIdx = this.firstIdx;
  this.firstIdx = -1;
  if (a.type === b.type) {
    a.matched = true;
    b.matched = true;
    a.matchedAt = Date.now();
    b.matchedAt = Date.now();
    this.matchedPairs++;
    AudioFX.match();
    if (this.matchedPairs === this.cfg.pairs) this.onWin();
  } else {
    this.lock = true;
    AudioFX.miss();
    var gid = this.gameId;
    var self = this;
    setTimeout(function () {
      if (gid !== self.gameId) return;
      a.flipped = false;
      b.flipped = false;
      self.lock = false;
      self.draw();
    }, 680);
  }
};

// ---------- 提示 ----------
Game.prototype.useHint = function () {
  if (this.lock || this.state !== 'playing') return;
  if (this.hintsLeft <= 0) {
    // 提示次数用完：广告接入点 1（见文件顶部 showRewardedAdForHint）。
    // 未接入广告时直接提示；接入后，看完激励视频可再得 1 次提示。
    var self = this;
    showRewardedAdForHint(function () {
      if (AD_SLOTS.rewardedHint) {
        self.hintsLeft = 1;
        self.draw();
      } else {
        self.showToast('提示次数用完了');
      }
    });
    return;
  }
  // 找一对尚未配对的牌（排除当前已翻开的第一张），随机亮出一对
  var byFace = {};
  var open = [];
  for (var i = 0; i < this.cards.length; i++) {
    var c = this.cards[i];
    if (c.matched || i === this.firstIdx) continue;
    (byFace[c.type] = byFace[c.type] || []).push(i);
  }
  for (var k in byFace) {
    if (byFace[k].length === 2) open.push(byFace[k]);
  }
  if (!open.length) return;
  var pair = open[Math.floor(Math.random() * open.length)];
  this.hintsLeft--;
  this.lock = true;
  var self2 = this;
  var gid = this.gameId;
  pair.forEach(function (idx) {
    self2.cards[idx].flipped = true;
    self2.cards[idx].hinting = true;
  });
  AudioFX.flip();
  setTimeout(function () {
    if (gid !== self2.gameId) return;
    pair.forEach(function (idx) {
      var cc = self2.cards[idx];
      cc.hinting = false;
      if (!cc.matched) cc.flipped = false;
    });
    self2.lock = false;
    self2.draw();
  }, 900);
};

// ---------- 通关 ----------
Game.prototype.onWin = function () {
  this.frozenSeconds = this.elapsed();
  this.lock = true;
  AudioFX.win();
  var cfg = this.cfg;
  var stars = 1;
  if (this.moves <= cfg.pairs + 3) stars = 3;
  else if (this.moves <= Math.round(cfg.pairs * 1.9)) stars = 2;
  this.stars = stars;
  var prev = this.save.best[this.level];
  this.isRecord = false;
  if (!prev || this.moves < prev.moves ||
      (this.moves === prev.moves && this.frozenSeconds < prev.seconds)) {
    this.save.best[this.level] = { moves: this.moves, seconds: this.frozenSeconds };
    this.isRecord = !!prev;
    this.persistSave();
  }
  var gid = this.gameId;
  var self = this;
  setTimeout(function () {
    if (gid !== self.gameId) return;
    self.state = 'win';
    self.spawnConfetti();
    // 广告接入点 2：通关结算时的插屏广告（见文件顶部 showInterstitialOnWin）。
    showInterstitialOnWin();
    self.draw();
  }, 550);
};

Game.prototype.spawnConfetti = function () {
  var colors = ['#2fbf8f', '#ff7a59', '#ffb62e', '#4db6e2', '#ff5f8f'];
  this.confetti = [];
  for (var i = 0; i < 48; i++) {
    this.confetti.push({
      x: Math.random() * LW,
      y: -20 - Math.random() * 120,
      vx: (Math.random() - 0.5) * 2.4,
      vy: 3 + Math.random() * 4,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.2,
      color: colors[i % colors.length],
      size: 10 + Math.random() * 8,
      life: 0
    });
  }
};

// ---------- 触摸输入 ----------
Game.prototype.onTouch = function (e) {
  var t = e.touches && e.touches[0];
  if (!t) return;
  var x = t.clientX * LW / this.sys.windowWidth;
  var y = t.clientY * LW / this.sys.windowWidth;
  // 后画的在上面：倒序命中，最先命中的生效
  for (var i = this.zones.length - 1; i >= 0; i--) {
    var z = this.zones[i];
    if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) {
      this.handleAction(z.act, z.arg);
      return;
    }
  }
};

var ALLOWED = {
  playing: ['pick', 'btn-level', 'btn-restart', 'btn-hint', 'btn-sound'],
  win: ['win-again', 'win-level']
};

Game.prototype.handleAction = function (act, arg) {
  var ok = ALLOWED[this.state] || [];
  if (ok.indexOf(act) < 0) return;
  switch (act) {
    case 'pick': this.onCard(arg); break;
    case 'btn-level':
      AudioFX.click();
      this.newGame(arg);
      break;
    case 'btn-restart':
      AudioFX.click();
      this.newGame(this.level);
      break;
    case 'btn-hint': this.useHint(); break;
    case 'btn-sound':
      AudioFX.toggle();
      this.save.sound = AudioFX.isEnabled();
      this.persistSave();
      if (AudioFX.isEnabled()) AudioFX.flip();
      this.draw();
      break;
    case 'win-again':
      AudioFX.click();
      this.newGame(this.level);
      break;
    case 'win-level':
      AudioFX.click();
      this.newGame(arg);
      break;
  }
};

// ---------- 帧循环 ----------
Game.prototype.tick = function () {
  var changed = false;
  for (var i = 0; i < this.cards.length; i++) {
    var c = this.cards[i];
    var target = c.flipped ? 1 : 0;
    if (Math.abs(c.flip - target) > 0.01) {
      c.flip += (target - c.flip) * 0.35;
      if (Math.abs(c.flip - target) <= 0.01) c.flip = target;
      changed = true;
    }
  }
  if (this.confetti.length) {
    for (var j = 0; j < this.confetti.length; j++) {
      var p = this.confetti[j];
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      p.life++;
    }
    this.confetti = this.confetti.filter(function (q) {
      return q.y < 1400 && q.life < 220;
    });
    changed = true;
  }
  // 计时每秒变化、预览/提示进行中时也要持续重绘
  if (this.started && this.state === 'playing') changed = true;
  if (changed) this.draw();
};

// ---------- 绘制 ----------
Game.prototype.draw = function () {
  var ctx = this.ctx;
  ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
  this.zones = [];
  var g = ctx.createLinearGradient(0, 0, 0, this.LH);
  g.addColorStop(0, '#e9f7f1');
  g.addColorStop(1, '#d7efe3');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, LW, this.LH);
  this.drawHeader(ctx);
  this.drawStats(ctx);
  this.drawLevels(ctx);
  this.drawBoard(ctx);
  this.drawTools(ctx);
  this.drawBest(ctx);
  if (this.previewing) this.drawPreviewTip(ctx);
  if (this.state === 'win') this.drawWin(ctx);
  this.drawConfetti(ctx);
  if (this.toast) this.drawToast(ctx);
};

Game.prototype.button = function (ctx, x, y, w, h, text, opt) {
  opt = opt || {};
  ctx.save();
  rr(ctx, x, y, w, h, 14);
  ctx.fillStyle = opt.disabled ? '#e8e8e8' : (opt.bg || '#ffffff');
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = opt.disabled ? '#cccccc' : (opt.border || '#dcebe4');
  ctx.stroke();
  ctx.fillStyle = opt.disabled ? '#aaaaaa' : (opt.color || '#173d31');
  ctx.font = (opt.bold === false ? '' : 'bold ') + (opt.size || 30) + 'px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + w / 2, y + h / 2 + 1);
  ctx.restore();
  this.zones.push({ x: x, y: y, w: w, h: h, act: opt.act, arg: opt.arg });
};

Game.prototype.drawHeader = function (ctx) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#173d31';
  ctx.font = 'bold 56px sans-serif';
  ctx.fillText('记忆翻牌', LW / 2, this.titleY);
  ctx.fillStyle = '#4c6f63';
  ctx.font = '24px sans-serif';
  ctx.fillText('翻开两张一样的牌，把它们全部配对吧', LW / 2, this.taglineY);
  ctx.restore();
};

Game.prototype.drawStats = function (ctx) {
  var labels = ['用时', '步数', '已配对'];
  var values = [fmtTime(this.elapsed()), String(this.moves),
    this.matchedPairs + '/' + this.cfg.pairs];
  for (var i = 0; i < 3; i++) {
    var x = 16 + i * 244;
    ctx.save();
    rr(ctx, x, this.statsY, 230, this.statsH, 14);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#173d31';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(values[i], x + 115, this.statsY + 28);
    ctx.fillStyle = '#4c6f63';
    ctx.font = '22px sans-serif';
    ctx.fillText(labels[i], x + 115, this.statsY + 60);
    ctx.restore();
  }
};

Game.prototype.drawLevels = function (ctx) {
  // 胶囊形难度切换条：当前难度为薄荷绿底白字
  ctx.save();
  rr(ctx, 16, this.levelsY, LW - 32, this.levelsH, 32);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();
  var names = ['简单', '标准', '困难'];
  var subs = ['12 张牌', '16 张牌', '20 张牌'];
  for (var i = 0; i < 3; i++) {
    var key = Levels.ORDER[i];
    var x = 20 + i * 238;
    var active = key === this.level;
    ctx.save();
    if (active) {
      rr(ctx, x, this.levelsY + 4, 230, this.levelsH - 8, 28);
      ctx.fillStyle = '#2fbf8f';
      ctx.fill();
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = active ? '#ffffff' : '#4c6f63';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(names[i], x + 115, this.levelsY + 24);
    ctx.font = '20px sans-serif';
    ctx.fillStyle = active ? 'rgba(255,255,255,0.85)' : '#4c6f63';
    ctx.fillText(subs[i], x + 115, this.levelsY + 50);
    ctx.restore();
    this.zones.push({ x: x, y: this.levelsY, w: 230, h: this.levelsH, act: 'btn-level', arg: key });
  }
};

Game.prototype.drawBoard = function (ctx) {
  for (var i = 0; i < this.cards.length; i++) {
    var c = this.cards[i];
    var r = this.cardRect(i);
    var cx = r.x + r.w / 2;
    var cy = r.y + r.h / 2;
    // 翻牌动画：宽按 |cos| 收缩，中途换面；配对成功时轻微放大弹一下
    var wFactor = Math.abs(Math.cos(c.flip * Math.PI));
    if (wFactor < 0.06) wFactor = 0.06;
    var pop = 1;
    if (c.matched && c.matchedAt) {
      var t = (Date.now() - c.matchedAt) / 350;
      if (t < 1) pop = 1 + 0.12 * Math.sin(t * Math.PI);
    }
    var w = r.w * wFactor * pop;
    var h = r.h * pop;
    var x = cx - w / 2;
    var y = cy - h / 2;
    ctx.save();
    // 阴影
    rr(ctx, x + 2, y + 4, w, h, 14);
    ctx.fillStyle = 'rgba(23,61,49,0.12)';
    ctx.fill();
    rr(ctx, x, y, w, h, 14);
    if (c.flip < 0.5) {
      // 卡背：薄荷绿渐变 + 白色圆点纹 + “?” 
      var g = ctx.createLinearGradient(x, y, x + w, y + h);
      g.addColorStop(0, '#35c48d');
      g.addColorStop(1, '#1d9e72');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      for (var dy = 14; dy < h - 8; dy += 18) {
        for (var dx = 14; dx < w - 8; dx += 18) {
          ctx.beginPath();
          ctx.arc(x + dx, y + dy, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.font = 'bold ' + Math.floor(h * 0.42) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', cx, cy + 2);
    } else {
      // 牌面：白底 + 手绘水果
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = c.matched ? 4 : 2;
      ctx.strokeStyle = c.hinting ? '#ffb62e' : (c.matched ? '#2fbf8f' : '#dcebe4');
      ctx.stroke();
      if (c.hinting) {
        rr(ctx, x - 3, y - 3, w + 6, h + 6, 16);
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(255,182,46,0.4)';
        ctx.stroke();
      }
      Cards.draw(ctx, c.type, cx, cy, Math.min(w, h) * 0.32);
    }
    ctx.restore();
    this.zones.push({ x: r.x, y: r.y, w: r.w, h: r.h, act: 'pick', arg: i });
  }
};

Game.prototype.drawPreviewTip = function (ctx) {
  var text = '开局预览 · 记住它们的位置！';
  ctx.save();
  ctx.font = 'bold 26px sans-serif';
  var tw = 0;
  try { tw = ctx.measureText(text).width; } catch (e) { tw = text.length * 26; }
  var w = tw + 48;
  var x = (LW - w) / 2;
  rr(ctx, x, this.tipY, w, 40, 20);
  ctx.fillStyle = '#ff7a59';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, LW / 2, this.tipY + 21);
  ctx.restore();
};

Game.prototype.drawTools = function (ctx) {
  this.button(ctx, 16, this.toolsY, 230, this.toolsH, '重新开始',
    { act: 'btn-restart', bg: '#2fbf8f', color: '#ffffff', border: '#2fbf8f', size: 28 });
  this.button(ctx, 260, this.toolsY, 230, this.toolsH,
    '提示 ×' + this.hintsLeft,
    { act: 'btn-hint', disabled: this.hintsLeft <= 0 && !AD_SLOTS.rewardedHint, size: 28 });
  this.button(ctx, 504, this.toolsY, 230, this.toolsH,
    AudioFX.isEnabled() ? '音效开' : '音效关',
    { act: 'btn-sound', bg: '#f1f8e9', size: 28 });
};

Game.prototype.drawBest = function (ctx) {
  var b = this.save.best[this.level];
  if (!b) return;
  ctx.save();
  ctx.fillStyle = '#4c6f63';
  ctx.font = '24px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('本难度最佳成绩：' + b.moves + ' 步 · ' + fmtTime(b.seconds),
    LW / 2, this.bestY);
  ctx.restore();
};

Game.prototype.dim = function (ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,30,23,0.55)';
  ctx.fillRect(0, 0, LW, this.LH);
  ctx.restore();
};

Game.prototype.panel = function (ctx, w, h) {
  var x = (LW - w) / 2;
  var y = (this.LH - h) / 2;
  ctx.save();
  rr(ctx, x, y, w, h, 24);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#2fbf8f';
  ctx.stroke();
  ctx.restore();
  return { x: x, y: y, w: w, h: h };
};

Game.prototype.drawWin = function (ctx) {
  this.dim(ctx);
  var p = this.panel(ctx, 600, 560);
  var cx = p.x + p.w / 2;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#173d31';
  ctx.font = 'bold 46px sans-serif';
  ctx.fillText('全部配对成功！', cx, p.y + 64);
  ctx.fillStyle = '#ffb62e';
  ctx.font = '56px sans-serif';
  var s = '';
  for (var i = 0; i < this.stars; i++) s += '★';
  for (var j = this.stars; j < 3; j++) s += '☆';
  ctx.fillText(s, cx, p.y + 140);
  ctx.fillStyle = '#4c6f63';
  ctx.font = '28px sans-serif';
  ctx.fillText('难度　' + this.cfg.name, cx, p.y + 205);
  ctx.fillText('用时　' + fmtTime(this.frozenSeconds), cx, p.y + 245);
  ctx.fillText('步数　' + this.moves + ' 步', cx, p.y + 285);
  if (this.isRecord) {
    ctx.fillStyle = '#ff7a59';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('新纪录！', cx, p.y + 325);
  }
  ctx.restore();
  this.button(ctx, p.x + 50, p.y + 360, 500, 68, '再来一局',
    { act: 'win-again', bg: '#2fbf8f', color: '#ffffff', border: '#2fbf8f', size: 32 });
  // 结算面板里直接换难度：点哪个难度就用哪个难度开新局
  var names = ['简单', '标准', '困难'];
  for (var k = 0; k < 3; k++) {
    this.button(ctx, p.x + 50 + k * 170, p.y + 448, 160, 56, names[k],
      { act: 'win-level', arg: Levels.ORDER[k], size: 26 });
  }
};

Game.prototype.drawConfetti = function (ctx) {
  for (var i = 0; i < this.confetti.length; i++) {
    var p = this.confetti[i];
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    ctx.restore();
  }
};

Game.prototype.drawToast = function (ctx) {
  if (Date.now() >= this.toast.until) {
    this.toast = null;
    return;
  }
  ctx.save();
  ctx.font = '28px sans-serif';
  var tw = 0;
  try { tw = ctx.measureText(this.toast.text).width; } catch (e) { tw = this.toast.text.length * 28; }
  var bx = (LW - tw - 48) / 2;
  var by = this.LH - 320;
  rr(ctx, bx, by, tw + 48, 56, 28);
  ctx.fillStyle = 'rgba(0,0,0,0.72)';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(this.toast.text, LW / 2, by + 29);
  ctx.restore();
};

// ---------- 启动 ----------
var game = new Game();
module.exports = game;
