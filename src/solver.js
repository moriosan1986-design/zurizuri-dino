// Breadth-first exhaustive search for the fewest shifts that connect A and B.
// Used by scripts/check.js to verify each level's "min", and by the hint button.
import { legalMoves, shiftCells, isConnected } from './board.js';

// The hint looks this many moves ahead at most.
export const HINT_MAX_DEPTH = 10;

// The same search, as a generator that pauses (yields) after every `chunk`
// boards it expands, so the page can keep running between the pieces.
// Its return value is the result of solve().
export function* solveSteps(puzzle, maxDepth = 8, chunk = Infinity) {
  const { n, a, b } = puzzle;
  const moves = legalMoves(puzzle);
  if (isConnected(puzzle.cells, n, a, b)) return { depth: 0, path: [] };
  const seen = new Set([puzzle.cells.join('')]);
  let frontier = [{ cells: puzzle.cells, path: [] }];
  let work = 0;
  for (let depth = 1; depth <= maxDepth; depth++) {
    const next = [];
    for (const node of frontier) {
      for (const mv of moves) {
        const cells = shiftCells(node.cells, n, mv);
        const key = cells.join('');
        if (seen.has(key)) continue;
        seen.add(key);
        const path = node.path.concat([mv]);
        if (isConnected(cells, n, a, b)) return { depth, path };
        next.push({ cells, path });
      }
      if (++work >= chunk) {
        work = 0;
        yield;
      }
    }
    if (next.length === 0) return null;
    frontier = next;
  }
  return null;
}

export function solve(puzzle, maxDepth = 8) {
  const it = solveSteps(puzzle, maxDepth);
  let r = it.next();
  while (!r.done) r = it.next();
  return r.value;
}

// The first move of a shortest answer from `cells` (the current board of
// `puzzle`), or null when the board is already connected or no answer is
// found within `maxDepth` moves.
export function hintFor(puzzle, cells, maxDepth = HINT_MAX_DEPTH) {
  return firstMove(solve({ ...puzzle, cells }, maxDepth));
}

function firstMove(res) {
  return res && res.path.length ? res.path[0] : null;
}

// The hint without freezing the page: works for about `sliceMs` at a time,
// then lets the browser draw and handle input before going on.
// `done(move | null)` is called at the end unless cancel() was called first.
// `clock` ({ setTimeout, now }) is for the Node checks.
export function findHint(puzzle, cells, done, opts = {}) {
  const maxDepth = opts.maxDepth ?? HINT_MAX_DEPTH;
  const sliceMs = opts.sliceMs ?? 12;
  const clock = opts.clock || {
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    now: () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
  };
  const it = solveSteps({ ...puzzle, cells }, maxDepth, 40);
  let cancelled = false;
  const run = () => {
    if (cancelled) return;
    const t0 = clock.now();
    for (;;) {
      const r = it.next();
      if (r.done) {
        done(firstMove(r.value));
        return;
      }
      if (clock.now() - t0 >= sliceMs) break;
    }
    clock.setTimeout(run, 0);
  };
  clock.setTimeout(run, 0);
  return { cancel: () => { cancelled = true; } };
}
