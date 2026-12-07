// Half court or full court (pure, unit-tested). The full court is the half court plus its mirror
// image across the half-court line: the far hoop is the near hoop turned 180° about (x=0, z=7).
// Code that thinks about "the hoop" (shots, AI spots, the arc) works in the frame of the hoop a
// player attacks: toFrame() maps the far half onto the near one, so the same numbers work for both
// ends. Freestyle and 2v2 use the half court; 3v3 uses the full court.
import { COURT } from '../courtDims.js';

/** z' = MIRROR - z (and x' = -x) swaps the two halves */
export const MIRROR = COURT.halfLineZ * 2;

export const layout = { full: false };

export function setFullCourt(on) {
  layout.full = Boolean(on);
}

/** mirror a point {x, z, ...} into the other half (keeps y and anything else) */
export function mirror(p) {
  return { ...p, x: -p.x, z: MIRROR - p.z };
}

/** a point in the frame of `hoop` (0 = the near hoop at -z, 1 = the far one) */
export function toFrame(p, hoop) {
  return hoop ? mirror(p) : p;
}
/** back from the frame of `hoop` to the world (the mirror is its own inverse) */
export const fromFrame = toFrame;

/** a direction or velocity in the frame of `hoop` */
export function vecFrame(v, hoop) {
  return hoop ? { ...v, x: -v.x, z: -v.z } : v;
}

/** world z of the far baseline (full court) */
export const FAR_BASELINE_Z = MIRROR - COURT.baselineZ;

/** the end of the playing area along z: the half-court line, or the far baseline on a full court */
export function courtEndZ() {
  return layout.full ? FAR_BASELINE_Z : COURT.halfLineZ;
}

/** the front fence (behind the far baseline on a full court) */
export function fenceFrontZ() {
  return layout.full ? MIRROR - COURT.fenceBackZ : COURT.fenceFrontZ;
}

/** hoops in play: [0] on a half court, [0, 1] on a full court */
export function hoops() {
  return layout.full ? [0, 1] : [0];
}

/** which half a point is in: 0 = near hoop's half, 1 = far hoop's (always 0 on a half court) */
export function halfOf(p) {
  return layout.full && p.z > COURT.halfLineZ ? 1 : 0;
}
