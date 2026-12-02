// Engine and UI sounds are synthesized with WebAudio, so the game ships with no audio files.
let ctx = null;
let master = null;

export function initAudio() {
  if (ctx) return;
  try {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.3;
    master.connect(ctx.destination);
  } catch {
    ctx = null;
  }
}

export const audio = () => ({ ctx, master });

export function beep(freq = 660, dur = 0.15, type = 'square', vol = 0.25) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(vol, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  o.connect(g).connect(master);
  o.start();
  o.stop(ctx.currentTime + dur + 0.02);
}

// ---------- Engine sound ----------
//
// A synthesized engine built like the real thing: the exhaust note is the cylinder
// firing frequency (rpm / 60 × cylinders / 2) and its harmonics, saturated and
// filtered by load; plus induction noise, a turbo whistle and blow-off valve,
// overrun crackles, gear-shift cuts, a rev limiter, tyre squeal and wind.
// Each body style has its own engine. Rival cars nearby play a lighter copy in 3D.

const ENGINES = {
  sport:   { cyl: 8,  idle: 850,  red: 7800, gears: 6, tone: 1, rough: 0.35, turbo: 0 },     // V8
  hyper:   { cyl: 12, idle: 1000, red: 9000, gears: 7, tone: 1.4, rough: 0.15, turbo: 0 },   // V12 scream
  drift:   { cyl: 4,  idle: 900,  red: 8000, gears: 6, tone: 1.1, rough: 0.5, turbo: 1 },    // turbo inline-4
  gt:      { cyl: 8,  idle: 750,  red: 7200, gears: 7, tone: 0.85, rough: 0.3, turbo: 0.4 }, // twin-turbo V8
  racer:   { cyl: 6,  idle: 1100, red: 9200, gears: 6, tone: 1.25, rough: 0.25, turbo: 0 },  // flat-6 race
  classic: { cyl: 8,  idle: 700,  red: 6500, gears: 5, tone: 0.75, rough: 0.7, turbo: 0 },   // lumpy old V8
  truck:   { cyl: 8,  idle: 650,  red: 5800, gears: 4, tone: 0.6, rough: 0.6, turbo: 0.6 },  // supercharged big block
  formula: { cyl: 6,  idle: 4000, red: 12500, gears: 8, tone: 1.6, rough: 0.1, turbo: 0.8 },
  cop:     { cyl: 8,  idle: 800,  red: 7000, gears: 6, tone: 0.9, rough: 0.35, turbo: 0 },
};

function shaper(k) {
  const n = 512, c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = (i / n) * 2 - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); }
  return c;
}

let NOISE = null;
function noiseBuffer() {
  if (NOISE) return NOISE;
  NOISE = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = NOISE.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return NOISE;
}

export class EngineSound {
  /** spatial: a rival's engine placed in 3D (quieter, fewer layers). */
  constructor(body = 'sport', { spatial = false } = {}) {
    this.ok = !!ctx;
    if (!this.ok) return;
    this.e = ENGINES[body] ?? ENGINES.sport;
    this.spatial = spatial;
    this.gear = 1; this.rpm = this.e.idle; this.shift = 0; this.prevThr = 0; this.boost = 0; this.limiter = 0;
    const out = this.out = ctx.createGain();
    out.gain.value = 0;
    if (spatial) {
      this.panner = ctx.createPanner();
      Object.assign(this.panner, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: 6, maxDistance: 300, rolloffFactor: 1.4 });
      out.connect(this.panner).connect(master);
    } else out.connect(master);

