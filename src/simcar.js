import * as THREE from 'three';
import { Car } from './car.js';

// Simulation handling for Sim Mode. A two-axle (bicycle) vehicle model run in
// 4 sub-steps per physics step (480 Hz):
//  - tyres: a Pacejka-style lateral curve, longitudinal force limited by the
//    friction circle (combined slip), load sensitivity, temperature and wear
//  - load transfer front/rear from acceleration and braking, aero downforce and drag
//  - engine torque curve, gearbox (automatic or manual), rev limiter
//  - brakes with bias, ABS and lock-ups, traction control and wheelspin
//  - speed-sensitive, slip-angle-limited steering assist for keyboards and pads
//
// Lateral velocity is kept positive-to-the-LEFT internally so that positive steer,
// yaw rate and yaw (all left-positive in this game) line up.

const G = 9.81, RHO = 1.225, SUB = 4;
const AMBIENT = 24, START_TEMP = 72;

/** Pacejka 'magic formula' lateral curve for slip angle alpha (rad), peak = 1. */
function pacejka(alpha, B, C, E) {
  const x = B * alpha;
  return Math.sin(C * Math.atan(x - E * (x - Math.atan(x))));
}

export class SimCar extends Car {
  constructor(spec, opts = {}) {
    super(spec, opts);
    this.sim = true;
    if (spec.body === 'formula') this.useFormulaBody(opts.color ?? spec.color);
    const p = spec.phys;
    this.p = p;
    // Shape factor C sets how much grip is left past the peak (sin(C·π/2) ≈ 0.8 here);
    // B is solved so the curve peaks at the car's peak slip angle.
    if (!p.Bsolved) {
      const goal = Math.tan(Math.PI / (2 * p.C));
      let x = goal;
      for (let i = 0; i < 30; i++) {
        const f = x - p.E * (x - Math.atan(x)) - goal, df = 1 - p.E * (1 - 1 / (1 + x * x));
        x -= f / df;
      }
      p.B = x / p.peakSlip; p.Bsolved = true;
    }
    this.assist = { abs: true, tc: true, autoGear: true, steer: true, ...(opts.assists ?? {}) };
    this.realism = opts.realism ?? 'standard';
    this.u = 0; this.w = 0; this.r = 0;
    this.ax = 0; this.ay = 0;
    this.gear = 1;
    this.rpm = p.idle;
    this.shiftT = 0;
    this.tyreT = [START_TEMP, START_TEMP, START_TEMP, START_TEMP];   // FL FR RL RR
    this.wear = [0, 0];                                                // front, rear (0..1)
    this.absActive = false; this.tcActive = false; this.lockF = false;
    this.prevShift = { up: false, down: false };
    // Static axle loads for load sensitivity.
    this.fz0F = p.mass * G * p.b / (p.a + p.b);
    this.fz0R = p.mass * G * p.a / (p.a + p.b);
  }

  get engineRatio() { return this.rpm / this.p.redline; }

  /** Resets (grid, respawn, rewind) also clear the yaw rate and load transfer. */
  place(x, z, yaw, y = 0) {
    super.place(x, z, yaw, y);
    this.r = 0; this.ax = 0; this.ay = 0; this.fyF = 0; this.fyR = 0;
    if (this.p) { this.gear = 1; this.rpm = this.p.idle; this.shiftT = 0; }
  }

  useFormulaBody(color) {
    // Called from the constructor, before anything else is attached to the mesh.
    const built = buildFormulaMesh(color);
    this.mesh = built.group;
    this.parts = built;
  }

  /** Grip multiplier from tyre temperature (optimal window around 85-100 °C) and wear. */
  tyreGrip(axle) {
    const t = axle === 0 ? (this.tyreT[0] + this.tyreT[1]) / 2 : (this.tyreT[2] + this.tyreT[3]) / 2;
    if (this.realism === 'casual') return 1;
    const k = this.realism === 'full' ? 0.3 : 0.15;
    const temp = 1 - Math.min(k, k * ((t - 92) / 55) ** 2);
    const wear = 1 - this.wear[axle] * (this.realism === 'full' ? 0.22 : 0.1);
    return temp * wear;
  }

