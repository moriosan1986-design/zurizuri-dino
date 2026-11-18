// Board drawing: arrows / locks around the field, tiles, dinos, animations.
// Placeholder art (green land, blue sea, round dinos); real art comes later.
import { LAYOUT } from './layout.js';
import { isLocked } from './board.js';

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
  // handlers: { onArrow(move), onLocked(type, index) }, t(key, vars)
  constructor(root, game, handlers, t) {
    this.root = root;
    this.game = game;
    this.n = game.n;
    this.handlers = handlers;
    this.t = t;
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
    this.dinoLayer = el('div', 'layer dinos', this.field);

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

    for (const [name, pos] of [['a', puzzle.a], ['b', puzzle.b]]) {
      const d = el('div', `dino dino-${name}`, this.dinoLayer);
      place(d, pos.r, pos.c);
      el('span', 'eye left', d);
      el('span', 'eye right', d);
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
  animate(move) {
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
    for (const e of els) {
      e.style.transition = `transform ${LAYOUT.animMs}ms ease-out`;
      e.style.transform = '';
    }
    const ghosts = this.ghosts;
    setTimeout(() => ghosts.forEach((g) => g.remove()), LAYOUT.animMs + 20);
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

  // Light the path cells one by one. Resolves when done.
  showPath(path) {
    this.setHint(null);
    this.root.classList.add('cleared');
    return new Promise((resolve) => {
      path.forEach((p, i) => {
        setTimeout(() => {
          const d = el('div', 'pathcell', this.pathLayer);
          place(d, p.r, p.c);
        }, i * LAYOUT.pathStepMs);
      });
      setTimeout(resolve, path.length * LAYOUT.pathStepMs + LAYOUT.clearDelayMs);
    });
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
