// hud.js — everything drawn over the world: the race HUD (lap counter,
// position, speed readout, lap times, minimap), the countdown lights, the
// title screen with car choice, and the results table.

import { track } from './track.js';
import { CAR_TYPES } from './car.js';

export function formatTime(t) {
  if (!t || t <= 0) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const ms = Math.floor((t * 1000) % 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(8,18,28,0.72)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

export function drawRaceHUD(ctx, race) {
  const p = race.player;
  const pos = race.standings.indexOf(p) + 1;

  // Lap and position, top left.
  panel(ctx, 18, 16, 208, 86);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`LAP ${Math.min(p.lap, race.totalLaps)}/${race.totalLaps}`, 34, 52);
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillStyle = '#ffd23e';
  ctx.fillText(`POS ${pos}/${race.cars.length}`, 34, 84);

  // Lap times, top right.
  panel(ctx, 1052, 16, 210, 86);
  ctx.fillStyle = '#fff';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText(`TIME  ${formatTime(race.raceTime - p.lapStart)}`, 1068, 42);
  ctx.fillText(`LAST  ${formatTime(p.lastLap)}`, 1068, 66);
  ctx.fillStyle = '#8be09a';
  ctx.fillText(`BEST  ${formatTime(p.bestLap)}`, 1068, 90);

  // Speed readout, bottom right: the big number the screenshots must show.
  panel(ctx, 1046, 668, 216, 116);
  const kmh = Math.round(Math.hypot(p.vx, p.vy) * 0.62);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 62px system-ui, sans-serif';
  ctx.fillText(String(kmh), 1154, 736);
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillStyle = '#9fd8ef';
  ctx.fillText('km/h', 1154, 764);
  ctx.textAlign = 'left';

  drawMinimap(ctx, race);

  if (race.message && race.time < race.messageUntil) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillStyle = '#ffd23e';
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 7;
    const y = 150;
    ctx.strokeText(race.message, 640, y);
    ctx.fillText(race.message, 640, y);
    ctx.textAlign = 'left';
  }
}

