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
      // Nitro: a hot glow behind the car on top of the flame.
      const boost = c.nitroOn || c.turbo > 0 || c.shockNitro > 0 || c.padBoost > 0;
      this.glow(c, boost ? (c.shockNitro > 0 ? 2 : 1) : 0, fx, fz);
    }
    this.exhaust.update(dt);
    this.engine.update(dt);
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
    const sz = (level > 1 ? 4.5 : 3) * (0.85 + Math.random() * 0.3);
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
