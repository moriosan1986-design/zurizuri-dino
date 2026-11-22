// Pointer dragging on the field and keyboard shortcuts.
import { LAYOUT } from './layout.js';

// opts: { view, isLocked(type, index), onStep(move), onLocked(type, index), enabled() }
// Horizontal drag moves the row, vertical drag the column; one shift per cell
// of distance. Dragging back shifts back (each step still counts as a move).
export function attachDrag(field, opts) {
  let drag = null;

  field.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (!opts.enabled()) return;
    const cell = opts.view.cellAt(e.clientX, e.clientY);
    if (!cell) return;
    e.preventDefault();
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, cell, axis: null, index: 0, applied: 0, locked: false };
    try { field.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });

  field.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    e.preventDefault();
    const dx = e.clientX - drag.x0;
    const dy = e.clientY - drag.y0;
    if (!drag.axis) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < LAYOUT.dragThresholdPx) return;
      drag.axis = Math.abs(dx) >= Math.abs(dy) ? 'r' : 'c';
      drag.index = drag.axis === 'r' ? drag.cell.r : drag.cell.c;
      drag.locked = opts.isLocked(drag.axis, drag.index);
    }
    if (!opts.enabled()) return;
    const d = drag.axis === 'r' ? dx : dy;
    const step = opts.view.unit * LAYOUT.dragStepCells;
    const target = Math.trunc(d / step);
    if (drag.locked) {
      if (target !== 0 && !drag.lockShown) {
        drag.lockShown = true;
        opts.onLocked(drag.axis, drag.index);
      }
      return;
    }
    while (drag.applied < target) {
      drag.applied++;
      opts.onStep({ type: drag.axis, index: drag.index, dir: 1 });
    }
    while (drag.applied > target) {
      drag.applied--;
      opts.onStep({ type: drag.axis, index: drag.index, dir: -1 });
    }
  });

  const end = (e) => {
    if (drag && e.pointerId === drag.id) drag = null;
  };
  field.addEventListener('pointerup', end);
  field.addEventListener('pointercancel', end);
  field.addEventListener('lostpointercapture', end);
}

// handlers: { undo(), restart(), hint(), back() }; each returns true when it
// did something (then the key's default action is stopped).
export function attachKeys(target, handlers) {
  target.addEventListener('keydown', (e) => {
    if (e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) {
      if (handlers.undo()) e.preventDefault();
    } else if (k === 'r' && !e.ctrlKey && !e.metaKey) {
      if (handlers.restart()) e.preventDefault();
    } else if (k === 'h' && !e.ctrlKey && !e.metaKey) {
      if (handlers.hint && handlers.hint()) e.preventDefault();
    } else if (e.key === 'Escape') {
      if (handlers.back()) e.preventDefault();
    }
  });
}
