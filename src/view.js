// Board drawing: arrows / locks around the field, tiles, dinos, animations.
// Land / sea are colored per era; the dinos are stickers (round fallback).
import { LAYOUT, MEET, DINO_ART, LANES, TITLE_BOARD } from './layout.js';
import { isLocked, findPath } from './board.js';
import { meetSchedule, walkRoutes } from './meet.js';
import { ERAS, dinoArtUrl, bloomKinds } from './eras.js';

// A and B look at each other: B to the right of A (or the same column) ->
// A faces right, B faces left; B to the left -> the other way round.
// Positions are { c } (column, may be fractional), r is ignored.
export function faceEachOther(a, b) {
  return b.c < a.c ? { a: 'left', b: 'right' } : { a: 'right', b: 'left' };
}

// While walking: face the way of the step; up / down keeps the current facing.
export function walkFacing(from, to, current) {
  if (to.c > from.c) return 'right';
  if (to.c < from.c) return 'left';
  return current;
}

// Locked lines, one lane each: rows first, then columns ({ type, index }).
export function lockLanes(puzzle) {
  const lanes = [];
  for (const type of ['r', 'c']) {
    for (let i = 0; i < puzzle.n; i++) if (isLocked(puzzle, type, i)) lanes.push({ type, index: i });
  }
  return lanes;
}

// A row lane leaves out the cells where it crosses a locked column (the column
// lane already darkens them), so the crossing is not twice as dark.
// Returns the CSS mask for the lane ('' when nothing is left out).
export function laneMask(puzzle, lane) {
  if (lane.type !== 'r') return '';
  const { n } = puzzle;
  const pct = (k) => `${+((k / n) * 100).toFixed(4)}%`;
  const stops = [];
  let gaps = 0;
  for (let c = 0; c < n; c++) {
    const gap = isLocked(puzzle, 'c', c);
    if (gap) gaps++;
    stops.push(`${gap ? 'transparent' : '#000'} ${pct(c)} ${pct(c + 1)}`);
  }
  return gaps ? `linear-gradient(to right, ${stops.join(', ')})` : '';
}

// Movable lines through a cell (the ones that light up under the mouse / finger).
export function liftLines(puzzle, cell) {
  if (!cell) return [];
  const lines = [];
  if (!isLocked(puzzle, 'r', cell.r)) lines.push({ type: 'r', index: cell.r });
  if (!isLocked(puzzle, 'c', cell.c)) lines.push({ type: 'c', index: cell.c });
  return lines;
}

// The "locked" note next to the lock marks: level 1 only.
export function showLockNote(levelNo) {
  return levelNo === 1;
}

// One dino: <tag class="dino dino-a|b">
//   shadow (stays on the ground), sprite (bobs / hops)
//     > art (sticker, flipped for "left") > img, and round (the fallback dino).
// When the sticker cannot load (or `art` is empty) the element gets `no-art`
// and the round dino with two eyes is shown instead.
// `doc` is a document (a stand-in in the Node checks).
export function createDino(doc, side, art, opts = {}) {
  const make = (tag, cls, parent) => {
    const e = doc.createElement(tag);
    e.className = cls;
    if (parent) parent.appendChild(e);
    return e;
  };
  const tag = opts.tag || 'div';
  const d = make(tag, `dino dino-${side}`);
  d.style.setProperty('--dino-w', DINO_ART.width);
  d.style.setProperty('--dino-foot', DINO_ART.foot);
  d.style.setProperty('--shadow-w', DINO_ART.shadowWidth);
  d.style.setProperty('--shadow-h', DINO_ART.shadowHeight);
  d.style.setProperty('--turn-ms', `${DINO_ART.turnMs}ms`);
  make('span', 'dino-shadow', d);
  const sprite = make('span', 'dino-sprite', d);
  const round = make('span', 'dino-round', sprite);
  make('span', 'eye left', round);
  make('span', 'eye right', round);
  const holder = make('span', 'dino-art', sprite);
  if (!art) {
    d.classList.add('no-art');
  } else {
    const img = make('img', 'dino-img', holder);
    img.alt = '';
    img.draggable = false;
    img.decoding = 'async';
    img.addEventListener('error', () => d.classList.add('no-art'));
    img.src = dinoArtUrl(art);
  }
  setFacing(d, opts.facing || (side === 'b' ? 'left' : 'right'));
  return d;
}

export function setFacing(d, facing) {
  d.dataset.facing = facing;
  d.classList.toggle('face-left', facing === 'left');
}

// Land joining a dino's island ("pop"): each cell bounces once with a soft
// white glow, nearest first, one after another.
export const POP = {
  ms: 250, // one bounce / glow
  staggerMs: 40, // between two cells
};

// When each of `count` cells pops (ms after the slide ends).
export function popDelays(count) {
  return Array.from({ length: count }, (_, k) => k * POP.staggerMs);
}

