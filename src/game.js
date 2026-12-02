import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SpeedShader, SanitizeShader } from './post.js';
import { MenuSession } from './session-menu.js';
import { music } from './music.js';
import { myMusic } from './mymusic.js';
import { onTick } from './ticker.js';
import { save, persist } from './save.js';
import { QUALITY, SIM } from './config.js';

// Physics runs on a fixed step so car handling is identical at any frame rate.
const STEP = 1 / 120;
const MAX_STEPS = 12;

// Graphics quality. 'auto' starts high and steps down while the frame rate stays low.
//   2 high: 1.5x pixels, soft shadows, bloom, realistic cars to 35 m
//   1 medium: 1x pixels, plain shadows, bloom, realistic cars to 22 m
//   0 low: 0.75x pixels, no shadows, no bloom, realistic cars to 10 m


export class Game {
  constructor(container) {
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    r.setSize(innerWidth, innerHeight);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    // AgX: a filmic curve that keeps colour in bright skies and headlights instead of clipping.
    r.toneMapping = THREE.AgXToneMapping;
    r.toneMappingExposure = 1.15;
    container.appendChild(r.domElement);

    // Bloom makes lights, neon and power effects glow. Single-view only (split-screen renders direct).
    const pr = r.getPixelRatio();
    this.composer = new EffectComposer(r, new THREE.WebGLRenderTarget(innerWidth * pr, innerHeight * pr, { type: THREE.HalfFloatType, samples: 4 }));
    this.renderPass = new RenderPass(null, null);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.5, 0.9);
    this.composer.addPass(this.renderPass);

    this.composer.addPass(new ShaderPass(SanitizeShader));
    this.composer.addPass(this.bloom);
    this.post = new ShaderPass(SpeedShader);
    this.composer.addPass(this.post);
    this.composer.addPass(new OutputPass());
    this.bloomOn = true;
    this.quality = save.quality ?? 'auto';
    this.applyQuality(this.quality === 'low' ? 0 : this.quality === 'medium' ? 1 : this.quality === 'high' ? 2 : Game.deviceLevel());
    this.fps = { frames: 0, t: 0, low: 0 };
    addEventListener('resize', () => {
      r.setSize(innerWidth, innerHeight);
      this.composer.setSize(innerWidth, innerHeight);
    });

    this.menu = new MenuSession(r);
    this.session = this.menu;
    this.paused = false;
    this.acc = 0;
    this.last = performance.now();
    this.lastFrameAt = this.last;

