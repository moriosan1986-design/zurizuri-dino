// The drifting-continents globe on the level select (and, small, on the ending).
// Four stages: Pangaea (Triassic) -> splitting (Jurassic) -> Atlantic opening
// (Cretaceous) -> today. Clearing a whole era moves the globe one stage on.
// Each stage is a round globe picture (assets/globe/globe-<stage>.webp,
// 512x512, transparent around the globe).
import { ERAS } from './eras.js';

export const STAGE_COUNT = 4;

// Timing of the turn when a new stage is reached.
export const DRIFT = {
  ms: 1200, // the globe turns for 1.2 s (slow start, slow stop)
  delayMs: 450, // the old globe is shown first for a moment
  turnDeg: 180, // 90 deg to edge-on (picture swapped there), 90 deg back to the front
};

export const STAGES = [
  { stage: 1, key: 'mapStage1' }, // Pangaea: one big land
  { stage: 2, key: 'mapStage2' }, // north and south come apart
  { stage: 3, key: 'mapStage3' }, // the Atlantic opens (still narrow)
  { stage: 4, key: 'mapStage4' }, // today
];

// Path of a stage's globe picture, relative to index.html.
export function globeUrl(stage) {
  return `assets/globe/globe-${stage}.webp`;
}

// The stage from the clear record: 1 + the eras fully cleared in order
// (Triassic, then Jurassic, then Cretaceous).
export function driftStage(cleared, eras = ERAS) {
  let stage = 1;
  for (const era of eras) {
    for (let i = era.first; i <= era.last; i++) if (!cleared || !cleared[i]) return stage;
    stage++;
  }
  return Math.min(stage, STAGE_COUNT);
}

// Slow start, slow stop.
export function easeInOut(k) {
  const x = Math.min(1, Math.max(0, k));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

// Part way through the turn (k = 0..1): which picture shows and its turn
// around the Y axis. The first half turns the old globe 0 -> 90 deg (edge-on);
// the second half shows the new one from -90 deg back to 0.
export function turnAt(k) {
  const a = easeInOut(k) * DRIFT.turnDeg;
  const half = DRIFT.turnDeg / 2;
  return a < half ? { next: false, deg: a } : { next: true, deg: a - DRIFT.turnDeg };
}

// ---------- drawing ----------
function defaultClock() {
  const g = typeof globalThis !== 'undefined' ? globalThis : {};
  const raf = g.requestAnimationFrame ? g.requestAnimationFrame.bind(g) : (fn) => setTimeout(() => fn(), 16);
  const caf = g.cancelAnimationFrame ? g.cancelAnimationFrame.bind(g) : clearTimeout;
  const now = g.performance && g.performance.now ? () => g.performance.now() : () => Date.now();
  return {
    now,
    frame: raf,
    cancelFrame: caf,
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (id) => clearTimeout(id),
  };
}

const fmtDeg = (d) => `${Math.round(d * 10) / 10}deg`;

// The globe element. opts:
//   stage: the stage to end on; from: the stage shown first (turns to `stage`
//   on start(); null = no turn); t(key): text; reduced: no motion (switch);
//   small: the little ending version; onDrift(): called when the turn begins;
//   clock: timers (for the checks).
export class DriftMap {
  constructor(doc, opts) {
    this.doc = doc;
    this.stage = opts.stage;
    this.from = opts.from && opts.from !== opts.stage ? opts.from : null;
    this.t = opts.t || ((k) => k);
    this.reduced = !!opts.reduced;
    this.onDrift = opts.onDrift || null;
    this.clock = opts.clock || defaultClock();
    this.timer = null;
    this.frameId = null;
    this.moving = false;
    this.shown = this.from || this.stage;

    const el = doc.createElement('div');
    el.className = `drift-map${opts.small ? ' small' : ''}`;
    el.setAttribute('role', 'img');
    const globe = doc.createElement('div');
    globe.className = 'globe';
    globe.setAttribute('aria-hidden', 'true');
    const img = doc.createElement('img');
    img.className = 'globe-img';
    img.alt = '';
    img.draggable = false;
    img.decoding = 'async';
    globe.appendChild(img);
    const caption = doc.createElement('p');
    caption.className = 'map-caption';
    el.appendChild(globe);
    el.appendChild(caption);
    this.el = el;
    this.img = img;
    this.caption = caption;
    // Load the new picture early so it is ready at the edge-on moment.
    this.preload = null;
    if (this.from) {
      this.preload = doc.createElement('img');
      this.preload.src = globeUrl(this.stage);
    }
    this.showPicture(this.shown);
    this.setTurn(0);
    this.setCaption(this.shown);
  }

  showPicture(stage) {
    // (img.src reads back as a full URL in a browser, so compare the stage.)
    if (this.picture === stage) return;
    this.img.src = globeUrl(stage);
    this.picture = stage;
  }

  setTurn(deg) {
    this.turn = deg;
    this.el.style.setProperty('--globe-turn', fmtDeg(deg));
  }

  setCaption(stage) {
    const st = STAGES.find((s) => s.stage === stage);
    const text = this.t(st.key);
    this.caption.textContent = text;
    this.el.setAttribute('aria-label', text);
    this.el.dataset.stage = String(stage);
  }

  // Begin: turn from `from` to `stage` (once). True if a turn was started.
  start() {
    if (!this.from || this.shown === this.stage) return false;
    if (this.reduced) {
      this.finish();
      if (this.onDrift) this.onDrift();
      return true;
    }
    this.timer = this.clock.setTimeout(() => {
      this.timer = null;
      this.moving = true;
      this.el.classList.add('drifting');
      if (this.onDrift) this.onDrift();
      const t0 = this.clock.now();
      const step = () => {
        this.frameId = null;
        const k = (this.clock.now() - t0) / DRIFT.ms;
        if (k >= 1) { this.finish(); return; }
        const at = turnAt(k);
        this.showPicture(at.next ? this.stage : this.from);
        this.setTurn(at.deg);
        this.frameId = this.clock.frame(step);
      };
      this.frameId = this.clock.frame(step);
    }, DRIFT.delayMs);
    return true;
  }

  finish() {
    this.moving = false;
    this.shown = this.stage;
    this.showPicture(this.stage);
    this.setTurn(0);
    this.setCaption(this.stage);
    this.el.classList.remove('drifting');
    this.el.classList.add('arrived');
  }

  // Leaving the screen: no timers left behind.
  stop() {
    if (this.timer !== null) this.clock.clearTimeout(this.timer);
    if (this.frameId !== null) this.clock.cancelFrame(this.frameId);
    this.timer = null;
    this.frameId = null;
    this.moving = false;
  }

  pending() {
    return (this.timer !== null ? 1 : 0) + (this.frameId !== null ? 1 : 0);
  }
}
