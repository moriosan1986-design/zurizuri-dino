// Dino Drift / ずりずりダイノ — app entry: screens, play loop, saving.
import { LEVELS, LEVEL_COUNT } from './levels.js';
import { Game, rewindTiming, joinedCells } from './game.js';
import { decisiveSchedule } from './meet.js';
import { isLocked, parseSolution, formatMove } from './board.js';
import { findHint } from './solver.js';
import { BoardView, TitleBoard, createDino, showLockNote } from './view.js';
import { attachDrag, attachKeys } from './input.js';
import { LAYOUT, MEET } from './layout.js';
import { t as translate, detectLang, clearLines } from './i18n.js';
import { parseParams } from './params.js';
import {
  loadSave, writeSave, clearSave, recordClear, continueLevel, allCleared, allPerfect,
} from './storage.js';
import { ERAS, eraOf, isEraStart, eraCssVars } from './eras.js';
import { Sound } from './sound.js';
import { DriftMap, driftStage, STAGE_COUNT } from './drift-map.js';

const storage = (() => {
  try { return window.localStorage; } catch (e) { return null; }
})();

const params = parseParams(window.location.search, LEVEL_COUNT, STAGE_COUNT);
if (params.reset) clearSave(storage);
const save = loadSave(storage);
let lang = params.lang || save.lang || detectLang(navigator.language);

const app = document.getElementById('app');
const t = (key, vars) => translate(lang, key, vars);

const CROWN_SVG = '<svg class="crown" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8 L7.5 12 L12 5 L16.5 12 L21 8 L19 19 H5 Z"/></svg>';
const HINT_NOTE_MS = 2500; // how long "Try starting over" stays
const SPEAKER_SVG = '<svg class="speaker" viewBox="0 0 24 24" aria-hidden="true"><path class="body" d="M3 9 H7 L12 5 V19 L7 15 H3 Z"/><path class="waves" d="M15.5 9 a4 4 0 0 1 0 6 M18 6.5 a7.5 7.5 0 0 1 0 11"/><path class="mute" d="M15.5 9.5 L21 15 M21 9.5 L15.5 15"/></svg>';

// ---------- sound ----------
const sound = new Sound({ enabled: save.sound });
// Browsers only allow audio after a user gesture: start it on the first tap / key.
const unlockAudio = () => sound.unlock();
// (Touch screens count the end of a tap as the gesture, so listen to both.)
for (const ev of ['pointerdown', 'pointerup', 'touchend', 'keydown']) {
  document.addEventListener(ev, unlockAudio, { capture: true });
}

const reducedMotion = () => typeof window.matchMedia === 'function'
  && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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
  return h('button', {
    type: 'button',
    class: cls,
    text: label,
    onclick: (e) => {
      sound.click();
      onClick(e);
    },
  });
}

// Sound ON/OFF. `iconOnly` for the play screen (small corner button).
function soundButton(iconOnly) {
  const b = h('button', { type: 'button' });
  const render = () => {
    const label = t(save.sound ? 'soundOn' : 'soundOff');
    b.className = `btn small sound-btn${iconOnly ? ' icon' : ''}${save.sound ? '' : ' off'}`;
    if (iconOnly) {
      b.innerHTML = SPEAKER_SVG;
      b.setAttribute('aria-label', label);
      b.title = label;
    } else {
      b.textContent = label;
    }
    b.setAttribute('aria-pressed', save.sound ? 'true' : 'false');
  };
  b.addEventListener('click', () => {
    save.sound = !save.sound;
    persist();
    sound.setEnabled(save.sound);
    sound.click();
    render();
  });
  render();
  return b;
}

// The era's two dinos facing each other (A on the left looking right).
// Only the dino colors are set on `colorNode`, for the round fallback.
function eraDinos(era, colorNode) {
  colorNode.style.setProperty('--dino-a', era.colors.dinoA);
  colorNode.style.setProperty('--dino-b', era.colors.dinoB);
  return [
    createDino(document, 'a', era.dinoA, { tag: 'span', facing: 'right' }),
    createDino(document, 'b', era.dinoB, { tag: 'span', facing: 'left' }),
  ];
}

