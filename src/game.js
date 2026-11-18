// Play state for one level: current cells, move history, undo / restart.
import { parseBoard, canShift, shiftCells, invertMove, findPath } from './board.js';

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
