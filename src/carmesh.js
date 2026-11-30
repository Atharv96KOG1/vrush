import * as THREE from 'three';

// Procedural car bodies. Each body style is a set of cross-section keyframes along
// the car's length (rear to front). The body is lofted through them with Catmull-Rom
// smoothing, so the sides curve, the roof has tumblehome and the nose and tail taper.
// Wheel arches are real openings (the lower edge of the side lifts over each wheel),
// fenders bulge around the wheels, and the greenhouse is split into glass and pillars.
//
// Axes: +z forward, +x to the car's left, +y up. Wheels sit at z = ±WB, x = ±TRACK.

export const WHEEL_R = 0.38;
const WB = 1.38, TRACK = 0.84, ARCH_R = 0.47;

// z: station, w: half width, bot: underside, belt: shoulder line, top: hood/roof height,
// wt: half width at the top (tumblehome), g: glass from here to the next keyframe
// (0 none, 1 side windows under a roof, 2 windscreen or rear window).
const STYLES = {
  // Striker GT: balanced front-engine sports coupe.
  sport: {
    n: 2.6, flare: 0.05,
    kf: [
      { z: -2.34, w: 0.62, bot: 0.40, belt: 0.62, top: 0.66, wt: 0.50, g: 0 },
      { z: -2.24, w: 0.88, bot: 0.32, belt: 0.86, top: 0.90, wt: 0.74, g: 0 },
      { z: -1.85, w: 0.95, bot: 0.28, belt: 0.92, top: 0.98, wt: 0.80, g: 0 },
      { z: -1.30, w: 0.97, bot: 0.27, belt: 0.92, top: 1.04, wt: 0.74, g: 2 },
      { z: -0.55, w: 0.96, bot: 0.27, belt: 0.90, top: 1.30, wt: 0.62, g: 1 },
      { z: 0.30, w: 0.95, bot: 0.27, belt: 0.88, top: 1.30, wt: 0.62, g: 2 },
      { z: 1.10, w: 0.95, bot: 0.27, belt: 0.84, top: 0.88, wt: 0.80, g: 0 },
      { z: 1.85, w: 0.90, bot: 0.29, belt: 0.74, top: 0.76, wt: 0.80, g: 0 },
      { z: 2.24, w: 0.78, bot: 0.32, belt: 0.56, top: 0.58, wt: 0.66, g: 0 },
      { z: 2.36, w: 0.56, bot: 0.38, belt: 0.48, top: 0.50, wt: 0.44, g: 0 },
    ],
    wing: 'lip', caliper: 0xd62828,
  },
  // Kaze Drift: squarer Japanese coupe, taller glasshouse, big rear wing.
  drift: {
    n: 3.4, flare: 0.07,
    kf: [
      { z: -2.33, w: 0.74, bot: 0.38, belt: 0.74, top: 0.78, wt: 0.66, g: 0 },
      { z: -2.22, w: 0.92, bot: 0.31, belt: 0.90, top: 0.95, wt: 0.84, g: 0 },
      { z: -1.75, w: 0.95, bot: 0.28, belt: 0.93, top: 0.99, wt: 0.86, g: 0 },
      { z: -1.20, w: 0.96, bot: 0.27, belt: 0.92, top: 1.10, wt: 0.78, g: 2 },
      { z: -0.60, w: 0.95, bot: 0.27, belt: 0.90, top: 1.36, wt: 0.68, g: 1 },
      { z: 0.35, w: 0.95, bot: 0.27, belt: 0.88, top: 1.36, wt: 0.68, g: 2 },
      { z: 1.05, w: 0.95, bot: 0.27, belt: 0.85, top: 0.90, wt: 0.84, g: 0 },
      { z: 1.95, w: 0.93, bot: 0.29, belt: 0.78, top: 0.80, wt: 0.86, g: 0 },
      { z: 2.26, w: 0.86, bot: 0.31, belt: 0.62, top: 0.64, wt: 0.78, g: 0 },
      { z: 2.36, w: 0.70, bot: 0.36, belt: 0.52, top: 0.54, wt: 0.62, g: 0 },
    ],
    wing: 'tall', caliper: 0xffb703,
  },
  // Viper X: low mid-engine wedge with a cab-forward canopy.
  hyper: {
    n: 2.3, flare: 0.08,
    kf: [
      { z: -2.34, w: 0.70, bot: 0.38, belt: 0.66, top: 0.70, wt: 0.60, g: 0 },
      { z: -2.22, w: 0.95, bot: 0.30, belt: 0.86, top: 0.90, wt: 0.84, g: 0 },
      { z: -1.60, w: 0.99, bot: 0.26, belt: 0.88, top: 0.98, wt: 0.72, g: 0 },
      { z: -0.95, w: 0.98, bot: 0.25, belt: 0.84, top: 1.06, wt: 0.58, g: 2 },
      { z: -0.40, w: 0.96, bot: 0.25, belt: 0.80, top: 1.17, wt: 0.54, g: 1 },
      { z: 0.30, w: 0.94, bot: 0.25, belt: 0.78, top: 1.16, wt: 0.54, g: 2 },
      { z: 1.05, w: 0.94, bot: 0.25, belt: 0.74, top: 0.80, wt: 0.74, g: 0 },
      { z: 1.80, w: 0.90, bot: 0.26, belt: 0.64, top: 0.66, wt: 0.76, g: 0 },
      { z: 2.24, w: 0.80, bot: 0.28, belt: 0.44, top: 0.46, wt: 0.70, g: 0 },
      { z: 2.38, w: 0.58, bot: 0.31, belt: 0.36, top: 0.38, wt: 0.50, g: 0 },
    ],
    wing: 'blade', caliper: 0x3ddc84, intakes: true,
  },
  // Phantom R: long-nose grand tourer, cabin set far back.
  gt: {
    n: 2.5, flare: 0.05,
    kf: [
      { z: -2.34, w: 0.66, bot: 0.40, belt: 0.70, top: 0.74, wt: 0.56, g: 0 },
      { z: -2.22, w: 0.90, bot: 0.32, belt: 0.90, top: 0.94, wt: 0.78, g: 0 },
      { z: -1.90, w: 0.96, bot: 0.28, belt: 0.94, top: 1.00, wt: 0.80, g: 0 },
      { z: -1.45, w: 0.97, bot: 0.27, belt: 0.93, top: 1.08, wt: 0.72, g: 2 },
      { z: -0.85, w: 0.96, bot: 0.27, belt: 0.91, top: 1.27, wt: 0.60, g: 1 },
      { z: -0.05, w: 0.95, bot: 0.27, belt: 0.89, top: 1.27, wt: 0.60, g: 2 },
      { z: 0.80, w: 0.95, bot: 0.27, belt: 0.86, top: 0.90, wt: 0.80, g: 0 },
      { z: 1.85, w: 0.92, bot: 0.28, belt: 0.78, top: 0.80, wt: 0.82, g: 0 },
      { z: 2.25, w: 0.80, bot: 0.31, belt: 0.58, top: 0.60, wt: 0.70, g: 0 },
      { z: 2.37, w: 0.58, bot: 0.36, belt: 0.48, top: 0.50, wt: 0.48, g: 0 },
    ],
    wing: 'lip', caliper: 0x7b5cff,
  },
  // VR-GT3 Evo: wide-arch GT3 racer with a swan-neck wing and splitter.
  racer: {
    n: 2.6, flare: 0.11,
    kf: [
      { z: -2.34, w: 0.70, bot: 0.36, belt: 0.66, top: 0.70, wt: 0.56, g: 0 },
      { z: -2.22, w: 0.94, bot: 0.28, belt: 0.88, top: 0.92, wt: 0.80, g: 0 },
      { z: -1.80, w: 0.98, bot: 0.25, belt: 0.92, top: 0.98, wt: 0.80, g: 0 },
      { z: -1.25, w: 0.98, bot: 0.24, belt: 0.91, top: 1.06, wt: 0.72, g: 2 },
      { z: -0.55, w: 0.97, bot: 0.24, belt: 0.89, top: 1.27, wt: 0.60, g: 1 },
      { z: 0.30, w: 0.96, bot: 0.24, belt: 0.87, top: 1.27, wt: 0.60, g: 2 },
      { z: 1.10, w: 0.96, bot: 0.24, belt: 0.83, top: 0.87, wt: 0.80, g: 0 },
      { z: 1.85, w: 0.94, bot: 0.25, belt: 0.72, top: 0.74, wt: 0.82, g: 0 },
      { z: 2.24, w: 0.84, bot: 0.26, belt: 0.52, top: 0.54, wt: 0.72, g: 0 },
      { z: 2.37, w: 0.62, bot: 0.30, belt: 0.44, top: 0.46, wt: 0.52, g: 0 },
    ],
    wing: 'swan', caliper: 0xffd166, splitter: true,
  },
  // Corsa 76 Classic: upright 1970s coupe, chrome bumpers, round lamps, no wing.
  classic: {
    n: 4.2, flare: 0.02,
    kf: [
      { z: -2.30, w: 0.86, bot: 0.40, belt: 0.80, top: 0.83, wt: 0.80, g: 0 },
      { z: -2.20, w: 0.90, bot: 0.34, belt: 0.86, top: 0.89, wt: 0.84, g: 0 },
      { z: -1.65, w: 0.91, bot: 0.32, belt: 0.88, top: 0.91, wt: 0.85, g: 0 },
      { z: -1.20, w: 0.91, bot: 0.32, belt: 0.88, top: 0.96, wt: 0.76, g: 2 },
      { z: -0.65, w: 0.90, bot: 0.32, belt: 0.87, top: 1.36, wt: 0.68, g: 1 },
      { z: 0.30, w: 0.90, bot: 0.32, belt: 0.86, top: 1.36, wt: 0.68, g: 2 },
      { z: 0.85, w: 0.90, bot: 0.32, belt: 0.85, top: 0.90, wt: 0.84, g: 0 },
      { z: 2.05, w: 0.90, bot: 0.33, belt: 0.80, top: 0.83, wt: 0.85, g: 0 },
      { z: 2.25, w: 0.88, bot: 0.36, belt: 0.72, top: 0.75, wt: 0.82, g: 0 },
      { z: 2.32, w: 0.82, bot: 0.40, belt: 0.64, top: 0.66, wt: 0.76, g: 0 },
    ],
    wing: null, caliper: 0x6c757d, chrome: true, roundLamps: true,
  },
};
STYLES.cop = { ...STYLES.gt, caliper: 0x3a86ff };

