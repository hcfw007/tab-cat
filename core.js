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
  streak: 0,
  lastMeetDay: "",
  stats: { pet: 0, feed: 0, play: 0, hug: 0 },
  toys: [],
  ach: [],
  flags: {}
};

/* ========== 台词库 ========== */
const PURR = ["呼噜呼噜……", "喵呜~", "蹭蹭你。", "尾巴摇得好开心。", "你手心好暖，再摸五毛钱的。", "咕噜咕噜，幸福得像个小马达。"];
const EAT = ["啊呜，真香！", "这条鱼不错喵。", "吃饱才有力气拆家。", "小鱼干是世界上最好的东西，没有之一。", "吃完这条就减肥，真的。"];
const LONELY = ["喵……理理我嘛。", "好无聊，逗猫棒呢？", "你是不是忘了这里有一只猫？", "我已经盯着门口第三十七次了。", "再不理我，我就把桌上的东西都推下去。"];
const HUNGRY = ["肚子好饿……小鱼干呢？🐟", "饿到能吃下一头牛（才怪）。", "再不喂我，我就咬数据线！", "猫粮碗空得能当回音壁了。", "饿。很饿。非常饿。喵。"];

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
  "{name}甩了甩尾巴，给你让了个位置。",
  "你回来啦！{name}假装矜持了三秒。"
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
    state.streak = Number.isFinite(data.streak) ? Math.min(Math.max(0, Math.trunc(data.streak)), 9999) : 0;
    state.lastMeetDay = typeof data.lastMeetDay === "string" && /^\d{4}-\d{1,2}-\d{1,2}$/.test(data.lastMeetDay)
      ? data.lastMeetDay
      : "";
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

/* ========== 连续陪伴 ========== */
function ymd(d) {
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
function touchStreak(silent) {
  const now = new Date();
  const t = ymd(now);
  if (state.lastMeetDay === t) return;
  // 用日历日推算昨天，避免夏令时切换日的 23/25 小时误差
  const yStr = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  state.streak = state.lastMeetDay === yStr ? Math.min(state.streak + 1, 9999) : 1;
  state.lastMeetDay = t;
  const bonus = Math.min(state.streak * 5, 50);
  state.fish += bonus;
  if (state.streak >= 2) logDiary(`连续陪伴第 ${state.streak} 天`);
  if (!silent) say(`连续陪伴第 ${state.streak} 天！奖励 ${bonus} 小鱼干 🐟`);
  render(); save();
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
    touchStreak(false);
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
  touchStreak(false);
  render(); save();
}
setInterval(tick, TICK_MS);
