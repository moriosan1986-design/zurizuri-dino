// Node-only checks for Dino Drift. Run with `npm test`.
import assert from 'node:assert/strict';
import {
  parseBoard, parseMove, parseSolution, formatMove, canShift, isLocked,
  legalMoves, shiftCells, isConnected, findPath, islandOf, cellAfter,
} from '../src/board.js';
import { solve, hintFor, findHint, HINT_MAX_DEPTH } from '../src/solver.js';
import { attachKeys } from '../src/input.js';
import { Game, rewindTiming, joinedCells } from '../src/game.js';
import { LEVELS } from '../src/levels.js';
import {
  SAVE_KEY, loadSave, writeSave, recordClear, emptySave, clearSave, continueLevel,
  allCleared, allPerfect,
} from '../src/storage.js';
import { STRINGS, LANGS, t, detectLang, clearLines } from '../src/i18n.js';
import { parseParams } from '../src/params.js';
import { meetPath, meetStops, walkRoutes, meetSchedule, decisiveSchedule } from '../src/meet.js';
import { ERAS, eraOf, isEraStart, eraCssVars, dinoArtUrl, bloomKinds } from '../src/eras.js';
import { Sound, SOUND, scaleFreq, popFreq, moveNoteFreq, snapNoteFreq } from '../src/sound.js';
import { LAYOUT, MEET, DINO_ART, LANES, TITLE_BOARD } from '../src/layout.js';
import {
  faceEachOther, walkFacing, createDino, setFacing,
  BoardView, lockLanes, laneMask, liftLines, showLockNote,
  TitleBoard, titleBoard, titleMoves, shiftGrid, gridPath, POP, popDelays, sproutSpots,
} from '../src/view.js';
import {
  DriftMap, DRIFT, STAGES, STAGE_COUNT, driftStage, globeUrl, turnAt, easeInOut,
} from '../src/drift-map.js';
import { existsSync, readFileSync } from 'node:fs';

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

// ---- hint: the next move of a shortest answer from the current board ----
// Deterministic "wandering" moves away from the start (k-th legal move pattern).
function wander(lv, count, seed) {
  const g = new Game(lv.board);
  const moves = legalMoves(g.puzzle);
  for (let k = 0; g.moves < count && k < 50; k++) {
    const mv = moves[(seed * 5 + k * 3) % moves.length];
    if (g.wouldClear(mv)) continue; // stay unsolved
    g.shift(mv);
  }
  return g;
}
const hintTimes = [];
function timedHint(g) {
  const t0 = performance.now();
  const mv = hintFor(g.puzzle, g.cells, HINT_MAX_DEPTH);
  hintTimes.push(performance.now() - t0);
  return mv;
}
// Follow the hint until clear: it must take exactly the shortest count.
function followHints(g) {
  const want = solve({ ...g.puzzle, cells: g.cells }, HINT_MAX_DEPTH);
  assert.ok(want, 'no shortest answer within the hint limit');
  for (let k = 0; k < want.depth; k++) {
    assert.equal(g.isCleared(), false, `cleared early after ${k} hints`);
    const mv = timedHint(g);
    assert.ok(mv, `no hint at step ${k + 1}`);
    assert.equal(g.shift(mv), true, `hint ${formatMove(mv)} is locked`);
  }
  assert.equal(g.isCleared(), true, `not cleared after ${want.depth} hints`);
  return want.depth;
}

LEVELS.forEach((lv, i) => {
  test(`level ${i + 1}: hints from the start and after 2-3 wandering moves clear in the fewest moves`, () => {
    assert.equal(followHints(new Game(lv.board)), lv.min, 'from the start');
    for (const [count, seed] of [[2, 1], [3, 2], [3, 7]]) {
      const g = wander(lv, count, seed + i);
      assert.equal(g.isCleared(), false);
      const depth = followHints(g);
      assert.ok(depth <= lv.min + count, `${depth} hints after ${count} wandering moves`);
    }
  });
});

test('hint: limit 10, null when nothing within the limit, cleared board -> null', () => {
  assert.equal(HINT_MAX_DEPTH, 10);
  const lv = LEVELS[19];
  const p = parseBoard(lv.board);
  assert.equal(hintFor(p, p.cells, lv.min - 1), null, 'found a hint below the minimum');
  assert.ok(hintFor(p, p.cells, lv.min));
  const g = new Game(lv.board);
  for (const mv of parseSolution(lv.solution)) g.shift(mv);
  assert.equal(hintFor(g.puzzle, g.cells, HINT_MAX_DEPTH), null, 'hint on a cleared board');
  // the hint key is the arrow key of the view (setHint)
  const { view } = makeView(20);
  const key = formatMove(hintFor(p, p.cells, HINT_MAX_DEPTH));
  assert.ok(view.arrows.has(key), `no arrow "${key}"`);
  view.setHint(key);
  assert.deepEqual([...view.arrows].filter(([, b]) => b.has('blink')).map(([k]) => k), [key]);
  view.setHint(null);
  assert.equal([...view.arrows].filter(([, b]) => b.has('blink')).length, 0);
  view.hideLockNote();
});

test('hint search runs in pieces: same answer as solve, the page gets turns, cancel stops it', () => {
  // A clock that runs queued callbacks one by one; each now() call takes 1 ms.
  const makeClock = () => {
    let now = 0;
    const queue = [];
    return {
      setTimeout: (fn) => { queue.push(fn); },
      now: () => now++,
      runAll() { let turns = 0; while (queue.length) { queue.shift()(); turns++; } return turns; },
    };
  };
  for (const [i, lv] of LEVELS.entries()) {
    const g = wander(lv, 3, i + 2);
    const clock = makeClock();
    let got = 'not called';
    findHint(g.puzzle, g.cells, (mv) => { got = mv; }, { clock, sliceMs: 4 });
    assert.equal(got, 'not called', 'answered before the page got a turn');
    const turns = clock.runAll();
    assert.deepEqual(got, hintFor(g.puzzle, g.cells), `level ${i + 1}: different hint`);
    if (i === 19) assert.ok(turns > 2, `level 20 searched in ${turns} piece(s)`);
  }
  const lv = LEVELS[19];
  const p = parseBoard(lv.board);
  const clock = makeClock();
  let called = false;
  const job = findHint(p, p.cells, () => { called = true; }, { clock, sliceMs: 4 });
  clock.setTimeout(() => job.cancel());
  clock.runAll();
  assert.equal(called, false, 'cancelled search still answered');
  // nothing within the limit -> null
  let none = 'not called';
  const c2 = makeClock();
  findHint(p, p.cells, (mv) => { none = mv; }, { clock: c2, maxDepth: lv.min - 1 });
  c2.runAll();
  assert.equal(none, null);
  // solve() itself is unchanged: the same minimum for every level
  for (const l of LEVELS) assert.equal(solve(parseBoard(l.board), 8).depth, l.min);
});

test('hint: each search in the checks above took under 300 ms in total', () => {
  const worst = Math.max(...hintTimes);
  assert.ok(worst < 300, `slowest hint ${worst.toFixed(0)} ms`);
});

test('hint: clear text, no crown with a hint, crown kept, restart clears it, H key, Hint button', () => {
  assert.equal(t('en', 'hintButton'), 'Hint');
  assert.equal(t('ja', 'hintButton'), 'ヒント');
  assert.equal(t('en', 'hintClear'), 'Cleared with a hint');
  assert.equal(t('ja', 'hintClear'), 'ヒントを使ってクリア');
  assert.equal(t('en', 'hintNone'), 'Try starting over');
  assert.equal(t('ja', 'hintNone'), 'やりなおしてみよう');
  const keys = (moves, min, hinted) => clearLines(moves, min, hinted).map((l) => l.key);
  assert.deepEqual(keys(5, 5, true), ['result', 'hintClear']);
  assert.deepEqual(keys(6, 5, true), ['result', 'tryBest']);
  assert.deepEqual(keys(5, 5, false), ['result', 'perfect']);
  // saving: a hinted clear is recorded with Infinity moves -> ✓ only, old crown stays
  const d = emptySave();
  recordClear(d, 4, Infinity, 2);
  assert.equal(d.cleared[4], true);
  assert.equal(d.perfect[4], undefined, 'crown after a hinted clear');
  recordClear(d, 4, 2, 2);
  assert.equal(d.perfect[4], true);
  recordClear(d, 4, Infinity, 2);
  assert.equal(d.perfect[4], true, 'the hint took the crown away');
  const src = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(src.includes("const perfect = !hinted && moves <= data.min;"), 'main.js: perfect ignores the hint');
  assert.ok(src.includes('recordClear(save, levelNo, hinted ? Infinity : moves, data.min);'), 'main.js: hinted clear gets a crown');
  assert.ok(/kind === 'restart'\) \{[\s\S]{0,200}state\.hintUsed = false;/.test(src), 'main.js: restart does not clear the hint record');
  assert.ok(!/kind === 'undo'\) \{[\s\S]{0,200}hintUsed = false/.test(src), 'main.js: undo clears the hint record');
  assert.ok(src.includes("button(t('hintButton'), () => enqueue({ kind: 'hint' }))"), 'main.js: no Hint button');
  // H key
  const listeners = [];
  const target = { addEventListener: (type, fn) => listeners.push(fn) };
  const calls = [];
  attachKeys(target, {
    undo: () => calls.push('undo'), restart: () => calls.push('restart'),
    hint: () => { calls.push('hint'); return true; }, back: () => calls.push('back'),
  });
  let prevented = 0;
  const press = (key, extra = {}) => listeners[0]({ key, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, preventDefault: () => { prevented++; }, ...extra });
  press('h');
  press('H', { shiftKey: true });
  press('h', { ctrlKey: true });
  assert.deepEqual(calls, ['hint', 'hint']);
  assert.equal(prevented, 2);
  assert.ok(readFileSync(new URL('../README.md', import.meta.url), 'utf8').includes('**Hint**: button or `H`'), 'README does not mention H');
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
  assert.equal(detectLang('ja-JP'), 'ja');
  assert.equal(detectLang('en-US'), 'en');
  assert.equal(detectLang(undefined), 'en');
});

