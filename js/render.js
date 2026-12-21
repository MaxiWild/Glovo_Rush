/* render.js — Globo Rush modular optimized build */
"use strict";
/* ---------- [7] Rendering ---------- */
// [OPT] Кешований sky-градієнт
let skyGrad = null;

function render(){
  ctx.clearRect(0,0,W,H);
  drawSky();
  drawParallax(bldFar, 0.15, GROUND_Y - 130);
  drawParallax(bldNear, 0.4, GROUND_Y - 60);
  ctx.save();
  ctx.translate(-camX, 0);
  drawStreetProps();
  drawWorld();
  drawParticles();
  drawRider();
  drawPlayerSlots();
  drawEnemy();
  drawEnemySlots(); // [ENEMYRACE]
  drawPopups();
  drawIndicator();
  ctx.restore();
  drawEnemyArrow(); /* enemy-arrow-patch v2 */ // до дощу, щоб затемнювалась як решта
  drawRain();
}

/* ----- Червона стрілка до ворога (екранні координати) ----- */
function drawEnemyArrow(){
  if(!running || !enemy.active) return;
  const sx = enemy.x - camX;
  if(sx >= -10 && sx <= W + 10) return;    // ворога видно — стрілка не потрібна

  const dir = sx > W ? 1 : -1;
  const ax = dir > 0 ? W - 38 : 38;
  const ay = Math.max(95, Math.min(H - 150, enemy.y - 45));
  const camY = (typeof window.uifixCamY === 'function') ? window.uifixCamY() : 0;

  ctx.save();
  ctx.translate(0, -camY);                 // компенсуємо вертикальний зсув камери
  ctx.fillStyle = '#e53935';
  ctx.strokeStyle = '#181a20';             // такий самий контур, як в інших стрілок
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(ax + dir * 14, ay);
  ctx.lineTo(ax - dir * 6, ay - 10);
  ctx.lineTo(ax - dir * 6, ay + 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/* ----- Rain effect (screen space) ----- */
function makeRainDrops(){
  rainDrops.length = 0;
  const count = Math.round(W / 4); // Більше крапель (було W/6)
  for(let i = 0; i < count; i++){
    rainDrops.push({
      x: Math.random() * (W + 120) - 60,
      y: Math.random() * H,
      len: 12 + Math.random() * 18, // Довші краплі
      spd: 700 + Math.random() * 500 // Швидші
    });
  }
}
function updateRain(dt){
  const TRANSITION_DUR = 3.0; // 3 секунди на появу/зникнення
  
  // Оновлення переходу появи (працює і при старті, і коли активний)
  if(rainTransitionDir === 1){
    rainTransition = Math.min(1, rainTransition + dt / TRANSITION_DUR);
    if(rainTransition >= 1) rainTransitionDir = 0;
  }
  
  if(!rainActive){
    if(shiftT >= rainNextAt){
      // Початок переходу появи
      rainActive = true;
      rainEndAt = shiftT + 15 + Math.random() * 25;
      makeRainDrops();
      rainTransition = 0;
      rainTransitionDir = 1; // fade in
      // Під час дощу скутер їде на 10% повільніше
      if(typeof P.vx === 'number') P.vx *= RAIN_SPEED_FACTOR;
      playMp3(Math.random() < 0.5 ? rainMp3A : rainMp3B);
    }
    return;
  }
  
  // Rain active - перевірка кінця
  if(shiftT >= rainEndAt && rainTransitionDir !== -1){
    rainTransitionDir = -1; // fade out
  }
  
  // Оновлення переходу зникнення
  if(rainTransitionDir === -1){
    rainTransition = Math.max(0, rainTransition - dt / TRANSITION_DUR);
    if(rainTransition <= 0){
      rainActive = false;
      rainNextAt = shiftT + 35 + Math.random() * 70;
      rainDrops = [];
      rainTransitionDir = 0;
      return;
    }
  }
  
  for(const d of rainDrops){
    d.y += d.spd * dt;
    d.x -= d.spd * 0.16 * dt;
    if(d.y > H + 20){
      d.y = -20 - Math.random() * 40;
      d.x = Math.random() * (W + 120);
    }
    if(d.x < -40) d.x += W + 80;
  }
}
function drawRain(){
  if(!rainActive && rainTransition <= 0) return;
  ctx.save();
  // Плавне затемнення/розсвічування
  const darkAlpha = 0.45 * rainTransition;
  ctx.fillStyle = `rgba(15,25,45,${darkAlpha})`;
  ctx.fillRect(0, 0, W, H);
  // Падаючі краплі з плавною прозорістю
  const dropAlpha = 0.85 * rainTransition;
  ctx.strokeStyle = `rgba(200,230,255,${dropAlpha})`;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for(const d of rainDrops){
    ctx.moveTo(d.x, d.y);
    ctx.lineTo(d.x - d.len * 0.16, d.y + d.len);
  }
  ctx.stroke();
  ctx.restore();
}

function drawSky(){
  if(!skyGrad){
    skyGrad = ctx.createLinearGradient(0,0,0,H);
    skyGrad.addColorStop(0,'#9ec8e6');
    skyGrad.addColorStop(0.72,'#d9e8f2');
    skyGrad.addColorStop(1,'#efe6d8');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0,0,W,H);
  ctx.fillStyle = 'rgba(255,244,200,0.9)';
  ctx.beginPath(); ctx.arc(W-110, 80, 38, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  const co = (camX*0.05)%400;
  for(let i=0;i<5;i++){
    const cx = ((i*260 - co) % (W+300)) - 150, cy = 55 + (i%3)*38;
    ctx.beginPath();
    ctx.ellipse(cx,cy,46,15,0,0,Math.PI*2); ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx+30,cy-8,30,13,0,0,Math.PI*2); ctx.fill();
  }
}

function drawParallax(layer, factor, baseY){
  const off = (camX*factor) % 2200;
  for(const b of layer){
    for(const rep of PARALLAX_REPS){
      const x = b.x - off + rep;
      if(x + b.w < -50 || x > W+50) continue;
      const topY = baseY - b.h;
      ctx.fillStyle = b.c;
      ctx.fillRect(x, topY, b.w, H - topY);
      if(b.win){
        ctx.fillStyle = 'rgba(255,240,180,0.35)';
        for(let wy=topY+18; wy<H-18; wy+=26)
          for(let wx=x+10; wx<x+b.w-12; wx+=22)
            ctx.fillRect(wx, wy, 10, 13);
      }
    }
  }
}

function drawStreetProps(){
  for(const g of grounds){
    // [OPT] Обчислюємо видимий діапазон і не ітеруємо зайве
    const visStart = Math.max(g.x + 80, camX - 100);
    const visEnd   = Math.min(g.x + g.w - 40, camX + W + 100);
    if(visStart >= visEnd) continue;
    const firstIdx = Math.ceil((visStart - (g.x + 80)) / 300);
    for(let idx = firstIdx, x = g.x + 80 + firstIdx*300; x < visEnd; idx++, x += 300){
      if(idx % 2 === 0){
        ctx.fillStyle='#3a3f47'; ctx.fillRect(x-3, GROUND_Y-110, 6, 110);
        ctx.fillRect(x-3, GROUND_Y-110, 34, 6);
        ctx.fillStyle='#ffe9a0'; ctx.beginPath(); ctx.ellipse(x+28, GROUND_Y-100, 9, 6, 0,0,7); ctx.fill();
      } else {
        ctx.fillStyle='#6b4a32'; ctx.fillRect(x-4, GROUND_Y-46, 8, 46);
        ctx.fillStyle='#4e9e4e';
        // Кожне коло малюємо окремим шляхом, щоб у кроні не вирізався «клин»
        ctx.beginPath(); ctx.arc(x, GROUND_Y-62, 26, 0, Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.arc(x-18, GROUND_Y-50, 18, 0, Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.arc(x+18, GROUND_Y-50, 18, 0, Math.PI*2); ctx.fill();
      }
    }
  }
}

function drawWorld(){
  for(const g of grounds){
    if(g.x + g.w < camX - 80 || g.x > camX + W + 80) continue;
    ctx.fillStyle='#54585f'; ctx.fillRect(g.x, GROUND_Y, g.w, H-GROUND_Y);
    ctx.fillStyle='#7d838c'; ctx.fillRect(g.x, GROUND_Y, g.w, 10);
    ctx.fillStyle='#e8e4d8';
    const markStart = Math.max(g.x+20, Math.floor((camX- g.x)/70)*70 + g.x + 20);
    for(let x=markStart; x<Math.min(g.x+g.w-30, camX+W+80); x+=70) ctx.fillRect(x, GROUND_Y+36, 36, 6);
    // [OPT] Прибрано дорогий strokeRect на всю висоту екрана
  }
  PLATS_MOVER.length = 0; for(let i=0;i<plats.length;i++) PLATS_MOVER[i]=plats[i]; PLATS_MOVER[plats.length]=mover; for(const s of PLATS_MOVER){
    ctx.fillStyle='#8a6a4f'; ctx.fillRect(s.x, s.y, s.w, 14);
    ctx.fillStyle='#a8825f'; ctx.fillRect(s.x, s.y, s.w, 5);
    ctx.strokeStyle='#4c3826'; ctx.lineWidth=2.5; ctx.strokeRect(s.x, s.y, s.w, 14);
    if(s===mover){
      ctx.fillStyle='rgba(255,255,255,.6)'; ctx.font='12px Arial'; ctx.textAlign='center';
      ctx.fillText('⇄', s.x+s.w/2, s.y-6);
    }
  }
  for(const p of pads){
    ctx.fillStyle='#2b2f36'; ctx.fillRect(p.x, GROUND_Y-2, p.w, 8);
    ctx.fillStyle = (Math.floor(shiftT*6)%2) ? '#ffd54f' : '#ffb300';
    for(let x=p.x+8; x<p.x+p.w-14; x+=26){
      ctx.beginPath(); ctx.moveTo(x, GROUND_Y-2); ctx.lineTo(x+12, GROUND_Y-2); ctx.lineTo(x+6, GROUND_Y-12); ctx.fill();
    }
  }
  shopsRT.forEach(drawShop);
  customers.forEach(drawCustomer);
  if(Math.abs(P.vx) > 300){
    ctx.strokeStyle='rgba(255,255,255,0.5)'; ctx.lineWidth=2;
    for(let i=0;i<4;i++){
      const ly = P.y - 15 - i*16, lx = P.x - P.facing*(55+((shiftT*600+i*37)%45));
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx - P.facing*30, ly); ctx.stroke();
    }
  }
}

function drawShop(s){
  if(s.x + 90 < camX - 60 || s.x - 90 > camX + W + 60) return;
  const y = GROUND_Y;
  ctx.fillStyle='#c0563b'; ctx.fillRect(s.x-70, y-150, 140, 150);
  ctx.strokeStyle='#7c3320'; ctx.lineWidth=3; ctx.strokeRect(s.x-70, y-150, 140, 150);
  ctx.fillStyle='#f5e9d5'; ctx.fillRect(s.x-50, y-95, 44, 60); ctx.fillRect(s.x+8, y-95, 44, 60);
  ctx.fillStyle='#5a3324'; ctx.fillRect(s.x-18, y-70, 36, 70);
  for(let i=0;i<7;i++){ ctx.fillStyle = i%2 ? '#f2f2f2' : '#d84b2f';
    ctx.fillRect(s.x-70+i*20, y-150, 20, 22); }
  ctx.fillStyle='#222'; ctx.font='bold 13px Arial'; ctx.textAlign='center';
  if (s.pending.length > 0) {
    ctx.fillText('🍔 PICKUP', s.x, y-158);
  }
  s.pending.forEach((o,i)=>{
    const bob = Math.sin(shiftT*3 + i)*5;
    const mx = s.x + (i - (s.pending.length - 1) / 2) * 44, my = y - 195 + bob;
    ctx.fillStyle='#FFC107'; roundRect(mx-14, my-14, 28, 28, 7); ctx.fill();
    ctx.strokeStyle='#fff'; ctx.lineWidth=2; roundRect(mx-14, my-14, 28, 28, 7); ctx.stroke();
    ctx.fillStyle='#3b2b00'; ctx.font='bold 16px Arial'; ctx.textAlign='center'; ctx.fillText('!', mx, my+6);
    const frac = Math.max(0, 1-(shiftT-o.born)/PATIENCE);
    ctx.beginPath(); ctx.strokeStyle='#FFC107'; ctx.lineWidth=3;
    ctx.arc(mx, my, 19, -Math.PI/2, -Math.PI/2 + frac*Math.PI*2); ctx.stroke();
  });
}

function drawCustomer(c){
  if(c.x + 60 < camX - 60 || c.x - 60 > camX + W + 60) return;
  const y = c.y;
  // [OPT] Кешований Map замість filter щокадру
  const here = customerOrdersMap.get(c) || [];
  // [ENEMYRACE] Замовлення ворога у цього клієнта — червоні маркери (у гравця — зелені)
  for(let ei = 0; ei < enemyOrders.length; ei++){
    if(enemyOrders[ei].target !== c) continue;
    const pulse = 0.2 + 0.12 * Math.sin(shiftT * 5);
    ctx.fillStyle = `rgba(255,107,107,${pulse})`;
    ctx.fillRect(c.x - 52, y - 96, 104, 96);
    ctx.strokeStyle = '#ff6b6b'; ctx.lineWidth = 3;
    ctx.strokeRect(c.x - 52, y - 96, 104, 96);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 11px Arial'; ctx.textAlign = 'center';
    ctx.fillText('VLADIMIR', c.x, y - 140);
    ctx.fillStyle = '#ff6b6b';
    ctx.beginPath(); ctx.arc(c.x, y - 114 + Math.sin(shiftT * 4 + ei) * 4, 10, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke();
  }

  if(here.length){
    const pulse = 0.25 + 0.15*Math.sin(shiftT*5);
    ctx.fillStyle = `rgba(124,252,144,${pulse})`;
    ctx.fillRect(c.x-52, y-96, 104, 96);
    ctx.strokeStyle = '#7CFC90';
    ctx.lineWidth = 3;
    ctx.strokeRect(c.x-52, y-96, 104, 96);
  }

  ctx.fillStyle='#4a6b8a'; ctx.fillRect(c.x-40, y-84, 80, 84);
  ctx.strokeStyle='#2c4258'; ctx.lineWidth=3; ctx.strokeRect(c.x-40, y-84, 80, 84);
  ctx.fillStyle='#2c4258'; ctx.fillRect(c.x-16, y-52, 32, 52);
  
  if (here.length > 0) {
    ctx.fillStyle='#fff'; ctx.font='bold 11px Arial'; ctx.textAlign='center';
    ctx.fillText('📦 DROP-OFF', c.x, y-140);
  }

  here.forEach((o,i)=>{
    const bob = Math.sin(shiftT*4+i)*4;
    const bx = c.x - (here.length-1)*12 + i*24;
    const by = y - 114 + bob;
    ctx.fillStyle = '#7CFC90';
    ctx.beginPath(); ctx.arc(bx, by, 10, 0, Math.PI*2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke();
  });
}

function drawParticles(){
  for(const p of particles){
    const a = p.life / p.maxLife;
    if(a <= 0) continue;
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawPopups(){
  ctx.textAlign='center'; ctx.font='bold 17px Arial';
  for(const t of popups){
    ctx.globalAlpha = Math.min(1, t.t);
    ctx.fillStyle='#000'; ctx.fillText(t.txt, t.x+1, t.y+1);
    ctx.fillStyle=t.c; ctx.fillText(t.txt, t.x, t.y);
  }
  ctx.globalAlpha=1;
}

function roundRect(x,y,w,h,r){
  ctx.beginPath();
  ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r); ctx.arcTo(x+w,y+h,x,y+h,r);
  ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath();
}

/* ----- Sprite Sheet Rider Renderer ----- */
function getCurrentSpriteFrame(){
  const spd = Math.abs(P.vx);

  if(!P.onGround){
    if(P.vy < -180) return SPRITE_FRAMES.jump[0];
    if(P.vy < 180)  return SPRITE_FRAMES.jump[1];
    return SPRITE_FRAMES.jump[2];
  }
  if(P.landT > 0){
    return SPRITE_FRAMES.land[0];
  }
  if(spd > 210 || (P.accelerating && spd > 90)){
    const idx = Math.floor(P.animT * 7) % SPRITE_FRAMES.fast.length;
    return SPRITE_FRAMES.fast[idx];
  }
  if(spd > 15){
    const idx = Math.floor(P.animT * 5) % SPRITE_FRAMES.cruise.length;
    return SPRITE_FRAMES.cruise[idx];
  }
  const idx = Math.floor(shiftT * 5) % SPRITE_FRAMES.idle.length;
  return SPRITE_FRAMES.idle[idx];
}

function drawRider(){
  ctx.save();
  ctx.translate(P.x, P.y);
  ctx.scale(P.facing, 1);

  if(spriteReady && spriteSheet){
    const f = getCurrentSpriteFrame();
    const sw = spriteSheet.width * f.w;
    const sh = spriteSheet.height * f.h;
    const sx = spriteSheet.width * f.x;
    const sy = spriteSheet.height * f.y;

    const drawH = 108;
    const drawW = drawH * (sw / sh);

    ctx.drawImage(
      spriteSheet,
      sx, sy, sw, sh,
      -drawW * 0.5, -drawH + 8, drawW, drawH
    );
  } else {
    ctx.fillStyle = '#5d4037';
    roundRect(-42, -36, 84, 24, 8); ctx.fill();
    ctx.fillStyle = '#FFC107';
    roundRect(-34, -72, 24, 34, 5); ctx.fill();
    ctx.fillStyle = '#f5f5f2';
    ctx.beginPath(); ctx.arc(8, -76, 13, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#17181a';
    ctx.beginPath(); ctx.arc(-28, -12, 12, 0, Math.PI*2); ctx.arc(28, -12, 12, 0, Math.PI*2); ctx.fill();
  }

  ctx.restore();
}

/* ----- Enemy renderer (vladimir_x_sprite.png) ----- */

/* ----- Enemy renderer (vladimir_x_sprite.png) ----- */

/* ----- Enemy renderer (vladimir_x_sprite.png) ----- */

function drawEnemy() {
  if (!enemy.active) return;

  ctx.save();
  ctx.translate(enemy.x, enemy.y);
  ctx.scale(enemy.facing, 1);

  if (enemySheetReady && enemySheet) {
    let f;
    let isJumpFrame = false;

    if (enemy.attackT > 0) {
      f = ENEMY_FRAMES.attack[
        Math.floor(enemy.animT * 12) % ENEMY_FRAMES.attack.length
      ];
    } else if (!enemy.onGround) {
      isJumpFrame = true;

      const jumpIndex =
        enemy.vy < -140 ? 0 :
        enemy.vy < 140 ? 1 : 2;

      f = ENEMY_FRAMES.jump[jumpIndex];
    } else if (Math.abs(enemy.vx) > 25) {
      f = ENEMY_FRAMES.move[
        Math.floor(enemy.animT * 12) % ENEMY_FRAMES.move.length
      ];
    } else {
      f = ENEMY_FRAMES.idle[
        Math.floor(enemy.animT * 4) % ENEMY_FRAMES.idle.length
      ];
    }

    
    const baseH = 112;
    const drawW = baseH * (f.w / f.h);
    const offsetY = -baseH + 8;

    // Основний кадр без захоплення напису JUMP
    ctx.drawImage(
      enemySheet,
      f.x, f.y, f.w, f.h,
      -drawW / 2, offsetY, drawW, baseH
    );

    // Додаткова верхня частина тільки над головою
    if (isJumpFrame) {
      const extraX = 55;
      const extraW = 55;
      const extraH = 12;

      ctx.drawImage(
        enemySheet,
        f.x + extraX, f.y - extraH, extraW, extraH,
        -drawW / 2 + drawW * (extraX / f.w),
        offsetY - baseH * (extraH / f.h),
        drawW * (extraW / f.w),
        baseH * (extraH / f.h)
      );
    }


  } else {
    ctx.fillStyle = '#4a2f2f';
    roundRect(-40, -34, 80, 22, 8);
    ctx.fill();

    ctx.fillStyle = '#8d6e63';
    roundRect(-26, -76, 22, 42, 6);
    ctx.fill();
  }

  ctx.restore();
}


/* ----- Directional indicators for all active objectives ----- */
function drawPlayerSlots(){
  const slotW = 18;
  const gap = 4;
  const totalW = CAPACITY * slotW + (CAPACITY - 1) * gap;
  const startX = P.x - totalW / 2;
  const startY = P.y - 135;

  ctx.save();
  for (let i = 0; i < CAPACITY; i++) {
    const isFull = i < orders.length;
    ctx.fillStyle = isFull ? 'rgba(124,252,144,0.85)' : 'rgba(20,22,30,0.6)';
    ctx.strokeStyle = isFull ? '#7CFC90' : 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 1.5;
    
    ctx.beginPath();
    roundRect(startX + i * (slotW + gap), startY, slotW, slotW, 4);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawIndicator(){
  objectivePool.length = 0;

  orders.forEach((order, index) => {
    if(order.target){
      // Приховуємо індикатор, якщо ми вже знаходимося біля клієнта (в радіусі 150)
      if (Math.abs(order.target.x - P.x) < 150) return;

      objectivePool.push({
        x: order.target.x,
        y: order.target.y,
        label: `DROP`,
        color: '#7CFC90',
        type: 'drop'
      });
    }
  });

  if(orders.length < CAPACITY){
    shopsRT.forEach((shop, index) => {
      if(shop.pending.length){
        objectivePool.push({
          x: shop.x,
          y: GROUND_Y,
          label: shop.pending.length > 1 ? `PICKUP x${shop.pending.length}` : 'PICKUP',
          color: '#FFC107',
          type: 'pickup',
          shopIndex: index
        });
      }
    });
  }

  if(!objectivePool.length) return;

  const groups = { left: [], right: [], near: [] };
  for(const objective of objectivePool){
    const dx = objective.x - P.x;
    const group = Math.abs(dx) <= 90 ? groups.near : (dx < 0 ? groups.left : groups.right);
    group.push(objective);
  }

  const drawArrow = (objective, stackIndex, groupName) => {
    const dx = objective.x - P.x;
    const dir = dx === 0 ? 1 : Math.sign(dx);
    const bob = Math.sin(shiftT * 5 + stackIndex * 0.7) * 3;
    ctx.save();
    ctx.fillStyle = objective.color;
    ctx.strokeStyle = '#181a20';
    ctx.lineWidth = 2;

    if(groupName === 'near'){
      const ax = objective.x;
      const ay = objective.y - 135 - stackIndex * 27 + bob;
      ctx.beginPath();
      ctx.moveTo(ax, ay + 12);
      ctx.lineTo(ax - 10, ay - 4);
      ctx.lineTo(ax + 10, ay - 4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 3;
      ctx.font = 'bold 11px Arial';
      ctx.textAlign = 'center';
      ctx.strokeText(objective.label, ax, ay - 15);
      ctx.fillText(objective.label, ax, ay - 15);
    } else {
      const ax = P.x + dir * 72;
      const ay = P.y - 115 - stackIndex * 29 + bob;
      ctx.beginPath();
      ctx.moveTo(ax + dir * 14, ay);
      ctx.lineTo(ax - dir * 6, ay - 10);
      ctx.lineTo(ax - dir * 6, ay + 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 3;
      ctx.font = 'bold 11px Arial';
      ctx.textAlign = 'center';
      ctx.strokeText(objective.label, ax, ay - 15);
      ctx.fillText(objective.label, ax, ay - 15);
    }
    ctx.restore();
  };

  for(const side of ['left', 'right', 'near']){
    groups[side].forEach((objective, index) => drawArrow(objective, index, side));
  }
}


/* ----- [ENEMYRACE] Слоти замовлень над головою ворога (червоні) ----- */
function drawEnemySlots(){
  if(!enemy.active) return;
  const slotW = 18, gap = 4;
  const totalW = ENEMY_CAPACITY * slotW + (ENEMY_CAPACITY - 1) * gap;
  const startX = enemy.x - totalW / 2;
  const startY = enemy.y - 135;
  ctx.save();
  for(let i = 0; i < ENEMY_CAPACITY; i++){
    const isFull = i < enemyOrders.length;
    ctx.fillStyle = isFull ? 'rgba(255,107,107,0.85)' : 'rgba(20,22,30,0.6)';
    ctx.strokeStyle = isFull ? '#ff6b6b' : 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    roundRect(startX + i * (slotW + gap), startY, slotW, slotW, 4);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
