/* audio.js — Globo Rush modular optimized build */
"use strict";
/* ---------- [2] Web Audio synth SFX ---------- */
/* fixpatch */
let AC = null;
function lsGet(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
function lsSet(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }
let muted = lsGet('gr_mute') === '1';
function initAudio(){
  if(!AC){
    try{ AC = new (window.AudioContext||window.webkitAudioContext)(); }catch(e){}
    if(AC && muted) AC.suspend().catch(()=>{});
  }
  if(AC && AC.state==='suspended' && !muted) AC.resume().catch(()=>{});
  if(AC) preloadMp3Buffers(); // [FIXJUMP]
}
function tone(freq, dur, type='square', vol=0.12, slide=0){
  if(!AC || muted || AC.state !== 'running') return; // [FIXJUMP] не копичимо вузли, поки контекст призупинений
  const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime;
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if(slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq+slide), t+dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t+dur);
  o.connect(g).connect(AC.destination); o.start(t); o.stop(t+dur+0.02);
}

const pickupMp3 = new Audio('assets/audio/opa_zakaz.mp3');
pickupMp3.preload = 'auto';
const startMp3 = new Audio('assets/audio/do_pracy_wszystko.mp3');
startMp3.preload = 'auto';
const startMp3Alt = new Audio('assets/audio/glovo_sila.mp3');
startMp3Alt.preload = 'auto';
const noOrdersMp3 = new Audio('assets/audio/nu_ego_nahuj.mp3');
noOrdersMp3.preload = 'auto';
const fallMp3 = new Audio('assets/audio/gandony.mp3');
fallMp3.preload = 'auto';
const rainMp3A = new Audio('assets/audio/jebany_doszcz.mp3');
rainMp3A.preload = 'auto';
const rainMp3B = new Audio('assets/audio/gospadi_szo_delaetsa.mp3');
rainMp3B.preload = 'auto';
const RAIN_SPEED_FACTOR = 0.9; // під час дощу швидкість на 10% менша
let noOrdersSoundPlayed = false;
let noOrdersTimer = 0;
const NO_ORDERS_DELAY = 3; // секунд без замовлень до звуку

