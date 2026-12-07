// Xbox controller mapping (pure, no DOM, so Node tests can check it). Uses the browser's
// "standard" gamepad layout, which is what Chromium/Electron reports for Xbox controllers on Windows.
//
// Default layout below; every button except the sticks can be changed in Settings.
//   Left stick ........ move (how far you push = how fast you jog)
//   RT ................ sprint
//   X (hold/release) .. shoot; without the ball in team games: steal / reach (□ on PlayStation)
//   Right stick flick . dribble move, chosen by flick direction and ball hand (moves.js classifyFlick)
//   LB ................ crossover · RB ... behind the back
//   A ................. pass / call for the ball (team games), ball machine (Freestyle), select in menus
//   B ................. steal / block (team games); hold on offense without the ball = set a screen
//   Y ................. jump for a rebound / block (without the ball; △ on PlayStation)
//   Right stick held up without the ball: hands up (team games)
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

/** Default game buttons (rebindable in Settings; see settingsCore.js PAD_ACTIONS). */
/** right stick pushed up past this (and held) = hands up when you don't have the ball */
export const HANDS_UP = 0.55;

export const DEFAULT_PAD_BINDS = { shoot: 2, sprint: 7, crossover: 4, behindBack: 5, pass: 0, steal: 1, jump: 3, cameraView: 8, menu: 9, hands: -1, recenter: -1 };

/** Index of the first button held down right now, or -1 (for "press a button" rebinding). */
export function firstPressed(pad) {
  for (let i = 0; i < pad.buttons.length; i++) if (pressed(pad, i)) return i;
  return -1;
}

/**
 * Read one controller snapshot into game input. `prev` is the object this returned last frame
 * (or null); it is used to detect presses and flicks.
 * @param opts.binds     action -> button index (-1 = unbound); defaults to DEFAULT_PAD_BINDS
 * @param opts.deadzone  left-stick dead zone (0..1)
 */
export function readPad(pad, prev = null, { binds = DEFAULT_PAD_BINDS, deadzone = DEADZONE } = {}) {
  const ls = applyDeadzone(pad.axes[0] ?? 0, pad.axes[1] ?? 0, deadzone);
  const rx = pad.axes[2] ?? 0;
  const ry = pad.axes[3] ?? 0;
  const btn = (action) => binds[action] >= 0 && pressed(pad, binds[action]);
  const rawX = pad.axes[0] ?? 0;
  const rawY = pad.axes[1] ?? 0;
  const held = {
    shoot: btn('shoot'),
    lb: btn('crossover'),
    rb: btn('behindBack'),
    view: btn('cameraView'),
    a: btn('pass'),
    steal: btn('steal'),
    jump: btn('jump'),
    menu: btn('menu'),
    hands: btn('hands'),
    recenter: btn('recenter'),
    // menus always use A / B / D-pad (and the left stick), whatever the game bindings are
    select: pressed(pad, BUTTON.A),
    b: pressed(pad, BUTTON.B),
    start: pressed(pad, BUTTON.MENU),
    up: pressed(pad, BUTTON.UP) || rawY < -0.6,
    down: pressed(pad, BUTTON.DOWN) || rawY > 0.6,
    left: pressed(pad, BUTTON.LEFT) || rawX < -0.6,
    right: pressed(pad, BUTTON.RIGHT) || rawX > 0.6,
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
    sprint: btn('sprint'),
    shoot: held.shoot,
    shootPressed: edge('shoot'), // team games: the shoot button steals when you don't have the ball (2K style)
    crossover: edge('lb'),
    behindBack: edge('rb'),
    flick,
    handsUp: ry < -HANDS_UP, // right stick held up (no ball): hands up on defense
    camera: edge('view'),
    pass: edge('a'),
    steal: edge('steal'),
    stealHeld: held.steal, // held on offense without the ball: set a screen (team games)
    jump: edge('jump'), // Y / triangle: jump for a rebound or a block (without the ball)
    menu: edge('menu'),
    hands: edge('hands'),
    recenter: edge('recenter'),
    // menu navigation (fixed buttons)
    select: edge('select'),
    back: edge('b'),
    start: edge('start'),
    up: edge('up'),
    down: edge('down'),
    navLeft: edge('left'), // (not "left"/"right": `right` is the stick amount above)
    navRight: edge('right'),
    flickArmed,
    held,
  };
}

/** Pick the controller to use: the first connected one with the standard layout, else any. */
export function pickPad(pads) {
  const list = Array.from(pads || []).filter((p) => p && p.connected !== false);
  return list.find((p) => p.mapping === 'standard') || list[0] || null;
}
