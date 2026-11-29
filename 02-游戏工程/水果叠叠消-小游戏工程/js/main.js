// js/main.js —— 水果叠叠消 微信小游戏主逻辑
// 纯 canvas 渲染 + wx.onTouchStart，没有任何 DOM 操作。
// 布局（从上到下）：顶栏 slim（小标题/选关小按钮/音效）→ 操作按钮（重新玩/再开一局/求助）
//   → 卡槽（7 格，紧贴牌堆上方）→ 牌堆（层叠水果牌，占主界面）→ 底部紧凑区（道具/小字信息/暂存区）
// 玩法：点没被压住的亮牌进卡槽，3 张相同自动消除，卡槽 7 格塞满即失败。
// 共 21 关，逐关递增（牌数、种类、层数都增长），难度偏难。
// 版权：名称、文案、牌面、配色、音效全部原创，不含任何他人素材。

var Fruits = require('./fruits.js');
var Levels = require('./levels.js');
var AudioFX = require('./audio.js');

var LW = 750; // 逻辑宽度
var SLOT_COUNT = 7; // 卡槽格数
var SAVE_KEY = 'shuiguo_diedie_xiao_save_v1';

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
  var ss = s % 60;
  return (m < 10 ? '0' : '') + m + ':' + (ss < 10 ? '0' : '') + ss;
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
  this.state = 'start';
  this.prevState = 'start';
  this.level = 1;
  this.cfg = Levels.getConfig(1);
  this.tiles = [];
  this.slots = [];
  this.stash = [];
  this.props = { undo: 3, shuffle: 3, remove: 3 };
  this.history = [];
  this.matched = 0;
  this.moves = 0;
  this.busy = false;
  this.flash = null;
  this.toast = null;
  this.zones = [];
  this.starsEarned = 0;
  this.winTime = 0;
  this.save = this.loadSave();
  this.levelStart = Date.now();
  this.elapsedFrozen = 0;
  this.computeLayout();
  var self = this;
  wx.onTouchStart(function (e) { self.onTouch(e); });
  setInterval(function () { if (self.state === 'playing') self.draw(); }, 500);
  this.draw();
}

// ---------- 布局 ----------
Game.prototype.computeLayout = function () {
  var LH = this.LH;
  // 顶栏 slim + 小按钮行 + 卡槽紧贴牌堆，牌堆占主界面
  this.topBarH = 56;
  this.btnY = 64;
  this.btnH = 44;
  this.slotY = 120;
  this.slotSize = 96;
  this.slotGap = 8;
  this.slotX0 = (LW - (SLOT_COUNT * this.slotSize + (SLOT_COUNT - 1) * this.slotGap)) / 2;
  this.boardTop = 228;
  this.bottomH = 200;
  this.boardBottom = LH - this.bottomH;
  // 牌尺寸：按牌堆可用区域自适应（短屏自动缩小）
  var availW = LW - 32;
  var availH = this.boardBottom - this.boardTop;
  var layers = this.cfg ? this.cfg.layers : 2;
  var cols = this.cfg ? this.cfg.cols : 5;
  var rows = this.cfg ? this.cfg.rows : 5;
  var tile = 112;
  var needW = (cols - 1) * (tile + 14) + tile + (tile + 14) * 0.5;
  var needH = (rows - 1) * (tile * 0.66) + tile + (layers - 1) * 22;
  var s = Math.min(1, availW / needW, availH / needH);
  if (s < 0.72) s = 0.72;
  this.tileSize = Math.floor(tile * s);
  this.cellW = this.tileSize + 14;
  this.cellH = this.tileSize * 0.66;
  this.layerOffX = this.cellW * 0.5;
  this.layerOffY = 22;
  var boardW = (cols - 1) * this.cellW + this.tileSize + this.layerOffX;
  var boardH = (rows - 1) * this.cellH + this.tileSize + (layers - 1) * this.layerOffY;
  this.originX = (LW - boardW) / 2;
  this.originY = this.boardTop + Math.max(0, (availH - boardH) / 2);
  // 底部区（紧凑）：道具行 + 小字信息/暂存行
  this.itemY = LH - 192;
  this.itemH = 62;
  this.infoY = LH - 116;
};