const catmull = (p0, p1, p2, p3, t) => {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
};
const KEYS = ['z', 'w', 'bot', 'belt', 'top', 'wt'];
const UPPER = 12;            // points on each upper (shoulder to roof centre) quarter

/** Smooth stations along the body, about every 5 cm. */
function stations(style) {
  const kf = style.kf, out = [];
  for (let k = 0; k < kf.length - 1; k++) {
    const a = kf[Math.max(0, k - 1)], b = kf[k], c = kf[k + 1], d = kf[Math.min(kf.length - 1, k + 2)];
    const m = Math.max(2, Math.round((c.z - b.z) / 0.05));
    for (let i = 0; i < m; i++) {
      const t = i / m, s = { g: b.g };
      for (const key of KEYS) s[key] = catmull(a[key], b[key], c[key], d[key], t);
      out.push(s);
    }
  }
  const last = kf[kf.length - 1];
  out.push({ ...last });
  for (const s of out) {
    // Fender flares and wheel-arch openings.
    let flare = 0, arch = -1;
    for (const zw of [-WB, WB]) {
      const dz = s.z - zw;
      flare += style.flare * Math.exp(-((dz / 0.5) ** 2));
      if (Math.abs(dz) < ARCH_R) arch = Math.max(arch, WHEEL_R + Math.sqrt(ARCH_R * ARCH_R - dz * dz));
    }
    s.w += flare;
    s.sideBot = Math.max(s.bot + 0.07, Math.min(s.belt - 0.08, arch));
  }
  return out;
}

