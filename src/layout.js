// Layout / timing numbers in one place (tuned on the chat side with ?demo=1).
export const LAYOUT = {
  // Board is (arrow + n cells + arrow) units wide and tall.
  maxUnit: 96, // px, upper bound of one cell on big screens
  minUnit: 40, // px, never smaller than this even on tiny screens
  boardMargin: 4, // px, space kept around the board inside its area
  animMs: 120, // shift animation (undo uses the same speed)
  // Shift easing with a small overshoot ("goes a bit too far and settles").
  // scripts/check.js checks that the overshoot stays within maxOvershoot.
  shiftEase: [0.3, 1.12, 0.6, 1], // cubic-bezier control points
  maxOvershoot: 0.04,
  // The decisive move (the one that connects A and B): heavier and slower.
  decisiveMs: 260,
  // Slow for the first ~60% of the time, then snaps in (overshoot <= maxOvershoot).
  decisiveEase: [0.78, 0, 0.88, 1.1],
  decisiveSlowPart: 0.6, // check.js: progress at this time stays <= decisiveSlowMax
  decisiveSlowMax: 0.4,
  bumpPx: 4, // whole board nudges this far in the shift direction when it snaps
  bumpMs: 120,
  decisivePauseMs: 150, // pause after the snap before the path show
  rewindStepMs: 40, // restart: moves are wound back one by one
  rewindMaxMs: 400, // ...but never longer than this in total
  demoIntervalMs: 600, // ?demo=1 step interval
  dragThresholdPx: 8, // movement before a drag picks its axis
  dragStepCells: 1, // cells of drag distance per shift
  shakeMs: 360, // locked line shake (3px, two round trips; see style.css)
  eraIntroMs: 1200, // era name shown on levels 1 / 7 / 14
  demoEndingDelayMs: 1800, // ?demo=1: wait on the clear panel before the ending
};

// Locked lines are shown as a faint dark lane over the whole row / column;
// movable lines light up while hovered (mouse) or pressed / dragged.
// The numbers go to CSS variables (see BoardView.build and style.css).
export const LANES = {
  dark: 0.16, // locked lane: black at this opacity over land and sea
  stripe: 0.06, // thin 45deg stripes inside the lane (not only color tells "locked")
  stripeWidth: 0.05, // stripe line width (cells)
  stripePeriod: 0.2, // stripe line + gap (cells)
  flashDark: 0.28, // trying to move a locked line: the lane gets this dark...
  flashMs: 300, // ...and fades back in this time
  light: 0.18, // movable line under the mouse / finger: white at this opacity
  lockNoteMs: 3000, // level 1: "locked" next to the lock marks, until the first shift or this time
};

// Title picture: a tiny board (2 rows x 5 columns) whose middle column slides
// up to connect the two dinos, then back down, over and over (src/view.js
// TitleBoard). The slide uses LAYOUT.animMs / shiftEase, the light wave MEET.
export const TITLE_BOARD = {
  top: 'A#.#B', // upper row: middle is sea, the dinos are not connected
  bottom: '..#..', // lower row (faint): its middle land comes up
  shift: 2, // the column that slides
  unitPx: 64, // one cell on big screens (CSS shrinks it on small screens)
  headroom: 0.3, // cells kept above the upper row (sticker heads, heart)
  lowerOpacity: 0.5, // the lower row is drawn this faint
  heartRow: 0.35, // heart position (rows from the top; .heart is drawn 0.78 rows up)
  waitMs: 1200, // apart, before the column slides up
  holdMs: 1800, // connected (heart shown), before it slides back down
};

// Dino stickers (assets/dinos/*.webp, 512x512, facing right, feet near the bottom).
// The art is wide and low, so it is drawn a bit wider than one cell.
export const DINO_ART = {
  width: 1.15, // sticker width (and height, it is square) in cells
  foot: 0.12, // the sticker's bottom edge sits this far above the cell's bottom (cells)
  shadowWidth: 0.7, // oval shadow under the feet (cells)
  shadowHeight: 0.16,
  turnMs: 120, // turning around (left <-> right) while walking
};

// The meeting show after a clear (about 2.2 s in total for a typical path).
export const MEET = {
  pathStepMs: 45, // 1. path cells lift and light one by one (a wave), A side first
  pathLiftMs: 180, // one cell goes up and back down in this time
  pathLiftPx: 6,
  pathMaxMs: 500, // the whole wave never takes longer (long paths step faster)
  pauseAfterPathMs: 200,
  walkStepMs: 100, // 2. dinos run one cell per step, hopping a little (was a 150 ms walk)
  // 2'. while they run, ferns / grass / flowers (src/eras.js bloom) sprout on the
  // path cells from both ends toward the middle, one cell per walkStepMs.
  sproutMin: 2, // sprouts per cell: 2 or 3
  sproutMax: 3,
  sproutMs: 320, // one sprout pops up with a little bounce
  sproutMaxDelayMs: 60, // sprouts of one cell start within this time
  dustMs: 320, // a small puff of dust at the feet, once per running step
  pauseAfterWalkMs: 120,
  jumpMs: 420, // 4. one high hop together, then a big heart bursts out
  heartMs: 700, // heart stays before the clear panel
  heartBits: 4, // small hearts flying out of the big one
  heartBitMs: 600,
  sameCellOffset: 0.24, // odd path: both dinos share the middle cell, pushed apart by this (cells)
  reducedPanelDelayMs: 300, // prefers-reduced-motion: wait after lighting the path
  crownDropMs: 520, // "perfect": crown falls into the clear card
  // "perfect" only (minimum moves): confetti from the top of the board and a fanfare.
  confettiCount: 40,
  confettiMs: 1200, // every piece has landed by then
  confettiMaxDelayMs: 300, // pieces start within this time
  fanfareDelayMs: 320, // after the two meeting notes
  perfectBounceMs: 500, // the "perfect" text on the clear card bounces once
};
