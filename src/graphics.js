import * as THREE from 'three';
import { rng } from './env.js';

// Realism pass for the world: asphalt with aggregate, tyre-worn lanes and a normal map;
// a detailed grass texture with large-scale colour variation so it never visibly tiles;
// wind-blown grass tufts along the circuit; and the four seasons.

export const SEASONS = {
  summer: { label: 'Summer', icon: '☀️' },
  autumn: { label: 'Autumn', icon: '🍂' },
  winter: { label: 'Winter', icon: '❄️' },
  spring: { label: 'Spring', icon: '🌸' },
};

/** Theme colours for a season (applied after weather). */
export function seasonTheme(th, season = 'summer') {
  const t = { ...th, season };
  if (th.scenery === 'desert' || th.scenery === 'city' || th.night) return t;   // no seasons in the desert or the city
  if (season === 'autumn') Object.assign(t, { ground: 0x7d7a3c, groundAlt: 0x6e6532, sun: 0xffd2a0, sunI: th.sunI * 0.9, skyBottom: 0xf3d9b8 });
  else if (season === 'winter') Object.assign(t, { ground: 0xe9eef4, groundAlt: 0xdfe6ee, sunI: th.sunI * 0.85, amb: th.amb * 1.1, skyTop: 0x6d93c4, skyBottom: 0xe6edf5, fog: 0xdde5ee, winter: true });
  else if (season === 'spring') Object.assign(t, { ground: 0x5aa047, groundAlt: 0x4f9440, skyBottom: 0xe4f2ff });
  return t;
}

/** Leaf colour for broadleaf trees in a season. */
export function leafColor(season, r) {
  if (season === 'autumn') return new THREE.Color().setHSL(0.02 + r() * 0.11, 0.75, 0.38 + r() * 0.14);
  if (season === 'winter') return new THREE.Color().setHSL(0.6, 0.06, 0.78 + r() * 0.15);
  if (season === 'spring') return r() < 0.3 ? new THREE.Color().setHSL(0.93 + r() * 0.04, 0.55, 0.72 + r() * 0.1) : new THREE.Color().setHSL(0.25 + r() * 0.06, 0.6, 0.34 + r() * 0.1);
  return new THREE.Color().setHSL(0.22 + r() * 0.1, 0.5, 0.22 + r() * 0.1);
}

/** Conifer colour: green all year, frosted white in winter. */
export function pineColor(season, r) {
  const c = new THREE.Color().setHSL(0.3 + r() * 0.05, 0.45, 0.16 + r() * 0.08);
  return season === 'winter' ? c.lerp(new THREE.Color(0xeef3f8), 0.55 + r() * 0.2) : c;
}

// ---------- Asphalt ----------

let ASPHALT = null;
/** Road colour, normal and roughness maps: aggregate stones, darker tyre lines, lane paint. */
export function asphalt() {
  if (ASPHALT) return ASPHALT;
  const W = 512, H = 1024, r = rng(91);
  const height = new Float32Array(W * H);
  const color = document.createElement('canvas');
  color.width = W; color.height = H;
  const g = color.getContext('2d');
  g.fillStyle = '#34363b'; g.fillRect(0, 0, W, H);
  // Aggregate: thousands of small light and dark stones.
  for (let i = 0; i < 60000; i++) {
    const x = r() * W, y = r() * H, s = 0.6 + r() * 1.8, l = 30 + r() * 45;
    g.fillStyle = `rgb(${l},${l + 1},${l + 4})`;
    g.fillRect(x, y, s, s);
    const k = (y | 0) * W + (x | 0);
    height[k] = r();
  }
  // Darker, smoother lines where tyres run (rubbered-in racing line).
  for (const cx of [0.27, 0.42, 0.58, 0.73]) {
    const gr = g.createLinearGradient(cx * W - 40, 0, cx * W + 40, 0);
    gr.addColorStop(0, 'rgba(15,15,18,0)'); gr.addColorStop(0.5, 'rgba(15,15,18,.35)'); gr.addColorStop(1, 'rgba(15,15,18,0)');
    g.fillStyle = gr; g.fillRect(cx * W - 40, 0, 80, H);
  }
  // Repair patches and a few cracks.
  for (let i = 0; i < 6; i++) {
    g.fillStyle = `rgba(${r() < 0.5 ? '20,20,24' : '70,72,76'},.25)`;
    g.fillRect(40 + r() * (W - 140), r() * H, 40 + r() * 90, 30 + r() * 120);
  }
  g.strokeStyle = 'rgba(12,12,14,.55)'; g.lineWidth = 1.2;
  for (let i = 0; i < 10; i++) {
    let x = r() * W, y = r() * H;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 8; k++) { x += (r() - 0.5) * 30; y += r() * 26; g.lineTo(x, y); }
    g.stroke();
  }
  // Paint: solid edge lines and a dashed centre line, slightly worn.
  const paint = (x, y, w, h) => {
    g.fillStyle = '#ecebe6'; g.fillRect(x, y, w, h);
    for (let i = 0; i < w * h * 0.04; i++) { g.fillStyle = 'rgba(52,54,59,.6)'; g.fillRect(x + r() * w, y + r() * h, 1.5, 1.5); }
  };
  paint(14, 0, 12, H); paint(W - 26, 0, 12, H);
  paint(W / 2 - 7, 0, 14, H / 2);
  // Normal map from the stone height field (paint is smooth).
  const nc = document.createElement('canvas');
  nc.width = W; nc.height = H;
  const ng = nc.getContext('2d'), img = ng.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const h0 = height[y * W + x], hx = height[y * W + ((x + 1) % W)], hy = height[((y + 1) % H) * W + x];
    const nx = (h0 - hx) * 1.5, ny = (h0 - hy) * 1.5, len = Math.hypot(nx, ny, 1), i = (y * W + x) * 4;
    img.data[i] = ((nx / len) * 0.5 + 0.5) * 255;
    img.data[i + 1] = ((ny / len) * 0.5 + 0.5) * 255;
    img.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
    img.data[i + 3] = 255;
  }
  ng.putImageData(img, 0, 0);
  const tex = (c, srgb) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  ASPHALT = { map: tex(color, true), normalMap: tex(nc, false) };
  return ASPHALT;
}