// Sprouts on one path cell after a clear: MEET.sproutMin..sproutMax of them,
// each in its own band across the cell (so they do not pile up), at a random
// height. x / y: the sprout's foot in the cell (0..1), s: size, delay (ms),
// kind: one of `kinds`. rand: () => [0, 1).
export function sproutSpots(kinds, rand = Math.random) {
  const span = MEET.sproutMax - MEET.sproutMin + 1;
  const count = MEET.sproutMin + Math.min(span - 1, Math.floor(rand() * span));
  const spots = [];
  for (let k = 0; k < count; k++) {
    const x = (k + 0.5) / count + (rand() - 0.5) * (0.5 / count);
    spots.push({
      x: +Math.min(0.82, Math.max(0.18, x)).toFixed(3),
      y: +(0.5 + rand() * 0.35).toFixed(3),
      s: +(0.8 + rand() * 0.35).toFixed(3),
      delay: Math.round(rand() * MEET.sproutMaxDelayMs),
      kind: kinds[Math.min(kinds.length - 1, Math.floor(rand() * kinds.length))],
    });
  }
  return spots;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

// One sprout, drawn in a 20x20 box with its foot at the bottom middle.
// 'fern': a curled frond with leaflets; 'grass': three blades; 'flower': five
// petals (the Cretaceous flower color) on a short stem. Colors: style.css.
function sproutSvg(kind) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 20 20');
  svg.setAttribute('aria-hidden', 'true');
  const add = (tag, cls, attrs) => {
    const e = document.createElementNS(SVG_NS, tag);
    e.setAttribute('class', cls);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    svg.appendChild(e);
  };
  if (kind === 'flower') {
    add('path', 'stem', { d: 'M10 19.5 L10 11' });
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
      add('circle', 'petal', { cx: (10 + Math.cos(a) * 3).toFixed(2), cy: (8 + Math.sin(a) * 3).toFixed(2), r: '2.6' });
    }
    add('circle', 'middle', { cx: '10', cy: '8', r: '1.7' });
  } else if (kind === 'fern') {
    add('path', 'stem', { d: 'M10 19.5 C9.5 14 10 9 13.5 4.5 C14.5 3.5 15.5 4 15 5' });
    add('path', 'leaf', { d: 'M9.9 16 L6 13.6 M10 16 L13.6 14 M10.1 12.5 L6.6 10 M10.4 12.3 L14 10.8 M11.2 9 L8.4 6.6 M11.6 8.8 L14.6 7.6' });
  } else {
    add('path', 'stem', { d: 'M10 19.5 Q9 12 5.5 7 M10 19.5 Q10.4 11 11 4.5 M10 19.5 Q12 13 15.5 9' });
  }
  return svg;
}

function el(tag, cls, parent) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (parent) parent.appendChild(e);
  return e;
}

function place(e, r, c) {
  e.style.setProperty('--r', r);
  e.style.setProperty('--c', c);
}

function arrowSvg() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', 'M8 4 L17 12 L8 20 Z'); // points right; rotated by CSS
  svg.appendChild(p);
  return svg;
}

function heartSvg() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', 'M12 21 C5 15.5 2 12.5 2 8.5 C2 5.5 4.4 3.5 7 3.5 C9 3.5 10.8 4.7 12 6.5 C13.2 4.7 15 3.5 17 3.5 C19.6 3.5 22 5.5 22 8.5 C22 12.5 19 15.5 12 21 Z');
  svg.appendChild(p);
  return svg;
}

function lockSvg() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const shackle = document.createElementNS(SVG_NS, 'path');
  shackle.setAttribute('d', 'M8 11 V8 a4 4 0 0 1 8 0 V11');
  shackle.setAttribute('class', 'shackle');
  const body = document.createElementNS(SVG_NS, 'rect');
  body.setAttribute('x', '5.5');
  body.setAttribute('y', '11');
  body.setAttribute('width', '13');
  body.setAttribute('height', '10');
  body.setAttribute('rx', '2');
  svg.append(shackle, body);
  return svg;
}

export class BoardView {
  // handlers: { onArrow(move), onLocked(type, index) }, t(key, vars),
  // art: { a, b } sticker names (round dinos when missing),
  // opts: { lockNote } ("locked" next to the lock marks, see showLockNote).
  constructor(root, game, handlers, t, art = {}, opts = {}) {
    this.root = root;
    this.game = game;
    this.n = game.n;
    this.handlers = handlers;
    this.t = t;
    this.art = art;
    this.opts = opts;
    this.unit = 48;
    this.arrows = new Map(); // "r1+" -> button
    this.locks = new Map(); // "r1" -> [buttons]
    this.ghosts = [];
    this.lifts = { hover: [], press: [] }; // lit movable lines
    this.liftOn = true;
    this.popTimers = [];
    this.build();
  }

