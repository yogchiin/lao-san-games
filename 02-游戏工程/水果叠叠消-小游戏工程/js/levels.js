// js/levels.js —— 21 关难度配置（逐关递增，越往后越难）
// 难度三要素：牌总数、图案种类数、层叠层数，全部随关数增长。
// 每关牌数必为 3 的倍数，保证每种图案都能成组消除。

var TOTAL_LEVELS = 21;

function getConfig(n) {
  if (n < 1) n = 1;
  if (n > TOTAL_LEVELS) n = TOTAL_LEVELS;
  var tiles = 36 + (n - 1) * 3; // 第 1 关 36 张，第 21 关 96 张
  var types = Math.min(4 + Math.floor((n - 1) / 3), 9); // 4 种起步，每 3 关加 1 种，上限 9 种
  var layers = Math.min(2 + Math.floor((n - 1) / 4), 6); // 2 层起步，每 4 关加 1 层，上限 6 层
  var cols = 5;
  var rows = 5;
  var par = 90 + n * 10; // 三星标准用时（秒），随关数放宽
  return { level: n, tiles: tiles, types: types, layers: layers, cols: cols, rows: rows, par: par };
}

module.exports = { TOTAL_LEVELS: TOTAL_LEVELS, getConfig: getConfig };
