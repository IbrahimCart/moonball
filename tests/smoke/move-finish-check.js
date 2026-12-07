// Electron smoke script: dribble moves from a standstill with the stick let go. Each one should stay
// roughly in place (no sideways drift) and end squared up to the rim. Starts each move facing 50°
// away from the rim. Writes, per move: drift (m) and facing error to the rim (degrees) 0.6 s after
// the move ends. Run with STREETBALL_SMOKE_WAIT=16000.
(() => {
  const g = window.__streetball;
  const inp = g.input;
  inp.active = true;
  g.startMode('freestyle');
  const me = g.player;
  const out = [];
  const moves = [
    ['crossover', { crossover: true }],
    ['behind back', { behindBack: true }],
    ['flick fwd', { flick: { forward: 1, right: 0 } }],
    ['flick back', { flick: { forward: -1, right: 0 } }],
    ['flick right', { flick: { forward: 0, right: 1 } }],
    ['flick left', { flick: { forward: 0, right: -1 } }],
  ];
  let k = 0;
  function next() {
    if (k >= moves.length) {
      document.getElementById('info').textContent = out.join('; ');
      return;
    }
    const [name, press] = moves[k++];
    const rimFacing = Math.atan2(0 - 2, -5.425 - 1);
    me.placeAt(2, 1, rimFacing + 0.87);
    me.hasBall = true;
    setTimeout(() => {
      const start = { x: me.pos.x, z: me.pos.z };
      Object.assign(inp, press);
      requestAnimationFrame(() => requestAnimationFrame(() => Object.assign(inp, { crossover: false, behindBack: false, flick: null })));
      const kind = () => me.move && me.move.kind;
      let seen = null;
      const poll = () => {
        if (!seen && kind()) seen = kind();
        if (seen && !me.move) {
          setTimeout(() => {
            const drift = Math.hypot(me.pos.x - start.x, me.pos.z - start.z);
            const want = Math.atan2(0 - me.pos.x, -5.425 - me.pos.z);
            const err = Math.abs(Math.atan2(Math.sin(want - me.facing), Math.cos(want - me.facing))) * 57.3;
            out.push(`${name} (${seen}): drift ${drift.toFixed(2)} m, facing off ${Math.round(err)}°`);
            setTimeout(next, 300);
          }, 600);
          return;
        }
        requestAnimationFrame(poll);
      };
      requestAnimationFrame(poll);
    }, 700);
  }
  setTimeout(next, 600);
  return 1;
})();
