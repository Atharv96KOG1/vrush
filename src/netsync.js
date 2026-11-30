// Snapshot interpolation for remote cars. Each state packet carries the sender's
// clock; we estimate the offset to our clock and draw remote cars a short delay in
// the past, blending between the two snapshots around that moment. This hides
// network jitter instead of guessing ahead and snapping back.
//
// The delay adapts per car: just enough to cover the packet interval plus the
// jitter actually measured on that link, so a good connection shows rivals
// almost live and a bumpy one stays smooth.

const MIN_DELAY = 0.05, MAX_DELAY = 0.25, START_DELAY = 0.1;
const MAX_LEAD = 0.35;      // never predict further ahead than this (s)
const SNAP_ERR = 6;         // larger corrections than this (m) jump instead of blending
const BLEND = 0.12;         // time constant for blending out a correction (s)
const MAX_EXTRAPOLATE = 0.2; // if packets stop, coast forward at most this long (s)
const KEEP = 40;             // snapshots kept per car

export class NetClock {
  constructor() { this.off = new Map(); }

  /** Offset from a sender's clock to ours, tracking the fastest packet seen and following slow drift. */
  observe(src, ts) {
    const off = performance.now() / 1000 - ts, cur = this.off.get(src);
    const next = cur === undefined || off < cur ? off : cur + (off - cur) * 0.01;
    this.off.set(src, next);
    return next;
  }
}

export function pushSnap(car, snap) {
  const s = (car.snaps ??= []);
  if (s.length && snap.t <= s[s.length - 1].t) return;   // out of order or duplicate
  const now = performance.now() / 1000;
  if (s.length) {
    // How late this packet arrived relative to the sender's clock (constant parts cancel out).
    const late = now - snap.t, gap = snap.t - s[s.length - 1].t;
    const j = (car.netJ ??= { late, gap, jit: 0.02, delay: START_DELAY });
    j.gap += (Math.min(gap, 0.3) - j.gap) * 0.1;
    j.jit += (Math.abs(late - j.late) - j.jit) * 0.1;
    j.late += (late - j.late) * 0.05;
    const want = Math.max(MIN_DELAY, Math.min(MAX_DELAY, j.gap * 1.3 + j.jit * 2.5));
    // Grow fast when the link gets worse, shrink slowly so motion never visibly speeds up.
    j.delay += (want - j.delay) * (want > j.delay ? 0.3 : 0.02);
  }
  // Yaw rate from the last two snapshots lets prediction follow the curve of a corner.
  const prev = s[s.length - 1];
  snap.yr = prev ? Math.max(-3, Math.min(3, angleDiff(snap.yaw, prev.yaw) / Math.max(0.01, snap.t - prev.t))) : 0;
  // Where we were drawing the car vs where the new data says it is: keep the gap as an
  // offset that fades out, so a correction is a smooth drift, never a jump.
  if (prev && car.lead != null) {
    const before = extrapolate(prev, now - prev.t + car.lead), after = extrapolate(snap, now - snap.t + car.lead);
    const e = (car.nerr ??= { x: 0, z: 0, yaw: 0 });
    e.x += before.x - after.x; e.z += before.z - after.z; e.yaw += angleDiff(before.yaw, after.yaw);
    if (Math.hypot(e.x, e.z) > SNAP_ERR) { e.x = 0; e.z = 0; e.yaw = 0; }
  }
  s.push(snap);
  if (s.length > KEEP) s.shift();
}

const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** Dead reckoning: move a snapshot forward along an arc, using its speed and yaw rate. */
function extrapolate(p, dt) {
  dt = Math.max(0, Math.min(MAX_LEAD, dt));
  const v = Math.hypot(p.vx, p.vz), w = p.yr ?? 0;
  if (Math.abs(w) < 1e-3 || v < 0.5) return { x: p.x + p.vx * dt, z: p.z + p.vz * dt, yaw: p.yaw, vx: p.vx, vz: p.vz };
  const phi = Math.atan2(p.vx, p.vz), phi2 = phi + w * dt, r = v / w;
  return {
    x: p.x + r * (Math.cos(phi) - Math.cos(phi2)), z: p.z + r * (Math.sin(phi2) - Math.sin(phi)),
    yaw: p.yaw + w * dt, vx: v * Math.sin(phi2), vz: v * Math.cos(phi2),
  };
}

/**
 * Predicted pose of a remote car right now: its latest snapshot moved forward by the
 * snapshot's age plus the one-way network delay (lead), plus a fading correction.
 * Height and tilt come from interpolation, which is smoother for jumps and stunts.
 */
export function predictPose(car, lead, dt) {
  const s = car.snaps;
  if (!s?.length) return null;
  car.lead = lead;
  const last = s[s.length - 1], now = performance.now() / 1000;
  const p = extrapolate(last, now - last.t + lead);
  const e = car.nerr;
  if (e) {
    const k = Math.exp(-dt / BLEND);
    e.x *= k; e.z *= k; e.yaw *= k;
    p.x += e.x; p.z += e.z; p.yaw += e.yaw;
  }
  const back = samplePose(car);
  return { ...p, y: back.y ?? 0, pitch: back.pitch ?? 0, roll: back.roll ?? 0, visYaw: back.visYaw ?? 0 };
}

const lerpAngle = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

/** Interpolated pose for a remote car at (now - DELAY), or null if nothing received yet. */
export function samplePose(car) {
  const s = car.snaps;
  if (!s?.length) return null;
  const t = performance.now() / 1000 - (car.netJ?.delay ?? START_DELAY);
  if (t <= s[0].t) return s[0];
  const last = s[s.length - 1];
  if (t >= last.t) {
    const dt = Math.min(MAX_EXTRAPOLATE, t - last.t);
    return { ...last, x: last.x + last.vx * dt, z: last.z + last.vz * dt };
  }
  let i = s.length - 2;
  while (i > 0 && s[i].t > t) i--;
  const a = s[i], b = s[i + 1], k = (t - a.t) / Math.max(1e-6, b.t - a.t);
  return {
    x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, y: a.y + (b.y - a.y) * k,
    yaw: lerpAngle(a.yaw, b.yaw, k), vx: a.vx + (b.vx - a.vx) * k, vz: a.vz + (b.vz - a.vz) * k,
    pitch: a.pitch + (b.pitch - a.pitch) * k, roll: a.roll + (b.roll - a.roll) * k, visYaw: a.visYaw + (b.visYaw - a.visYaw) * k,
  };
}
