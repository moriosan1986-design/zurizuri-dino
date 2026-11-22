// The meeting show after a clear: where the dinos walk and stop, and when each
// step happens. Pure functions only (no DOM), tested by scripts/check.js.
import { findPath } from './board.js';
import { LAYOUT, MEET } from './layout.js';

// Shortest land path from A to B, both ends included (breadth-first search;
// ties are broken by the fixed neighbour order up, down, left, right).
export function meetPath(cells, n, a, b) {
  return findPath(cells, n, a, b);
}

// Where the two dinos stop on a path of `len` cells (index 0 = A, len-1 = B).
// Odd length: both stop on the middle cell. Even: on the middle two cells.
export function meetStops(len) {
  if (!Number.isInteger(len) || len < 2) throw new Error(`Bad path length ${len}`);
  if (len % 2 === 1) {
    const m = (len - 1) / 2;
    return { a: m, b: m, shared: true };
  }
  return { a: len / 2 - 1, b: len / 2, shared: false };
}

// Cells each dino passes through, in order, starting where it stands.
export function walkRoutes(path) {
  const stops = meetStops(path.length);
  return {
    a: path.slice(0, stops.a + 1),
    b: path.slice(stops.b).reverse(),
    stops,
  };
}

// Gap between two path cells of the wave. Long paths step faster so that the
// whole wave (last cell start + one lift) stays within MEET.pathMaxMs.
export function pathStepFor(len) {
  if (len < 2) return MEET.pathStepMs;
  return Math.min(MEET.pathStepMs, Math.floor((MEET.pathMaxMs - MEET.pathLiftMs) / (len - 1)));
}

// Timeline of the show in ms from the start of the path show.
// opts: { reduced (prefers-reduced-motion), perfect (minimum moves) }; a plain
// boolean is read as `reduced`. `reduced` keeps only the path lighting (no
// wave, run, sprouts or confetti) but keeps the fanfare. Returns { light: [ms
// per cell], stepMs, pathMs, lift, bloom: [ms per cell] (sprouts come up, from
// both ends toward the middle at the running speed), walkStart, walkSteps,
// meet, jump, heart, panel, confetti, fanfare }; times that are skipped are
// null. A fanfare later than `panel` is played by the caller after the clear
// panel is up.
export function meetSchedule(len, opts = {}) {
  const o = typeof opts === 'boolean' ? { reduced: opts } : opts || {};
  const reduced = !!o.reduced;
  const perfect = !!o.perfect;
  const stepMs = pathStepFor(len);
  const light = [];
  for (let i = 0; i < len; i++) light.push(i * stepMs);
  const pathMs = (len - 1) * stepMs + MEET.pathLiftMs;
  if (reduced) {
    const panel = pathMs + MEET.reducedPanelDelayMs;
    return {
      light, stepMs, pathMs, lift: false, bloom: null,
      walkStart: null, walkSteps: 0, meet: null, jump: null, heart: null, panel,
      confetti: null, fanfare: perfect ? panel + MEET.fanfareDelayMs : null,
    };
  }
  const stops = meetStops(len);
  const walkSteps = Math.max(stops.a, len - 1 - stops.b);
  const walkStart = pathMs + MEET.pauseAfterPathMs;
  const meet = walkStart + walkSteps * MEET.walkStepMs + MEET.pauseAfterWalkMs;
  const heart = meet + Math.round(MEET.jumpMs / 2);
  const panel = meet + MEET.jumpMs + MEET.heartMs;
  const bloom = [];
  for (let i = 0; i < len; i++) bloom.push(walkStart + Math.min(i, len - 1 - i) * MEET.walkStepMs);
  return {
    light, stepMs, pathMs, lift: true, bloom,
    walkStart, walkSteps, meet, jump: meet, heart, panel,
    confetti: perfect ? meet : null,
    fanfare: perfect ? meet + MEET.fanfareDelayMs : null,
  };
}

// The decisive move (the one that clears): ms from the start of the slide.
// { slideMs, snap (sound), bump (board nudge, null with reduced motion),
//   show (the path show starts) }.
export function decisiveSchedule(reduced = false) {
  return {
    slideMs: LAYOUT.decisiveMs,
    snap: LAYOUT.decisiveMs,
    bump: reduced ? null : LAYOUT.decisiveMs,
    show: LAYOUT.decisiveMs + LAYOUT.decisivePauseMs,
  };
}
