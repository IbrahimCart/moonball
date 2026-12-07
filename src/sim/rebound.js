// Rebounds: how high a player can grab a loose ball, standing or jumping (pure, no DOM / Three.js).
// Team games keep a standing grab to about the waist, so a ball coming down overhead needs the jump
// button (Y / triangle); in the air the arms reach up past the head.

/** standing grab height in team games (m): about the waist */
export const LOW_GRAB = 1.15;
/** standing grab height in Freestyle, and for the receiver of a pass (chest high) */
export const HIGH_GRAB = 1.9;
/** take-off speed of the rebound / block jump (m/s): ~0.9 m high, ~0.85 s in the air */
export const REB_JUMP_VEL = 4.2;
/** extra reach with both arms up in a jump (m), on top of the jump height */
export const JUMP_REACH = 0.85;

/**
 * Highest ball (centre height, m) this player can grab right now.
 * @param top     standing limit (LOW_GRAB in team games, HIGH_GRAB otherwise)
 * @param jumping in a rebound / block jump (arms up)
 * @param jump    current jump height (m)
 */
export function grabTop(top = HIGH_GRAB, jumping = false, jump = 0) {
  return top + (jumping ? JUMP_REACH + Math.max(0, jump) : 0);
}

/** Peak height of a jump that takes off at `v` m/s (g = 9.81). */
export function jumpPeak(v = REB_JUMP_VEL) {
  return (v * v) / (2 * 9.81);
}
