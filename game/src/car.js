// car.js — car specifications, arcade physics and the top-down car drawing.
// Three body shapes with different silhouettes and handling, so the cars are
// told apart at a glance and play differently:
//   wedge — fastest, nervous rear end, rewards a careful throttle
//   gt    — balanced grand tourer
//   rally — slowest top end, huge grip, forgiving everywhere

import { track, nearestSampleIndex, lateralOffset, cornerSpeedAt } from './track.js';

export const CAR_TYPES = {
  wedge: { name: 'Krakatau Wedge', topSpeed: 470, accel: 300, brake: 460, grip: 0.86, turn: 2.5, driftGrip: 0.55 },
  gt:    { name: 'Sunda GT',       topSpeed: 435, accel: 285, brake: 430, grip: 0.92, turn: 2.3, driftGrip: 0.62 },
  rally: { name: 'Banda Rally',    topSpeed: 400, accel: 270, brake: 410, grip: 0.97, turn: 2.15, driftGrip: 0.7 },
};

export function makeCar(type, color, driver, x, y, angle) {
  return {
    type, spec: CAR_TYPES[type], color, driver,
    x, y, angle, vx: 0, vy: 0, steer: 0, throttle: 0, braking: false, drifting: false,
    sIdx: 0, raceDist: 0, lap: 1, finished: false, finishTime: 0,
    lapStart: 0, lastLap: 0, bestLap: 0, offroad: false, scrubbing: false,
    smoke: 0, startDist: 0,
  };
}

export function speedOf(car) {
  return Math.hypot(car.vx, car.vy);
}

export function forwardSpeed(car) {
  return car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
}

// Advance one car by dt seconds. input: {throttle -1..1, steer -1..1, drift}
export function stepCar(car, input, dt, raceTime) {
  const spec = car.spec;
  car.steer = input.steer;
  car.drifting = !!input.drift;
  const fwd = forwardSpeed(car);
  const spd = speedOf(car);

  // Steering: needs some speed, fades a little at the top end.
  const steerAuthority = Math.min(1, Math.abs(fwd) / 60) * (1 - Math.min(0.35, spd / 1600));
  const turnRate = input.steer * spec.turn * steerAuthority * (car.drifting ? 1.45 : 1);
  car.angle += turnRate * dt * (fwd < -1 ? -1 : 1);

  // Engine and brakes act along the nose.
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  if (input.throttle > 0) {
    const room = Math.max(0, 1 - fwd / spec.topSpeed);
    car.vx += fx * spec.accel * room * input.throttle * dt;
    car.vy += fy * spec.accel * room * input.throttle * dt;
  } else if (input.throttle < 0) {
    if (fwd > 12) {
      car.vx -= fx * spec.brake * dt;
      car.vy -= fy * spec.brake * dt;
      car.braking = true;
    } else {
      car.vx -= fx * spec.accel * 0.45 * dt; // reverse
      car.vy -= fy * spec.accel * 0.45 * dt;
      car.braking = false;
    }
  } else {
    car.braking = false;
  }

  // Grip: kill lateral velocity, keep the forward part. Less grip while
  // drifting, and less again when the corner is taken too fast.
  car.sIdx = nearestSampleIndex(car.x, car.y, car.sIdx);
  const off = lateralOffset(car.x, car.y, car.sIdx);
  car.offroad = Math.abs(off) > track.roadHalf - 6;
  const limit = cornerSpeedAt(car.sIdx) * (0.72 + spec.grip * 0.38);
  car.scrubbing = spd > limit && Math.abs(off) < track.roadHalf + 30;
  let grip = car.drifting ? spec.driftGrip : spec.grip;
  if (car.scrubbing) grip *= 0.82;
  const lx = -fy, ly = fx; // lateral axis
  const lat = car.vx * lx + car.vy * ly;
  const keep = Math.pow(1 - grip, dt * 8);
  car.vx -= lx * lat * (1 - keep);
  car.vy -= ly * lat * (1 - keep);
  car.smoke = car.drifting && spd > 90 ? 1 : (car.scrubbing && spd > 160 ? 0.6 : 0);

  // Drag, rolling resistance and the off-road penalty.
  const drag = car.offroad ? 1.6 : 0.22;
  car.vx -= car.vx * drag * dt;
  car.vy -= car.vy * drag * dt;
  if (car.offroad) {
    const cap = 150;
    const s2 = speedOf(car);
    if (s2 > cap) { car.vx *= cap / s2; car.vy *= cap / s2; }
  }

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Race progress from sample movement, unwrapped around the lap.
  const n = track.samples.length;
  const newIdx = nearestSampleIndex(car.x, car.y, car.sIdx);
  let delta = newIdx - car.sIdx;
  if (delta > n / 2) delta -= n;
  if (delta < -n / 2) delta += n;
  car.sIdx = newIdx;
  car.raceDist += delta * (track.totalLength / n);
  const newLap = Math.floor(Math.max(0, car.raceDist) / track.totalLength) + 1;
  if (newLap > car.lap) {
    car.lastLap = raceTime - car.lapStart;
    if (car.bestLap === 0 || car.lastLap < car.bestLap) car.bestLap = car.lastLap;
    car.lapStart = raceTime;
    car.lap = newLap;
  }
}