test('clear and ending text (the version the authors chose)', () => {
  const want = {
    en: {
      clear: 'They met!',
      result: '{n} moves',
      perfect: 'Best possible!',
      tryBest: 'Can you do it in {m}?',
      allClear: 'All clear!',
      endingText: 'Thanks for playing! Fun fact: the real continents are still moving, a few centimetres every year.',
      endingPerfect: 'Every level in the fewest moves, too. Nice!',
    },
    ja: {
      clear: 'あえた！',
      result: '{n}回',
      perfect: '最少回数！',
      tryBest: '{m}回でもできるよ',
      allClear: 'ぜんぶクリア！',
      endingText: 'おつかれさま！ ちなみに本物の大陸も、いまも1年に数センチずつ動いてるんだって。',
      endingPerfect: 'しかも全部最少回数。すごい！',
    },
  };
  for (const lang of LANGS) {
    for (const [k, v] of Object.entries(want[lang])) assert.equal(STRINGS[lang][k], v, `${lang}.${k}`);
  }
  assert.equal(t('en', 'result', { n: 6 }), '6 moves');
  assert.equal(t('ja', 'result', { n: 6 }), '6回');
  assert.equal(t('en', 'tryBest', { m: 5 }), 'Can you do it in 5?');
  assert.equal(t('ja', 'tryBest', { m: 5 }), '5回でもできるよ');
});

test('clear card: fewest moves -> perfect, no tryBest; more -> tryBest with the minimum, no perfect', () => {
  const card = (lang, moves, min) => [t(lang, 'clear'), ...clearLines(moves, min).map((l) => t(lang, l.key, l.vars))];
  const keys = (moves, min) => clearLines(moves, min).map((l) => l.key);
  assert.deepEqual(keys(5, 5), ['result', 'perfect']);
  assert.deepEqual(keys(6, 5), ['result', 'tryBest']);
  assert.deepEqual(card('ja', 5, 5), ['あえた！', '5回', '最少回数！']);
  assert.deepEqual(card('ja', 6, 5), ['あえた！', '6回', '5回でもできるよ']);
  assert.deepEqual(card('en', 5, 5), ['They met!', '5 moves', 'Best possible!']);
  assert.deepEqual(card('en', 6, 5), ['They met!', '6 moves', 'Can you do it in 5?']);
  for (const lang of LANGS) {
    assert.ok(!card(lang, 6, 5).some((s) => s.includes('{')), `${lang}: placeholder left`);
  }
  const src = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(/clearLines\(moves, data\.min, hinted\)/.test(src), 'main.js does not build the clear card from clearLines');
});

// ---- params ----
test('URL parameters', () => {
  assert.deepEqual(parseParams('?level=5&lang=ja&demo=1', 20), { level: 5, lang: 'ja', reset: false, demo: true, map: null });
  assert.deepEqual(parseParams('?reset', 20), { level: null, lang: null, reset: true, demo: false, map: null });
  assert.equal(parseParams('?map=3', 20).map, 3);
  assert.equal(parseParams('?map=4', 20, 4).map, 4);
  for (const bad of ['?map=0', '?map=5', '?map=2.5', '?map=x', '?map']) assert.equal(parseParams(bad, 20).map, null, bad);
  assert.equal(parseParams('?level=99', 20).level, null);
  assert.equal(parseParams('?level=abc', 20).level, null);
  assert.equal(parseParams('?lang=fr', 20).lang, null);
});

// ---- meeting show: shortest path and where the dinos stop ----
// Independent BFS distance (no path reconstruction) to confirm "shortest".
function bfsDistance(cells, n, a, b) {
  const dist = new Array(n * n).fill(-1);
  const start = a.r * n + a.c;
  dist[start] = 0;
  const q = [start];
  for (let i = 0; i < q.length; i++) {
    const cur = q[i];
    const r = Math.floor(cur / n);
    const c = cur % n;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nc < 0 || nr >= n || nc >= n) continue;
      const k = nr * n + nc;
      if (cells[k] && dist[k] < 0) { dist[k] = dist[cur] + 1; q.push(k); }
    }
  }
  return dist[b.r * n + b.c];
}

LEVELS.forEach((lv, i) => {
  test(`level ${i + 1}: meeting path is the shortest A->B land path, one orthogonal step at a time`, () => {
    const g = new Game(lv.board);
    for (const mv of parseSolution(lv.solution)) g.shift(mv);
    const { a, b } = g.puzzle;
    const path = meetPath(g.cells, g.n, a, b);
    assert.ok(path, 'no path after the sample answer');
    assert.deepEqual(path[0], a, 'starts at A');
    assert.deepEqual(path[path.length - 1], b, 'ends at B');
    for (let k = 0; k < path.length; k++) {
      const p = path[k];
      assert.equal(g.cells[p.r * g.n + p.c], 1, `cell ${k} is not land`);
      if (k > 0) {
        const q = path[k - 1];
        assert.equal(Math.abs(p.r - q.r) + Math.abs(p.c - q.c), 1, `step ${k} is not one up/down/left/right`);
      }
    }
    assert.equal(new Set(path.map((p) => `${p.r},${p.c}`)).size, path.length, 'path visits a cell twice');
    assert.equal(path.length - 1, bfsDistance(g.cells, g.n, a, b), 'not the shortest');
    assert.deepEqual(meetPath(g.cells, g.n, a, b), path, 'same board gives the same path');
    // Both dinos walk the same number of steps and end next to / on each other.
    const routes = walkRoutes(path);
    assert.equal(routes.a.length, routes.b.length);
    const ea = routes.a[routes.a.length - 1];
    const eb = routes.b[routes.b.length - 1];
    assert.ok(Math.abs(ea.r - eb.r) + Math.abs(ea.c - eb.c) <= 1);
  });
});

test('meeting place: odd path -> middle cell, even path -> middle two cells', () => {
  assert.deepEqual(meetStops(3), { a: 1, b: 1, shared: true });
  assert.deepEqual(meetStops(5), { a: 2, b: 2, shared: true });
  assert.deepEqual(meetStops(7), { a: 3, b: 3, shared: true });
  assert.deepEqual(meetStops(2), { a: 0, b: 1, shared: false });
  assert.deepEqual(meetStops(4), { a: 1, b: 2, shared: false });
  assert.deepEqual(meetStops(6), { a: 2, b: 3, shared: false });
  assert.throws(() => meetStops(1));
  const p5 = [{ r: 0, c: 0 }, { r: 0, c: 1 }, { r: 0, c: 2 }, { r: 1, c: 2 }, { r: 1, c: 3 }];
  const r5 = walkRoutes(p5);
  assert.deepEqual(r5.a, p5.slice(0, 3));
  assert.deepEqual(r5.b, [p5[4], p5[3], p5[2]]);
  const p4 = p5.slice(0, 4);
  const r4 = walkRoutes(p4);
  assert.deepEqual(r4.a, [p4[0], p4[1]]);
  assert.deepEqual(r4.b, [p4[3], p4[2]]);
});

test('meeting timeline: light -> walk -> meet -> heart -> panel; reduced motion only lights', () => {
  const s = meetSchedule(7);
  assert.equal(s.light.length, 7);
  assert.equal(s.light[1] - s.light[0], MEET.pathStepMs);
  assert.equal(s.walkSteps, 3);
  assert.ok(s.walkStart > s.light[6]);
  assert.equal(s.meet - s.walkStart, 3 * MEET.walkStepMs + MEET.pauseAfterWalkMs);
  assert.ok(s.heart > s.meet && s.panel > s.heart);
  assert.ok(s.panel >= 1800 && s.panel <= 3200, `typical show takes ${s.panel} ms`);
  const r = meetSchedule(7, true);
  assert.equal(r.light.length, 7);
  assert.equal(r.walkStart, null);
  assert.equal(r.meet, null);
  assert.ok(r.panel < s.panel);
});

// ---- shift feel ----
test('shift easing overshoots a little, within the limit', () => {
  const [x1, y1, x2, y2] = LAYOUT.shiftEase;
  const bez = (p1, p2, u) => 3 * (1 - u) * (1 - u) * u * p1 + 3 * (1 - u) * u * u * p2 + u * u * u;
  let maxY = 0;
  for (let k = 0; k <= 1000; k++) {
    const u = k / 1000;
    assert.ok(bez(x1, x2, u) >= -1e-9 && bez(x1, x2, u) <= 1 + 1e-9);
    maxY = Math.max(maxY, bez(y1, y2, u));
  }
  assert.ok(maxY > 1, 'no overshoot');
  assert.ok(maxY <= 1 + LAYOUT.maxOvershoot, `overshoot ${(maxY - 1) * 100}%`);
  assert.equal(LAYOUT.animMs, 120);
});

// Cubic-bezier easing sampled by time: returns [{ x (time), y (progress) }].
function sampleEase([x1, y1, x2, y2]) {
  const bez = (p1, p2, u) => 3 * (1 - u) * (1 - u) * u * p1 + 3 * (1 - u) * u * u * p2 + u * u * u;
  const pts = [];
  for (let k = 0; k <= 2000; k++) {
    const u = k / 2000;
    pts.push({ x: bez(x1, x2, u), y: bez(y1, y2, u) });
  }
  return pts;
}

test('decisive move: slower, slow first 60% then snaps, overshoot within 4%', () => {
  assert.equal(LAYOUT.decisiveMs, 260);
  assert.ok(LAYOUT.decisiveMs > LAYOUT.animMs);
  const pts = sampleEase(LAYOUT.decisiveEase);
  for (let k = 1; k < pts.length; k++) assert.ok(pts[k].x >= pts[k - 1].x - 1e-12, 'time goes backwards');
  const maxY = Math.max(...pts.map((p) => p.y));
  assert.ok(maxY <= 1 + LAYOUT.maxOvershoot, `overshoot ${((maxY - 1) * 100).toFixed(2)}%`);
  assert.ok(LAYOUT.maxOvershoot <= 0.04);
  const at = pts.find((p) => p.x >= LAYOUT.decisiveSlowPart);
  assert.ok(at.y <= LAYOUT.decisiveSlowMax, `progress ${at.y.toFixed(2)} at ${LAYOUT.decisiveSlowPart * 100}% of the time`);
  const d = decisiveSchedule(false);
  assert.equal(d.slideMs, LAYOUT.decisiveMs);
  assert.equal(d.bump, LAYOUT.decisiveMs, 'board nudges when it snaps');
  assert.equal(d.show - d.slideMs, LAYOUT.decisivePauseMs);
  assert.equal(LAYOUT.decisivePauseMs, 150);
  assert.equal(LAYOUT.bumpPx, 4);
  assert.equal(LAYOUT.bumpMs, 120);
  assert.ok(SOUND.snap > SOUND.shift, '"gachi" is a little louder than the shift sound');
});

