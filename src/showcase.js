import * as THREE from 'three';
import { TRACKS, THEMES, CARS } from './data.js';
import { Track } from './track.js';
import { Car } from './car.js';
import { AIDriver } from './ai.js';
import { makeEnvMap, makeSky, makeLights, buildCircuitScenery, groundMesh } from './env.js';
import { collideCars, Smoke } from './common.js';
import { weatherTheme, fogRange } from './weather.js';
import { CarFX } from './damage.js';
import { seasonTheme, roadsideGrass } from './graphics.js';

// Live "gameplay trailer" behind the main menu: AI supercars race the Sunset Coast
// while a director cuts between cinematic cameras (drone, trackside, orbit, wheel
// close-up, bumper cam, head-on), like a racing game's attract mode.

const SHOT = 4.2;   // seconds per camera cut
const COLORS = [0xe63946, 0x2ec4b6, 0xffd166, 0x7b5cff, 0xf1f1f1, 0xff7a00];
const BODIES = ['sport', 'hyper', 'gt', 'racer', 'drift', 'sport'];

export class ShowcaseSession {
  constructor(game, trackId = 'coast', weather = 'sunset', season = ['summer', 'autumn', 'spring', 'summer'][Math.floor(Math.random() * 4)]) {
    this.game = game;
    this.persistent = true;
    this.pausable = false;
    const def = TRACKS[trackId], th = seasonTheme(weatherTheme(THEMES[def.theme], weather), season);
    this.season = season;
    const scene = this.scene = new THREE.Scene();
    scene.fog = new THREE.Fog(th.fog, ...fogRange(weather, th.night));
    const sky = makeSky(th.skyTop, th.skyBottom, th.night);
    scene.add(sky);
    scene.environment = makeEnvMap(game.renderer, sky);
    scene.environmentIntensity = 0.7;
    this.lights = makeLights(scene, th);
    this.bloomStrength = 0.5;
    const shore = def.shoreZ ?? null;
    const ground = groundMesh(th);
    if (shore != null) ground.position.z = shore + 2004;
    scene.add(ground);
    const track = this.track = new Track(def.points, { width: def.width });
    track.shoreZ = shore;
    track.wallGap = 3.5;
    scene.add(track.buildMesh({ walls: true, wallGap: 3.5, night: th.night }));
    this.scenery = buildCircuitScenery(track, th);
    scene.add(this.scenery);
    this.grass = roadsideGrass(track, season, 0.6);
    if (this.grass) scene.add(this.grass);
    this.smoke = new Smoke(scene);
    this.carfx = new CarFX(scene);

    this.cars = [];
    const specs = CARS.filter(c => c.id !== 'monster');
    for (let k = 0; k < 6; k++) {
      const car = new Car(specs[k % specs.length], { name: '', color: COLORS[k], body: BODIES[k] });
      const i = track.wrap(-6 - k * 5), side = (k % 2 ? 1 : -1) * track.width * 0.22;
      car.place(track.px[i] - track.tz[i] * side, track.pz[i] + track.tx[i] * side, Math.atan2(track.tx[i], track.tz[i]));
      car.trackIndex = track.nearest(car.pos.x, car.pos.z);
      car.ai = new AIDriver(car, track, 0.92 + Math.random() * 0.1);
      car.boost = 1;
      scene.add(car.mesh);
      this.cars.push(car);
    }
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.3, 5000);
    this.views = [{ camera: this.camera, rect: [0, 0, 1, 1] }];
    this.post = { speed: 0, vignette: 0.5 };
    this.t = 0;
    this.shot = -1;
    this.look = new THREE.Vector3();
    this.pos = new THREE.Vector3();
    // Let the pack spread out before the first frame is shown.
    for (let k = 0; k < 120 * 6; k++) this.update(1 / 120);
  }

  update(dt) {
    const t = this.track;
    for (const c of this.cars) {
      const ctl = c.ai.control(dt, this.cars);
      c.input = ctl;
      c.update(dt, ctl);
      const i = t.nearest(c.pos.x, c.pos.z, c.trackIndex);
      c.trackIndex = i;
      // Keep everyone between the walls.
      const lim = t.width / 2 + 2.4;
      if (Math.abs(t.lat) > lim) {
        const s = Math.sign(t.lat), rx = -t.tz[i] * s, rz = t.tx[i] * s, pen = Math.abs(t.lat) - lim;
        c.pos.x -= rx * pen; c.pos.z -= rz * pen;
        const vn = c.vx * rx + c.vz * rz;
        if (vn > 0) { c.vx -= rx * vn * 1.3; c.vz -= rz * vn * 1.3; }
      }
      c.surface = Math.abs(t.lat) <= t.width / 2 + 1.4 ? 1 : 0.55;
    }
    collideCars(this.cars);
  }

  frame(dt) {
    this.t += dt;
    this.scenery.userData.update?.(performance.now() / 1000);
    this.grass?.userData.update(performance.now() / 1000);
    for (const c of this.cars) { c.syncMesh(); this.smoke.fromCar(c); }
    this.smoke.update(dt);
    this.carfx.update(dt, this.cars);
    const n = Math.floor(this.t / SHOT);
    if (n !== this.shot) {
      this.shot = n;
      // New cut: a new star car and camera style.
      this.star = this.cars[(n * 2 + 1) % this.cars.length];
      this.kind = n % 6;
      this.anchor = null;
      this.ready = false;
    }
    this.direct(this.t - n * SHOT, dt);
    for (const c of this.cars) c.setLod?.(c.pos.distanceTo(this.camera.position));
    this.lights.follow(this.star.pos);
    this.post.speed = Math.min(1, Math.abs(this.star.fwdSpeed) / 70) * (this.kind === 3 ? 0.9 : 0.4);
  }

  /** Places the camera for the current shot; u = seconds into the shot. */
  direct(u, dt) {
    // Frame the interpolated pose the car is drawn at (syncMesh ran this frame).
    const star = this.star, c = { pos: star.rpos, yaw: star.ryaw, trackIndex: star.trackIndex };
    const cam = this.camera, fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), rx = -fz, rz = fx;
    const k = u / SHOT;
    let fov = 50;
    switch (this.kind) {
      case 0: { // Drone: high, ahead, pulling back as the car passes below.
        this.pos.set(c.pos.x + fx * (30 - k * 50) + rx * 14, 22 - k * 8, c.pos.z + fz * (30 - k * 50) + rz * 14);
        this.look.set(c.pos.x, 0.8, c.pos.z);
        fov = 45; break;
      }
      case 1: { // Trackside: fixed tripod ahead of the car, panning as it flashes past.
        if (!this.anchor) {
          const i = this.track.wrap(c.trackIndex + Math.round(80 / this.track.seg)), t = this.track, off = t.width / 2 + 2;
          this.anchor = new THREE.Vector3(t.px[i] - t.tz[i] * off, 1.6, t.pz[i] + t.tx[i] * off);
        }
        this.pos.copy(this.anchor);
        this.look.set(c.pos.x, 0.7, c.pos.z);
        fov = 32; break;
      }
      case 2: { // Orbit: a slow circle round the car at its own speed.
        const a = c.yaw + 0.6 + k * 1.6;
        this.pos.set(c.pos.x + Math.sin(a) * 7.5, 2.2, c.pos.z + Math.cos(a) * 7.5);
        this.look.set(c.pos.x, 0.7, c.pos.z);
        break;
      }
      case 3: { // Wheel close-up: low beside the front wheel, rushing ground.
        this.pos.set(c.pos.x + fx * 2.2 + rx * 2.0, 0.45, c.pos.z + fz * 2.2 + rz * 2.0);
        this.look.set(c.pos.x + fx * 1.2, 0.4, c.pos.z + fz * 1.2);
        fov = 62; break;
      }
      case 4: { // Bumper cam: low behind, tucked under the spoiler.
        this.pos.set(c.pos.x - fx * 5.5, 0.9, c.pos.z - fz * 5.5);
        this.look.set(c.pos.x + fx * 8, 0.8, c.pos.z + fz * 8);
        fov = 60; break;
      }
      default: { // Head-on: in front, backing away as the car charges at the lens.
        this.pos.set(c.pos.x + fx * (9 - k * 3) + rx * 1.5, 1.1, c.pos.z + fz * (9 - k * 3) + rz * 1.5);
        this.look.set(c.pos.x, 0.8, c.pos.z);
        fov = 40;
      }
    }
    // Locked to the car (any smoothing would let it drive out of frame); hard cut between shots.
    cam.position.copy(this.pos);
    void dt;
    cam.lookAt(this.look);
    if (Math.abs(cam.fov - fov) > 0.1) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }

  dispose() {}
}
