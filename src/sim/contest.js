// How well defenders contest a shot (pure, unit-tested). 0 = wide open, 1 = smothered.
// Each defender counts by distance, hands (up = full strength and longer reach; down = a weak
// contest that still counts), whether they face the shooter, and a jump with hands up. The best
// defender counts fully, a second one adds a little.
const clamp01 = (v) => Math.max(0, Math.min(1, v));

export const CONTEST = Object.freeze({
  reachUp: 2.4, // metres: hands up starts to bother the shot from here
  reachDown: 1.7, // hands down only up close
  full: 0.6, // at this distance or closer the defender is fully in the shooter's face
  handsDown: 0.4, // hands down strength (vs 1 for hands up)
  jump: 0.12, // extra for a jump with hands up
  second: 0.3, // share of the second-best defender
  max: 0.95,
});

/** One defender's contest. d = {x, z, handsUp, facing (radians, 0 = +z), airborne, strength (defense rating scale, 1 = average)} */
export function defenderContest(shooter, d) {
  const dx = shooter.x - d.x;
  const dz = shooter.z - d.z;
  const dist = Math.hypot(dx, dz);
  const reach = d.handsUp ? CONTEST.reachUp : CONTEST.reachDown;
  const close = clamp01((reach - dist) / (reach - CONTEST.full));
  if (close <= 0) return 0;
  const face = dist > 1e-3 ? (Math.sin(d.facing ?? 0) * dx + Math.cos(d.facing ?? 0) * dz) / dist : 1;
  const faceK = 0.55 + 0.45 * clamp01(face);
  let c = close * (d.handsUp ? 1 : CONTEST.handsDown) * faceK;
  if (d.handsUp && d.airborne) c += CONTEST.jump * close;
  return clamp01(c * (d.strength ?? 1));
}

/** Contest on a shooter at {x, z} from a list of defenders. */
export function contestFor(shooter, defenders) {
  const v = defenders.map((d) => defenderContest(shooter, d)).sort((a, b) => b - a);
  return Math.min(CONTEST.max, (v[0] || 0) + CONTEST.second * (v[1] || 0));
}
