// The meeting show after a clear: where the dinos walk and stop, and when each
// step happens. Pure functions only (no DOM), tested by scripts/check.js.
import { findPath } from './board.js';
import { MEET } from './layout.js';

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

// Timeline of the show in ms from the clear. `reduced` (prefers-reduced-motion)
// keeps only the path lighting. Returns { light: [ms per cell], walkStart,
// walkSteps, meet, jump, heart, panel }; times that are skipped are null.
export function meetSchedule(len, reduced = false) {
  const light = [];
  for (let i = 0; i < len; i++) light.push(i * MEET.pathStepMs);
  const lit = len * MEET.pathStepMs;
  if (reduced) {
    return { light, walkStart: null, walkSteps: 0, meet: null, jump: null, heart: null, panel: lit + MEET.reducedPanelDelayMs };
  }
  const stops = meetStops(len);
  const walkSteps = Math.max(stops.a, len - 1 - stops.b);
  const walkStart = lit + MEET.pauseAfterPathMs;
  const meet = walkStart + walkSteps * MEET.walkStepMs + MEET.pauseAfterWalkMs;
  const heart = meet + Math.round(MEET.jumpMs / 2);
  const panel = meet + MEET.jumpMs + MEET.heartMs;
  return { light, walkStart, walkSteps, meet, jump: meet, heart, panel };
}
