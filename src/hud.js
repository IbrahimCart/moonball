// HTML overlay: score, shot meter next to the player, and short messages.
import * as THREE from 'three';
import { METER, greenHalf } from './sim/shooting.js';

export function makeHud() {
  const score = document.getElementById('score');
  const meter = document.getElementById('meter');
  const fill = meter.querySelector('.fill');
  const zone = meter.querySelector('.zone');
  const good = meter.querySelector('.good');
  const toast = document.getElementById('toast');
  const contestEl = document.getElementById('contest');
  const clockEl = document.getElementById('shotclock');
  let clockShown = '';
  let contestTimer = 0;

  // place the green and white zones on the meter (bottom = 0, top = METER.max)
  const pct = (v) => `${(v / METER.max) * 100}%`;
  zone.style.bottom = pct(METER.sweet - METER.perfectHalf);
  zone.style.height = pct(METER.perfectHalf * 2);
  good.style.bottom = pct(METER.sweet - METER.goodHalf);
  good.style.height = pct(METER.goodHalf * 2);

  let toastTimer = 0;
  const v = new THREE.Vector3();

  return {
    setScore(points, made, attempts) {
      score.innerHTML = `<b>${points}</b><span>PTS</span><small>${made}/${attempts} FG</small>`;
    },
    /** team games: us – them, the game's rules and whose ball it is */
    setTeamScore(us, them, rules, line) {
      score.innerHTML = `<b>${us}<i>–</i>${them}</b><span>YOU · THEM</span><small>${rules}</small><small>${line}</small>`;
    },
    /** @param value meter value or null to hide; @param anchor world position to sit next to */
    setMeter(value, anchor, camera, contest = 0, scale = 1) {
      if (value == null) {
        meter.classList.remove('on');
        return;
      }
      meter.classList.add('on');
      fill.style.height = pct(Math.min(value, METER.max));
      // the contest shrinks the green zone (what you see is what counts)
      const gh = greenHalf(contest, scale);
      zone.style.bottom = pct(METER.sweet - gh);
      zone.style.height = pct(gh * 2);
      const inGreen = Math.abs(value - METER.sweet) <= gh;
      fill.classList.toggle('green', inGreen);
      v.copy(anchor).project(camera);
      const x = (v.x * 0.5 + 0.5) * window.innerWidth;
      const y = (-v.y * 0.5 + 0.5) * window.innerHeight;
      meter.style.transform = `translate(${Math.round(x + 46)}px, ${Math.round(y - 60)}px)`;
    },
    /**
     * Contest banner at the top after every shot in a team game.
     * @param pct     0..100
     * @param who     "Your shot", "Teammate 1's shot", ...
     * @param ourShot true if your team shot (a big contest is bad news), false if you defended
     */
    showContest(pct, who, ourShot, greenPct = 100) {
      const level = pct >= 60 ? 'heavy' : pct >= 25 ? 'some' : 'open';
      const word = level === 'heavy' ? 'Heavily contested' : level === 'some' ? 'Contested' : 'Open';
      contestEl.innerHTML = `<small>${who}</small><b>${word} · ${pct}%</b><small>green window ${greenPct}%</small>`;
      const good = ourShot ? level !== 'heavy' : level !== 'open';
      contestEl.className = `on ${good ? 'good' : 'bad'}`;
      contestTimer = 2.2;
    },
    /** team games: seconds left on the shot clock, or null to hide it */
    setShotClock(sec) {
      const text = sec == null ? '' : String(Math.ceil(sec - 1e-6));
      if (text === clockShown) return;
      clockShown = text;
      clockEl.textContent = text;
      clockEl.className = sec == null ? '' : sec <= 5 ? 'on low' : 'on';
    },
    flash(text, kind = '') {
      toast.textContent = text;
      toast.className = `on ${kind}`;
      toastTimer = 1.6;
    },
    update(dt) {
      if (contestTimer > 0) {
        contestTimer -= dt;
        if (contestTimer <= 0) contestEl.className = '';
      }
      if (toastTimer > 0) {
        toastTimer -= dt;
        if (toastTimer <= 0) toast.className = '';
      }
    },
  };
}