// ---------- 存档 ----------
Game.prototype.loadSave = function () {
  var def = { unlocked: 1, stars: {} };
  try {
    var s = wx.getStorageSync(SAVE_KEY);
    if (s && typeof s.unlocked === 'number') {
      return { unlocked: clamp(s.unlocked, 1, Levels.TOTAL_LEVELS), stars: s.stars || {} };
    }
  } catch (e) {}
  return def;
};
Game.prototype.persistSave = function () {
  try { wx.setStorageSync(SAVE_KEY, this.save); } catch (e) {}
};

// ---------- 关卡生成 ----------
Game.prototype.startLevel = function (n) {
  var cfg = Levels.getConfig(n);
  this.level = n;
  this.cfg = cfg;
  this.computeLayout();
  // 图案表：每种图案恰好出现 3 的倍数次，保证成组可消
  var list = [];
  var guard = 0;
  while (list.length < cfg.tiles && guard < 10000) {
    var t = Fruits.TYPES[Math.floor(Math.random() * cfg.types)];
    list.push(t, t, t);
    guard++;
  }
  list = list.slice(0, cfg.tiles);
  shuffle(list);
  // 各层牌数：底层略多
  var per = [];
  var base = Math.floor(cfg.tiles / cfg.layers);
  var rem = cfg.tiles - base * cfg.layers;
  for (var l = 0; l < cfg.layers; l++) per.push(base + (l < rem ? 1 : 0));
  var tiles = [];
  var idx = 0;
  for (var l2 = 0; l2 < cfg.layers; l2++) {
    var cells = [];
    for (var c = 0; c < cfg.cols; c++) {
      for (var r = 0; r < cfg.rows; r++) cells.push({ c: c, r: r });
    }
    shuffle(cells);
    for (var k = 0; k < per[l2]; k++) {
      var cell = cells[k];
      tiles.push({ id: idx, layer: l2, gx: cell.c, gy: cell.r, type: list[idx], removed: false });
      idx++;
    }
  }
  this.tiles = tiles;
  this.slots = [];
  this.stash = [];
  this.props = { undo: 3, shuffle: 3, remove: 3 };
  this.history = [];
  this.matched = 0;
  this.moves = 0;
  this.busy = false;
  this.flash = null;
  this.toast = null;
  this.levelStart = Date.now();
  this.elapsedFrozen = 0;
  this.state = 'playing';
  this.draw();
};

Game.prototype.tileRect = function (t) {
  return {
    x: this.originX + t.gx * this.cellW + (t.layer % 2) * this.layerOffX,
    y: this.originY + t.gy * this.cellH + t.layer * this.layerOffY,
    w: this.tileSize,
    h: this.tileSize
  };
};

// 没被上层牌压住的牌才能点
Game.prototype.isFree = function (t) {
  if (t.removed) return false;
  var a = this.tileRect(t);
  var inset = this.tileSize * 0.12;
  for (var i = 0; i < this.tiles.length; i++) {
    var u = this.tiles[i];
    if (u.removed || u.layer <= t.layer) continue;
    var b = this.tileRect(u);
    if (a.x + inset < b.x + b.w - inset && b.x + inset < a.x + a.w - inset &&
        a.y + inset < b.y + b.h - inset && b.y + inset < a.y + a.h - inset) return false;
  }
  return true;
};

Game.prototype.remaining = function () {
  var n = 0;
  for (var i = 0; i < this.tiles.length; i++) if (!this.tiles[i].removed) n++;
  return n;
};

Game.prototype.elapsed = function () {
  if (this.state === 'playing') return Math.floor((Date.now() - this.levelStart) / 1000);
  return this.elapsedFrozen;
};

// ---------- 撤销快照 ----------
Game.prototype.pushHistory = function () {
  this.history.push(this.snapshot());
  if (this.history.length > 100) this.history.shift();
};
Game.prototype.snapshot = function () {
  return {
    removed: this.tiles.map(function (t) { return t.removed; }),
    types: this.tiles.map(function (t) { return t.type; }),
    slots: this.slots.slice(),
    stash: this.stash.slice(),
    matched: this.matched,
    moves: this.moves,
    props: { undo: this.props.undo, shuffle: this.props.shuffle, remove: this.props.remove }
  };
};
Game.prototype.restore = function (s) {
  for (var i = 0; i < this.tiles.length; i++) {
    this.tiles[i].removed = s.removed[i];
    this.tiles[i].type = s.types[i];
  }
  this.slots = s.slots.slice();
  this.stash = s.stash.slice();
  this.matched = s.matched;
  this.moves = s.moves;
  this.props = { undo: s.props.undo, shuffle: s.props.shuffle, remove: s.props.remove };
};

