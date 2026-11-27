"use strict";

/* ========== 基础工具 ========== */
const $ = (id) => document.getElementById(id);
const clamp = (v) => Math.max(0, Math.min(100, v));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

function fmtDur(ms) {
  const m = Math.floor(ms / 60000);
  if (m < 1) return "不到 1 分钟";
  const h = Math.floor(m / 60);
  return h > 0 ? `${h} 小时 ${m % 60} 分` : `${m} 分钟`;
}
function nowHM() {
  return new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
}

/* ========== 游戏状态 ========== */
const SAVE_KEY = "tab-cat-save-v1";
const TICK_MS = 5000;
const state = {
  fed: 80,      // 饱食度 0~100
  mood: 90,     // 心情 0~100
  love: 0,      // 亲密度（只增不减）
  fish: 20,     // 小鱼干
  lastSeen: Date.now(),
  name: "橘座",
  ballX: 200,
  muted: false,
  weather: "clear",
  weatherUntil: 0,
  coat: "orange",
  coats: ["orange"],
  diary: [],
  staySec: 0,
  joinAt: Date.now(),
  stats: { pet: 0, feed: 0, play: 0, hug: 0 },
  toys: [],
  ach: [],
  flags: {}
};

/* ========== 台词库 ========== */
const PURR = ["呼噜呼噜……", "喵呜~", "蹭蹭你。", "尾巴摇得好开心。"];
const EAT = ["啊呜，真香！", "这条鱼不错喵。", "吃饱才有力气拆家。"];
const LONELY = ["喵……理理我嘛。", "好无聊，逗猫棒呢？", "你是不是忘了这里有一只猫？"];
const HUNGRY = ["肚子好饿……小鱼干呢？🐟", "饿到能吃下一头牛（才怪）。", "再不喂我，我就咬数据线！"];

/* ========== 等待文案（按离开时长分级随机） ========== */
const AWAY_SHORT = [
  "才 {dur} 就回来了？本喵勉为其难再理你一下。",
  "你离开了 {dur}。{name}刚找了个舒服的姿势，就听到你回来了。",
  "{dur} 不见，{name}的尾巴摇了一下——就一下。",
  "趁你不在的 {dur}，{name}把你的笔从桌上推了下去。"
];
const AWAY_MID = [
  "你离开了 {dur}。{name}在窗边趴了一会儿，又去门口转了一圈。",
  "{dur} 里，{name}睡了三觉，每觉都梦到你（大概）。",
  "你不在的 {dur}，{name}对着你的空椅子叫了两声。",
  "{dur} 过去，猫粮碗见底，{name}开始思考猫生。"
];
const AWAY_LONG = [
  "你离开了 {dur}。{name}一直趴在窗边等你。",
  "整整 {dur}……{name}把你的拖鞋叼进了自己的窝。",
  "你不在的 {dur}，{name}望着门口，望成了一座橘色的雕塑。",
  "过了 {dur}，{name}已经学会自己开罐头了（并没有）。"
];
const BACK_LINES = [
  "欢迎回来！你走了 {dur}，{name}想你了。",
  "才 {dur} 不见，快摸摸本喵。",
  "哼，去了 {dur} 这么久。……好吧，蹭蹭你。",
  "{name}把这 {dur} 用来认真掉毛了，快收拾。"
];
const HELLO_LINES = [
  "欢迎回来，{name}抬头看了你一眼。",
  "{name}正在打盹，听到动静竖起了耳朵。",
  "{name}甩了甩尾巴，给你让了个位置。"
];
function fillLine(tpl, awayMs) {
  return tpl.replaceAll("{dur}", fmtDur(awayMs)).replaceAll("{name}", state.name);
}
function awayLine(awayMs) {
  const min = awayMs / 60000;
  const pool = min >= 480 ? AWAY_LONG : min >= 60 ? AWAY_MID : AWAY_SHORT;
  return fillLine(pick(pool), awayMs);
}
function backLine(awayMs) {
  return fillLine(pick(BACK_LINES), awayMs);
}

/* ========== 反馈 ========== */
function say(text) {
  $("bubble").textContent = text;
  const li = document.createElement("li");
  const time = document.createElement("time");
  time.textContent = nowHM();
  const span = document.createElement("span");
  span.textContent = text;
  li.append(time, span);
  $("log").prepend(li);
  while ($("log").children.length > 6) $("log").lastChild.remove();
}

function floatEmoji(emoji) {
  const el = document.createElement("div");
  el.className = "floaty";
  el.textContent = emoji;
  el.style.left = 35 + Math.random() * 35 + "%";
  el.style.bottom = 42 + Math.random() * 12 + "%";
  $("stage").appendChild(el);
  setTimeout(() => el.remove(), 1400);
}

let catTimer = null;
function setCatState(cls, durationMs) {
  const cat = $("cat");
  cat.classList.remove("happy", "eating", "miss", "angry", "act-yawn", "act-stretch", "act-knead", "act-look", "act-flick");
  if (cls) cat.classList.add(cls);
  clearTimeout(catTimer);
  if (cls && durationMs) catTimer = setTimeout(() => cat.classList.remove(cls), durationMs);
}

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