LEVELS.forEach((lv, i) => {
  test(`level ${i + 1}: only the last move of the sample answer is decisive`, () => {
    const g = new Game(lv.board);
    const sol = parseSolution(lv.solution);
    sol.forEach((mv, k) => {
      const before = g.cells.slice();
      const decisive = g.wouldClear(mv);
      assert.deepEqual(g.cells, before, 'judging moved the board');
      assert.equal(g.moves, k, 'judging changed the count');
      assert.equal(decisive, k === sol.length - 1, `move ${k + 1} (${formatMove(mv)}) decisive = ${decisive}`);
      g.shift(mv);
    });
    // a locked move is never decisive
    const locked = { type: 'r', index: g.puzzle.a.r, dir: 1 };
    assert.equal(new Game(lv.board).wouldClear(locked), false);
  });
});

test('path wave: 2..12 cells always finish within 500 ms, rising notes one per cell', () => {
  assert.equal(MEET.pathMaxMs, 500);
  for (let len = 2; len <= 12; len++) {
    for (const reduced of [false, true]) {
      const s = meetSchedule(len, { reduced });
      assert.equal(s.light.length, len);
      const end = s.light[len - 1] + MEET.pathLiftMs;
      assert.ok(end <= 500, `len ${len}: wave takes ${end} ms`);
      assert.equal(s.pathMs, end);
      for (let k = 1; k < len; k++) assert.ok(s.light[k] > s.light[k - 1], 'cells go A -> B in order');
    }
    if (len <= 7) assert.equal(meetSchedule(len).stepMs, MEET.pathStepMs, `len ${len}: normal step`);
  }
  assert.equal(MEET.pathStepMs, 45);
  assert.equal(MEET.pathLiftPx, 6);
  assert.equal(MEET.walkStepMs, 100, 'dinos run: 100 ms per cell (was a 150 ms walk)');
});

// The show before the run (150 ms walk per cell), to compare the length with.
function oldMeetPanel(len) {
  const s = meetSchedule(len);
  const walkSteps = s.walkSteps;
  return s.pathMs + 200 + walkSteps * 150 + 120 + 420 + 700;
}

test('bloom run: sprouts from both ends to the middle at the running speed; never longer than before', () => {
  for (let len = 2; len <= 12; len++) {
    const s = meetSchedule(len);
    assert.ok(s.panel <= oldMeetPanel(len), `len ${len}: panel at ${s.panel} ms, before ${oldMeetPanel(len)} ms`);
    assert.equal(s.bloom.length, len);
    assert.ok(s.bloom.every((ms) => ms >= s.pathMs), 'sprouts come after the path has lit');
    assert.equal(s.bloom[0], s.walkStart, 'both ends sprout when the run starts');
    assert.equal(s.bloom[len - 1], s.walkStart);
    for (let i = 0; i < len; i++) {
      assert.equal(s.bloom[i], s.bloom[len - 1 - i], `len ${len}: both halves at the same pace`);
      if (i > 0 && i <= (len - 1) / 2) assert.equal(s.bloom[i] - s.bloom[i - 1], MEET.walkStepMs, 'one cell per running step');
    }
    assert.ok(Math.max(...s.bloom) <= s.meet, 'the middle has sprouted when they meet');
    assert.equal(meetSchedule(len, { reduced: true }).bloom, null, 'no sprouts with reduced motion');
    assert.equal(meetSchedule(len, { reduced: true }).panel, s.pathMs + MEET.reducedPanelDelayMs, 'reduced motion: as before');
  }
});

test('bloom kinds: Triassic ferns, Jurassic grass and ferns, Cretaceous flowers', () => {
  assert.deepEqual(bloomKinds('triassic'), ['fern']);
  assert.deepEqual(bloomKinds('jurassic'), ['grass', 'fern']);
  assert.deepEqual(bloomKinds('cretaceous'), ['flower']);
  assert.deepEqual(bloomKinds(ERAS[2]), ['flower']);
  assert.deepEqual(bloomKinds(null), ['grass']);
  assert.equal(new Set(ERAS.map((e) => bloomKinds(e).join())).size, 3, 'each era is a little different');
  assert.equal(ERAS[2].colors.flower, '#fff2a8');
  const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  assert.ok(css.includes('var(--flower, #fff2a8)'), 'flowers use the Cretaceous flower color');
});

test('sprout spots: 2-3 per cell, inside the cell, kinds from the era', () => {
  let seed = 7;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const counts = new Set();
  for (let k = 0; k < 200; k++) {
    const spots = sproutSpots(['grass', 'fern'], rand);
    counts.add(spots.length);
    assert.ok(spots.length >= MEET.sproutMin && spots.length <= MEET.sproutMax);
    for (const s of spots) {
      assert.ok(s.x >= 0.18 && s.x <= 0.82 && s.y >= 0.5 && s.y <= 0.85, `spot ${s.x}, ${s.y}`);
      assert.ok(s.delay >= 0 && s.delay <= MEET.sproutMaxDelayMs);
      assert.ok(['grass', 'fern'].includes(s.kind));
    }
    for (let j = 1; j < spots.length; j++) assert.ok(spots[j].x > spots[j - 1].x, 'one band each, left to right');
  }
  assert.deepEqual([...counts].sort(), [2, 3]);
  assert.ok(sproutSpots(['flower'], () => 0.99).every((s) => s.kind === 'flower'));
  assert.ok(MEET.sproutMs + MEET.sproutMaxDelayMs < MEET.jumpMs + MEET.heartMs, 'the last sprouts are up before the panel');
});

test('perfect only: confetti and fanfare are scheduled; reduced motion drops nudge / wave / confetti', () => {
  for (let len = 2; len <= 12; len++) {
    const plain = meetSchedule(len, { perfect: false });
    assert.equal(plain.confetti, null, 'confetti on a non-perfect clear');
    assert.equal(plain.fanfare, null, 'fanfare on a non-perfect clear');
    const p = meetSchedule(len, { perfect: true });
    assert.equal(typeof p.confetti, 'number');
    assert.equal(typeof p.fanfare, 'number');
    assert.ok(p.fanfare > p.meet, 'fanfare after the meeting notes');
    assert.equal(p.panel, plain.panel, 'perfect does not change the show length');
    assert.equal(p.lift, true);
    const r = meetSchedule(len, { perfect: true, reduced: true });
    assert.equal(r.lift, false, 'wave with reduced motion');
    assert.equal(r.confetti, null, 'confetti with reduced motion');
    assert.equal(typeof r.fanfare, 'number', 'fanfare still plays with reduced motion');
    assert.equal(meetSchedule(len, { perfect: false, reduced: true }).fanfare, null);
  }
  assert.equal(decisiveSchedule(true).bump, null, 'board nudge with reduced motion');
  assert.equal(typeof decisiveSchedule(true).snap, 'number', '"gachi" still plays with reduced motion');
  assert.equal(MEET.confettiCount, 40);
  assert.equal(MEET.confettiMs, 1200);
  assert.ok(MEET.confettiMaxDelayMs < MEET.confettiMs);
});

test('restart winds back: board and count as at the start, within 400 ms for 1 / 5 / 30 moves', () => {
  const lv = LEVELS[19];
  for (const count of [1, 5, 30]) {
    const g = new Game(lv.board);
    const start = g.cells.slice();
    const moves = legalMoves(g.puzzle);
    for (let k = 0; k < count; k++) g.shift(moves[(k * 7 + 3) % moves.length]);
    assert.equal(g.moves, count);
    const { stepMs, totalMs } = rewindTiming(g.moves);
    assert.ok(stepMs > 0 && stepMs <= LAYOUT.rewindStepMs);
    assert.ok(totalMs <= 400, `${count} moves: ${totalMs} ms`);
    // the same as main.js: one undo per step
    for (let k = 0; k < count; k++) assert.ok(g.undo());
    assert.equal(g.moves, 0);
    assert.deepEqual(g.cells, start);
  }
  assert.equal(rewindTiming(1).stepMs, 40);
  assert.equal(rewindTiming(0).totalMs, 0);
});

// ---- eras ----
test('eras: levels 1-6 Triassic, 7-13 Jurassic, 14-20 Cretaceous', () => {
  assert.deepEqual(ERAS.map((e) => e.id), ['triassic', 'jurassic', 'cretaceous']);
  for (let i = 1; i <= 6; i++) assert.equal(eraOf(i).id, 'triassic', `level ${i}`);
  for (let i = 7; i <= 13; i++) assert.equal(eraOf(i).id, 'jurassic', `level ${i}`);
  for (let i = 14; i <= 20; i++) assert.equal(eraOf(i).id, 'cretaceous', `level ${i}`);
  assert.equal(eraOf(0), null);
  assert.equal(eraOf(21), null);
  const starts = [];
  for (let i = 1; i <= 20; i++) if (isEraStart(i)) starts.push(i);
  assert.deepEqual(starts, [1, 7, 14]);
  for (const era of ERAS) {
    assert.ok(STRINGS.en[era.nameKey] && STRINGS.ja[era.nameKey], `${era.nameKey} text`);
    const vars = eraCssVars(era);
    for (const k of ['--land', '--land-edge', '--sea', '--sea-line', '--dino-a', '--dino-b']) {
      assert.ok(typeof vars[k] === 'string' && vars[k].length > 0, `${era.id} ${k}`);
    }
  }
  assert.ok(eraCssVars(ERAS[2])['--flower'], 'Cretaceous has flowers');
  assert.equal(t('en', 'eraTriassic'), 'Triassic');
  assert.equal(t('ja', 'eraTriassic'), '三畳紀');
});

