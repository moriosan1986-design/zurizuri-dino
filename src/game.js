// Play state for one level: current cells, move history, undo / restart.
import {
  parseBoard, canShift, shiftCells, invertMove, findPath, isConnected, islandOf, cellAfter,
} from './board.js';
import { LAYOUT } from './layout.js';

// Land that joined a dino's island with `move` ("pop" cells). `before` is the
// board before the move; the land cells are followed through the move (a cell
// on the moved line is the same piece of land one step on), so a piece that
// was already in A's or B's island before does not count, wherever it went.
// Returns [{ r, c }] (positions after the move), nearest to a dino first
// (steps over land in the new island, then row, then column).
export function joinedCells(before, n, move, a, b) {
  const after = shiftCells(before, n, move);
  const was = new Set();
  for (const dino of [a, b]) for (const i of islandOf(before, n, dino).keys()) was.add(i);
  const near = new Map(); // index after -> steps from the nearer dino
  for (const dino of [a, b]) {
    for (const [i, d] of islandOf(after, n, dino)) {
      if (!near.has(i) || d < near.get(i)) near.set(i, d);
    }
  }
  const out = [];
  for (let i = 0; i < n * n; i++) {
    if (!before[i]) continue;
    const j = cellAfter(i, n, move);
    if (was.has(i) || !near.has(j)) continue;
    out.push({ r: Math.floor(j / n), c: j % n, d: near.get(j) });
  }
  out.sort((p, q) => p.d - q.d || p.r - q.r || p.c - q.c);
  return out.map(({ r, c }) => ({ r, c }));
}

// Restart winds the moves back one by one: gap between two of them and the
// total time. Many moves step faster so the total stays within rewindMaxMs.
export function rewindTiming(count) {
  if (count <= 0) return { stepMs: 0, totalMs: 0 };
  const stepMs = Math.min(LAYOUT.rewindStepMs, Math.floor(LAYOUT.rewindMaxMs / count));
  return { stepMs, totalMs: stepMs * count };
}

export class Game {
  constructor(boardText) {
    this.puzzle = parseBoard(boardText);
    this.n = this.puzzle.n;
    this.cells = this.puzzle.cells.slice();
    this.history = [];
  }

  get moves() {
    return this.history.length;
  }

  // True when `move` is allowed and connects A and B (the decisive move).
  // Worked out before moving, on a copy of the cells.
  wouldClear(move) {
    if (!canShift(this.puzzle, move)) return false;
    if (this.isCleared()) return false;
    return isConnected(shiftCells(this.cells, this.n, move), this.n, this.puzzle.a, this.puzzle.b);
  }

  // Returns true when the shift happened, false when the line is locked.
  shift(move) {
    if (!canShift(this.puzzle, move)) return false;
    this.cells = shiftCells(this.cells, this.n, move);
    this.history.push(move);
    return true;
  }

  // Returns the inverse move that was applied (for animation), or null.
  undo() {
    const last = this.history.pop();
    if (!last) return null;
    const inv = invertMove(last);
    this.cells = shiftCells(this.cells, this.n, inv);
    return inv;
  }

  restart() {
    this.cells = this.puzzle.cells.slice();
    this.history = [];
  }

  path() {
    return findPath(this.cells, this.n, this.puzzle.a, this.puzzle.b);
  }

  isCleared() {
    return this.path() !== null;
  }
}
