// Half-court layout in metres (FIBA-style). World axes: x across the court, y up, z along the court.
// The hoop end (baseline) is at negative z; the half-court line is at positive z.
export const COURT = Object.freeze({
  halfWidth: 7.5, // sidelines at x = +-7.5 (15 m wide)
  baselineZ: -7, // baseline behind the hoop
  halfLineZ: 7, // half-court line (14 m deep)
  lineWidth: 0.05,
  rimHeight: 3.05,
  rimRadius: 0.2286, // 18 inch inner diameter
  hoopZ: -7 + 1.575, // rim centre, 1.575 m from baseline
  backboardZ: -7 + 1.2, // backboard face, 1.2 m from baseline
  backboardWidth: 1.8,
  backboardHeight: 1.05,
  backboardBottom: 2.9,
  keyWidth: 4.9,
  keyLength: 5.8,
  ftCircleR: 1.8,
  restrictedR: 1.25,
  threeR: 6.75,
  threeCornerX: 6.6,
  centreCircleR: 1.8,
  fenceX: 9.5,
  fenceBackZ: -9.5,
  fenceFrontZ: 9.5,
  fenceHeight: 3.6,
});

// The court texture covers this many metres on each side, centred on (0, 0).
export const COURT_TEX_SIZE_M = 20;
