/* setup.js — Globo Rush modular optimized build */

"use strict";

/* ---------- [1] Setup & full-screen dynamic sizing ---------- */
const cvs = document.getElementById('c'), ctx = cvs.getContext('2d');
const BASE_H = 540;
let W = 960, H = BASE_H;
let GROUND_Y = 460;
const WORLD_W = 6400;

const PLAT_SPECS = [
  {x:600,  dy:110, w:170},
  {x:900,  dy:192, w:150},

  {x:2050, dy:110, w:180}, // було 1900
  {x:2300, dy:198, w:170},

  {x:3250, dy:116, w:180}, // було 3400
  {x:3800, dy:208, w:160},

  {x:5200, dy:110, w:180}, // було 5000
  {x:5400, dy:198, w:170},
];

const MOVER_SPEC = {x:2600, baseX:2600, dy:82, w:120, range:130, speed:0.9, dx:0, y:378};
const CUSTOMER_SPECS = [
  {x:960,  dy:192},
  {x:2370, dy:198},
  {x:2880, dy:0},
  {x:3860, dy:208},
  {x:5460, dy:198},
  {x:6150, dy:0},
];

let plats = [];
let collisionSurfaces = [];
let mover = { ...MOVER_SPEC };
let customers = CUSTOMER_SPECS.map(c => ({ x: c.x, y: GROUND_Y - c.dy, dy: c.dy }));

function rebuildLevelHeights(){
  GROUND_Y = H - 80;
  plats = PLAT_SPECS.map(p => ({ x: p.x, y: GROUND_Y - p.dy, w: p.w }));
  mover.y = GROUND_Y - MOVER_SPEC.dy;
  collisionSurfaces = [...plats, mover, ...grounds.map(g => ({x:g.x, y:GROUND_Y, w:g.w, ground:true}))];
  // [OPT] Сортуємо поверхні за x для early-exit у колізіях
  collisionSurfaces.sort((a,b) => a.x - b.x);
  for (let i = 0; i < customers.length; i++) {
    customers[i].x = CUSTOMER_SPECS[i].x;
    customers[i].y = GROUND_Y - CUSTOMER_SPECS[i].dy;
  }
}

function fitCanvas(){
  const vw = Math.max(320, innerWidth);
  const vh = Math.max(240, innerHeight);
  const prevGround = GROUND_Y;

  const logicalH = vh > vw ? Math.min(720, Math.max(BASE_H, Math.round((vh / vw) * 440))) : BASE_H;
  const logicalW = Math.max(480, Math.round((vw / vh) * logicalH));

  const dpr = Math.min(window.devicePixelRatio || 1, (+new URLSearchParams(location.search).get('dpr')) || 1); // [FIXJUMP3]
  W = logicalW;
  H = logicalH;
  const nw = Math.round(W * dpr), nh = Math.round(H * dpr);
  if(cvs.width !== nw || cvs.height !== nh){ cvs.width = nw; cvs.height = nh; }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // [OPT] Скидаємо кеш sky-градієнта при зміні H
  skyGrad = null;

  rebuildLevelHeights();

  if (typeof P !== 'undefined' && P.y !== undefined) {
    if (P.onGround) {
      P.y = P.standOn ? mover.y : (P.y === prevGround ? GROUND_Y : P.y + (GROUND_Y - prevGround));
    } else {
      P.y += (GROUND_Y - prevGround);
    }
    P.prevY = P.y;
  }
  /* fixpatch */ if (typeof enemy !== 'undefined' && enemy.active) { enemy.y += (GROUND_Y - prevGround); enemy.prevY = enemy.y; }
  // Чекпойнт завжди лежить на землі — оновлюємо його висоту разом із GROUND_Y
  if (typeof cp !== 'undefined' && cp) cp.y = GROUND_Y;

  // [OPT] Оновлюємо прямокутники touch-кнопок після зміни розміру
  if (typeof refreshBtnRects === 'function') refreshBtnRects();
}

/* ---------- [1.5] Sprite Sheet Loader & White-Background Remover ---------- */
let spriteSheet = null;
let spriteReady = false;

