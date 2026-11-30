import * as THREE from 'three';
import { TRACKS, WEATHER } from './data.js';

// Festival-style race intro: a drone sweep over the circuit with a title card, a
// tracking shot down the grid, a close-up of your car, then a swing into the chase
// camera as the countdown starts. Optional jet flyover. Skippable offline.

export const INTRO_TIME = 7.5;

const smooth = t => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

export class RaceIntro {
  constructor(s, scenario) {
    this.s = s;
    this.t = 0;
    this.scenario = scenario;
    const def = TRACKS[s.cfg.track], w = WEATHER[s.weather];
    // Title card and letterbox bars over every player view.
    this.el = document.createElement('div');
    this.el.className = 'intro';
    this.el.innerHTML = `<div class="bar top"></div><div class="bar bottom"></div>
      <div class="icard">
        <div class="kicker">${scenario ? `${scenario.icon} SHOWCASE EVENT` : 'VELOCITY RUSH FESTIVAL'}</div>
        <div class="title">${(scenario?.name ?? def.name).toUpperCase()}</div>
        <div class="sub">${scenario?.tag ?? def.desc}</div>
        <div class="meta">${def.name} · ${w?.icon ?? ''} ${w?.label ?? ''} · ${s.cfg.type === 'knockout' ? 'Knockout' : `${s.cfg.laps} lap${s.cfg.laps > 1 ? 's' : ''}`} · ${s.cars.length} cars</div>
      </div>
      ${s.net ? '' : '<div class="skip">SPACE / ENTER to skip</div>'}`;
    document.getElementById('ui')?.appendChild(this.el) ?? document.body.appendChild(this.el);
    if (!s.net) {
      this.onKey = e => { if (['Space', 'Enter', 'NumpadEnter'].includes(e.code)) this.t = Math.max(this.t, INTRO_TIME - 0.9); };
      addEventListener('keydown', this.onKey);
    }
    if (scenario?.jets) this.jets = makeJets(s.scene);
    this.tmp = new THREE.Vector3();
  }

  get done() { return this.t >= INTRO_TIME; }

  update(dt) {
    this.t += dt;
    const t = this.t, s = this.s, tr = s.track;
    this.el.classList.toggle('show', t > 0.4 && t < 4.4);
    this.el.classList.toggle('out', t > INTRO_TIME - 0.8);
    // The race HUD stays hidden until the camera reaches the car.
    s.hud.el.style.opacity = t > INTRO_TIME - 0.6 ? '' : '0';
    // Centre of the grid and the direction of travel there.
    const cars = s.cars, n = cars.length;
    let gx = 0, gz = 0;
    for (const c of cars) { gx += c.pos.x; gz += c.pos.z; }
    gx /= n; gz /= n;
    const i0 = tr.nearest(gx, gz), fx = tr.tx[i0], fz = tr.tz[i0], rx = -fz, rz = fx;

    for (const h of s.humans) {
      const cam = h.cam.camera;
      if (t < 2.8) {
        // Drone: start high and far down the track, dive toward the grid.
        const k = smooth(t / 2.8), d = lerp(180, 30, k), y = lerp(70, 14, k), side = lerp(40, 10, k);
        cam.position.set(gx + fx * d + rx * side, y, gz + fz * d + rz * side);
        cam.lookAt(gx, 1, gz);
      } else if (t < 4.8) {
        // Tracking shot along the side of the grid, low, from the front row back.
        const k = smooth((t - 2.8) / 2), off = tr.width / 2 + 3.5;
        const along = lerp(14, -16, k);
        cam.position.set(gx + fx * along + rx * off, 1.3, gz + fz * along + rz * off);
        cam.lookAt(gx + fx * (along - 6), 0.8, gz + fz * (along - 6));
      } else if (t < 6.3) {
        // Hero shot: slow orbit low around the front of your car.
        const k = (t - 4.8) / 1.5, a = h.yaw + 0.5 - k * 0.9, r = 5.2;
        cam.position.set(h.pos.x + Math.sin(a) * r, 0.9, h.pos.z + Math.cos(a) * r);
        cam.lookAt(h.pos.x, 0.6, h.pos.z);
      } else {
        // Swing into the chase camera.
        const k = smooth(Math.min(1, (t - 6.3) / 1.2));
        h.cam.update(1 / 60);
        const chase = this.tmp.copy(cam.position);
        const a = h.yaw + 0.4 * (1 - k), r = lerp(5.2, 0, k);
        cam.position.set(lerp(h.pos.x + Math.sin(a) * r, chase.x, k), lerp(0.9, chase.y, k), lerp(h.pos.z + Math.cos(a) * r, chase.z, k));
        cam.lookAt(h.pos.x + Math.sin(h.yaw) * 4 * k, 0.8 + 0.4 * k, h.pos.z + Math.cos(h.yaw) * 4 * k);
      }
    }
    if (this.jets) {
      // Three jets in formation along the start straight, trailing smoke.
      const k = (t - 0.6) / 4, along = lerp(-400, 500, k);
      this.jets.visible = k > 0 && k < 1;
      this.jets.position.set(gx + fx * along, 55, gz + fz * along);
      this.jets.rotation.y = Math.atan2(fx, fz);
    }
  }

  dispose() {
    this.el.remove();
    this.s.hud.el.style.opacity = '';
    if (this.onKey) removeEventListener('keydown', this.onKey);
    if (this.jets) this.s.scene.remove(this.jets);
  }
}

function makeJets(scene) {
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: 0xdfe4ec, metalness: 0.7, roughness: 0.3 });
  const fus = new THREE.CylinderGeometry(0.5, 0.9, 11, 10).rotateX(Math.PI / 2);
  const nose = new THREE.ConeGeometry(0.5, 3, 10).rotateX(Math.PI / 2).translate(0, 0, 7);
  const wing = new THREE.BoxGeometry(11, 0.25, 3.2).translate(0, 0, -1);
  const tail = new THREE.BoxGeometry(0.2, 3, 2).translate(0, 1.5, -4.6);
  const smoke = [0xff2e63, 0xf1f1f1, 0x08d9d6].map(c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.5, depthWrite: false }));
  const trailGeo = new THREE.BoxGeometry(1.2, 1.2, 160).translate(0, 0, -86);
  [[0, 0, 0], [-14, -2, -12], [14, -2, -12]].forEach(([x, y, z], i) => {
    const j = new THREE.Group();
    for (const geo of [fus, nose, wing, tail]) j.add(new THREE.Mesh(geo, body));
    j.add(new THREE.Mesh(trailGeo, smoke[i]));
    j.position.set(x, y, z);
    g.add(j);
  });
  g.visible = false;
  scene.add(g);
  return g;
}