/* ========== 渲染 ========== */
const LEVELS = [
  [0, "Lv.1 初来乍到"], [30, "Lv.2 有点熟了"], [80, "Lv.3 橘猫室友"],
  [160, "Lv.4 心有灵犀"], [300, "Lv.5 形影不离"]
];
function levelName() {
  let name = LEVELS[0][1];
  for (const [need, text] of LEVELS) if (state.love >= need) name = text;
  return name;
}
var lastLevel = "";
function render() {
  $("bar-fed").style.width = state.fed + "%";
  $("bar-mood").style.width = state.mood + "%";
  $("val-fed").textContent = Math.round(state.fed);
  $("val-mood").textContent = Math.round(state.mood);
  $("fish").textContent = Math.floor(state.fish);
  $("love").textContent = Math.round(state.love);
  $("level").textContent = levelName();
  $("btn-feed").disabled = state.fish < 5;
  const lv = levelName();
  if (lastLevel && lv !== lastLevel) celebrate(lv);
  lastLevel = lv;
  renderName();
  renderShop();
  renderCoats();
  renderDiary();
  checkAch();
}

/* ========== 互动 ========== */
const lastAct = { pet: 0, ball: 0, hug: 0 };
function actOK(key, gapMs) {
  if (Date.now() - lastAct[key] < gapMs) return false;
  lastAct[key] = Date.now();
  return true;
}

/* 点按钮或直接点猫本体都能摸头，连点有彩蛋 */
let comboCount = 0;
let comboTimer = null;
function pet() {
  if (!actOK("pet", 350)) return;
  state.mood = clamp(state.mood + 8);
  state.love += 1;
  state.stats.pet += 1;
  comboCount += 1;
  clearTimeout(comboTimer);
  comboTimer = setTimeout(() => { comboCount = 0; }, 1600);
  setCatState("petted", 700);
  playSound("purr");
  floatEmoji("❤️");
  if (comboCount >= 3) {
    state.love += 2;
    floatEmoji("💖");
    say(pick(COMBO));
  } else {
    say(pick(PURR));
  }
  render(); save();
}
$("btn-pet").addEventListener("click", pet);
$("cat-wrap").addEventListener("click", () => {
  if (hugFired) { hugFired = false; return; }
  pet();
});

$("btn-feed").addEventListener("click", () => {
  if (state.fish < 5) return;
  state.fish -= 5;
  state.stats.feed += 1;
  state.fed = clamp(state.fed + 25);
  state.mood = clamp(state.mood + 5);
  state.love += 1;
  setCatState("eating", 2200);
  playSound("crunch");
  floatEmoji("🐟");
  say(pick(EAT));
  setTimeout(() => {
    floatEmoji("🦴");
    say("嗝~ 吃得好满足。");
  }, 2300);
  render(); save();
});

$("btn-play").addEventListener("click", startPlay);

$("btn-reset").addEventListener("click", () => {
  if (confirm("确定重置存档吗？猫会忘记和你的一切。")) {
    localStorage.removeItem(SAVE_KEY);
    location.reload();
  }
});

/* ========== 存档与离线结算 ========== */
function save() {
  state.lastSeen = Date.now();
  localStorage.setItem(SAVE_KEY, JSON.stringify(state));
}
function load() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    Object.assign(state, data);
    state.stats = Object.assign({ pet: 0, feed: 0, play: 0, hug: 0 }, data.stats);
    state.toys = Array.isArray(data.toys) ? data.toys : [];
    state.ach = Array.isArray(data.ach) ? data.ach : [];
    state.flags = Object.assign({}, data.flags);
    state.ballX = Number.isFinite(data.ballX) ? data.ballX : 200;
    if (!WEATHERS.includes(state.weather)) state.weather = "clear";
    if (!Number.isFinite(state.weatherUntil)) state.weatherUntil = 0;
    const coatIds = COATS.map((c) => c.id);
    state.coats = Array.isArray(data.coats) ? [...new Set(data.coats.filter((id) => coatIds.includes(id)))] : [];
    if (!state.coats.includes("orange")) state.coats.unshift("orange");
    if (typeof state.coat !== "string" || !state.coats.includes(state.coat)) state.coat = "orange";
    state.diary = Array.isArray(data.diary)
      ? data.diary
          .filter((e) => e && typeof e.text === "string" && Number.isFinite(e.t) && e.t > 0 && e.t <= Date.now() + 86400000)
          .slice(0, 30)
          .map((e) => ({ t: e.t, text: e.text.slice(0, 40) }))
      : [];
    state.staySec = Number.isFinite(data.staySec) ? Math.min(Math.max(0, data.staySec), 1e9) : 0;
    state.joinAt = Number.isFinite(data.joinAt) && data.joinAt > 0 && data.joinAt <= Date.now() ? data.joinAt : Date.now();
    return true;
  } catch (e) {
    return false;
  }
}
function settleOffline() {
  const awayMs = Math.min(Date.now() - state.lastSeen, 8 * 3600 * 1000);
  if (awayMs < 30000) return false;
  const awayMin = awayMs / 60000;
  state.fish += awayMin * 0.35;
  state.fed = clamp(state.fed - awayMin * 0.2);
  state.mood = clamp(state.mood - awayMin * 0.15);
  if (awayMin >= 480) state.flags.longaway = true;
  say(awayLine(awayMs));
  setCatState("miss", 3000);
  return true;
}