// Soft car-to-car collision: push apart and trade a little speed.
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = 44;
  if (d === 0 || d >= min) return false;
  const push = (min - d) / 2;
  const nx = dx / d, ny = dy / d;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;
  const trade = 0.82;
  const avx = a.vx, avy = a.vy;
  a.vx = (a.vx * trade + b.vx * (1 - trade)) * 0.94;
  a.vy = (a.vy * trade + b.vy * (1 - trade)) * 0.94;
  b.vx = (b.vx * trade + avx * (1 - trade)) * 0.94;
  b.vy = (b.vy * trade + avy * (1 - trade)) * 0.94;
  return true;
}

// Draw one car, nose pointing along +x before rotation.
export function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  const c = car.color;
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(3, 5, 26, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  // wheels
  ctx.fillStyle = '#14161a';
  const wob = car.steer * 0.4;
  for (const [wx, wy, front] of [[15, -13, 1], [15, 13, 1], [-15, -13, 0], [-15, 13, 0]]) {
    ctx.save();
    ctx.translate(wx, wy);
    if (front) ctx.rotate(wob);
    ctx.fillRect(-6, -3.5, 12, 7);
    ctx.restore();
  }
  ctx.fillStyle = c.body;
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1.5;
  if (car.type === 'wedge') {
    ctx.beginPath();
    ctx.moveTo(30, 0); ctx.lineTo(8, -7); ctx.lineTo(-14, -11); ctx.lineTo(-24, -15);
    ctx.lineTo(-24, 15); ctx.lineTo(-14, 11); ctx.lineTo(8, 7); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = c.trim; // rear wing
    ctx.fillRect(-27, -16, 6, 32);
    ctx.fillStyle = 'rgba(10,16,24,0.85)';
    ctx.beginPath(); ctx.ellipse(2, 0, 8, 5.5, 0, 0, Math.PI * 2); ctx.fill();
  } else if (car.type === 'gt') {
    roundRect(ctx, -25, -12, 50, 24, 9); ctx.fill(); ctx.stroke();
    ctx.fillStyle = c.trim;
    roundRect(ctx, -24, -3.5, 48, 7, 3); ctx.fill();
    ctx.fillStyle = 'rgba(10,16,24,0.85)';
    roundRect(ctx, -4, -8, 15, 16, 4); ctx.fill();
    ctx.fillStyle = c.body;
    roundRect(ctx, 12, -6, 8, 12, 3); ctx.fill();
  } else {
    roundRect(ctx, -24, -13, 48, 26, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(10,16,24,0.85)';
    roundRect(ctx, -2, -9, 14, 18, 3); ctx.fill();
    ctx.fillStyle = c.trim; // roof scoop + spare wheel
    ctx.fillRect(2, -4, 7, 8);
    ctx.beginPath(); ctx.arc(-19, 0, 6, 0, Math.PI * 2); ctx.fill();
  }
  // nose number roundel
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath(); ctx.arc(16, 0, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#18222e';
  ctx.font = 'bold 8px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(car.number ?? ''), 16, 0.5);
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
