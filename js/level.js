/* level.js — Globo Rush modular optimized build */
"use strict";
/* ---------- [4] Level data ---------- */
const grounds = [
  {x:-200, w:1700},
  {x:1650, w:1350},
  {x:3150, w:1450},
  {x:4750, w:1650},
];
const pads = [ {x:1180, w:110, wasInside:false}, {x:4180, w:110, wasInside:false} ];

// [OPT] Pre-allocated arrays to avoid GC pressure in hot paths
const PARALLAX_REPS = [0, 2200, -2200];
const BUTTON_NAMES = ['jump', 'left', 'right'];
const PLATS_MOVER = [];
const candidatePool = [];
const objectivePool = [];
const slotPool = [];
const shops = [280, 1950, 3550, 5050].map(x => ({x, pending:[]}));
const ORDER_COLORS = ['#e74c3c','#3498db','#9b59b6','#1abc9c','#e67e22','#f06292'];

function genLayer(seed, count, minH, maxH, colors){
  let s = seed, arr = [];
  const rnd = () => (s = (s*16807)%2147483647) / 2147483647;
  for(let i=0;i<count;i++){
    arr.push({ x: rnd()*2200, w: 70+rnd()*90, h: minH+rnd()*(maxH-minH),
               c: colors[(rnd()*colors.length)|0], win: rnd()>0.3 });
  }
  arr.sort((a,b)=>a.x-b.x);
  return arr;
}
const bldFar  = genLayer(1234, 16, 120, 260, ['#7fa8c9','#8fb4d2','#749dc0']);
const bldNear = genLayer(9876, 14, 160, 330, ['#5d7f9e','#6b8aa8','#527492','#75939f']);

