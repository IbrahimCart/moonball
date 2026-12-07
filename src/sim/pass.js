// Pass maths (pure): launch velocity for a ball to reach a (possibly moving) receiver.
import { GRAVITY } from './ballPhysics.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/**
 * @param from      {x,y,z} where the ball leaves
 * @param receiver  {x,z} receiver's feet now
 * @param rvel      {x,z} receiver's velocity (the pass leads them)
 * @param catchY    height to arrive at (chest)
 * @returns {{velocity:{x,y,z}, time:number, target:{x,y,z}}}
 */
export function planPass(from, receiver, rvel = { x: 0, z: 0 }, catchY = 1.2) {
  // flight time grows with distance (crisp, slightly arced pass); lead the receiver by that time
  let d = Math.hypot(receiver.x - from.x, receiver.z - from.z);
  let time = clamp(0.4 + d * 0.06, 0.45, 1.1);
  for (let i = 0; i < 3; i++) {
    const tx = receiver.x + rvel.x * time;
    const tz = receiver.z + rvel.z * time;
    d = Math.hypot(tx - from.x, tz - from.z);
    time = clamp(0.4 + d * 0.06, 0.45, 1.1);
  }
  const target = { x: receiver.x + rvel.x * time, y: catchY, z: receiver.z + rvel.z * time };
  const velocity = {
    x: (target.x - from.x) / time,
    y: (target.y - from.y) / time + 0.5 * GRAVITY * time,
    z: (target.z - from.z) / time,
  };
  return { velocity, time, target };
}

/**
 * Steer a pass that's in the air so it still arrives at the receiver's chest when they change
 * direction: the velocity that reaches where they will be in `timeLeft` seconds.
 * @param ball      {x,y,z} ball position now
 * @param receiver  {x,z} receiver's feet now
 * @param rvel      {x,z} receiver's velocity
 */
export function steerPass(ball, receiver, rvel, timeLeft, catchY = 1.2) {
  const T = Math.max(0.08, timeLeft);
  const tx = receiver.x + rvel.x * T;
  const tz = receiver.z + rvel.z * T;
  return {
    x: (tx - ball.x) / T,
    y: (catchY - ball.y) / T + 0.5 * GRAVITY * T,
    z: (tz - ball.z) / T,
  };
}
