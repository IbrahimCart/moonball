// Gesture maths from MediaPipe hand landmarks (21 points per hand, each {x, y, z}, x and y
// normalised 0..1 in the camera image). Pure functions, testable with made-up landmarks.
//
// Adapted from Air Orchestra's src/gestures.js (pinch ratio with hysteresis), extended with a fist
// check and finger counting for this game. Keep this file's exports stable: a trained gesture
// model can replace these rule-based checks later without touching handInput.js.
//
// Landmark numbers: 0 wrist; thumb 1-4; index 5-8; middle 9-12; ring 13-16; pinky 17-20
// (for each finger: knuckle (MCP), PIP, DIP, tip).

export const LM = {
  WRIST: 0,
  THUMB_TIP: 4,
  INDEX_MCP: 5,
  INDEX_TIP: 8,
  MIDDLE_MCP: 9,
  MIDDLE_TIP: 12,
  RING_TIP: 16,
  PINKY_MCP: 17,
  PINKY_TIP: 20,
};
const FINGERS = [
  { mcp: 5, pip: 6, tip: 8 },
  { mcp: 9, pip: 10, tip: 12 },
  { mcp: 13, pip: 14, tip: 16 },
  { mcp: 17, pip: 18, tip: 20 },
];

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Hand size on screen: wrist to the middle knuckle (makes measurements distance-independent). */
export function handSize(lm) {
  return dist(lm[LM.WRIST], lm[LM.MIDDLE_MCP]);
}

/** Thumb tip to index tip distance divided by hand size. Small = pinching. (Air Orchestra) */
export function pinchRatio(lm) {
  const size = handSize(lm);
  if (size < 1e-6) return Infinity;
  return dist(lm[LM.THUMB_TIP], lm[LM.INDEX_TIP]) / size;
}

/** Pinch with hysteresis: start below `on`, stop only above `off`, so it doesn't flicker. (Air Orchestra) */
export function updatePinch(wasPinching, ratio, on = 0.28, off = 0.4) {
  if (wasPinching) return ratio < off;
  return ratio < on;
}

/** Is this finger straightened out? (tip further from the wrist than its middle joint, by a margin) */
export function fingerExtended(lm, f) {
  const w = lm[LM.WRIST];
  return dist(lm[f.tip], w) > dist(lm[f.pip], w) * 1.12;
}

/** How many of the four fingers (not the thumb) are extended. */
export function fingersUp(lm) {
  return FINGERS.reduce((n, f) => n + (fingerExtended(lm, f) ? 1 : 0), 0);
}

/** A fist: every fingertip curled in close to the palm. */
export function isFist(lm) {
  const size = handSize(lm);
  if (size < 1e-6) return false;
  const palm = lm[LM.MIDDLE_MCP];
  return FINGERS.every((f) => dist(lm[f.tip], palm) / size < 0.85) && fingersUp(lm) === 0;
}

/** Palm centre (average of wrist and the four knuckles): a steady point for steering. */
export function palmCentre(lm) {
  const ids = [0, 5, 9, 13, 17];
  let x = 0;
  let y = 0;
  for (const i of ids) {
    x += lm[i].x;
    y += lm[i].y;
  }
  return { x: x / ids.length, y: y / ids.length };
}