  build() {
    const { n, game } = this;
    const puzzle = game.puzzle;
    this.root.innerHTML = '';
    this.root.classList.add('board');
    this.root.style.setProperty('--n', n);
    this.root.style.setProperty('--walk-ms', `${MEET.walkStepMs}ms`);
    this.root.style.setProperty('--jump-ms', `${MEET.jumpMs}ms`);
    this.root.style.setProperty('--sprout-ms', `${MEET.sproutMs}ms`);
    this.root.style.setProperty('--dust-ms', `${MEET.dustMs}ms`);
    this.root.style.setProperty('--heart-bit-ms', `${MEET.heartBitMs}ms`);
    this.root.style.setProperty('--shake-ms', `${LAYOUT.shakeMs}ms`);
    this.root.style.setProperty('--lane-dark', LANES.dark);
    this.root.style.setProperty('--lane-stripe', LANES.stripe);
    this.root.style.setProperty('--lane-stripe-w', LANES.stripeWidth);
    this.root.style.setProperty('--lane-stripe-p', LANES.stripePeriod);
    this.root.style.setProperty('--lane-flash-dark', LANES.flashDark);
    this.root.style.setProperty('--lane-flash-ms', `${LANES.flashMs}ms`);
    this.root.style.setProperty('--glow-light', LANES.light);
    this.root.style.setProperty('--pop-ms', `${POP.ms}ms`);
    this.lockNotes = [];

    // Arrow / lock slots around the field (slot coordinates include the frame).
    for (const type of ['r', 'c']) {
      for (let i = 0; i < n; i++) {
        const locked = isLocked(puzzle, type, i);
        for (const dir of [-1, 1]) {
          const r = type === 'r' ? i + 1 : dir < 0 ? 0 : n + 1;
          const c = type === 'c' ? i + 1 : dir < 0 ? 0 : n + 1;
          const b = el('button', locked ? 'slot lock' : 'slot arrow', this.root);
          b.type = 'button';
          place(b, r, c);
          if (locked) {
            b.appendChild(lockSvg());
            b.setAttribute('aria-label', this.t('locked'));
            b.addEventListener('click', () => this.handlers.onLocked(type, i));
            const key = `${type}${i}`;
            if (!this.locks.has(key)) this.locks.set(key, []);
            this.locks.get(key).push(b);
            // Level 1: a small "locked" under the first lock mark of the line.
            if (this.opts.lockNote && dir < 0) {
              const note = el('span', 'lock-note', this.root);
              note.textContent = this.t('lockNote');
              note.setAttribute('aria-hidden', 'true');
              place(note, r, c);
              this.lockNotes.push(note);
            }
          } else {
            const dirName = type === 'r' ? (dir < 0 ? 'left' : 'right') : (dir < 0 ? 'up' : 'down');
            b.classList.add(dirName);
            b.appendChild(arrowSvg());
            const labelKey = { left: 'shiftLeft', right: 'shiftRight', up: 'shiftUp', down: 'shiftDown' }[dirName];
            b.setAttribute('aria-label', this.t(labelKey, { i: i + 1 }));
            b.addEventListener('click', () => this.handlers.onArrow({ type, index: i, dir }));
            this.arrows.set(`${type}${i}${dir > 0 ? '+' : '-'}`, b);
            // Mouse over an arrow lights its line; a finger lights it while pressing.
            const line = [{ type, index: i }];
            b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.setLift('hover', line); });
            b.addEventListener('pointerleave', () => { this.setLift('hover', []); this.setLift('press', []); });
            b.addEventListener('pointerdown', () => this.setLift('press', line));
            for (const ev of ['pointerup', 'pointercancel']) b.addEventListener(ev, () => this.setLift('press', []));
          }
        }
      }
    }

    this.field = el('div', 'field', this.root);
    this.tileLayer = el('div', 'layer tiles', this.field);
    this.laneLayer = el('div', 'layer lanes', this.field);
    this.liftLayer = el('div', 'layer glows', this.field);
    this.pathLayer = el('div', 'layer paths', this.field);
    this.bloomLayer = el('div', 'layer blooms', this.field); // sprouts after a clear
    this.dustLayer = el('div', 'layer dust', this.field); // puffs under the running dinos
    this.popLayer = el('div', 'layer pops', this.field);
    // Dinos (and the heart) sit over the field but outside it, so a sticker
    // that reaches past the board edge is not clipped.
    this.dinoLayer = el('div', 'layer dinos', this.root);

    // One faint dark lane over each locked row / column, edge to edge (static).
    this.lanes = [];
    for (const lane of lockLanes(puzzle)) {
      const d = this.lineEl('lane', lane, this.laneLayer);
      const mask = laneMask(puzzle, lane);
      if (mask) {
        d.style.setProperty('-webkit-mask-image', mask);
        d.style.setProperty('mask-image', mask);
      }
      this.lanes.push(d);
    }
    this.attachLift();

    this.dinos = {};
    const facing = faceEachOther(puzzle.a, puzzle.b);
    for (const [name, pos] of [['a', puzzle.a], ['b', puzzle.b]]) {
      const d = createDino(document, name, this.art[name], { facing: facing[name] });
      place(d, pos.r, pos.c);
      this.dinoLayer.appendChild(d);
      this.dinos[name] = d;
    }
    this.renderTiles();
    if (this.lockNotes.length) this.lockNoteTimer = setTimeout(() => this.hideLockNote(), LANES.lockNoteMs);
  }

  // A whole row / column strip in the field (lanes and lit lines).
  lineEl(cls, line, parent) {
    const d = el('div', `${cls} ${line.type === 'r' ? 'row' : 'col'}`, parent);
    if (line.type === 'r') place(d, line.index, 0);
    else place(d, 0, line.index);
    d.dataset.type = line.type;
    d.dataset.index = line.index;
    return d;
  }

  // Light the movable lines of one kind: 'hover' (mouse only, see style.css)
  // or 'press' (finger / mouse button held, or dragging). Locked lines never light.
  setLift(kind, lines) {
    const want = this.liftOn ? lines.filter((l) => !isLocked(this.game.puzzle, l.type, l.index)) : [];
    const old = this.lifts[kind];
    const same = old.length === want.length
      && want.every((l, k) => old[k].dataset.type === l.type && Number(old[k].dataset.index) === l.index);
    if (same) return;
    old.forEach((d) => d.remove());
    // class 'glow', not 'lift': .lift is the tile / dino bounce of the clear wave
    this.lifts[kind] = want.map((l) => this.lineEl(`glow ${kind}`, l, this.liftLayer));
  }

  // Pointer on the field: mouse hover lights the movable lines through the
  // cell; pressing lights them too, and once a drag picks its axis (the same
  // rule as src/input.js) only the dragged line stays lit, until release.
  attachLift() {
    const f = this.field;
    const puzzle = this.game.puzzle;
    let press = null;
    f.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      const cell = this.cellAt(e.clientX, e.clientY);
      if (!cell) return;
      press = { id: e.pointerId, x0: e.clientX, y0: e.clientY, cell, axis: null };
      this.setLift('hover', []);
      this.setLift('press', liftLines(puzzle, cell));
    });
    f.addEventListener('pointermove', (e) => {
      if (press && e.pointerId === press.id) {
        if (press.axis) return;
        const dx = e.clientX - press.x0;
        const dy = e.clientY - press.y0;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < LAYOUT.dragThresholdPx) return;
        press.axis = Math.abs(dx) >= Math.abs(dy) ? 'r' : 'c';
        const index = press.axis === 'r' ? press.cell.r : press.cell.c;
        this.setLift('press', [{ type: press.axis, index }]);
        return;
      }
      if (e.pointerType === 'mouse') this.setLift('hover', liftLines(puzzle, this.cellAt(e.clientX, e.clientY)));
    });
    const end = (e) => {
      if (!press || e.pointerId !== press.id) return;
      press = null;
      this.setLift('press', []);
      if (e.pointerType === 'mouse' && e.type === 'pointerup') {
        this.setLift('hover', liftLines(puzzle, this.cellAt(e.clientX, e.clientY)));
      }
    };
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) f.addEventListener(ev, end);
    f.addEventListener('pointerleave', () => { if (!press) this.setLift('hover', []); });
  }

  // Level 1's "locked" note fades out (after LANES.lockNoteMs or the first shift).
  hideLockNote() {
    clearTimeout(this.lockNoteTimer);
    for (const d of this.lockNotes) d.classList.add('gone');
  }

  setUnit(u) {
    this.unit = u;
    this.root.style.setProperty('--u', `${u}px`);
  }

  renderTiles() {
    const { n } = this;
    const cells = this.game.cells;
    this.tileLayer.innerHTML = '';
    this.ghosts = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (!cells[r * n + c]) continue;
        const t = el('div', 'tile', this.tileLayer);
        place(t, r, c);
        t.dataset.r = r;
        t.dataset.c = c;
      }
    }
  }

  lineTiles(type, index) {
    const key = type === 'r' ? 'r' : 'c';
    return [...this.tileLayer.children].filter((t) => Number(t.dataset[key]) === index);
  }

  // Call after game state already changed by `move`. Tiles slide in from the
  // old position; the cell that wrapped is also drawn leaving the other side.
  // opts: { ms (slide time, default LAYOUT.animMs), decisive (the clearing
  // move: slower, snaps in, then the board nudges), reduced (no nudge) }.
  animate(move, opts = {}) {
    const decisive = !!opts.decisive;
    const ms = opts.ms != null ? opts.ms : decisive ? LAYOUT.decisiveMs : LAYOUT.animMs;
    if (this.lockNotes.length) this.hideLockNote();
    this.stopPop(); // the tiles are drawn anew: pops still waiting are dropped
    this.renderTiles();
    const { n } = this;
    const { type, index, dir } = move;
    const els = this.lineTiles(type, index);
    const wrapK = dir > 0 ? 0 : n - 1;
    const wrapCell = type === 'r' ? index * n + wrapK : wrapK * n + index;
    if (this.game.cells[wrapCell]) {
      const g = el('div', 'tile ghost', this.tileLayer);
      const k = dir > 0 ? n : -1;
      if (type === 'r') place(g, index, k);
      else place(g, k, index);
      els.push(g);
      this.ghosts.push(g);
    }
    const off = -dir * this.unit;
    const tf = type === 'r' ? `translateX(${off}px)` : `translateY(${off}px)`;
    for (const e of els) {
      e.style.transition = 'none';
      e.style.transform = tf;
    }
    void this.field.offsetWidth; // apply the start position before animating
    const ease = `cubic-bezier(${(decisive ? LAYOUT.decisiveEase : LAYOUT.shiftEase).join(', ')})`;
    for (const e of els) {
      e.style.transition = `transform ${ms}ms ${ease}`;
      e.style.transform = '';
    }
    const ghosts = this.ghosts;
    setTimeout(() => ghosts.forEach((g) => g.remove()), ms + 20);
    if (decisive && !opts.reduced) setTimeout(() => this.bump(move), ms);
  }

  // Land that joined a dino's island (cells [{ r, c }], nearest first, see
  // game.js joinedCells): call right after the slide ends. Each cell bounces
  // (a little bigger and back) with a white glow, POP.staggerMs apart.
  // opts: { reduced } -> the glow only, no bounce.
  pop(cells, opts = {}) {
    this.stopPop();
    const reduced = !!opts.reduced;
    popDelays(cells.length).forEach((ms, k) => {
      const p = cells[k];
      const go = () => {
        const g = el('div', 'popglow', this.popLayer);
        place(g, p.r, p.c);
        this.popTimers.push(setTimeout(() => g.remove(), POP.ms + 20));
        if (reduced) return;
        for (const t of this.tileLayer.children) {
          if (Number(t.dataset.r) !== p.r || Number(t.dataset.c) !== p.c || t.classList.contains('ghost')) continue;
          t.classList.remove('pop');
          void t.offsetWidth;
          t.classList.add('pop');
          this.popTimers.push(setTimeout(() => t.classList.remove('pop'), POP.ms + 20));
        }
      };
      if (ms === 0) go();
      else this.popTimers.push(setTimeout(go, ms));
    });
  }

  stopPop() {
    this.popTimers.forEach(clearTimeout);
    this.popTimers = [];
    if (this.popLayer) this.popLayer.innerHTML = '';
  }

  // The whole board nudges once in the shift direction (the decisive snap).
  bump(move) {
    const px = move.dir * LAYOUT.bumpPx;
    this.root.style.setProperty('--bump-x', `${move.type === 'r' ? px : 0}px`);
    this.root.style.setProperty('--bump-y', `${move.type === 'c' ? px : 0}px`);
    this.root.style.setProperty('--bump-ms', `${LAYOUT.bumpMs}ms`);
    this.root.classList.remove('bump');
    void this.root.offsetWidth;
    this.root.classList.add('bump');
    setTimeout(() => this.root.classList.remove('bump'), LAYOUT.bumpMs + 20);
  }

  // Confetti for a "perfect" clear: small squares in the era colors fall from
  // the top of the board. Removes itself; not tied to the show's timers.
  confetti() {
    if (this.confettiLayer) return;
    const layer = el('div', 'confetti', this.root);
    const colors = ['var(--land)', 'var(--sea)', 'var(--dino-a)', 'var(--dino-b)', 'var(--land-edge)'];
    for (let i = 0; i < MEET.confettiCount; i++) {
      const p = el('span', 'piece', layer);
      const delay = Math.round(Math.random() * MEET.confettiMaxDelayMs);
      p.style.left = `${(Math.random() * 100).toFixed(1)}%`;
      p.style.background = colors[i % colors.length];
      p.style.animationDelay = `${delay}ms`;
      p.style.animationDuration = `${MEET.confettiMs - delay}ms`;
      p.style.setProperty('--dx', `${((Math.random() - 0.5) * 1.2).toFixed(2)}`);
      p.style.setProperty('--rot', `${Math.round((Math.random() - 0.5) * 1080)}deg`);
      p.style.setProperty('--s', `${(0.7 + Math.random() * 0.6).toFixed(2)}`);
    }
    this.confettiLayer = layer;
    setTimeout(() => {
      layer.remove();
      if (this.confettiLayer === layer) this.confettiLayer = null;
    }, MEET.confettiMs + 100);
  }

  shake(type, index) {
    const cls = type === 'r' ? 'shake-x' : 'shake-y';
    for (const t of this.lineTiles(type, index)) {
      t.classList.remove(cls);
      void t.offsetWidth;
      t.classList.add(cls);
      setTimeout(() => t.classList.remove(cls), LAYOUT.shakeMs);
    }
    // The lane gets a little darker for a moment.
    for (const d of this.lanes) {
      if (d.dataset.type !== type || Number(d.dataset.index) !== index) continue;
      d.classList.remove('flash');
      void d.offsetWidth;
      d.classList.add('flash');
      setTimeout(() => d.classList.remove('flash'), LANES.flashMs + 20);
    }
    for (const b of this.locks.get(`${type}${index}`) || []) {
      b.classList.remove('flash');
      void b.offsetWidth;
      b.classList.add('flash');
      setTimeout(() => b.classList.remove('flash'), LAYOUT.shakeMs + 200);
    }
  }

  setHint(moveKey) {
    for (const [key, b] of this.arrows) b.classList.toggle('blink', key === moveKey);
  }

  // The meeting show (see src/meet.js for the timeline):
  // light the path A -> B, then sprouts come up from both ends while both
  // dinos run (hopping, kicking up dust) to the middle, a high hop, a big heart
  // bursting with small ones. Sprouts stay on the board until it is replaced.
  // opts: { reduced, perfect, era (id; default: the era-* class around the
  // board), onNote(i), onMeet(), onFanfare() }.
  // Returns { done: Promise, skip(), fanfarePlayed() }; skip() jumps straight
  // to the final picture and resolves `done`. A fanfare that was not played
  // by the show (skipped, or reduced motion) is left to the caller.
  playMeet(path, opts = {}) {
    this.setHint(null);
    this.setLift('hover', []);
    this.setLift('press', []);
    this.liftOn = false;
    this.root.classList.add('cleared');
    const reduced = !!opts.reduced;
    const perfect = !!opts.perfect;
    const sched = meetSchedule(path.length, { reduced, perfect });
    const routes = walkRoutes(path);
    const timers = [];
    const lit = new Set();
    let finished = false;
    let fanfarePlayed = false;
    let confettiStarted = false;
    let resolveDone;
    const done = new Promise((r) => { resolveDone = r; });
    const at = (ms, fn) => timers.push(setTimeout(fn, ms));
    this.root.style.setProperty('--lift-ms', `${MEET.pathLiftMs}ms`);
    this.root.style.setProperty('--lift-px', `${MEET.pathLiftPx}px`);

    const light = (i, animate = true) => {
      if (lit.has(i)) return;
      lit.add(i);
      const wave = animate && sched.lift;
      const cls = !animate ? 'pathcell still' : wave ? 'pathcell wave' : 'pathcell';
      const d = el('div', cls, this.pathLayer);
      place(d, path[i].r, path[i].c);
      if (wave) this.liftCell(path[i]);
    };

    const startConfetti = () => {
      if (confettiStarted) return;
      confettiStarted = true;
      this.confetti();
    };
    if (sched.confetti != null) at(sched.confetti, startConfetti);
    if (sched.fanfare != null && sched.fanfare < sched.panel) {
      at(sched.fanfare, () => {
        fanfarePlayed = true;
        if (opts.onFanfare) opts.onFanfare();
      });
    }

    const finish = () => {
      if (finished) return;
      finished = true;
      timers.forEach(clearTimeout);
      resolveDone();
    };

    const kinds = bloomKinds(opts.era || this.eraId());
    const bloomed = new Set();
    const bloom = (i, animate = true) => {
      if (bloomed.has(i)) return;
      bloomed.add(i);
      this.sprout(path[i], kinds, animate);
    };

    sched.light.forEach((ms, i) => at(ms, () => {
      light(i);
      if (opts.onNote) opts.onNote(i);
    }));
    if (!reduced) {
      sched.bloom.forEach((ms, i) => at(ms, () => bloom(i)));
      for (let s = 1; s <= sched.walkSteps; s++) {
        at(sched.walkStart + (s - 1) * MEET.walkStepMs, () => {
          // dust where each dino that still runs takes off
          for (const name of ['a', 'b']) {
            const route = routes[name];
            if (s < route.length) this.dust(route[s - 1]);
          }
          this.walkTo(routes, s, true);
        });
      }
      at(sched.meet, () => {
        this.walkTo(routes, Infinity, false);
        for (const d of Object.values(this.dinos)) {
          d.classList.remove('jump');
          void d.offsetWidth;
          d.classList.add('jump');
        }
        if (opts.onMeet) opts.onMeet();
      });
      at(sched.heart, () => this.showHeart(routes, true));
    }
    at(sched.panel, finish);

    const skip = () => {
      if (finished) return;
      timers.forEach(clearTimeout);
      path.forEach((_, i) => light(i, false));
      if (!reduced) {
        path.forEach((_, i) => bloom(i, false));
        this.walkTo(routes, Infinity, false);
        for (const d of Object.values(this.dinos)) d.classList.remove('moving', 'jump');
        this.showHeart(routes, false);
        if (perfect) startConfetti();
      }
      finish();
    };
    return { done, skip, fanfarePlayed: () => fanfarePlayed };
  }

  // The era id from the era-* class on the screen around the board, or null.
  eraId() {
    if (typeof this.root.closest !== 'function') return null;
    const era = ERAS.find((e) => this.root.closest(`.era-${e.id}`));
    return era ? era.id : null;
  }

  // 2-3 small sprouts come up (with a bounce) on path cell `p`.
  sprout(p, kinds, animate) {
    for (const s of sproutSpots(kinds)) {
      const d = el('div', animate ? `sprout ${s.kind}` : `sprout ${s.kind} still`, this.bloomLayer);
      place(d, p.r, p.c);
      d.style.setProperty('--sx', s.x);
      d.style.setProperty('--sy', s.y);
      d.style.setProperty('--ss', s.s);
      if (animate) d.style.animationDelay = `${s.delay}ms`;
      d.appendChild(sproutSvg(s.kind));
    }
  }

  // A small puff of dust at the feet on cell `p`; removes itself.
  dust(p) {
    const d = el('div', 'dust', this.dustLayer);
    place(d, p.r, p.c);
    setTimeout(() => d.remove(), MEET.dustMs + 20);
  }

  // Wave: the land tile (and a dino standing there) at `p` goes up and back.
  liftCell(p) {
    const targets = [...this.tileLayer.children].filter((t) => Number(t.dataset.r) === p.r && Number(t.dataset.c) === p.c);
    for (const d of Object.values(this.dinos)) {
      if (Number(d.style.getPropertyValue('--r')) === p.r && Number(d.style.getPropertyValue('--c')) === p.c) targets.push(d);
    }
    for (const t of targets) {
      t.classList.remove('lift');
      void t.offsetWidth;
      t.classList.add('lift');
      setTimeout(() => t.classList.remove('lift'), MEET.pathLiftMs + 20);
    }
  }

  // Put each dino `step` cells along its route (clamped to its stop).
  walkTo(routes, step, walking) {
    for (const name of ['a', 'b']) {
      const route = routes[name];
      const d = this.dinos[name];
      const idx = Math.min(step, route.length - 1);
      const p = route[idx];
      place(d, p.r, p.c);
      let ox = 0;
      let oy = 0;
      if (routes.stops.shared && idx === route.length - 1 && route.length > 1) {
        // Both share the middle cell: each stays on the side it came from.
        const prev = route[route.length - 2];
        ox = (prev.c - p.c) * MEET.sameCellOffset;
        oy = (prev.r - p.r) * MEET.sameCellOffset;
      }
      d.style.setProperty('--ox', ox);
      d.style.setProperty('--oy', oy);
      d.classList.add('moving');
      d.classList.toggle('running', walking);
      // Face the way of the step just taken.
      if (walking && idx > 0) setFacing(d, walkFacing(route[idx - 1], p, d.dataset.facing));
    }
    if (!walking) {
      // Arrived: look at each other (from where they actually stand).
      const at = (d) => ({ c: Number(d.style.getPropertyValue('--c')) + Number(d.style.getPropertyValue('--ox')) });
      const f = faceEachOther(at(this.dinos.a), at(this.dinos.b));
      setFacing(this.dinos.a, f.a);
      setFacing(this.dinos.b, f.b);
    }
  }

  // A big heart above the two dinos; when animated it bursts out with
  // MEET.heartBits small hearts flying off around it.
  showHeart(routes, animate) {
    if (this.heart) return;
    const pa = this.dinos.a.style;
    const pb = this.dinos.b.style;
    const num = (s, k) => Number(s.getPropertyValue(k)) || 0;
    const r = (num(pa, '--r') + num(pa, '--oy') + num(pb, '--r') + num(pb, '--oy')) / 2;
    const c = (num(pa, '--c') + num(pa, '--ox') + num(pb, '--c') + num(pb, '--ox')) / 2;
    const h = el('div', animate ? 'heart big' : 'heart big still', this.dinoLayer);
    place(h, r, c);
    h.appendChild(heartSvg());
    if (animate) {
      for (let k = 0; k < MEET.heartBits; k++) {
        // spread over the upper half, a little random
        const a = Math.PI * (1.1 + (0.8 * k) / Math.max(1, MEET.heartBits - 1)) + (Math.random() - 0.5) * 0.3;
        const bit = el('span', 'heart-bit', h);
        bit.style.setProperty('--bx', Math.cos(a).toFixed(2));
        bit.style.setProperty('--by', Math.sin(a).toFixed(2));
        bit.appendChild(heartSvg());
        setTimeout(() => bit.remove(), MEET.heartBitMs + 20);
      }
    }
    this.heart = h;
  }

  // Cell under a client point, or null when outside the field.
  cellAt(x, y) {
    const rect = this.field.getBoundingClientRect();
    const c = Math.floor((x - rect.left) / this.unit);
    const r = Math.floor((y - rect.top) / this.unit);
    if (r < 0 || c < 0 || r >= this.n || c >= this.n) return null;
    return { r, c };
  }
}