// ---------- Grass and ground ----------

/** Detailed grass (or snow) ground texture. */
export function groundTexture(base) {
  const S = 512, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d'), r = rng(13), col = new THREE.Color(base);
  g.fillStyle = '#' + col.getHexString(); g.fillRect(0, 0, S, S);
  // Blade strokes in several tones.
  for (let i = 0; i < 26000; i++) {
    const t = col.clone().offsetHSL((r() - 0.5) * 0.04, (r() - 0.5) * 0.1, (r() - 0.5) * 0.12);
    g.strokeStyle = '#' + t.getHexString();
    g.lineWidth = 1;
    const x = r() * S, y = r() * S, a = -Math.PI / 2 + (r() - 0.5) * 0.9, l = 2 + r() * 5;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  // Soil and clover specks.
  for (let i = 0; i < 1500; i++) { g.fillStyle = r() < 0.6 ? 'rgba(80,60,35,.25)' : 'rgba(255,255,220,.15)'; g.fillRect(r() * S, r() * S, 2, 2); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/**
 * Breaks up texture tiling: multiplies the surface by slow, world-space value noise,
 * so fields get lighter and darker patches like a real meadow.
 */
export function macroVariation(mat, strength = 0.22, scale = 0.012) {
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMacroPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvMacroPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vMacroPos;
        float mh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float mn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mh(i), mh(i + vec2(1, 0)), f.x), mix(mh(i + vec2(0, 1)), mh(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        { vec2 q = vMacroPos.xz * ${scale.toFixed(4)};
          float n = mn(q) * 0.6 + mn(q * 3.1) * 0.3 + mn(q * 9.7) * 0.1;
          diffuseColor.rgb *= 1.0 + (n - 0.5) * ${(strength * 2).toFixed(3)}; }`);
  };
  return mat;
}

/** Instanced, wind-swayed grass tufts along both sides of the circuit. */
export function roadsideGrass(track, season = 'summer', density = 1) {
  if (season === 'winter') return null;
  const blade = document.createElement('canvas');
  blade.width = 64; blade.height = 64;
  const g = blade.getContext('2d'), r = rng(5);
  for (let i = 0; i < 26; i++) {
    const x = 6 + r() * 52, h = 30 + r() * 32, lean = (r() - 0.5) * 18;
    const gr = g.createLinearGradient(0, 64, 0, 64 - h);
    gr.addColorStop(0, '#2f4f1f'); gr.addColorStop(1, season === 'autumn' ? '#c8b25a' : '#8fc95a');
    g.strokeStyle = gr; g.lineWidth = 2;
    g.beginPath(); g.moveTo(x, 64); g.quadraticCurveTo(x + lean * 0.3, 64 - h * 0.5, x + lean, 64 - h); g.stroke();
  }
  if (season === 'spring') for (let i = 0; i < 6; i++) { g.fillStyle = ['#ffd166', '#ffffff', '#ff7aa8'][i % 3]; g.beginPath(); g.arc(8 + r() * 48, 14 + r() * 24, 2.2, 0, 7); g.fill(); }
  const tex = new THREE.CanvasTexture(blade);
  tex.colorSpace = THREE.SRGBColorSpace;
  // Two crossed quads per tuft, rooted at y = 0.
  const q = new THREE.PlaneGeometry(1.2, 0.9).translate(0, 0.45, 0);
  const q2 = q.clone().rotateY(Math.PI / 2);
  const geo = mergeQuads([q, q2]);
  const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1 });
  const uTime = { value: 0 };
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec4 wp = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float sway = sin(uTime * 1.8 + wp.x * 0.15 + wp.z * 0.1) * 0.12 * position.y;
          transformed.x += sway; transformed.z += sway * 0.5; }`);
  };
  const spots = [];
  const W = track.width / 2, step = Math.max(1, Math.round(1.2 / track.seg / density));
  for (let i = 0; i < track.N; i += step) for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const off = s * (W + 1.8 + r() * (k ? 14 : 1.2));
      if (track.wallGap > 3 && Math.abs(off) > W + track.wallGap - 0.4 && Math.abs(off) < W + track.wallGap + 1.2) continue;   // not inside the wall
      spots.push({ x: track.px[i] - track.tz[i] * off + (r() - 0.5), z: track.pz[i] + track.tx[i] * off + (r() - 0.5), ry: r() * 6.28, s: 0.6 + r() * 0.8 });
    }
  }
  const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
  const o = new THREE.Object3D();
  spots.forEach((p, i) => { o.position.set(p.x, 0, p.z); o.rotation.set(0, p.ry, 0); o.scale.setScalar(p.s); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); });
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.userData.update = t => { uTime.value = t; };
  return mesh;
}

function mergeQuads(list) {
  const pos = [], uv = [], nor = [], idx = [];
  let off = 0;
  for (const q of list) {
    pos.push(...q.attributes.position.array); uv.push(...q.attributes.uv.array); nor.push(...q.attributes.normal.array);
    for (const i of q.index.array) idx.push(i + off);
    off += q.attributes.position.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}
