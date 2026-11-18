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
  allCleared, allPerfect,
} from '../src/storage.js';
import { STRINGS, LANGS, t, detectLang } from '../src/i18n.js';
import { parseParams } from '../src/params.js';
import { meetPath, meetStops, walkRoutes, meetSchedule } from '../src/meet.js';
import { ERAS, eraOf, isEraStart, eraCssVars } from '../src/eras.js';
import { Sound, SOUND, scaleFreq } from '../src/sound.js';
import { LAYOUT, MEET } from '../src/layout.js';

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
  assert.equal(LAYOUT.animMs, 150);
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
  const log = { made: 0, started: 0, stopped: 0 };
  const param = () => ({
    value: 0,
    setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {},
  });
  const node = () => ({
    gain: param(), frequency: param(), Q: param(), type: '', buffer: null, loop: false,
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
    createOscillator() { return node(); }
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
    for (let i = 0; i < 8; i++) x.pathNote(i);
    x.meet(); x.perfect(); x.click();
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

// ---- browser modules at least parse (the whole import graph is parsed
// before evaluation, so only a SyntaxError means broken code here) ----
for (const file of ['../src/main.js', '../src/view.js', '../src/input.js', '../src/sound.js', '../src/meet.js', '../src/eras.js']) {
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