/* ========== 标签页切走 / 回来 ========== */
const TITLE = "云养猫 · 标签页里住着一只猫";
let hiddenAt = 0;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    hiddenAt = Date.now();
    applyTitle();
  } else {
    applyTitle();
    const awayMs = Date.now() - hiddenAt;
    if (hiddenAt && awayMs > 15000) {
      state.mood = clamp(state.mood - Math.min((awayMs / 60000) * 0.2, 10));
      setCatState("miss", 2500);
      floatEmoji("🥺");
      say(backLine(awayMs));
      render(); save();
    }
  }
});

/* ========== 天气系统 ========== */
const WEATHERS = ["clear", "rain", "snow", "wind"];
const WEATHER_LINES = {
  clear: ["天晴了，阳光挪到了地板上。", "窗外有鸟叫，{name}竖起了耳朵。"],
  rain: ["下雨了，{name}盯着玻璃上的水珠。", "雨声好适合睡觉，{name}打了个哈欠。"],
  snow: ["下雪了！{name}的鼻子贴上玻璃。", "雪花落在窗台上，{name}想伸手抓。"],
  wind: ["风好大，窗帘在跳舞。", "{name}的毛被风吹成了中分。"]
};
function nextWeatherAt() {
  return Date.now() + (2 + Math.random() * 3) * 60000;
}
function renderWeatherParticles() {
  const box = $("weather");
  box.textContent = "";
  box.className = "weather " + state.weather;
  const counts = { clear: 0, rain: 12, snow: 10, wind: 6 };
  const n = counts[state.weather] || 0;
  for (let i = 0; i < n; i++) {
    const p = document.createElement("i");
    p.style.left = Math.round(Math.random() * 100) + "%";
    if (state.weather === "wind") p.style.top = 15 + Math.round(Math.random() * 60) + "%";
    p.style.animationDelay = (-Math.random() * 4).toFixed(2) + "s";
    p.style.animationDuration = (1.6 + Math.random() * 1.6).toFixed(2) + "s";
    box.appendChild(p);
  }
}
function applyWeather(firstLoad) {
  $("stage").dataset.weather = state.weather;
  renderWeatherParticles();
  if (!firstLoad) say(fillLine(pick(WEATHER_LINES[state.weather]), 0));
}
function rollWeather() {
  let next = pick(WEATHERS);
  if (next === state.weather) next = WEATHERS[(WEATHERS.indexOf(next) + 1) % WEATHERS.length];
  state.weather = next;
  state.weatherUntil = nextWeatherAt();
}
function weatherTick() {
  if (Date.now() < state.weatherUntil) return false;
  rollWeather();
  applyWeather(false);
  return true;
}

/* ========== 时间推进 ========== */
function tick() {
  const weatherChanged = weatherTick();
  if (new Date().getHours() < 4) state.flags.nightowl = true;
  state.fed = clamp(state.fed - 0.8);
  state.mood = clamp(state.mood - (state.fed <= 25 ? 1.2 : 0.5));
  if (!document.hidden) {
    state.fish += state.weather === "rain" ? 0.42 : 0.35;
    state.love += 0.2;
    state.staySec += 5;
  }
  if (weatherChanged) {
    // 天气台词独占气泡，本 tick 不再抱怨
  } else if (state.fed <= 25 && Math.random() < 0.3) say(pick(HUNGRY));
  else if (state.mood <= 25 && Math.random() < 0.25) say(pick(LONELY));
  else if (state.mood > 85 && Math.random() < 0.15) floatEmoji("✨");
  render(); save();
}
setInterval(tick, TICK_MS);

/* ========== 眨眼与视线跟随 ========== */
function scheduleBlink() {
  setTimeout(() => {
    const cat = $("cat");
    cat.classList.add("blink");
    setTimeout(() => cat.classList.remove("blink"), 160);
    scheduleBlink();
  }, 2500 + Math.random() * 4000);
}
scheduleBlink();

let gazeDX = 0;
let gazeDY = 0;
function renderPupils() {
  const night = $("stage").dataset.phase === "night";
  const t = `translate(${gazeDX * 5}px, ${gazeDY * 4}px) scaleX(${night ? 0.45 : 1})`;
  for (const p of document.querySelectorAll(".pupil")) p.style.transform = t;
  $("cat-look").style.setProperty("--gaze-rot", `${gazeDX * 4}deg`);
}
function updateGaze(e) {
  const rect = $("cat").getBoundingClientRect();
  if (!rect.width) return;
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height * 0.42;
  gazeDX = Math.max(-1, Math.min(1, (e.clientX - cx) / 260));
  gazeDY = Math.max(-1, Math.min(1, (e.clientY - cy) / 220));
  renderPupils();
}
document.addEventListener("mousemove", updateGaze);

