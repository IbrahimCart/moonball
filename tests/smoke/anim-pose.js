// Electron smoke script: put the player in one situation for the screenshot, with a debug camera
// that tracks the player side-on from a fixed offset. Set window.STREETBALL_POSE before this runs:
//   'idle' | 'jog' | 'sprint' | 'set' (charging a shot) | 'follow' (just after release) | 'stop' (hard stop)
// Optional window.STREETBALL_CAM = [x, y, z] camera offset (default side-on, [0, 1.3, 4.6]).
// Reports a few joint values into #info. Not a unit test.
(() => {
  const g = window.__streetball;
  const inp = g.input;
  inp.active = true;
  g.player.faceRim = false; // keep the pose's facing for the screenshot
  g.trackCamera(window.STREETBALL_CAM || [0, 1.3, 4.6]);
  const pose = window.STREETBALL_POSE || 'idle';
  const wait = Number(window.STREETBALL_POSE_AT) || 2900;
  const p = g.player;
  // with the tracking camera looking down -z, "right" = +x and "forward" = -z
  if (pose === 'jog' || pose === 'sprint') {
    p.placeAt(-6, 3, Math.PI / 2);
    inp.right = 1;
    inp.sprint = pose === 'sprint';
    // run back and forth across the court, turning round at the ends
    const flip = setInterval(() => {
      if (p.pos.x > 6) inp.right = -1;
      if (p.pos.x < -6) inp.right = 1;
    }, 16);
    setTimeout(() => clearInterval(flip), wait);
    // make sure we're mid-run (not turning) when the screenshot is taken
    setTimeout(() => {
      p.pos.x = -1;
      inp.right = 1;
    }, wait - 700);
  } else if (pose === 'stop') {
    p.placeAt(-6, 3, Math.PI / 2);
    inp.right = 1;
    inp.sprint = true;
    setTimeout(() => {
      p.pos.x = -4;
    }, wait - 1300);
    setTimeout(() => {
      inp.right = 0;
      inp.sprint = false;
    }, wait - 170);
  } else {
    // side-on to the hoop so the shot is seen from the side: stand left of the hoop facing +x
    const shooting = pose === 'set' || pose === 'follow';
    p.placeAt(shooting ? -4.5 : 0, shooting ? COURT_HOOP_Z() : 3, Math.PI / 2);
    if (pose === 'set') {
      setTimeout(() => (inp.shootDown = true), wait - 520);
      setTimeout(() => (inp.shootDown = false), wait - 490);
    }
    if (pose === 'follow') {
      setTimeout(() => (inp.shootDown = true), wait - 900);
      setTimeout(() => (inp.shootDown = false), wait - 870);
      setTimeout(() => (inp.shootUp = true), wait - 230);
      setTimeout(() => (inp.shootUp = false), wait - 200);
    }
  }
  function COURT_HOOP_Z() {
    return -5.425;
  }
  setTimeout(() => {
    const r = p.rig;
    const deg = (v) => Math.round((v * 180) / Math.PI);
    const ank = (leg) => {
      const v = r.root.position.clone();
      leg.ankle.getWorldPosition(v);
      return v.y.toFixed(3);
    };
    document.getElementById('info').textContent =
      `${pose}: speed=${Math.hypot(p.vel.x, p.vel.z).toFixed(1)} drop=${p.anim.drop.toFixed(3)} ` +
      `kneeL=${deg(r.legL.knee.rotation.x)} kneeR=${deg(r.legR.knee.rotation.x)} ` +
      `ankleY L=${ank(r.legL)} R=${ank(r.legR)} spineX=${deg(r.spine.rotation.x)}`;
  }, wait - 20);
  return 1;
})();