// ---------- 核心玩法 ----------
Game.prototype.pickTile = function (id) {
  if (this.busy || this.state !== 'playing') return;
  var t = this.tiles[id];
  if (!t || t.removed) return;
  if (!this.isFree(t)) {
    this.showToast('这张牌被压住了，先消掉上面的牌');
    return;
  }
  if (this.slots.length >= SLOT_COUNT) return;
  this.pushHistory();
  t.removed = true;
  this.slots.push(id);
  this.moves++;
  AudioFX.pick();
  this.checkMatch();
  this.draw();
};

Game.prototype.checkMatch = function () {
  var counts = {};
  for (var i = 0; i < this.slots.length; i++) {
    var ty = this.tiles[this.slots[i]].type;
    counts[ty] = (counts[ty] || 0) + 1;
  }
  var matchType = null;
  for (var k in counts) {
    if (counts[k] >= 3) { matchType = k; break; }
  }
  if (!matchType) {
    if (this.slots.length >= SLOT_COUNT) this.lose();
    return;
  }
  var ids = [];
  var rest = [];
  for (var j = 0; j < this.slots.length; j++) {
    if (this.tiles[this.slots[j]].type === matchType && ids.length < 3) ids.push(this.slots[j]);
    else rest.push(this.slots[j]);
  }
  this.flash = { ids: ids };
  this.busy = true;
  var self = this;
  setTimeout(function () {
    self.slots = rest;
    self.matched += 3;
    self.flash = null;
    self.busy = false;
    AudioFX.match();
    if (self.remaining() === 0) self.win();
    else self.draw();
  }, 180);
};

Game.prototype.win = function () {
  var t = this.elapsed();
  var used = (3 - this.props.undo) + (3 - this.props.shuffle) + (3 - this.props.remove);
  var stars = 1;
  if (t <= this.cfg.par && used === 0) stars = 3;
  else if (t <= this.cfg.par * 2 && used <= 3) stars = 2;
  this.starsEarned = stars;
  this.winTime = t;
  if (this.level < Levels.TOTAL_LEVELS && this.save.unlocked < this.level + 1) {
    this.save.unlocked = this.level + 1;
  }
  if (!this.save.stars[this.level] || this.save.stars[this.level] < stars) {
    this.save.stars[this.level] = stars;
  }
  this.persistSave();
  this.elapsedFrozen = t;
  this.state = 'win';
  AudioFX.win();
  this.draw();
};

Game.prototype.lose = function () {
  this.elapsedFrozen = this.elapsed();
  this.state = 'lose';
  AudioFX.lose();
  this.draw();
};

// ---------- 道具 ----------
Game.prototype.useUndo = function () {
  if (this.state !== 'playing' || this.busy) return;
  if (this.history.length === 0) { this.showToast('没有可撤销的操作'); return; }
  if (this.props.undo <= 0) { this.showToast('撤销次数用完了'); return; }
  var s = this.history.pop();
  this.restore(s);
  this.props.undo--;
  AudioFX.click();
  this.draw();
};

Game.prototype.useShuffle = function () {
  if (this.state !== 'playing' || this.busy) return;
  if (this.props.shuffle <= 0) { this.showToast('洗牌次数用完了'); return; }
  var rest = [];
  for (var i = 0; i < this.tiles.length; i++) if (!this.tiles[i].removed) rest.push(this.tiles[i]);
  if (rest.length < 3) { this.showToast('剩下的牌太少了'); return; }
  this.pushHistory();
  // 只在余牌之间置换图案种类，总量不变，成组性不受影响
  var types = rest.map(function (t) { return t.type; });
  shuffle(types);
  for (var j = 0; j < rest.length; j++) rest[j].type = types[j];
  this.props.shuffle--;
  AudioFX.click();
  this.showToast('已洗牌');
  this.draw();
};

Game.prototype.useRemove = function () {
  if (this.state !== 'playing' || this.busy) return;
  if (this.props.remove <= 0) { this.showToast('移出次数用完了'); return; }
  if (this.slots.length === 0) { this.showToast('卡槽是空的'); return; }
  if (this.stash.length >= 3) { this.showToast('暂存区已满'); return; }
  this.pushHistory();
  var n = Math.min(3, this.slots.length, 3 - this.stash.length);
  for (var i = 0; i < n; i++) this.stash.push(this.slots.pop());
  this.props.remove--;
  AudioFX.click();
  this.draw();
};

