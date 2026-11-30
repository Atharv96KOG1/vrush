import { audio } from './audio.js';

// "MY MUSIC" radio station: songs the player adds from their own computer. Files are
// kept in this browser's IndexedDB (never uploaded anywhere) and played shuffled with
// a crossfade, through the same volume and mute as the rest of the game's music.

const DB = 'velocity-rush-music', STORE = 'tracks', FADE = 2.5;

function db() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(STORE, mode), st = t.objectStore(STORE), out = fn(st);
    t.oncomplete = () => resolve(out?.result ?? out);
    t.onerror = () => reject(t.error);
  });
}

export class MyMusic {
  constructor() {
    this.tracks = [];          // { id, name }
    this.playing = false;
    this.current = null;
    this.onChange = null;      // called with the track name when a song starts
    this.ready = this.refresh().catch(() => {});
  }

  async refresh() {
    const all = await tx('readonly', st => st.getAll());
    this.tracks = (all ?? []).map(({ id, name }) => ({ id, name }));
    return this.tracks;
  }

  async add(files) {
    for (const f of files) {
      if (!f.type.startsWith('audio/')) continue;
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const name = f.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').slice(0, 80);
      await tx('readwrite', st => st.put({ id, name, blob: f }));
    }
    return this.refresh();
  }

  async remove(id) {
    await tx('readwrite', st => st.delete(id));
    return this.refresh();
  }

  /** Starts shuffled playback (keeps going song after song) on the given output node. */
  async play(output) {
    if (this.playing || !this.tracks.length) return false;
    this.playing = true;
    this.output = output;
    this.queue = [];
    this.nextSong();
    return true;
  }

  stop() {
    this.playing = false;
    clearTimeout(this.timer);
    if (this.current) this.fadeOut(this.current);
    this.current = null;
  }

  skip() { if (this.playing) { clearTimeout(this.timer); this.nextSong(); } }

  async nextSong() {
    if (!this.playing || !this.tracks.length) return;
    if (!this.queue.length) this.queue = [...this.tracks].sort(() => Math.random() - 0.5);
    const tr = this.queue.shift();
    const rec = await tx('readonly', st => st.get(tr.id));
    if (!rec || !this.playing) return;
    const { ctx } = audio();
    const el = new Audio(URL.createObjectURL(rec.blob));
    el.crossOrigin = 'anonymous';
    const src = ctx.createMediaElementSource(el), g = ctx.createGain();
    g.gain.value = 0;
    src.connect(g).connect(this.output);
    const old = this.current;
    this.current = { el, g, url: el.src };
    try { await el.play(); } catch { this.current = old; return; }
    g.gain.setTargetAtTime(1, ctx.currentTime, FADE / 3);
    if (old) this.fadeOut(old);
    this.onChange?.(tr.name);
    // Crossfade into the next song a few seconds before this one ends.
    el.addEventListener('loadedmetadata', () => {
      const ms = Math.max(5, el.duration - FADE - 0.5) * 1000;
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.nextSong(), ms);
    }, { once: true });
    el.addEventListener('ended', () => { if (this.current?.el === el) this.nextSong(); }, { once: true });
    el.addEventListener('error', () => { if (this.current?.el === el) this.nextSong(); }, { once: true });
  }

  fadeOut({ el, g, url }) {
    const { ctx } = audio();
    g.gain.setTargetAtTime(0, ctx.currentTime, FADE / 4);
    setTimeout(() => { el.pause(); URL.revokeObjectURL(url); }, FADE * 1000 + 200);
  }
}

export const myMusic = new MyMusic();