// ---------- title picture: the tiny board ----------

// The title board from layout.js TITLE_BOARD: { rows, cols, cells, a, b }
// (cells row-major, 1 = land; A / B stand on land, as in parseBoard).
export function titleBoard() {
  const lines = [TITLE_BOARD.top, TITLE_BOARD.bottom];
  const cols = lines[0].length;
  const cells = [];
  let a = null;
  let b = null;
  lines.forEach((line, r) => {
    for (let c = 0; c < cols; c++) {
      const ch = line[c];
      cells.push(ch === '.' ? 0 : 1);
      if (ch === 'A') a = { r, c };
      if (ch === 'B') b = { r, c };
    }
  });
  return { rows: lines.length, cols, cells, a, b };
}

// The two slides of the title loop: the middle column up (connects), then down.
export function titleMoves() {
  return {
    up: { type: 'c', index: TITLE_BOARD.shift, dir: -1 },
    down: { type: 'c', index: TITLE_BOARD.shift, dir: 1 },
  };
}

// One line shifted by one cell with wrap-around on a rows x cols grid: the
// same rule as shiftCells in board.js (which is the square case).
export function shiftGrid(cells, rows, cols, move) {
  const out = cells.slice();
  const { type, index, dir } = move;
  const len = type === 'r' ? cols : rows;
  for (let k = 0; k < len; k++) {
    const from = ((k - dir) % len + len) % len;
    if (type === 'r') out[index * cols + k] = cells[index * cols + from];
    else out[k * cols + index] = cells[from * cols + index];
  }
  return out;
}

