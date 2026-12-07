// Electron smoke script for rebounds (team games): a ball dropped from 3 m straight above you.
//  1. you stand still: the ball must NOT become yours overhead, only once it's down to the waist
//  2. you press jump (Y / triangle) as it comes down: you grab it high, in the air, arms up
//  3. an AI player under a falling ball jumps for it on its own
// Everyone else is parked far away. Writes into #info. Run with STREETBALL_SMOKE_WAIT=14000.
(() => {
  const g = window.__streetball;
  g.startMode('3v3');
  const t = g.team;
  const inp = g.input;
  inp.active = true;
  const me = g.player;
  const log = [];
  let parkSkip = null;
  const park = setInterval(() => {
    t.players.forEach((x, i) => {
      if (x.isYou || x === parkSkip) return;
      x.p.placeAt(i % 2 ? 6.5 : -6.5, 5.5);
    });
  }, 100);
  function drop(over, done) {
    // nobody holds it; drop it from 3 m right over `over` (a player object)
    t.players.forEach((x) => (x.p.hasBall = false));
    g.ball.p = { x: over.pos.x, y: 3.0, z: over.pos.z };
    g.ball.v = { x: 0, y: 0, z: 0 };
    let prevY = 3;
    let maxJump = 0;
    let armsUp = false;
    const poll = () => {
      maxJump = Math.max(maxJump, over.jump);
      armsUp = armsUp || over.rebJump;
      if (over.hasBall) return done({ y: prevY, jump: maxJump, armsUp });
      prevY = g.ball.p.y;
      requestAnimationFrame(poll);
    };
    requestAnimationFrame(poll);
    return () => g.ball.p.y;
  }
  setTimeout(() => {
    // 1: stand still
    me.placeAt(1.5, -3.5, Math.PI);
    drop(me, (r) => {
      log.push(`standing: grabbed at ball height ${r.y.toFixed(2)} m (jumped ${r.jump.toFixed(2)} m)`);
      // 2: jump when it's falling past 2.9 m
      setTimeout(() => {
        me.placeAt(1.5, -3.5, Math.PI);
        let pressed = false;
        const ballY = drop(me, (r2) => {
          log.push(`jump on Y: grabbed at ball height ${r2.y.toFixed(2)} m, in the air ${r2.jump.toFixed(2)} m, arms up=${r2.armsUp}`);
          // 3: an AI player alone under a falling ball
          setTimeout(() => {
            const ai = t.players.find((x) => x.team === 1 && x.slot === 0);
            parkSkip = ai;
            me.placeAt(-6.5, 5.5);
            ai.p.placeAt(1.5, -3.5, 0);
            setTimeout(() => {
              ai.p.placeAt(1.5, -3.5, 0);
              drop(ai.p, (r3) => {
                log.push(`AI ${ai.name}: grabbed at ball height ${r3.y.toFixed(2)} m, jumped ${r3.jump.toFixed(2)} m, arms up=${r3.armsUp}`);
                clearInterval(park);
                document.getElementById('info').textContent = log.join('; ');
              });
            }, 300);
          }, 1500);
        });
        const press = () => {
          if (!pressed && ballY() < 2.95 && g.ball.v.y < 0) {
            pressed = true;
            inp.jump = true;
            requestAnimationFrame(() => requestAnimationFrame(() => (inp.jump = false)));
            return;
          }
          if (!pressed) requestAnimationFrame(press);
        };
        requestAnimationFrame(press);
      }, 1500);
    });
  }, 1500);
  return 1;
})();