// ---- dino art ----
test('every era has dino A / B stickers that exist in assets/dinos/', () => {
  const names = [];
  for (const era of ERAS) {
    for (const k of ['dinoA', 'dinoB']) {
      const name = era[k];
      assert.ok(typeof name === 'string' && /^[a-z]+$/.test(name), `${era.id}.${k} = ${name}`);
      const url = dinoArtUrl(name);
      assert.equal(url, `assets/dinos/${name}.webp`);
      assert.ok(existsSync(new URL(`../${url}`, import.meta.url)), `${url} is missing`);
      assert.match(era.colors[k], /^#[0-9a-f]{6}$/, `${era.id} colors.${k}`);
      names.push(name);
    }
  }
  assert.equal(new Set(names).size, 6, 'six different dinos');
  assert.deepEqual(ERAS.map((e) => [e.dinoA, e.dinoB]), [
    ['coelophysis', 'plateosaurus'], ['stegosaurus', 'brachiosaurus'], ['triceratops', 'trex'],
  ]);
  assert.ok(DINO_ART.width > 1 && DINO_ART.width < 1.5, 'sticker a bit wider than a cell');
  assert.ok(DINO_ART.foot > 0 && DINO_ART.foot < 0.3);
});

test('dinos face each other: B right of / left of / in the same column as A', () => {
  assert.deepEqual(faceEachOther({ r: 0, c: 0 }, { r: 3, c: 3 }), { a: 'right', b: 'left' });
  assert.deepEqual(faceEachOther({ r: 2, c: 3 }, { r: 0, c: 1 }), { a: 'left', b: 'right' });
  assert.deepEqual(faceEachOther({ r: 0, c: 2 }, { r: 3, c: 2 }), { a: 'right', b: 'left' });
  assert.deepEqual(faceEachOther({ r: 3, c: 2 }, { r: 0, c: 2 }), { a: 'right', b: 'left' });
  // shared meeting cell, pushed apart sideways (fractional columns)
  assert.deepEqual(faceEachOther({ c: 2.24 }, { c: 1.76 }), { a: 'left', b: 'right' });
  // every level's start: A looks toward B and B toward A
  for (const lv of LEVELS) {
    const p = parseBoard(lv.board);
    const f = faceEachOther(p.a, p.b);
    if (p.b.c > p.a.c) assert.deepEqual(f, { a: 'right', b: 'left' });
    else if (p.b.c < p.a.c) assert.deepEqual(f, { a: 'left', b: 'right' });
    else assert.deepEqual(f, { a: 'right', b: 'left' });
  }
  // walking: face the way of the step; up / down keeps the facing
  assert.equal(walkFacing({ r: 0, c: 0 }, { r: 0, c: 1 }, 'left'), 'right');
  assert.equal(walkFacing({ r: 0, c: 1 }, { r: 0, c: 0 }, 'right'), 'left');
  assert.equal(walkFacing({ r: 0, c: 1 }, { r: 1, c: 1 }, 'left'), 'left');
  assert.equal(walkFacing({ r: 1, c: 1 }, { r: 0, c: 1 }, 'right'), 'right');
});

// Minimal stand-in for document / elements (enough for createDino).
function fakeDocument() {
  class FakeEl {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.className = '';
      this.children = [];
      this.dataset = {};
      this.listeners = {};
      const vars = {};
      this.style = { setProperty: (k, v) => { vars[k] = String(v); }, getPropertyValue: (k) => vars[k] || '' };
      const self = this;
      this.classList = {
        add: (c) => { if (!self.has(c)) self.className = `${self.className} ${c}`.trim(); },
        remove: (c) => { self.className = self.className.split(/\s+/).filter((x) => x && x !== c).join(' '); },
        toggle: (c, on) => { if (on === undefined ? !self.has(c) : on) self.classList.add(c); else self.classList.remove(c); },
        contains: (c) => self.has(c),
      };
    }
    has(c) { return this.className.split(/\s+/).includes(c); }
    appendChild(e) { this.children.push(e); e.parent = this; return e; }
    append(...es) { for (const e of es) this.appendChild(e); }
    remove() { if (this.parent) this.parent.children = this.parent.children.filter((e) => e !== this); this.parent = null; }
    setAttribute(k, v) { (this.attrs = this.attrs || {})[k] = String(v); }
    set innerHTML(v) { this.children = []; }
    get innerHTML() { return ''; }
    findAll(cls) {
      const out = [];
      for (const ch of this.children) {
        if (ch.has(cls)) out.push(ch);
        out.push(...ch.findAll(cls));
      }
      return out;
    }
    addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
    fire(type) { for (const fn of this.listeners[type] || []) fn({ type }); }
    find(cls) {
      for (const ch of this.children) {
        if (ch.has(cls)) return ch;
        const deep = ch.find(cls);
        if (deep) return deep;
      }
      return null;
    }
  }
  return { createElement: (tag) => new FakeEl(tag), createElementNS: (ns, tag) => new FakeEl(tag) };
}

test('dino sticker: falls back to the round dino when the art cannot load', () => {
  const doc = fakeDocument();
  const d = createDino(doc, 'a', 'trex', { facing: 'left' });
  assert.ok(d.has('dino') && d.has('dino-a'));
  const img = d.find('dino-img');
  assert.ok(img, 'no <img>');
  assert.equal(img.tagName, 'IMG');
  assert.equal(img.src, 'assets/dinos/trex.webp');
  assert.ok(d.find('dino-shadow'), 'no shadow under the feet');
  assert.equal(d.has('face-left'), true);
  assert.equal(d.has('no-art'), false, 'fallback before any error');
  img.fire('error');
  assert.equal(d.has('no-art'), true, 'fallback after a load error');
  const round = d.find('dino-round');
  assert.ok(round, 'no round dino');
  assert.equal(round.children.filter((e) => e.has('eye')).length, 2, 'round dino has two eyes');
  // no sticker name at all: round dino right away
  const none = createDino(doc, 'b', null);
  assert.equal(none.has('no-art'), true);
  assert.equal(none.find('dino-img'), null);
  assert.equal(none.has('face-left'), true, 'B faces left by default');
  // facing can change (walking)
  setFacing(d, 'right');
  assert.equal(d.has('face-left'), false);
  assert.equal(d.dataset.facing, 'right');
  const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  assert.ok(css.includes('.dino.no-art .dino-round { display: block; }'), 'style.css shows the round dino on no-art');
  assert.ok(css.includes('.dino.no-art .dino-art { display: none; }'), 'style.css hides the broken sticker');
});

// ---- locked lanes / lit lines ----
// Builds a BoardView on the fake document (view.js draws with the global one;
// it stays set until the end of these checks).
function makeView(levelNo, lang = 'en') {
  const doc = fakeDocument();
  globalThis.document = doc;
  const game = new Game(LEVELS[levelNo - 1].board);
  const root = doc.createElement('div');
  const view = new BoardView(root, game, { onArrow() {}, onLocked() {} }, (k, v) => t(lang, k, v), {}, { lockNote: showLockNote(levelNo) });
  return { view, root, game };
}

// Plays the clear show of a level (sample answer) and skips to the end.
function playLevelMeet(levelNo, opts) {
  const { view, root, game } = makeView(levelNo);
  for (const mv of parseSolution(LEVELS[levelNo - 1].solution)) game.shift(mv);
  const path = game.path();
  const show = view.playMeet(path, opts);
  show.skip();
  return { view, root, path };
}

test('clear show: every era sprouts its own plants on the path, dinos meet, big heart; reduced only lights', () => {
  const seen = {};
  for (const [levelNo, era] of [[1, 'triassic'], [7, 'jurassic'], [14, 'cretaceous']]) {
    const { view, root, path } = playLevelMeet(levelNo, { era });
    const sprouts = root.findAll('sprout');
    assert.ok(sprouts.length >= path.length * MEET.sproutMin && sprouts.length <= path.length * MEET.sproutMax, `level ${levelNo}: ${sprouts.length} sprouts`);
    assert.ok(sprouts.every((s) => s.has('still')), 'skip: sprouts drawn still');
    const kinds = new Set(sprouts.map((s) => ['fern', 'grass', 'flower'].find((k) => s.has(k))));
    for (const k of kinds) assert.ok(bloomKinds(era).includes(k), `${era}: ${k}`);
    seen[era] = [...kinds].sort().join();
    for (const p of path) {
      const n = sprouts.filter((s) => Number(s.style.getPropertyValue('--r')) === p.r && Number(s.style.getPropertyValue('--c')) === p.c).length;
      assert.ok(n >= MEET.sproutMin && n <= MEET.sproutMax, `cell ${p.r},${p.c}: ${n} sprouts`);
    }
    assert.ok(root.find('heart') && root.find('heart').has('big'), 'big heart');
    assert.equal(view.dinos.a.has('running'), false, 'stopped running');
    assert.equal(root.findAll('pathcell').length, path.length, 'path cells lit');
  }
  assert.equal(seen.triassic, 'fern');
  assert.equal(seen.cretaceous, 'flower');
  assert.notEqual(seen.triassic, seen.cretaceous);
  // the animated heart bursts with small hearts
  const { view: v2 } = playLevelMeet(1, { era: 'triassic' });
  v2.heart.remove();
  v2.heart = null;
  v2.showHeart(null, true);
  assert.equal(v2.heart.findAll('heart-bit').length, MEET.heartBits);
  assert.ok(MEET.heartBits >= 3 && MEET.heartBits <= 4);
  // reduced motion: the path lights, nothing else
  const { view: v3, root: r3, path: p3 } = playLevelMeet(14, { era: 'cretaceous', reduced: true });
  assert.equal(r3.findAll('pathcell').length, p3.length, 'reduced: path cells lit');
  assert.equal(r3.findAll('sprout').length, 0, 'no sprouts with reduced motion');
  assert.equal(r3.findAll('heart').length, 0, 'no heart with reduced motion');
  assert.equal(v3.dustLayer.children.length, 0, 'no dust with reduced motion');
});