    // Exhaust: fundamental, sub (half order, gives the V8 burble) and 2nd/3rd harmonics.
    this.body = ctx.createGain();
    this.lp = ctx.createBiquadFilter();
    this.lp.type = 'lowpass'; this.lp.Q.value = 0.9;
    this.sat = ctx.createWaveShaper();
    this.sat.curve = shaper(2 + this.e.rough * 3);
    this.body.connect(this.sat).connect(this.lp).connect(out);
    const mk = (type, gain) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; g.gain.value = gain; o.connect(g).connect(this.body); o.start(); return o; };
    this.osc = [mk('sawtooth', 0.32), mk('square', 0.22 * (0.5 + this.e.rough)), mk('sawtooth', 0.14), mk('triangle', spatial ? 0 : 0.1)];
    // Roughness: a slow random wobble on the pitch, like uneven firing.
    this.lfo = ctx.createOscillator(); this.lfoG = ctx.createGain();
    this.lfo.frequency.value = 9; this.lfoG.gain.value = this.e.rough * 14;
    this.lfo.connect(this.lfoG);
    for (const o of this.osc) this.lfoG.connect(o.detune);
    this.lfo.start();

    if (spatial) return;
    const noise = noiseBuffer();
    const loop = (filterType, f, q) => {
      const n = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
      n.buffer = noise; n.loop = true; fl.type = filterType; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0;
      n.connect(fl).connect(g).connect(out); n.start(Math.random());
      return { fl, g };
    };
    this.intake = loop('bandpass', 600, 1.2);
    this.squeal = loop('bandpass', 1100, 8);
    this.wind = loop('lowpass', 500, 0.5);
    this.whoosh = loop('bandpass', 2500, 0.8);
    // Turbo whistle.
    this.turbo = ctx.createOscillator(); this.turboG = ctx.createGain();
    this.turbo.type = 'sine'; this.turboG.gain.value = 0;
    this.turbo.connect(this.turboG).connect(out); this.turbo.start();
  }

  /**
   * speedRatio: speed / top speed. rpm01: real engine speed for sim cars (else a gearbox
   * is simulated from road speed). x: { slip 0..1, speed m/s, braking } for tyres and wind.
   */
  update(speedRatio, throttle, nitro, rpm01 = null, x = {}) {
    if (!this.ok) return;
    const e = this.e, t = ctx.currentTime, dt = 1 / 60;
    const r = Math.max(0, Math.min(1.3, speedRatio));
    let rpm;
    if (rpm01 != null) rpm = e.idle + (e.red - e.idle) * Math.min(1.04, rpm01);
    else {
      // Gearbox: shift up near the redline under power, down when the revs sag.
      // Follow the car's own gearbox when it reports one, so sound and pull shift together.
      const gears = x.gears ?? e.gears, band = 1 / gears;
      if (x.gear) {
        if (x.gear > this.gear && throttle > 0.2) { this.shift = 0.14; this.pop(t, 0.6); }
        else if (x.gear < this.gear) this.shift = 0.1;
        this.gear = x.gear;
      } else {
        const ideal = Math.min(gears, Math.max(1, Math.ceil((r + 0.001) / band)));
        if (ideal !== this.gear && this.shift <= 0) {
          if (ideal > this.gear && throttle > 0.2) { this.gear++; this.shift = 0.14; this.pop(t, 0.6); }
          else if (ideal < this.gear) { this.gear--; this.shift = 0.1; }
        }
      }
      const within = Math.max(0, Math.min(1.05, (r - (this.gear - 1) * band) / band));
      const target = e.idle + (e.red - e.idle) * (0.32 + within * 0.68) * (r < 0.02 ? 0 : 1) + throttle * (r < 0.05 ? e.red * 0.25 : 0);
      rpm = Math.max(e.idle, Math.min(e.red * 1.02, target));
    }
    this.shift = Math.max(0, this.shift - dt);
    this.rpm += (rpm - this.rpm) * (this.shift > 0 ? 0.35 : 0.18);
    // Rev limiter: a fast stutter when pinned at the redline.
    const limiting = this.rpm > e.red * 0.985 && throttle > 0.5;
    this.limiter = limiting ? (this.limiter + 1) % 6 : 0;
    const fire = (this.rpm / 60) * (e.cyl / 2) * 0.5;
    // Nitrous: the note hardens and lifts a little while it's flowing.
    this.nos = (this.nos ?? 0) + ((nitro ? 1 : 0) - (this.nos ?? 0)) * 0.15;
    const f = fire * e.tone * (1 + this.nos * 0.05);
    const glide = this.spatial ? 0.05 : 0.025;
    this.osc[0].frequency.setTargetAtTime(f, t, glide);
    this.osc[1].frequency.setTargetAtTime(f * 0.5, t, glide);
    this.osc[2].frequency.setTargetAtTime(f * 2, t, glide);
    this.osc[3].frequency.setTargetAtTime(f * 3, t, glide);
    this.lfo.frequency.setTargetAtTime(Math.max(4, this.rpm / 600), t, 0.1);
    // Load: open throttle brightens and fattens the note; lift-off goes hollow.
    const load = this.shift > 0 ? 0.05 : throttle;
    this.lp.frequency.setTargetAtTime(350 + load * 2600 + (this.rpm / e.red) * 1800 + (nitro ? 800 : 0), t, 0.04);
    const cut = this.shift > 0.06 || this.limiter >= 4 ? 0.25 : 1;
    const vol = (this.spatial ? 0.16 : 0.13) * (0.45 + 0.55 * load) * (0.7 + 0.3 * this.rpm / e.red) * cut;
    this.out.gain.setTargetAtTime(vol, t, 0.03);

    if (this.spatial) return;
    // NOS solenoid: a sharp hiss as the nitrous hits, and a purge puff when it stops.
    if (nitro && !this.prevNos) this.hiss(t, 0.11, 0.45, 3800);
    if (!nitro && this.prevNos) this.hiss(t, 0.05, 0.3, 2400);
    this.prevNos = nitro;
    // Overrun: lifting off at high revs crackles and pops through the exhaust.
    if (throttle < 0.1 && this.prevThr > 0.6 && this.rpm > e.red * 0.55) { this.pop(t, 1); if (e.turbo) this.blowOff(t); }
    if (throttle < 0.1 && this.rpm > e.red * 0.5 && Math.random() < 0.06) this.pop(t, 0.45);
    this.prevThr = throttle;
    this.intake.fl.frequency.setTargetAtTime(fire * 3.2, t, 0.05);
    this.intake.g.gain.setTargetAtTime(0.05 * throttle * (this.rpm / e.red), t, 0.05);
    // Turbo spools with load and revs.
    this.boost += ((throttle > 0.5 ? this.rpm / e.red : 0) - this.boost) * (throttle > 0.5 ? 0.04 : 0.2);
    this.turbo.frequency.setTargetAtTime(1800 + this.boost * 4200, t, 0.05);
    this.turboG.gain.setTargetAtTime(e.turbo * this.boost * 0.012, t, 0.05);
    const v = x.speed ?? r * 60, slip = Math.min(1, x.slip ?? 0);
    this.squeal.fl.frequency.setTargetAtTime(900 + slip * 500 + Math.sin(t * 13) * 60, t, 0.03);
    this.squeal.g.gain.setTargetAtTime(slip > 0.15 && v > 6 ? 0.07 * slip : 0, t, 0.05);
    this.wind.fl.frequency.setTargetAtTime(300 + v * 12, t, 0.2);
    this.wind.g.gain.setTargetAtTime(Math.min(0.08, (v / 80) ** 2 * 0.08), t, 0.2);
    this.whoosh.g.gain.setTargetAtTime(nitro ? 0.05 : 0, t, 0.08);
  }

  /** Places a rival's engine in the world. */
  place(x, y, z) {
    if (!this.panner) return;
    const t = ctx.currentTime;
    this.panner.positionX.setTargetAtTime(x, t, 0.05);
    this.panner.positionY.setTargetAtTime(y, t, 0.05);
    this.panner.positionZ.setTargetAtTime(z, t, 0.05);
  }

  /** Exhaust crack: a short, low, distorted noise burst. */
  pop(t, vol) {
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = noiseBuffer();
    f.type = 'lowpass'; f.frequency.value = 900 + Math.random() * 1200;
    g.gain.setValueAtTime(0.18 * vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05 + Math.random() * 0.05);
    n.connect(f).connect(g).connect(master);
    n.start(t, Math.random() * 1.5); n.stop(t + 0.12);
  }

  hiss(t, vol, dur, freq) {
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = noiseBuffer();
    f.type = 'highpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    n.connect(f).connect(g).connect(master);
    n.start(t, Math.random()); n.stop(t + dur + 0.05);
  }

  blowOff(t) {
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = noiseBuffer();
    f.type = 'bandpass'; f.frequency.setValueAtTime(2600, t); f.frequency.exponentialRampToValueAtTime(900, t + 0.35); f.Q.value = 1.5;
    g.gain.setValueAtTime(0.08 * this.e.turbo, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    n.connect(f).connect(g).connect(master);
    n.start(t, Math.random()); n.stop(t + 0.45);
  }

  stop() {
    if (!this.ok) return;
    const t = ctx.currentTime;
    this.out.gain.setTargetAtTime(0, t, 0.05);
    for (const o of [...this.osc, this.lfo, this.turbo].filter(Boolean)) o.stop(t + 0.3);
    this.ok = false;
  }
}

/** Collision thump and crunch, scaled by impact speed. */
export function impact(v, x = null) {
  if (!ctx) return;
  const t = ctx.currentTime, vol = Math.min(1, v / 25);
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(35, t + 0.25);
  g.gain.setValueAtTime(0.3 * vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
  o.connect(g).connect(master); o.start(t); o.stop(t + 0.32);
  const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g2 = ctx.createGain();
  n.buffer = noiseBuffer(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.7;
  g2.gain.setValueAtTime(0.2 * vol, t); g2.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
  n.connect(f).connect(g2).connect(master); n.start(t, Math.random()); n.stop(t + 0.2);
  void x;
}
