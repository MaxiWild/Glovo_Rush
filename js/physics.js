/* physics.js — Globo Rush modular optimized build */
"use strict";
/* ---------- [6] Physics & gameplay update ---------- */
function update(dt){
  shiftT += dt;
  updateRain(dt);

  const dir = (right()?1:0) - (left()?1:0);
  P.accelerating = (dir !== 0);
  if(dir !== 0){
    P.facing = dir;
    P.vx += dir * (P.onGround ? ACCEL : AIR_ACCEL) * dt;
    if(Math.sign(P.vx) !== dir && P.onGround) P.vx += dir*BRAKE*dt;
  } else if(P.onGround){
    const f = FRICTION*dt;
    P.vx = Math.abs(P.vx) <= f ? 0 : P.vx - Math.sign(P.vx)*f;
  }
  const maxSpd = MAX_SPD * (rainActive ? RAIN_SPEED_FACTOR : 1);
  // Під час бусту дозволяємо короткочасно перевищити звичайну максимальну швидкість
  const speedCap = maxSpd * (P.boostT > 0 ? BOOST_MULT : 1.6);
  P.vx = Math.max(-speedCap, Math.min(speedCap, P.vx));
  if(P.boostT > 0) P.boostT = Math.max(0, P.boostT - dt);

  for(const pad of pads){
    const inside = P.onGround && P.x > pad.x && P.x < pad.x+pad.w;
    if(inside){
      // Прискорення спрацьовує один раз при заїзді на плиту, незалежно від
      // поточної швидкості (навіть якщо вона вже максимальна). Сила масштабується
      // від поточного ліміту швидкості, тож працює й під час дощу.
      if(!pad.wasInside){
        P.boostT = BOOST_TIME;
        P.vx = P.facing * maxSpd * BOOST_MULT;
        sfx.boost();
      }
      if(Math.random()<0.5) spawnParticle(P.x-25*P.facing, P.y-4, '#ffd54f', 60);
    }
    pad.wasInside = inside;
  }

  // Пряма перевірка клавіш/тачу для стрибка — використовує jump buffer і coyote time
  const jumpPressed = keys['w'] || keys['arrowup'] || keys[' '] || touchState.jump;
  // Jump if: pressed AND (on ground OR coyote time) OR jump buffer active AND (on ground OR coyote time)
  const canJump = (P.onGround || P.coyote > 0);
  /* fixpatch: стрибок лише по натисканню (+буфер), без авто-стрибків при утриманні */
  if(P.jumpBuf > 0 && canJump){
    P.vy = -JUMP_V; P.jumpBuf = 0; P.coyote = 0; P.onGround = false; P.standOn = null;
    sfx.jump();
    for(let i=0;i<5;i++) spawnParticle(P.x, P.y, '#c9b18a', 80);
  }
  // Decrease jump buffer each frame
  if(P.jumpBuf > 0) P.jumpBuf -= dt;

  P.prevY = P.y;
  P.vy = Math.min(950, P.vy + GRAV*dt);
  P.x += P.vx*dt;  P.y += P.vy*dt;
  P.x = Math.max(30, Math.min(WORLD_W-30, P.x));

  const oldMX = mover.x;
  mover.x = mover.baseX + Math.sin(shiftT*mover.speed)*mover.range;
  mover.dx = mover.x - oldMX;

  const wasGround = P.onGround;
  P.onGround = false; P.standOn = null;
  // [OPT] Early-exit завдяки сортуванню collisionSurfaces за x
  for(const s of collisionSurfaces){
    if(s.x > P.x + 20) continue; // [FIXJUMP] mover рухається, сортування за x не гарантоване
    if(P.x + 20 < s.x || P.x - 20 > s.x + s.w) continue;
    if(P.vy >= 0 && P.prevY <= s.y + 6 && P.y >= s.y){
      P.y = s.y; P.vy = 0; P.onGround = true; P.standOn = (s===mover)?mover:null;
      break;
    }
  }
  if(P.standOn) P.x += P.standOn.dx;

  if(wasGround && !P.onGround && P.vy >= 0){
    P.coyote = COYOTE;
  } else if(P.onGround){
    P.coyote = 0;
  } else if(P.coyote > 0){
    P.coyote = Math.max(0, P.coyote - dt);
  }

  if(!wasGround && P.onGround){
    P.landT = 0.24; sfx.land();
    for(let i=0;i<8;i++) spawnParticle(P.x+(Math.random()*40-20), P.y, '#bfa87f', 90);
  }
  if(P.landT > 0) P.landT -= dt;

  // [OPT] Толерантне порівняння float
  if(P.onGround && !P.standOn && Math.abs(P.y - GROUND_Y) < 0.5) cp = {x:P.x, y:P.y};

  if(P.y > H + 200 || !isFinite(P.x) || !isFinite(P.y)){ // [FIXJUMP]
    sfx.fall();
    // Повертаємо на останній чекпойнт на землі й скидаємо фізичний стан,
    // щоб не було зайвого кадру падіння/приземлення після відродження
    // [FIXJUMP] безпечний респаун: відступаємо від краю ями, щоб був розбіг і не висіти на 1px землі
    let rx = cp.x;
    for(const g of grounds){
      if(cp.x >= g.x - 20 && cp.x <= g.x + g.w + 20){
        rx = Math.max(g.x + 60, Math.min(g.x + g.w - 140, cp.x - 160));
        break;
      }
    }
    P.x = Math.max(30, Math.min(WORLD_W - 30, rx));
    P.y = GROUND_Y;
    P.vx = 0; P.vy = 0;
    P.onGround = true; P.standOn = null;
    P.prevY = P.y; P.coyote = 0; P.jumpBuf = 0; P.landT = 0; P.boostT = 0;
    const lost = Math.min(earningsPLN, FALL_PENALTY_PLN);
    earningsPLN = Math.max(0, +(earningsPLN - FALL_PENALTY_PLN).toFixed(2));
    if(lost > 0){
      popups.push({x:P.x, y:P.y-100, txt:`-${lost.toFixed(2)} zł`, t:1.4, c:'#ff6b6b'});
    }
  }

  const speedRatio = Math.abs(P.vx) / MAX_SPD;
  if(shiftT - lastScooterSnd >= 0.1){ lastScooterSnd = shiftT; updateScooterSound(speedRatio, P.onGround); }
  P.animT += dt * (1 + speedRatio * 1.6);

  exhaustTimer -= dt;
  if(exhaustTimer <= 0 && P.onGround && (dir!==0 || Math.random()<0.3)){
    exhaustTimer = dir!==0 ? 0.10 : 0.35;
    spawnParticle(P.x - 45*P.facing, P.y - 14, 'rgba(90,90,95,0.45)', 30, true);
  }

  updateEnemy(dt);
  updateOrders(dt);
  if(!running) return;
  updateParticles(dt);
  updateHUD();

  const maxCam = Math.max(0, WORLD_W - W);
  const target = P.x - W*0.42;
  camX += (Math.max(0, Math.min(maxCam, target)) - camX) * Math.min(1, 8*dt);
}

