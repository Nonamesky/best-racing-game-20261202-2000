// render.js — the island world: sea, sand, grass, the volcano, the circuit
// itself with kerbs and a chequered start line, scenery, tyre marks and
// smoke. Everything is drawn from the track's own spline, so the circuit in
// the screenshots is the circuit the physics drives on.

import { track } from './track.js';

let roadPath = null;
let kerbSegments = [];
let palms = [];
let rocks = [];

function buildStatic() {
  const s = track.samples;
  roadPath = new Path2D();
  roadPath.moveTo(s[0].x, s[0].y);
  for (let i = 1; i < s.length; i++) roadPath.lineTo(s[i].x, s[i].y);
  roadPath.closePath();

  // Kerbs live where the road bends hard.
  kerbSegments = [];
  for (let i = 0; i < s.length; i += 6) {
    if (s[i].curv > 0.016) kerbSegments.push(i);
  }

  // Deterministic scenery: palms and rocks scattered beside the road.
  let seed = 1234567;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  palms = [];
  rocks = [];
  for (let i = 0; i < s.length; i += 17) {
    const sm = s[i];
    const side = rnd() > 0.5 ? 1 : -1;
    const off = track.roadHalf + 60 + rnd() * 200;
    const x = sm.x + -Math.sin(sm.angle) * off * side;
    const y = sm.y + Math.cos(sm.angle) * off * side;
    if (Math.hypot(x - track.volcano.x, y - track.volcano.y) < track.volcano.r + 40) continue;
    if (rnd() > 0.42) palms.push({ x, y, s: 0.8 + rnd() * 0.7, lean: rnd() * 0.5 - 0.25 });
    else if (rnd() > 0.6) rocks.push({ x, y, r: 6 + rnd() * 13 });
  }
}
buildStatic();

// ---- effects: tyre marks and smoke -------------------------------------

const marks = []; // {x, y, angle, life}
const smoke = []; // {x, y, vx, vy, life, max}