// Land path A -> B on a rows x cols grid (board.js findPath on the grid padded
// to a square with sea), or null when not connected.
export function gridPath(cells, rows, cols, a, b) {
  const n = Math.max(rows, cols);
  const sq = new Array(n * n).fill(0);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) sq[r * n + c] = cells[r * cols + c];
  }
  return findPath(sq, n, a, b);
}

// The tiny board on the title (decoration only: aria-hidden on the title art,
// no input, no sound). Loop: apart -> waitMs -> the column slides up (the
// shift speed / overshoot of the game) -> the path lights as a wave -> heart
// -> holdMs -> slides back down (heart gone) -> again.
// root: the .title-art element; art: { a, b } sticker names;
// opts: { reduced (connected picture with the heart, no timers at all),
//         clock ({ setTimeout, clearTimeout }, for the Node checks) }.
// Call start() once it is on the page, stop() when the screen changes.
export class TitleBoard {
  constructor(root, art = {}, opts = {}) {
    this.board = titleBoard();
    this.cells = this.board.cells.slice();
    this.moves = titleMoves();
    this.reduced = !!opts.reduced;
    this.clock = opts.clock || {
      setTimeout: (fn, ms) => setTimeout(fn, ms),
      clearTimeout: (id) => clearTimeout(id),
    };
    this.timers = new Set();
    this.stopped = false;
    this.heart = null;
    this.build(root, art);
  }