/* ========== 随机小动作 ========== */
const IDLE_ACTS = [
  { cls: "act-yawn", ms: 1800 },
  { cls: "act-stretch", ms: 2300 },
  { cls: "act-knead", ms: 3000 },
  { cls: "act-look", ms: 2700 },
  { cls: "act-flick", ms: 1700 }
];
function scheduleIdle() {
  setTimeout(() => {
    if (spot === "floor" && !playMode && state.toys.includes("yarn") && !$("cat").classList.contains("eating") && Math.random() < 0.3) {
      rollBall();
      chaseBall();
      scheduleIdle();
      return;
    }
    if (new Date().getHours() < 4 && spot === "floor" && !playMode && Math.random() < 0.25) {
      zoomies();
      scheduleIdle();
      return;
    }
    const cat = $("cat");
    const act = pick(IDLE_ACTS);
    cat.classList.add(act.cls);
    setTimeout(() => {
      cat.classList.remove(act.cls);
      scheduleIdle();
    }, act.ms);
  }, 7000 + Math.random() * 9000);
}
scheduleIdle();

/* ========== 昼夜氛围 ========== */
function dayPhase() {
  const h = new Date().getHours();
  if (h >= 6 && h < 10) return "morning";
  if (h >= 10 && h < 17) return "day";
  if (h >= 17 && h < 19) return "dusk";
  return "night";
}
const NIGHT = ["夜深了，本喵精神正好。", "月亮好圆，适合跑酷。", "熬夜对皮肤不好，但对猫很好。"];
let phase = "";
function applyPhase(firstLoad) {
  const p = dayPhase();
  if (p === phase) return;
  phase = p;
  $("stage").dataset.phase = p;
  renderPupils();
  if (p === "night" && !firstLoad) say(pick(NIGHT));
}
applyPhase(true);
setInterval(() => applyPhase(false), 60000);

/* ========== 毛线球：滚动与追逐 ========== */
const ROLL_LINES = ["毛线球滚啊滚……", "{name}的眼睛跟着球转。", "骨碌碌——"];
const CATCH_LINES = ["{name}扑住毛线球，抱起来打滚。", "抓到了！{name}一脸得意。", "{name}用爪子拨了拨球，又把它推开。"];
let ballRot = 0;
let chaseTimer = null;
function applyBall() {
  const b = $("ball");
  b.style.setProperty("--x", `${state.ballX}px`);
  b.style.setProperty("--r", `${ballRot}deg`);
}
function clampBall() {
  const SW = $("stage").clientWidth;
  state.ballX = Math.min(state.ballX, Math.max(40, SW - 90));
}
function rollBall() {
  const SW = $("stage").clientWidth;
  const from = state.ballX;
  state.ballX = 40 + Math.random() * Math.max(40, SW - 130);
  ballRot += (state.ballX - from) * 1.4;
  applyBall();
}
function chaseBall() {
  if (playMode || spot !== "floor" || !state.toys.includes("yarn")) return;
  $("cat-wrap").style.transform = spotTransform("floor");
  clearTimeout(chaseTimer);
  chaseTimer = setTimeout(() => {
    if (spot !== "floor" || $("cat").classList.contains("eating")) return;
    setCatState("happy", 1800);
    floatEmoji("🧶");
    say(fillLine(pick(CATCH_LINES), 0));
  }, 750);
}
$("ball").addEventListener("click", () => {
  if (!actOK("ball", 400)) return;
  rollBall();
  playSound("meow");
  say(fillLine(pick(ROLL_LINES), 0));
  if (!$("cat").classList.contains("eating")) setCatState("happy", 1200);
  chaseBall();
});

