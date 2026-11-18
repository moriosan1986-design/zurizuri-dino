// Dino Drift / ずりずりダイノ — app entry: screens, play loop, saving.
import { LEVELS, LEVEL_COUNT } from './levels.js';
import { Game } from './game.js';
import { isLocked, parseSolution } from './board.js';
import { BoardView } from './view.js';
import { attachDrag, attachKeys } from './input.js';
import { LAYOUT } from './layout.js';
import { t as translate, detectLang } from './i18n.js';
import { parseParams } from './params.js';
import { loadSave, writeSave, clearSave, recordClear, continueLevel } from './storage.js';

const storage = (() => {
  try { return window.localStorage; } catch (e) { return null; }
})();

const params = parseParams(window.location.search, LEVEL_COUNT);
if (params.reset) clearSave(storage);
const save = loadSave(storage);
let lang = params.lang || save.lang || detectLang(navigator.language);

const app = document.getElementById('app');
const t = (key, vars) => translate(lang, key, vars);

const CROWN_SVG = '<svg class="crown" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8 L7.5 12 L12 5 L16.5 12 L21 8 L19 19 H5 Z"/></svg>';

// ---------- small DOM helpers ----------
function h(tag, attrs = {}, children = []) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const c of children) if (c) e.appendChild(c);
  return e;
}

function button(label, onClick, cls = 'btn') {
  return h('button', { type: 'button', class: cls, text: label, onclick: onClick });
}

function persist() {
  writeSave(storage, save);
}

function applyLangToDocument() {
  document.documentElement.lang = lang;
  document.title = t('gameTitle');
}

// ---------- screens ----------
let current = null; // { name, cleanup() }

function show(name, node, cleanup) {
  if (current && current.cleanup) current.cleanup();
  app.innerHTML = '';
  app.appendChild(node);
  current = { name, cleanup };
  const first = node.querySelector('[data-autofocus]');
  if (first) first.focus({ preventScroll: true });
}

function showTitle() {
  applyLangToDocument();
  const node = h('div', { class: 'screen title' }, [
    h('div', { class: 'title-art', 'aria-hidden': 'true' }, [
      h('span', { class: 'dino dino-a' }, [h('span', { class: 'eye left' }), h('span', { class: 'eye right' })]),
      h('span', { class: 'title-land' }),
      h('span', { class: 'dino dino-b' }, [h('span', { class: 'eye left' }), h('span', { class: 'eye right' })]),
    ]),
    h('h1', { class: 'game-title', text: t('gameTitle') }),
    h('p', { class: 'byline', text: t('byline') }),
    h('div', { class: 'menu' }, [
      (() => {
        const b = button(t('play'), () => startLevel(continueLevel(save, LEVEL_COUNT)), 'btn primary');
        b.setAttribute('data-autofocus', '');
        return b;
      })(),
      button(t('selectLevel'), showLevels),
      button(t('language'), () => {
        lang = lang === 'ja' ? 'en' : 'ja';
        save.lang = lang;
        persist();
        showTitle();
      }, 'btn small'),
    ]),
  ]);
  show('title', node);
}

function showLevels() {
  applyLangToDocument();
  const grid = h('div', { class: 'level-grid' });
  for (let i = 1; i <= LEVEL_COUNT; i++) {
    const cleared = !!save.cleared[i];
    const perfect = !!save.perfect[i];
    const b = h('button', { type: 'button', class: `level-btn${cleared ? ' cleared' : ''}${perfect ? ' perfect' : ''}`, onclick: () => startLevel(i) }, [
      h('span', { class: 'num', text: String(i) }),
      perfect ? h('span', { class: 'mark', html: CROWN_SVG }) : cleared ? h('span', { class: 'mark check', text: '✓' }) : null,
    ]);
    b.setAttribute('aria-label', t('levelLabel', { n: i }));
    if (i === continueLevel(save, LEVEL_COUNT)) b.setAttribute('data-autofocus', '');
    grid.appendChild(b);
  }
  const node = h('div', { class: 'screen levels' }, [
    h('header', { class: 'levels-head' }, [
      button(t('back'), showTitle, 'btn small back'),
      h('h2', { text: t('selectLevel') }),
    ]),
    grid,
  ]);
  show('levels', node);
}

// ---------- play ----------
let play = null; // state of the level being played

