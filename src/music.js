import { audio } from './audio.js';
import { myMusic } from './mymusic.js';

// In-game radio. Five original stations, all synthesized live with WebAudio, so the
// game ships no audio files and no licensed music. Each station has its own tempo,
// key, drum kit and instruments; songs move through intro, build and drop sections,
// and lead melodies are generated per phrase so they repeat (catchy) and evolve.
//   N switches station, M mutes. Races can pick a station to suit the scenario.

const hz = m => 440 * Math.pow(2, (m - 69) / 12);

// A tiny seeded random so each phrase's melody is stable while it repeats.
const seeded = seed => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

export const STATIONS = [
  { id: 'phonk', name: 'VICE PHONK 101.9', genre: 'Drift phonk', bpm: 128 },
  { id: 'dnb', name: 'BASS RUSH FM', genre: 'Drum & bass', bpm: 174 },
  { id: 'trap', name: 'LOW CITY RADIO', genre: 'Trap & hip-hop', bpm: 140 },
  { id: 'house', name: 'SUNSET HOUSE 88.3', genre: 'Tropical house', bpm: 122 },
  { id: 'synth', name: 'NIGHTDRIVE FM', genre: 'Synthwave', bpm: 108 },
  { id: 'mine', name: 'MY MUSIC', genre: 'Your own songs', bpm: 120 },
];

// Chord progressions as [root MIDI note, chord intervals] per bar (4 bars).
const PROG = {
  phonk: [[37, [0, 3, 7]], [37, [0, 3, 7]], [34, [0, 4, 7]], [36, [0, 4, 7]]],          // C#m C#m A# C
  dnb: [[38, [0, 3, 7, 10]], [34, [0, 4, 7, 11]], [41, [0, 4, 7, 11]], [36, [0, 4, 7]]], // Dm7 Bbmaj7 Fmaj7 C
  trap: [[40, [0, 3, 7]], [36, [0, 4, 7]], [43, [0, 4, 7]], [38, [0, 4, 7]]],            // Em C G D
  house: [[45, [0, 3, 7, 10]], [41, [0, 4, 7, 11]], [48, [0, 4, 7]], [43, [0, 4, 7]]],   // Am7 Fmaj7 C G
  synth: [[45, [0, 3, 7]], [41, [0, 4, 7]], [48, [0, 4, 7]], [43, [0, 4, 7]]],           // Am F C G
};
const MINOR_PENTA = [0, 3, 5, 7, 10, 12, 15];

export class Music {
  constructor() {
    this.on = false;
    this.intensity = 0.3;
    this.speed = 0;
    this.step = 0;
    this.next = 0;
    this.muted = false;
    this.station = 4;
    this.pending = null;
  }

  get current() { return STATIONS[this.station]; }