/* ---------- [6.5] Enemy AI ---------- */
function spawnEnemy(){
  // Поява з ПРАВОГО КРАЮ МАПИ (WORLD_W)
  const rightEdge = WORLD_W - 60;
  
  let spawnX = rightEdge;
  // Знаходимо найближчу платформу/ґрунт біля правого краю
  for(const g of grounds){
    if(g.x < rightEdge && g.x + g.w > rightEdge){
      spawnX = Math.max(g.x + 40, Math.min(g.x + g.w - 40, rightEdge));
      break;
    }
  }
  
  enemy.active = true;
  enemy.x = spawnX;
  enemy.y = GROUND_Y;
  enemy.vx = 0; enemy.vy = 0;
  enemy.facing = -1; // Завжди дивиться вліво (до гравця)
  enemy.onGround = true; enemy.animT = 0;
  enemy.pushCooldown = 0; enemy.attackT = 0;
  enemy.targetShop = null;
  enemy.stealTimer = 0;
  enemy.nextSpawnAt = shiftT + 20;
}

function updateEnemy(dt){
  if(!enemy.active){
    if(shiftT >= enemy.nextSpawnAt) spawnEnemy();
    return;
  }
  enemy.animT += dt;
  enemy.pushCooldown = Math.max(0, enemy.pushCooldown - dt);
  enemy.stealTimer = Math.max(0, enemy.stealTimer - dt);
  if(enemy.attackT > 0) enemy.attackT -= dt;

  const dx = P.x - enemy.x;
  let targetVx = 0;

  // Шукаємо найближчий ресторан із замовленням у радіусі 700 пікселів
  let nearbyShop = null;
  let minShopDist = 700;
  for(const s of shopsRT){
    if(s.pending.length > 0){
      const dist = s.x - enemy.x; // з урахуванням напрямку
      if(Math.abs(dist) < minShopDist){
        // Перевіряємо чи ресторан по дорозі або не дуже далеко в іншому боці
        minShopDist = Math.abs(dist);
        nearbyShop = s;
      }
    }
  }

  // Визначаємо ціль: ресторан з замовленням (якщо поруч) або гравець
  let targetX = P.x;
  if(nearbyShop){
    targetX = nearbyShop.x;
  }

  const targetDx = targetX - enemy.x;
  if(Math.abs(targetDx) > 10) enemy.facing = Math.sign(targetDx);
  targetVx = Math.abs(targetDx) > 14 ? enemy.facing * ENEMY_SPD : 0;

  enemy.vx += (targetVx - enemy.vx) * Math.min(1, 7 * dt);

  // Автоматичний стрибок через ями + стрибок на платформи до гравця
  if(enemy.onGround){
    const aheadX = enemy.x + enemy.facing * 35;
    const groundAhead = collisionSurfaces.some(s => s.y >= enemy.y - 8 && aheadX > s.x && aheadX < s.x + s.w) /* fixpatch: платформа над ямою не рахується землею */;
    
    // Перевірка: чи гравець вище на платформі
    const dy = P.y - enemy.y;
    const playerAbove = dy < -30 && Math.abs(dx) < 200;
    
    // Знаходимо платформу, на якій стоїть гравець (використовуємо collisionSurfaces як для гравця)
    let targetPlatform = null;
    if(playerAbove){
      for(const s of collisionSurfaces){
        // Гравець стоїть на цій поверхні
        if(Math.abs(P.y - s.y) < 15 && P.x + 20 > s.x && P.x - 20 < s.x + s.w){
          // І ворог може на неї стрибнути (поверхня над ворогом і доступна по х)
          if(s.y < enemy.y - 20 && enemy.x + 40 > s.x && enemy.x - 40 < s.x + s.w){
            targetPlatform = s;
            break;
          }
        }
      }
    }
    
    // Якщо цілімося на платформу — рухаємося до її центру для кращого стрибка
    if(targetPlatform && Math.abs(enemy.vx) > 30){
      const platformCenter = targetPlatform.x + targetPlatform.w / 2;
      const dirToPlatform = Math.sign(platformCenter - enemy.x);
      if(Math.abs(platformCenter - enemy.x) > 10){
        enemy.facing = dirToPlatform;
        targetVx = dirToPlatform * ENEMY_SPD * 1.2;
        enemy.vx += (targetVx - enemy.vx) * Math.min(1, 10 * dt);
      }
    }
    
    const shouldJumpGap = !groundAhead && Math.abs(enemy.vx) > 30;
    const shouldJumpToPlayer = targetPlatform && Math.abs(enemy.vx) > 50;
    
    if(shouldJumpGap || shouldJumpToPlayer){
      // Той самий стрибок що і у гравця (JUMP_V = 650)
      // Але з більшою горизонтальною швидкістю для досягнення платформи
      if(Math.abs(enemy.vx) < 280) enemy.vx = enemy.facing * 280;
      enemy.vy = -JUMP_V;
      enemy.onGround = false;
    }
  }

  enemy.prevY = enemy.y;
  enemy.vy = Math.min(950, enemy.vy + GRAV * dt);
  enemy.x += enemy.vx * dt;
  enemy.y += enemy.vy * dt;
  enemy.x = Math.max(40, Math.min(WORLD_W - 40, enemy.x));

  const wasGround = enemy.onGround;
  enemy.onGround = false;
  if(enemy.vy >= 0){
    for(const s of collisionSurfaces){
      if(enemy.x + 20 < s.x || enemy.x - 20 > s.x + s.w) continue;
      if(enemy.prevY <= s.y + 6 && enemy.y >= s.y){
        enemy.y = s.y; enemy.vy = 0; enemy.onGround = true;
        break;
      }
    }
  }
  if(!wasGround && enemy.onGround){
    for(let i = 0; i < 5; i++) spawnParticle(enemy.x + (Math.random()*30 - 15), enemy.y, '#bfa87f', 70);
  }

  // Якщо впав у яму — швидкий респавн з правої сторони
  if(enemy.y > H + 200){
    respawnEnemyRightSide();
    return;
  }

  // Крадіжка замовлень у ресторанах (коли проходить повз ресторан із замовленням)
  if(enemy.onGround && enemy.stealTimer <= 0){
    for(const s of shopsRT){
      if(s.pending.length && Math.abs(enemy.x - s.x) < 58){
        s.pending.shift();
        totalPendingCount = Math.max(0, totalPendingCount - 1);
        enemy.stealTimer = 1.5;
        enemy.attackT = 0.45;
        sfx.steal();
        popups.push({x:s.x, y:s.y-60, txt:'💸 Stolen!', t:1.2, c:'#ff6b6b'});
        break;
      }
    }
  }

  // Зіткнення з гравцем — Володимир завжди атакує і відштовхує
  const nearX = Math.abs(P.x - enemy.x) < 58;
  const nearY = Math.abs(P.y - enemy.y) < 85;
  if(nearX && nearY && enemy.pushCooldown <= 0){
    enemy.attackT = 0.5;
    const pushDir = Math.sign(P.x - enemy.x) || enemy.facing;
    P.vx = pushDir * 520;
    P.vy = Math.min(P.vy, -320);
    P.onGround = false; P.standOn = null;
    enemy.vx = -pushDir * 160;
    enemy.pushCooldown = 1.0;
    sfx.bump();
    for(let i = 0; i < 8; i++)
      spawnParticle((P.x + enemy.x) / 2, P.y - 40, '#ffcc66', 120);
  }
}