  update(dt, c) {
    const h = dt / SUB;
    // Manual gear changes on key press (Sim Mode maps E = up, Q = down).
    if (!this.assist.autoGear) {
      if (c.shiftUp && !this.prevShift.up) this.shift(1);
      if (c.shiftDown && !this.prevShift.down) this.shift(-1);
    }
    this.prevShift.up = !!c.shiftUp; this.prevShift.down = !!c.shiftDown;
    // Keyboard steering ramps in and out rather than snapping.
    const target = c.steer;
    const rate = Math.abs(target) > Math.abs(this.steerVis) ? 3.2 : 5;
    this.steerVis += Math.max(-rate * dt, Math.min(rate * dt, target - this.steerVis));
    for (let i = 0; i < SUB; i++) this.step(h, c);
    this.spin += (this.fwdSpeed * dt) / this.p.wheelR;
  }

  shift(dir) {
    const n = this.p.gears.length;
    const g = Math.max(1, Math.min(n, this.gear + dir));
    if (g !== this.gear) { this.gear = g; this.shiftT = this.p.shiftTime; }
  }

  step(dt, c) {
    const p = this.p, s = this.spec;
    const L = p.a + p.b;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), lx = fz, lz = -fx;
    let u = this.vx * fx + this.vz * fz;
    let w = this.vx * lx + this.vz * lz;
    let r = this.r;
    const speed = Math.hypot(u, w);

    // Surface and weather.
    const sf = this.surface;                         // 1 tarmac, lower off-track
    const offMu = sf >= 1 ? 1 : sf > 0.5 ? 0.62 : 0.5;
    const mu = p.mu * this.gripMul * offMu;

    // Loads: weight transfer from the previous sub-step's acceleration, plus aero.
    const q = 0.5 * RHO * u * u;
    const down = q * p.clA, drag = q * p.cdA * Math.sign(u);
    let fzF = p.mass * G * p.b / L - p.mass * this.ax * p.cgH / L + down * p.aeroF;
    let fzR = p.mass * G * p.a / L + p.mass * this.ax * p.cgH / L + down * (1 - p.aeroF);
    fzF = Math.max(fzF, 200); fzR = Math.max(fzR, 200);
    // Load sensitivity: grip per unit load falls as load rises.
    const sens = (fz, fz0) => 1 - 0.08 * (fz / fz0 - 1);
    const muF = mu * this.tyreGrip(0) * sens(fzF, this.fz0F), muR = mu * this.tyreGrip(1) * sens(fzR, this.fz0R);
    // Rear tyres are wider than the fronts, as on real race cars: a stable, slightly understeering balance.
    const capF = muF * fzF, capR = muR * fzR * (p.rearGrip ?? 1.15);
    // Grip left over after the cornering force of the previous sub-step (the friction circle).
    const spare = (cap, fy) => Math.sqrt(Math.max(0, cap * cap - fy * fy));
    const fyFp = this.fyF ?? 0, fyRp = this.fyR ?? 0;

    // Steering: speed-sensitive with a slip-angle limit so keys can't spin the car.
    let delta = this.steerVis * p.steerMax;
    if (this.assist.steer && u > 8) {
      // Keep the front tyres within their peak slip angle of where the front axle is
      // actually travelling: no scrubbing understeer, and room to catch a slide.
      const travel = Math.atan2(w + p.a * r, u);
      const lim = p.peakSlip * 1.05;
      delta = Math.max(-p.steerMax, Math.min(p.steerMax, Math.max(travel - lim, Math.min(travel + lim, delta))));
    }