  build(root, art) {
    const { rows, cols, a, b } = this.board;
    root.style.setProperty('--tb-max', `${TITLE_BOARD.unitPx}px`);
    root.style.setProperty('--tb-rows', rows);
    root.style.setProperty('--tb-cols', cols);
    root.style.setProperty('--tb-head', TITLE_BOARD.headroom);
    root.style.setProperty('--tb-lower', TITLE_BOARD.lowerOpacity);
    const wrap = el('div', 'board mini-board', root);
    wrap.style.setProperty('--lift-ms', `${MEET.pathLiftMs}ms`);
    wrap.style.setProperty('--lift-px', `${MEET.pathLiftPx}px`);
    this.root = wrap;
    this.field = el('div', 'field', wrap);
    this.tileLayer = el('div', 'layer tiles', this.field);
    this.pathLayer = el('div', 'layer paths', this.field);
    // The lower row(s) are faint: a veil in the page color over them.
    this.veil = el('div', 'veil', this.field);
    place(this.veil, 1, 0);
    this.dinoLayer = el('div', 'layer dinos', wrap);
    this.dinos = {};
    const facing = faceEachOther(a, b);
    for (const [name, pos] of [['a', a], ['b', b]]) {
      const d = createDino(document, name, art[name], { facing: facing[name] });
      place(d, pos.r, pos.c);
      d.dataset.r = pos.r;
      d.dataset.c = pos.c;
      this.dinoLayer.appendChild(d);
      this.dinos[name] = d;
    }
    this.renderTiles();
  }