Game.prototype.stashBack = function (idx) {
  if (this.state !== 'playing' || this.busy) return;
  if (idx < 0 || idx >= this.stash.length) return;
  if (this.slots.length >= SLOT_COUNT) { this.showToast('卡槽已满'); return; }
  this.pushHistory();
  var id = this.stash.splice(idx, 1)[0];
  this.slots.push(id);
  AudioFX.pick();
  this.checkMatch();
  this.draw();
};

Game.prototype.showToast = function (text) {
  this.toast = { text: text, until: Date.now() + 1500 };
  this.draw();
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

// 各界面只允许自己的操作，避免弹窗下方的按钮被误触
var ALLOWED = {
  start: ['start-level', 'start-continue', 'btn-help', 'btn-sound'],
  playing: ['pick', 'covered', 'btn-restart', 'btn-new', 'btn-help', 'btn-sound', 'btn-level', 'item-undo', 'item-shuffle', 'item-remove', 'stash'],
  win: ['overlay-next', 'overlay-retry', 'overlay-home'],
  lose: ['overlay-retry', 'overlay-home'],
  help: ['overlay-close']
};

Game.prototype.handleAction = function (act, arg) {
  var ok = ALLOWED[this.state] || [];
  if (ok.indexOf(act) < 0) return;
  switch (act) {
    case 'pick': this.pickTile(arg); break;
    case 'covered': this.showToast('这张牌被压住了，先消掉上面的牌'); break;
    case 'btn-restart': AudioFX.click(); this.startLevel(this.level); break;
    case 'btn-new': AudioFX.click(); this.startLevel(1); break;
    case 'btn-help':
      AudioFX.click();
      this.prevState = this.state;
      this.elapsedFrozen = this.elapsed();
      this.state = 'help';
      this.draw();
      break;
    case 'btn-sound':
      AudioFX.toggle();
      this.draw();
      break;
    case 'btn-level':
      AudioFX.click();
      this.elapsedFrozen = this.elapsed();
      this.state = 'start';
      this.draw();
      break;
    case 'item-undo': this.useUndo(); break;
    case 'item-shuffle': this.useShuffle(); break;
    case 'item-remove': this.useRemove(); break;
    case 'stash': this.stashBack(arg); break;
    case 'start-level':
      if (arg <= this.save.unlocked) { AudioFX.click(); this.startLevel(arg); }
      else this.showToast('先通关前面的关卡');
      break;
    case 'start-continue': AudioFX.click(); this.startLevel(this.save.unlocked); break;
    case 'overlay-next':
      AudioFX.click();
      if (this.level < Levels.TOTAL_LEVELS) this.startLevel(this.level + 1);
      else { this.state = 'start'; this.draw(); }
      break;
    case 'overlay-retry': AudioFX.click(); this.startLevel(this.level); break;
    case 'overlay-home': AudioFX.click(); this.state = 'start'; this.draw(); break;
    case 'overlay-close':
      AudioFX.click();
      this.state = this.prevState;
      if (this.state === 'playing') this.levelStart = Date.now() - this.elapsedFrozen * 1000;
      this.draw();
      break;
  }
};

// ---------- 绘制 ----------
Game.prototype.draw = function () {
  var ctx = this.ctx;
  ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
  this.zones = [];
  var g = ctx.createLinearGradient(0, 0, 0, this.LH);
  g.addColorStop(0, '#e6f6ec');
  g.addColorStop(1, '#fdf6e0');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, LW, this.LH);
  if (this.state === 'start') {
    this.drawStart(ctx);
  } else {
    this.drawTopBar(ctx);
    this.drawButtons(ctx);
    this.drawSlots(ctx);
    this.drawBoard(ctx);
    this.drawBottom(ctx);
    if (this.state === 'win') this.drawWin(ctx);
    else if (this.state === 'lose') this.drawLose(ctx);
    else if (this.state === 'help') this.drawHelp(ctx);
  }
  if (this.toast) {
    if (Date.now() < this.toast.until) {
      ctx.font = '28px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var tw = this.toast.text.length * 28;
      try {
        var m = ctx.measureText(this.toast.text);
        if (m && typeof m.width === 'number') tw = m.width;
      } catch (e) { /* 用上面按字数估算的宽度 */ }
      var bx = (LW - tw - 48) / 2;
      var by = this.LH - 320;
      ctx.fillStyle = 'rgba(0,0,0,0.72)';
      rr(ctx, bx, by, tw + 48, 56, 28);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(this.toast.text, LW / 2, by + 29);
    } else {
      this.toast = null;
    }
  }
};