function startLevel(levelNo, opts = {}) {
  applyLangToDocument();
  const data = LEVELS[levelNo - 1];
  const game = new Game(data.board);
  save.last = levelNo;
  persist();

  const hud = h('div', { class: 'hud' });
  const levelEl = h('div', { class: 'level-no', text: t('levelLabel', { n: levelNo }) });
  const countEl = h('div', { class: 'count' });
  const movesEl = h('span', { class: 'moves' });
  const minEl = h('span', { class: 'min', text: t('min', { m: data.min }) });
  countEl.append(movesEl, h('span', { class: 'sep', text: ' / ' }), minEl);
  hud.append(levelEl, countEl);
  const hintEl = levelNo === 1 ? h('div', { class: 'hint', text: t('hint') }) : null;
  if (hintEl) hud.appendChild(hintEl);

  const boardEl = h('div');
  const area = h('div', { class: 'board-area' }, [boardEl]);
  const controls = h('div', { class: 'controls' }, [
    button(t('undo'), () => enqueue({ kind: 'undo' })),
    button(t('restart'), () => enqueue({ kind: 'restart' })),
    button(t('toLevels'), showLevels),
  ]);
  const panel = h('div', { class: 'clear-panel hidden', role: 'dialog', 'aria-modal': 'true' });
  const node = h('div', { class: 'screen play' }, [hud, area, controls, panel]);

  const state = {
    levelNo, data, game, panel, cleared: false, busy: false, queue: [], timers: [], alive: true,
    hintMove: levelNo === 1 ? data.solution.split(/\s+/)[0] : null,
  };
  play = state;

  const later = (fn, ms) => {
    const id = setTimeout(() => { if (state.alive) fn(); }, ms);
    state.timers.push(id);
  };

  const view = new BoardView(boardEl, game, {
    onArrow: (move) => enqueue({ kind: 'shift', move }),
    onLocked: (type, index) => view.shake(type, index),
  }, t);
  state.view = view;

  function updateHud() {
    movesEl.textContent = t('moves', { n: game.moves });
    view.setHint(state.hintMove && game.moves === 0 && !state.cleared ? state.hintMove : null);
    if (hintEl) hintEl.classList.toggle('faded', game.moves > 0);
  }

  function enqueue(action) {
    if (!state.alive || state.cleared) return;
    state.queue.push(action);
    pump();
  }
  state.enqueue = enqueue;

  function pump() {
    while (!state.busy && !state.cleared && state.queue.length) {
      const act = state.queue.shift();
      let anim = null;
      if (act.kind === 'shift') {
        if (game.shift(act.move)) anim = act.move;
        else view.shake(act.move.type, act.move.index);
      } else if (act.kind === 'undo') {
        anim = game.undo();
      } else if (act.kind === 'restart') {
        if (game.moves > 0) {
          game.restart();
          view.renderTiles();
        }
      }
      updateHud();
      if (anim) {
        view.animate(anim);
        state.busy = true;
        later(() => {
          state.busy = false;
          if (game.isCleared()) onClear();
          else pump();
        }, LAYOUT.animMs);
      }
    }
  }

  async function onClear() {
    state.cleared = true;
    state.queue.length = 0;
    const moves = game.moves;
    const perfect = moves <= data.min;
    recordClear(save, levelNo, moves, data.min);
    persist();
    updateHud();
    await view.showPath(game.path());
    if (!state.alive) return;
    showClearPanel(moves, perfect);
  }

  function showClearPanel(moves, perfect) {
    panel.innerHTML = '';
    const isLast = levelNo === LEVEL_COUNT;
    const card = h('div', { class: 'clear-card' }, [
      perfect ? h('div', { class: 'clear-crown', html: CROWN_SVG }) : null,
      h('h2', { class: 'clear-title', text: t('clear') }),
      h('p', { class: 'clear-result', text: t('result', { n: moves, m: data.min }) }),
      perfect ? h('p', { class: 'clear-perfect', text: t('perfect') }) : null,
      isLast ? h('p', { class: 'clear-all', text: t('allClear') }) : null,
      h('div', { class: 'clear-buttons' }, [
        isLast ? null : (() => {
          const b = button(t('next'), () => startLevel(levelNo + 1), 'btn primary');
          b.setAttribute('data-autofocus', '');
          return b;
        })(),
        button(t('again'), () => startLevel(levelNo)),
        button(t('toLevels'), showLevels),
      ]),
    ]);
    panel.appendChild(card);
    panel.classList.remove('hidden');
    const f = card.querySelector('[data-autofocus]') || card.querySelector('button');
    if (f) f.focus({ preventScroll: true });
  }

  attachDrag(view.field, {
    view,
    isLocked: (type, index) => isLocked(game.puzzle, type, index),
    onStep: (move) => enqueue({ kind: 'shift', move }),
    onLocked: (type, index) => view.shake(type, index),
    enabled: () => state.alive && !state.cleared,
  });

  // Fit the board: largest square that fits the board area.
  const fit = () => {
    const rect = area.getBoundingClientRect();
    const size = Math.min(rect.width, rect.height) - LAYOUT.boardMargin * 2;
    const u = Math.max(LAYOUT.minUnit, Math.min(LAYOUT.maxUnit, Math.floor(size / (game.n + 2))));
    view.setUnit(u);
  };
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
  window.addEventListener('resize', fit);

  show('play', node, () => {
    state.alive = false;
    state.timers.forEach(clearTimeout);
    if (ro) ro.disconnect();
    window.removeEventListener('resize', fit);
    if (play === state) play = null;
  });
  if (ro) ro.observe(area);
  fit();
  updateHud();

  // ?demo=1: play the sample answer automatically.
  if (opts.demo) {
    parseSolution(data.solution).forEach((move, i) => {
      later(() => enqueue({ kind: 'shift', move }), LAYOUT.demoIntervalMs * (i + 1));
    });
  }
}

// ---------- global input ----------
attachKeys(window, {
  undo: () => {
    if (!play || play.cleared) return false;
    play.enqueue({ kind: 'undo' });
    return true;
  },
  restart: () => {
    if (!play || play.cleared) return false;
    play.enqueue({ kind: 'restart' });
    return true;
  },
  back: () => {
    if (!current) return false;
    if (current.name === 'play') { showLevels(); return true; }
    if (current.name === 'levels') { showTitle(); return true; }
    return false;
  },
});

// No long-press menu, double-tap zoom or pinch zoom on the game.
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
document.addEventListener('gesturestart', (e) => e.preventDefault());

// ---------- start ----------
if (params.level) startLevel(params.level, { demo: params.demo });
else if (params.demo) startLevel(1, { demo: true });
else showTitle();
