// Xbox controller mapping (pure, no DOM, so Node tests can check it). Uses the browser's
// "standard" gamepad layout, which is what Chromium/Electron reports for Xbox controllers on Windows.
//
//   Left stick ........ move (how far you push = how fast you jog)
//   RT ................ sprint
//   X (hold/release) .. shoot
//   Right stick flick . dribble move, chosen by flick direction and ball hand (moves.js classifyFlick)
//   LB ................ crossover · RB ... behind the back
//   A ................. ball machine pass (Freestyle) / select in menus
//   Menu (three lines)  pause / main menu
//   View (two squares)  camera
//   D-pad up/down ..... menu navigation

export const BUTTON = {
  A: 0,
  B: 1,
  X: 2,
  Y: 3,
  LB: 4,
  RB: 5,
  LT: 6,
  RT: 7,
  VIEW: 8,
  MENU: 9,
  LS: 10,
  RS: 11,
  UP: 12,
  DOWN: 13,
  LEFT: 14,
  RIGHT: 15,
};

export const DEADZONE = 0.2;
const FLICK_ON = 0.75; // right stick must go this far to count as a flick
const FLICK_RESET = 0.35; // and come back inside this before the next flick

/** Radial dead zone, rescaled so the edge of the dead zone is 0 and full tilt is 1. */
export function applyDeadzone(x, y, dz = DEADZONE) {
  const m = Math.hypot(x, y);
  if (m < dz) return { x: 0, y: 0 };
  const scaled = Math.min(1, (m - dz) / (1 - dz));
  return { x: (x / m) * scaled, y: (y / m) * scaled };
}

const pressed = (pad, i) => {
  const b = pad.buttons[i];
  if (!b) return false;
  return typeof b === 'object' ? b.pressed || b.value > 0.5 : b > 0.5;
};

/**
 * Read one controller snapshot into game input. `prev` is the object this returned last frame
 * (or null); it is used to detect presses and flicks.
 * @returns {{forward, right, sprint, shoot, crossover, behindBack, camera, flickArmed, held}}
 */
export function readPad(pad, prev = null) {
  const ls = applyDeadzone(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
  const rx = pad.axes[2] ?? 0;
  const ry = pad.axes[3] ?? 0;
  const held = {
    shoot: pressed(pad, BUTTON.X),
    lb: pressed(pad, BUTTON.LB),
    rb: pressed(pad, BUTTON.RB),
    view: pressed(pad, BUTTON.VIEW),
    a: pressed(pad, BUTTON.A),
    b: pressed(pad, BUTTON.B),
    menu: pressed(pad, BUTTON.MENU),
    up: pressed(pad, BUTTON.UP) || ls.y < -0.6,
    down: pressed(pad, BUTTON.DOWN) || ls.y > 0.6,
  };
  const was = prev?.held ?? {};
  const edge = (k) => held[k] && !was[k];

  // right-stick flicks: one per flick (the stick has to come back to the middle first). The flick
  // keeps its direction (camera-relative, like the left stick) so the player can pick the move.
  let flickArmed = prev ? prev.flickArmed : true;
  let flick = null;
  const rm = Math.hypot(rx, ry);
  if (flickArmed && rm > FLICK_ON) {
    flick = { right: rx / rm, forward: -ry / rm };
    flickArmed = false;
  } else if (!flickArmed && rm < FLICK_RESET) {
    flickArmed = true;
  }

  return {
    forward: -ls.y, // stick up is negative y
    right: ls.x,
    sprint: pressed(pad, BUTTON.RT),
    shoot: held.shoot,
    crossover: edge('lb'),
    behindBack: edge('rb'),
    flick,
    camera: edge('view'),
    pass: edge('a'),
    back: edge('b'),
    menu: edge('menu'),
    up: edge('up'),
    down: edge('down'),
    flickArmed,
    held,
  };
}

/** Pick the controller to use: the first connected one with the standard layout, else any. */
export function pickPad(pads) {
  const list = Array.from(pads || []).filter((p) => p && p.connected !== false);
  return list.find((p) => p.mapping === 'standard') || list[0] || null;
}
