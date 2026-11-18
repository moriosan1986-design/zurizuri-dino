// Layout / timing numbers in one place (tuned on the chat side with ?demo=1).
export const LAYOUT = {
  // Board is (arrow + n cells + arrow) units wide and tall.
  maxUnit: 96, // px, upper bound of one cell on big screens
  minUnit: 40, // px, never smaller than this even on tiny screens
  boardMargin: 4, // px, space kept around the board inside its area
  animMs: 150, // shift animation
  demoIntervalMs: 600, // ?demo=1 step interval
  pathStepMs: 90, // clear: delay between lighting each path cell
  clearDelayMs: 350, // clear: wait after the last path cell before the panel
  dragThresholdPx: 8, // movement before a drag picks its axis
  dragStepCells: 1, // cells of drag distance per shift
  shakeMs: 360, // locked line shake
};
