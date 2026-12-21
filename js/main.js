/* main.js — Globo Rush modular optimized build */
"use strict";
/* ---------- [8] HUD ---------- */
const elEarnings = document.getElementById('earnings'),
      elDel      = document.getElementById('delivered'),
      elTime     = document.getElementById('shiftTime');
// [OPT] DOM-слоти створюються один раз





const hudCache = {e:null, d:null, t:null};
function updateHUD(){
  const e = formatPLN(earningsPLN);
  if(e !== hudCache.e){ elEarnings.textContent = e; hudCache.e = e; }
  const d = `${delivered}/${GOAL_DELIVERIES}`;
  if(d !== hudCache.d){ elDel.textContent = d; hudCache.d = d; }
  const t = formatTime(shiftT);
  if(t !== hudCache.t){ elTime.textContent = t; hudCache.t = t; }
}

/* ---------- [9] Main loop ---------- */
function togglePause(){
  paused = !paused;
  document.getElementById('pauseScreen').style.display = paused ? 'flex' : 'none';
}

document.getElementById('fsBtn').onclick = () => {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(err => console.log(err));
  } else {
    document.exitFullscreen();
  }
};

document.getElementById('pauseBtn').onclick = () => { if(running) togglePause(); };
document.getElementById('resumeBtn').onclick = togglePause;

let countdownInterval = null;
function startGameCountdown(){
  initAudio(); primeMp3();
  // Знімаємо фокус із кнопки, щоб стрілки/пробіл не натискали її повторно
  if(document.activeElement && document.activeElement.blur) document.activeElement.blur();
  if(countdownInterval !== null){ clearInterval(countdownInterval); countdownInterval = null; }
  running = false;
  paused = false;
  enemy.active = false;
  clearTouchButtons();
  document.getElementById('pauseScreen').style.display = 'none';
  document.getElementById('endScreen').style.display = 'none';
  document.getElementById('startScreen').style.display = 'none';
  document.getElementById('rotateWarning').style.display = 'none';

  const screen = document.getElementById('countdownScreen');
  const number = document.getElementById('countdownNumber');
  const caption = document.getElementById('countdownCaption');
  let seconds = 3;
  number.textContent = seconds;
  caption.textContent = 'GET READY!';
  screen.style.display = 'flex';
  playMp3(Math.random() < 0.5 ? startMp3 : startMp3Alt);

  countdownInterval = setInterval(() => {
    seconds--;
    if(seconds > 0){
      number.textContent = seconds;
      return;
    }
    clearInterval(countdownInterval);
    countdownInterval = null;
    screen.style.display = 'none';
    resetGame();
  }, 1000);
}

document.getElementById('restartBtn').onclick = startGameCountdown;
document.getElementById('playAgainBtn').onclick = startGameCountdown;
document.getElementById('startBtn').onclick = startGameCountdown;
document.getElementById('rotateSkipBtn').onclick = () => {
  document.getElementById('rotateWarning').style.display = 'none';
};
document.getElementById('fullScreenBtn').onclick = () => {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(err => {
      console.log(`Error attempting to enable fullscreen: ${err.message}`);
    });
  } else {
    if (document.exitFullscreen) {
      document.exitFullscreen();
    }
  }
};

// [OPT] Дебаунс resize
let resizeTimer = null;
function scheduleFitCanvas(){
  if(resizeTimer !== null) clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { resizeTimer = null; fitCanvas(); }, 100);
}
addEventListener('resize', scheduleFitCanvas);
addEventListener('orientationchange', () => setTimeout(fitCanvas, 120));
fitCanvas();

// Ініціалізація стану світу для рендеру під час таймера
rebuildLevelHeights();
Object.assign(P, {
  x: 150, y: GROUND_Y, vx: 0, vy: 0, facing: 1, onGround: true, standOn: null,
  animT: 0, coyote: 0, jumpBuf: 0, landT: 0, prevY: GROUND_Y, accelerating: false, boostT: 0
});
cp = {x: 150, y: GROUND_Y};
camX = 0;

