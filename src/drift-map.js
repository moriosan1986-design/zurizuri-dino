// The drifting-continents map on the level select (and, small, on the ending).
// Four stages: Pangaea (Triassic) -> splitting (Jurassic) -> Atlantic opening
// (Cretaceous) -> today. Clearing a whole era moves the map one stage on.
// The shapes are rough, round blobs a child can read, not a real paleomap.
import { ERAS } from './eras.js';

export const STAGE_COUNT = 4;

// Timing of the "drift" when a new stage is reached.
export const DRIFT = {
  ms: 1500, // the continents move for 1.5 s (slow start, slow stop)
  delayMs: 450, // the old map is shown first for a moment
  viewW: 400,
  viewH: 120,
};

// Today's continents: 8 outline points each in a 400 x 120 box (a squashed
// world map: x = longitude, y = latitude). Drawn as a smooth closed curve
// through the points. Every stage moves / turns / stretches these same
// outlines, so one stage can morph into another.
export const CONTINENTS = [
  { id: 'northAmerica', pts: [[16.7, 11.3], [55.6, 6], [111, 6], [133, 18.8], [111, 37.5], [92, 47], [69, 36], [44, 16.5]] },
  { id: 'southAmerica', pts: [[113, 54], [133, 52.5], [160, 63.8], [155.6, 76.5], [135.6, 88.5], [122, 99.8], [117.8, 82.5], [111, 63.8]] },
  { id: 'eurasia', pts: [[188.9, 31.5], [211, 13.5], [266.7, 6], [355.6, 3.8], [394, 11], [350, 33.8], [311, 51], [255.6, 39]] },
  { id: 'africa', pts: [[181, 45], [194.4, 33.8], [211, 32.3], [236.7, 37.5], [256.7, 51.8], [244.4, 71], [222, 86], [211, 63.8]] },
  { id: 'india', pts: [[275.6, 42], [286.7, 36], [300, 41.3], [295.6, 46.5], [288.9, 54], [284.4, 52.5], [280, 46.5], [277.8, 43.5]] },
  { id: 'antarctica', pts: [[33, 116], [100, 114], [155.6, 108.8], [222, 111], [288.9, 109.5], [355.6, 110], [377.8, 116.3], [200, 120]] },
  { id: 'australia', pts: [[325.6, 76.5], [344.4, 69], [357.8, 68.3], [370, 78.8], [366.7, 87.8], [355.6, 88.5], [339, 84.8], [328, 85.5]] },
];

// Where each continent sits in each stage: center (x, y), turn (deg, clockwise)
// and stretch (sx, sy) of today's outline. Missing values = today's.
const TODAY = 4;
export const STAGES = [
  {
    stage: 1, // Pangaea: one big land
    key: 'mapStage1',
    place: {
      northAmerica: { x: 141, y: 40, s: 0.9 },
      southAmerica: { x: 155, y: 86, s: 1.1 },
      eurasia: { x: 254, y: 41, sx: 0.75, sy: 0.9 },
      africa: { x: 190, y: 66, s: 1.1 },
      india: { x: 237, y: 83, s: 1.5 },
      antarctica: { x: 230, y: 101, sx: 0.32, sy: 2.8 },
      australia: { x: 275, y: 87 },
    },
  },
  {
    stage: 2, // north and south start to come apart
    key: 'mapStage2',
    place: {
      northAmerica: { x: 131, y: 33, s: 0.92, rot: -8 },
      southAmerica: { x: 152, y: 88, s: 1.08 },
      eurasia: { x: 258, y: 34, sx: 0.8, sy: 0.9 },
      africa: { x: 193, y: 68, s: 1.08 },
      india: { x: 241, y: 84, s: 1.4 },
      antarctica: { x: 232, y: 103, sx: 0.4, sy: 2.4 },
      australia: { x: 280, y: 90 },
    },
  },
  {
    stage: 3, // the Atlantic opens, the southern lands go their own ways
    key: 'mapStage3',
    place: {
      northAmerica: { x: 108, y: 27, s: 0.96, rot: -5 },
      southAmerica: { x: 136, y: 82, s: 1.04, rot: -10 },
      eurasia: { x: 270, y: 27, sx: 0.88, sy: 0.92 },
      africa: { x: 206, y: 63, s: 1.04 },
      india: { x: 266, y: 68, s: 1.2 },
      antarctica: { x: 222, y: 109, sx: 0.62, sy: 1.8 },
      australia: { x: 304, y: 94 },
    },
  },
  { stage: TODAY, key: 'mapStage4', place: {} },
];

// Colors: stages 1-3 use the land / sea of the matching era (src/eras.js);
// today is the plain green and blue of the game.
const TODAY_COLORS = { sea: '#3d8fd6', land: '#5cb85c', landEdge: '#3f8f3f' };
export function stageColors(stage) {
  const era = stage < TODAY ? ERAS[stage - 1] : null;
  const c = era ? era.colors : TODAY_COLORS;
  return { sea: c.sea, land: c.land, landEdge: c.landEdge };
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

// ---------- shapes ----------
function centroid(pts) {
  let x = 0;
  let y = 0;
  for (const p of pts) { x += p[0]; y += p[1]; }
  return [x / pts.length, y / pts.length];
}

// Full placement of a continent in a stage (today's values filled in).
export function placement(stage, id) {
  const cont = CONTINENTS.find((c) => c.id === id);
  const [cx, cy] = centroid(cont.pts);
  const st = STAGES.find((s) => s.stage === stage);
  const p = (st && st.place[id]) || {};
  const s = p.s ?? 1;
  return { x: p.x ?? cx, y: p.y ?? cy, rot: p.rot ?? 0, sx: p.sx ?? s, sy: p.sy ?? s };
}

// Today's outline moved to a placement: stretch, turn, then move.
export function placePoints(id, pl) {
  const cont = CONTINENTS.find((c) => c.id === id);
  const [cx, cy] = centroid(cont.pts);
  const a = (pl.rot * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  return cont.pts.map(([px, py]) => {
    const dx = (px - cx) * pl.sx;
    const dy = (py - cy) * pl.sy;
    return [pl.x + dx * cos - dy * sin, pl.y + dx * sin + dy * cos];
  });
}

const lerp = (a, b, k) => a + (b - a) * k;

export function lerpPlacement(a, b, k) {
  return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), rot: lerp(a.rot, b.rot, k), sx: lerp(a.sx, b.sx, k), sy: lerp(a.sy, b.sy, k) };
}

