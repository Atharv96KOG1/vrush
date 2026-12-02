import * as THREE from 'three';
import { Smoke } from './common.js';

// Car damage and engine effects:
//  - damage 0..1 builds from hard hits on cars and walls; it scuffs the paint, costs
//    up to 15% top speed, leaks grey then black smoke from the engine bay at 40%+ and
//    throws sparks and flames past 85%. A wreck and respawn repairs the car.
//  - exhaust smoke on launch and hard throttle, and a nitro glow behind the car.

export const DAMAGE_SPEED = 0.15;

export class CarFX {
  constructor(scene) {
    this.exhaust = new Smoke(scene, 260, 0x8a8f99);
    this.engine = new Smoke(scene, 200, 0x2a2a2e);
    this.glowTex = glowTexture();
    this.glows = new Map();
    this.scene = scene;
  }

  /** Adds damage to a car this browser simulates. Returns the new level. */
  hit(car, amount) {
    if (amount <= 0 || car.remote || car.sim) return car.damage ?? 0;
    car.damage = Math.min(1, (car.damage ?? 0) + amount);
    paintWear(car);
    return car.damage;
  }

  repair(car) { car.damage = 0; paintWear(car); }

  /** Damage reported over the network for a car another player owns. */
  sync(car, d) { if (Math.abs((car.damage ?? 0) - d) > 0.02) { car.damage = d; paintWear(car); } }

  update(dt, cars) {
    for (const c of cars) {
      if (c.eliminated || c.wreck > 0 || !c.mesh.visible) { this.glow(c, 0); continue; }
      const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), kmh = Math.abs(c.fwdSpeed) * 3.6;
      const thr = c.input?.throttle ?? (c.remote ? 0.6 : 0);
      // Exhaust: thick on launch, a light haze at speed under load.
      const rate = thr > 0 ? (kmh < 60 ? 0.9 : kmh < 140 ? 0.25 : 0.08) : 0.02;
      if (Math.random() < rate * dt * 60 * 0.35) {
        const side = Math.random() < 0.5 ? -0.42 : 0.42;
        this.exhaust.emit(c.pos.x - fx * 2.35 - fz * side, c.pos.y + 0.05, c.pos.z - fz * 2.35 + fx * side, kmh < 60 ? 0.55 : 0.35);
      }
      // Engine smoke and fire from damage.
      const d = c.damage ?? 0;
      if (d > 0.4 && Math.random() < (d - 0.3) * dt * 60 * 0.5) {
        const pool = d > 0.7 ? this.engine : this.exhaust;
        pool.emit(c.pos.x + fx * 1.4 + (Math.random() - 0.5) * 0.6, c.pos.y + 0.7, c.pos.z + fz * 1.4 + (Math.random() - 0.5) * 0.6, 0.6 + d * 0.6);
      }
      if (d > 0.85 && Math.random() < 0.15) this.onFire?.(c.pos.x + fx * 1.5, c.pos.y + 1, c.pos.z + fz * 1.5);
      // Nitro: twin exhaust flames with shock diamonds, plus a hot glow behind the car.
      const nos = Math.max(c.nos ?? 0, c.turbo > 0 || c.shockNitro > 0 || c.padBoost > 0 ? 1 : 0);
      this.flames(c, nos);
      this.glow(c, nos > 0.05 ? (c.shockNitro > 0 ? 2 : 1) * nos : 0, fx, fz);
    }
    this.exhaust.update(dt);
    this.engine.update(dt);
  }

  flames(c, nos) {
    let f = c.nosFx;
    if (nos <= 0.02) { if (f) f.group.visible = false; return; }
    if (!f) f = c.nosFx = makeFlames(c);
    f.group.visible = true;
    // The plain single flame from the car body is replaced by these.
    for (const p of c.lods ?? [c.parts]) if (p?.flame) p.flame.visible = false;
    const t = performance.now() / 1000;
    const col = c.shockNitro > 0 ? 0xb06cff : c.turbo > 0 ? 0xff9a2e : 0x4fb8ff;
    f.mat.uniforms.time.value = t;
    f.mat.uniforms.color.value.set(col);
    f.mat.uniforms.power.value = nos;
    for (const m of f.flames) {
      const flick = 0.85 + Math.random() * 0.3;
      m.scale.set(1, 1, (0.45 + nos * 0.75) * flick);
    }
    f.diamonds.forEach((d, i) => {
      d.material.opacity = nos * (0.9 - i * 0.22) * (0.8 + Math.random() * 0.2);
      d.material.color.set(col).lerp(new THREE.Color(0xffffff), 0.5);
    });
  }

  glow(c, level, fx = 0, fz = 0) {
    let g = this.glows.get(c);
    if (!level) { if (g) g.visible = false; return; }
    if (!g) {
      g = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0x66d9ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      this.scene.add(g);
      this.glows.set(c, g);
    }
    g.visible = true;
    const sz = (level > 1 ? 3.2 : 2) * (0.85 + Math.random() * 0.3);
    g.scale.set(sz, sz * 0.7, 1);
    g.material.color.set(c.shockNitro > 0 ? 0xc77dff : c.turbo > 0 ? 0xffb703 : 0x66d9ff);
    g.position.set(c.pos.x - fx * 2.7, c.pos.y + 0.45, c.pos.z - fz * 2.7);
  }

  dispose() {
    this.exhaust.dispose();
    this.engine.dispose();
    for (const g of this.glows.values()) { this.scene.remove(g); g.material.dispose(); }
    this.glowTex.dispose();
  }
}

