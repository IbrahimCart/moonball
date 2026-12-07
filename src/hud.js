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
  const box = document.getElementById('teambox');
  const pop = box.querySelector('.pop');
  const usEl = box.querySelector('.us');
  const themEl = box.querySelector('.them');
  const rulesEl = box.querySelector('.rules');
  let popTimer = 0;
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
    /** Freestyle: points and makes at the top right (and no team box) */
    setScore(points, made, attempts) {
      score.className = '';
      box.className = '';
      pop.className = 'pop';
      popTimer = 0;
      score.innerHTML = `<b>${points}</b><span>PTS</span><small>${made}/${attempts} FG</small>`;
    },
    /**
     * Team games: the box at the bottom right. `offense` (0 = your team) gets the dot; `note` is a
     * line under the box (the rules, "take it back", the winner).
     */
    setTeamScore(us, them, offense, note) {
      score.className = 'off';
      box.className = 'on';
      usEl.querySelector('b').textContent = String(us);
      themEl.querySelector('b').textContent = String(them);
      usEl.classList.toggle('ball', offense === 0);
      themEl.classList.toggle('ball', offense === 1);
      rulesEl.textContent = note;
    },
    /** Pop-up above the score box: whose ball it is now (0 = yours) and why. */
    possession(team, why = '') {
      pop.querySelector('b').textContent = team === 0 ? 'Your ball' : 'Opponent ball';
      pop.querySelector('small').textContent = why;
      pop.className = `pop on ${team === 0 ? 'us' : 'them'}`;
      popTimer = 2.8;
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
    showContest(pct, who, ourShot, extra = '') {
      const level = pct >= 60 ? 'heavy' : pct >= 25 ? 'some' : 'open';
      const word = level === 'heavy' ? 'Heavily contested' : level === 'some' ? 'Contested' : 'Open';
      contestEl.innerHTML = `<small>${who}</small><b>${word} · ${pct}%</b><small>${extra}</small>`;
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
      clockEl.className = sec != null && sec <= 5 ? 'clock low' : 'clock';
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
      if (popTimer > 0) {
        popTimer -= dt;
        if (popTimer <= 0) pop.className = pop.className.replace(' on', '');
      }
      if (toastTimer > 0) {
        toastTimer -= dt;
        if (toastTimer <= 0) toast.className = '';
      }
    },
  };
}
