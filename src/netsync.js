// Snapshot interpolation for remote cars. Each state packet carries the sender's
// clock; we estimate the offset to our clock and draw remote cars DELAY seconds in
// the past, blending between the two snapshots around that moment. This hides
// network jitter instead of guessing ahead and snapping back.

const DELAY = 0.12;          // render remote cars this far behind real time (s)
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
  s.push(snap);
  if (s.length > KEEP) s.shift();
}

const lerpAngle = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

/** Interpolated pose for a remote car at (now - DELAY), or null if nothing received yet. */
export function samplePose(car) {
  const s = car.snaps;
  if (!s?.length) return null;
  const t = performance.now() / 1000 - DELAY;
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
