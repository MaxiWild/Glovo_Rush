/* state.js — Globo Rush modular optimized build */
"use strict";
/* ---------- [5] Game state & PLN payouts ---------- */
const STEP = 1/60, GRAV = 1500, JUMP_V = 650, MAX_SPD = 340,
      BOOST_MULT = 2.3, BOOST_TIME = 1.5,
      ACCEL = 900, BRAKE = 1500, FRICTION = 650, AIR_ACCEL = 520,
      COYOTE = 0.15, JUMP_BUFFER = 0.20, CAPACITY = 3, PATIENCE = 90,
      GOAL_DELIVERIES = 10,
      BASE_PAY_PLN = 7.5, MAX_TIP_PLN = 6.0, FALL_PENALTY_PLN = 2.5;

const P = { x: 150, y: GROUND_Y, vx: 0, vy: 0, facing: 1, onGround: true, standOn: null, animT: 0, coyote: 0, jumpBuf: 0, landT: 0, prevY: GROUND_Y, accelerating: false, boostT: 0 };
let shopsRT = shops.map(s => ({...s, pending:[]})); // Ініціалізація магазинів для рендеру на старті
let orders = [], particles = [], popups = [];
let earningsPLN = 0, delivered = 0, shiftT = 0, camX = 0, running=false, paused=false;
let orderTimer = 8, exhaustTimer = 0, cp = { x: 150, y: GROUND_Y };
let lastScooterSnd = 0;

// [RAIN] Стан дощу: активний, коли почнеться наступний, скільки триватиме
let rainActive = false, rainNextAt = 0, rainEndAt = 0, rainDrops = [];
let rainTransition = 0, rainTransitionDir = 0; // 0=none, 1=fade in, -1=fade out

// [ENEMY] Супротивник — появляється з правої сторони, переслідує гравця,
// атакує його і краде замовлення з ресторанів. Не зникає.
const ENEMY_SPD = 320, ENEMY_ATTACK_SPD = 420, ENEMY_PATROL_SPD = 220;
const enemy = {
  active: false, x: 0, y: 0, vx: 0, vy: 0, facing: 1, onGround: true, animT: 0,
  nextSpawnAt: 25, // перша поява через 25 с
  pushCooldown: 0, attackT: 0, targetShop: null,
  attackCooldown: 0, stealTimer: 0,
  state: 'spawning', // 'spawning' | 'chase' | 'attack' | 'steal' | 'patrol'
  lastAttackTime: 0,
  lastStealTime: 0
};

// [OPT] Кешовані лічильники/множини
let totalPendingCount = 0;
let targetedCustomers = new Set();
let customerOrdersMap = new Map();

function formatPLN(val){
  return `${val.toFixed(2)} zł`;
}

function formatTime(sec){
  const m = Math.floor(sec/60), s = Math.floor(sec%60).toString().padStart(2,'0');
  return `${m}:${s}`;
}

function recalcPendingCount(){
  let n = 0;
  for(const s of shopsRT) n += s.pending.length;
  totalPendingCount = n;
}

function recalcTargetedCustomers(){
  targetedCustomers.clear();
  for(const o of orders) if(o.target) targetedCustomers.add(o.target);
}

function recalcCustomerOrdersMap(){
  customerOrdersMap.clear();
  for(const o of orders){
    if(!o.target) continue;
    let arr = customerOrdersMap.get(o.target);
    if(!arr){ arr = []; customerOrdersMap.set(o.target, arr); }
    arr.push(o);
  }
}

function finishShift(){
  running = false;
  paused = false;
  enemy.active = false;
  clearTouchButtons();

  document.getElementById('completionTime').textContent = formatTime(shiftT);
  document.getElementById('endSummary').textContent =
    `Successfully delivered ${delivered}/${GOAL_DELIVERIES} orders`;
  document.getElementById('finalEarnings').textContent = formatPLN(earningsPLN);
  // [OPT] Захист від ділення на 0
  document.getElementById('averageEarnings').textContent =
    formatPLN(earningsPLN / Math.max(1, delivered));

  document.getElementById('pauseScreen').style.display = 'none';
  document.getElementById('endScreen').style.display = 'flex';

  sfx.finish();
  updateHUD();
}

function resetGame(){
  rebuildLevelHeights();
  clearTouchButtons();
  Object.assign(P, {
    x:150, y:GROUND_Y, vx:0, vy:0, facing:1, onGround:true, standOn:null,
    animT:0, coyote:0, jumpBuf:0, landT:0, prevY:GROUND_Y, accelerating:false, boostT:0
  });
  // shopsRT вже ініціалізовано при завантаженні сторінки
  orders = []; particles = []; popups = [];
  earningsPLN = 0; delivered = 0; shiftT = 0; camX = 0; orderTimer = 8; exhaustTimer = 0;
  cp = {x:150, y:GROUND_Y};
  for(const p of pads) p.wasInside = false;
  noOrdersSoundPlayed = false;
  noOrdersTimer = 0;
  rainActive = false; rainEndAt = 0;
  rainNextAt = 20 + Math.random() * 40; // перший дощ через 20–60 с гри
  rainDrops = [];
  rainTransition = 0; rainTransitionDir = 0;
  enemy.active = false; enemy.vx = 0; enemy.vy = 0; enemy.facing = 1; enemy.animT = 0;
  enemy.targetShop = null;
  enemy.pushCooldown = 0; enemy.attackT = 0; enemy.stealTimer = 0;
  enemy.nextSpawnAt = 0; // миттєва поява
  recalcPendingCount();
  recalcTargetedCustomers();
  recalcCustomerOrdersMap();

  spawnOrder();
  spawnOrder(); // Два стартові замовлення для швидшого старту
  paused = false; running = true;
  document.getElementById('pauseScreen').style.display='none';
  document.getElementById('endScreen').style.display='none';
  updateHUD();
}

function spawnOrder(){
  if(totalPendingCount < 0) recalcPendingCount();
  const totalOutstanding = totalPendingCount + orders.length;
  if(totalOutstanding >= 5) return false;

  slotPool.length = 0;
  for(const s of shopsRT) if(s.pending.length < 2) slotPool.push(s);
  if(!slotPool.length) return false;

  const s = slotPool[(Math.random()*slotPool.length)|0];
  s.pending.push({
    born: shiftT,
    color: ORDER_COLORS[(Math.random()*ORDER_COLORS.length)|0]
  });
  totalPendingCount++;
  return true;
}

function pickCustomerForShop(shopX){
  candidatePool.length = 0;
  for(const c of customers){
    const dist = Math.abs(c.x - shopX);
    if(!targetedCustomers.has(c) && dist >= 600 && dist <= 2700) candidatePool.push(c);
  }
  if(!candidatePool.length) return null;
  return candidatePool[(Math.random()*candidatePool.length)|0];
}