/* fixpatch */
let fpsMode = 'auto', fpsCapMs = 0, lastRenderT = 0, nextRenderT = 0; /* fixpatch3 */
let last = performance.now(), acc = 0;
// [FIXJUMP] після повернення у вкладку не накручуємо накопичений час
document.addEventListener('visibilitychange', () => { last = performance.now(); acc = 0; });
let renderCount = 0, lastFpsUpdate = performance.now();
const fpsEl = document.getElementById('fpsCounter');
function frame(t){
  requestAnimationFrame(frame);
  const ft = Math.min((t - last)/1000, 0.1); last = t;
  if(running && !paused){
    acc += ft;
    // [FIXJUMP] не більше 5 кроків за кадр; залишок відкидаємо (без спіралі смерті)
    let nSteps = 0;
    while(running && acc >= STEP && nSteps < 5){ update(STEP); acc -= STEP; nSteps++; }
    if(!running || acc >= STEP) acc = 0;
  } else {
    muteScooterSound();
  }
  updateRainSound();
  if(fpsCapMs === 0 || t >= nextRenderT - 2){ if(fpsCapMs !== 0) nextRenderT = Math.max(nextRenderT + fpsCapMs, t); render(); renderCount++; }
  if(t - lastFpsUpdate >= 1000){
    if(fpsEl) fpsEl.textContent = renderCount + ' fps';
    renderCount = 0; lastFpsUpdate = t;
  }
}
// Не викликаємо resetGame() тут — він викликається в кінці відліку
running = false;
const startScreen = document.getElementById('startScreen');
startScreen.style.display = 'flex';
setTimeout(() => startScreen.classList.add('dimmed'), 50);

// Request landscape orientation on mobile
function requestLandscape() {
  if (screen.orientation && screen.orientation.lock) {
    screen.orientation.lock('landscape').catch(() => {});
  }
}

// Try to lock orientation on first user interaction
['click', 'touchstart'].forEach(evt => {
  document.addEventListener(evt, requestLandscape, { once: true });
});

requestAnimationFrame(frame);

/* fixpatch-settings */
let resumeAfter = false;
function applyMute(m){
  muted = m; lsSet('gr_mute', m ? '1' : '0');
  [pickupMp3, startMp3, startMp3Alt, noOrdersMp3, fallMp3, rainMp3A, rainMp3B].forEach(a => { if(a) a.muted = m; });
  if(AC){ (m ? AC.suspend() : AC.resume()).catch(() => {}); }
  const st = document.getElementById('sndToggle');
  if(st){ st.textContent = m ? 'ВИМК' : 'УВІМК'; st.classList.toggle('off', m); }
}
function applyShowFps(v){
  lsSet('gr_fpsvis', v ? '1' : '0');
  if(fpsEl) fpsEl.style.display = v ? 'block' : 'none';
  const ft = document.getElementById('fpsToggle');
  if(ft){ ft.textContent = v ? 'УВІМК' : 'ВИМК'; ft.classList.toggle('off', !v); }
}
function applyFpsMode(m){
  if(m !== '60' && m !== '120') m = 'auto';
  fpsMode = m;
  fpsCapMs = (m === '60') ? (1000 / 60) : 0; // 120 / AUTO — за частотою екрана
  lsSet('gr_fps', m);
}
function refreshSettingsUI(){
  document.querySelectorAll('.seg-btn').forEach(b => b.classList.toggle('active', b.dataset.fps === fpsMode));
}
function openSettings(){
  if(running && !paused){ paused = true; resumeAfter = true; }
  const sc = document.getElementById('settingsScreen'); if(sc) sc.hidden = false;
  refreshSettingsUI();
}
function closeSettings(){
  const sc = document.getElementById('settingsScreen'); if(sc) sc.hidden = true;
  if(resumeAfter){ paused = false; resumeAfter = false; }
}
function bindClick(id, fn){ const el = document.getElementById(id); if(el) el.addEventListener('click', fn); }
bindClick('settingsBtn', openSettings);
bindClick('settingsBtnHud', openSettings);
bindClick('settingsClose', closeSettings);
bindClick('sndToggle', () => applyMute(!muted));
bindClick('fpsToggle', () => applyShowFps(lsGet('gr_fpsvis') !== '1'));
bindClick('settingsReset', () => { applyFpsMode('auto'); applyMute(false); applyShowFps(false); refreshSettingsUI(); });
document.querySelectorAll('.seg-btn').forEach(b => b.addEventListener('click', () => { applyFpsMode(b.dataset.fps); refreshSettingsUI(); }));
addEventListener('keydown', e => {
  if(e.key === 'Escape'){ const sc = document.getElementById('settingsScreen'); if(sc && !sc.hidden) closeSettings(); }
});
applyFpsMode(lsGet('gr_fps') || 'auto');
applyMute(muted);
applyShowFps(lsGet('gr_fpsvis') === '1');
refreshSettingsUI();

/* fixpatch2: FPS-лічильник за замовчуванням вимкнено (ключ gr_fpsvis) */