// Every continent's outline points for a stage, or part way from one stage
// to another (k = 0..1).
export function stageShapes(stage, to = stage, k = 0) {
  return CONTINENTS.map((c) => ({
    id: c.id,
    pts: placePoints(c.id, lerpPlacement(placement(stage, c.id), placement(to, c.id), k)),
  }));
}

// A smooth closed curve through the points (Catmull-Rom as cubic Beziers).
export function smoothPath(pts) {
  const n = pts.length;
  const f = (v) => (Math.round(v * 10) / 10).toString();
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  return `${d} Z`;
}

// Points along the drawn curve (for the checks: what touches what).
export function curvePoints(pts, steps = 8) {
  const n = pts.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    for (let s = 0; s < steps; s++) {
      const u = s / steps;
      const v = 1 - u;
      const b = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u];
      out.push([
        b[0] * p1[0] + b[1] * c1[0] + b[2] * c2[0] + b[3] * p2[0],
        b[0] * p1[1] + b[1] * c1[1] + b[2] * c2[1] + b[3] * p2[1],
      ]);
    }
  }
  return out;
}

// Slow start, slow stop.
export function easeInOut(k) {
  const x = Math.min(1, Math.max(0, k));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function hexToRgb(hex) {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

export function mixColor(a, b, k) {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const out = ca.map((v, i) => Math.round(lerp(v, cb[i], k)));
  return `#${out.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

// ---------- drawing ----------
const SVG_NS = 'http://www.w3.org/2000/svg';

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

// The map element. opts:
//   stage: the stage to end on; from: the stage shown first (drifts to `stage`
//   on start(); null = no drift); t(key): text; reduced: no motion (switch);
//   small: the little ending version; onDrift(): called when the drift begins;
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
    const svg = doc.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${DRIFT.viewW} ${DRIFT.viewH}`);
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    svg.setAttribute('aria-hidden', 'true');
    // Edges underneath, land on top: overlapping continents look like one land.
    const edges = doc.createElementNS(SVG_NS, 'g');
    edges.setAttribute('class', 'map-edges');
    const lands = doc.createElementNS(SVG_NS, 'g');
    lands.setAttribute('class', 'map-lands');
    this.edgePaths = [];
    this.landPaths = [];
    for (const c of CONTINENTS) {
      const e = doc.createElementNS(SVG_NS, 'path');
      e.setAttribute('data-id', c.id);
      edges.appendChild(e);
      this.edgePaths.push(e);
      const l = doc.createElementNS(SVG_NS, 'path');
      l.setAttribute('data-id', c.id);
      lands.appendChild(l);
      this.landPaths.push(l);
    }
    svg.appendChild(edges);
    svg.appendChild(lands);
    this.edges = edges;
    this.lands = lands;
    const caption = doc.createElement('p');
    caption.className = 'map-caption';
    el.appendChild(svg);
    el.appendChild(caption);
    this.el = el;
    this.svg = svg;
    this.caption = caption;
    this.draw(this.shown, this.shown, 0);
    this.setCaption(this.shown);
  }

  // Draw part way (k) from stage a to stage b.
  draw(a, b, k) {
    const shapes = stageShapes(a, b, k);
    shapes.forEach((s, i) => {
      const d = smoothPath(s.pts);
      this.edgePaths[i].setAttribute('d', d);
      this.landPaths[i].setAttribute('d', d);
    });
    const ca = stageColors(a);
    const cb = stageColors(b);
    const sea = mixColor(ca.sea, cb.sea, k);
    const land = mixColor(ca.land, cb.land, k);
    const edge = mixColor(ca.landEdge, cb.landEdge, k);
    this.el.style.setProperty('--map-sea', sea);
    this.el.style.setProperty('--map-land', land);
    this.el.style.setProperty('--map-edge', edge);
    this.edges.setAttribute('fill', edge);
    this.edges.setAttribute('stroke', edge);
    this.lands.setAttribute('fill', land);
    this.colors = { sea, land, edge };
  }

  setCaption(stage) {
    const st = STAGES.find((s) => s.stage === stage);
    const text = this.t(st.key);
    this.caption.textContent = text;
    this.el.setAttribute('aria-label', text);
    this.el.dataset.stage = String(stage);
  }

  // Begin: drift from `from` to `stage` (once). True if a drift was started.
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
        this.draw(this.from, this.stage, easeInOut(k));
        this.frameId = this.clock.frame(step);
      };
      this.frameId = this.clock.frame(step);
    }, DRIFT.delayMs);
    return true;
  }

  finish() {
    this.moving = false;
    this.shown = this.stage;
    this.draw(this.stage, this.stage, 0);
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
