import * as THREE from 'three';
import { rng, instanced } from './env.js';
import { leafColor, pineColor } from './graphics.js';

// Natural scenery: ocean, shoreline, beach, palms, forests, hills and snow-capped mountains.
// Everything is generated, instanced where repeated, and animated through userData.update(t).

/** Tileable wave normal map: several travelling sine swells summed into a height field. */
let WAVES = null;
function waveNormals() {
  if (WAVES) return WAVES;
  const N = 256, h = new Float32Array(N * N), r = rng(77);
  const swells = Array.from({ length: 14 }, () => ({ kx: Math.round((r() - 0.5) * 16), ky: Math.round((r() - 0.5) * 16) || 1, a: 0.4 + r(), p: r() * 6.28 }));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0;
    for (const s of swells) v += Math.sin(((s.kx * x + s.ky * y) / N) * Math.PI * 2 + s.p) * s.a / Math.hypot(s.kx, s.ky);
    h[y * N + x] = v;
  }
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d'), img = g.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)];
    const dy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x];
    const nx = -dx * 2.2, ny = -dy * 2.2, len = Math.hypot(nx, ny, 1), i = (y * N + x) * 4;
    img.data[i] = ((nx / len) * 0.5 + 0.5) * 255;
    img.data[i + 1] = ((ny / len) * 0.5 + 0.5) * 255;
    img.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  WAVES = new THREE.CanvasTexture(c);
  WAVES.wrapS = WAVES.wrapT = THREE.RepeatWrapping;
  return WAVES;
}

/**
 * Ocean beyond a shoreline at z = shoreZ (sea toward -z), with a sand beach and
 * breaking foam. Two scrolling normal layers make the water surface move.
 */
