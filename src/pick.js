// "Pick your player" screen: after choosing 2v2 or 3v3, choose which role you play (the lineup
// from sim/roles.js). Mouse, keyboard (arrows + Enter, Esc = back) or controller (D-pad / left
// stick + A, B = back). Your AI teammates take the other roles; the other team has the same lineup.
import { lineup } from './sim/roles.js';

const SHOW = [
  ['three', '3PT'],
  ['mid', 'Mid-range'],
  ['finish', 'Finishing'],
  ['dunk', 'Dunk'],
  ['playmaking', 'Playmaking'],
  ['dribble', 'Ball handling'],
  ['defense', 'Defense'],
  ['rebound', 'Rebounding'],
  ['speed', 'Speed'],
];

export function makePick({ onPick, onBack }) {
  const el = document.getElementById('pick');
  const list = el.querySelector('.roles');
  const title = el.querySelector('.sub');
  const back = el.querySelector('button.back');
  let cards = [];
  let sel = 0;
  let mode = null;

  const paint = () => cards.forEach((c, i) => c.classList.toggle('sel', i === sel));
  const choose = () => {
    const m = mode;
    pick.close();
    onPick(m, sel);
  };
  const goBack = () => {
    pick.close();
    onBack();
  };
  back.addEventListener('click', goBack);

  function build(m) {
    list.replaceChildren();
    cards = lineup(m).map((role, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      const head = document.createElement('div');
      head.className = 'head';
      const num = document.createElement('span');
      num.className = 'num';
      num.textContent = `Player ${i + 1}`;
      const name = document.createElement('b');
      name.textContent = role.name;
      head.append(num, name);
      const blurb = document.createElement('small');
      blurb.textContent = role.blurb;
      const grid = document.createElement('div');
      grid.className = 'ratings';
      for (const [k, label] of SHOW) {
        const v = role.ratings[k];
        const row = document.createElement('div');
        row.className = 'rating';
        const l = document.createElement('span');
        l.textContent = label;
        const bar = document.createElement('i');
        const fill = document.createElement('em');
        fill.style.width = `${v}%`; // (CSSOM, allowed by the CSP; no inline style attributes)
        fill.className = v >= 88 ? 'hi' : v >= 72 ? 'mid' : 'lo';
        bar.append(fill);
        const n = document.createElement('span');
        n.className = 'val';
        n.textContent = String(v);
        row.append(l, bar, n);
        grid.append(row);
      }
      b.append(head, blurb, grid);
      b.addEventListener('click', () => {
        sel = i;
        paint();
        choose();
      });
      b.addEventListener('mouseenter', () => {
        sel = i;
        paint();
      });
      list.append(b);
      return b;
    });
  }

  const pick = {
    get isOpen() {
      return el.classList.contains('on');
    },
    /** show the lineup of a mode ('2v2' | '3v3') */
    open(m) {
      mode = m;
      title.textContent = `${m} · pick your player · both teams have the same lineup`;
      build(m);
      sel = 0;
      paint();
      el.classList.add('on');
    },
    close() {
      el.classList.remove('on');
      cards.forEach((c) => c.blur());
    },
    /** call once per frame while open; keys = keyboard helper, pad = readPad() result or null */
    update(keys, pad) {
      const n = cards.length;
      const prev = keys.wasPressed('ArrowLeft') || keys.wasPressed('ArrowUp') || keys.wasPressed('KeyA') || keys.wasPressed('KeyW') || pad?.navLeft || pad?.up;
      const next = keys.wasPressed('ArrowRight') || keys.wasPressed('ArrowDown') || keys.wasPressed('KeyD') || keys.wasPressed('KeyS') || pad?.navRight || pad?.down;
      if (prev) sel = (sel - 1 + n) % n;
      if (next) sel = (sel + 1) % n;
      paint();
      if (keys.wasPressed('Enter') || keys.wasPressed('Space') || pad?.select) choose();
      else if (keys.wasPressed('Escape') || keys.wasPressed('Backspace') || pad?.back) goBack();
    },
  };
  return pick;
}
