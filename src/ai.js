/**
 * Racing-line follower. Looks ahead along the track by a speed-dependent
 * distance, steers toward that point, and picks a target speed from how
 * sharply the track bends further ahead.
 */
export class AIDriver {
  constructor(car, track, skill = 1) {
    this.car = car;
    this.track = track;
    this.skill = skill;
    this.lane = (Math.random() - 0.5) * track.width * 0.4;
    this.laneTimer = 2 + Math.random() * 3;
    this.boostBias = 0.4 + Math.random() * 0.5;
    this.rubber = 1;
  }

  control(dt, others = []) {
    const c = this.car, t = this.track, N = t.N;
    const i = c.trackIndex < 0 ? t.nearest(c.pos.x, c.pos.z) : c.trackIndex;
    const spd = Math.max(0, c.fwdSpeed);

    this.laneTimer -= dt;
    if (this.laneTimer <= 0) {
      // Sim drivers hold a tighter line; arcade ones weave more.
      this.lane = (Math.random() - 0.5) * t.width * (c.sim ? 0.2 : 0.45);
      this.laneTimer = (c.sim ? 6 : 3) + Math.random() * 4;
    }

    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), rx = -fz, rz = fx;

    // Dodge a slower car right ahead by shifting lane.
    if (!this.noDodge) for (const o of others) {
      if (o === c || o.eliminated) continue;
      const dx = o.pos.x - c.pos.x, dz = o.pos.z - c.pos.z;
      const ahead = dx * fx + dz * fz, side = dx * rx + dz * rz;
      if (ahead > 0 && ahead < 14 && Math.abs(side) < 2.6 && o.fwdSpeed < spd + 2) {
        this.lane = THREE_clamp(this.lane + (side > 0 ? -1 : 1) * 3.5, -t.width * 0.35, t.width * 0.35);
        this.laneTimer = 1.5;
        break;
      }
    }

    const look = Math.max(3, Math.round((7 + spd * 0.42) / t.seg));
    const ti = t.wrap(i + look);
    const tx = t.px[ti] - t.tz[ti] * this.lane, tz = t.pz[ti] + t.tx[ti] * this.lane;
    const dx = tx - c.pos.x, dz = tz - c.pos.z;
    const ang = Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz);
    const steer = THREE_clamp(-ang * 2.4, -1, 1);

    // Sharpest bend within the braking window decides the target speed.
    let bend = 0;
    const far = Math.round((15 + spd * 1.5) / t.seg), stepK = Math.max(1, Math.round(far / 8));
    for (let k = stepK; k <= far; k += stepK) {
      const j = t.wrap(i + k);
      const d = t.tx[i] * t.tx[j] + t.tz[i] * t.tz[j];
      bend = Math.max(bend, Math.acos(THREE_clamp(d, -1, 1)) * (1 - (k / far) * 0.35));
    }
    this.bend = bend;
    const skill = this.skill * this.rubber;
    const target = c.sim ? this.simTarget(c, t, i, skill)
      : c.spec.maxSpeed * Math.min(this.cap ?? 1.05, skill) * (1 - Math.min(0.62, bend * 0.5)) * (0.95 + 0.05 * skill);

    let throttle = spd < target - (c.sim ? 0.5 : 0) ? 1 : 0;
    let brake = c.sim ? (spd > target + 0.5 ? Math.min(1, (spd - target) / 1.5) : 0)
      : spd > target + 3 ? Math.min(1, (spd - target) / 10) : 0;
    let st = steer;
    if (c.sim) {
      // Car control like a real driver: catch slides with opposite lock and come off the
      // pedals until the rear grips again; feed the throttle in while the car is still turning.
      const slide = c.alphaR ?? 0, peak = c.p.peakSlip;
      if (Math.abs(slide) > peak * 0.7) {
        const beta = Math.atan2(-c.latSpeed, Math.max(3, spd));     // direction of travel, left-positive
        st = THREE_clamp(st * 0.4 + (beta / c.p.steerMax) * 1.1, -1, 1);
        throttle = Math.abs(slide) > peak * 1.3 ? 0 : 0.35;
        brake = Math.min(brake, Math.abs(slide) > peak * 2.5 ? 0.3 : 0);
      } else if (throttle > 0) {
        throttle = THREE_clamp(1.15 - Math.abs(steer) * 0.9, 0.35, 1);
      }
    }
    const nitro = bend < 0.12 && c.boost > this.boostBias * 0.6 && skill > 0.85;
    return { throttle, brake, steer: st, hand: false, nitro, reset: false, cam: false };
  }
}

/**
 * Sim cars: a braking-aware speed profile for the next ~350 m. Walking back from the
 * far end, each point's speed is capped by its corner radius (tyre grip plus downforce)
 * and by how much the car can slow down before it, using only the grip the corner
 * leaves over (the friction circle). Returns the speed to carry right now.
 */
AIDriver.prototype.simTarget = function (c, t, i, skill) {
  const p = c.p, mu = p.mu * c.gripMul * (c.tyreGrip ? (c.tyreGrip(0) + c.tyreGrip(1)) / 2 : 1) * 0.88 * Math.min(1.04, skill);
  const aero = (0.5 * 1.225 * p.clA) / p.mass;      // extra grip per v² from downforce
  const span = 5, S = 3, ds = S * t.seg, top = c.spec.maxSpeed * 1.15;
  let v2 = top * top;
  for (let k = 180; k >= 0; k -= S) {
    const j0 = t.wrap(i + k - span), j1 = t.wrap(i + k + span);
    const ang = Math.acos(THREE_clamp(t.tx[j0] * t.tx[j1] + t.tz[j0] * t.tz[j1], -1, 1));
    const curv = ang / (2 * span * t.seg);
    const den = curv - mu * aero;
    const vc2 = den > 1e-5 ? (mu * 9.81) / den : top * top;
    const amax = mu * (9.81 + aero * v2), lat = v2 * curv;
    const lon = Math.sqrt(Math.max(0.03 * amax * amax, amax * amax - lat * lat)) * 0.72;
    v2 = Math.min(vc2, v2 + 2 * lon * ds);
  }
  return Math.sqrt(v2);
};

function THREE_clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