/** One cross-section ring: right half from the underside centre to the roof centre, then mirrored. */
function ring(s, n) {
  const pts = [];   // [x, y, tag] tag: -1 lower body, 0..UPPER upper quarter index
  const { w, bot, belt, top, wt, sideBot } = s;
  pts.push([0, bot, -1], [w * 0.55, bot, -1], [w * 0.9, bot + 0.01, -1], [w * 0.97, Math.max(bot + 0.03, sideBot - 0.04), -1], [w, sideBot, -1]);
  pts.push([w * 1.012, sideBot + (belt - sideBot) * 0.55, -1]);
  const h = Math.max(0.02, top - belt);
  for (let k = 0; k <= UPPER; k++) {
    const th = (k / UPPER) * Math.PI / 2;
    const c = Math.cos(th), sn = Math.sin(th);
    const y = Math.pow(sn, 2 / n) * h, x0 = Math.pow(c, 2 / n) * w;
    const taper = 1 + (wt / w - 1) * Math.pow(y / h, 1.4);
    pts.push([k === UPPER ? 0 : x0 * taper, belt + y, k]);
  }
  // Mirror (left side), skipping the shared centre points.
  const right = pts;
  const left = [];
  for (let i = right.length - 2; i >= 1; i--) left.push([-right[i][0], right[i][1], right[i][2]]);
  return right.concat(left);
}

