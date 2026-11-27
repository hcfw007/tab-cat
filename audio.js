"use strict";

/* ========== 声音合成（Web Audio，零资源文件） ========== */
let audioCtx = null;
let masterGain = null;
function ac() {
  if (state.muted || bossOn) return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state !== "running") audioCtx.resume().catch(() => {});
  return audioCtx.state === "running" ? audioCtx : null;
}
function master(ctx) {
  if (!masterGain) {
    masterGain = ctx.createGain();
    masterGain.gain.value = state.muted ? 0 : 1;
    masterGain.connect(ctx.destination);
  }
  return masterGain;
}
function setMasterMuted(muted) {
  if (masterGain && audioCtx) {
    masterGain.gain.setValueAtTime(muted ? 0 : 1, audioCtx.currentTime);
  }
}
function tone({ type = "sine", from = 440, to = 440, dur = 0.2, vol = 0.15, curve = "exp" }) {
  const ctx = ac();
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(1, from), t);
  if (curve === "exp") osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + dur);
  else osc.frequency.linearRampToValueAtTime(Math.max(1, to), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(master(ctx));
  osc.start(t);
  osc.stop(t + dur + 0.05);
}
function noiseBurst({ dur = 0.12, freq = 1200, q = 1.2, vol = 0.2 }) {
  const ctx = ac();
  if (!ctx) return;
  const t = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = freq;
  filter.Q.value = q;
  const g = ctx.createGain();
  g.gain.value = vol;
  src.connect(filter).connect(g).connect(master(ctx));
  src.start(t);
}
function sMeow() {
  const v = 0.95 + Math.random() * 0.1;
  tone({ type: "sawtooth", from: 620 * v, to: 320 * v, dur: 0.32, vol: 0.07 });
  tone({ type: "sine", from: 900 * v, to: 500 * v, dur: 0.28, vol: 0.05 });
}
function sPurr() {
  const ctx = ac();
  if (!ctx) return;
  const t = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * 1.2);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    last = (last + (Math.random() * 2 - 1) * 0.04) * 0.98;
    data[i] = last * 3;
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 340;
  const g = ctx.createGain();
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  lfo.frequency.value = 24;
  lfoGain.gain.value = 0.06;
  lfo.connect(lfoGain).connect(g.gain);
  g.gain.value = 0.12;
  src.connect(lp).connect(g).connect(master(ctx));
  src.start(t);
  lfo.start(t);
  lfo.stop(t + 1.2);
  tone({ type: "sine", from: 115, to: 95, dur: 1.1, vol: 0.05, curve: "lin" });
}
function sCrunch() {
  const v = 0.9 + Math.random() * 0.2;
  noiseBurst({ dur: 0.1, freq: 900 * v, q: 1.5, vol: 0.16 });
  setTimeout(() => noiseBurst({ dur: 0.09, freq: 700 * v, q: 1.5, vol: 0.13 }), 140);
  setTimeout(() => noiseBurst({ dur: 0.08, freq: 500 * v, q: 1.5, vol: 0.1 }), 280);
}
function sChime() {
  const v = 0.96 + Math.random() * 0.08;
  tone({ type: "sine", from: 660 * v, to: 660 * v, dur: 0.18, vol: 0.11, curve: "lin" });
  setTimeout(() => tone({ type: "sine", from: 880 * v, to: 880 * v, dur: 0.22, vol: 0.11, curve: "lin" }), 130);
  setTimeout(() => tone({ type: "sine", from: 1170 * v, to: 1170 * v, dur: 0.3, vol: 0.09, curve: "lin" }), 260);
}
const SOUNDS = { meow: sMeow, purr: sPurr, crunch: sCrunch, chime: sChime };
function playSound(name) {
  const fn = SOUNDS[name];
  if (fn) fn();
}
function renderMute() {
  const btn = $("btn-mute");
  btn.textContent = state.muted ? "🔇" : "🔊";
  btn.setAttribute("aria-pressed", String(state.muted));
  btn.setAttribute("aria-label", state.muted ? "开启声音" : "关闭声音");
}
$("btn-mute").addEventListener("click", () => {
  state.muted = !state.muted;
  renderMute();
  save();
  setMasterMuted(state.muted || bossOn);
  if (!state.muted) playSound("purr");
});
document.addEventListener("pointerup", () => ac(), { passive: true });
document.addEventListener("keydown", () => ac(), { once: true });