    // Engine and gearbox.
    const ratio = p.gears[this.gear - 1] * p.final;
    const wheelRpm = (Math.abs(u) / p.wheelR) * 60 / (2 * Math.PI);
    this.rpm = Math.max(p.idle, Math.min(p.redline * 1.02, wheelRpm * ratio));
    if (this.assist.autoGear && this.shiftT <= 0) {
      if (this.rpm > p.redline * 0.96 && this.gear < p.gears.length && c.throttle > 0.3) this.shift(1);
      else if (this.gear > 1 && this.rpm < p.redline * 0.52) this.shift(-1);
    }
    this.shiftT = Math.max(0, this.shiftT - dt);
    const rpmN = this.rpm / p.redline;
    const torque = p.torque * Math.max(0.35, 1 - ((rpmN - p.peakAt) / 0.85) ** 2) * (this.rpm >= p.redline ? 0 : 1);
    let throttle = c.throttle;
    let reverse = false;
    if (c.brake > 0.5 && u < 0.5 && c.throttle === 0) { reverse = true; throttle = 0.5; }
    let drive = this.shiftT > 0 ? 0 : (torque * ratio * p.eff / p.wheelR) * throttle;
    if (reverse) drive = -Math.min(drive, p.mass * 3);

    // Traction: rear drive force can't exceed the rear tyres' grip; TC cuts power first.
    this.tcActive = false;
    const driveCap = this.assist.tc ? spare(capR * 0.95, fyRp) : capR * 0.92;
    if (Math.abs(drive) > driveCap) {
      if (this.assist.tc) { drive = Math.sign(drive) * driveCap; this.tcActive = true; }
      else drive = Math.sign(drive) * capR * 0.8;   // wheelspin: sliding friction is lower
    }

    // Brakes with bias; ABS holds each axle just under lock.
    this.absActive = false; this.lockF = false;
    let bf = 0, br = 0;
    if (c.brake > 0 && u > 0.5) {
      const total = c.brake * p.brake;
      bf = total * p.bias; br = total * (1 - p.bias);
      // ABS keeps each axle under lock and leaves room for the cornering force.
      // It still lets a good share of the braking through mid-corner (trading front grip, as real trail-braking does).
      const limF = this.assist.abs ? Math.max(spare(capF * 0.97, fyFp), capF * 0.6) : capF;
      const limR = this.assist.abs ? Math.max(spare(capR * 0.8, fyRp) * 0.85, capR * 0.22) : capR;
      if (bf > limF) { if (this.assist.abs) { bf = limF; this.absActive = true; } else { bf = capF * 0.85; this.lockF = true; } }
      if (br > limR) { if (this.assist.abs) { br = limR; this.absActive = true; } else br = capR * 0.85; }
    }
    if (c.hand) br = Math.max(br, capR * 0.85);
    const rolling = p.mass * G * (0.013 + (1 - Math.min(1, sf)) * 0.25) * Math.sign(u);
    const fxF = -bf * Math.sign(u);
    const fxR = drive - br * Math.sign(u) - rolling;

    // Slip angles (guarded at low speed) and lateral forces inside the friction circle.
    const uu = Math.max(Math.abs(u), 3);
    const alphaF = Math.atan2(w + p.a * r, uu) - delta;
    const alphaR = Math.atan2(w - p.b * r, uu);
    const latCap = (cap, fxa) => Math.sqrt(Math.max(0, cap * cap - fxa * fxa));
    let fyF = -capF * pacejka(alphaF, p.B, p.C, p.E);
    let fyR = -capR * pacejka(alphaR, p.B, p.C, p.E);
    const lcF = latCap(capF, fxF) * (this.lockF ? 0.35 : 1), lcR = latCap(capR, fxR);
    fyF = Math.max(-lcF, Math.min(lcF, fyF));
    fyR = Math.max(-lcR, Math.min(lcR, fyR));
    this.fyF = fyF; this.fyR = fyR;

    // Equations of motion in the car frame.
    const cd = Math.cos(delta), sd = Math.sin(delta);
    const du = (fxR + fxF * cd - fyF * sd - drag) / p.mass + w * r;
    const dw = (fyF * cd + fyR + fxF * sd) / p.mass - u * r;
    const dr = (p.a * (fyF * cd + fxF * sd) - p.b * fyR) / p.iz;
    u += du * dt; w += dw * dt; r += dr * dt;
    // At a crawl the tyre model has no slip to work with: settle sideways motion and spin.
    if (Math.abs(u) < 2) { w *= Math.exp(-dt * 6); r *= Math.exp(-dt * 6); if (c.throttle === 0 && !reverse && Math.abs(u) < 0.3) u *= Math.exp(-dt * 4); }
    this.r = r;
    this.ax = du - w * r;
    this.ay = dw + u * r;
    this.yaw += r * dt;

