"use strict";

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
let pendingGaze = null;
const gazeCat = $("cat");
const gazeHead = $("cat-look");
const gazePupils = gazeCat.querySelectorAll(".pupil");
function renderPupils() {
  const night = $("stage").dataset.phase === "night";
  const t = `translate(${gazeDX * 5}px, ${gazeDY * 4}px) scaleX(${night ? 0.45 : 1})`;
  for (const pupil of gazePupils) pupil.style.transform = t;
  gazeHead.style.setProperty("--gaze-rot", `${gazeDX * 4}deg`);
}
function updateGaze() {
  const { clientX, clientY } = pendingGaze;
  pendingGaze = null;
  const rect = gazeCat.getBoundingClientRect();
  if (!rect.width) return;
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height * 0.42;
  const dx = Math.max(-1, Math.min(1, (clientX - cx) / 260));
  const dy = Math.max(-1, Math.min(1, (clientY - cy) / 220));
  if (dx === gazeDX && dy === gazeDY) return;
  gazeDX = dx;
  gazeDY = dy;
  renderPupils();
}
document.addEventListener("mousemove", (event) => {
  if (!pendingGaze) requestAnimationFrame(updateGaze);
  pendingGaze = event;
});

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
$("btn-play").addEventListener("click", startPlay);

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
  const k = e.key?.toLowerCase();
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