  start() {
    if (this.stopped) return;
    if (this.reduced) {
      this.showConnected();
      return;
    }
    this.apart();
  }

  stop() {
    this.stopped = true;
    for (const id of this.timers) this.clock.clearTimeout(id);
    this.timers.clear();
  }

  // Timers still waiting (the Node checks look at this).
  pending() {
    return this.timers.size;
  }

  at(ms, fn) {
    if (this.stopped) return;
    const id = this.clock.setTimeout(() => {
      this.timers.delete(id);
      if (!this.stopped) fn();
    }, ms);
    this.timers.add(id);
  }

  path() {
    const { rows, cols, a, b } = this.board;
    return gridPath(this.cells, rows, cols, a, b);
  }

  apart() {
    this.at(TITLE_BOARD.waitMs, () => this.connect());
  }

  connect() {
    this.slide(this.moves.up);
    const path = this.path() || [];
    const sched = meetSchedule(path.length);
    sched.light.forEach((ms, i) => this.at(LAYOUT.animMs + ms, () => this.light(path[i], true)));
    const heartAt = LAYOUT.animMs + sched.pathMs + MEET.pauseAfterPathMs;
    this.at(heartAt, () => this.showHeart(true));
    this.at(heartAt + TITLE_BOARD.holdMs, () => this.separate());
  }