Game.prototype.button = function (ctx, x, y, w, h, text, opt) {
  opt = opt || {};
  ctx.save();
  rr(ctx, x, y, w, h, 14);
  ctx.fillStyle = opt.disabled ? '#e8e8e8' : (opt.bg || '#ffffff');
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = opt.disabled ? '#cccccc' : (opt.border || '#7fb069');
  ctx.stroke();
  ctx.fillStyle = opt.disabled ? '#aaaaaa' : (opt.color || '#2e7d32');
  ctx.font = (opt.bold === false ? '' : 'bold ') + (opt.size || 30) + 'px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + w / 2, y + h / 2 + 1);
  ctx.restore();
  this.zones.push({ x: x, y: y, w: w, h: h, act: opt.act, arg: opt.arg });
};

// 顶栏 slim：小标题 + 选关小按钮（点开选关页）+ 音效开关
Game.prototype.drawTopBar = function (ctx) {
  ctx.save();
  ctx.fillStyle = '#2e7d32';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('水果叠叠消', 16, 30);
  ctx.restore();
  this.button(ctx, 486, 8, 120, 42, '第 ' + this.level + ' 关',
    { act: 'btn-level', size: 24, bg: '#ffffff' });
  this.button(ctx, 616, 8, 118, 42, AudioFX.isEnabled() ? '音效:开' : '音效:关',
    { act: 'btn-sound', size: 24, bg: '#f1f8e9' });
};

// 操作按钮行：重新玩 / 再开一局 / 求助
Game.prototype.drawButtons = function (ctx) {
  var labels = [
    { text: '重新玩', act: 'btn-restart' },
    { text: '再开一局', act: 'btn-new' },
    { text: '求助', act: 'btn-help' }
  ];
  for (var i = 0; i < 3; i++) {
    this.button(ctx, 15 + i * 250, this.btnY, 220, this.btnH, labels[i].text,
      { act: labels[i].act, bg: '#ffffff', size: 26 });
  }
};

// 卡槽（在上方）
Game.prototype.drawSlots = function (ctx) {
  for (var i = 0; i < SLOT_COUNT; i++) {
    var x = this.slotX0 + i * (this.slotSize + this.slotGap);
    var y = this.slotY;
    ctx.save();
    rr(ctx, x, y, this.slotSize, this.slotSize, 12);
    ctx.fillStyle = '#fffbe6';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#d9c27a';
    ctx.stroke();
    ctx.restore();
    var id = this.slots[i];
    if (id !== undefined && id !== null) {
      var t = this.tiles[id];
      var flashing = this.flash && this.flash.ids.indexOf(id) >= 0;
      ctx.save();
      if (flashing) {
        rr(ctx, x - 3, y - 3, this.slotSize + 6, this.slotSize + 6, 14);
        ctx.fillStyle = '#fff3b0';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#f2b705';
        ctx.stroke();
      }
      Fruits.draw(ctx, t.type, x + this.slotSize / 2, y + this.slotSize / 2, this.slotSize * 0.32);
      ctx.restore();
    }
  }
};

// 牌堆：按层从下往上画，被压住的牌变暗
Game.prototype.drawBoard = function (ctx) {
  for (var l = 0; l < this.cfg.layers; l++) {
    for (var i = 0; i < this.tiles.length; i++) {
      var t = this.tiles[i];
      if (t.removed || t.layer !== l) continue;
      var r = this.tileRect(t);
      var free = this.isFree(t);
      ctx.save();
      if (!free) ctx.globalAlpha = 0.45;
      rr(ctx, r.x + 2, r.y + 4, r.w, r.h, 12);
      ctx.fillStyle = 'rgba(0,0,0,0.10)';
      ctx.fill();
      rr(ctx, r.x, r.y, r.w, r.h, 12);
      ctx.fillStyle = '#fffdf4';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = free ? '#e0a800' : '#cbbf9a';
      ctx.stroke();
      Fruits.draw(ctx, t.type, r.x + r.w / 2, r.y + r.h / 2, r.w * 0.32);
      ctx.restore();
      this.zones.push({ x: r.x, y: r.y, w: r.w, h: r.h, act: free ? 'pick' : 'covered', arg: t.id });
    }
  }
};