    // Tyre temperatures: heat from slip power, cooling with airflow. Outside tyres in a corner work harder.
    const slipPowF = Math.abs(fyF * Math.sin(alphaF) * speed) + Math.abs(fxF) * (this.lockF ? speed * 0.5 : 2.5);
    const slipPowR = Math.abs(fyR * Math.sin(alphaR) * speed) + Math.abs(fxR) * (this.tcActive ? 3 : 0.6);
    const out = Math.max(-0.4, Math.min(0.4, this.ay / (4 * G)));   // + = left turn, right tyres outside
    const heat = (i, pw, share) => {
      const t = this.tyreT[i];
      this.tyreT[i] = t + (pw * share * p.heat - (t - AMBIENT) * p.cool * (1 + Math.abs(u) * 0.01)) * dt;
    };
    heat(0, slipPowF, 0.5 - out); heat(1, slipPowF, 0.5 + out);
    heat(2, slipPowR, 0.5 - out); heat(3, slipPowR, 0.5 + out);
    const wearK = this.realism === 'casual' ? 0 : 6e-9;
    this.wear[0] = Math.min(1, this.wear[0] + slipPowF * wearK * dt);
    this.wear[1] = Math.min(1, this.wear[1] + slipPowR * wearK * dt);

    // Back to world velocity and position.
    const nfx = Math.sin(this.yaw), nfz = Math.cos(this.yaw), nlx = nfz, nlz = -nfx;
    this.vx = nfx * u + nlx * w;
    this.vz = nfz * u + nlz * w;
    this.pos.x += this.vx * dt;
    this.pos.z += this.vz * dt;

    // Fields the rest of the game reads.
    this.fwdSpeed = u;
    this.latSpeed = -w;
    this.braking = c.brake > 0 && u > 1;
    this.drifting = Math.abs(alphaR) > 0.14 && u > 12;
    this.nitroOn = false;
    this.alphaR = alphaR;
  }

  syncMesh() {
    super.syncMesh();
    // Real cars pitch under braking and squat under power; roll with cornering load.
    const p = this.parts;
    p.chassis.rotation.x = THREE.MathUtils.clamp(this.ax * 0.0025, -0.03, 0.03);
    p.chassis.rotation.z = THREE.MathUtils.clamp(-this.ay * 0.0028, -0.05, 0.05);
    for (const wh of p.wheels) if (wh.front) wh.pivot.rotation.y = this.steerVis * this.p.steerMax;
    if (p.revLights) {
      const lit = Math.max(0, Math.min(1, (this.engineRatio - 0.78) / 0.2));
      p.revLights.forEach((m, i) => { m.visible = i / p.revLights.length < lit; });
    }
  }
}

// ---------- Open-wheel body ----------

let FG = null;
function formulaGeometry() {
  if (FG) return FG;
  const shape = new THREE.Shape();
  // Side profile of the tub: low nose rising to the cockpit and engine cover.
  const pts = [[-2.4, 0.16], [2.6, 0.16], [2.75, 0.24], [2.0, 0.34], [0.9, 0.52], [0.2, 0.72], [-0.6, 0.86], [-1.6, 0.66], [-2.4, 0.5]];
  shape.moveTo(...pts[0]);
  for (const q of pts.slice(1)) shape.lineTo(...q);
  shape.closePath();
  const tub = new THREE.ExtrudeGeometry(shape, { depth: 0.62, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 3 });
  tub.translate(0, 0, -0.31).rotateY(-Math.PI / 2);
  tub.computeVertexNormals();
  FG = {
    tub,
    sidepod: new THREE.BoxGeometry(0.42, 0.34, 1.7),
    frontWing: new THREE.BoxGeometry(1.9, 0.05, 0.42),
    endplate: new THREE.BoxGeometry(0.04, 0.22, 0.5),
    rearWing: new THREE.BoxGeometry(1.0, 0.06, 0.32),
    rearPlate: new THREE.BoxGeometry(0.04, 0.5, 0.6),
    halo: new THREE.TorusGeometry(0.34, 0.035, 8, 24, Math.PI),
    helmet: new THREE.SphereGeometry(0.17, 16, 12),
    tyreF: new THREE.CylinderGeometry(0.34, 0.34, 0.36, 22).rotateZ(Math.PI / 2),
    tyreR: new THREE.CylinderGeometry(0.36, 0.36, 0.44, 22).rotateZ(Math.PI / 2),
    rim: new THREE.CylinderGeometry(0.22, 0.22, 0.38, 12).rotateZ(Math.PI / 2),
    arm: new THREE.BoxGeometry(0.55, 0.03, 0.05),
    led: new THREE.BoxGeometry(0.035, 0.025, 0.02),
    wheel: new THREE.TorusGeometry(0.13, 0.018, 8, 20),
  };
  return FG;
}