export function makeCoast(shoreZ, { beach = 45, sunset = false } = {}) {
  const g = new THREE.Group();
  const n1 = waveNormals().clone(), n2 = waveNormals().clone();
  n1.needsUpdate = n2.needsUpdate = true;
  n1.repeat.set(220, 110); n2.repeat.set(90, 45);
  const water = new THREE.MeshStandardMaterial({
    color: sunset ? 0x1c4f78 : 0x0d6a96, roughness: 0.06, metalness: 0.25,
    normalMap: n1, normalScale: new THREE.Vector2(0.55, 0.55), envMapIntensity: 1.4,
  });
  // The second, larger swell layer rides on top as a faint transparent sheet.
  const swell = new THREE.MeshStandardMaterial({ color: 0x2a8fb8, roughness: 0.1, metalness: 0.2, normalMap: n2, normalScale: new THREE.Vector2(0.35, 0.35), transparent: true, opacity: 0.35, depthWrite: false });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(6000, 3000), water);
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(0, -0.35, shoreZ - 1500 + 6);
  sea.receiveShadow = true;
  const sea2 = sea.clone();
  sea2.material = swell;
  sea2.position.y = -0.3;
  // Shallow turquoise water near the beach.
  const shallow = new THREE.Mesh(new THREE.PlaneGeometry(6000, 40), new THREE.MeshStandardMaterial({ color: 0x3fc1c9, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.55, depthWrite: false, normalMap: n1 }));
  shallow.rotation.x = -Math.PI / 2;
  shallow.position.set(0, -0.28, shoreZ - 14);

  // Sand: a wide strip from the waterline inland, darker and wetter at the water's edge.
  const sandTex = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 256;
    const x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#b89a6a'); gr.addColorStop(0.18, '#d8bf8c'); gr.addColorStop(1, '#ecd9a8');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 256);
    const r = rng(9);
    for (let i = 0; i < 2500; i++) { x.fillStyle = `rgba(${r() < 0.5 ? '255,255,240' : '120,95,60'},${0.08 + r() * 0.12})`; x.fillRect(r() * 64, r() * 256, 1, 1); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(200, 1);
    return t;
  })();
  const sand = new THREE.Mesh(new THREE.PlaneGeometry(6000, beach + 30), new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.95 }));
  sand.rotation.x = -Math.PI / 2;
  sand.position.set(0, -0.04, shoreZ + (beach - 30) / 2);
  sand.receiveShadow = true;

  // Foam line: a soft white band that washes up and back.
  const foamTex = (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 32;
    const x = c.getContext('2d'), r = rng(4);
    for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(255,255,255,${0.15 + r() * 0.5})`; x.beginPath(); x.arc(r() * 256, 8 + r() * 16, 1 + r() * 3, 0, 7); x.fill(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.repeat.set(150, 1);
    return t;
  })();
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(6000, 5), new THREE.MeshBasicMaterial({ map: foamTex, transparent: true, depthWrite: false, opacity: 0.85 }));
  foam.rotation.x = -Math.PI / 2;
  foam.position.set(0, -0.2, shoreZ);
  g.add(sea, sea2, shallow, sand, foam);

  g.userData.update = t => {
    n1.offset.set(t * 0.012, t * 0.02);
    n2.offset.set(-t * 0.006, t * 0.009);
    const s = Math.sin(t * 0.6);
    foam.position.z = shoreZ + s * 2.2;
    foam.material.opacity = 0.55 + 0.35 * Math.max(0, s);
    foamTex.offset.x = t * 0.01;
  };
  return g;
}

/** Palm trees: a curved, tapering trunk and drooping fronds, instanced. */
export function addPalms(group, spots) {
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.4, 3, 0), new THREE.Vector3(1.3, 6, 0), new THREE.Vector3(2.4, 8.4, 0)]);
  const trunk = new THREE.TubeGeometry(curve, 16, 0.22, 7, false);
  // Taper the tube toward the crown.
  const p = trunk.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), k = 1 - (y / 9) * 0.45, c = curve.getPointAt(Math.max(0, Math.min(1, y / 8.6)));
    p.setX(i, c.x + (p.getX(i) - c.x) * k); p.setZ(i, c.z + (p.getZ(i) - c.z) * k);
  }
  trunk.computeVertexNormals();
  const fronds = [];
  for (let k = 0; k < 9; k++) {
    const f = new THREE.PlaneGeometry(4.2, 0.9, 8, 1);
    const fp = f.attributes.position;
    for (let i = 0; i < fp.count; i++) {
      const x = fp.getX(i) + 2.1, w = fp.getY(i);     // x: 0 at the crown, 4.2 at the tip
      fp.setXYZ(i, x, -0.09 * x * x + 0.3 * x, w * (1 - x / 4.8));   // droop and taper
    }
    f.rotateY((k / 9) * Math.PI * 2 + 0.2);
    f.translate(2.4, 8.4, 0);
    fronds.push(f);
  }
  const leaf = mergeSimple(fronds);
  const colors = spots.map(() => new THREE.Color().setHSL(0.27 + Math.random() * 0.06, 0.55, 0.26 + Math.random() * 0.08));
  group.add(instanced(trunk, new THREE.MeshStandardMaterial({ color: 0x8a6a45, roughness: 0.95 }), spots));
  group.add(instanced(leaf, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide }), spots, colors));
}

function mergeSimple(geos) {
  const pos = [], idx = [];
  let off = 0;
  for (const g of geos) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) pos.push(p.getX(i), p.getY(i), p.getZ(i));
    for (const i of g.index.array) idx.push(i + off);
    off += p.count;
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  m.setIndex(idx);
  m.computeVertexNormals();
  return m;
}

/** Pine forest: three stacked, jittered cones per tree read as a real conifer at speed. */
export function addPines(group, spots, season = 'summer') {
  const tiers = [];
  for (let k = 0; k < 3; k++) {
    const c = new THREE.ConeGeometry(2.6 - k * 0.65, 3.6 - k * 0.5, 7, 1);
    c.translate(0, 3 + k * 2.1, 0);
    const p = c.attributes.position, r = rng(k + 3);
    for (let i = 0; i < p.count; i++) if (p.getY(i) < 3 + k * 2.1) { p.setX(i, p.getX(i) * (0.9 + r() * 0.25)); p.setZ(i, p.getZ(i) * (0.9 + r() * 0.25)); }
    tiers.push(c.toNonIndexed());
  }
  const leaves = mergeNonIndexed(tiers);
  const trunk = new THREE.CylinderGeometry(0.22, 0.38, 2.4, 6).translate(0, 1.2, 0);
  const cr = rng(spots.length + 3);
  const colors = spots.map(() => pineColor(season, cr));
  group.add(instanced(trunk, new THREE.MeshStandardMaterial({ color: 0x4a3220, roughness: 1 }), spots));
  group.add(instanced(leaves, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }), spots, colors));
}

/** Broadleaf trees: a lumpy cluster of spheres on a trunk. */
export function addBroadleaf(group, spots, season = 'summer') {
  const blobs = [];
  const r = rng(21);
  for (let k = 0; k < 4; k++) {
    const b = new THREE.IcosahedronGeometry(1.7 + r() * 0.8, 0);
    b.translate((r() - 0.5) * 2.2, 4.8 + r() * 1.6, (r() - 0.5) * 2.2);
    blobs.push(b.toNonIndexed());
  }
  const crown = mergeNonIndexed(blobs);
  const trunk = new THREE.CylinderGeometry(0.28, 0.42, 4.4, 6).translate(0, 2.2, 0);
  const cr = rng(spots.length + 7);
  const colors = spots.map(() => leafColor(season, cr));
  group.add(instanced(trunk, new THREE.MeshStandardMaterial({ color: 0x5b4030, roughness: 1 }), spots));
  group.add(instanced(crown, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, flatShading: true }), spots, colors));
}

function mergeNonIndexed(geos) {
  const pos = [];
  for (const g of geos) pos.push(...g.attributes.position.array);
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  m.computeVertexNormals();
  return m;
}

/**
 * Mountain range as one continuous ridged terrain ring around the circuit (radius
 * from..to in angle), shaded smoothly: forest on the lower slopes, bare rock on steep
 * faces and higher up, snow on the peaks. Distant slopes fade toward the haze colour.
 */
export function makeRange({ radius = 1300, from = 0, to = Math.PI * 2, seed = 11, snow = true, haze = 0xc9d6e3, snowLine = 0.6 } = {}) {
  const inner = radius - 250, outer = radius + 1300, A = 200, R = 46;
  const r = rng(seed), ph = Array.from({ length: 8 }, () => r() * 100);
  const full = to - from >= Math.PI * 2 - 1e-3;
  // Ridged multi-octave noise from 2-D value noise.
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7 + ph[0]) * 43758.5453; return s - Math.floor(s); };
  const vnoise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const ridged = (x, y) => {
    let s = 0, amp = 0.55, f = 1, w = 1;
    for (let o = 0; o < 5; o++) {
      let n = 1 - Math.abs(vnoise(x * f, y * f) * 2 - 1);
      n *= n * w;
      w = Math.min(1, n * 2);
      s += n * amp; amp *= 0.5; f *= 2.05;
    }
    return s;
  };
  const pos = [], col = [], idx = [];
  const heights = [];
  for (let i = 0; i <= A; i++) {
    const a = from + (i / A) * (to - from);
    // Taper the ends of a partial range down into the ground.
    const end = full ? 1 : Math.min(1, Math.min(i, A - i) / (A * 0.08));
    for (let j = 0; j <= R; j++) {
      const k = j / R, d = inner + (outer - inner) * k;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      // Foothills near the circuit, high ridges further out, falling away at the far edge.
      const env = Math.sin(Math.min(1, k * 1.15) * Math.PI * 0.5) ** 1.6 * (1 - Math.max(0, k - 0.85) / 0.15 * 0.6);
      const h = (40 + ridged(x * 0.0016, z * 0.0016) * 720) * env * end - 25;
      pos.push(x, h, z);
      heights.push(h);
    }
  }
  for (let i = 0; i < A; i++) for (let j = 0; j < R; j++) {
    const a = i * (R + 1) + j, b = a + R + 1;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const nrm = g.attributes.normal, maxH = Math.max(...heights);
  const forest = new THREE.Color(0x2c4a26), grass = new THREE.Color(0x4f7337), rock = new THREE.Color(0x76736e), snowC = new THREE.Color(0xf2f5f9), hz = new THREE.Color(haze);
  const c = new THREE.Color();
  for (let v = 0; v < heights.length; v++) {
    const hn = Math.max(0, heights[v]) / maxH, slope = 1 - nrm.getY(v), k = (v % (R + 1)) / R;
    c.copy(grass).lerp(forest, Math.min(1, hn * 4));
    // Rock only high up or on genuinely steep faces; the lower slopes stay forested.
    c.lerp(rock, Math.min(0.9, Math.max(0, (hn - 0.38) * 2) + Math.max(0, slope - 0.25) * 1.2));
    if (snow && hn > snowLine - slope * 0.25) c.lerp(snowC, Math.min(1, (hn - snowLine + slope * 0.25) * 6) * (1 - Math.min(1, slope * 1.6)));
    // Aerial perspective: further slopes take on the colour of the haze.
    c.lerp(hz, 0.06 + k * 0.3);
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, fog: false }));
  m.castShadow = false;
  m.receiveShadow = false;
  return m;
}

/** Low rolling hills, closer than the mountains, to break up the horizon. */
export function makeHills(spots, color = 0x4a7a3a) {
  const geo = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  const m = instanced(geo, new THREE.MeshStandardMaterial({ color, roughness: 1 }), spots);
  m.castShadow = false;
  return m;
}
