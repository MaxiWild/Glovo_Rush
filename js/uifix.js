/* uifix.js — кнопки керування, панель статусу, пауза, висота дороги (підключається після main.js) */
(function(){
  'use strict';
  var ROAD_MIN = 80, ROAD_MAX = 190;   /* висота «дороги» знизу в логічних одиницях гри (було 80) */
  var GAP_PX = 16;                    /* запас між верхом кнопок і лінією землі, екранних px */
  var HEAD = 118, TOP_MARGIN = 26;    /* висота персонажа зі скутером; мінімальний відступ голови від верху екрана */

  var css = document.createElement('style');
  css.id = 'uifix-css';
  css.textContent = [
    /* ---------- кнопки керування ---------- */
    ':root{--tb:clamp(54px,16vh,76px);}',
    '#touchControls .touch-left,#touchControls .touch-right{transform:none !important;}',
    '#touchControls .touch-group{gap:16px;bottom:max(20px,env(safe-area-inset-bottom));}',
    '#touchControls .touch-left{left:max(30px,env(safe-area-inset-left));}',
    '#touchControls .touch-right{right:max(30px,env(safe-area-inset-right));}',
    '#touchControls .tbtn,#touchControls .tbtn.jump-btn{width:var(--tb);height:var(--tb);' +
      'border-radius:calc(var(--tb)*.26);font-size:calc(var(--tb)*.42);}',
    '#touchControls .tbtn.jump-btn{font-size:calc(var(--tb)*.24);}',

    /* ---------- панель статусу: один шрифт, компактно ---------- */
    '#hud #stats{font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;' +
      'font-size:13px;line-height:1.2;font-weight:700;letter-spacing:0;' +
      'padding:6px 10px;gap:4px;min-width:min(190px,40vw);border-radius:8px;' +
      'top:max(10px,env(safe-area-inset-top));left:max(10px,env(safe-area-inset-left));}',
    '#hud #stats b,#hud #stats .sr-top b{font-size:inherit;font-weight:800;color:#FFC107;' +
      'font-variant-numeric:tabular-nums;}',
    '#hud #stats .sr-top{gap:12px;align-items:center;}',
    '#hud #stats .sr-time{font-size:inherit;font-weight:700;opacity:1;font-variant-numeric:tabular-nums;}',
    '#hud #stats .rv-row{font-size:inherit;font-weight:700;letter-spacing:0;gap:7px;}',
    '#hud #stats .rv-name{width:4.6em;}',
    '#hud #stats .rv-num{width:2.7em;font-size:inherit;font-weight:800;}',
    '#hud #stats .rv-track{height:6px;border-radius:4px;}',
    '#hud #stats .rv-fill{border-radius:4px;}',

    /* ---------- кнопка паузи: той самий вигляд і висота, що в панелі статусу ---------- */
    '#hud #btns{top:max(10px,env(safe-area-inset-top));right:max(10px,env(safe-area-inset-right));' +
      'padding:0;display:flex;align-items:center;justify-content:center;border-radius:8px;' +
      'background:rgba(20,22,30,.5);border:1px solid rgba(255,255,255,.12);}',
    '#hud #btns #pauseBtn{padding:0 !important;border-radius:6px;}',
    '#hud #btns #pauseBtn svg{width:62%;height:62%;}'
  ].join('\n');
  document.head.appendChild(css);

  /* ---------- пауза: висота = висоті панелі статусу ---------- */
  function syncTop(){
    var s = document.getElementById('stats'), b = document.getElementById('btns'), p = document.getElementById('pauseBtn');
    if(!s || !b || !p) return;
    var h = s.offsetHeight;
    if(!h) return;
    b.style.height = h + 'px';
    b.style.width = h + 'px';
    var inner = (h - 12) + 'px';
    p.style.width = inner;
    p.style.height = inner;
  }

  /* ---------- дорога вище: верх кнопок керування має бути нижче землі ---------- */
  function roadHeight(){
    try{
      var tc = document.getElementById('btnLeft');
      var r = tc && tc.getBoundingClientRect();
      if(!r || !r.height) return ROAD_MIN;                 /* кнопок немає (ПК) — як було */
      var cr = cvs.getBoundingClientRect();
      if(!cr.height) return ROAD_MIN;
      var scale = cr.height / H;                           /* екранних px на одну логічну одиницю */
      var need = Math.ceil((cr.bottom - r.top + GAP_PX) / scale);
      return Math.max(ROAD_MIN, Math.min(ROAD_MAX, need));
    }catch(e){ return ROAD_MIN; }
  }

  if(typeof rebuildLevelHeights === 'function'){
    rebuildLevelHeights = function(){
      GROUND_Y = H - roadHeight();
      plats = PLAT_SPECS.map(function(p){ return { x: p.x, y: GROUND_Y - p.dy, w: p.w }; });
      mover.y = GROUND_Y - MOVER_SPEC.dy;
      collisionSurfaces = plats.concat([mover], grounds.map(function(g){ return { x: g.x, y: GROUND_Y, w: g.w, ground: true }; }));
      collisionSurfaces.sort(function(a, b){ return a.x - b.x; });
      for(var i = 0; i < customers.length; i++){
        customers[i].x = CUSTOMER_SPECS[i].x;
        customers[i].y = GROUND_Y - CUSTOMER_SPECS[i].dy;
      }
    };
  }

  /* ---------- замовлення: друге замовлення в ресторані більше не «застрягає» ---------- */
  /* Раніше замовлення брало клієнта лише з тих, хто далі 600 і ближче 2700 від ресторану та ще не зайнятий.
     Коли таких не лишалося (зайняті гравцем/суперником), замовлення мовчки не забиралося.
     Тепер: спершу стара логіка, потім будь-який вільний клієнт далі 600, потім будь-який клієнт далі 600. */
  if(typeof pickCustomerForShop === 'function'){
    var origPick = pickCustomerForShop;
    pickCustomerForShop = function(shopX){
      var t = origPick(shopX);
      if(t) return t;
      var free = [], far = [];
      for(var i = 0; i < customers.length; i++){
        var c = customers[i];
        if(Math.abs(c.x - shopX) < 600) continue;
        far.push(c);
        if(!targetedCustomers.has(c)) free.push(c);
      }
      var pool = free.length ? free : far;
      return pool.length ? pool[(Math.random() * pool.length) | 0] : null;
    };
  }

  /* ---------- камера: їздить угору-вниз за персонажем ---------- */
  /* дорога піднята на «lift»; коли персонаж високо (платформа, стрибок), світ опускається назад,
     щоб голова не виходила за верх екрана; на землі камера повертається у базове положення */
  var camTy = 0, camLast = 0;
  if(typeof render === 'function'){
    var origRender = render;
    render = function(){
      var now = performance.now();
      var dt = camLast ? Math.min(0.1, (now - camLast) / 1000) : 0.016;
      camLast = now;
      var lift = Math.max(0, (H - GROUND_Y) - ROAD_MIN);
      var target = 0;
      if(lift > 0 && typeof P !== 'undefined'){
        var yAhead = P.y + Math.min(0, P.vy || 0) * 0.18;   /* випередження: у стрибку вгору камера рухається раніше */
        target = Math.max(0, Math.min(lift, TOP_MARGIN + HEAD - yAhead));
      }
      var k = 1 - Math.exp(-dt * (target > camTy ? 18 : 7));   /* вгору — швидко, вниз — плавніше */
      camTy += (target - camTy) * k;
      if(camTy < 0.3 && target === 0) camTy = 0;
      if(camTy === 0){ origRender(); return; }
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#9ec8e6';                       /* верхня смуга, яку відкриває зсув, — небо */
      ctx.fillRect(0, 0, W, Math.ceil(camTy) + 2);
      ctx.save();
      ctx.translate(0, camTy);
      origRender();
      ctx.restore();
    };
  }

  /* дощ і його затемнення — у координатах екрана: компенсуємо зсув камери, щоб вони покривали весь кадр */
  if(typeof drawRain === 'function'){
    var origRain = drawRain;
    drawRain = function(){
      if(camTy === 0){ origRain(); return; }
      ctx.save();
      ctx.translate(0, -camTy);
      origRain();
      ctx.restore();
    };
  }

  window.uifixCamY = function(){ return camTy; };   /* для діагностики */

  /* перерахувати все під нові розміри */
  function refit(){
    try{ syncTop(); }catch(e){}
    try{ if(typeof fitCanvas === 'function') fitCanvas(); }catch(e){}   /* перебудує дорогу й підсуне гравця */
    try{ if(typeof window.fitHud === 'function') window.fitHud(); }catch(e){}
    try{ if(typeof refreshBtnRects === 'function') refreshBtnRects(); }catch(e){}
  }
  refit();
  setTimeout(refit, 150);
  setTimeout(refit, 600);
  addEventListener('load', refit);
})();
