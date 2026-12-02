// main.js — Krakatau GP: boot, the race state machine (title, countdown,
// racing, results), the camera, collisions and effects. The world, cars,
// rivals and HUD live in their own modules; this file runs the race.

import { track, sampleAtDistance } from './track.js';
import { makeCar, stepCar, collideCars, drawCar, speedOf } from './car.js';
import { RIVALS, driveAI } from './ai.js';
import { drawWorld, drawMarks, drawSmoke, spawnMark, spawnSmoke, updateEffects } from './render.js';
import { drawRaceHUD, drawCountdown, drawTitle, drawResults, carChoices, bindCarDrawer } from './hud.js';
import { initInput, readDriveInput, wasPressed, clearPressed } from './input.js';
import { initAudio, updateEngine, countdownBeep, finishJingle, setMuted, isMuted } from './audio.js';

bindCarDrawer(drawCar);

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const TOTAL_LAPS = 3;

const params = new URLSearchParams(location.search);
const DEMO = params.get('demo') === '1';
const SCENE = params.get('scene') || '';

let rngState = 20261203;
function rng() {
  rngState |= 0;
  rngState = (rngState + 0x6D2B79F5) | 0;
  let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const race = {
  phase: 'title',
  time: 0,
  raceTime: 0,
  cars: [],
  player: null,
  standings: [],
  totalLaps: TOTAL_LAPS,
  message: '',
  messageUntil: 0,
  countdownT: 0,
  lit: 0,
  selectedCar: 1,
  finishWait: 0,
};

const cam = { x: track.volcano.x, y: track.volcano.y, scale: 0.42 };

function placeOnGrid(car, slot) {
  const n = track.samples.length;
  const spacing = track.totalLength / n;
  const back = 66 + Math.floor(slot / 2) * 66;
  const idx = ((n - Math.round(back / spacing)) % n + n) % n;
  const s = track.samples[idx];
  const lat = (slot % 2 === 0 ? -1 : 1) * 27;
  car.x = s.x + -Math.sin(s.angle) * lat;
  car.y = s.y + Math.cos(s.angle) * lat;
  car.angle = s.angle;
  car.sIdx = idx;
  car.raceDist = -back;
  car.startDist = -back;
  car.number = slot + 1;
}

function setupRace(playerType) {
  rngState = 20261203;
  race.cars = [];
  const choices = carChoices();
  const playerColor = choices.find((c) => c.type === playerType).color;
  const player = makeCar(playerType, playerColor, 'YOU', 0, 0, 0);
  race.player = player;
  // Grid: the player starts fourth, in the middle of the fight.
  const grid = [];
  const rivals = RIVALS.map((r) => makeCar(r.type, r.color, r.driver, 0, 0, 0));
  grid.push(rivals[0], rivals[1], rivals[2], player, rivals[3], rivals[4]);
  grid.forEach((car, i) => placeOnGrid(car, i));
  race.cars = grid;
  race.standings = [...grid];
  race.raceTime = 0;
  race.countdownT = 0;
  race.lit = 0;
  race.finishWait = 0;
  race.message = '';
  race.phase = 'countdown';
  cam.x = player.x;
  cam.y = player.y;
  cam.scale = 1;
}

function playerInput() {
  if (DEMO) {
    return driveAI(race.player, { skill: 0.97, nerve: 0.55 }, race.player.raceDist, 1 / 60, rng);
  }
  return readDriveInput();
}

function stepRace(dt) {
  race.raceTime += dt;
  const p = race.player;
  for (const car of race.cars) {
    let input;
    if (car === p) input = playerInput();
    else {
      const profile = RIVALS.find((r) => r.driver === car.driver);
      input = driveAI(car, profile, p.raceDist, dt, rng);
    }
    if (car.finished) input = { throttle: 0.2, steer: input.steer, drift: false };
    const wasLap = car.lap;
    stepCar(car, input, dt, race.raceTime);
    if (car === p && car.lap > wasLap) {
      if (car.lap === TOTAL_LAPS) showMessage('FINAL LAP');
      if (car.lap === TOTAL_LAPS + 1) showMessage('FINISH!');
    }
    if (!car.finished && car.raceDist >= TOTAL_LAPS * track.totalLength) {
      car.finished = true;
      car.finishTime = race.raceTime;
      if (car === p) finishJingle();
    }
    // Tyre marks and smoke from sliding rear wheels.
    if (car.smoke > 0) {
      const bx = car.x - Math.cos(car.angle) * 16;
      const by = car.y - Math.sin(car.angle) * 16;
      spawnSmoke(bx, by, -car.vx * 0.12, -car.vy * 0.12);
      if (car.drifting) spawnMark(bx, by, car.angle);
    }
  }
  for (let i = 0; i < race.cars.length; i++) {
    for (let j = i + 1; j < race.cars.length; j++) {
      collideCars(race.cars[i], race.cars[j]);
    }
  }
  race.standings = [...race.cars].sort((a, b) => b.raceDist - a.raceDist);
  if (p.finished) {
    race.finishWait += dt;
    if (race.cars.every((c) => c.finished) || race.finishWait > 9) {
      race.phase = 'results';
    }
  }
}

function showMessage(text) {
  race.message = text;
  race.messageUntil = race.time + 2.4;
}

function updateCamera(dt) {
  if (race.phase === 'title') {
    cam.x += (track.volcano.x - cam.x) * dt * 1.5;
    cam.y += (track.volcano.y - cam.y) * dt * 1.5;
    cam.scale += (0.42 - cam.scale) * dt * 1.5;
    return;
  }
  const p = race.player;
  const look = 0.42;
  const tx = p.x + p.vx * look;
  const ty = p.y + p.vy * look;
  const k = 1 - Math.pow(0.0015, dt);
  cam.x += (tx - cam.x) * k;
  cam.y += (ty - cam.y) * k;
  const targetScale = 1.04 - Math.min(0.16, speedOf(p) / 2800);
  cam.scale += (targetScale - cam.scale) * dt * 2;
}

function draw() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, 1280, 800);
  ctx.save();
  ctx.translate(640, 400);
  ctx.scale(cam.scale, cam.scale);
  ctx.translate(-cam.x, -cam.y);
  drawWorld(ctx, cam, race.time);
  drawMarks(ctx);
  // Cars in race order, leader last so it sits on top.
  for (const car of [...race.standings].reverse()) drawCar(ctx, car);
  drawSmoke(ctx);
  ctx.restore();

  if (race.phase === 'title') {
    drawTitle(ctx, race.selectedCar, race.time);
  } else {
    drawRaceHUD(ctx, race);
    if (race.phase === 'countdown') drawCountdown(ctx, race.lit);
    if (race.phase === 'results') drawResults(ctx, race);
  }
}

