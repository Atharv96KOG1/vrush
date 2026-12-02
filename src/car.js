import * as THREE from 'three';

import { buildCarMesh, WHEEL_R } from './carmesh.js';
import { QUALITY, SIM } from './config.js';

export { buildCarMesh };

let CG = null, CM = null;
const contactGeo = () => (CG ??= new THREE.PlaneGeometry(2.6, 5.4));
function contactMat() {
  if (CM) return CM;
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 64, 4, 32, 64, 62);
  gr.addColorStop(0, 'rgba(0,0,0,.62)'); gr.addColorStop(0.55, 'rgba(0,0,0,.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.setTransform(1, 0, 0, 2, 0, -64); g.fillStyle = gr; g.fillRect(0, 0, 64, 128);
  CM = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  return CM;
}

/**
 * Arcade car model: velocity is split into forward/lateral components in the
 * car's frame; grip bleeds lateral speed, the handbrake lowers grip to drift.
 * Forward = (sin yaw, cos yaw); right = (-cos yaw, sin yaw); +steer turns left.
 */
export class Car {
  constructor(spec, { name = spec.name, team = null, human = false, color = spec.color, player = -1, body = spec.body, lod = true } = {}) {
    this.spec = spec;
    this.name = name;
    this.team = team;
    this.isHuman = human;
    this.player = player;
    this.color = color;
    // AI and traffic cars use the lighter version of the realistic model (no cabin or engine).
    const built = buildCarMesh(color, body, { lite: !human || QUALITY.level === 0 });
    this.mesh = built.group;
    this.parts = built;
    // Soft contact shadow: grounds the car on any graphics setting at almost no cost.
    const blob = new THREE.Mesh(contactGeo(), contactMat());
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.03;
    blob.renderOrder = 1;
    built.group.add(blob);
    // Level of detail: rivals far from every camera swap to the light procedural body.
    if (built.real && !human && lod) {
      const far = buildCarMesh(color, body, { procedural: true });
      far.group.visible = false;
      this.mesh = new THREE.Group();
      this.mesh.add(built.group, far.group);
      this.lods = [built, far];
    }

    this.pos = new THREE.Vector3();
    this.yaw = 0;
    // Pose at the previous physics step and the interpolated pose drawn this frame.
    this.prevPos = new THREE.Vector3();
    this.prevYaw = 0;
    this.rpos = new THREE.Vector3();
    this.ryaw = 0;
    this.vx = 0; this.vz = 0;
    this.fwdSpeed = 0; this.latSpeed = 0;
    this.steerVis = 0;
    this.pitch = 0; this.roll = 0;
    this.surface = 1;
    this.boost = 0.35;
    this.nitroOn = false;
    this.drifting = false;
    this.driftScore = 0;
    this.driftCombo = 0;
    this.braking = false;
    this.spin = 0;

    // Race bookkeeping (owned by sessions).
    this.trackIndex = -1;
    this.lap = 0;
    this.progress = 0;
    this.position = 1;
    this.finished = false;
    this.finishTime = 0;
    this.lapStart = 0;
    this.bestLap = null;
    this.eliminated = false;
    this.stuck = 0;

    // Super power state (timers in seconds, driven by PowerSystem).
    this.power = null;
    this.turbo = 0; this.shield = 0; this.ghost = 0; this.stun = 0;

    this.draft = false;   // in another car's slipstream (set by StyleTracker)
    this.padBoost = 0;    // seconds of boost-pad thrust left
    this.shockNitro = 0;  // seconds of shockwave-nitro burst left
    this.visYaw = 0;      // extra visual spin for stunts (physics yaw unaffected)
    this.vy = 0;          // vertical speed while airborne
    this.air = false;
    this.wreck = 0;       // seconds until a wrecked car respawns
    this.mega = 0;        // seconds of Mega Car (giant, crushes cars)
    this.tiny = 0;        // seconds shrunk by Lightning
    this.gripMul = 1;     // weather: wet roads lower grip
  }

  get speed() { return Math.hypot(this.vx, this.vz); }
  get kmh() { return Math.round(Math.abs(this.fwdSpeed) * 3.6); }

  place(x, z, yaw, y = 0) {
    this.pos.set(x, y, z);
    this.yaw = yaw;
    this.snap();
    this.vx = this.vz = this.fwdSpeed = this.latSpeed = 0;
    this.steerVis = 0;
  }

