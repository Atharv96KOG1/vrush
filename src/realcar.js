import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';

// Realistic car body: "Car Concept" from the Khronos glTF Sample Assets
// (CC-BY-4.0, based on a CC0 model by Unity Fan; see assets/carconcept/LICENSE.md).
// It is loaded once at start-up, then every car clones it with its own paint.
// If it fails to load (offline, old browser), cars fall back to the procedural bodies.

const URL = './assets/carconcept/CarConcept.gltf';
const DRACO = 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/';
const BASIS = 'https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/libs/basis/';
const WHEELS = [['WheelFrontL', true], ['WheelFrontR', true], ['WheelRearL', false], ['WheelRearR', false]];
// Parts that carry the asset's trademarked logos are hidden (the CC-BY licence excludes them).
const HIDE = ['License Plate', 'InteriorSteeringEmblem'];

// Parts AI cars skip: cabin, engine and fine details (the wipers alone are 24k triangles).
const LITE_HIDE = /^(Interior|Engine|Axles|BodyWindshieldWipers|BodyWindshieldGasket|BodyDoor.Handle|BodyDoor.WindowGasket|BodyHoodInterior|BodyHoodUnder|Wheel.*BrakePad)/;

let template = null;

export const realCarReady = () => !!template;

/** Loads and prepares the model once. Resolves false (never throws) if it can't be used. */
export async function preloadRealCar(renderer, timeoutMs = 20000) {
  if (template) return true;
  try {
    const draco = new DRACOLoader().setDecoderPath(DRACO);
    const ktx2 = new KTX2Loader().setTranscoderPath(BASIS).detectSupport(renderer);
    const load = new GLTFLoader().setDRACOLoader(draco).setKTX2Loader(ktx2).loadAsync(URL);
    const gltf = await Promise.race([load, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), timeoutMs))]);
    const root = gltf.scene;
    root.updateMatrixWorld(true);
    // Centre the wheelbase on the origin, like the procedural cars (wheels at z = ±1.4).
    const front = root.getObjectByName('WheelFrontL').getWorldPosition(new THREE.Vector3());
    const rear = root.getObjectByName('WheelRearL').getWorldPosition(new THREE.Vector3());
    root.position.z = -(front.z + rear.z) / 2;
    root.updateMatrixWorld(true);
    for (const n of HIDE) { const o = root.getObjectByName(n); if (o) o.visible = false; }
    root.traverse(o => {
      if (!o.isMesh) return;
      // Only the big body panels cast shadows; small parts would double the triangle count for nothing.
      const tris = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
      o.castShadow = /^Body(Underside|Hood|RearPanels|PanelsColor|DoorLColor1|DoorRColor1|RoofPanel)/.test(o.name) && tris > 1000;
      o.receiveShadow = false;
      for (const m of [].concat(o.material)) {
        // Screen-space transmission costs a whole extra render pass; tinted alpha looks the same here.
        if (m.transmission) { m.transmission = 0; m.transparent = true; m.opacity = 0.4; m.depthWrite = false; m.color.set(0x0b1218); m.roughness = 0.02; }
        if (m.iridescence) m.iridescence = 0;
        if (m.name === 'License') m.map = null;   // the only texture carrying a logo
      }
    });
    template = root;
    draco.dispose();
    return true;
  } catch (e) {
    console.warn('Realistic car model unavailable, using procedural cars:', e.message);
    return false;
  }
}

/**
 * A rigged copy of the model: group > chassis (body) and group > pivot (steer) > spin (roll) > wheel.
 * lite drops the cabin and engine for AI cars, which are never seen up close.
 */
export function buildRealCar(color, { lite = false, accent = null } = {}) {
  const group = new THREE.Group();
  const chassis = template.clone(true);
  group.add(chassis);
  chassis.updateMatrixWorld(true);

  // Per-car materials: paint, accent paint, interior trim, brake lights.
  const cache = new Map();
  const own = m => {
    if (cache.has(m)) return cache.get(m);
    let c = m;
    if (/^Paint 1/.test(m.name)) { c = m.clone(); c.color.set(color); c.metalness = 0.6; c.roughness = 0.28; c.clearcoat = 1; c.clearcoatRoughness = 0.03; }
    else if (/^Paint 2/.test(m.name)) { c = m.clone(); c.color.set(accent ?? new THREE.Color(color).multiplyScalar(0.25)); }
    else if (/^Interior 3/.test(m.name)) { c = m.clone(); c.color.set(new THREE.Color(color).multiplyScalar(0.5)); }
    else if (m.name === 'Brakelight') { c = m.clone(); c.emissive = new THREE.Color(0xff1030); c.emissiveIntensity = 1.2; }
    cache.set(m, c);
    return c;
  };
  chassis.traverse(o => {
    if (!o.isMesh) return;
    if (lite && LITE_HIDE.test(o.name)) { o.visible = false; return; }
    o.material = Array.isArray(o.material) ? o.material.map(own) : own(o.material);
  });
  const tailMat = [...cache.values()].find(m => m.name === 'Brakelight') ?? new THREE.MeshStandardMaterial();

  // Re-hang each wheel on a steering pivot and a spin group centred on its hub.
  const wheels = [];
  for (const [name, isFront] of WHEELS) {
    const w = chassis.getObjectByName(name);
    if (!w) continue;
    const c = w.getWorldPosition(new THREE.Vector3());
    const pivot = new THREE.Group();
    pivot.position.copy(c);
    const spin = new THREE.Group();
    pivot.add(spin);
    group.add(pivot);
    group.updateMatrixWorld(true);
    spin.attach(w);
    wheels.push({ pivot, spin, front: isFront });
  }

  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.0, 10).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x66d9ff, transparent: true, opacity: 0.85 }));
  flame.position.set(0, 0.32, -2.15);
  flame.visible = false;
  chassis.add(flame);
  return { group, chassis, wheels, flame, tailMat, real: true };
}
