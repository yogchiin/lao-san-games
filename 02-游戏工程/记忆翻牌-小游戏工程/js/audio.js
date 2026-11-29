// js/audio.js —— 音效全部用代码合成（WebAudio 振荡器），不用任何音频文件
// 小游戏环境没有 DOM，所有声音都由 wx.createWebAudioContext 实时合成；
// 不支持时静默跳过，游戏照常进行。
// 音色与 H5 原版一致：翻牌 520Hz 三角波、配对 660→880Hz、失败 300Hz、胜利四音上行。

var actx = null;
var enabled = true;

function ensure() {
  if (actx) return actx;
  try {
    if (typeof wx !== 'undefined' && wx.createWebAudioContext) {
      actx = wx.createWebAudioContext();
    }
  } catch (e) {
    actx = null;
  }
  return actx;
}

function tone(freq, dur, type, vol, delay) {
  if (!enabled) return;
  var ac = ensure();
  if (!ac) return;
  try {
    var t0 = ac.currentTime + (delay || 0);
    var osc = ac.createOscillator();
    var gain = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol || 0.15, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  } catch (e) {
    // 合成失败不影响游戏
  }
}

function vibrate() {
  try {
    if (typeof wx !== 'undefined' && wx.vibrateShort) wx.vibrateShort({ type: 'light' });
  } catch (e) {}
}

var AudioFX = {
  isEnabled: function () { return enabled; },
  setEnabled: function (v) { enabled = !!v; },
  toggle: function () {
    enabled = !enabled;
    return enabled;
  },
  click: function () { tone(440, 0.06, 'sine', 0.1); },
  flip: function () { tone(520, 0.09, 'triangle', 0.08); },
  match: function () {
    tone(660, 0.12, 'sine', 0.12);
    tone(880, 0.16, 'sine', 0.12, 0.09);
    vibrate();
  },
  miss: function () { tone(300, 0.1, 'triangle', 0.06); },
  win: function () {
    tone(523, 0.22, 'sine', 0.13);
    tone(659, 0.22, 'sine', 0.13, 0.11);
    tone(784, 0.22, 'sine', 0.13, 0.22);
    tone(1047, 0.22, 'sine', 0.13, 0.33);
  }
};

module.exports = AudioFX;