function applyEra(node, era) {
  for (const [k, v] of Object.entries(eraCssVars(era))) node.style.setProperty(k, v);
  node.classList.add(`era-${era.id}`);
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
  sound.setAmbient(name === 'play');
  const first = node.querySelector('[data-autofocus]');
  if (first) first.focus({ preventScroll: true });
}

function showTitle() {
  applyLangToDocument();
  // A tiny board in the era last played (Triassic the first time): its middle
  // column slides up and connects the era's two dinos, then back, over and over.
  const era = eraOf(save.last) || ERAS[0];
  const art = h('div', { class: 'title-art', 'aria-hidden': 'true' });
  applyEra(art, era);
  const mini = new TitleBoard(art, { a: era.dinoA, b: era.dinoB }, { reduced: reducedMotion() });
  const node = h('div', { class: 'screen title' }, [
    art,
    h('h1', { class: 'game-title', text: t('gameTitle') }),
    h('p', { class: 'byline', text: t('byline') }),
    h('div', { class: 'menu' }, [
      (() => {
        const b = button(t('play'), () => startLevel(continueLevel(save, LEVEL_COUNT)), 'btn primary');
        b.setAttribute('data-autofocus', '');
        return b;
      })(),
      button(t('selectLevel'), showLevels),
      soundButton(false),
      button(t('language'), () => {
        lang = lang === 'ja' ? 'en' : 'ja';
        save.lang = lang;
        persist();
        showTitle();
      }, 'btn small'),
    ]),
  ]);
  // Leaving the title (or redrawing it) stops the loop: no timers left behind.
  show('title', node, () => mini.stop());
  mini.start();
}

// The drift globe: the stage comes from the clears (?map=N shows stage N).
// A stage not shown before turns in once from the last one seen; it is saved
// right away, so it does not play again (even if the screen is left early).
function levelsMap() {
  const stage = params.map || driftStage(save.cleared);
  let from = null;
  if (!params.map && stage > save.mapSeen) {
    from = save.mapSeen;
    save.mapSeen = stage;
    persist();
  }
  return new DriftMap(document, {
    stage, from, t, reduced: reducedMotion(), onDrift: () => sound.drift(),
  });
}

