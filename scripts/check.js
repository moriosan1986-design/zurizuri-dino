// Node-only checks for Dino Drift. Run with `npm test`.
import assert from 'node:assert/strict';
import {
  parseBoard, parseMove, parseSolution, formatMove, canShift, isLocked,
  legalMoves, shiftCells, isConnected, findPath,
} from '../src/board.js';
import { solve } from '../src/solver.js';
import { Game } from '../src/game.js';
import { LEVELS } from '../src/levels.js';
import {
  SAVE_KEY, loadSave, writeSave, recordClear, emptySave, clearSave, continueLevel,
} from '../src/storage.js';
import { STRINGS, LANGS, t, detectLang } from '../src/i18n.js';
import { parseParams } from '../src/params.js';

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}`);
    console.log(`     ${e && e.message ? e.message.split('\n').join('\n     ') : e}`);
  }
}

// Helpers: cells <-> text rows (ignoring dinos) for readable assertions.
const toRows = (cells, n) => {
  const rows = [];
  for (let r = 0; r < n; r++) rows.push(cells.slice(r * n, r * n + n).map((v) => (v ? '#' : '.')).join(''));
  return rows.join('/');
};

// ---- rules ----
test('parse board and dinos', () => {
  const p = parseBoard('.##A / #.#. / B... / ....');
  assert.equal(p.n, 4);
  assert.deepEqual(p.a, { r: 0, c: 3 });
  assert.deepEqual(p.b, { r: 2, c: 0 });
  assert.equal(toRows(p.cells, 4), '.###/#.#./#.../....');
});

test('parse / format moves', () => {
  assert.deepEqual(parseMove('r1+'), { type: 'r', index: 1, dir: 1 });
  assert.deepEqual(parseMove('c3-'), { type: 'c', index: 3, dir: -1 });
  assert.equal(formatMove(parseMove('c0+')), 'c0+');
  assert.throws(() => parseMove('x1+'));
});

test('shift row right / left with wrap-around', () => {
  const p = parseBoard('#..A / ##.. / .#.# / B...');
  const right = shiftCells(p.cells, 4, parseMove('r1+'));
  assert.equal(toRows(right, 4).split('/')[1], '.##.');
  const left = shiftCells(p.cells, 4, parseMove('r2-'));
  assert.equal(toRows(left, 4).split('/')[2], '#.#.');
  // the right end comes back on the left
  const wrap = shiftCells(p.cells, 4, parseMove('r2+'));
  assert.equal(toRows(wrap, 4).split('/')[2], '#.#.');
});

test('shift column down / up with wrap-around', () => {
  const p = parseBoard('#..A / ##.. / .#.# / B...');
  const down = shiftCells(p.cells, 4, parseMove('c1+'));
  assert.equal(toRows(down, 4), '#..#/#.../.#.#/##..');
  const up = shiftCells(p.cells, 4, parseMove('c1-'));
  assert.equal(toRows(up, 4), '##.#/##../...#/#...');
});

test('shifting n times returns to the start', () => {
  const p = parseBoard(LEVELS[19].board);
  let cells = p.cells;
  for (let i = 0; i < p.n; i++) cells = shiftCells(cells, p.n, parseMove('c2+'));
  assert.deepEqual(cells, p.cells);
});

test('rows and columns with a dino are locked', () => {
  const p = parseBoard('.##A / #.#. / B... / ....'); // A(0,3) B(2,0)
  assert.equal(isLocked(p, 'r', 0), true);
  assert.equal(isLocked(p, 'r', 2), true);
  assert.equal(isLocked(p, 'c', 3), true);
  assert.equal(isLocked(p, 'c', 0), true);
  assert.equal(canShift(p, parseMove('r0+')), false);
  assert.equal(canShift(p, parseMove('c0-')), false);
  assert.equal(canShift(p, parseMove('r1+')), true);
  assert.equal(canShift(p, parseMove('c2-')), true);
  assert.equal(legalMoves(p).length, 8);
  const g = new Game('.##A / #.#. / B... / ....');
  assert.equal(g.shift(parseMove('r0+')), false);
  assert.equal(g.moves, 0);
});

test('a movable column carries the cells in dino rows too; dinos stay', () => {
  const g = new Game('.##A / #.#. / B... / ....');
  // column 1: rows 0..3 = # . . .  -> down -> . # . .
  assert.equal(g.shift(parseMove('c1+')), true);
  assert.equal(g.cells[0 * 4 + 1], 0); // dino row 0 lost its land at column 1
  assert.equal(g.cells[1 * 4 + 1], 1);
  // dino cells never change
  assert.equal(g.cells[0 * 4 + 3], 1);
  assert.equal(g.cells[2 * 4 + 0], 1);
  for (const mv of legalMoves(g.puzzle)) {
    const c = shiftCells(g.cells, 4, mv);
    assert.equal(c[0 * 4 + 3], 1);
    assert.equal(c[2 * 4 + 0], 1);
  }
});

test('connectivity is 4-neighbour (no diagonals)', () => {
  const diag = parseBoard('A... / .B.. / .... / ....');
  assert.equal(isConnected(diag.cells, 4, diag.a, diag.b), false);
  const line = parseBoard('A##B / .... / .... / ....');
  assert.equal(isConnected(line.cells, 4, line.a, line.b), true);
  const bend = parseBoard('A#.. / .#.. / .##B / ....');
  const path = findPath(bend.cells, 4, bend.a, bend.b);
  assert.ok(path);
  assert.deepEqual(path[0], { r: 0, c: 0 });
  assert.deepEqual(path[path.length - 1], { r: 2, c: 3 });
  assert.equal(path.length, 6);
  const wrapNo = parseBoard('A..B / .... / .... / ....');
  assert.equal(isConnected(wrapNo.cells, 4, wrapNo.a, wrapNo.b), false, 'edges do not wrap for connection');
});

// ---- levels ----
test('there are 20 levels', () => assert.equal(LEVELS.length, 20));

LEVELS.forEach((lv, i) => {
  test(`level ${i + 1}: not solved at start, solver min = ${lv.min}, sample answer clears`, () => {
    const p = parseBoard(lv.board);
    assert.ok(p.n === 4 || p.n === 5, 'board is 4x4 or 5x5');
    assert.equal(isConnected(p.cells, p.n, p.a, p.b), false, 'already connected at start');
    const res = solve(p, 8);
    assert.ok(res, 'solver found no answer');
    assert.equal(res.depth, lv.min, `solver says ${res.depth}`);
    const sol = parseSolution(lv.solution);
    assert.equal(sol.length, lv.min, 'sample answer length');
    const g = new Game(lv.board);
    sol.forEach((mv, k) => {
      assert.equal(g.shift(mv), true, `move ${k + 1} (${formatMove(mv)}) is locked`);
      if (k < sol.length - 1) assert.equal(g.isCleared(), false, `cleared early at move ${k + 1}`);
    });
    assert.equal(g.isCleared(), true, 'sample answer does not clear');
  });
});

// ---- undo / restart ----
test('undo restores board and count; restart resets everything', () => {
  const lv = LEVELS[19];
  const g = new Game(lv.board);
  const start = g.cells.slice();
  const snapshots = [start];
  for (const mv of parseSolution(lv.solution)) {
    g.shift(mv);
    snapshots.push(g.cells.slice());
  }
  assert.equal(g.moves, 7);
  for (let k = 6; k >= 0; k--) {
    const inv = g.undo();
    assert.ok(inv);
    assert.equal(g.moves, k);
    assert.deepEqual(g.cells, snapshots[k]);
  }
  assert.equal(g.undo(), null);
  assert.equal(g.moves, 0);
  g.shift(parseMove('c3+'));
  g.shift(parseMove('r1+'));
  g.restart();
  assert.equal(g.moves, 0);
  assert.deepEqual(g.cells, start);
});

// ---- storage ----
function fakeStorage(initial) {
  const map = new Map(initial ? Object.entries(initial) : []);
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    map,
  };
}

test('save keeps clear and perfect records', () => {
  const st = fakeStorage();
  const d = loadSave(st);
  recordClear(d, 3, 2, 2); // perfect
  recordClear(d, 5, 9, 3); // cleared only
  d.last = 6;
  writeSave(st, d);
  assert.ok(st.map.has(SAVE_KEY));
  const back = loadSave(st);
  assert.equal(back.cleared[3], true);
  assert.equal(back.perfect[3], true);
  assert.equal(back.cleared[5], true);
  assert.equal(back.perfect[5], undefined);
  assert.equal(back.last, 6);
  // a later non-perfect clear does not remove the crown
  recordClear(back, 3, 10, 2);
  assert.equal(back.perfect[3], true);
  clearSave(st);
  assert.deepEqual(loadSave(st), emptySave());
});

test('broken save data does not crash', () => {
  for (const raw of ['{', 'null', '[]', '42', '"x"', '{"cleared":5,"perfect":[1]}', '{"cleared":{"1":"yes","2":true},"lang":"fr","last":-3}']) {
    const d = loadSave(fakeStorage({ [SAVE_KEY]: raw }));
    assert.equal(typeof d.cleared, 'object');
    assert.equal(typeof d.perfect, 'object');
    assert.ok(d.lang === null || d.lang === 'en' || d.lang === 'ja');
    assert.ok(d.last >= 1);
  }
  const mixed = loadSave(fakeStorage({ [SAVE_KEY]: '{"cleared":{"1":"yes","2":true},"lang":"fr"}' }));
  assert.deepEqual(mixed.cleared, { 2: true });
  assert.equal(mixed.lang, null);
  const throwing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } };
  assert.deepEqual(loadSave(throwing), emptySave());
  writeSave(throwing, emptySave());
  clearSave(throwing);
  assert.deepEqual(loadSave(null), emptySave());
});

test('continue level picks the next uncleared level', () => {
  const d = emptySave();
  assert.equal(continueLevel(d, 20), 1);
  d.cleared = { 1: true, 2: true };
  d.last = 2;
  assert.equal(continueLevel(d, 20), 3);
  for (let i = 1; i <= 20; i++) d.cleared[i] = true;
  d.last = 20;
  assert.equal(continueLevel(d, 20), 20);
});

// ---- i18n ----
test('en and ja have the same keys, none empty', () => {
  assert.deepEqual(LANGS, ['en', 'ja']);
  const en = Object.keys(STRINGS.en).sort();
  const ja = Object.keys(STRINGS.ja).sort();
  assert.deepEqual(ja, en);
  for (const lang of LANGS) {
    for (const k of en) assert.ok(STRINGS[lang][k].trim().length > 0, `${lang}.${k} is empty`);
  }
  assert.equal(t('en', 'result', { n: 4, m: 3 }), '4 moves (min 3)');
  assert.equal(detectLang('ja-JP'), 'ja');
  assert.equal(detectLang('en-US'), 'en');
  assert.equal(detectLang(undefined), 'en');
});

// ---- params ----
test('URL parameters', () => {
  assert.deepEqual(parseParams('?level=5&lang=ja&demo=1', 20), { level: 5, lang: 'ja', reset: false, demo: true });
  assert.deepEqual(parseParams('?reset', 20), { level: null, lang: null, reset: true, demo: false });
  assert.equal(parseParams('?level=99', 20).level, null);
  assert.equal(parseParams('?level=abc', 20).level, null);
  assert.equal(parseParams('?lang=fr', 20).lang, null);
});

// ---- browser modules at least parse (the whole import graph is parsed
// before evaluation, so only a SyntaxError means broken code here) ----
for (const file of ['../src/main.js', '../src/view.js', '../src/input.js']) {
  let err = null;
  try {
    await import(file);
  } catch (e) {
    err = e;
  }
  test(`${file.slice(3)} parses`, () => {
    assert.ok(!(err instanceof SyntaxError), err && err.message);
  });
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