/* ========== 逗猫棒小游戏 ========== */
const PLAY_MS = 15000;
const PLAY_START = "逗猫棒时间！移动鼠标，让{name}追上羽毛。";
let playMode = false;
let playScore = 0;
let featherX = 0;
let featherY = 0;
let playTimer = null;
let chaseInterval = null;
function featherTo(x, y) {
  featherX = x;
  featherY = y;
  const f = $("feather");
  f.style.setProperty("--fx", `${x}px`);
  f.style.setProperty("--fy", `${y}px`);
}
function catCenter() {
  const wrap = $("cat-wrap");
  const wr = wrap.getBoundingClientRect();
  const sr = $("stage").getBoundingClientRect();
  return [wr.left - sr.left + wr.width / 2, wr.top - sr.top + wr.height / 2];
}
function randomFeatherPos(minDist) {
  const SW = $("stage").clientWidth;
  const SH = $("stage").clientHeight;
  const [cx, cy] = catCenter();
  let best = [30, SH * 0.25];
  let bestD = -1;
  for (let i = 0; i < 12; i++) {
    const x = 30 + Math.random() * Math.max(30, SW - 90);
    const y = SH * (0.2 + Math.random() * 0.45);
    const d = Math.hypot(x + 13 - cx, y + 13 - cy);
    if (d >= minDist) return [x, y];
    if (d > bestD) { bestD = d; best = [x, y]; }
  }
  return best;
}
let catchLock = 0;
let catchBox = null;
function startPlay() {
  if (playMode) return;
  if (spot !== "floor") setSpot("floor", true);
  playMode = true;
  playScore = 0;
  catchLock = 0;
  catchBox = null;
  const f = $("feather");
  f.hidden = false;
  f.classList.add("on");
  $("cat-wrap").classList.add("chasing");
  $("stage").classList.add("playing");
  featherTo(...randomFeatherPos(180));
  say(fillLine(PLAY_START, 0));
  playSound("meow");
  clearInterval(chaseInterval);
  stopZoomies();
  clearTimeout(playTimer);
  chaseInterval = setInterval(chaseStep, 120);
  playTimer = setTimeout(endPlay, PLAY_MS);
}
function chaseStep() {
  if (!playMode) return;
  const wrap = $("cat-wrap");
  // 定位用布局原点（transform 相对布局位置），判分用视觉中心（含 transform）
  const lx = wrap.offsetLeft + wrap.offsetWidth / 2;
  const ly = wrap.offsetTop + wrap.offsetHeight / 2;
  const tx = featherX + 13;
  const ty = featherY + 13;
  wrap.style.transform = `translate(${tx - lx}px, ${Math.max(-70, Math.min(0, (ty - ly) * 0.5))}px) scale(1)`;
  const [vx, vy] = catCenter();
  const spread = catchBox ? Math.max(catchBox.x1 - catchBox.x0, catchBox.y1 - catchBox.y0) : 0;
  if (Date.now() > catchLock && spread >= 70 && Math.hypot(tx - vx, ty - vy) < 58) {
    catchLock = Date.now() + 450;
    catchBox = null;
    playScore += 1;
    floatEmoji("✨");
    playSound("meow");
    featherTo(...randomFeatherPos(140));
  }
}
function endPlay() {
  if (!playMode) return;
  playMode = false;
  clearInterval(chaseInterval);
  clearTimeout(playTimer);
  const f = $("feather");
  f.classList.remove("on");
  f.hidden = true;
  $("cat-wrap").classList.remove("chasing");
  $("stage").classList.remove("playing");
  const reward = Math.min(playScore, 15);
  state.fish += reward;
  state.love += Math.ceil(playScore / 2);
  state.mood = clamp(state.mood + 12);
  state.stats.play += 1;
  setCatState("happy", 1500);
  playSound("chime");
  say(`抓到 ${playScore} 次！奖励 ${reward} 小鱼干 🐟`);
  $("cat-wrap").style.transform = spotTransform("floor");
  render(); save();
}
$("stage").addEventListener("pointermove", (e) => {
  if (!playMode) return;
  const rect = $("stage").getBoundingClientRect();
  const x = Math.max(0, Math.min($("stage").clientWidth - 26, e.clientX - rect.left - 13));
  const y = Math.max($("stage").clientHeight * 0.18, Math.min($("stage").clientHeight - 84, e.clientY - rect.top - 13));
  if (!catchBox) {
    catchBox = { x0: x, x1: x, y0: y, y1: y };
  } else {
    catchBox.x0 = Math.min(catchBox.x0, x);
    catchBox.x1 = Math.max(catchBox.x1, x);
    catchBox.y0 = Math.min(catchBox.y0, y);
    catchBox.y1 = Math.max(catchBox.y1, y);
  }
  featherTo(x, y);
});