function showLevels() {
  applyLangToDocument();
  const map = levelsMap();
  const groups = h('div', { class: 'era-groups' });
  const next = continueLevel(save, LEVEL_COUNT);
  for (const era of ERAS) {
    const grid = h('div', { class: 'level-grid' });
    for (let i = era.first; i <= Math.min(era.last, LEVEL_COUNT); i++) {
      const cleared = !!save.cleared[i];
      const perfect = !!save.perfect[i];
      const b = h('button', {
        type: 'button',
        class: `level-btn${cleared ? ' cleared' : ''}${perfect ? ' perfect' : ''}`,
        onclick: () => { sound.click(); startLevel(i); },
      }, [
        h('span', { class: 'num', text: String(i) }),
        perfect ? h('span', { class: 'mark', html: CROWN_SVG }) : cleared ? h('span', { class: 'mark check', text: '✓' }) : null,
      ]);
      b.setAttribute('aria-label', `${t(era.nameKey)} ${t('levelLabel', { n: i })}`);
      if (i === next) b.setAttribute('data-autofocus', '');
      grid.appendChild(b);
    }
    const dinos = h('span', { class: 'era-dinos', 'aria-hidden': 'true' });
    const group = h('section', { class: 'era-group' }, [
      h('h3', {}, [
        h('span', { class: 'era-title', text: t(era.nameKey) }),
        h('span', { class: 'era-range', text: t('eraLevels', { a: era.first, b: era.last }) }),
        dinos,
      ]),
      grid,
    ]);
    applyEra(group, era);
    dinos.append(...eraDinos(era, dinos));
    groups.appendChild(group);
  }
  const node = h('div', { class: 'screen levels' }, [
    h('header', { class: 'levels-head' }, [
      button(t('back'), showTitle, 'btn small back'),
      h('h2', { text: t('selectLevel') }),
    ]),
    // The globe on the left, the era buttons on the right (stacked on narrow
    // portrait screens), both centered vertically.
    h('div', { class: 'levels-body' }, [map.el, groups]),
  ]);
  show('levels', node, () => map.stop());
  map.start();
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
  // "Try starting over" when the hint finds nothing (shown for a moment).
  const hintNoteEl = h('div', { class: 'hint-note', 'aria-live': 'polite' });
  hud.appendChild(hintNoteEl);

  const boardEl = h('div');
  const area = h('div', { class: 'board-area' }, [boardEl]);
  const restartBtn = button(t('restart'), () => enqueue({ kind: 'restart' }));
  const controls = h('div', { class: 'controls' }, [
    button(t('undo'), () => enqueue({ kind: 'undo' })),
    restartBtn,
    button(t('hintButton'), () => enqueue({ kind: 'hint' })),
    button(t('toLevels'), showLevels),
  ]);
  const panel = h('div', { class: 'clear-panel hidden', role: 'dialog', 'aria-modal': 'true' });
  const node = h('div', { class: 'screen play' }, [soundButton(true), hud, area, controls, panel]);
  const era = eraOf(levelNo);
  if (era) applyEra(node, era);

  const state = {
    levelNo, data, game, panel, cleared: false, busy: false, queue: [], timers: [], alive: true,
    hintMove: levelNo === 1 ? data.solution.split(/\s+/)[0] : null,
    // Hint button: the lit move ("r1+"), the search running, and whether a
    // hint was shown in this try (no crown then; restart clears it).
    hintKey: null, hintJob: null, hintUsed: false, noteSeq: 0,
  };
  play = state;

  const later = (fn, ms) => {
    const id = setTimeout(() => { if (state.alive) fn(); }, ms);
    state.timers.push(id);
  };

  const lockedFeedback = (type, index) => {
    sound.locked();
    view.shake(type, index);
  };
  const view = new BoardView(boardEl, game, {
    onArrow: (move) => enqueue({ kind: 'shift', move }),
    onLocked: lockedFeedback,
  }, t, era ? { a: era.dinoA, b: era.dinoB } : {}, { lockNote: showLockNote(levelNo) });
  state.view = view;

  function updateHud() {
    movesEl.textContent = t('moves', { n: game.moves });
    const firstHint = state.hintMove && game.moves === 0 ? state.hintMove : null;
    view.setHint(state.cleared ? null : state.hintKey || firstHint);
    if (hintEl) hintEl.classList.toggle('faded', game.moves > 0);
  }

  // The board changes: the lit hint (and a search still running) is dropped.
  function dropHint() {
    state.hintKey = null;
    if (state.hintJob) state.hintJob.cancel();
    state.hintJob = null;
  }

  // Hint: light the next move of a shortest answer from the board as it is now.
  // The search runs in small pieces, so play goes on meanwhile.
  function startHint() {
    dropHint();
    const job = findHint(game.puzzle, game.cells, (move) => {
      if (!state.alive || state.hintJob !== job) return;
      state.hintJob = null;
      if (state.cleared) return;
      if (move) {
        state.hintKey = formatMove(move);
        state.hintUsed = true;
        updateHud();
      } else {
        noHint();
      }
    });
    state.hintJob = job;
  }

  // Nothing within the limit: nudge "Restart" and say so for a moment.
  function noHint() {
    restartBtn.classList.remove('nudge');
    void restartBtn.offsetWidth;
    restartBtn.classList.add('nudge');
    hintNoteEl.textContent = t('hintNone');
    hintNoteEl.classList.add('show');
    const seq = ++state.noteSeq;
    later(() => {
      if (seq !== state.noteSeq) return; // a newer note is showing
      restartBtn.classList.remove('nudge');
      hintNoteEl.classList.remove('show');
    }, HINT_NOTE_MS);
  }

  function enqueue(action) {
    if (!state.alive || state.cleared) return;
    state.queue.push(action);
    pump();
  }
  state.enqueue = enqueue;

  // Restart: wind the moves back one by one (each an undo), quickly.
  function rewind() {
    const steps = game.moves;
    const { stepMs, totalMs } = rewindTiming(steps);
    state.busy = true;
    for (let k = 0; k < steps; k++) {
      later(() => {
        const inv = game.undo();
        if (!inv) return;
        view.animate(inv, { ms: stepMs });
        sound.rewind(inv.type);
        updateHud();
      }, k * stepMs);
    }
    later(() => {
      state.busy = false;
      pump();
    }, totalMs);
  }

  function pump() {
    while (!state.busy && !state.cleared && state.queue.length) {
      const act = state.queue.shift();
      let anim = null;
      let decisive = false;
      let joined = []; // land that joined a dino's island ("pop", shifts only)
      if (act.kind === 'shift') {
        // Decided before moving: does this move connect the two dinos?
        decisive = game.wouldClear(act.move);
        const before = game.cells;
        if (game.shift(act.move)) {
          anim = act.move;
          dropHint();
          if (!decisive) {
            sound.shift(anim.type);
            sound.moveNote(game.moves);
            joined = joinedCells(before, game.n, anim, game.puzzle.a, game.puzzle.b);
          }
        } else {
          decisive = false;
          lockedFeedback(act.move.type, act.move.index);
        }
      } else if (act.kind === 'undo') {
        // The inverse move: the same slide played backwards.
        anim = game.undo();
        if (anim) {
          dropHint();
          sound.undo(anim.type);
          sound.moveNote(game.moves);
        }
      } else if (act.kind === 'hint') {
        startHint();
        continue;
      } else if (act.kind === 'restart') {
        // Back to the start: a new try, so the crown is possible again.
        dropHint();
        state.hintUsed = false;
        updateHud();
        if (game.moves > 0) {
          rewind();
          return;
        }
      }
      if (decisive) {
        // The clearing move: slow then snap, "gachi", board nudge, short pause.
        // Inputs stop here; the meeting show starts after the pause.
        state.cleared = true;
        state.queue.length = 0;
        const reduced = reducedMotion();
        const ds = decisiveSchedule(reduced);
        updateHud();
        view.animate(anim, { decisive: true, reduced });
        const type = anim.type;
        const snapMoves = game.moves;
        later(() => { sound.snap(type); sound.snapNote(snapMoves, data.min); }, ds.snap);
        later(onClear, ds.show);
        return;
      }
      updateHud();
      if (anim) {
        view.animate(anim);
        state.busy = true;
        later(() => {
          state.busy = false;
          if (game.isCleared()) {
            onClear();
            return;
          }
          // Land joined a dino's island: it pops right after the slide.
          if (joined.length) {
            view.pop(joined, { reduced: reducedMotion() });
            sound.pop(joined.length);
          }
          pump();
        }, LAYOUT.animMs);
      }
    }
  }

  async function onClear() {
    state.cleared = true;
    state.queue.length = 0;
    dropHint();
    const moves = game.moves;
    const hinted = state.hintUsed;
    const perfect = !hinted && moves <= data.min;
    const wasAllCleared = allCleared(save, LEVEL_COUNT);
    // With a hint: the ✓ only, no crown (a crown won before stays).
    recordClear(save, levelNo, hinted ? Infinity : moves, data.min);
    persist();
    updateHud();
    // The ending comes after the clear that completes all levels, and after
    // level 20 whenever everything is cleared.
    const ending = allCleared(save, LEVEL_COUNT) && (!wasAllCleared || levelNo === LEVEL_COUNT);

    // Meeting show; a tap anywhere skips to the clear panel.
    let meetPlayed = false;
    let skipped = false;
    const meetShow = view.playMeet(game.path(), {
      reduced: reducedMotion(),
      perfect,
      onNote: (i) => sound.pathNote(i),
      onMeet: () => { meetPlayed = true; sound.meet(); },
      onFanfare: () => sound.fanfare(),
    });
    state.meet = meetShow;
    const skipTap = (e) => {
      if (e.target.closest && e.target.closest('.sound-btn')) return;
      skipped = true;
      meetShow.skip();
    };
    node.addEventListener('pointerdown', skipTap, { capture: true });
    await meetShow.done;
    node.removeEventListener('pointerdown', skipTap, { capture: true });
    state.meet = null;
    if (!state.alive) return;
    if (!meetPlayed) sound.meet();
    // Fanfare after the two meeting notes, unless the show already played it.
    if (perfect && !meetShow.fanfarePlayed()) later(() => sound.fanfare(), MEET.fanfareDelayMs);
    showClearPanel(moves, perfect, hinted, ending, skipped);
  }

  function showClearPanel(moves, perfect, hinted, ending, skipped) {
    panel.innerHTML = '';
    const isLast = levelNo === LEVEL_COUNT;
    const card = h('div', { class: 'clear-card' }, [
      perfect ? h('div', { class: 'clear-crown drop', html: CROWN_SVG }) : null,
      h('h2', { class: 'clear-title', text: t('clear') }),
      ...clearLines(moves, data.min, hinted).map((l) => h('p', { class: l.cls, text: t(l.key, l.vars) })),
      ending ? h('p', { class: 'clear-all', text: t('allClear') }) : null,
      h('div', { class: 'clear-buttons' }, [
        ending || !isLast ? (() => {
          const b = button(t('next'), () => (ending ? showEnding() : startLevel(levelNo + 1)), 'btn primary');
          b.setAttribute('data-autofocus', '');
          return b;
        })() : null,
        button(t('again'), () => startLevel(levelNo)),
        button(t('toLevels'), showLevels),
      ]),
    ]);
    card.style.setProperty('--crown-ms', `${MEET.crownDropMs}ms`);
    card.style.setProperty('--bounce-ms', `${MEET.perfectBounceMs}ms`);
    panel.appendChild(card);
    panel.classList.remove('hidden');
    // After a skip tap, ignore the rest of that tap so it cannot hit a button.
    if (skipped) {
      panel.style.pointerEvents = 'none';
      later(() => { panel.style.pointerEvents = ''; }, 300);
    }
    const f = card.querySelector('[data-autofocus]') || card.querySelector('button');
    if (f) f.focus({ preventScroll: true });
    if (ending && opts.demo) later(showEnding, LAYOUT.demoEndingDelayMs);
  }

  attachDrag(view.field, {
    view,
    isLocked: (type, index) => isLocked(game.puzzle, type, index),
    onStep: (move) => enqueue({ kind: 'shift', move }),
    onLocked: lockedFeedback,
    enabled: () => state.alive && !state.cleared,
  });

  // Era name on the first level of each era (tap to skip).
  let introMs = 0;
  if (era && isEraStart(levelNo)) {
    introMs = LAYOUT.eraIntroMs;
    const intro = h('div', { class: 'era-intro', 'aria-live': 'polite' }, [
      h('p', { class: 'era-name', text: t(era.nameKey) }),
    ]);
    intro.style.setProperty('--era-ms', `${LAYOUT.eraIntroMs}ms`);
    const close = () => intro.remove();
    intro.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      close();
    });
    node.appendChild(intro);
    later(close, LAYOUT.eraIntroMs);
  }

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
    dropHint();
    state.timers.forEach(clearTimeout);
    if (state.meet) state.meet.skip();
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
      later(() => enqueue({ kind: 'shift', move }), introMs + LAYOUT.demoIntervalMs * (i + 1));
    });
  }
}

// ---------- ending (after all 20 levels) ----------
function showEnding() {
  applyLangToDocument();
  const perfect = allPerfect(save, LEVEL_COUNT);
  // The globe as it is today, small.
  const map = new DriftMap(document, { stage: STAGE_COUNT, t, small: true });
  const node = h('div', { class: 'screen ending' }, [
    map.el,
    h('p', { class: 'ending-text', text: t('endingText') }),
    perfect ? h('p', { class: 'ending-perfect' }, [
      h('span', { class: 'mark', html: CROWN_SVG }),
      h('span', { text: t('endingPerfect') }),
    ]) : null,
    h('div', { class: 'menu' }, [
      (() => {
        const b = button(t('toTitle'), showTitle, 'btn primary');
        b.setAttribute('data-autofocus', '');
        return b;
      })(),
      button(t('toLevels'), showLevels),
    ]),
  ]);
  show('ending', node);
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
  hint: () => {
    if (!play || play.cleared) return false;
    play.enqueue({ kind: 'hint' });
    return true;
  },
  back: () => {
    if (!current) return false;
    if (current.name === 'play') { showLevels(); return true; }
    if (current.name === 'levels' || current.name === 'ending') { showTitle(); return true; }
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
