// Keyboard state. Uses physical key codes (KeyW etc.) so WASD works on any keyboard layout.
export function makeKeyboard(target = window) {
  const down = new Set();
  const pressed = new Set(); // went down since last frame
  const released = new Set();
  // typing in a text box (your name, an address) isn't game input
  const typing = (e) => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
  target.addEventListener('keydown', (e) => {
    if (typing(e)) return;
    if (['Space', 'Tab'].includes(e.code)) e.preventDefault();
    if (!down.has(e.code)) pressed.add(e.code);
    down.add(e.code);
  });
  target.addEventListener('keyup', (e) => {
    down.delete(e.code);
    released.add(e.code);
  });
  // losing focus (alt-tab) must not leave keys stuck down
  target.addEventListener('blur', () => {
    for (const c of down) released.add(c);
    down.clear();
  });
  return {
    isDown: (code) => down.has(code),
    wasPressed: (code) => pressed.has(code),
    wasReleased: (code) => released.has(code),
    /** call once at the end of every frame */
    endFrame() {
      pressed.clear();
      released.clear();
    },
  };
}