/* ========== 空间位置：窗台 / 地板 / 纸箱 ========== */
const SPOT_SCALE = { floor: 1, sill: 0.45, box: 0.5 };
function spotTransform(next) {
  const wrap = $("cat-wrap");
  const H = wrap.offsetHeight;
  const cx = wrap.offsetLeft + wrap.offsetWidth / 2;
  const bottom = wrap.offsetTop + H;
  if (next === "floor") {
    if (!state.toys.includes("yarn")) return "translate(0px, 0px) scale(1)";
    const b = $("ball");
    const SW = $("stage").clientWidth;
    const half = wrap.offsetWidth / 2;
    let dx = state.ballX + b.offsetWidth / 2 - cx;
    const minDx = half * 0.8 - cx;
    const maxDx = SW - half * 0.8 - cx;
    if (dx < minDx) dx = minDx;
    if (dx > maxDx) dx = maxDx;
    return `translate(${dx}px, 0px) scale(1)`;
  }
  const target = $(next === "sill" ? "zone-sill" : "zone-box");
  const s = SPOT_SCALE[next];
  const tCx = target.offsetLeft + target.offsetWidth / 2;
  const tBottom = target.offsetTop + target.offsetHeight;
  const scaledHalf = (H * (1 - s)) / 2;
  const sink = next === "box" ? -18 : 4;
  let dy = tBottom + sink - (bottom - scaledHalf);
  const minDy = 6 - (wrap.offsetTop + scaledHalf);
  if (dy < minDy) dy = minDy;
  return `translate(${tCx - cx}px, ${dy}px) scale(${s})`;
}
const SPOT_LINES = {
  sill: ["{name}跳上窗台，看外面的小鸟。", "{name}趴在窗台上，尾巴一晃一晃。"],
  box: ["{name}钻进纸箱，只露出一颗脑袋。", "纸箱是{name}的王座。"],
  floor: ["{name}跳回地板。", "{name}伸了个懒腰，回到老位置。"]
};
let spot = "floor";
let landTimer = null;
function setSpot(next, quiet) {
  if (playMode) return;
  if (next === spot) return;
  if (next === "box" && !state.toys.includes("box")) {
    say("还没有纸箱呢，去玩具小铺逛逛？");
    return;
  }
  spot = next;
  const cat = $("cat");
  cat.classList.remove("landing");
  clearTimeout(landTimer);
  clearTimeout(chaseTimer);
  stopZoomies();
  $("zone-box").classList.toggle("front", next === "box");
  $("stage").dataset.spot = next;
  $("cat-wrap").style.transform = spotTransform(next);
  landTimer = setTimeout(() => {
    cat.classList.add("landing");
    landTimer = setTimeout(() => cat.classList.remove("landing"), 500);
  }, 650);
  floatEmoji(next === "sill" ? "🐦" : next === "box" ? "📦" : "🐾");
  if (!quiet) say(fillLine(pick(SPOT_LINES[next]), 0));
}
$("zone-sill").addEventListener("click", () => setSpot("sill"));
$("zone-floor").addEventListener("click", () => setSpot("floor"));
$("zone-box").addEventListener("click", () => setSpot(spot === "box" ? "floor" : "box"));
window.addEventListener("resize", () => {
  clampBall();
  applyBall();
  if (playMode) {
    featherTo(Math.min(featherX, $("stage").clientWidth - 26), featherY);
    chaseStep();
    return;
  }
  $("cat-wrap").style.transform = spotTransform(spot);
});

/* ========== 玩具小铺 ========== */
const TOYS = [
  { id: "yarn", emoji: "🧶", name: "毛线球", cost: 30 },
  { id: "bear", emoji: "🧸", name: "玩偶小熊", cost: 60 },
  { id: "box", emoji: "📦", name: "神秘纸箱", cost: 100 }
];
function renderToys() {
  const holder = $("toy-line");
  holder.textContent = "";
  for (const id of state.toys) {
    const toy = TOYS.find((t) => t.id === id);
    if (!toy || toy.id === "box" || toy.id === "yarn") continue;
    const s = document.createElement("span");
    s.className = "toy-prop";
    s.textContent = toy.emoji;
    holder.appendChild(s);
  }
  $("zone-box").hidden = !state.toys.includes("box");
  $("ball").hidden = !state.toys.includes("yarn");
  applyBall();
}
function renderShop() {
  const shop = $("shop");
  shop.textContent = "";
  for (const toy of TOYS) {
    const owned = state.toys.includes(toy.id);
    const btn = document.createElement("button");
    btn.className = "shop-item" + (owned ? " owned" : "");
    const emoji = document.createElement("span");
    emoji.className = "toy-emoji";
    emoji.textContent = toy.emoji;
    const name = document.createElement("span");
    name.textContent = toy.name;
    const cost = document.createElement("small");
    cost.textContent = owned ? "已拥有" : `🐟 ${toy.cost}`;
    btn.append(emoji, name, cost);
    btn.disabled = owned || state.fish < toy.cost;
    btn.addEventListener("click", () => buyToy(toy));
    shop.appendChild(btn);
  }
  renderToys();
}
function buyToy(toy) {
  if (state.toys.includes(toy.id) || state.fish < toy.cost) return;
  state.fish -= toy.cost;
  state.toys.push(toy.id);
  state.mood = clamp(state.mood + 20);
  state.love += 3;
  setCatState("happy", 2200);
  floatEmoji(toy.emoji);
  logDiary(`购入玩具「${toy.name}」`);
  say(`${toy.name}到货！${state.name}兴奋地扑了上去。`);
  if (toy.id === "box") setTimeout(() => setSpot("box", true), 400);
  if (toy.id === "yarn") setTimeout(() => { rollBall(); chaseBall(); }, 400);
  renderShop(); render(); save();
}

/* ========== 毛色工坊 ========== */
const COATS = [
  { id: "orange", name: "橘猫", cost: 0, swatch: "#f6a44b" },
  { id: "black", name: "黑猫", cost: 120, swatch: "#4a4458" },
  { id: "white", name: "白猫", cost: 120, swatch: "#f4f1ec" },
  { id: "blue", name: "蓝猫", cost: 160, swatch: "#8fa3bf" },
  { id: "calico", name: "三花", cost: 200, swatch: "linear-gradient(135deg, #f6a44b 50%, #fff 50%)" }
];
function renderCoats() {
  const box = $("coats");
  box.textContent = "";
  for (const c of COATS) {
    const owned = state.coats.includes(c.id);
    const btn = document.createElement("button");
    btn.className = "coat-item" + (state.coat === c.id ? " on" : "");
    const dot = document.createElement("span");
    dot.className = "swatch";
    dot.style.background = c.swatch;
    const name = document.createElement("span");
    name.textContent = c.name;
    const cost = document.createElement("small");
    cost.textContent = state.coat === c.id ? "穿着中" : owned ? "已拥有" : `🐟 ${c.cost}`;
    btn.append(dot, name, cost);
    btn.disabled = state.coat === c.id || (!owned && state.fish < c.cost);
    btn.addEventListener("click", () => pickCoat(c));
    box.appendChild(btn);
  }
}
function pickCoat(c) {
  const owned = state.coats.includes(c.id);
  if (!owned) {
    if (state.fish < c.cost) return;
    state.fish -= c.cost;
    state.coats.push(c.id);
    playSound("chime");
    floatEmoji("🎨");
    say(`新毛色「${c.name}」到手！`);
  } else {
    playSound("meow");
    say(`换上「${c.name}」皮肤。`);
  }
  state.coat = c.id;
  $("cat").dataset.coat = c.id;
  if (!owned) logDiary(`购入毛色「${c.name}」`);
  setCatState("happy", 1200);
  renderCoats();
  render(); save();
}