const BODY = {};
function bodyGeometry(name) {
  if (BODY[name]) return BODY[name];
  const style = STYLES[name];
  const st = stations(style);
  const rings = st.map(s => ring(s, style.n));
  const R = rings[0].length;
  const pos = [], paintIdx = [], glassIdx = [];
  for (let i = 0; i < st.length; i++) for (const [x, y] of rings[i]) pos.push(x, y, st[i].z);
  // Which ring edges are glass: side windows leave a pillar strip below the roof line.
  const isGlass = (g, ta, tb) => {
    if (g === 0 || ta < 0 || tb < 0) return false;
    const lo = Math.min(ta, tb), hi = Math.max(ta, tb);
    return g === 1 ? lo >= 2 && hi <= 8 : lo >= 2;
  };
  for (let i = 0; i < st.length - 1; i++) {
    // Leave a pillar band where the glass type changes (A, B and C pillars).
    const g = st[i].g !== st[i + 1].g || (i > 0 && st[i - 1].g !== st[i].g) ? 0 : st[i].g;
    for (let j = 0; j < R; j++) {
      const j2 = (j + 1) % R;
      const a = i * R + j, b = i * R + j2, c = (i + 1) * R + j, d = (i + 1) * R + j2;
      const list = isGlass(g, rings[i][j][2], rings[i][j2][2]) ? glassIdx : paintIdx;
      list.push(a, b, c, b, d, c);
    }
  }
  // End caps (fan from the ring centre).
  for (const [i, flip] of [[0, true], [st.length - 1, false]]) {
    let cx = 0, cy = 0;
    for (const [x, y] of rings[i]) { cx += x; cy += y; }
    const ci = pos.length / 3;
    pos.push(cx / R, cy / R, st[i].z + (flip ? -0.015 : 0.015));
    for (let j = 0; j < R; j++) {
      const a = i * R + j, b = i * R + (j + 1) % R;
      paintIdx.push(...(flip ? [ci, a, b] : [ci, b, a]));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex([...paintIdx, ...glassIdx]);
  g.addGroup(0, paintIdx.length, 0);
  g.addGroup(paintIdx.length, glassIdx.length, 1);
  g.computeVertexNormals();
  BODY[name] = { geo: g, st };
  return BODY[name];
}

/** Body surface height and half width at station z (for placing lamps, mirrors and wings). */
function sample(st, z) {
  let best = st[0];
  for (const s of st) if (Math.abs(s.z - z) < Math.abs(best.z - z)) best = s;
  return best;
}

// ---------- Wheels ----------

let WG = null;
function wheelGeometry() {
  if (WG) return WG;
  // Tyre: lathe a profile with a rounded shoulder and sidewall bulge, axis along x.
  const r = WHEEL_R, hw = 0.15, prof = [];
  prof.push(new THREE.Vector2(0.245, -hw * 0.92));
  for (let i = 0; i <= 8; i++) {
    const a = -Math.PI / 2 + (i / 8) * Math.PI;   // across the tread
    const shoulder = Math.cos(a);
    prof.push(new THREE.Vector2(r - 0.045 + shoulder * 0.045, Math.sin(a) * hw));
  }
  prof.push(new THREE.Vector2(0.245, hw * 0.92));
  const tyre = new THREE.LatheGeometry(prof, 30).rotateZ(Math.PI / 2);
  const barrel = new THREE.CylinderGeometry(0.25, 0.25, 0.27, 24, 1, true).rotateZ(Math.PI / 2);
  const face = new THREE.CylinderGeometry(0.25, 0.25, 0.02, 24).rotateZ(Math.PI / 2);
  const spoke = new THREE.BoxGeometry(0.035, 0.2, 0.055);
  spoke.translate(0, 0.12, 0);
  const hub = new THREE.CylinderGeometry(0.055, 0.065, 0.05, 12).rotateZ(Math.PI / 2);
  const disc = new THREE.CylinderGeometry(0.2, 0.2, 0.028, 24).rotateZ(Math.PI / 2);
  const caliper = new THREE.BoxGeometry(0.07, 0.15, 0.1);
  WG = { tyre, barrel, face, spoke, hub, disc, caliper };
  return WG;
}

// ---------- Small parts ----------

let PG = null;
function partGeometry() {
  if (PG) return PG;
  PG = {
    lamp: new THREE.CapsuleGeometry(0.055, 0.3, 4, 10).rotateZ(Math.PI / 2),
    roundLamp: new THREE.CylinderGeometry(0.085, 0.085, 0.05, 18).rotateX(Math.PI / 2),
    tailBar: new THREE.CapsuleGeometry(0.03, 1.2, 4, 8).rotateZ(Math.PI / 2),
    tailCorner: new THREE.CapsuleGeometry(0.045, 0.24, 4, 8).rotateZ(Math.PI / 2),
    grille: new THREE.BoxGeometry(1.0, 0.13, 0.06),
    intake: new THREE.BoxGeometry(0.34, 0.1, 0.06),
    mirror: new THREE.SphereGeometry(0.07, 12, 8).scale(1.2, 0.7, 0.9),
    stalk: new THREE.BoxGeometry(0.1, 0.03, 0.05),
    exhaust: new THREE.CylinderGeometry(0.045, 0.05, 0.16, 12).rotateX(Math.PI / 2),
    under: new THREE.BoxGeometry(1.6, 0.05, 4.2),
    splitter: new THREE.BoxGeometry(1.8, 0.035, 0.3),
    diffuser: new THREE.BoxGeometry(1.5, 0.12, 0.28),
    bumper: new THREE.BoxGeometry(1.8, 0.07, 0.08),
    archLiner: new THREE.CylinderGeometry(ARCH_R + 0.01, ARCH_R + 0.01, 0.4, 20, 1, true, 0, Math.PI).rotateZ(Math.PI / 2),
    sideIntake: new THREE.SphereGeometry(0.22, 14, 8).scale(0.25, 0.55, 1.4),
    flame: new THREE.ConeGeometry(0.14, 1.0, 10).rotateX(-Math.PI / 2),
    plate: new THREE.BoxGeometry(0.42, 0.11, 0.02),
  };
  return PG;
}

const WINGS = {};
function wingGeometry(kind) {
  if (WINGS[kind]) return WINGS[kind];
  const g = (WINGS[kind] = []);
  if (kind === 'lip') g.push([new THREE.BoxGeometry(1.5, 0.03, 0.18), 0, 0.04, 0.02]);
  if (kind === 'tall' || kind === 'swan' || kind === 'blade') {
    const span = kind === 'blade' ? 1.6 : 1.85, chord = kind === 'blade' ? 0.24 : 0.32;
    const shape = new THREE.Shape();
    // Aerofoil section: rounded leading edge, thin trailing edge.
    shape.moveTo(-chord / 2, 0);
    shape.quadraticCurveTo(-chord / 2, 0.05, 0, 0.045);
    shape.quadraticCurveTo(chord / 2, 0.03, chord / 2, 0.005);
    shape.lineTo(-chord / 2, -0.012);
    const foil = new THREE.ExtrudeGeometry(shape, { depth: span, bevelEnabled: false, curveSegments: 8 });
    foil.translate(0, 0, -span / 2).rotateY(Math.PI / 2).rotateX(-0.08);
    const h = kind === 'blade' ? 0.12 : 0.34;
    g.push([foil, 0, h, 0]);
    for (const s of [-1, 1]) {
      g.push([new THREE.BoxGeometry(0.035, 0.16, chord * 1.05), s * span / 2, h, 0]);
      const post = new THREE.BoxGeometry(0.04, h, 0.1);
      g.push([post, s * 0.42, h / 2, kind === 'swan' ? 0.06 : 0]);
    }
  }
  return g;
}

// ---------- Assembly ----------

export function buildCarMesh(color, styleName = 'sport') {
  const name = STYLES[styleName] ? styleName : 'sport';
  const style = STYLES[name];
  const { geo, st } = bodyGeometry(name);
  const W = wheelGeometry(), P = partGeometry();
  const group = new THREE.Group();
  const chassis = new THREE.Group();
  group.add(chassis);

  const paint = new THREE.MeshPhysicalMaterial({ color, metalness: 0.55, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x0a0f16, metalness: 0.1, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x111216, roughness: 0.65, metalness: 0.2 });
  const carbon = new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.35, metalness: 0.5 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xe6e9ef, roughness: 0.12, metalness: 1 });
  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x17181b, roughness: 0.92, side: THREE.DoubleSide });
  const rimMat = new THREE.MeshStandardMaterial({ color: style.chrome ? 0xd9dce3 : 0x2a2d33, roughness: 0.25, metalness: 1, side: THREE.DoubleSide });
  const discMat = new THREE.MeshStandardMaterial({ color: 0x6d7077, roughness: 0.45, metalness: 0.9 });
  const calMat = new THREE.MeshStandardMaterial({ color: style.caliper, roughness: 0.4, metalness: 0.3 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d6, emissiveIntensity: 2.6 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x550008, emissive: 0xff1030, emissiveIntensity: 1.2 });

  const linerMat = new THREE.MeshStandardMaterial({ color: 0x0b0c0f, roughness: 0.9, side: THREE.DoubleSide });
  const add = (g, mat, x, y, z, parent = chassis, shadow = true) => {
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    parent.add(m);
    return m;
  };

  const body = add(geo, [paint, glass], 0, 0, 0);
  body.receiveShadow = true;
  add(P.under, dark, 0, 0.27, 0, chassis, false);

  // Front: lamps, grille, splitter.
  const nose = sample(st, 2.1), noseTip = sample(st, 2.3);
  for (const s of [-1, 1]) {
    if (style.roundLamps) add(P.roundLamp, headMat, s * 0.62, nose.belt - 0.12, 2.28);
    else {
      const lamp = add(P.lamp, headMat, s * (nose.w - 0.3), nose.belt - 0.05, 2.12);
      lamp.rotation.y = s * 0.28;
      lamp.rotation.x = 0.35;
    }
    if (style.intakes || style.splitter) add(P.intake, carbon, s * 0.6, Math.min(noseTip.bot + 0.08, (noseTip.bot + noseTip.belt) / 2), 2.3);
  }
  add(P.grille, style.chrome ? chrome : carbon, 0, (noseTip.bot + noseTip.belt) / 2, 2.32);
  if (style.splitter) add(P.splitter, carbon, 0, 0.25, 2.3);
  if (style.chrome) { add(P.bumper, chrome, 0, noseTip.bot + 0.06, 2.36); add(P.bumper, chrome, 0, sample(st, -2.28).bot + 0.07, -2.34); }

  // Rear: light bar, corner lamps, diffuser, exhausts, plate.
  const tail = sample(st, -2.2);
  add(P.tailBar, tailMat, 0, tail.belt - 0.06, -2.27);
  for (const s of [-1, 1]) add(P.tailCorner, tailMat, s * (tail.w - 0.22), tail.belt - 0.1, -2.25);
  add(P.diffuser, carbon, 0, 0.32, -2.24);
  for (const s of [-1, 1]) add(P.exhaust, chrome, s * 0.42, 0.36, -2.3);
  add(P.plate, new THREE.MeshStandardMaterial({ color: 0xf1f1f1, roughness: 0.6 }), 0, tail.bot + 0.2, -2.33);

  // Mirrors on short stalks at the base of the A-pillar.
  const ap = st.find(s => s.g === 2 && s.z > 0) ?? sample(st, 0.4);
  for (const s of [-1, 1]) {
    add(P.stalk, carbon, s * (ap.w - 0.02), ap.belt + 0.04, ap.z + 0.15);
    add(P.mirror, paint, s * (ap.w + 0.07), ap.belt + 0.08, ap.z + 0.12);
  }

  // Side intakes for the mid-engine car.
  if (style.intakes) for (const s of [-1, 1]) add(P.sideIntake, carbon, s * (sample(st, -0.9).w - 0.02), 0.62, -0.85);

  // Rear wing.
  if (style.wing) {
    const deck = sample(st, -1.95);
    const wingMat = style.wing === 'lip' ? paint : carbon;
    for (const [g, x, y, z] of wingGeometry(style.wing)) add(g, wingMat, x, deck.top + y, -1.95 + z);
  }

  // Wheel-arch liners and wheels: pivot (steering) > spin (roll) > tyre, rim, spokes.
  const wheels = [];
  for (const z of [WB, -WB]) for (const s of [-1, 1]) {
    // Liner fills the arch opening only, never poking through a low fender.
    const archTop = sample(st, z).sideBot;
    add(P.archLiner, linerMat, s * (TRACK - 0.02), WHEEL_R, z, chassis, false).scale.y = Math.max(0.3, (archTop - WHEEL_R - 0.015) / (ARCH_R + 0.01));
    const pivot = new THREE.Group();
    pivot.position.set(s * TRACK, WHEEL_R, z);
    const spin = new THREE.Group();
    pivot.add(spin);
    add(W.tyre, tyreMat, 0, 0, 0, spin);
    add(W.barrel, rimMat, 0, 0, 0, spin);
    add(W.face, dark, -s * 0.11, 0, 0, spin, false);
    for (let k = 0; k < 5; k++) add(W.spoke, rimMat, s * 0.13, 0, 0, spin).rotation.x = (k * Math.PI * 2) / 5;
    add(W.hub, chrome, s * 0.15, 0, 0, spin);
    add(W.disc, discMat, -s * 0.03, 0, 0, spin, false);
    // The caliper stays put while the wheel spins.
    add(W.caliper, calMat, s * 0.05, 0.12, z > 0 ? -0.1 : 0.1, pivot, false);
    group.add(pivot);
    wheels.push({ pivot, spin, front: z > 0 });
  }

  const flame = new THREE.Mesh(P.flame, new THREE.MeshBasicMaterial({ color: 0x66d9ff, transparent: true, opacity: 0.85 }));
  flame.position.set(0, 0.36, -2.8);
  flame.visible = false;
  chassis.add(flame);

  return { group, chassis, wheels, flame, tailMat };
}