function respawnEnemyRightSide(){
  // Поява з ПРАВОГО КРАЮ МАПИ (WORLD_W)
  const rightEdge = WORLD_W - 60;
  
  let spawnX = rightEdge;
  for(const g of grounds){
    if(g.x < rightEdge && g.x + g.w > rightEdge){
      spawnX = Math.max(g.x + 40, Math.min(g.x + g.w - 40, rightEdge));
      break;
    }
  }
  
  enemy.active = true;
  enemy.x = spawnX;
  enemy.y = GROUND_Y;
  enemy.vx = 0; enemy.vy = 0;
  enemy.facing = -1; // Завжди дивиться вліво
  enemy.onGround = true; enemy.animT = 0;
  enemy.pushCooldown = 0; enemy.attackT = 0;
  enemy.targetShop = null;
  enemy.stealTimer = 0;
  enemy.nextSpawnAt = shiftT + 20;
}

function updateOrders(dt){
  // 1. Забираємо замовлення
  for(const s of shopsRT){
    const nearShopX = Math.abs(P.x - s.x) < 62;
    const nearGroundY = Math.abs(P.y - GROUND_Y) < 42;

    if(nearShopX && nearGroundY &&
       orders.length < CAPACITY && s.pending.length){
      const target = pickCustomerForShop(s.x);
      if(!target) continue;

      const o = s.pending.shift();
      totalPendingCount--;
      o.target = target;
      o.takenAt = shiftT;

      orders.push(o);
      recalcTargetedCustomers();
      recalcCustomerOrdersMap();

      orderTimer = 8;
      sfx.pickup();
      popups.push({
        x:s.x,
        y:GROUND_Y-145,
        txt:`ORDER (${orders.length}/${CAPACITY})`,
        t:1.3,
        c:'#FFC107'
      });
    }
  }

  // 2. [OPT] Видаляємо прострочені замовлення без нових масивів
  for(const s of shopsRT){
    if(!s.pending.length) continue;
    for(let i = s.pending.length - 1; i >= 0; i--){
      if(shiftT - s.pending[i].born >= PATIENCE){
        s.pending.splice(i, 1);
        totalPendingCount--;
      }
    }
  }

  // 3. Обробка доставки
  for(let i = orders.length - 1; i >= 0; i--){
    const order = orders[i];
    const target = order.target;

    const nearCustomer = Math.abs(P.x - target.x) < 62;
    const sameHeight = Math.abs(P.y - target.y) < 48;

    if(nearCustomer && sameHeight){
      const elapsed = Math.max(0, shiftT - order.takenAt);
      const tip = MAX_TIP_PLN * Math.max(0, 1 - elapsed / PATIENCE);
      const payment = +(BASE_PAY_PLN + tip).toFixed(2);

      earningsPLN = +(earningsPLN + payment).toFixed(2);
      delivered++;

      popups.push({
        x: target.x,
        y: target.y - 145,
        txt: `+${payment.toFixed(2)} zł`,
        t: 1.6,
        c: '#7CFC90'
      });

      orders.splice(i, 1);
      recalcTargetedCustomers();
      recalcCustomerOrdersMap();
      sfx.deliver();

      if(delivered >= GOAL_DELIVERIES){
        delivered = GOAL_DELIVERIES;
        finishShift();
        return;
      }
    }
  }

  // Звук один раз, коли на мапі зовсім не залишилося замовлень
  const noOrdersAvailable = orders.length === 0 && totalPendingCount === 0;
  if(noOrdersAvailable){
    if(!noOrdersSoundPlayed){
      noOrdersTimer += dt;
      if(noOrdersTimer >= NO_ORDERS_DELAY){
        playMp3(noOrdersMp3);
        noOrdersSoundPlayed = true;
      }
    }
  } else {
    noOrdersTimer = 0;
    noOrdersSoundPlayed = false;
  }

  if(!running) return;

  orderTimer -= dt;
  if(orderTimer <= 0){
    const spawned = spawnOrder();
    orderTimer = spawned ? 8 : 3;
  }
}

function spawnParticle(x,y,color,spd,exhaust=false){
  particles.push({ x, y, vx:(Math.random()-0.5)*spd, vy:-Math.random()*spd*0.7-(exhaust?25:10),
    life:0.5+Math.random()*0.4, maxLife:0.9, color, r: exhaust?4+Math.random()*4:2+Math.random()*3, exhaust });
}
function updateParticles(dt){
  for(let i=particles.length-1;i>=0;i--){
    const p = particles[i];
    p.life -= dt; p.x += p.vx*dt; p.y += p.vy*dt;
    if(p.exhaust){ p.vy -= 30*dt; p.r += 6*dt; } else p.vy += 300*dt;
    if(p.life<=0){ particles[i] = particles[particles.length-1]; particles.pop(); }
  }
  for(let i=popups.length-1;i>=0;i--){
    const t = popups[i]; t.t -= dt; t.y -= 40*dt;
    if(t.t<=0){ popups[i] = popups[popups.length-1]; popups.pop(); }
  }
}