// 底部区（紧凑）：道具行 + 小字信息/暂存行
Game.prototype.drawBottom = function (ctx) {
  var items = [
    { text: '撤销 ×' + this.props.undo, act: 'item-undo', n: this.props.undo },
    { text: '洗牌 ×' + this.props.shuffle, act: 'item-shuffle', n: this.props.shuffle },
    { text: '移出 ×' + this.props.remove, act: 'item-remove', n: this.props.remove }
  ];
  for (var i = 0; i < 3; i++) {
    this.button(ctx, 15 + i * 250, this.itemY, 220, this.itemH, items[i].text,
      { act: items[i].act, disabled: items[i].n <= 0, bg: '#ffffff', size: 28 });
  }
  // 小字信息（左）+ 暂存区（右）
  ctx.save();
  ctx.fillStyle = '#777777';
  ctx.font = '24px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('用时 ' + fmtTime(this.elapsed()), 20, this.infoY + 26);
  ctx.fillText('剩余 ' + this.remaining() + ' 张 · 已消除 ' + this.matched, 20, this.infoY + 62);
  ctx.fillStyle = '#999999';
  ctx.font = '22px sans-serif';
  ctx.fillText('暂存 · 点一下放回', 514, this.infoY + 14);
  ctx.restore();
  for (var j = 0; j < 3; j++) {
    var x = 514 + j * 76;
    var y = this.infoY + 28;
    ctx.save();
    rr(ctx, x, y, 64, 64, 12);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#cbbf9a';
    ctx.stroke();
    ctx.restore();
    var sid = this.stash[j];
    if (sid !== undefined && sid !== null) {
      Fruits.draw(ctx, this.tiles[sid].type, x + 32, y + 32, 21);
      this.zones.push({ x: x, y: y, w: 64, h: 64, act: 'stash', arg: j });
    }
  }
};

// ---------- 各界面 ----------
Game.prototype.drawStart = function (ctx) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#2e7d32';
  ctx.font = 'bold 68px sans-serif';
  ctx.fillText('水果叠叠消', LW / 2, 150);
  ctx.fillStyle = '#777777';
  ctx.font = '30px sans-serif';
  ctx.fillText('层叠三消 · 21 关挑战 · 越往后越难', LW / 2, 215);
  ctx.restore();
  this.button(ctx, (LW - 420) / 2, 270, 420, 84, '继续：第 ' + this.save.unlocked + ' 关',
    { act: 'start-continue', bg: '#43a047', color: '#ffffff', border: '#43a047', size: 34 });
  var size = 84, gap = 16;
  var x0 = (LW - (7 * size + 6 * gap)) / 2;
  var y0 = 400;
  for (var n = 1; n <= Levels.TOTAL_LEVELS; n++) {
    var col = (n - 1) % 7;
    var row = Math.floor((n - 1) / 7);
    var x = x0 + col * (size + gap);
    var y = y0 + row * (size + gap);
    var unlocked = n <= this.save.unlocked;
    var stars = this.save.stars[n] || 0;
    ctx.save();
    rr(ctx, x, y, size, size, 14);
    ctx.fillStyle = unlocked ? '#ffffff' : '#e0e0e0';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = unlocked ? '#7fb069' : '#bbbbbb';
    ctx.stroke();
    ctx.fillStyle = unlocked ? '#2e7d32' : '#999999';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(n), x + size / 2, y + size / 2 - (stars > 0 ? 10 : 0));
    if (stars > 0) {
      ctx.fillStyle = '#f2b705';
      ctx.font = '22px sans-serif';
      var s = '';
      for (var k = 0; k < stars; k++) s += '★';
      ctx.fillText(s, x + size / 2, y + size - 16);
    }
    ctx.restore();
    if (unlocked) this.zones.push({ x: x, y: y, w: size, h: size, act: 'start-level', arg: n });
    else this.zones.push({ x: x, y: y, w: size, h: size, act: 'start-level', arg: n });
  }
  this.button(ctx, (LW - 220) / 2, y0 + 3 * (size + gap) + 30, 220, 64, '玩法说明',
    { act: 'btn-help', bg: '#ffffff' });
  ctx.save();
  ctx.fillStyle = '#999999';
  ctx.font = '24px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('点一点，消一消，放松一下', LW / 2, this.LH - 40);
  ctx.restore();
};