    music.muted = save.music === false;
    if (save.radio) music.tune(save.radio);
    myMusic.onChange = name => this.ui?.flashNote(`🎵 Now playing: ${name}`);
    addEventListener('keydown', e => {
      if (e.code === 'KeyM' && !e.repeat && !(e.target instanceof HTMLInputElement)) {
        save.music = music.muted;
        persist();
        music.setMuted(!music.muted);
        this.ui?.flashNote(music.muted ? '🔇 Music off (M)' : '🎵 Music on (M)');
      }
      if (e.code === 'KeyN' && !e.repeat && !(e.target instanceof HTMLInputElement)) {
        const st = music.nextStation();
        save.radio = st.id;
        persist();
        this.ui?.flashNote(`📻 ${st.name} · ${st.genre} (N)`);
      }
      if (e.code === 'KeyP' && !e.repeat && this.session.pausable && !this.session.over && !this.session.cfg?.net && !this.ui.pauseOpen) this.ui.photo();
      if (e.code === 'Escape' && this.session.pausable && !this.session.over) this.ui.togglePause();
    });
    r.setAnimationLoop(() => this.frame());
    // Hidden tab: no animation frames, so keep online races simulating from a worker timer.
    // Also covers windows the browser throttles without reporting them hidden (minimised, covered).
    onTick(() => { if (this.session.net && (document.hidden || performance.now() - this.lastFrameAt > 150)) this.backgroundStep(); });
  }

  setSession(s) {
    if (this.session !== this.menu && !this.session.persistent) this.session.dispose();
    this.session = s;
    this.paused = false;
    this.acc = 0;
  }

  backToMenu() { this.setSession(this.menu); }

  /**
   * Starting quality for Auto, from what the device reports: phones and tablets, low
   * core counts, little memory or a software renderer start lower; Auto then keeps
   * stepping down if the frame rate still drops.
   */
  static deviceLevel() {
    const touch = matchMedia?.('(pointer: coarse)').matches || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
    const cores = navigator.hardwareConcurrency ?? 4, mem = navigator.deviceMemory ?? 8;
    let gpu = '';
    try {
      const gl = document.createElement('canvas').getContext('webgl');
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
    } catch { /* unknown GPU */ }
    if (/SwiftShader|llvmpipe|Software|Microsoft Basic/i.test(gpu)) return 0;
    if (touch || cores <= 2 || mem <= 2) return 0;
    if (cores <= 4 || mem <= 4 || /Intel\(R\) (HD|UHD)|Mali|Adreno|PowerVR/i.test(gpu)) return 1;
    return 2;
  }

  /** Sets a quality level (see QUALITY); safe to call during play. */
  applyQuality(level) {
    const r = this.renderer;
    QUALITY.level = level;
    QUALITY.lodDist = [10, 22, 35][level];
    r.setPixelRatio(Math.min(window.devicePixelRatio, [0.75, 1, 1.5][level]));
    r.setSize(innerWidth, innerHeight);
    this.composer?.setPixelRatio?.(r.getPixelRatio());
    this.composer?.setSize(innerWidth, innerHeight);
    r.shadowMap.enabled = level > 0;
    r.shadowMap.type = level > 1 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    r.shadowMap.needsUpdate = true;
    this.bloomOn = level > 0;
    // MSAA on the post-processing target: 4x on high, 2x on medium (half the bandwidth).
    if (this.composer) for (const rt of [this.composer.renderTarget1, this.composer.renderTarget2]) {
      const n = level > 1 ? 4 : 2;
      if (rt.samples !== n) { rt.samples = n; rt.dispose(); }   // re-created at the new sample count on next use
    }
    // Materials compiled for the old shadow setting need recompiling.
    this.session?.scene?.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
  }

  setQuality(q) {
    this.quality = q;
    save.quality = q;
    persist();
    this.applyQuality(q === 'low' ? 0 : q === 'medium' ? 1 : 2);
  }

  /** Auto mode: if the game runs under ~40 fps for 4 seconds, step quality down. */
  watchFps(dt) {
    if (this.quality !== 'auto' || QUALITY.level === 0 || document.hidden) return;
    const f = this.fps;
    f.frames++; f.t += dt;
    if (f.t < 2) return;
    const fps = f.frames / f.t;
    f.frames = 0; f.t = 0;
    f.low = fps < 40 ? f.low + 1 : 0;
    if (f.low >= 2) { f.low = 0; this.applyQuality(QUALITY.level - 1); this.ui?.flashNote(`⚙️ Graphics lowered to ${['Low', 'Medium'][QUALITY.level]} for smooth play`); }
  }

  frame() {
    const now = performance.now();
    this.lastFrameAt = now;
    const raw = Math.min(0.1, (now - this.last) / 1000);
    this.watchFps(raw);
    // Light smoothing of the frame delta: browser timestamps jitter by a millisecond or two,
    // which otherwise shows up as uneven motion. Big changes (hitches, tab switches) pass through.
    const prev = Number.isFinite(this.dtSmooth) ? this.dtSmooth : raw;
    this.dtSmooth = Math.abs(raw - prev) > 0.02 ? raw : prev + (raw - prev) * 0.25;
    const dt = this.dtSmooth;
    this.last = now;
    const s = this.session;
    if (!this.paused) {
      this.acc += raw;   // physics keeps exact wall-clock time; interpolation hides the jitter
      let n = 0;
      while (this.acc >= STEP && n < MAX_STEPS) { this.snapCars(s); s.update(STEP); this.acc -= STEP; n++; }
      if (n === MAX_STEPS) this.acc = 0;
      SIM.alpha = Math.min(1, this.acc / STEP);
      s.frame(dt);
    }
    if (music.on) music.set(s === this.menu || this.paused || s.over ? 0.3 : 1, s.post?.speed ?? 0);
    this.render(s);
  }

  /** Remembers every car's pose before a physics step, for render interpolation. */
  snapCars(s) {
    for (const c of s.cars ?? s.allCars ?? []) c.snap?.();
    for (const c of s.action?.cops ?? []) c.snap?.();
  }

  backgroundStep() {
    const now = performance.now(), s = this.session;
    const dt = Math.min(0.25, (now - this.last) / 1000);
    this.last = now;
    if (this.paused) return;
    this.acc += dt;
    let n = 0;
    while (this.acc >= STEP && n < 40) { this.snapCars(s); s.update(STEP); this.acc -= STEP; n++; }
    if (n === 40) this.acc = 0;
    s.backgroundFrame?.(dt);
  }

  render(s) {
    const r = this.renderer;
    const w = r.domElement.clientWidth, h = r.domElement.clientHeight;
    if (this.bloomOn && s.views.length === 1) {
      const cam = s.views[0].camera;
      if (Math.abs(cam.aspect - w / h) > 1e-3) { cam.aspect = w / h; cam.updateProjectionMatrix(); }
      r.setScissorTest(false);
      r.setViewport(0, 0, w, h);
      this.renderPass.scene = s.scene;
      this.renderPass.camera = cam;
      this.bloom.strength = s.bloomStrength ?? 0.55;
      const u = this.post.uniforms, p = s.post ?? {};
      u.speed.value += ((p.speed ?? 0) - u.speed.value) * 0.15;
      u.look.value = p.look ?? 0;
      u.rewind.value = p.rewind ? 1 : 0;
      u.vignette.value = p.vignette ?? 0.35;
      u.time.value = performance.now() / 1000;
      this.composer.render();
      return;
    }
    r.setScissorTest(true);
    for (const v of s.views) {
      const x = v.rect[0] * w, y = v.rect[1] * h, vw = v.rect[2] * w, vh = v.rect[3] * h;
      r.setViewport(x, y, vw, vh);
      r.setScissor(x, y, vw, vh);
      const aspect = vw / vh;
      if (Math.abs(v.camera.aspect - aspect) > 1e-3) {
        v.camera.aspect = aspect;
        v.camera.updateProjectionMatrix();
      }
      r.render(s.scene, v.camera);
    }
  }
}
