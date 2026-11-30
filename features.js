"use strict";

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
let shopItems;
function createShopItem(toy) {
  const button = document.createElement("button");
  button.className = "shop-item";
  const emoji = document.createElement("span");
  emoji.className = "toy-emoji";
  emoji.textContent = toy.emoji;
  const name = document.createElement("span");
  name.textContent = toy.name;
  const cost = document.createElement("small");
  button.append(emoji, name, cost);
  button.addEventListener("click", () => buyToy(toy));
  $("shop").appendChild(button);
  return { toy, button, cost };
}
function renderShop() {
  shopItems ??= TOYS.map(createShopItem);
  for (const { toy, button, cost } of shopItems) {
    const owned = state.toys.includes(toy.id);
    const label = owned ? "已拥有" : `🐟 ${toy.cost}`;
    const disabled = owned || state.fish < toy.cost;
    button.classList.toggle("owned", owned);
    if (cost.textContent !== label) cost.textContent = label;
    if (button.disabled !== disabled) button.disabled = disabled;
  }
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
  renderToys();
  render(); save();
}

/* ========== 毛色工坊 ========== */
const COATS = [
  { id: "orange", name: "橘猫", cost: 0, swatch: "#f6a44b" },
  { id: "black", name: "黑猫", cost: 120, swatch: "#4a4458" },
  { id: "white", name: "白猫", cost: 120, swatch: "#f4f1ec" },
  { id: "blue", name: "蓝猫", cost: 160, swatch: "#8fa3bf" },
  { id: "calico", name: "三花", cost: 200, swatch: "linear-gradient(135deg, #f6a44b 50%, #fff 50%)" }
];
let coatItems;
function createCoatItem(c) {
  const button = document.createElement("button");
  button.className = "coat-item";
  const dot = document.createElement("span");
  dot.className = "swatch";
  dot.style.background = c.swatch;
  const name = document.createElement("span");
  name.textContent = c.name;
  const cost = document.createElement("small");
  button.append(dot, name, cost);
  button.addEventListener("click", () => pickCoat(c));
  $("coats").appendChild(button);
  return { coat: c, button, cost };
}
function renderCoats() {
  coatItems ??= COATS.map(createCoatItem);
  for (const { coat: c, button, cost } of coatItems) {
    const owned = state.coats.includes(c.id);
    const selected = state.coat === c.id;
    const label = selected ? "穿着中" : owned ? "已拥有" : `🐟 ${c.cost}`;
    const disabled = selected || (!owned && state.fish < c.cost);
    button.classList.toggle("on", selected);
    if (cost.textContent !== label) cost.textContent = label;
    if (button.disabled !== disabled) button.disabled = disabled;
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
  { id: "visits10", name: "邻里之光", desc: "猫友来访 10 次" },
  { id: "streak3", name: "念念不忘", desc: "连续陪伴 3 天" },
  { id: "streak7", name: "一周常客", desc: "连续陪伴 7 天" },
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
    visits10: (state.flags.visits || 0) >= 10,
    streak3: state.streak >= 3,
    streak7: state.streak >= 7,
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
  if (changed || !$("ach-list").firstElementChild) renderAch();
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
  state.diary = [{ t: Date.now(), text }, ...state.diary.slice(0, 29)];
  renderDiaryEntries();
}
let renderedDiary;
function renderDiaryEntries() {
  if (renderedDiary === state.diary) return;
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
  renderedDiary = state.diary;
}
function renderDiary() {
  renderDiaryEntries();
  $("stay-total").textContent = fmtStay();
  $("join-days").textContent = Math.floor((Date.now() - state.joinAt) / 86400000) + 1;
  $("stat-pet").textContent = state.stats.pet;
  $("stat-feed").textContent = state.stats.feed;
  $("stat-play").textContent = state.stats.play;
}

/* ========== 猫友来访 ========== */
let visitorTimer = null;
let visitorLeave = null;
function setVisitorVisible(on) {
  $("visitor").toggleAttribute("hidden", !on);
}
function scheduleVisitor(firstDelay) {
  clearTimeout(visitorTimer);
  const wait = firstDelay ? 2 + Math.random() * 2 : 20 + Math.random() * 20;
  visitorTimer = setTimeout(showVisitor, wait * 60000);
}
function showVisitor() {
  if (playMode || bossOn || document.hidden) {
    visitorTimer = setTimeout(showVisitor, 60000);
    return;
  }
  setVisitorVisible(true);
  $("visitor").classList.add("peek");
  say("窗外有只猫在探头探脑……");
  clearTimeout(visitorLeave);
  visitorLeave = setTimeout(hideVisitor, 45000);
}
function hideVisitor() {
  setVisitorVisible(false);
  $("visitor").classList.remove("peek");
  scheduleVisitor(false);
}
$("visitor").addEventListener("click", () => {
  if ($("visitor").hasAttribute("hidden") || playMode || bossOn) return;
  const gift = 5 + Math.floor(Math.random() * 11);
  state.fish += gift;
  state.flags.visits = (state.flags.visits || 0) + 1;
  state.mood = clamp(state.mood + 8);
  playSound("meow");
  setCatState("happy", 1500);
  floatEmoji("💛");
  say(`猫友蹭了蹭${state.name}，留下了 ${gift} 条小鱼干！`);
  if ([1, 10, 50].includes(state.flags.visits)) {
    logDiary(`猫友第 ${state.flags.visits} 次来访，收获满满`);
  }
  clearTimeout(visitorLeave);
  hideVisitor();
  render(); save();
});

/* ========== 猫名片 ========== */
// 注意：此表与 COATS[].swatch、style.css 的 svg.cat[data-coat] 变量三处同步维护
const COAT_COLORS = {
  orange: ["#f6a44b", "#ffe0b8"],
  black: ["#4a4458", "#6b647d"],
  white: ["#f4f1ec", "#ffffff"],
  blue: ["#8fa3bf", "#b9c7db"],
  calico: ["#f6a44b", "#fff6ec"]
};
// 克隆 SVG 并注入 <style>：页面里毛色靠 CSS 变量，序列化后变量会失效，需展开成实色
function catImageSource() {
  const [fur, belly] = COAT_COLORS[state.coat] || COAT_COLORS.orange;
  const svg = $("cat").cloneNode(true);
  svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  svg.setAttribute("width", "220");
  svg.setAttribute("height", "210");
  // 去掉视线跟随的内联偏移，名片用稳定正视
  for (const p of svg.querySelectorAll(".pupil")) p.removeAttribute("style");
  const night = $("stage").dataset.phase === "night";
  const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
  style.textContent = `
    .fur{fill:${fur}} .belly{fill:${belly}} .pink{fill:#ff9db0} .dark{fill:#3a2e28}
    .eyeball{fill:#fff;stroke:#3a2e28;stroke-width:2.5} .glint{fill:#fff}
    .pupil{fill:#3a2e28;transform-box:fill-box;transform-origin:center${night ? ";transform:scaleX(0.45)" : ""}}
    .line{fill:none;stroke:${state.coat === "black" ? "#f4e9dc" : "#3a2e28"};stroke-width:4;stroke-linecap:round}
    .whisker{fill:none;stroke:#e0cbae;stroke-width:3;stroke-linecap:round}
    .tail{fill:none;stroke:${fur};stroke-width:18;stroke-linecap:round}
    .patch{display:${state.coat === "calico" ? "block" : "none"};fill:#fff}
    .patch.p-dark{fill:#4a4458}
    .eyes-happy,.blush,.fish-prop,.mouth-open{display:none}
    ${state.coat === "white" ? "svg{filter:drop-shadow(0 0 1.5px rgba(120,90,60,.55))}" : ""}
  `;
  svg.insertBefore(style, svg.firstChild);
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(svg));
}
function drawCardBase(ctx) {
  const g = ctx.createLinearGradient(0, 0, 640, 400);
  g.addColorStop(0, "#fff2dd");
  g.addColorStop(1, "#ffd9a8");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 640, 400);
  ctx.fillStyle = "#4a3f35";
  ctx.font = "bold 34px 'PingFang SC', 'Microsoft YaHei', sans-serif";
  ctx.fillText(state.name, 40, 76, 320);
  ctx.font = "18px 'PingFang SC', sans-serif";
  ctx.fillStyle = "#8a7a6a";
  const coatName = (COATS.find((c) => c.id === state.coat) || COATS[0]).name;
  ctx.fillText(`${levelName()} · ${coatName}`, 40, 110);
  const days = Math.floor((Date.now() - state.joinAt) / 86400000) + 1;
  ctx.fillText(`相识 ${days} 天 · 陪伴 ${fmtStay()} · 摸头 ${state.stats.pet} 次`, 40, 352);
  ctx.fillStyle = "#bfae99";
  ctx.font = "14px 'PingFang SC', sans-serif";
  ctx.fillText(`成就 ${state.ach.length}/${ACHS.length} · 云养猫 · 标签页里住着一只猫`, 40, 382);
}
function textOnlyCard() {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 400;
  drawCardBase(canvas.getContext("2d"));
  return canvas.toDataURL("image/png");
}
function showCard(dataUrl) {
  $("card-img").src = dataUrl;
  $("card-modal").hidden = false;
}
function generateCard() {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 400;
  drawCardBase(canvas.getContext("2d"));
  const img = new Image();
  img.onload = () => {
    try {
      canvas.getContext("2d").drawImage(img, 372, 64, 220, 210);
      showCard(canvas.toDataURL("image/png"));
    } catch (e) {
      showCard(textOnlyCard());
    }
  };
  img.onerror = () => showCard(textOnlyCard());
  img.src = catImageSource();
}
$("btn-card").addEventListener("click", () => {
  generateCard();
  playSound("chime");
  if (!state.flags.card) {
    state.flags.card = true;
    logDiary("给自己做了一张猫名片");
    save();
  }
});
$("btn-card-save").addEventListener("click", () => {
  const safe = (state.name || "猫").replace(/[\\/:*?"<>|]/g, "_") || "猫";
  const a = document.createElement("a");
  a.href = $("card-img").src;
  a.download = `${safe}的名片.png`;
  a.click();
});
$("btn-card-close").addEventListener("click", () => {
  $("card-modal").hidden = true;
});
$("card-modal").addEventListener("click", (e) => {
  if (e.target === $("card-modal")) $("card-modal").hidden = true;
});

/* ========== 老板键 ========== */
const BOSS_TITLE = "Q4工作周报（第 48 周）- WPS 文字";
let bossOn = false;
function applyTitle() {
  if (bossOn) document.title = BOSS_TITLE;
  else if (document.hidden) document.title = "喵…（在等你）";
  else document.title = TITLE;
}
const CAT_ICON = document.querySelector("link[rel=icon]").href;
const NEUTRAL_ICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect fill='%23f2f2f2' width='64' height='64' rx='8'/%3E%3Crect fill='%23fff' x='14' y='10' width='36' height='44' rx='3'/%3E%3Cg fill='%23b8b8b8'%3E%3Crect x='20' y='20' width='24' height='3'/%3E%3Crect x='20' y='28' width='24' height='3'/%3E%3Crect x='20' y='36' width='16' height='3'/%3E%3C/g%3E%3C/svg%3E";
function toggleBoss() {
  bossOn = !bossOn;
  $("boss").hidden = !bossOn;
  if (bossOn) $("card-modal").hidden = true;
  document.querySelector("link[rel=icon]").href = bossOn ? NEUTRAL_ICON : CAT_ICON;
  setMasterMuted(bossOn || state.muted);
  applyTitle();
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !bossOn && !$("card-modal").hasAttribute("hidden")) {
    $("card-modal").hidden = true;
    return;
  }
  // 依赖注册顺序：Konami 监听器先于本监听器，konamiIdx 读到的是更新后的值
  if (e.key === "Escape" || (e.key?.toLowerCase() === "b" && konamiIdx < 8)) toggleBoss();
});
