// js/fruits.js —— 水果图案全部用 canvas 手绘，不用任何外部图片素材
// 每个绘制函数接收 (ctx, cx, cy, r)，在以 (cx, cy) 为中心、半径 r 的圆内作画。
// 版权：全部为原创手绘图形，与任何现有游戏的美术素材无关。

var NAMES = {
  apple: '苹果',
  orange: '橙子',
  strawberry: '草莓',
  grape: '葡萄',
  banana: '香蕉',
  watermelon: '西瓜',
  lemon: '柠檬',
  peach: '桃子',
  cherry: '樱桃'
};

var TYPES = ['apple', 'orange', 'strawberry', 'grape', 'banana', 'watermelon', 'lemon', 'peach', 'cherry'];

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function leaf(ctx, x, y, r, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.ellipse(0, 0, r, r * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function stem(ctx, x, y, r) {
  ctx.strokeStyle = '#8d5a2b';
  ctx.lineWidth = Math.max(2, r * 0.12);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + r * 0.15, y - r * 0.5, x + r * 0.3, y - r * 0.7);
  ctx.stroke();
}

var DRAW = {
  apple: function (ctx, cx, cy, r) {
    ctx.fillStyle = '#e23b3b';
    circle(ctx, cx - r * 0.28, cy + r * 0.1, r * 0.58);
    circle(ctx, cx + r * 0.28, cy + r * 0.1, r * 0.58);
    ctx.fillStyle = '#f05656';
    circle(ctx, cx - r * 0.3, cy - r * 0.08, r * 0.3);
    stem(ctx, cx, cy - r * 0.35, r);
    ctx.fillStyle = '#58a34a';
    leaf(ctx, cx + r * 0.45, cy - r * 0.55, r * 0.42, -0.6);
  },
  orange: function (ctx, cx, cy, r) {
    ctx.fillStyle = '#f68b1f';
    circle(ctx, cx, cy, r * 0.85);
    ctx.fillStyle = '#f9a94e';
    circle(ctx, cx - r * 0.2, cy - r * 0.2, r * 0.4);
    ctx.fillStyle = '#e07b0e';
    circle(ctx, cx + r * 0.3, cy + r * 0.35, r * 0.1);
    circle(ctx, cx - r * 0.4, cy + r * 0.3, r * 0.08);
    stem(ctx, cx, cy - r * 0.8, r * 0.8);
    ctx.fillStyle = '#58a34a';
    leaf(ctx, cx + r * 0.4, cy - r * 0.85, r * 0.36, -0.5);
  },
  strawberry: function (ctx, cx, cy, r) {
    ctx.fillStyle = '#e8364f';
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.75, cy - r * 0.3);
    ctx.quadraticCurveTo(cx - r * 0.85, cy + r * 0.6, cx, cy + r * 0.9);
    ctx.quadraticCurveTo(cx + r * 0.85, cy + r * 0.6, cx + r * 0.75, cy - r * 0.3);
    ctx.quadraticCurveTo(cx, cy - r * 0.05, cx - r * 0.75, cy - r * 0.3);
    ctx.fill();
    ctx.fillStyle = '#3f9e4d';
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.7, cy - r * 0.35);
    ctx.lineTo(cx, cy - r * 0.05);
    ctx.lineTo(cx + r * 0.7, cy - r * 0.35);
    ctx.lineTo(cx + r * 0.4, cy - r * 0.7);
    ctx.lineTo(cx, cy - r * 0.5);
    ctx.lineTo(cx - r * 0.4, cy - r * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd9de';
    var seeds = [[-0.35, 0.25], [0.3, 0.3], [0, 0.55], [-0.45, 0.55], [0.45, 0.6], [-0.1, 0.1]];
    for (var i = 0; i < seeds.length; i++) {
      circle(ctx, cx + seeds[i][0] * r, cy + seeds[i][1] * r, r * 0.06);
    }
  },
  grape: function (ctx, cx, cy, r) {
    stem(ctx, cx, cy - r * 0.55, r);
    ctx.fillStyle = '#8e44ad';
    var pos = [[-0.35, -0.25], [0.35, -0.25], [0, -0.05], [-0.45, 0.25], [0.45, 0.25], [-0.2, 0.45], [0.2, 0.45], [0, 0.7]];
    for (var i = 0; i < pos.length; i++) {
      circle(ctx, cx + pos[i][0] * r, cy + pos[i][1] * r, r * 0.32);
    }
    ctx.fillStyle = '#b678d6';
    circle(ctx, cx - r * 0.35, cy - r * 0.3, r * 0.12);
    circle(ctx, cx + r * 0.1, cy - r * 0.05, r * 0.1);
    ctx.fillStyle = '#58a34a';
    leaf(ctx, cx + r * 0.5, cy - r * 0.6, r * 0.34, -0.7);
  },
  banana: function (ctx, cx, cy, r) {
    ctx.fillStyle = '#f7cf2e';
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.1, r * 0.95, Math.PI * 0.15, Math.PI * 0.85);
    ctx.arc(cx, cy - r * 0.55, r * 0.62, Math.PI * 0.85, Math.PI * 0.15, true);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#d9a91f';
    ctx.lineWidth = Math.max(2, r * 0.08);
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.55, cy - r * 0.05);
    ctx.quadraticCurveTo(cx, cy + r * 0.35, cx + r * 0.55, cy - r * 0.05);
    ctx.stroke();
    ctx.fillStyle = '#8d5a2b';
    circle(ctx, cx - r * 0.72, cy - r * 0.42, r * 0.1);
    circle(ctx, cx + r * 0.72, cy - r * 0.42, r * 0.1);
  },
  watermelon: function (ctx, cx, cy, r) {
    ctx.fillStyle = '#2f9e44';
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.15, r * 0.9, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f8f9e8';
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.15, r * 0.78, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f04444';
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.15, r * 0.62, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2b2b2b';
    circle(ctx, cx - r * 0.3, cy + r * 0.25, r * 0.07);
    circle(ctx, cx + r * 0.25, cy + r * 0.35, r * 0.07);
    circle(ctx, cx, cy + r * 0.5, r * 0.07);
  },
  lemon: function (ctx, cx, cy, r) {
    ctx.fillStyle = '#f5d90a';
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 0.85, r * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f5d90a';
    circle(ctx, cx - r * 0.85, cy, r * 0.16);
    circle(ctx, cx + r * 0.85, cy, r * 0.16);
    ctx.fillStyle = '#f9e95c';
    ctx.beginPath();
    ctx.ellipse(cx - r * 0.15, cy - r * 0.15, r * 0.5, r * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#58a34a';
    leaf(ctx, cx + r * 0.45, cy - r * 0.55, r * 0.32, -0.6);
  },
  peach: function (ctx, cx, cy, r) {
    ctx.fillStyle = '#ff9eb5';
    circle(ctx, cx - r * 0.25, cy + r * 0.05, r * 0.6);
    circle(ctx, cx + r * 0.25, cy + r * 0.05, r * 0.6);
    ctx.fillStyle = '#ffc2d1';
    circle(ctx, cx - r * 0.3, cy - r * 0.1, r * 0.3);
    ctx.strokeStyle = '#e87a95';
    ctx.lineWidth = Math.max(2, r * 0.08);
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.45);
    ctx.quadraticCurveTo(cx + r * 0.1, cy, cx, cy + r * 0.55);
    ctx.stroke();
    stem(ctx, cx, cy - r * 0.45, r);
    ctx.fillStyle = '#58a34a';
    leaf(ctx, cx + r * 0.45, cy - r * 0.55, r * 0.36, -0.5);
  },
  cherry: function (ctx, cx, cy, r) {
    ctx.strokeStyle = '#5a8a3c';
    ctx.lineWidth = Math.max(2, r * 0.1);
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.4, cy + r * 0.25);
    ctx.quadraticCurveTo(cx - r * 0.1, cy - r * 0.5, cx + r * 0.45, cy - r * 0.7);
    ctx.moveTo(cx + r * 0.35, cy + r * 0.3);
    ctx.quadraticCurveTo(cx + r * 0.4, cy - r * 0.3, cx + r * 0.45, cy - r * 0.7);
    ctx.stroke();
    ctx.fillStyle = '#d81f3c';
    circle(ctx, cx - r * 0.4, cy + r * 0.4, r * 0.48);
    circle(ctx, cx + r * 0.4, cy + r * 0.45, r * 0.48);
    ctx.fillStyle = '#f2607a';
    circle(ctx, cx - r * 0.55, cy + r * 0.25, r * 0.16);
    circle(ctx, cx + r * 0.25, cy + r * 0.3, r * 0.16);
  }
};

// 在 (cx, cy) 处按半径 r 画出指定水果
function draw(ctx, type, cx, cy, r) {
  var fn = DRAW[type];
  if (!fn) return;
  ctx.save();
  fn(ctx, cx, cy, r);
  ctx.restore();
}

module.exports = { TYPES: TYPES, NAMES: NAMES, draw: draw };