  start() {
    const { ctx, master } = audio();
    if (!ctx || this.on) return;
    this.ctx = ctx;
    this.on = true;
    // Mix bus: tone filter > glue compressor > volume; a reverb and an echo send.
    this.out = ctx.createGain();
    this.out.gain.value = this.muted ? 0 : 0.6;
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -16; this.comp.ratio.value = 4; this.comp.attack.value = 0.005; this.comp.release.value = 0.18;
    this.tone = ctx.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.frequency.value = 4000;
    this.tone.connect(this.comp).connect(this.out).connect(master);
    this.verb = ctx.createConvolver();
    this.verb.buffer = this.impulse(2.2);
    const verbOut = ctx.createGain();
    verbOut.gain.value = 0.3;
    this.verb.connect(verbOut).connect(this.tone);
    this.delay = ctx.createDelay(1);
    const fb = ctx.createGain();
    fb.gain.value = 0.32;
    this.delay.connect(fb).connect(this.delay);
    this.delay.connect(this.tone);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.drive = ctx.createWaveShaper();
    this.drive.curve = this.curve(3.5);
    this.applyTempo();
    this.next = ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 25);
    if (this.current.id === 'mine') myMusic.play(this.out);
  }

  impulse(sec) {
    const c = this.ctx, len = c.sampleRate * sec, b = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    return b;
  }

  curve(k) {
    const n = 1024, c = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = (i / n) * 2 - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); }
    return c;
  }

  applyTempo() {
    this.spb = 60 / this.current.bpm / 4;   // seconds per 16th
    this.delay.delayTime.value = this.spb * 3;
  }

  setMuted(m) {
    this.muted = m;
    if (this.out) this.out.gain.setTargetAtTime(m ? 0 : 0.6, this.ctx.currentTime, 0.1);
  }

  /** Changes station at the next bar (index or id); returns the station. */
  tune(which) {
    const i = typeof which === 'number' ? ((which % STATIONS.length) + STATIONS.length) % STATIONS.length : STATIONS.findIndex(s => s.id === which);
    if (i < 0) return this.current;
    this.pending = i;
    if (!this.on) { this.station = i; this.pending = null; }
    return STATIONS[i];
  }

  /** Next station, skipping MY MUSIC until the player has added songs. */
  nextStation() {
    let i = (this.pending ?? this.station) + 1;
    if (STATIONS[i % STATIONS.length].id === 'mine' && !myMusic.tracks.length) i++;
    return this.tune(i);
  }

  set(intensity, speed = 0) {
    this.intensity += (intensity - this.intensity) * 0.05;
    this.speed = speed;
    if (this.tone) this.tone.frequency.setTargetAtTime(1800 + this.intensity * 5000 + speed * 4000, this.ctx.currentTime, 0.25);
  }

  schedule() {
    // After a stall or a throttled background tab, skip missed notes instead of firing them all at once.
    if (this.next < this.ctx.currentTime) this.next = this.ctx.currentTime + 0.02;
    while (this.next < this.ctx.currentTime + 0.12) {
      if (this.step % 16 === 0 && this.pending != null) {
        // New station: start its song from the top with a radio-dial blip.
        this.station = this.pending;
        this.pending = null;
        this.step = 0;
        this.applyTempo();
        this.blip(this.next);
        if (this.current.id === 'mine') myMusic.play(this.out); else myMusic.stop();
      }
      this.play(this.step, this.next);
      this.next += this.spb;
      this.step++;
    }
  }

  play(step, t) {
    const id = this.current.id, bar = Math.floor(step / 16), s = step % 16;
    if (id === 'mine') return;   // the player's own songs are playing
    // Song form in 8-bar phrases: intro (thin), build, drop, drop, breakdown, drop...
    const phrase = Math.floor(bar / 8);
    const section = phrase === 0 ? 'intro' : phrase % 4 === 3 ? 'break' : phrase === 1 ? 'build' : 'drop';
    const I = this.intensity, full = I > 0.55;
    const [root, chord] = PROG[id][bar % 4];
    const lastBar = bar % 8 === 7;
    this[id](s, t, { bar, root, chord, section, full, I, phrase, lastBar });
  }

  // ---------- Stations ----------

  phonk(s, t, k) {
    const drums = k.section !== 'intro' && k.section !== 'break';
    // Memphis-style cowbell melody, pitched, the signature of drift phonk.
    const mel = this.motif(k, 7, [0, 3, 7, 10, 12, 15], 0.55);
    if (mel != null && k.full) this.cowbell(t, hz(k.root + 36 + mel), 0.11);
    if (s === 0) this.pad(k.root + 24, k.chord, t, 16, 0.018, 'sawtooth', 1200);
    if (drums && k.full) {
      if (s === 0 || s === 10 || (s === 7 && k.bar % 2)) this.kick(t, 0.6, 50, 0.45);
      if (s === 4 || s === 12) { this.snare(t, 0.22); this.clap(t, 0.12); }
      this.hat(t, s % 2 ? 0.025 : 0.045, s === 14 ? 0.12 : 0.03);
      if (k.lastBar && s >= 12) this.hat(t + this.spb / 2, 0.03, 0.03);
      // Distorted 808 with slides between notes.
      if (s === 0 || s === 10) this.sub808(t, hz(k.root), this.spb * (s === 0 ? 9 : 5), s === 10 ? hz(k.root + 12) : null, 0.42, true);
    } else if (s === 0) this.sub808(t, hz(k.root), this.spb * 14, null, 0.25, true);
  }

  dnb(s, t, k) {
    const drums = k.section !== 'intro' && k.section !== 'break' && k.full;
    // Two-step break: kick on 1 and the "and" of 3, snare on 2 and 4, ghost notes.
    if (drums) {
      if (s === 0 || s === 10) this.kick(t, 0.55, 55, 0.25);
      if (s === 4 || s === 12) this.snare(t, 0.3, 0.12);
      if (s === 7 || s === 15) this.snare(t, 0.06, 0.05);
      this.hat(t, s % 2 ? 0.02 : 0.05, 0.025);
      if (s === 14) this.hat(t, 0.04, 0.2);
    } else if (s % 4 === 0) this.hat(t, 0.03, 0.025);
    // Reese bass: two detuned saws, moving every half bar.
    if (s === 0 || s === 8) this.reese(t, hz(k.root - 12 + (s === 8 && k.bar % 2 ? 7 : 0)), this.spb * 7.5, k.full ? 0.16 : 0.08);
    if (s === 0) this.pad(k.root + 24, k.chord, t, 16, 0.02, 'triangle', 2400, true);
    const mel = this.motif(k, 3, MINOR_PENTA, 0.35);
    if (mel != null && k.section === 'drop') this.lead(t, hz(k.root + 36 + mel), this.spb * 1.5, 0.035, 'square');
  }

  trap(s, t, k) {
    const drums = k.section !== 'intro' && k.full;
    // Half-time: clap on beat 3, rolling hi-hats with 32nd-note triplet rolls.
    if (drums) {
      const kicks = k.bar % 2 ? [0, 7, 11] : [0, 3, 10];
      if (kicks.includes(s)) { this.kick(t, 0.5, 48, 0.3); this.sub808(t, hz(k.root - 12 + (s === 11 ? 3 : 0)), this.spb * 3.5, null, 0.4, false); }
      if (s === 8) { this.clap(t, 0.22); this.snare(t, 0.12); }
      const roll = (k.bar % 4 === 3 && s >= 12) || (s === 6 && k.bar % 2);
      if (roll) for (let r = 0; r < 3; r++) this.hat(t + (this.spb / 3) * r, 0.03, 0.02);
      else this.hat(t, s % 2 ? 0.025 : 0.04, 0.025);
    }
    // Dark bell-piano motif.
    const mel = this.motif(k, 11, [0, 3, 7, 12, 15], 0.4);
    if (mel != null) this.lead(t, hz(k.root + 36 + mel), this.spb * 3, 0.05, 'sine', true);
    if (s === 0) this.pad(k.root + 24, k.chord, t, 16, 0.016, 'triangle', 1400);
  }

  house(s, t, k) {
    const drums = k.section !== 'break' && k.full;
    // Four on the floor, clap on 2 and 4, open hats on the off-beats, shaker 16ths.
    if (drums || (k.section === 'intro' && s % 4 === 0)) if (s % 4 === 0) this.kick(t, 0.5, 52, 0.28);
    if (drums) {
      if (s === 4 || s === 12) this.clap(t, 0.16);
      if (s % 4 === 2) this.hat(t, 0.05, 0.12);
      this.shaker(t, s % 2 ? 0.012 : 0.02);
      // Off-beat bass.
      if (s % 4 === 2) this.lead(t, hz(k.root - 12), this.spb * 1.6, 0.13, 'sawtooth', false, 600);
    }
    // Plucked chord stabs and a marimba-like tropical lead.
    if ([3, 6, 10, 14].includes(s)) for (const iv of k.chord) this.lead(t, hz(k.root + 24 + iv), this.spb * 1.2, 0.022, 'triangle', true, 3500);
    const mel = this.motif(k, 5, [0, 2, 4, 7, 9, 12, 14], 0.45);
    if (mel != null && k.section !== 'intro') this.marimba(t, hz(k.root + 36 + mel), 0.07);
    if (s === 0) this.pad(k.root + 24, k.chord, t, 16, 0.012, 'sine', 2000, true);
  }

  synth(s, t, k) {
    if (s === 0) this.pad(k.root + 12, k.chord, t, 16, 0.026, 'sawtooth', 1200, true);
    if (s % 2 === 0) this.lead(t, hz(k.root - 12 + (s % 4 === 2 ? 12 : 0)), this.spb * 1.8, 0.09 * (0.5 + k.I * 0.5), 'sawtooth', false, 500 + k.I * 700);
    if (k.full && k.section !== 'intro') {
      if (s % 4 === 0) this.kick(t, 0.5, 45, 0.3);
      // Big gated-reverb snare.
      if (s === 4 || s === 12) { this.snare(t, 0.22, 0.2); this.verbHit(t); }
      if (s % 2 === 1) this.hat(t, 0.03, 0.03);
      const arp = [0, k.chord[1], k.chord[2], 12][s % 4] + (s >= 8 ? 12 : 0);
      this.lead(t, hz(k.root + 24 + arp), this.spb * 0.9, 0.03 * k.I, 'square', true, 3000);
    }
    const mel = this.motif(k, 9, MINOR_PENTA, 0.3);
    if (mel != null && k.section === 'drop') this.lead(t, hz(k.root + 36 + mel), this.spb * 3, 0.04, 'sawtooth', true, 2600);
  }

  /**
   * Generated hook: a 2-bar rhythm and note choice seeded by the phrase, played twice
   * (call and answer), so it is memorable within a phrase and new in the next one.
   */
  motif(k, salt, scale, density) {
    const r = seeded(1 + salt * 977 + k.phrase * 131 + this.station * 53);
    const pattern = [];
    for (let i = 0; i < 32; i++) pattern.push(r() < density ? scale[Math.floor(r() * scale.length)] : null);
    const pos = ((k.bar % 2) * 16) + (this.step % 16);
    let note = pattern[pos];
    // The answer (second half of each 4-bar group) lifts the last notes.
    if (note != null && k.bar % 4 >= 2 && pos >= 24) note = scale[Math.min(scale.length - 1, scale.indexOf(note) + 1)];
    return note;
  }

  // ---------- Instruments ----------

  osc(type, f, t) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); return o; }

  env(g, t, vol, attack, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  lead(t, f, dur, vol, type = 'square', echo = false, cutoff = 2600) {
    const c = this.ctx, g = c.createGain(), lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = cutoff;
    this.env(g, t, vol, 0.005, dur);
    for (const det of [-7, 7]) {
      const o = this.osc(type, f, t);
      o.detune.value = det;
      o.connect(lp);
      o.start(t); o.stop(t + dur + 0.05);
    }
    lp.connect(g).connect(this.tone);
    if (echo) { g.connect(this.delay); g.connect(this.verb); }
  }

  pad(root, chord, t, steps, vol, type, cutoff, wide = false) {
    const dur = this.spb * steps, c = this.ctx, g = c.createGain(), lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = cutoff;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + dur * 0.3);
    g.gain.linearRampToValueAtTime(vol * 0.8, t + dur * 0.85);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const iv of chord) for (const det of wide ? [-12, 0, 12] : [-6, 6]) {
      const o = this.osc(type, hz(root + iv), t);
      o.detune.value = det;
      o.connect(lp);
      o.start(t); o.stop(t + dur + 0.05);
    }
    lp.connect(g).connect(this.tone);
    g.connect(this.verb);
  }

  kick(t, vol, end = 45, decay = 0.3) {
    const c = this.ctx, o = this.osc('sine', 160, t), g = c.createGain();
    o.frequency.exponentialRampToValueAtTime(end, t + 0.1);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + decay);
    o.connect(g).connect(this.tone);
    o.start(t); o.stop(t + decay + 0.02);
    // Click for punch.
    this.noiseHit(t, 0.012, 3000, vol * 0.25, 'highpass');
  }

  snare(t, vol, decay = 0.15) {
    this.noiseHit(t, decay, 1500, vol, 'highpass');
    const o = this.osc('triangle', 200, t), g = this.ctx.createGain();
    o.frequency.exponentialRampToValueAtTime(140, t + 0.05);
    this.env(g, t, vol * 0.6, 0.001, 0.08);
    o.connect(g).connect(this.tone);
    o.start(t); o.stop(t + 0.1);
  }

  clap(t, vol) {
    for (let i = 0; i < 3; i++) this.noiseHit(t + i * 0.011, 0.09 + i * 0.03, 1100, vol * (i === 2 ? 1 : 0.6), 'bandpass', true);
  }

  hat(t, vol, decay) { this.noiseHit(t, decay, 8000, vol, 'highpass'); }
  shaker(t, vol) { this.noiseHit(t, 0.04, 6000, vol, 'bandpass'); }

  verbHit(t) {
    // Gated reverb: a loud burst into the reverb, chopped short.
    const c = this.ctx, n = c.createBufferSource(), g = c.createGain();
    n.buffer = this.noise;
    g.gain.setValueAtTime(0.12, t);
    g.gain.setValueAtTime(0.12, t + 0.12);
    g.gain.linearRampToValueAtTime(0, t + 0.14);
    n.connect(g).connect(this.verb);
    n.start(t, Math.random() * 0.5); n.stop(t + 0.16);
  }

  noiseHit(t, dur, freq, vol, type, verb = false) {
    const c = this.ctx, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    n.buffer = this.noise;
    f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    n.connect(f).connect(g).connect(this.tone);
    if (verb) g.connect(this.verb);
    n.start(t, Math.random() * 0.5); n.stop(t + dur + 0.02);
  }

  /** 808 sub with optional pitch slide and saturation. */
  sub808(t, f, dur, slideTo, vol, dirty) {
    const c = this.ctx, o = this.osc('sine', f * 1.5, t), g = c.createGain();
    o.frequency.exponentialRampToValueAtTime(f, t + 0.03);
    if (slideTo) { o.frequency.setValueAtTime(f, t + dur * 0.55); o.frequency.exponentialRampToValueAtTime(slideTo, t + dur * 0.8); }
    g.gain.setValueAtTime(vol, t);
    g.gain.setValueAtTime(vol, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    if (dirty) {
      const d = c.createWaveShaper(), post = c.createGain();
      d.curve = this.drive.curve;
      post.gain.value = 0.6;
      o.connect(g).connect(d).connect(post).connect(this.tone);
    } else o.connect(g).connect(this.tone);
    o.start(t); o.stop(t + dur + 0.05);
  }

  reese(t, f, dur, vol) {
    const c = this.ctx, g = c.createGain(), lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(300, t);
    lp.frequency.linearRampToValueAtTime(900, t + dur * 0.5);
    lp.frequency.linearRampToValueAtTime(350, t + dur);
    this.env(g, t, vol, 0.01, dur);
    for (const det of [-18, 18, 0]) {
      const o = this.osc('sawtooth', f, t);
      o.detune.value = det;
      o.connect(lp);
      o.start(t); o.stop(t + dur + 0.05);
    }
    lp.connect(g).connect(this.tone);
  }

  /** Pitched cowbell: two detuned squares through a band-pass, short decay. */
  cowbell(t, f, vol) {
    const c = this.ctx, bp = c.createBiquadFilter(), g = c.createGain();
    bp.type = 'bandpass'; bp.frequency.value = f * 1.6; bp.Q.value = 2.5;
    this.env(g, t, vol, 0.002, 0.22);
    for (const m of [1, 1.48]) { const o = this.osc('square', f * m, t); o.connect(bp); o.start(t); o.stop(t + 0.25); }
    bp.connect(g).connect(this.tone);
    g.connect(this.delay);
  }

  marimba(t, f, vol) {
    const c = this.ctx, g = c.createGain(), o = this.osc('sine', f, t), o2 = this.osc('sine', f * 4, t), g2 = c.createGain();
    this.env(g, t, vol, 0.002, 0.35);
    this.env(g2, t, vol * 0.3, 0.001, 0.06);
    o.connect(g).connect(this.tone);
    o2.connect(g2).connect(this.tone);
    g.connect(this.verb);
    o.start(t); o.stop(t + 0.4); o2.start(t); o2.stop(t + 0.1);
  }

  /** Short static-and-tone blip when the dial moves. */
  blip(t) {
    this.noiseHit(t, 0.18, 2500, 0.05, 'bandpass');
    const o = this.osc('sine', 1200, t), g = this.ctx.createGain();
    o.frequency.exponentialRampToValueAtTime(500, t + 0.15);
    this.env(g, t, 0.03, 0.005, 0.16);
    o.connect(g).connect(this.tone);
    o.start(t); o.stop(t + 0.2);
  }
}

export const music = new Music();