/** Scuffs the paint: rougher, duller and darker as damage builds. */
function paintWear(car) {
  const d = car.damage ?? 0;
  for (const p of car.lods ?? [car.parts]) {
    p.chassis.traverse(o => {
      if (!o.isMesh) return;
      for (const m of [].concat(o.material)) {
        if (!m.isMeshPhysicalMaterial || m.transparent) continue;
        m.userData.base ??= { rough: m.roughness, cc: m.clearcoat, color: m.color.clone() };
        const b = m.userData.base;
        m.roughness = b.rough + (0.75 - b.rough) * d;
        m.clearcoat = b.cc * (1 - d * 0.9);
        m.color.copy(b.color).lerp(new THREE.Color(0x2b2a28), d * 0.45);
      }
    });
  }
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.3, 'rgba(255,255,255,.5)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}


// ---------- Nitro flames ----------

let FLAME_GEO = null;
const FLAME_SHADER = {
  vertexShader: `varying float vT; varying float vR;
    void main() { vT = clamp(-position.z / 1.4, 0.0, 1.0); vR = length(position.xy) / 0.095;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform vec3 color; uniform float time; uniform float power; varying float vT; varying float vR;
    void main() {
      float flick = 0.8 + 0.2 * sin(time * 60.0 + vT * 20.0);
      vec3 core = mix(vec3(1.0, 0.98, 0.92), color, smoothstep(0.0, 0.55, vT + vR * 0.4));
      float a = (1.0 - vT) * (1.0 - vR * 0.6) * power * flick;
      gl_FragColor = vec4(core * 1.5, a * 0.85);
    }`,
};

function makeFlames(car) {
  FLAME_GEO ??= new THREE.ConeGeometry(0.095, 1.3, 14, 6, true).rotateX(-Math.PI / 2).translate(0, 0, -0.7);
  const mat = new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(0x4fb8ff) }, time: { value: 0 }, power: { value: 0 } },
    vertexShader: FLAME_SHADER.vertexShader, fragmentShader: FLAME_SHADER.fragmentShader,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const group = new THREE.Group(), flames = [], diamonds = [];
  const tex = diamondTex();
  for (const x of car.spec.body === 'truck' ? [-0.75, 0.75] : [-0.42, 0.42]) {
    const m = new THREE.Mesh(FLAME_GEO, mat);
    m.position.set(x, car.spec.body === 'truck' ? 1.35 : 0.36, car.spec.body === 'truck' ? -2.5 : -2.3);
    group.add(m);
    flames.push(m);
    // Shock diamonds: bright knots in a supersonic exhaust jet.
    for (let k = 0; k < 3; k++) {
      const d = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      d.scale.setScalar(0.2 - k * 0.04);
      d.position.set(x, m.position.y, m.position.z - 0.22 - k * 0.26);
      group.add(d);
      diamonds.push(d);
    }
  }
  group.visible = false;
  car.mesh.add(group);
  return { group, mat, flames, diamonds };
}

let DT = null;
function diamondTex() {
  if (DT) return DT;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  DT = new THREE.CanvasTexture(c);
  return DT;
}


// ---------- Wind streaks ----------

/** Thin air streaks rushing past the camera at high speed; strongest on nitro. */
export class WindStreaks {
  constructor(scene, n = 140) {
    this.n = n;
    this.pts = Array.from({ length: n }, () => this.spawn({}, true));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    this.mat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false });
    this.lines = new THREE.LineSegments(g, this.mat);
    this.lines.frustumCulled = false;
    scene.add(this.lines);
  }

  // Streaks live in camera space: a cylinder around the view axis, ahead of the lens.
  spawn(p, anywhere = false) {
    const a = Math.random() * Math.PI * 2, r = 3.5 + Math.random() * 6;
    p.x = Math.cos(a) * r; p.y = Math.sin(a) * r * 0.6; p.z = anywhere ? -Math.random() * 40 : -40;
    return p;
  }

  update(dt, camera, speed, boost) {
    const amt = Math.max(0, Math.min(1, (speed - 33) / 30)) * 0.5 + boost * 0.5;
    this.mat.opacity += (amt * 0.16 - this.mat.opacity) * Math.min(1, dt * 4);
    this.lines.visible = this.mat.opacity > 0.01;
    if (!this.lines.visible) return;
    const pos = this.lines.geometry.attributes.position, len = 0.6 + speed * 0.025 + boost * 1.2, v = speed * 1.4 + 20;
    const m = camera.matrixWorld, a = new THREE.Vector3(), b = new THREE.Vector3();
    this.pts.forEach((p, i) => {
      p.z += v * dt;
      if (p.z > 1) this.spawn(p);
      a.set(p.x, p.y, p.z).applyMatrix4(m);
      b.set(p.x, p.y, p.z - len).applyMatrix4(m);
      pos.setXYZ(i * 2, a.x, a.y, a.z);
      pos.setXYZ(i * 2 + 1, b.x, b.y, b.z);
    });
    pos.needsUpdate = true;
  }
}
