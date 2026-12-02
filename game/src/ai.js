// ai.js — rival drivers. Each one steers for a point ahead on the centreline,
// brakes for the corner speed the road allows, and carries a personal pace
// and line. A gentle rubber band keeps the field close for a whole race:
// rivals a long way behind the player gain a little pace, rivals a long way
// ahead lose a little, never enough to feel rigged.

import { track, cornerSpeedAt } from './track.js';

export const RIVALS = [
  { driver: 'AYU',   type: 'gt',    color: { body: '#e2492f', trim: '#ffd23e' }, skill: 0.985, nerve: 0.4 },
  { driver: 'BIMO',  type: 'wedge', color: { body: '#2456d6', trim: '#eef2ff' }, skill: 0.965, nerve: 0.8 },
  { driver: 'CITRA', type: 'rally', color: { body: '#1f9d63', trim: '#ffffff' }, skill: 0.95,  nerve: 0.3 },
  { driver: 'DEWA',  type: 'gt',    color: { body: '#f2f2f2', trim: '#e2492f' }, skill: 0.93,  nerve: 0.6 },
  { driver: 'EKO',   type: 'wedge', color: { body: '#ffb020', trim: '#23272e' }, skill: 0.91,  nerve: 0.9 },
];

const LOOKAHEAD_TIME = 0.55;

// Returns the input object stepCar expects, for one rival car.
export function driveAI(car, profile, playerDist, dt, rng) {
  const n = track.samples.length;
  const speed = Math.hypot(car.vx, car.vy);
  const ahead = Math.max(6, Math.round(speed * LOOKAHEAD_TIME / (track.totalLength / n)));
  const targetIdx = (car.sIdx + ahead) % n;
  const s = track.samples[targetIdx];

  // Personal line: drift from one side of the road to the other by corner,
  // bolder drivers use more of the road.
  const wobble = Math.sin(car.raceDist * 0.004 + profile.nerve * 9) * (10 + profile.nerve * 22);
  const tx = s.x + -Math.sin(s.angle) * wobble;
  const ty = s.y + Math.cos(s.angle) * wobble;

  const dx = tx - car.x;
  const dy = ty - car.y;
  const want = Math.atan2(dy, dx);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Pace: the slowest corner in the lookahead window sets the target speed.
  let limit = Infinity;
  for (let k = 0; k < ahead + 26; k += 5) {
    limit = Math.min(limit, cornerSpeedAt((car.sIdx + k) % n));
  }
  let target = limit * (0.86 + profile.skill * 0.22);
  // Rubber band against the player's race distance.
  const gap = playerDist - car.raceDist;
  target *= 1 + Math.max(-0.045, Math.min(0.06, gap * 0.00012));
  target = Math.min(target, car.spec.topSpeed * 1.02);

  let throttle = 0;
  let drift = false;
  if (speed < target - 14) throttle = 1;
  else if (speed > target + 26) throttle = -1;
  else throttle = 0.25;
  // A bold driver sometimes handbrakes into the hairpin instead of lifting.
  if (profile.nerve > 0.7 && limit < 190 && speed > limit * 1.12 && Math.abs(diff) > 0.3) {
    drift = true;
    throttle = 0.6;
  }
  // Rare mistake: a moment of late braking, more likely when pushing.
  if (rng() < 0.0016 * profile.nerve) car.mistakeUntil = (car.mistakeUntil || 0) + 0.7;
  if (car.mistakeUntil && car.mistakeUntil > 0) {
    car.mistakeUntil -= dt;
    throttle = 1;
  }
  return { throttle, steer, drift };
}
