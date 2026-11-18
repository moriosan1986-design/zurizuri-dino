// The 20 levels. `min` was verified by exhaustive search (scripts/check.js
// re-checks it). `solution` is one shortest answer, also used by ?demo=1.
// Symbols: "." sea, "#" land, "A" / "B" dinos (on land). Rows top to bottom.
export const LEVELS = [
  { min: 1, board: '.##A / #.#. / B... / ....', solution: 'c1+' },
  { min: 1, board: '.... / #A.. / #... / .##B', solution: 'r2+' },
  { min: 2, board: '..#. / ..A# / .##. / B...', solution: 'c3+ r2-' },
  { min: 2, board: '..B. / .#.. / .##. / A.#.', solution: 'r1+ c1+' },
  { min: 3, board: '#B.# / ...# / ...# / ...A', solution: 'c0+ r1- c2-' },
  { min: 2, board: 'A.... / .##.# / .#... / ..B.. / .#...', solution: 'c1+ r1-' },
  { min: 3, board: '#.A.. / ...## / ..... / B##.. / .....', solution: 'r1- c3+ r2-' },
  { min: 3, board: '.#..A / ....# / #.#.# / ..B.. / .....', solution: 'c0- r1- c3+' },
  { min: 3, board: '..#.. / #.... / A.#.. / ..... / ##B..', solution: 'r0- c1- r3-' },
  { min: 4, board: '..B.# / ..... / .#.## / A.#.. / .....', solution: 'c1+ r2- c3- r1-' },
  { min: 4, board: '....# / #.#.. / A..#. / ..#.. / ...B.', solution: 'r3+ c2+ r1+ c1+' },
  { min: 4, board: 'A.#.. / ..#.. / ...B. / ...## / ..#..', solution: 'r3- c2+ r4- c1+' },
  { min: 4, board: '.#... / A.... / .#... / ...#. / ##.B.', solution: 'r2- c1- r3- c2+' },
  { min: 5, board: '#.... / B.#.# / ..... / #...# / ..A..', solution: 'r0+ c1- r3+ c4+ r2+' },
  { min: 5, board: '....B / ...#. / A#..# / ...#. / ....#', solution: 'r1+ r4- c3- r3- c2-' },
  { min: 5, board: '..#.B / ..... / #..#. / .#A.# / .....', solution: 'c1- c3+ r2- c0- r1-' },
  { min: 5, board: '#.A.. / ..... / ..##. / B.#.# / .....', solution: 'c4- r2- c1+ c3- r1-' },
  { min: 6, board: '.#B.# / #...# / ..... / ..#.. / .#..A', solution: 'r1- c1- r3+ r3+ c3- r2+' },
  { min: 6, board: '.#.#B / #...# / ..... / ..#.. / #A...', solution: 'r1+ r1+ c0- c2- r2- r3+' },
  { min: 7, board: 'A...# / .#... / ..... / ..##B / .#.#.', solution: 'c3+ c3+ r1+ c1+ c2- r2+ r2+' },
];

export const LEVEL_COUNT = LEVELS.length;