Game.prototype.dim = function (ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(0, 0, LW, this.LH);
  ctx.restore();
};

Game.prototype.panel = function (ctx, w, h) {
  var x = (LW - w) / 2;
  var y = (this.LH - h) / 2;
  ctx.save();
  rr(ctx, x, y, w, h, 24);
  ctx.fillStyle = '#fffdf4';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#7fb069';
  ctx.stroke();
  ctx.restore();
  return { x: x, y: y, w: w, h: h };
};

Game.prototype.drawWin = function (ctx) {
  this.dim(ctx);
  var p = this.panel(ctx, 600, 480);
  var cx = p.x + p.w / 2;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#2e7d32';
  ctx.font = 'bold 48px sans-serif';
  ctx.fillText(this.level >= Levels.TOTAL_LEVELS ? '通关全部 21 关！' : '恭喜过关！', cx, p.y + 70);
  ctx.fillStyle = '#f2b705';
  ctx.font = '56px sans-serif';
  var s = '';
  for (var i = 0; i < this.starsEarned; i++) s += '★';
  for (var j = this.starsEarned; j < 3; j++) s += '☆';
  ctx.fillText(s, cx, p.y + 150);
  ctx.fillStyle = '#555555';
  ctx.font = '30px sans-serif';
  ctx.fillText('第 ' + this.level + ' 关完成  ·  用时 ' + fmtTime(this.winTime), cx, p.y + 225);
  ctx.restore();
  if (this.level < Levels.TOTAL_LEVELS) {
    this.button(ctx, p.x + 50, p.y + 300, 230, 68, '下一关', { act: 'overlay-next', bg: '#43a047', color: '#ffffff', border: '#43a047' });
    this.button(ctx, p.x + 320, p.y + 300, 230, 68, '再玩一次', { act: 'overlay-retry' });
  } else {
    this.button(ctx, p.x + 185, p.y + 300, 230, 68, '再玩一次', { act: 'overlay-retry' });
  }
  this.button(ctx, p.x + 185, p.y + 388, 230, 68, '回主页', { act: 'overlay-home' });
};

Game.prototype.drawLose = function (ctx) {
  this.dim(ctx);
  var p = this.panel(ctx, 600, 420);
  var cx = p.x + p.w / 2;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#c62828';
  ctx.font = 'bold 48px sans-serif';
  ctx.fillText('卡槽满啦', cx, p.y + 80);
  ctx.fillStyle = '#555555';
  ctx.font = '30px sans-serif';
  ctx.fillText('差一点就过关了，再试一次吧', cx, p.y + 150);
  ctx.restore();
  this.button(ctx, p.x + 50, p.y + 220, 230, 68, '重新玩', { act: 'overlay-retry', bg: '#43a047', color: '#ffffff', border: '#43a047' });
  this.button(ctx, p.x + 320, p.y + 220, 230, 68, '回主页', { act: 'overlay-home' });
};

Game.prototype.drawHelp = function (ctx) {
  this.dim(ctx);
  var p = this.panel(ctx, 640, 620);
  var cx = p.x + p.w / 2;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#2e7d32';
  ctx.font = 'bold 42px sans-serif';
  ctx.fillText('玩法说明', cx, p.y + 60);
  ctx.fillStyle = '#444444';
  ctx.font = '28px sans-serif';
  ctx.textAlign = 'left';
  var lines = [
    '点一张没被压住的水果牌，',
    '它会进入上方卡槽；',
    '3 张相同水果自动消除；',
    '卡槽 7 格，塞满即失败。',
    '',
    '道具（每关各 3 次）：',
    '撤销：收回上一步；',
    '洗牌：打乱剩余牌的图案；',
    '移出：把卡槽的牌暂存，',
    '点一下暂存牌可以放回卡槽。',
    '',
    '共 21 关，越往后牌越多、',
    '种类越多、层数越多，难度递增。'
  ];
  var y = p.y + 115;
  for (var i = 0; i < lines.length; i++) {
    if (lines[i] !== '') ctx.fillText(lines[i], p.x + 48, y);
    y += 36;
  }
  ctx.restore();
  this.button(ctx, p.x + (p.w - 220) / 2, p.y + p.h - 96, 220, 64, '知道了',
    { act: 'overlay-close', bg: '#43a047', color: '#ffffff', border: '#43a047' });
};

// ---------- 启动 ----------
var game = new Game();
module.exports = game;