const rawSprite = new Image();
rawSprite.src = 'assets/img/sprites.png';
rawSprite.onload = () => {
  try {
    const off = document.createElement('canvas');
    off.width = rawSprite.width;
    off.height = rawSprite.height;
    const octx = off.getContext('2d');
    octx.drawImage(rawSprite, 0, 0);

    const imgData = octx.getImageData(0, 0, off.width, off.height);
    const d = imgData.data;
    const w = off.width, h = off.height;
    const visited = new Uint8Array(w * h);
    const stack = [0, w - 1, (h - 1) * w, h * w - 1];

    const isBgWhite = (idx) => {
      const p = idx * 4;
      return d[p] > 235 && d[p + 1] > 235 && d[p + 2] > 235;
    };

    while (stack.length > 0) {
      const idx = stack.pop();
      if (idx < 0 || idx >= w * h || visited[idx]) continue;
      visited[idx] = 1;
      if (!isBgWhite(idx)) continue;

      d[idx * 4 + 3] = 0;
      const x = idx % w;
      if (x > 0) stack.push(idx - 1);
      if (x < w - 1) stack.push(idx + 1);
      if (idx >= w) stack.push(idx - w);
      if (idx < (h - 1) * w) stack.push(idx + w);
    }

    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        const p = idx * 4;
        if (d[p + 3] > 0 && d[p] > 215 && d[p + 1] > 215 && d[p + 2] > 215) {
          if (d[(idx - 1) * 4 + 3] === 0 || d[(idx + 1) * 4 + 3] === 0 ||
              d[(idx - w) * 4 + 3] === 0 || d[(idx + w) * 4 + 3] === 0) {
            d[p + 3] = 90;
          }
        }
      }
    }

    octx.putImageData(imgData, 0, 0);
    spriteSheet = off;
    spriteReady = true;
  } catch (err) {
    spriteSheet = rawSprite;
    spriteReady = true;
  }
};

const SPRITE_FRAMES = {
  idle: [
    { x: 0.000, y: 0.080, w: 0.250, h: 0.245 },
    { x: 0.250, y: 0.080, w: 0.250, h: 0.245 }
  ],
  cruise: [
    { x: 0.500, y: 0.080, w: 0.250, h: 0.245 },
    { x: 0.750, y: 0.080, w: 0.250, h: 0.245 }
  ],
  fast: [
    { x: 0.000, y: 0.400, w: 0.250, h: 0.245 },
    { x: 0.250, y: 0.400, w: 0.250, h: 0.245 },
    { x: 0.500, y: 0.400, w: 0.250, h: 0.245 },
    { x: 0.735, y: 0.400, w: 0.265, h: 0.245 }
  ],
  jump: [
    { x: 0.000, y: 0.715, w: 0.250, h: 0.265 },
    { x: 0.250, y: 0.715, w: 0.250, h: 0.265 },
    { x: 0.500, y: 0.715, w: 0.250, h: 0.265 }
  ],
  land: [
    { x: 0.750, y: 0.715, w: 0.250, h: 0.265 }
  ]
};

/* ---------- [1.6] Enemy sprite sheet (vladimir_x_sprite.png) ---------- */
let enemySheet = null;
let enemySheetReady = false;
const rawEnemySprite = new Image();
rawEnemySprite.src = 'assets/img/vladimir_x_sprite.png';
rawEnemySprite.onload = () => {
  enemySheet = rawEnemySprite;
  enemySheetReady = true;
};
// Кадри в пікселях оригінального аркуша (1344x756)
const ENEMY_FRAMES = {
  idle: [
    { x: 299, y: 44, w: 152, h: 146 },
    { x: 501, y: 44, w: 152, h: 146 },
    { x: 702, y: 44, w: 152, h: 146 }
  ],
  move: [
    { x: 292, y: 226, w: 152, h: 146 },
    { x: 495, y: 226, w: 152, h: 146 },
    { x: 703, y: 226, w: 152, h: 146 },
    { x: 905, y: 226, w: 152, h: 146 }
  ],
  jump: [
    { x: 298, y: 405, w: 152, h: 154 },
    { x: 501, y: 405, w: 152, h: 154 },
    { x: 702, y: 405, w: 152, h: 154 }
  ],
  attack: [
    { x: 299, y: 592, w: 152, h: 146 },
    { x: 501, y: 592, w: 152, h: 146 },
    { x: 702, y: 592, w: 152, h: 146 }
  ]
};