  separate() {
    this.clearShow();
    this.slide(this.moves.down);
    this.at(LAYOUT.animMs, () => this.apart());
  }

  // prefers-reduced-motion: the connected picture (path lit, heart), still.
  showConnected() {
    const { rows, cols } = this.board;
    this.cells = shiftGrid(this.cells, rows, cols, this.moves.up);
    this.renderTiles();
    for (const p of this.path() || []) this.light(p, false);
    this.showHeart(false);
  }

  renderTiles() {
    const { rows, cols } = this.board;
    this.tileLayer.innerHTML = '';
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!this.cells[r * cols + c]) continue;
        const t = el('div', 'tile', this.tileLayer);
        place(t, r, c);
        t.dataset.r = r;
        t.dataset.c = c;
      }
    }
  }

  // Same slide as BoardView.animate (state first, tiles come in from the old
  // place, a wrapping land cell is also drawn leaving the other side).
  slide(move) {
    const { rows, cols } = this.board;
    this.cells = shiftGrid(this.cells, rows, cols, move);
    this.renderTiles();
    const { type, index, dir } = move;
    const key = type === 'r' ? 'r' : 'c';
    const els = [...this.tileLayer.children].filter((t) => Number(t.dataset[key]) === index);
    const len = type === 'r' ? cols : rows;
    const wrapK = dir > 0 ? 0 : len - 1;
    const wrapCell = type === 'r' ? index * cols + wrapK : wrapK * cols + index;
    if (this.cells[wrapCell]) {
      const g = el('div', 'tile ghost', this.tileLayer);
      const k = dir > 0 ? len : -1;
      if (type === 'r') place(g, index, k);
      else place(g, k, index);
      els.push(g);
      this.at(LAYOUT.animMs + 20, () => g.remove());
    }
    const tf = `${type === 'r' ? 'translateX' : 'translateY'}(calc(var(--u) * ${-dir}))`;
    for (const e of els) {
      e.style.transition = 'none';
      e.style.transform = tf;
    }
    void this.field.offsetWidth; // apply the start position before animating
    const ease = `cubic-bezier(${LAYOUT.shiftEase.join(', ')})`;
    for (const e of els) {
      e.style.transition = `transform ${LAYOUT.animMs}ms ${ease}`;
      e.style.transform = '';
    }
  }

  // One path cell lights; `wave`: it (and a dino on it) goes up and back.
  light(p, wave) {
    const d = el('div', wave ? 'pathcell wave' : 'pathcell still', this.pathLayer);
    place(d, p.r, p.c);
    if (!wave) return;
    const targets = [...this.tileLayer.children].filter((t) => Number(t.dataset.r) === p.r && Number(t.dataset.c) === p.c);
    for (const dino of Object.values(this.dinos)) {
      if (Number(dino.dataset.r) === p.r && Number(dino.dataset.c) === p.c) targets.push(dino);
    }
    for (const t of targets) {
      t.classList.remove('lift');
      void t.offsetWidth;
      t.classList.add('lift');
      this.at(MEET.pathLiftMs + 20, () => t.classList.remove('lift'));
    }
  }

  // The heart between the two dinos.
  showHeart(animate) {
    if (this.heart) return;
    const { a, b } = this.board;
    const h = el('div', animate ? 'heart' : 'heart still', this.dinoLayer);
    place(h, TITLE_BOARD.heartRow, (a.c + b.c) / 2);
    h.appendChild(heartSvg());
    this.heart = h;
  }

  clearShow() {
    this.pathLayer.innerHTML = '';
    if (this.heart) this.heart.remove();
    this.heart = null;
  }
}
