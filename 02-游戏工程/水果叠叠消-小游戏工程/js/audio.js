// js/audio.js —— 音效全部用代码合成（WebAudio 振荡器），不用任何音频文件
// 小游戏环境没有 DOM，所有声音都由 wx.createWebAudioContext 实时合成；
// 不支持时静默跳过，游戏照常进行。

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
  toggle: function () {
    enabled = !enabled;
    return enabled;
  },
  click: function () { if (enabled) tone(440, 0.06, 'sine', 0.1); },
  pick: function () { if (enabled) tone(660, 0.08, 'sine', 0.14); },
  match: function () {
    if (!enabled) return;
    tone(523, 0.1, 'sine', 0.16);
    tone(784, 0.14, 'sine', 0.16, 0.08);
    vibrate();
  },
  win: function () {
    if (!enabled) return;
    tone(523, 0.12, 'sine', 0.16);
    tone(659, 0.12, 'sine', 0.16, 0.1);
    tone(784, 0.12, 'sine', 0.16, 0.2);
    tone(1047, 0.22, 'sine', 0.18, 0.3);
  },
  lose: function () {
    if (!enabled) return;
    tone(392, 0.15, 'sine', 0.14);
    tone(330, 0.15, 'sine', 0.14, 0.12);
    tone(262, 0.28, 'sine', 0.14, 0.24);
  }
};

module.exports = AudioFX;
