// Gesture logic from MediaPipe hand landmarks (21 points per hand, each {x, y, z}
// with x and y normalised 0 to 1). Pure functions, so they can be tested with
// made-up landmarks and no camera.
//
// Landmark numbers used: 0 wrist, 4 thumb tip, 8 index fingertip, 9 middle finger knuckle.

export const LM = { WRIST: 0, THUMB_TIP: 4, INDEX_TIP: 8, MIDDLE_MCP: 9 };

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Hand size on screen: wrist to the middle knuckle. Used to make the pinch
// measurement independent of how far the hand is from the camera.
export function handSize(lm) {
  return dist(lm[LM.WRIST], lm[LM.MIDDLE_MCP]);
}

// Thumb tip to index tip distance divided by hand size. Small = pinching.
export function pinchRatio(lm) {
  const size = handSize(lm);
  if (size < 1e-6) return Infinity; // degenerate hand, treat as not pinching
  return dist(lm[LM.THUMB_TIP], lm[LM.INDEX_TIP]) / size;
}

// Pinch with hysteresis: start pinching below `on`, stop only above `off`.
// The gap between the two stops the note stuttering when the fingers hover near the threshold.
export function updatePinch(wasPinching, ratio, on = 0.28, off = 0.4) {
  if (wasPinching) return ratio < off;
  return ratio < on;
}

// Vertical position used for pitch: the index fingertip.
export function pitchHeight(lm) {
  return lm[LM.INDEX_TIP].y;
}