/* ========== 成就图鉴 ========== */
const ACHS = [
  { id: "meet", name: "初次见面", desc: "和猫见面" },
  { id: "pet50", name: "摸头狂魔", desc: "摸头 50 次" },
  { id: "feed20", name: "合格铲屎官", desc: "喂食 20 次" },
  { id: "longaway", name: "不离不弃", desc: "离开一整夜后回来" },
  { id: "nightowl", name: "夜猫子", desc: "凌晨还在陪它" },
  { id: "hug10", name: "抱抱狂魔", desc: "抱抱 10 次" },
  { id: "konami", name: "彩蛋猎人", desc: "发现神秘代码" },
  { id: "maxlove", name: "形影不离", desc: "达到 Lv.5" }
];
function renderAch() {
  const list = $("ach-list");
  list.textContent = "";
  for (const a of ACHS) {
    const got = state.ach.includes(a.id);
    const li = document.createElement("li");
    if (got) li.className = "got";
    li.innerHTML = `<span>${got ? "🔓" : "🔒"}</span><b>${a.name}</b><em>${a.desc}</em>`;
    list.appendChild(li);
  }
}
function checkAch() {
  const done = {
    meet: true,
    pet50: state.stats.pet >= 50,
    feed20: state.stats.feed >= 20,
    longaway: state.flags.longaway === true,
    nightowl: state.flags.nightowl === true,
    hug10: state.stats.hug >= 10,
    konami: state.flags.konami === true,
    maxlove: levelName() === "Lv.5 形影不离"
  };
  let changed = false;
  for (const a of ACHS) {
    if (done[a.id] && !state.ach.includes(a.id)) {
      state.ach.push(a.id);
      if (a.id !== "meet") logDiary(`解锁成就「${a.name}」`);
      toast(`🏅 成就解锁：${a.name}`);
      floatEmoji("🏅");
      changed = true;
    }
  }
  if (changed) save();
  renderAch();
}

function toast(text) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = text;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

/* ========== 猫咪命名 ========== */
function renderName() {
  $("cat-name").textContent = `🐱 ${state.name} ✏️`;
}
$("cat-name").addEventListener("click", () => {
  const name = prompt("给猫起个名字：", state.name);
  if (name && name.trim()) {
    state.name = name.trim().slice(0, 8);
    renderName();
    logDiary(`改名为「${state.name}」`);
    say(`以后就叫「${state.name}」啦！`);
    save();
  }
});