function drawMinimap(ctx, race) {
  const w = 238, h = 162, x = 18, y = 800 - h - 16;
  panel(ctx, x, y, w, h);
  const sx = (wx) => x + 12 + (wx / 2800) * (w - 24);
  const sy = (wy) => y + 10 + (wy / 1900) * (h - 20);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  const s = track.samples;
  ctx.moveTo(sx(s[0].x), sy(s[0].y));
  for (let i = 12; i < s.length; i += 12) ctx.lineTo(sx(s[i].x), sy(s[i].y));
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = '#ff7a26';
  ctx.beginPath();
  ctx.arc(sx(track.volcano.x), sy(track.volcano.y), 5, 0, Math.PI * 2);
  ctx.fill();
  for (const car of race.cars) {
    ctx.fillStyle = car === race.player ? '#ffffff' : car.color.body;
    ctx.beginPath();
    ctx.arc(sx(car.x), sy(car.y), car === race.player ? 5 : 4, 0, Math.PI * 2);
    ctx.fill();
    if (car === race.player) {
      ctx.strokeStyle = '#ffd23e';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}

export function drawCountdown(ctx, lit) {
  // Three red lamps, then green: the start that feels like a start.
  panel(ctx, 490, 92, 300, 108);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = lit > i ? (lit >= 4 ? '#37d95a' : '#e23b2e') : '#3a4149';
    ctx.beginPath();
    ctx.arc(565 + i * 75, 146, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

const CHOICES = [
  { type: 'wedge', color: { body: '#7a3fd1', trim: '#ffd23e' }, blurb: 'Fastest here. Nervous rear end — brake early, feed the power in gently.' },
  { type: 'gt',    color: { body: '#d6342c', trim: '#f5f5f5' }, blurb: 'The balanced tourer. Not the quickest anywhere, rarely wrong anywhere.' },
  { type: 'rally', color: { body: '#1f8a4c', trim: '#ffffff' }, blurb: 'Slowest top speed, glued to the road. Forgives every mistake but one: being slow.' },
];

export function carChoices() {
  return CHOICES;
}

export function drawTitle(ctx, selected, time) {
  ctx.fillStyle = 'rgba(4,20,30,0.55)';
  ctx.fillRect(0, 0, 1280, 800);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.fillText('KRAKATAU GP', 640, 150);
  ctx.fillStyle = '#ffffff';
  ctx.font = '24px system-ui, sans-serif';
  ctx.fillText('Island circuit racing under a live volcano — 3 laps, 6 cars, one winner.', 640, 192);

  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('CHOOSE YOUR CAR  (← → then ENTER)', 640, 258);

  CHOICES.forEach((choice, i) => {
    const x = 190 + i * 310;
    const y = 300;
    const active = i === selected;
    ctx.fillStyle = active ? 'rgba(255,210,62,0.16)' : 'rgba(8,18,28,0.75)';
    ctx.beginPath();
    ctx.roundRect(x, y, 280, 300, 14);
    ctx.fill();
    ctx.strokeStyle = active ? '#ffd23e' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = active ? 3.5 : 1.5;
    ctx.stroke();
    // A still of the car, drawn by the same routine the race uses.
    ctx.save();
    ctx.translate(x + 140, y + 74);
    ctx.scale(2.1, 2.1);
    ctx.rotate(-Math.PI / 2 + Math.sin(time * 1.4 + i) * 0.05);
    drawChoiceCar(ctx, choice);
    ctx.restore();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(CAR_TYPES[choice.type].name, x + 140, y + 168);
    statBar(ctx, x + 30, y + 192, 'SPEED', CAR_TYPES[choice.type].topSpeed / 480);
    statBar(ctx, x + 30, y + 222, 'GRIP', CAR_TYPES[choice.type].grip);
    statBar(ctx, x + 30, y + 252, 'ACCEL', CAR_TYPES[choice.type].accel / 320);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '14.5px system-ui, sans-serif';
    wrapText(ctx, choice.blurb, x + 140, y + 282, 248, 19);
  });

  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillText('Drive: WASD or arrows · Drift: SPACE · Mute: M · The hairpin bites — brake for it.', 640, 668);
  ctx.textAlign = 'left';
}

function drawChoiceCar(ctx, choice) {
  // A lightweight stand-in car object for the shared drawing routine.
  const fake = { type: choice.type, color: choice.color, steer: 0, number: '' };
  // drawCar is imported lazily to keep hud free of a cycle at module load.
  drawChoiceCarImpl(ctx, fake);
}
let drawChoiceCarImpl = () => {};
export function bindCarDrawer(fn) {
  drawChoiceCarImpl = fn;
}

function statBar(ctx, x, y, label, frac) {
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y + 4);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(x + 52, y - 6, 150, 10);
  ctx.fillStyle = '#ffd23e';
  ctx.fillRect(x + 52, y - 6, 150 * Math.min(1, frac), 10);
}

function wrapText(ctx, text, cx, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, cx, yy);
      line = word;
      yy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, cx, yy);
}

export function drawResults(ctx, race) {
  ctx.fillStyle = 'rgba(4,20,30,0.62)';
  ctx.fillRect(0, 0, 1280, 800);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 58px system-ui, sans-serif';
  ctx.fillText('RACE COMPLETE', 640, 128);
  const playerPos = race.standings.indexOf(race.player) + 1;
  ctx.fillStyle = '#fff';
  ctx.font = '26px system-ui, sans-serif';
  ctx.fillText(playerPos === 1 ? 'You win the Krakatau GP!' : `You finish ${ordinal(playerPos)} — the volcano keeps its trophy this time.`, 640, 172);

  panel(ctx, 340, 210, 600, 356);
  ctx.font = 'bold 21px system-ui, sans-serif';
  race.standings.forEach((car, i) => {
    const y = 262 + i * 52;
    const isPlayer = car === race.player;
    ctx.fillStyle = isPlayer ? '#ffd23e' : '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}.`, 384, y);
    ctx.fillStyle = car.color.body;
    ctx.fillRect(424, y - 17, 30, 18);
    ctx.fillStyle = isPlayer ? '#ffd23e' : '#ffffff';
    ctx.fillText(car.driver + (isPlayer ? ' (YOU)' : ''), 470, y);
    ctx.textAlign = 'right';
    ctx.fillText(car.finished ? formatTime(car.finishTime) : 'DNF', 896, y);
    ctx.textAlign = 'center';
  });
  ctx.fillStyle = '#fff';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText(`Your best lap: ${formatTime(race.player.bestLap)}`, 640, 606);
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('Press R to race again · ENTER for a different car', 640, 652);
  ctx.textAlign = 'left';
}

function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th'][n - 1] || `${n}th`;
}