  update(dt, c) {
    const s = this.spec, sf = this.ghost > 0 ? 1 : this.surface;
    if (this.stun > 0) c = { ...c, throttle: 0, nitro: false, steer: c.steer * 0.4 };

    // Steering first, so the existing velocity becomes partly lateral and grip decides how much survives.
    this.steerVis += (c.steer - this.steerVis) * Math.min(1, dt * 9);
    const prevFwd = this.fwdSpeed;
    const speedR = Math.min(1, Math.abs(prevFwd) / s.maxSpeed);
    const low = Math.min(1, Math.abs(prevFwd) / 7);
    const turn = this.steerVis * s.handling * low * (1 - 0.42 * speedR) * (c.hand ? 1.2 : 1) * (prevFwd < -0.5 ? -1 : 1);
    this.yaw += turn * dt;

    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = -fz, rz = fx;
    let fwd = this.vx * fx + this.vz * fz;
    let lat = this.vx * rx + this.vz * rz;

    this.nitroOn = c.nitro && this.boost > 0.01 && c.throttle > 0 && fwd > 3;
    if (this.nitroOn) this.boost = Math.max(0, this.boost - dt * 0.3 / (1 + ((s.nitroMul ?? 1) - 1) * 0.5));
    // NOS ramps in over a quarter second and fades out over half a second, like a real
    // nitrous solenoid opening and the charge clearing the intake.
    this.nos = Math.max(0, Math.min(1, (this.nos ?? 0) + (this.nitroOn ? dt * 4 : -dt * 2)));
    this.padBoost = Math.max(0, this.padBoost - dt);
    const maxV = s.maxSpeed * (1 - 0.15 * (this.damage ?? 0)) * (0.4 + 0.6 * sf) + this.nos * s.maxSpeed * 0.22 + (this.turbo > 0 ? 25 : 0) + (this.draft ? 6 : 0) + (this.padBoost > 0 ? 20 : 0) + (this.shockNitro > 0 ? 28 : 0) + (this.mega > 0 ? 10 : 0) - (this.tiny > 0 ? s.maxSpeed * 0.3 : 0) - (this.stun > 0 ? s.maxSpeed * 0.5 : 0);

    // Gearbox: a short torque cut on each upshift (the engine sound shifts at the same moment).
    const gears = s.gears ?? 6, band = s.maxSpeed / gears;
    const gearNow = Math.min(gears, Math.max(1, Math.ceil(Math.max(0.01, fwd) / band)));
    this.gear ??= 1;
    // Upshift at the top of each band; downshift only well below it (no gear hunting).
    if (gearNow > this.gear) { if (c.throttle > 0.2) this.shiftT = 0.11; this.gear = gearNow; }
    else if (fwd < (this.gear - 1) * band - 3) this.gear = Math.max(1, gearNow);
    this.shiftT = Math.max(0, (this.shiftT ?? 0) - dt);
    // Force model: engine pull falls with speed (power-limited) and aero drag rises with its
    // square; the two balance exactly at the car's top speed. Supercar-like figures:
    // roughly 2.2-2.9 s to 100 km/h and 8-11 s to 200 km/h.
    const A = s.accel * 0.42, r = Math.max(0, fwd) / maxV;
    if (c.throttle > 0) {
      const pull = A * (1.3 - 0.75 * r) * (this.shiftT > 0 ? 0.3 : 1);
      const nos = this.nos * A * 1.1;
      const extra = (this.turbo > 0 ? 34 : 0) + (this.draft ? 3 : 0) + (this.padBoost > 0 ? 30 : 0) + (this.shockNitro > 0 ? 45 : 0);
      fwd += c.throttle * (pull + nos + extra * (1 - Math.min(1, r * r))) * dt;
    }
    if (fwd > 0) fwd -= A * 0.55 * r * r * dt;
    this.shockNitro = Math.max(0, this.shockNitro - dt);
    this.braking = c.brake > 0 && fwd > 1;
    if (c.brake > 0) {
      if (fwd > 1) fwd -= 42 * c.brake * dt;
      else if (fwd > -15) fwd -= 12 * c.brake * dt;
    }
    if (fwd > maxV) fwd -= (fwd - maxV) * 1.5 * dt;
    // Rolling resistance, and much more off the tarmac.
    fwd -= fwd * (0.012 + (1 - sf) * 1.1) * dt;
    if (!c.throttle && !c.brake) fwd -= Math.sign(fwd) * Math.min(Math.abs(fwd), 2.5 * dt);
    if (c.hand) fwd -= Math.sign(fwd) * Math.min(Math.abs(fwd), 5 * dt);

    const grip = s.grip * this.gripMul * (c.hand ? 0.3 : 1) * (0.55 + 0.45 * sf) * (this.spinOut > 0 ? 0.3 : 1);
    lat *= Math.exp(-grip * dt);
    // Cap the slip angle so drifts stay controllable instead of spinning out.
    if (fwd > 5) {
      const maxLat = fwd * 0.65;
      if (Math.abs(lat) > maxLat) lat = Math.sign(lat) * maxLat;
    }

    this.drifting = Math.abs(lat) > 3.5 && Math.abs(fwd) > 12;
    if (this.drifting) {
      const pts = Math.abs(lat) * dt * 14;
      this.driftScore += pts;
      this.driftCombo += pts;
      this.boost = Math.min(1, this.boost + dt * 0.2 * (s.id === 'kaze' ? 1.5 : 1) * (s.nitroMul ?? 1));
    } else {
      this.driftCombo = Math.max(0, this.driftCombo - dt * 600);
    }
    // Slow trickle of nitro while flat out on the road.
    if (c.throttle && sf === 1 && speedR > 0.85) this.boost = Math.min(1, this.boost + dt * 0.02);

    this.vx = fx * fwd + rx * lat;
    this.vz = fz * fwd + rz * lat;
    this.pos.x += this.vx * dt;
    this.pos.z += this.vz * dt;
    this.fwdSpeed = fwd;
    this.latSpeed = lat;
    this.spin += (fwd * dt) / (this.spec.wheelR ?? WHEEL_R);
  }

