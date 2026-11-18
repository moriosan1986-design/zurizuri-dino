// Board drawing: arrows / locks around the field, tiles, dinos, animations.
// Land / sea are colored per era; the dinos are stickers (round fallback).
import { LAYOUT, MEET, DINO_ART } from './layout.js';
import { isLocked } from './board.js';
import { meetSchedule, walkRoutes } from './meet.js';
import { dinoArtUrl } from './eras.js';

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

const SVG_NS = 'http://www.w3.org/2000/svg';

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
  // art: { a, b } sticker names (round dinos when missing).
  constructor(root, game, handlers, t, art = {}) {
    this.root = root;
    this.game = game;
    this.n = game.n;
    this.handlers = handlers;
    this.t = t;
    this.art = art;
    this.unit = 48;
    this.arrows = new Map(); // "r1+" -> button
    this.locks = new Map(); // "r1" -> [buttons]
    this.ghosts = [];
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
    this.root.style.setProperty('--shake-ms', `${LAYOUT.shakeMs}ms`);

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
          } else {
            const dirName = type === 'r' ? (dir < 0 ? 'left' : 'right') : (dir < 0 ? 'up' : 'down');
            b.classList.add(dirName);
            b.appendChild(arrowSvg());
            const labelKey = { left: 'shiftLeft', right: 'shiftRight', up: 'shiftUp', down: 'shiftDown' }[dirName];
            b.setAttribute('aria-label', this.t(labelKey, { i: i + 1 }));
            b.addEventListener('click', () => this.handlers.onArrow({ type, index: i, dir }));
            this.arrows.set(`${type}${i}${dir > 0 ? '+' : '-'}`, b);
          }
        }
      }
    }

    this.field = el('div', 'field', this.root);
    this.tileLayer = el('div', 'layer tiles', this.field);
    this.lockLayer = el('div', 'layer lockcells', this.field);
    this.pathLayer = el('div', 'layer paths', this.field);
    // Dinos (and the heart) sit over the field but outside it, so a sticker
    // that reaches past the board edge is not clipped.
    this.dinoLayer = el('div', 'layer dinos', this.root);

    // Rocky frame on every cell of a locked row / column (static).
    this.lockCells = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const lr = isLocked(puzzle, 'r', r);
        const lc = isLocked(puzzle, 'c', c);
        if (!lr && !lc) continue;
        const d = el('div', 'lockcell', this.lockLayer);
        place(d, r, c);
        d.dataset.r = r;
        d.dataset.c = c;
        this.lockCells.push(d);
      }
    }

    this.dinos = {};
    const facing = faceEachOther(puzzle.a, puzzle.b);
    for (const [name, pos] of [['a', puzzle.a], ['b', puzzle.b]]) {
      const d = createDino(document, name, this.art[name], { facing: facing[name] });
      place(d, pos.r, pos.c);
      this.dinoLayer.appendChild(d);
      this.dinos[name] = d;
    }
    this.renderTiles();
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
    const targets = [...this.lineTiles(type, index), ...this.lockCells.filter((d) => Number(d.dataset[type]) === index)];
    for (const t of targets) {
      t.classList.remove(cls);
      void t.offsetWidth;
      t.classList.add(cls);
      setTimeout(() => t.classList.remove(cls), LAYOUT.shakeMs);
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
  // light the path A -> B, walk both dinos to the middle, hop, heart.
  // opts: { reduced, perfect, onNote(i), onMeet(), onFanfare() }.
  // Returns { done: Promise, skip(), fanfarePlayed() }; skip() jumps straight
  // to the final picture and resolves `done`. A fanfare that was not played
  // by the show (skipped, or reduced motion) is left to the caller.
  playMeet(path, opts = {}) {
    this.setHint(null);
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

    sched.light.forEach((ms, i) => at(ms, () => {
      light(i);
      if (opts.onNote) opts.onNote(i);
    }));
    if (!reduced) {
      for (let s = 1; s <= sched.walkSteps; s++) {
        at(sched.walkStart + (s - 1) * MEET.walkStepMs, () => this.walkTo(routes, s, true));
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
        this.walkTo(routes, Infinity, false);
        for (const d of Object.values(this.dinos)) d.classList.remove('moving', 'jump');
        this.showHeart(routes, false);
        if (perfect) startConfetti();
      }
      finish();
    };
    return { done, skip, fanfarePlayed: () => fanfarePlayed };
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
      d.classList.toggle('walking', walking);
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

  // One small heart above the two dinos.
  showHeart(routes, animate) {
    if (this.heart) return;
    const pa = this.dinos.a.style;
    const pb = this.dinos.b.style;
    const num = (s, k) => Number(s.getPropertyValue(k)) || 0;
    const r = (num(pa, '--r') + num(pa, '--oy') + num(pb, '--r') + num(pb, '--oy')) / 2;
    const c = (num(pa, '--c') + num(pa, '--ox') + num(pb, '--c') + num(pb, '--ox')) / 2;
    const h = el('div', animate ? 'heart' : 'heart still', this.dinoLayer);
    place(h, r, c);
    h.appendChild(heartSvg());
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
