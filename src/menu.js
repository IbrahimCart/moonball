// Main menu overlay: pick a mode (or Settings) with the mouse, keyboard (arrows + Enter) or
// controller (D-pad / left stick + A). Disabled entries are skipped.
export function makeMenu({ onStart, onAction = () => {} }) {
  const el = document.getElementById('menu');
  const buttons = [...el.querySelectorAll('button[data-mode], button[data-action]')];
  let sel = buttons.findIndex((b) => !b.disabled);
  const resumeBtn = el.querySelector('button[data-action="resume"]');

  const paint = () => buttons.forEach((b, i) => b.classList.toggle('sel', i === sel));
  const step = (dir) => {
    for (let n = 0; n < buttons.length; n++) {
      sel = (sel + dir + buttons.length) % buttons.length;
      if (!buttons[sel].disabled) break;
    }
    paint();
  };
  const choose = () => {
    const b = buttons[sel];
    if (!b || b.disabled) return;
    if (b.dataset.action) {
      b.blur();
      onAction(b.dataset.action);
      return;
    }
    menu.close();
    onStart(b.dataset.mode);
  };
  buttons.forEach((b, i) =>
    b.addEventListener('click', () => {
      sel = i;
      paint();
      choose();
    })
  );
  paint();

  const menu = {
    get isOpen() {
      return el.classList.contains('on');
    },
    open() {
      el.classList.add('on');
      // a paused game: Resume is first and selected
      if (resumeBtn && !resumeBtn.disabled) sel = buttons.indexOf(resumeBtn);
      else if (buttons[sel]?.disabled) sel = buttons.findIndex((b) => !b.disabled);
      paint();
    },
    /** show or hide the Resume button (a game is paused) */
    setResumable(on) {
      if (!resumeBtn) return;
      resumeBtn.disabled = !on;
      resumeBtn.hidden = !on;
    },
    close() {
      el.classList.remove('on');
      buttons.forEach((b) => b.blur());
    },
    /** call once per frame while open; keys = keyboard helper, pad = readPad() result or null */
    update(keys, pad) {
      if (keys.wasPressed('ArrowUp') || keys.wasPressed('KeyW') || pad?.up) step(-1);
      if (keys.wasPressed('ArrowDown') || keys.wasPressed('KeyS') || pad?.down) step(1);
      if (keys.wasPressed('Enter') || keys.wasPressed('Space') || pad?.select) choose();
    },
  };
  return menu;
}