/* ========== 陪伴日记 ========== */
function fmtStay() {
  const m = Math.floor(state.staySec / 60);
  return m >= 60 ? `${Math.floor(m / 60)} 小时 ${m % 60} 分` : `${m} 分钟`;
}
function logDiary(text) {
  state.diary.unshift({ t: Date.now(), text });
  state.diary = state.diary.slice(0, 30);
  renderDiary();
}
function renderDiary() {
  const list = $("diary");
  list.textContent = "";
  for (const e of state.diary.slice(0, 8)) {
    const li = document.createElement("li");
    const d = new Date(e.t);
    const time = document.createElement("time");
    time.textContent = `${d.getMonth() + 1}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    const span = document.createElement("span");
    span.textContent = e.text;
    li.append(time, span);
    list.appendChild(li);
  }
  $("stay-total").textContent = fmtStay();
  $("join-days").textContent = Math.floor((Date.now() - state.joinAt) / 86400000) + 1;
  $("stat-pet").textContent = state.stats.pet;
  $("stat-feed").textContent = state.stats.feed;
  $("stat-play").textContent = state.stats.play;
}

/* ========== 彩蛋包：抱抱 / 秘籍 / 凌晨跑酷 ========== */
const HUG_LINES = ["被抱起来了，{name}发出呼噜声。", "{name}把脑袋埋进你怀里。", "抱着抱着，{name}眯起了眼睛。"];
let hugTimer = null;
let hugFired = false;
$("cat-wrap").addEventListener("pointerdown", () => {
  hugFired = false;
  clearTimeout(hugTimer);
  hugTimer = setTimeout(() => {
    if (playMode || !actOK("hug", 1200)) return;
    hugFired = true;
    state.mood = clamp(state.mood + 10);
    state.love += 2;
    state.stats.hug += 1;
    setCatState("happy", 1600);
    const cat = $("cat");
    cat.classList.add("hugged");
    setTimeout(() => cat.classList.remove("hugged"), 1400);
    playSound("purr");
    floatEmoji("💕");
    say(fillLine(pick(HUG_LINES), 0));
    render(); save();
  }, 550);
});
for (const ev of ["pointerup", "pointerleave", "pointercancel"]) {
  $("cat-wrap").addEventListener(ev, () => clearTimeout(hugTimer));
}

const KONAMI = ["arrowup", "arrowup", "arrowdown", "arrowdown", "arrowleft", "arrowright", "arrowleft", "arrowright", "b", "a"];
let konamiIdx = 0;
document.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  konamiIdx = k === KONAMI[konamiIdx] ? konamiIdx + 1 : k === KONAMI[0] ? 1 : 0;
  if (konamiIdx === KONAMI.length) {
    konamiIdx = 0;
    secretRain();
  }
});
function secretRain() {
  state.fish += 50;
  state.mood = clamp(state.mood + 30);
  state.flags.konami = true;
  playSound("chime");
  setCatState("happy", 2400);
  confetti();
  logDiary("神秘代码生效，天降小鱼干雨");
  say("🎉 秘籍生效！下了一场小鱼干雨，+50 🐟");
  render(); save();
}

let zoomTimer = null;
function stopZoomies() {
  clearInterval(zoomTimer);
  $("cat-wrap").style.transition = "";
}
function zoomies() {
  const wrap = $("cat-wrap");
  const dx = Math.min(180, $("stage").clientWidth * 0.3);
  say(`凌晨 ${new Date().getHours()} 点，${state.name}突然开始跑酷！`);
  playSound("meow");
  wrap.style.transition = "transform 0.16s linear";
  clearInterval(zoomTimer);
  let n = 0;
  zoomTimer = setInterval(() => {
    if (playMode || spot !== "floor") {
      clearInterval(zoomTimer);
      wrap.style.transition = "";
      wrap.style.transform = spotTransform(spot);
      return;
    }
    n += 1;
    wrap.style.transform = `translate(${(n % 2 ? -1 : 1) * dx}px, ${n % 3 === 0 ? -40 : 0}px) scale(1)`;
    if (n >= 6) {
      clearInterval(zoomTimer);
      wrap.style.transition = "";
      wrap.style.transform = spotTransform("floor");
      floatEmoji("💫");
    }
  }, 160);
}

/* ========== 老板键 ========== */
const BOSS_TITLE = "Q4工作周报（第 48 周）- WPS 文字";
let bossOn = false;
function applyTitle() {
  if (bossOn) document.title = BOSS_TITLE;
  else if (document.hidden) document.title = "喵…（在等你）";
  else document.title = TITLE;
}
function toggleBoss() {
  bossOn = !bossOn;
  $("boss").hidden = !bossOn;
  setMasterMuted(bossOn || state.muted);
  applyTitle();
}
document.addEventListener("keydown", (e) => {
  // 依赖注册顺序：Konami 监听器先于本监听器，konamiIdx 读到的是更新后的值
  if (e.key === "Escape" || (e.key.toLowerCase() === "b" && konamiIdx < 8)) toggleBoss();
});

/* ========== 启动 ========== */
const isReturning = load();
clampBall();
if (!isReturning) logDiary(`初次见面，它叫「${state.name}」`);
const hadOffline = settleOffline();
render();
renderMute();
$("cat").dataset.coat = state.coat;
if (!state.weatherUntil) state.weatherUntil = nextWeatherAt();
else if (Date.now() >= state.weatherUntil) rollWeather();
applyWeather(true);
$("stage").dataset.spot = spot;
$("cat-wrap").style.transform = spotTransform("floor");
if (!isReturning) {
  say(`一只叫「${state.name}」的橘猫住进了你的标签页。`);
} else if (!hadOffline) say(fillLine(pick(HELLO_LINES), 0));

/* ========== 升级庆祝与彩蛋 ========== */
const COMBO = ["呼噜声震天响！", "再摸就要掉毛了啦。", "你是不是对谁都这样？……但我喜欢。"];
function confetti() {
  const colors = ["#ff9f6b", "#f2c14e", "#7bc47f", "#5aa9e6", "#ff9db0", "#b28c5e"];
  const fx = $("fx");
  for (let i = 0; i < 26; i++) {
    const bit = document.createElement("i");
    bit.className = "confetti";
    bit.style.left = Math.random() * 100 + "%";
    bit.style.background = pick(colors);
    bit.style.animationDelay = Math.random() * 0.5 + "s";
    fx.appendChild(bit);
    setTimeout(() => bit.remove(), 2400);
  }
}
function celebrate(lv) {
  playSound("chime");
  logDiary(`升级为「${lv}」`);
  say(`🎉 升级啦！现在是「${lv}」。`);
  floatEmoji("🎉");
  setCatState("happy", 2400);
  confetti();
}
