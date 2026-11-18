// Breadth-first exhaustive search for the fewest shifts that connect A and B.
// Used by scripts/check.js to verify each level's "min".
import { legalMoves, shiftCells, isConnected } from './board.js';

export function solve(puzzle, maxDepth = 8) {
  const { n, a, b } = puzzle;
  const moves = legalMoves(puzzle);
  if (isConnected(puzzle.cells, n, a, b)) return { depth: 0, path: [] };
  const seen = new Set([puzzle.cells.join('')]);
  let frontier = [{ cells: puzzle.cells, path: [] }];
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
    }
    if (next.length === 0) return null;
    frontier = next;
  }
  return null;
}