  /** Records the pose before a physics step (Game calls this once per step). */
  snap() {
    this.prevPos.copy(this.pos);
    this.prevYaw = this.yaw;
  }

  /** Interpolated pose for drawing; teleports (respawn, rewind, blink) snap straight through. */
  renderPose() {
    const a = SIM.alpha, p = this.prevPos, q = this.pos;
    const dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z;
    if (dx * dx + dy * dy + dz * dz > 64) { this.rpos.copy(q); this.ryaw = this.yaw; return this; }
    this.rpos.set(p.x + dx * a, p.y + dy * a, p.z + dz * a);
    let dyaw = this.yaw - this.prevYaw;
    dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
    this.ryaw = this.prevYaw + dyaw * a;
    return this;
  }

  syncMesh() {
    const m = this.mesh;
    this.renderPose();
    m.position.copy(this.rpos);
    m.rotation.set(this.pitch, this.ryaw + this.visYaw, this.roll, 'YXZ');
    const fire = this.nitroOn || this.turbo > 0 || this.padBoost > 0 || this.shockNitro > 0;
    for (const p of this.lods ?? [this.parts]) {
      if (this.lods && !p.group.visible) continue;
      p.chassis.rotation.z = THREE.MathUtils.clamp(this.latSpeed * 0.012, -0.08, 0.08);
      p.chassis.rotation.x = this.braking ? 0.025 : 0;
      if (p.suspension) p.chassis.position.y = p.suspension + Math.sin(this.spin * 0.7) * 0.025 * Math.min(1, Math.abs(this.fwdSpeed) / 10) + (this.air ? 0.12 : 0);
      for (const w of p.wheels) {
        w.spin.rotation.x = this.spin;
        if (w.front) w.pivot.rotation.y = this.steerVis * 0.45;
      }
      p.flame.visible = fire;
      if (fire) {
        p.flame.scale.setScalar((this.turbo > 0 ? 1.6 : 0.8) + Math.random() * 0.5);
        p.flame.material.color.set(this.shockNitro > 0 ? 0xc77dff : this.turbo > 0 ? 0xffb703 : 0x66d9ff);
      }
      p.tailMat.emissiveIntensity = this.braking ? 4 : 1.2;
    }
  }

  /** Picks the detailed or light body from the distance to the nearest camera. */
  setLod(dist) {
    if (!this.lods) return;
    const near = dist < QUALITY.lodDist;
    this.lods[0].group.visible = near;
    this.lods[1].group.visible = !near;
  }
}