export function spawnMark(x, y, angle) {
  if (marks.length > 900) marks.shift();
  marks.push({ x, y, angle, life: 1 });
}
export function spawnSmoke(x, y, vx, vy) {
  if (smoke.length > 240) smoke.shift();
  smoke.push({ x, y, vx, vy, life: 1, max: 0.9 + Math.random() * 0.5 });
}
export function updateEffects(dt) {
  for (const m of marks) m.life -= dt * 0.02;
  for (let i = marks.length - 1; i >= 0; i--) if (marks[i].life <= 0) marks.splice(i, 1);
  for (const p of smoke) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= (1 - dt * 1.4); p.vy *= (1 - dt * 1.4);
    p.life -= dt / p.max;
  }
  for (let i = smoke.length - 1; i >= 0; i--) if (smoke[i].life <= 0) smoke.splice(i, 1);
}
export function drawMarks(ctx) {
  ctx.fillStyle = '#20242a';
  for (const m of marks) {
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(m.angle);
    ctx.globalAlpha = 0.35 * m.life;
    ctx.fillRect(-7, -2.5, 14, 5);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}
export function drawSmoke(ctx) {
  for (const p of smoke) {
    const r = 7 + (1 - p.life) * 20;
    ctx.fillStyle = `rgba(235,238,240,${0.34 * p.life})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---- the world ----------------------------------------------------------

export function drawWorld(ctx, cam, time) {
  const vw = 1280 / cam.scale;
  const vh = 800 / cam.scale;
  const x0 = cam.x - vw / 2 - 80;
  const y0 = cam.y - vh / 2 - 80;

  // Sea with a soft radial light and drifting sparkle.
  const sea = ctx.createRadialGradient(cam.x, cam.y, 100, cam.x, cam.y, 1500);
  sea.addColorStop(0, '#116a86');
  sea.addColorStop(1, '#083b52');
  ctx.fillStyle = sea;
  ctx.fillRect(x0, y0, vw + 160, vh + 160);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let i = 0; i < 40; i++) {
    const sx = x0 + ((i * 733 + Math.floor(time * 12)) % (vw + 160));
    const sy = y0 + ((i * 389) % (vh + 160));
    ctx.fillRect(sx, sy, 22, 2);
  }

  // Island: sand rim, then grass, stroked along the circuit.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#e6cf9a';
  ctx.lineWidth = track.roadHalf * 2 + 300;
  ctx.stroke(roadPath);
  ctx.strokeStyle = '#57a75a';
  ctx.lineWidth = track.roadHalf * 2 + 190;
  ctx.stroke(roadPath);
  // Infield green under the volcano.
  ctx.fillStyle = '#57a75a';
  ctx.beginPath();
  ctx.arc(track.volcano.x, track.volcano.y, track.volcano.r + 120, 0, Math.PI * 2);
  ctx.fill();
  // Mowing stripes on the infield: two translucent rings.
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 46;
  for (const r of [track.volcano.r + 30, track.volcano.r + 90]) {
    ctx.beginPath();
    ctx.arc(track.volcano.x, track.volcano.y, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawVolcano(ctx, time);

  // Rocks and palms sit under the road's edge line pass.
  for (const r of rocks) {
    ctx.fillStyle = '#8b8f8c';
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.arc(r.x - r.r * 0.3, r.y - r.r * 0.3, r.r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }

  // Road: white edge, asphalt, centre dashes on the straights.
  ctx.strokeStyle = '#f4f6f4';
  ctx.lineWidth = track.roadHalf * 2 + 7;
  ctx.stroke(roadPath);
  ctx.strokeStyle = '#33373d';
  ctx.lineWidth = track.roadHalf * 2;
  ctx.stroke(roadPath);

  // Kerbs on the hard corners, alternating red and white.
  const s = track.samples;
  for (let k = 0; k < kerbSegments.length; k++) {
    const i = kerbSegments[k];
    const sm = s[i];
    const nx = -Math.sin(sm.angle);
    const ny = Math.cos(sm.angle);
    ctx.strokeStyle = k % 2 ? '#e8e8e8' : '#d63a2f';
    ctx.lineWidth = 9;
    for (const sideSign of [-1, 1]) {
      const off = (track.roadHalf + 3) * sideSign;
      ctx.beginPath();
      ctx.moveTo(sm.x + nx * off, sm.y + ny * off);
      const nxS = s[(i + 6) % s.length];
      const nnx = -Math.sin(nxS.angle);
      const nny = Math.cos(nxS.angle);
      ctx.lineTo(nxS.x + nnx * off, nxS.y + nny * off);
      ctx.stroke();
    }
  }

  drawStartLine(ctx);
  drawGrandstand(ctx);
  for (const p of palms) drawPalm(ctx, p);
}

function drawVolcano(ctx, time) {
  const v = track.volcano;
  const layers = [
    [1.0, '#6d6a63'], [0.78, '#7d7a72'], [0.56, '#8f8b81'], [0.34, '#a39f93'],
  ];
  for (const [f, col] of layers) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(v.x, v.y + v.r * (1 - f) * 0.35, v.r * f, v.r * f * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Crater with a lava heart.
  ctx.fillStyle = '#4c463f';
  ctx.beginPath();
  ctx.ellipse(v.x, v.y - v.r * 0.18, v.r * 0.3, v.r * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff7a26';
  ctx.beginPath();
  ctx.ellipse(v.x, v.y - v.r * 0.18, v.r * 0.19, v.r * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffc46b';
  ctx.beginPath();
  ctx.ellipse(v.x, v.y - v.r * 0.18, v.r * 0.09, v.r * 0.06, 0, 0, Math.PI * 2);
  ctx.fill();
  // Slow smoke from the crater.
  for (let i = 0; i < 3; i++) {
    const ph = (time * 0.07 + i / 3) % 1;
    ctx.fillStyle = `rgba(230,230,230,${0.25 * (1 - ph)})`;
    ctx.beginPath();
    ctx.arc(v.x + ph * 60 - 20, v.y - v.r * 0.25 - ph * 120, 16 + ph * 42, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStartLine(ctx) {
  const s0 = track.samples[0];
  const nx = -Math.sin(s0.angle);
  const ny = Math.cos(s0.angle);
  const fx = Math.cos(s0.angle);
  const fy = Math.sin(s0.angle);
  // Chequered band across the road.
  const cell = (track.roadHalf * 2) / 8;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 8; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#15181c' : '#f5f5f5';
      const cx = s0.x + fx * (r - 1) * cell + nx * (-track.roadHalf + c * cell);
      const cy = s0.y + fy * (r - 1) * cell + ny * (-track.roadHalf + c * cell);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(s0.angle);
      ctx.fillRect(0, 0, cell, cell);
      ctx.restore();
    }
  }
  // Gantry over the line.
  ctx.strokeStyle = '#26303a';
  ctx.lineWidth = 7;
  for (const sideSign of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s0.x + nx * (track.roadHalf + 16) * sideSign, s0.y + ny * (track.roadHalf + 16) * sideSign);
    ctx.lineTo(s0.x + nx * (track.roadHalf + 16) * sideSign - fx * 0, s0.y + ny * (track.roadHalf + 16) * sideSign);
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(s0.angle);
  ctx.fillStyle = '#123c5e';
  ctx.fillRect(-14, -track.roadHalf - 30, 28, 20);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.save();
  ctx.rotate(Math.PI / 2);
  ctx.fillText('KRAKATAU GP', 0, 4);
  ctx.restore();
  ctx.restore();
}

function drawGrandstand(ctx) {
  // A small stand on the outside of the start straight.
  const x = 1080, y = 1740;
  ctx.fillStyle = '#274b63';
  ctx.fillRect(x - 190, y - 34, 380, 68);
  ctx.fillStyle = '#e8b23a';
  ctx.fillRect(x - 190, y - 44, 380, 12);
  let seed = 99;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const cols = ['#e2492f', '#ffd23e', '#ffffff', '#2456d6', '#1f9d63'];
  for (let i = 0; i < 130; i++) {
    ctx.fillStyle = cols[Math.floor(rnd() * cols.length)];
    ctx.fillRect(x - 180 + rnd() * 360, y - 26 + rnd() * 52, 5, 5);
  }
}

function drawPalm(ctx, p) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(p.s, p.s);
  ctx.strokeStyle = '#7a5a34';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(p.lean * 14, -8, p.lean * 22, -16);
  ctx.stroke();
  ctx.strokeStyle = '#2e8b47';
  ctx.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + p.lean;
    ctx.beginPath();
    ctx.moveTo(p.lean * 22, -16);
    ctx.quadraticCurveTo(p.lean * 22 + Math.cos(a) * 12, -16 + Math.sin(a) * 6 - 4, p.lean * 22 + Math.cos(a) * 20, -16 + Math.sin(a) * 10 + 5);
    ctx.stroke();
  }
  ctx.restore();
}
