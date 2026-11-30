import { fmtTime } from './session-race.js';

const LEDS = 15;

/** Lap, sector and live-delta timing for one car, against its own best lap. */
export class LapTimer {
  constructor(N) {
    this.N = N;
    this.trace = new Float32Array(N).fill(NaN);     // elapsed lap time at each track sample, this lap
    this.best = null;                               // trace of the best lap
    this.bestLap = null;
    this.lastLap = null;
    this.split = [null, null];                      // lap time at the 1/3 and 2/3 marks
    this.sectors = [null, null, null];              // this lap's sector times
    this.lastSectors = [null, null, null];
    this.bestSectors = [null, null, null];
    this.colors = ['', '', ''];
    this.lap = null;
    this.lapStart = 0;
    this.lastIdx = -1;
  }

  update(car, time) {
    if (this.lap === null) { this.lap = car.lap; this.lapStart = time; }
    if (car.lap !== this.lap) {
      // Crossed the line: close the lap (only complete, forward laps count).
      if (car.lap === this.lap + 1 && this.lap >= 1) this.closeLap(time - this.lapStart);
      this.lap = car.lap;
      this.lapStart = time;
      this.trace.fill(NaN);
      this.split = [null, null];
      this.sectors = [null, null, null];
    }
    const t = time - this.lapStart, i = car.trackIndex, N = this.N;
    if (this.lap >= 1 && i >= 0) {
      this.trace[i] = t;
      const crossed = at => this.lastIdx < at && i >= at && i - this.lastIdx < 50;
      if (this.split[0] === null && crossed(Math.floor(N / 3))) { this.split[0] = t; this.setSector(0, t); }
      if (this.split[0] !== null && this.split[1] === null && crossed(Math.floor((2 * N) / 3))) { this.split[1] = t; this.setSector(1, t - this.split[0]); }
    }
    this.lastIdx = i;
    this.current = t;
    // Live delta: now minus where the best lap was at this point of the track.
    const ref = this.best ? this.best[i] : NaN;
    this.delta = this.lap >= 1 && ref === ref ? t - ref : null;
  }

  closeLap(lapTime) {
    if (this.split[1] !== null) this.setSector(2, lapTime - this.split[1]);
    this.lastSectors = [...this.sectors];
    if (this.bestLap === null || lapTime < this.bestLap) { this.bestLap = lapTime; this.best = Float32Array.from(this.trace); }
    this.lastLap = lapTime;
  }

  /** Purple: best ever; green: within 0.15 s of it; yellow: slower. */
  setSector(k, time) {
    this.sectors[k] = time;
    const b = this.bestSectors[k];
    this.colors[k] = b === null || time < b ? 'purple' : time < b + 0.15 ? 'green' : 'yellow';
    if (b === null || time < b) this.bestSectors[k] = time;
  }
}

const tempClass = t => (t < 70 ? 'cold' : t < 82 ? 'warm' : t <= 102 ? 'ok' : t <= 112 ? 'hot' : 'over');

/** Telemetry overlay for one player view in Sim Mode. */
export class SimHUD {
  constructor(view) {
    view.classList.add('sim');
    const el = document.createElement('div');
    el.className = 'sim-hud';
    el.innerHTML = `
      <div class="sim-dash">
        <div class="sim-leds">${'<i></i>'.repeat(LEDS)}</div>
        <div class="sim-row"><span class="sim-assist" data-abs>ABS</span><b class="sim-gear">N</b><span class="sim-assist" data-tc>TC</span></div>
        <div class="sim-speed"><b>0</b> KM/H</div>
        <div class="sim-rpm"><i></i></div>
      </div>
      <div class="sim-tyres">${[0, 1, 2, 3].map(i => `<div class="tyre" data-t="${i}"><b>--</b><small></small></div>`).join('')}<div class="sim-tlabel">TYRES °C · WEAR</div></div>
      <div class="sim-g"><i></i></div>
      <div class="sim-timing">
        <div class="sim-delta">+0.000</div>
        <div class="sim-cur">0:00.000</div>
        <div class="sim-sectors"><span>S1 —</span><span>S2 —</span><span>S3 —</span></div>
        <div class="sim-best">BEST —</div>
      </div>`;
    view.appendChild(el);
    this.el = el;
    this.leds = [...el.querySelectorAll('.sim-leds i')];
    this.q = sel => el.querySelector(sel);
    this.cache = {};
  }

  put(key, node, text) { if (this.cache[key] !== text) { this.cache[key] = text; node.textContent = text; } }
  cls(key, node, c) { if (this.cache[key] !== c) { this.cache[key] = c; node.className = c; } }

  update(car, timer) {
    const q = this.q, rpmN = car.engineRatio ?? 0;
    const lit = Math.round(Math.max(0, Math.min(1, (rpmN - 0.55) / 0.43)) * LEDS);
    if (this.cache.lit !== lit) {
      this.cache.lit = lit;
      this.leds.forEach((l, i) => { l.className = i < lit ? (i < 5 ? 'g' : i < 10 ? 'r' : 'b') : ''; });
    }
    this.put('gear', q('.sim-gear'), car.fwdSpeed < -0.5 ? 'R' : String(car.gear));
    this.put('spd', q('.sim-speed b'), String(car.kmh));
    q('.sim-rpm i').style.width = `${Math.min(100, rpmN * 100).toFixed(0)}%`;
    this.cls('abs', q('[data-abs]'), 'sim-assist' + (car.absActive ? ' on' : car.assist.abs ? '' : ' off'));
    this.cls('tc', q('[data-tc]'), 'sim-assist' + (car.tcActive ? ' on' : car.assist.tc ? '' : ' off'));
    car.tyreT.forEach((t, i) => {
      const box = q(`[data-t="${i}"]`);
      this.cls('tc' + i, box, 'tyre ' + tempClass(t));
      this.put('tt' + i, box.firstChild, String(Math.round(t)));
      this.put('tw' + i, box.lastChild, `${Math.round((1 - car.wear[i < 2 ? 0 : 1]) * 100)}%`);
    });
    // G-meter: dot moves with longitudinal (up = braking) and lateral load.
    const gx = Math.max(-1, Math.min(1, -car.ay / (4 * 9.81))), gy = Math.max(-1, Math.min(1, car.ax / (4 * 9.81)));
    q('.sim-g i').style.transform = `translate(${(gx * 34).toFixed(1)}px, ${(gy * 34).toFixed(1)}px)`;

    const d = timer.delta;
    const dn = q('.sim-delta');
    this.put('delta', dn, d == null ? '±0.000' : `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(3)}`);
    this.cls('dcol', dn, 'sim-delta ' + (d == null ? '' : d > 0 ? 'slow' : 'fast'));
    this.put('cur', q('.sim-cur'), fmtTime(timer.current ?? 0));
    const spans = q('.sim-sectors').children;
    for (let k = 0; k < 3; k++) {
      const t = timer.sectors[k] ?? timer.lastSectors[k];
      this.put('s' + k, spans[k], `S${k + 1} ${t == null ? '—' : t.toFixed(3)}`);
      this.cls('sc' + k, spans[k], timer.sectors[k] != null || timer.lastSectors[k] != null ? timer.colors[k] : '');
    }
    this.put('best', q('.sim-best'), `BEST ${fmtTime(timer.bestLap)}${timer.lastLap != null ? '   LAST ' + fmtTime(timer.lastLap) : ''}`);
  }
}