// [OPT] Зупиняємо попередній MP3, щоб уникнути накладання
// [FIXJUMP] mp3 через Web Audio: без pause()/currentTime=0/play() на <audio>, які підвішували браузер
let currentMp3 = null, currentMp3Node = null, mp3PreloadStarted = false;
const mp3Buffers = new Map(); // Audio-елемент -> AudioBuffer
function preloadMp3Buffers(){
  if(!AC || mp3PreloadStarted) return;
  mp3PreloadStarted = true;
  for(const a of [pickupMp3, startMp3, startMp3Alt, noOrdersMp3, fallMp3, rainMp3A, rainMp3B]){
    try {
      fetch(a.currentSrc || a.src)
        .then(r => { if(!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
        .then(ab => new Promise((res, rej) => AC.decodeAudioData(ab, res, rej)))
        .then(buf => mp3Buffers.set(a, buf))
        .catch(err => console.warn('mp3 decode fallback:', err));
    } catch(err) { console.warn('mp3 preload error:', err); }
  }
}
function stopMp3(){
  if(currentMp3){ try{ currentMp3.pause(); currentMp3.currentTime = 0; }catch(e){} currentMp3 = null; }
  if(currentMp3Node){ try{ currentMp3Node.stop(); }catch(e){} currentMp3Node = null; }
}
function playMp3(audio){
  try {
    stopMp3();
    const buf = mp3Buffers.get(audio);
    if(AC && buf && !(typeof muted !== 'undefined' && muted) && AC.state === 'running'){
      const src = AC.createBufferSource();
      src.buffer = buf;
      src.connect(AC.destination);
      src.onended = () => { if(currentMp3Node === src) currentMp3Node = null; };
      src.start();
      currentMp3Node = src;
      return;
    }
    // запасний варіант (буфер ще не декодований / file://)
    audio.pause();
    audio.currentTime = 0;
    currentMp3 = audio;
    const result = audio.play();
    if(result && typeof result.catch === 'function') result.catch(err => console.warn('Не вдалося відтворити MP3:', err));
  } catch(err) { console.warn('Помилка відтворення MP3:', err); }
}

const sfx = {
  jump:   () => tone(300, .18, 'square', .10, +260),
  land:   () => tone(120, .12, 'triangle', .16, -60),
  pickup: () => playMp3(pickupMp3),
  deliver:() => { tone(660,.10,'square',.11); setTimeout(()=>tone(880,.10,'square',.11),100); setTimeout(()=>tone(1100,.16,'square',.11),200); },
  finish: () => { tone(523,.12,'triangle',.14); setTimeout(()=>tone(659,.12,'triangle',.14),120); setTimeout(()=>tone(784,.14,'triangle',.14),240); setTimeout(()=>tone(1046,.28,'triangle',.16),380); },
  boost:  () => tone(200, .3, 'sawtooth', .08, +700),
  fall:   () => playMp3(fallMp3),
  bump:   () => tone(90, .16, 'triangle', .18, -30),
  steal:  () => { tone(300, .12, 'square', .12, -120); setTimeout(() => tone(200, .18, 'sawtooth', .10, -80), 110); },
};

/* ---------- [2.5] Scooter engine sound (Harley-style V-twin rumble) ---------- */
// Низькочастотний «булькіт» у стилі Harley-Davidson: грубий тембр з
// нерівномірною пульсацією («potato-potato»), що наростає зі швидкістю.
let scooterSound = null;
function makeDistortionCurve(amount){
  const n = 1024, curve = new Float32Array(n);
  for(let i = 0; i < n; i++){
    const x = i * 2 / n - 1;
    curve[i] = Math.tanh(x * amount);
  }
  return curve;
}
function initScooterSound(){
  if(scooterSound || !AC) return scooterSound;
  try {
    const master = AC.createGain();
    master.gain.value = 0;
    master.connect(AC.destination);

    // Насичення (дисторшн) — робить звук грубим і «rock'n'roll»
    const shaper = AC.createWaveShaper();
    shaper.curve = makeDistortionCurve(2.6);
    shaper.oversample = '2x';

    const filter = AC.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 1.4;
    filter.frequency.value = 800;
    shaper.connect(filter).connect(master);

    // Пульсація гучності — «potato-potato» на половинній частоті двигуна
    const modGain = AC.createGain();
    modGain.gain.value = 0.7;
    modGain.connect(shaper);
    const modOsc = AC.createOscillator();
    modOsc.type = 'sine';
    modOsc.frequency.value = 19;
    const modDepth = AC.createGain();
    modDepth.gain.value = 0.35;
    modOsc.connect(modDepth).connect(modGain.gain);

    // Основний звук двигуна (пилкоподібний — багатий на гармоніки)
    const engine = AC.createOscillator();
    engine.type = 'sawtooth';
    engine.frequency.value = 38;
    const engineGain = AC.createGain();
    engineGain.gain.value = 0.5;
    engine.connect(engineGain).connect(modGain);

    // Низька октава (квадрат) — «тумбірне» серце V-twin
    const engine2 = AC.createOscillator();
    engine2.type = 'square';
    engine2.frequency.value = 19;
    const engine2Gain = AC.createGain();
    engine2Gain.gain.value = 0.32;
    engine2.connect(engine2Gain).connect(modGain);

    // Ще нижчий підгул
    const hum = AC.createOscillator();
    hum.type = 'triangle';
    hum.frequency.value = 9.5;
    const humGain = AC.createGain();
    humGain.gain.value = 0.28;
    hum.connect(humGain).connect(modGain);

    engine.start(); engine2.start(); hum.start(); modOsc.start();
    scooterSound = { master, filter, shaper, modGain, engine, engine2, hum, modOsc };
  } catch (err) {
    console.warn('Не вдалося створити звук скутера:', err);
  }
  return scooterSound;
}
function updateScooterSound(speedRatio, onGround){
  if(!AC || AC.state !== 'running') return; // [FIXJUMP]
  const s = initScooterSound();
  if(!s) return;
  const t = AC.currentTime;
  const spd = Math.min(1.6, Math.max(0, Math.abs(speedRatio)));
  const engFreq = 36 + spd * 84;
  s.engine.frequency.setTargetAtTime(engFreq, t, 0.06);
  s.engine2.frequency.setTargetAtTime(engFreq * 0.5, t, 0.06);
  s.hum.frequency.setTargetAtTime(engFreq * 0.25, t, 0.08);
  s.modOsc.frequency.setTargetAtTime(engFreq * 0.5, t, 0.08);
  s.filter.frequency.setTargetAtTime(380 + spd * 1050, t, 0.08);
  const vol = (0.021 + spd * 0.084) * (onGround ? 1 : 0.9); // на 30% тихіше
  s.master.gain.setTargetAtTime(vol, t, 0.1);
}
function muteScooterSound(){
  if(scooterSound && AC){
    scooterSound.master.gain.setTargetAtTime(0, AC.currentTime, 0.05);
  }
}

/* ---------- [2.6] Rain ambience sound (random, rare) ---------- */
let rainSound = null, rainSoundOn = false;
function initRainSound(){
  if(rainSound || !AC) return rainSound;
  try {
    const len = Math.floor(AC.sampleRate * 2);
    const buf = AC.createBuffer(1, len, AC.sampleRate);
    const data = buf.getChannelData(0);
    for(let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    const src = AC.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const hp = AC.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 400;

    const filter = AC.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    filter.Q.value = 0.5;

    const gain = AC.createGain();
    gain.gain.value = 0;

    src.connect(hp).connect(filter).connect(gain).connect(AC.destination);
    src.start();
    rainSound = { gain };
  } catch (err) {
    console.warn('Не вдалося створити звук дощу:', err);
  }
  return rainSound;
}
function updateRainSound(){
  const should = rainActive && running && !paused;
  if(should === rainSoundOn) return;
  rainSoundOn = should;
  if(!AC) initAudio();
  if(!AC) return;
  const r = initRainSound();
  if(!r) return;
  r.gain.gain.setTargetAtTime(should ? 0.07 : 0, AC.currentTime, should ? 0.8 : 1.2);
}



/* fixpatch: розблокування mp3 для iOS/Safari (потрібен жест користувача) */
let mp3Primed = false;
function primeMp3(){
  if(mp3Primed) return; mp3Primed = true;
  [pickupMp3, noOrdersMp3, fallMp3, rainMp3A, rainMp3B].forEach(a => {
    try{
      a.muted = true;
      const pr = a.play();
      if(pr && pr.then) pr.then(() => { a.pause(); a.currentTime = 0; a.muted = muted; })
                          .catch(() => { a.muted = muted; });
      else { a.pause(); a.muted = muted; }
    }catch(e){ a.muted = muted; }
  });
}