let last = performance.now();
function frame(now) {
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  race.time += dt;

  if (race.phase === 'title') {
    if (wasPressed('ArrowLeft') || wasPressed('KeyA')) race.selectedCar = (race.selectedCar + 2) % 3;
    if (wasPressed('ArrowRight') || wasPressed('KeyD')) race.selectedCar = (race.selectedCar + 1) % 3;
    if (wasPressed('Enter') || wasPressed('Space')) {
      initAudio();
      setupRace(carChoices()[race.selectedCar].type);
    }
  } else if (race.phase === 'countdown') {
    // The grid screenshot scene holds the lights so the frame can be taken.
    if (!(DEMO && SCENE === 'grid')) race.countdownT += dt;
    const lit = race.countdownT < 0.9 ? 1 : race.countdownT < 1.8 ? 2 : race.countdownT < 2.7 ? 3 : 4;
    if (lit !== race.lit) {
      race.lit = lit;
      countdownBeep(lit === 4);
    }
    if (race.countdownT >= 2.7) {
      race.phase = 'racing';
      showMessage('GO!');
    }
  } else if (race.phase === 'racing') {
    stepRace(dt);
  } else if (race.phase === 'results') {
    if (wasPressed('KeyR')) setupRace(race.player.type);
    if (wasPressed('Enter')) race.phase = 'title';
  }
  if (wasPressed('KeyM')) setMuted(!isMuted());

  updateEffects(dt);
  updateCamera(dt);
  const p = race.player;
  updateEngine(p ? speedOf(p) : 0, p ? p.smoke > 0 : false, race.phase === 'racing');
  draw();
  clearPressed();
  requestAnimationFrame(frame);
}

// Demo scenes for screenshots: run the simulation ahead so the frame shows
// a real moment of a real race, driven by the game's own physics and AI.
function prepareScene() {
  const type = carChoices()[race.selectedCar].type;
  setupRace(type);
  race.phase = 'racing';
  if (SCENE === 'grid') {
    race.phase = 'countdown';
    race.countdownT = 1.85;
    race.lit = 3;
    cam.x = race.player.x - 60;
    cam.y = race.player.y - 40;
    cam.scale = 1.15;
    return;
  }
  const step = 1 / 30;
  const runUntil = (cond, maxSteps) => {
    let i = 0;
    while (!cond() && i < maxSteps) {
      stepRace(step);
      i++;
    }
  };
  if (SCENE === 'battle') {
    // Into lap 2, closing on the Caldera Hairpin with rivals around.
    runUntil(() => race.player.raceDist > track.totalLength * 1.32, 30 * 90);
  } else if (SCENE === 'coast') {
    // Lap 1, flat out up the east coast sweeper.
    runUntil(() => race.player.raceDist > track.totalLength * 0.24, 30 * 40);
  } else if (SCENE === 'finish') {
    // Moments before the player takes the flag on lap 3.
    runUntil(() => race.player.raceDist > track.totalLength * TOTAL_LAPS - 210, 30 * 300);
    showMessage('FINISH!');
  }
  cam.x = race.player.x;
  cam.y = race.player.y;
  cam.scale = 1;
}

initInput(window);
window.addEventListener('pointerdown', () => initAudio(), { once: true });
if (DEMO) prepareScene();
requestAnimationFrame(frame);
