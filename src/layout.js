// Layout / timing numbers in one place (tuned on the chat side with ?demo=1).
export const LAYOUT = {
  // Board is (arrow + n cells + arrow) units wide and tall.
  maxUnit: 96, // px, upper bound of one cell on big screens
  minUnit: 40, // px, never smaller than this even on tiny screens
  boardMargin: 4, // px, space kept around the board inside its area
  animMs: 150, // shift animation
  // Shift easing with a small overshoot ("goes a bit too far and settles").
  // scripts/check.js checks that the overshoot stays within maxOvershoot.
  shiftEase: [0.3, 1.12, 0.6, 1], // cubic-bezier control points
  maxOvershoot: 0.04,
  demoIntervalMs: 600, // ?demo=1 step interval
  dragThresholdPx: 8, // movement before a drag picks its axis
  dragStepCells: 1, // cells of drag distance per shift
  shakeMs: 360, // locked line shake (3px, two round trips; see style.css)
  eraIntroMs: 1200, // era name shown on levels 1 / 7 / 14
  demoEndingDelayMs: 1800, // ?demo=1: wait on the clear panel before the ending
};

// The meeting show after a clear (about 2.5 s in total for a typical path).
export const MEET = {
  pathStepMs: 60, // 1. path cells light up one by one, A side first
  pauseAfterPathMs: 200,
  walkStepMs: 180, // 2. dinos walk one cell per step, bobbing
  pauseAfterWalkMs: 120,
  jumpMs: 420, // 4. one hop together, then a heart pops up
  heartMs: 700, // heart stays before the clear panel
  sameCellOffset: 0.24, // odd path: both dinos share the middle cell, pushed apart by this (cells)
  reducedPanelDelayMs: 300, // prefers-reduced-motion: wait after lighting the path
  crownDropMs: 520, // "perfect": crown falls into the clear card
};
