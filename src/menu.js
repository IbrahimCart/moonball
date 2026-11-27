// Main menu overlay: pick a mode with the mouse, keyboard (arrows + Enter) or controller
// (D-pad / left stick + A). Disabled modes are skipped.
export function makeMenu({ onStart }) {
  const el = document.getElementById('menu');
  const buttons = [...el.querySelectorAll('button[data-mode]')];
  let sel = buttons.findIndex((b) => !b.disabled);

  const paint = () => buttons.forEach((b, i) => b.classList.toggle('sel', i === sel));
  const step = (dir) => {
    for (let n = 0; n < buttons.length; n++) {
      sel = (sel + dir + buttons.length) % buttons.length;
      if (!buttons[sel].disabled) break;
    }
    paint();
  };
  const start = () => {
    const b = buttons[sel];
    if (!b || b.disabled) return;
    menu.close();
    onStart(b.dataset.mode);
  };
  buttons.forEach((b, i) =>
    b.addEventListener('click', () => {
      sel = i;
      start();
    })
  );
  paint();

  const menu = {
    get isOpen() {
      return el.classList.contains('on');
    },
    open() {
      el.classList.add('on');
      paint();
    },
    close() {
      el.classList.remove('on');
      buttons.forEach((b) => b.blur());
    },
    /** call once per frame while open; keys = keyboard helper, pad = readPad() result or null */
    update(keys, pad) {
      if (keys.wasPressed('ArrowUp') || keys.wasPressed('KeyW') || pad?.up) step(-1);
      if (keys.wasPressed('ArrowDown') || keys.wasPressed('KeyS') || pad?.down) step(1);
      if (keys.wasPressed('Enter') || keys.wasPressed('Space') || pad?.pass) start();
    },
  };
  return menu;
}
