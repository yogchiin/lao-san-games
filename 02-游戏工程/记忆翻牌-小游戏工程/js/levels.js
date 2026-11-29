// js/levels.js —— 三档难度配置（与 H5 原版完全一致）
// 简单 12 张牌（6 对，4 列），标准 16 张牌（8 对，4 列），困难 20 张牌（10 对，5 列）。
// preview：开局预览时长（毫秒），难度越高预览越短。

var LEVELS = {
  easy:   { key: 'easy',   name: '简单', pairs: 6,  cols: 4, preview: 1600 },
  normal: { key: 'normal', name: '标准', pairs: 8,  cols: 4, preview: 1400 },
  hard:   { key: 'hard',   name: '困难', pairs: 10, cols: 5, preview: 1200 }
};

var ORDER = ['easy', 'normal', 'hard'];

function getConfig(key) {
  return LEVELS[key] || LEVELS.easy;
}

module.exports = { LEVELS: LEVELS, ORDER: ORDER, getConfig: getConfig };