LEVELS.forEach((lv, i) => {
  test(`level ${i + 1}: one lane per locked row / column, over that line; no .lockcell`, () => {
    const { view, root, game } = makeView(i + 1);
    view.hideLockNote();
    const p = game.puzzle;
    const want = [];
    for (let k = 0; k < p.n; k++) if (k === p.a.r || k === p.b.r) want.push(`r${k}`);
    for (let k = 0; k < p.n; k++) if (k === p.a.c || k === p.b.c) want.push(`c${k}`);
    const lanes = root.findAll('lane');
    assert.equal(lanes.length, want.length, 'lanes = locked rows + locked columns');
    assert.deepEqual(lanes.map((d) => `${d.dataset.type}${d.dataset.index}`).sort(), want.sort());
    assert.deepEqual(lockLanes(p).map((l) => `${l.type}${l.index}`).sort(), want.sort());
    for (const d of lanes) {
      const index = Number(d.dataset.index);
      const r = Number(d.style.getPropertyValue('--r'));
      const c = Number(d.style.getPropertyValue('--c'));
      if (d.dataset.type === 'r') {
        assert.ok(d.has('row') && !d.has('col'));
        assert.deepEqual([r, c], [index, 0], 'row lane starts at the left edge of its row');
      } else {
        assert.ok(d.has('col') && !d.has('row'));
        assert.deepEqual([r, c], [0, index], 'column lane starts at the top edge of its column');
        assert.equal(d.style.getPropertyValue('mask-image'), '', 'column lanes are not masked');
      }
      assert.equal(d.style.getPropertyValue('mask-image'), laneMask(p, { type: d.dataset.type, index }));
    }
    assert.equal(root.findAll('lockcell').length, 0, '.lockcell is drawn');
    assert.ok(view.field.findAll('lanes').length === 1, 'lanes are inside the field (under the dinos)');
    assert.equal(root.findAll('glow').length, 0, 'nothing lit at start');
  });
});

