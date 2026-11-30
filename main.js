"use strict";

/* ========== 启动 ========== */
const isReturning = load();
clampBall();
if (!isReturning) logDiary(`初次见面，它叫「${state.name}」`);
const hadOffline = settleOffline();
renderToys();
render();
renderMute();
$("cat").dataset.coat = state.coat;
if (!state.weatherUntil) state.weatherUntil = nextWeatherAt();
else if (Date.now() >= state.weatherUntil) rollWeather();
applyWeather(true);
scheduleVisitor(true);
$("stage").dataset.spot = spot;
$("cat-wrap").style.transform = spotTransform("floor");
if (!isReturning) {
  say(`一只叫「${state.name}」的橘猫住进了你的标签页。`);
} else if (!hadOffline) say(fillLine(pick(HELLO_LINES), 0));
touchStreak(!isReturning || hadOffline);
