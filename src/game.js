// Play state for one level: current cells, move history, undo / restart.
import { parseBoard, canShift, shiftCells, invertMove, findPath, isConnected } from './board.js';
import { LAYOUT } from './layout.js';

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
