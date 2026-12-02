// track.js — the Krakatau island circuit: a closed Catmull-Rom spline through
// hand-placed control points, sampled densely with distance and curvature so
// physics, AI and rendering all read the same geometry.
//
// Shape notes (the circuit is meant to be recognised from one screenshot):
// a long start straight along the south coast, a fast sweeper up the east
// side, the tight Caldera Hairpin at the north-east, a flowing north ridge,
// the west Esses, and a slow final corner back onto the straight.

export const ROAD_HALF = 52; // half the road width, world units

const CONTROL_POINTS = [
  [500, 1500], [1100, 1560], [1750, 1500], [2250, 1330],
  [2450, 950], [2280, 620], [2450, 330], [2050, 210],
  [1500, 300], [1050, 180], [620, 380], [350, 700],
  [560, 1020], [300, 1330],
];

const SAMPLES_PER_SEGMENT = 60;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildSamples() {
  const pts = [];
  const n = CONTROL_POINTS.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL_POINTS[(i - 1 + n) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    for (let j = 0; j < SAMPLES_PER_SEGMENT; j++) {
      pts.push(catmullRom(p0, p1, p2, p3, j / SAMPLES_PER_SEGMENT));
    }
  }
  const samples = [];
  let dist = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    const [nx, ny] = pts[(i + 1) % pts.length];
    const [px, py] = pts[(i - 1 + pts.length) % pts.length];
    if (i > 0) dist += Math.hypot(x - pts[i - 1][0], y - pts[i - 1][1]);
    const angle = Math.atan2(ny - py, nx - px);
    samples.push({ x, y, angle, dist, curv: 0 });
  }
  // Curvature: heading change per sample, smoothed over a short window.
  for (let i = 0; i < samples.length; i++) {
    let turn = 0;
    for (let k = -4; k <= 4; k++) {
      const a = samples[(i + k + samples.length) % samples.length].angle;
      const b = samples[((i + k + 1) % samples.length + samples.length) % samples.length].angle;
      let d = b - a;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      turn += d;
    }
    samples[i].curv = Math.abs(turn) / 9;
  }
  return samples;
}

export const track = (() => {
  const samples = buildSamples();
  const totalLength = samples[samples.length - 1].dist +
    Math.hypot(samples[0].x - samples[samples.length - 1].x, samples[0].y - samples[samples.length - 1].y);
  // The volcano sits inside the loop, clear of the road on every side.
  const volcano = { x: 1400, y: 830, r: 300 };
  return { samples, totalLength, volcano, roadHalf: ROAD_HALF };
})();

// Speed (world units/s) the road allows at a sample before grip runs out.
export function cornerSpeedAt(index) {
  const s = track.samples[((index % track.samples.length) + track.samples.length) % track.samples.length];
  const c = s.curv;
  if (c < 0.004) return 460;
  return Math.max(120, Math.min(460, 26 / c * 0.16));
}

// Nearest sample to a point, searching a window around a hint index so a
// car's progress never teleports across the circuit.
export function nearestSampleIndex(x, y, hint) {
  const n = track.samples.length;
  let best = hint;
  let bestD = Infinity;
  for (let k = -70; k <= 130; k++) {
    const i = ((hint + k) % n + n) % n;
    const s = track.samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

// Lateral offset of a point from the centreline at a sample: signed distance
// along the sample's normal. |offset| > roadHalf means off the road.
export function lateralOffset(x, y, index) {
  const s = track.samples[index];
  const nx = -Math.sin(s.angle);
  const ny = Math.cos(s.angle);
  return (x - s.x) * nx + (y - s.y) * ny;
}

export function sampleAtDistance(d) {
  const n = track.samples.length;
  const dd = ((d % track.totalLength) + track.totalLength) % track.totalLength;
  let lo = 0, hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (track.samples[mid].dist < dd) lo = mid + 1; else hi = mid;
  }
  return track.samples[lo % n];
}