test('row lanes leave out the cells of locked columns (crossings are not twice as dark)', () => {
  const p = parseBoard(LEVELS[0].board); // A(0,3) B(2,0): rows 0, 2 / columns 0, 3
  assert.equal(laneMask(p, { type: 'r', index: 0 }),
    'linear-gradient(to right, transparent 0% 25%, #000 25% 50%, #000 50% 75%, transparent 75% 100%)');
  assert.equal(laneMask(p, { type: 'c', index: 0 }), '');
  const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  assert.ok(!css.includes('.lockcell'), 'style.css still has .lockcell');
  assert.ok(/@media \(hover: hover\) \{\s*\.field \.glow\.hover \{ display: block; \}/.test(css), 'mouse light only with hover');
  assert.ok(css.includes('.field .glow.hover { display: none; }'));
  assert.equal(LANES.dark, 0.16);
  assert.equal(LANES.stripe, 0.06);
  assert.equal(LANES.flashDark, 0.28);
  assert.equal(LANES.flashMs, 300);
  assert.equal(LANES.light, 0.18);
});

test('lit lines: only the movable row / column through the cell', () => {
  for (const lv of LEVELS) {
    const p = parseBoard(lv.board);
    for (let r = 0; r < p.n; r++) {
      for (let c = 0; c < p.n; c++) {
        const got = liftLines(p, { r, c });
        const want = [];
        if (!isLocked(p, 'r', r)) want.push({ type: 'r', index: r });
        if (!isLocked(p, 'c', c)) want.push({ type: 'c', index: c });
        assert.deepEqual(got, want, `${lv.board} cell ${r},${c}`);
        for (const l of got) assert.equal(isLocked(p, l.type, l.index), false);
      }
    }
  }
  const p = parseBoard(LEVELS[0].board);
  assert.deepEqual(liftLines(p, { r: 1, c: 1 }), [{ type: 'r', index: 1 }, { type: 'c', index: 1 }]);
  assert.deepEqual(liftLines(p, { r: 0, c: 1 }), [{ type: 'c', index: 1 }]);
  assert.deepEqual(liftLines(p, { r: 0, c: 0 }), []);
  assert.deepEqual(liftLines(p, null), []);
  // the view never lights a locked line, and clears on release / after the clear
  const { view, root } = makeView(1);
  view.hideLockNote();
  view.setLift('press', [{ type: 'r', index: 0 }, { type: 'c', index: 1 }]);
  assert.deepEqual(root.findAll('glow').map((d) => `${d.dataset.type}${d.dataset.index}`), ['c1']);
  assert.ok(root.findAll('glow')[0].has('press'));
  view.setLift('press', []);
  assert.equal(root.findAll('glow').length, 0);
  view.setLift('hover', liftLines(view.game.puzzle, { r: 1, c: 1 }));
  assert.equal(root.findAll('hover').length, 2);
  view.liftOn = false;
  view.setLift('hover', [{ type: 'r', index: 1 }]);
  assert.equal(root.findAll('glow').length, 0);
});

test('lit lines and the clear wave use different classes (.glow vs .lift)', () => {
  const { view, root } = makeView(1);
  view.hideLockNote();
  view.setLift('press', [{ type: 'r', index: 1 }]);
  view.setLift('hover', [{ type: 'c', index: 1 }]);
  const glows = root.findAll('glow');
  assert.equal(glows.length, 2);
  for (const g of glows) assert.ok(!g.has('lift') && !g.has('tile'), 'a lit line looks like a wave tile');
  assert.equal(root.findAll('tile').filter((d) => d.has('glow')).length, 0, '.tile got the lit-line class');
  // the wave bounces a tile with .lift: it does not count as (or touch) a lit line
  const tile = root.findAll('tile').find((d) => !d.has('ghost'));
  view.liftCell({ r: Number(tile.dataset.r), c: Number(tile.dataset.c) });
  assert.ok(tile.has('lift') && !tile.has('glow'));
  assert.equal(root.findAll('glow').length, 2, 'the wave changed the lit lines');
  assert.ok(root.findAll('lift').every((d) => d.has('tile') || d.has('dino')), 'something other than a tile / dino has .lift');
  const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  assert.ok(!/\.field \.lift\b/.test(css), 'style.css still styles .field .lift (it would hit the wave tiles)');
});

test('locked line: the lane darkens for a moment', () => {
  const { view, root } = makeView(1);
  view.hideLockNote();
  view.shake('r', 0);
  const lanes = root.findAll('lane');
  assert.deepEqual(lanes.filter((d) => d.has('flash')).map((d) => `${d.dataset.type}${d.dataset.index}`), ['r0']);
});

test('"locked" note next to the lock marks on level 1 only; gone after the first shift', () => {
  for (let i = 1; i <= LEVELS.length; i++) {
    const { view, root, game } = makeView(i, 'ja');
    const notes = root.findAll('lock-note');
    if (i === 1) {
      assert.equal(notes.length, lockLanes(game.puzzle).length, 'one note per locked line');
      for (const d of notes) {
        assert.equal(d.textContent, 'うごかない');
        assert.equal(d.has('gone'), false);
      }
      view.animate({ type: 'c', index: 1, dir: 1 }, { ms: 0 });
      assert.ok(notes.every((d) => d.has('gone')), 'note stays after the first shift');
    } else {
      assert.equal(notes.length, 0, `level ${i} shows the note`);
    }
    view.hideLockNote();
  }
  assert.equal(t('en', 'lockNote'), 'locked');
  assert.equal(t('ja', 'lockNote'), 'うごかない');
  assert.equal(LANES.lockNoteMs, 3000);
});

// ---- title picture: the tiny board ----
// A clock that only moves when told (timers run in time order).
function fakeClock() {
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  return {
    now: () => now,
    setTimeout: (fn, ms) => { const id = nextId++; timers.set(id, { fn, at: now + ms }); return id; },
    clearTimeout: (id) => timers.delete(id),
    pending: () => timers.size,
    advance(ms) {
      const end = now + ms;
      for (;;) {
        let id = null;
        for (const [k, v] of timers) if (v.at <= end && (id === null || v.at < timers.get(id).at)) id = k;
        if (id === null) break;
        const { fn, at } = timers.get(id);
        timers.delete(id);
        now = at;
        fn();
      }
      now = end;
    },
  };
}

function makeTitle(reduced) {
  const doc = fakeDocument();
  globalThis.document = doc;
  const root = doc.createElement('div');
  const clock = fakeClock();
  const tb = new TitleBoard(root, { a: 'coelophysis', b: 'plateosaurus' }, { reduced, clock });
  return { tb, root, clock };
}
const tileSet = (root) => root.findAll('tile').filter((d) => !d.has('ghost'))
  .map((d) => `${d.dataset.r},${d.dataset.c}`).sort();

test('shiftGrid is the board.js shift (same result as shiftCells on square boards)', () => {
  for (const lv of LEVELS) {
    const p = parseBoard(lv.board);
    for (const type of ['r', 'c']) {
      for (let i = 0; i < p.n; i++) {
        for (const dir of [1, -1]) {
          const mv = { type, index: i, dir };
          assert.deepEqual(shiftGrid(p.cells, p.n, p.n, mv), shiftCells(p.cells, p.n, mv), `${lv.board} ${formatMove(mv)}`);
        }
      }
    }
    assert.deepEqual(gridPath(p.cells, p.n, p.n, p.a, p.b), findPath(p.cells, p.n, p.a, p.b));
  }
  // non-square: a column of 2 wraps over 2 rows, a row of 5 over 5 columns
  assert.deepEqual(shiftGrid([1, 0, 0, 0, 0, 0, 0, 1, 0, 0], 2, 5, { type: 'c', index: 2, dir: -1 }), [1, 0, 1, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(shiftGrid([1, 0, 0, 0, 0, 0, 0, 0, 0, 0], 2, 5, { type: 'r', index: 0, dir: -1 }), [0, 0, 0, 0, 1, 0, 0, 0, 0, 0]);
});

test('title board: 2 rows x 5, middle of the top row is sea; the slide up connects it all', () => {
  const tb = titleBoard();
  assert.equal(tb.rows, 2);
  assert.equal(tb.cols, 5);
  assert.equal(tb.cells.length, 10);
  assert.deepEqual(tb.a, { r: 0, c: 0 });
  assert.deepEqual(tb.b, { r: 0, c: 4 });
  assert.deepEqual(tb.cells.slice(0, 5), [1, 1, 0, 1, 1], 'top row: land land sea land land');
  assert.equal(tb.cells[5 + 2], 1, 'bottom row middle is land');
  assert.equal(gridPath(tb.cells, 2, 5, tb.a, tb.b), null, 'connected at the start');
  const { up, down } = titleMoves();
  assert.deepEqual(up, { type: 'c', index: 2, dir: -1 });
  // the main rule: the column is movable (no dino on it), the dinos' row / columns are not
  assert.equal(isLocked(tb, 'c', up.index), false);
  assert.equal(isLocked(tb, 'r', 0), true);
  const after = shiftGrid(tb.cells, 2, 5, up);
  assert.deepEqual(after.slice(0, 5), [1, 1, 1, 1, 1], 'top row all land after the slide');
  assert.equal(after[5 + 2], 0, 'the sea went down to the bottom row');
  const path = gridPath(after, 2, 5, tb.a, tb.b);
  assert.deepEqual(path, [0, 1, 2, 3, 4].map((c) => ({ r: 0, c })));
  assert.deepEqual(shiftGrid(after, 2, 5, down), tb.cells, 'slide down: back to the start');
  assert.equal(TITLE_BOARD.unitPx, 64);
  assert.equal(TITLE_BOARD.waitMs, 1200);
  assert.equal(TITLE_BOARD.holdMs, 1800);
  assert.equal(TITLE_BOARD.lowerOpacity, 0.5);
});

test('title board view: slides up, lights, heart, holds, slides back, loops; no sound', () => {
  const { tb, root, clock } = makeTitle(false);
  assert.deepEqual(tileSet(root), ['0,0', '0,1', '0,3', '0,4', '1,2']);
  assert.equal(root.findAll('dino').length, 2);
  assert.ok(root.findAll('veil').length === 1, 'the lower row is faint');
  assert.equal(root.style.getPropertyValue('--tb-lower'), '0.5');
  assert.equal(root.style.getPropertyValue('--tb-max'), '64px');
  tb.start();
  clock.advance(TITLE_BOARD.waitMs - 1);
  assert.deepEqual(tileSet(root), ['0,0', '0,1', '0,3', '0,4', '1,2'], 'moved before the wait');
  clock.advance(1);
  assert.deepEqual(tileSet(root), ['0,0', '0,1', '0,2', '0,3', '0,4'], 'top row all land after the slide');
  const moving = root.findAll('tile').filter((d) => Number(d.dataset.c) === 2);
  assert.ok(moving.length && moving.every((d) => d.style.transition.includes(`${LAYOUT.animMs}ms`)), 'same speed as a shift');
  assert.ok(moving[0].style.transition.includes(LAYOUT.shiftEase.join(', ')), 'same overshoot as a shift');
  clock.advance(1000);
  assert.equal(root.findAll('pathcell').length, 5, 'path lit');
  assert.equal(root.findAll('heart').length, 1, 'heart shown');
  clock.advance(TITLE_BOARD.holdMs);
  assert.equal(root.findAll('heart').length, 0, 'heart gone when apart');
  assert.equal(root.findAll('pathcell').length, 0);
  assert.deepEqual(tileSet(root), ['0,0', '0,1', '0,3', '0,4', '1,2'], 'back to the start');
  assert.ok(tb.pending() > 0, 'the loop goes on');
  clock.advance(TITLE_BOARD.waitMs + LAYOUT.animMs);
  assert.deepEqual(tileSet(root), ['0,0', '0,1', '0,2', '0,3', '0,4'], 'second round');
});

test('title board: reduced motion shows the connected picture and starts no timers', () => {
  const { tb, root, clock } = makeTitle(true);
  tb.start();
  assert.deepEqual(tileSet(root), ['0,0', '0,1', '0,2', '0,3', '0,4']);
  assert.equal(root.findAll('pathcell').length, 5);
  assert.ok(root.findAll('pathcell').every((d) => d.has('still')));
  assert.equal(root.findAll('heart').length, 1);
  assert.ok(root.find('heart').has('still'));
  assert.equal(clock.pending(), 0, 'timers with reduced motion');
  assert.equal(tb.pending(), 0);
  clock.advance(60000);
  assert.deepEqual(tileSet(root), ['0,0', '0,1', '0,2', '0,3', '0,4'], 'it moved');
});

test('title board: leaving the title stops the loop (no timers left)', () => {
  for (const wait of [0, TITLE_BOARD.waitMs + 50, TITLE_BOARD.waitMs + 600, 5000]) {
    const { tb, root, clock } = makeTitle(false);
    tb.start();
    clock.advance(wait);
    tb.stop();
    assert.equal(clock.pending(), 0, `timers left after stop at ${wait} ms`);
    const before = tileSet(root);
    clock.advance(20000);
    assert.deepEqual(tileSet(root), before, 'moved after stop');
    tb.start();
    assert.equal(clock.pending(), 0, 'restarted after stop');
  }
  // main.js: the title screen hands stop() to show() as its cleanup
  const src = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(/show\('title', node, \(\) => mini\.stop\(\)\)/.test(src), 'main.js does not stop the title loop');
  assert.ok(src.includes("{ reduced: reducedMotion() }"), 'main.js does not pass reduced motion');
  assert.ok(!/title-land/.test(src), 'old green bar still in main.js');
  const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  assert.ok(!css.includes('.title-land'), 'old green bar still in style.css');
});

// ---- drift map ----
test('drift map stage: 1 + eras fully cleared in order', () => {
  assert.equal(STAGE_COUNT, 4);
  const upTo = (n) => { const c = {}; for (let i = 1; i <= n; i++) c[i] = true; return c; };
  assert.equal(driftStage({}), 1);
  assert.equal(driftStage(undefined), 1);
  assert.equal(driftStage(upTo(5)), 1);
  assert.equal(driftStage(upTo(6)), 2, 'Triassic (1-6) all cleared');
  assert.equal(driftStage(upTo(12)), 2);
  assert.equal(driftStage(upTo(13)), 3, 'Jurassic (7-13) too');
  assert.equal(driftStage(upTo(19)), 3);
  assert.equal(driftStage(upTo(20)), 4, 'all 20');
  const noTriassic = upTo(20);
  delete noTriassic[3];
  assert.equal(driftStage(noTriassic), 1, 'a later era alone does not move the map');
});

test('drift map: four stages with texts, each with a globe picture that exists', () => {
  assert.deepEqual(STAGES.map((s) => s.stage), [1, 2, 3, 4]);
  const want = {
    en: ['Triassic · 230 million years ago', 'Jurassic · 170 million years ago', 'Cretaceous · 90 million years ago', 'Today'],
    ja: ['三畳紀・2億3000万年前', 'ジュラ紀・1億7000万年前', '白亜紀・9000万年前', 'いま'],
  };
  for (const lang of LANGS) assert.deepEqual(STAGES.map((s) => t(lang, s.key)), want[lang], lang);
  for (const st of STAGES) {
    const url = globeUrl(st.stage);
    assert.equal(url, `assets/globe/globe-${st.stage}.webp`);
    assert.ok(existsSync(new URL(`../${url}`, import.meta.url)), `${url} is missing`);
    // a real WebP picture (RIFF....WEBP), not an empty / broken file
    const head = readFileSync(new URL(`../${url}`, import.meta.url)).subarray(0, 12);
    assert.equal(head.toString('latin1', 0, 4), 'RIFF', `${url} is not a WebP`);
    assert.equal(head.toString('latin1', 8, 12), 'WEBP', `${url} is not a WebP`);
  }
  assert.equal(easeInOut(0), 0);
  assert.equal(easeInOut(1), 1);
  assert.equal(easeInOut(0.5), 0.5);
  assert.ok(easeInOut(0.1) < 0.1 && easeInOut(0.9) > 0.9, 'slow start and slow stop');
});

// Fake clock with animation frames (16 ms) for the drift.
function driftClock() {
  const c = fakeClock();
  return { ...c, frame: (fn) => c.setTimeout(fn, 16), cancelFrame: (id) => c.clearTimeout(id) };
}
const turnDeg = (m) => parseFloat(m.el.style.getPropertyValue('--globe-turn'));

test('drift map: turn at k: old globe 0 -> 90 deg, then the new one -90 -> 0 deg, slow in / out', () => {
  assert.deepEqual(turnAt(0), { next: false, deg: 0 });
  assert.deepEqual(turnAt(1), { next: true, deg: 0 });
  assert.equal(turnAt(0.25).next, false);
  assert.ok(turnAt(0.25).deg > 0 && turnAt(0.25).deg < 90);
  assert.equal(turnAt(0.75).next, true);
  assert.ok(turnAt(0.75).deg < 0 && turnAt(0.75).deg > -90);
  assert.ok(turnAt(0.05).deg < 0.05 * 180, 'slow start');
  for (let k = 0; k <= 1; k += 0.01) assert.ok(Math.abs(turnAt(k).deg) <= 90, `past edge-on at ${k}`);
});

test('drift map: turns once from the old globe to the new (1.2 s), picture swapped edge-on, caption changes; no timers after', () => {
  const doc = fakeDocument();
  const clock = driftClock();
  let drifts = 0;
  const m = new DriftMap(doc, { stage: 2, from: 1, t: (k) => t('ja', k), clock, onDrift: () => drifts++ });
  assert.equal(m.caption.textContent, '三畳紀・2億3000万年前', 'old stage first');
  assert.equal(m.img.tagName, 'IMG');
  assert.equal(m.img.src, 'assets/globe/globe-1.webp');
  assert.equal(m.preload.src, 'assets/globe/globe-2.webp', 'new picture not loaded early');
  assert.equal(turnDeg(m), 0);
  assert.ok(m.el.find('globe'), 'no globe box');
  assert.equal(m.start(), true);
  clock.advance(DRIFT.delayMs - 1);
  assert.equal(drifts, 0, 'turned before the old globe was seen');
  clock.advance(1);
  assert.equal(drifts, 1, '"zuzutt" when the turn begins');
  assert.ok(m.el.has('drifting'));
  clock.advance(DRIFT.ms * 0.3);
  assert.equal(m.img.src, 'assets/globe/globe-1.webp', 'swapped before edge-on');
  assert.ok(turnDeg(m) > 0 && turnDeg(m) < 90, `not turning (${turnDeg(m)})`);
  assert.equal(m.caption.textContent, '三畳紀・2億3000万年前');
  clock.advance(DRIFT.ms * 0.4);
  assert.equal(m.img.src, 'assets/globe/globe-2.webp', 'not swapped after edge-on');
  assert.ok(turnDeg(m) < 0 && turnDeg(m) > -90, `not turning back (${turnDeg(m)})`);
  clock.advance(DRIFT.ms * 0.3 + 20);
  assert.equal(m.img.src, 'assets/globe/globe-2.webp');
  assert.equal(turnDeg(m), 0, 'not facing front at the end');
  assert.equal(m.caption.textContent, 'ジュラ紀・1億7000万年前');
  assert.equal(m.el.dataset.stage, '2');
  assert.ok(!m.el.has('drifting'));
  assert.ok(m.el.has('arrived'));
  assert.equal(m.pending(), 0);
  assert.equal(clock.pending(), 0);
  assert.equal(m.start(), false, 'a second turn');
  assert.equal(DRIFT.ms, 1200);
  assert.equal(DRIFT.delayMs, 450);
  // ?map=N / no `from`: that stage's globe, no turn, no timers
  for (const s of [1, 2, 3, 4]) {
    const g = new DriftMap(doc, { stage: s, t: (k) => t('ja', k), clock });
    assert.equal(g.img.src, `assets/globe/globe-${s}.webp`);
    assert.equal(g.caption.textContent, t('ja', `mapStage${s}`));
    assert.equal(g.start(), false);
    assert.equal(g.preload, null);
  }
  // the ending: today's globe, small
  const still = new DriftMap(doc, { stage: 4, t: (k) => t('en', k), clock, small: true });
  assert.equal(still.start(), false);
  assert.equal(clock.pending(), 0);
  assert.ok(still.el.has('small'));
  assert.equal(still.img.src, 'assets/globe/globe-4.webp');
  assert.equal(still.caption.textContent, 'Today');
  // reduced motion: switches at once (no turn), still says "zuzutt"
  let r = 0;
  const red = new DriftMap(doc, { stage: 3, from: 2, t: (k) => t('en', k), clock, reduced: true, onDrift: () => r++ });
  assert.equal(red.start(), true);
  assert.equal(clock.pending(), 0, 'timers with reduced motion');
  assert.equal(red.caption.textContent, 'Cretaceous · 90 million years ago');
  assert.equal(red.img.src, 'assets/globe/globe-3.webp');
  assert.equal(turnDeg(red), 0);
  assert.equal(r, 1);
  // leaving mid-drift stops it
  for (const wait of [0, DRIFT.delayMs + 300]) {
    const s = new DriftMap(doc, { stage: 4, from: 1, clock });
    s.start();
    clock.advance(wait);
    s.stop();
    assert.equal(clock.pending(), 0, `timers left after stop at ${wait} ms`);
  }
});

test('drift map: mapSeen saved (1-4), broken values -> 1; main.js drifts only to a stage not seen', () => {
  assert.equal(emptySave().mapSeen, 1);
  const st = fakeStorage();
  const d = loadSave(st);
  assert.equal(d.mapSeen, 1);
  d.mapSeen = 3;
  writeSave(st, d);
  assert.equal(loadSave(st).mapSeen, 3);
  for (const bad of ['0', '5', '2.5', '"2"', 'null', '[]', '{}']) {
    assert.equal(loadSave(fakeStorage({ [SAVE_KEY]: `{"mapSeen":${bad}}` })).mapSeen, 1, bad);
  }
  assert.equal(loadSave(fakeStorage({ [SAVE_KEY]: '{"mapSeen":4}' })).mapSeen, STAGE_COUNT);
  const src = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(/if \(!params\.map && stage > save\.mapSeen\) \{\s*from = save\.mapSeen;\s*save\.mapSeen = stage;\s*persist\(\);/.test(src), 'main.js: mapSeen not saved when the drift plays');
  assert.ok(src.includes("show('levels', node, () => map.stop());"), 'main.js: the drift is not stopped when leaving');
  assert.ok(src.includes('onDrift: () => sound.drift()'), 'main.js: no "zuzutt"');
  assert.ok(src.includes('new DriftMap(document, { stage: STAGE_COUNT, t, small: true })'), 'main.js: no small map on the ending');
  const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  // level select: globe left / buttons right, stacked on narrow portrait screens
  assert.ok(src.includes("h('div', { class: 'levels-body' }, [map.el, groups])"), 'main.js: globe and buttons not side by side');
  assert.ok(/\.levels-body \{[^}]*display: flex;[^}]*align-items: center;/.test(css), 'style.css: globe and buttons not centered vertically');
  assert.ok(css.includes('--globe: min(230px, 40dvh);'), 'style.css: globe size');
  assert.ok(/@media \(max-width: 719px\) \{[^@]*--globe: 160px;[^@]*\.levels-body \{ flex-direction: column;/.test(css), 'style.css: globe not on top on narrow screens');
  assert.ok(css.includes('transform: rotateY(var(--globe-turn, 0deg));'), 'style.css: globe does not turn');
  assert.ok(/\.drift-map\.small \{ --globe-size: min\(120px/.test(css), 'style.css: small ending globe');
  // no map box behind the globe any more
  assert.ok(!/\.drift-map \{[^}]*background/.test(css), 'style.css: a background behind the globe');
  assert.ok(!css.includes('--map-sea'), 'style.css: old map colors');
  assert.ok(SOUND.drift > 0 && SOUND.drift <= SOUND.shift, '"zuzutt" is quiet');
  assert.ok(SOUND.driftPitch < SOUND.colPitch, '"zuzutt" is low');
});
delete globalThis.document;

// ---- all clear ----
test('all cleared / all perfect', () => {
  const d = emptySave();
  for (let i = 1; i <= 19; i++) recordClear(d, i, 1, 1);
  assert.equal(allCleared(d, 20), false);
  recordClear(d, 20, 9, 7);
  assert.equal(allCleared(d, 20), true);
  assert.equal(allPerfect(d, 20), false);
  recordClear(d, 20, 7, 7);
  assert.equal(allPerfect(d, 20), true);
});

// ---- sound ----
function fakeAudio() {
  const log = { made: 0, started: 0, stopped: 0, freqs: [] };
  const param = (onSet) => ({
    value: 0,
    setValueAtTime(v) { if (onSet) onSet(v); }, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {},
  });
  const node = (osc) => ({
    gain: param(), frequency: param(osc ? (v) => log.freqs.push(v) : null), Q: param(), type: '', buffer: null, loop: false,
    connect() {}, start() { log.started++; }, stop() { log.stopped++; },
  });
  class Ctx {
    constructor() {
      log.made++;
      this.currentTime = 0;
      this.sampleRate = 8000;
      this.state = 'suspended';
      this.destination = {};
    }
    resume() { this.state = 'running'; }
    createGain() { return node(); }
    createOscillator() { return node(true); }
    createBiquadFilter() { return node(); }
    createBufferSource() { return node(); }
    createBuffer(ch, len) { const d = new Float32Array(len); return { getChannelData: () => d }; }
  }
  return { Ctx, log };
}

test('sound ON/OFF is saved; ON by default; broken value means ON', () => {
  assert.equal(emptySave().sound, true);
  const st = fakeStorage();
  const d = loadSave(st);
  assert.equal(d.sound, true);
  d.sound = false;
  writeSave(st, d);
  assert.equal(loadSave(st).sound, false);
  d.sound = true;
  writeSave(st, d);
  assert.equal(loadSave(st).sound, true);
  assert.equal(loadSave(fakeStorage({ [SAVE_KEY]: '{"sound":"no"}' })).sound, true);
});

test('sound works without AudioContext (node) and never throws', () => {
  assert.equal(typeof globalThis.AudioContext, 'undefined');
  const s = new Sound();
  assert.equal(s.available, false);
  const calls = (x) => {
    x.unlock();
    x.setAmbient(true);
    x.shift('r'); x.shift('c'); x.undo('r'); x.locked();
    x.snap('r'); x.snap('c'); x.rewind('r');
    for (let i = 0; i < 8; i++) x.pathNote(i);
    x.meet(); x.fanfare(); x.click(); x.drift();
    x.setEnabled(false); x.setEnabled(true);
    x.setAmbient(false);
  };
  calls(s);
  const broken = new Sound({ AudioCtor: function Broken() { throw new Error('no audio'); } });
  calls(broken);
  assert.equal(broken.ctx, null);
});

test('sound: nothing before the first tap, then plays; OFF also stops the waves', () => {
  const { Ctx, log } = fakeAudio();
  const s = new Sound({ AudioCtor: Ctx });
  s.setAmbient(true);
  s.shift('r');
  assert.equal(log.made, 0, 'AudioContext made before a tap');
  assert.equal(log.started, 0);
  s.unlock(); // first tap
  assert.equal(log.made, 1);
  assert.equal(s.ctx.state, 'running');
  assert.ok(s.ambient, 'ambient waves start on the play screen');
  const before = log.started;
  s.shift('c');
  assert.ok(log.started > before, 'shift sound plays');
  s.setEnabled(false);
  assert.equal(s.ambient, null, 'ambient stops when OFF');
  const off = log.started;
  s.shift('r'); s.meet(); s.click();
  s.snap('r'); s.fanfare(); s.rewind('c'); s.drift();
  assert.equal(log.started, off, 'no sound while OFF');
  s.setEnabled(true);
  assert.ok(s.ambient, 'ambient back when ON again');
  s.unlock();
  assert.equal(log.made, 1, 'one AudioContext only');
  const offAtStart = new Sound({ enabled: false, AudioCtor: Ctx });
  offAtStart.unlock();
  assert.equal(offAtStart.ctx, null, 'OFF: no AudioContext on tap');
  assert.ok(SOUND.master > 0 && SOUND.master <= 0.5, 'master volume is modest');
  assert.ok(Math.abs(scaleFreq(0) - 523.25) < 0.01);
  assert.ok(Math.abs(scaleFreq(7) - 1046.5) < 0.01, 'one octave up after 7 notes');
  assert.ok(scaleFreq(2) > scaleFreq(1) && scaleFreq(1) > scaleFreq(0));
});

// ---- land joining a dino's island ("pop") ----
// joinedCells from a board text and a move (dinos from the text).
const joinedFor = (text, mv) => {
  const p = parseBoard(text);
  return joinedCells(p.cells, p.n, parseMove(mv), p.a, p.b);
};

test('island: land joined up / down / left / right, with steps from the start', () => {
  const p = parseBoard('A#.. / .##. / #... / ...B');
  const isl = islandOf(p.cells, 4, p.a);
  assert.deepEqual([...isl.entries()].sort((x, y) => x[0] - y[0]), [[0, 0], [1, 1], [5, 2], [6, 3]]);
  assert.equal(isl.has(8), false, '(2,0) is its own island (no diagonals)');
  assert.equal(islandOf(p.cells, 4, { r: 0, c: 2 }).size, 0, 'sea has no island');
  // findPath still finds the same shortest paths
  assert.equal(findPath(p.cells, 4, p.a, { r: 1, c: 2 }).length, 4);
});

test('cellAfter follows a cell through a shift (with wrap-around)', () => {
  const n = 4;
  assert.equal(cellAfter(1 * n + 3, n, parseMove('r1+')), 1 * n + 0, 'row right wraps to the left end');
  assert.equal(cellAfter(1 * n + 0, n, parseMove('r1-')), 1 * n + 3);
  assert.equal(cellAfter(0 * n + 2, n, parseMove('c2-')), 3 * n + 2, 'column up wraps to the bottom');
  assert.equal(cellAfter(2 * n + 1, n, parseMove('c1+')), 3 * n + 1);
  assert.equal(cellAfter(2 * n + 2, n, parseMove('c1+')), 2 * n + 2, 'other cells stay');
  // the same rule as shiftCells: every cell ends where cellAfter says
  const p = parseBoard(LEVELS[19].board);
  for (const mv of legalMoves(p)) {
    const after = shiftCells(p.cells, p.n, mv);
    for (let i = 0; i < p.n * p.n; i++) assert.equal(after[cellAfter(i, p.n, mv)], p.cells[i]);
  }
});

test('pop: a moved piece of land that joins an island counts', () => {
  // (1,2) slides under (0,1): joins A's island
  assert.deepEqual(joinedFor('A#.. / ..#. / .... / ...B', 'r1-'), [{ r: 1, c: 1 }]);
  // wrapping in from the far end next to A
  assert.deepEqual(joinedFor('A... / ...# / .... / ...B', 'r1+'), [{ r: 1, c: 0 }]);
  // B's island counts too
  assert.deepEqual(joinedFor('A... / .... / #... / ...B', 'r2-'), [{ r: 2, c: 3 }]);
});

test('pop: land is followed through the move, not the board position', () => {
  // row 1 slides right: (1,2) is a new place in A's island, but the land on it
  // is the piece from (1,1), which was in the island already
  assert.deepEqual(joinedFor('A#.. / ##.. / .... / ...B', 'r1+'), []);
  // level 1, r1+: each piece of row 1 goes to a new place, still in an island
  // (B's (1,0) moves next to A: it was in an island before, so it does not count)
  assert.deepEqual(joinedFor(LEVELS[0].board, 'r1+'), []);
  assert.deepEqual(joinedFor(LEVELS[0].board, 'r1-'), []);
});

test('pop: land leaving an island shows nothing; still land does join through a bridge', () => {
  const g = new Game(LEVELS[0].board); // .##A / #.#. / B... / ....
  let before = g.cells;
  g.shift(parseMove('c2+')); // A's land breaks off
  assert.deepEqual(joinedCells(before, g.n, parseMove('c2+'), g.puzzle.a, g.puzzle.b), []);
  before = g.cells;
  g.shift(parseMove('c2-')); // back: the column and (0,1), which did not move, join A
  assert.deepEqual(joinedCells(before, g.n, parseMove('c2-'), g.puzzle.a, g.puzzle.b),
    [{ r: 0, c: 2 }, { r: 0, c: 1 }, { r: 1, c: 2 }], 'nearest to A first');
  // a move that changes no island: nothing
  assert.deepEqual(joinedFor('A... / .... / .#.. / ...B', 'r2+'), []);
});

test('pop: several cells are ordered nearest to a dino first', () => {
  // column 1 slides up: (0,1) is next to A, (1,1) one step further
  assert.deepEqual(joinedFor('A... / .#.. / .#.. / ...B', 'c1-'), [{ r: 0, c: 1 }, { r: 1, c: 1 }]);
  // row 2 slides right: (2,3) is next to B, (2,2) one step further
  assert.deepEqual(joinedFor('A... / .... / .##. / ...B', 'r2+'), [{ r: 2, c: 3 }, { r: 2, c: 2 }]);
});

test('pop view: the cell bounces with a glow; reduced motion glows only; a new slide drops it', () => {
  const { view, root } = makeView(1);
  view.hideLockNote();
  assert.deepEqual(popDelays(3), [0, 40, 80]);
  assert.equal(POP.ms, 250);
  view.pop([{ r: 0, c: 1 }]);
  const tile = root.findAll('tile').find((d) => d.dataset.r === 0 && d.dataset.c === 1);
  assert.ok(tile.has('pop'), 'the tile did not bounce');
  assert.equal(root.findAll('popglow').length, 1);
  view.animate({ type: 'c', index: 1, dir: 1 }, { ms: 0 });
  assert.equal(root.findAll('popglow').length, 0, 'glow stays after the next slide');
  view.pop([{ r: 0, c: 2 }], { reduced: true });
  const t2 = root.findAll('tile').find((d) => d.dataset.r === 0 && d.dataset.c === 2);
  assert.equal(t2.has('pop'), false, 'reduced motion: no bounce');
  assert.equal(root.findAll('popglow').length, 1, 'reduced motion: the glow still shows');
  view.stopPop();
  const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  assert.ok(css.includes('.field .tile.pop { animation: none; }'), 'reduced motion keeps the bounce');
});

test('pop sound: one bright note, a little higher for more cells', () => {
  const { Ctx, log } = fakeAudio();
  const s = new Sound({ AudioCtor: Ctx });
  s.unlock();
  const before = log.started;
  s.pop(3);
  assert.ok(log.started > before, 'pop sound plays');
  s.setEnabled(false);
  const off = log.started;
  s.pop(1);
  assert.equal(log.started, off, 'no pop while OFF');
  assert.equal(popFreq(1), SOUND.popPitch);
  assert.ok(popFreq(2) > popFreq(1) && popFreq(3) > popFreq(2));
  assert.ok(popFreq(2) / popFreq(1) < 1.1, 'only a little higher');
  assert.equal(popFreq(50), popFreq(SOUND.popMaxSteps + 1), 'capped');
  new Sound().pop(2); // no AudioContext: silent
});

// ---- move melody: each move one note higher ----
const near = (a, b) => Math.abs(a - b) < 0.05;

test('move melody: do, re, mi… from C4 per move; back to do after the 7th', () => {
  const want = [261.63, 293.66, 329.63, 349.23, 392.0, 440.0, 493.88]; // C4..B4
  want.forEach((f, i) => assert.ok(near(moveNoteFreq(i + 1), f), `move ${i + 1}: ${moveNoteFreq(i + 1)}`));
  assert.ok(near(moveNoteFreq(8), want[0]), '8th move back to do');
  assert.ok(near(moveNoteFreq(9), want[1]), '9th move re');
  assert.ok(near(moveNoteFreq(15), want[0]), '15th move do again');
  assert.equal(moveNoteFreq(0), null, 'no note at 0 moves (undo back to the start)');
  assert.ok(moveNoteFreq(7) < SOUND.scaleRoot, 'below the path notes (C5 and up)');
  assert.ok(SOUND.moveNote < SOUND.shift, 'quieter than the shift sound');
  // undo: the note for the count after the undo is one note lower
  assert.ok(moveNoteFreq(2) < moveNoteFreq(3));
});

test('move melody: decisive move plays C5 only at the minimum move count', () => {
  assert.ok(near(snapNoteFreq(1, 1), 523.25), 'level 1: the first move is decisive, C5');
  assert.ok(near(snapNoteFreq(4, 4), 523.25));
  assert.equal(snapNoteFreq(5, 4), null, 'more than the minimum: only the "gachi"');
  assert.ok(near(snapNoteFreq(3, 3), scaleFreq(0)), 'C5 = the first lit path note');
});

test('move melody: the sound plays those frequencies; nothing while OFF', () => {
  const { Ctx, log } = fakeAudio();
  const s = new Sound({ AudioCtor: Ctx });
  s.unlock();
  for (let m = 1; m <= 8; m++) {
    log.freqs.length = 0;
    s.moveNote(m);
    assert.equal(log.freqs.length, 1, `one note for move ${m}`);
    assert.ok(near(log.freqs[0], moveNoteFreq(m)));
  }
  log.freqs.length = 0;
  s.moveNote(0);
  assert.equal(log.freqs.length, 0, 'no note at 0 moves');
  s.snapNote(3, 3);
  assert.ok(log.freqs.some((f) => near(f, 523.25)), 'C5 on a minimum decisive move');
  log.freqs.length = 0;
  s.snapNote(4, 3);
  assert.equal(log.freqs.length, 0, 'nothing extra above the minimum');
  s.setEnabled(false);
  const off = log.started;
  s.moveNote(1); s.snapNote(1, 1);
  assert.equal(log.started, off, 'no notes while OFF');
  new Sound().moveNote(1); // no AudioContext: silent
  new Sound().snapNote(1, 1);
});

test('move melody: main plays the note on shift and undo, not on the restart rewind', () => {
  const src = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(/sound\.shift\(anim\.type\);\s*sound\.moveNote\(game\.moves\)/.test(src), 'shift: note for the move count');
  assert.ok(/sound\.undo\(anim\.type\);\s*sound\.moveNote\(game\.moves\)/.test(src), 'undo: note for the move count');
  assert.ok(/sound\.snap\(type\); sound\.snapNote\(snapMoves, data\.min\)/.test(src), 'decisive: C5 with the "gachi"');
  const rw = src.slice(src.indexOf('function rewind()'), src.indexOf('function pump()'));
  assert.equal(rw.includes('moveNote'), false, 'rewind plays only its own sound');
});

// ---- browser modules at least parse (the whole import graph is parsed
// before evaluation, so only a SyntaxError means broken code here) ----
for (const file of ['../src/main.js', '../src/view.js', '../src/input.js', '../src/sound.js', '../src/meet.js', '../src/eras.js', '../src/drift-map.js']) {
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