export function buildFormulaMesh(color) {
  const F = formulaGeometry();
  const group = new THREE.Group(), chassis = new THREE.Group();
  group.add(chassis);
  const paint = new THREE.MeshPhysicalMaterial({ color, metalness: 0.4, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05 });
  const carbon = new THREE.MeshStandardMaterial({ color: 0x15161b, roughness: 0.45, metalness: 0.3 });
  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x9aa0aa, metalness: 1, roughness: 0.25 });
  const add = (geo, mat, x, y, z, parent = chassis) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.userData.carPart = true;
    parent.add(m);
    return m;
  };
  add(F.tub, paint, 0, 0, 0);
  for (const sx of [-1, 1]) {
    add(F.sidepod, paint, sx * 0.55, 0.36, -0.3);
    add(F.endplate, carbon, sx * 0.95, 0.2, 2.55);
    add(F.rearPlate, carbon, sx * 0.5, 0.75, -2.3);
  }
  add(F.frontWing, carbon, 0, 0.12, 2.55);
  add(F.rearWing, paint, 0, 0.98, -2.3);
  add(F.rearWing, carbon, 0, 0.82, -2.2);
  const halo = add(F.halo, carbon, 0, 0.88, 0.1);
  halo.rotation.set(-Math.PI / 2, 0, 0);
  add(F.helmet, new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.3, metalness: 0.2 }), 0, 0.86, -0.15);

  // Wheels hang outside the body on suspension arms.
  const wheels = [];
  for (const [x, z, front] of [[-0.82, 1.75, true], [0.82, 1.75, true], [-0.8, -1.55, false], [0.8, -1.55, false]]) {
    const R = front ? 0.34 : 0.36;
    const pivot = new THREE.Group();
    pivot.position.set(x, R, z);
    pivot.userData.carPart = true;
    const spin = new THREE.Group();
    pivot.add(spin);
    add(front ? F.tyreF : F.tyreR, tyreMat, 0, 0, 0, spin);
    add(F.rim, rimMat, 0, 0, 0, spin);
    group.add(pivot);
    wheels.push({ pivot, spin, front });
    add(F.arm, carbon, x * 0.6, R + 0.02, z);
  }

  // Cockpit: steering wheel with shift lights, seen from the cockpit camera.
  const sw = new THREE.Group();
  sw.position.set(0, 0.78, 0.25);
  sw.rotation.x = -0.35;
  sw.userData.carPart = true;
  chassis.add(sw);
  add(F.wheel, carbon, 0, 0, 0, sw);
  const revLights = [];
  for (let i = 0; i < 9; i++) {
    const col = i < 3 ? 0x3ddc84 : i < 6 ? 0xff3030 : 0x5b8cff;
    revLights.push(add(F.led, new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(3), toneMapped: false }), -0.12 + i * 0.03, 0.09, 0, sw));
  }

  const tailMat = new THREE.MeshStandardMaterial({ color: 0x550000, emissive: 0xff1030, emissiveIntensity: 1.2 });
  add(new THREE.BoxGeometry(0.12, 0.08, 0.04), tailMat, 0, 0.62, -2.42);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.5, 8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x66d9ff }));
  flame.visible = false;
  flame.userData.carPart = true;
  chassis.add(flame);
  return { group, chassis, wheels, flame, tailMat, revLights };
}
