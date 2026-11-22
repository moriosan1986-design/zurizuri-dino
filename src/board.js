// Board rules for Dino Drift: parsing, shifting, locking, connectivity.
// Pure functions only (no DOM), so scripts/check.js can test them with node.

// A puzzle is { n, cells, a, b } where cells is a flat array (row-major) of
// 0 (sea) / 1 (land), and a / b are the dino positions { r, c }.
export function parseBoard(text) {
  const rows = text.split('/').map((s) => s.trim()).filter((s) => s.length > 0);
  const n = rows.length;
  const cells = new Array(n * n).fill(0);
  let a = null;
  let b = null;
  rows.forEach((row, r) => {
    if (row.length !== n) throw new Error(`Board is not square: "${text}"`);
    for (let c = 0; c < n; c++) {
      const ch = row[c];
      if (ch === '.') cells[r * n + c] = 0;
      else if (ch === '#') cells[r * n + c] = 1;
      else if (ch === 'A') { cells[r * n + c] = 1; a = { r, c }; }
      else if (ch === 'B') { cells[r * n + c] = 1; b = { r, c }; }
      else throw new Error(`Unknown board symbol "${ch}" in "${text}"`);
    }
  });
  if (!a || !b) throw new Error(`Board needs dinos A and B: "${text}"`);
  return { n, cells, a, b };
}

// Move notation: "r1+" = row 1 to the right, "r1-" = left,
// "c3+" = column 3 down, "c3-" = up. Rows/columns are 0-based.
export function parseMove(text) {
  const m = /^([rc])(\d+)([+-])$/.exec(text.trim());
  if (!m) throw new Error(`Bad move "${text}"`);
  return { type: m[1], index: Number(m[2]), dir: m[3] === '+' ? 1 : -1 };
}

export function formatMove(move) {
  return `${move.type}${move.index}${move.dir > 0 ? '+' : '-'}`;
}

export function parseSolution(text) {
  return text.trim().split(/\s+/).filter(Boolean).map(parseMove);
}

export function invertMove(move) {
  return { type: move.type, index: move.index, dir: -move.dir };
}

export function isLocked(puzzle, type, index) {
  const { a, b } = puzzle;
  if (type === 'r') return index === a.r || index === b.r;
  return index === a.c || index === b.c;
}

export function canShift(puzzle, move) {
  if (move.index < 0 || move.index >= puzzle.n) return false;
  return !isLocked(puzzle, move.type, move.index);
}

// Every legal move for this puzzle (movable lines x both directions).
export function legalMoves(puzzle) {
  const moves = [];
  for (const type of ['r', 'c']) {
    for (let i = 0; i < puzzle.n; i++) {
      if (isLocked(puzzle, type, i)) continue;
      moves.push({ type, index: i, dir: 1 }, { type, index: i, dir: -1 });
    }
  }
  return moves;
}

// Returns a new cells array with one line shifted by one cell (wrapping).
// Does not check locks; callers use canShift first.
export function shiftCells(cells, n, move) {
  const out = cells.slice();
  const { type, index, dir } = move;
  for (let k = 0; k < n; k++) {
    const from = ((k - dir) % n + n) % n;
    if (type === 'r') out[index * n + k] = cells[index * n + from];
    else out[k * n + index] = cells[from * n + index];
  }
  return out;
}

// Where the cell at flat index `i` is after `move` (the same rule as
// shiftCells: cells on the moved line go one step, wrapping; others stay).
export function cellAfter(i, n, move) {
  const r = Math.floor(i / n);
  const c = i % n;
  const { type, index, dir } = move;
  if (type === 'r' && r === index) return r * n + ((c + dir) % n + n) % n;
  if (type === 'c' && c === index) return (((r + dir) % n + n) % n) * n + c;
  return i;
}

// Up / down / left / right neighbours of flat index `cur` (edges do not wrap).
export function neighbours(cur, n) {
  const r = Math.floor(cur / n);
  const c = cur % n;
  const next = [];
  if (r > 0) next.push(cur - n);
  if (r < n - 1) next.push(cur + n);
  if (c > 0) next.push(cur - 1);
  if (c < n - 1) next.push(cur + 1);
  return next;
}

// The island of `from` ({ r, c }): every land cell joined to it up / down /
// left / right. Returns a Map flat index -> steps from `from` (0 for itself),
// in the order the cells were reached; empty when `from` is sea.
export function islandOf(cells, n, from) {
  const start = from.r * n + from.c;
  const dist = new Map();
  if (!cells[start]) return dist;
  dist.set(start, 0);
  const queue = [start];
  for (let qi = 0; qi < queue.length; qi++) {
    const cur = queue[qi];
    for (const nb of neighbours(cur, n)) {
      if (cells[nb] && !dist.has(nb)) {
        dist.set(nb, dist.get(cur) + 1);
        queue.push(nb);
      }
    }
  }
  return dist;
}

// Shortest path of land cells from A to B (4-neighbour). Returns an array of
// { r, c } including both ends, or null if not connected.
export function findPath(cells, n, a, b) {
  const start = a.r * n + a.c;
  const goal = b.r * n + b.c;
  if (!cells[start] || !cells[goal]) return null;
  const prev = new Array(n * n).fill(-1);
  prev[start] = start;
  const queue = [start];
  for (let qi = 0; qi < queue.length; qi++) {
    const cur = queue[qi];
    if (cur === goal) break;
    for (const nb of neighbours(cur, n)) {
      if (cells[nb] && prev[nb] === -1) {
        prev[nb] = cur;
        queue.push(nb);
      }
    }
  }
  if (prev[goal] === -1) return null;
  const path = [];
  for (let cur = goal; ; cur = prev[cur]) {
    path.push({ r: Math.floor(cur / n), c: cur % n });
    if (cur === start) break;
  }
  return path.reverse();
}

export function isConnected(cells, n, a, b) {
  return findPath(cells, n, a, b) !== null;
}
