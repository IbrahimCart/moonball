import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanName, makeInputSender, makeInputReader, encodeSnapshot, decodeSnapshot } from '../src/sim/netCodec.js';

test('names: only letters, digits and a few marks, 16 characters at most', () => {
  assert.equal(cleanName('  Ibrahim  '), 'Ibrahim');
  assert.equal(cleanName('<b>x</b>'), 'bxb'); // no markup survives
  assert.equal(cleanName('a'.repeat(40)).length, 16);
  assert.equal(cleanName(null), '');
  assert.equal(cleanName("José O'Neil-2"), "José O'Neil-2");
});

test('input: each press counts once, even if a message is lost or comes twice', () => {
  const send = makeInputSender();
  const read = makeInputReader();
  const idle = { forward: 0, right: 0 };
  const m1 = send({ ...idle, pass: true }, 0.5, false);
  const m2 = send({ ...idle, forward: 1 }, 0.5, false); // (m1 lost: m2 still carries the pass count)
  read.take(m2);
  let [inp, yaw] = read.frame();
  assert.equal(inp.pass, true);
  assert.equal(inp.forward, 1);
  assert.equal(yaw, 0.5);
  read.take(m1); // late duplicate
  read.take(m2);
  [inp] = read.frame();
  assert.equal(inp.pass, false);
});

test('input: shooting starts and ends once from the held button', () => {
  const send = makeInputSender();
  const read = makeInputReader();
  read.take(send({}, 0, true));
  assert.equal(read.frame()[0].shootDown, true);
  assert.equal(read.frame()[0].shootDown, false); // still held: no new shot
  read.take(send({}, 0, false));
  const [inp] = read.frame();
  assert.equal(inp.shootUp, true);
});

test('input: values out of range or of the wrong type are clamped or ignored', () => {
  const read = makeInputReader();
  read.take({ t: 'i', f: 50, r: 'x', y: NaN, c: { pass: 'lots' } });
  const [inp, yaw] = read.frame();
  assert.equal(inp.forward, 1);
  assert.equal(inp.right, 0);
  assert.equal(yaw, 0);
  assert.equal(inp.pass, false);
  read.take(null);
  read.take({ t: 'i' });
  assert.doesNotThrow(() => read.frame());
});

test('snapshot: players and the ball come back as they were sent', () => {
  const p = {
    pos: { x: 1.23456, z: -4.5 }, vel: { x: 2, z: 0 }, jump: 0.3, facing: 3.1,
    hasBall: true, charging: true, chargeTime: 0.41, hand: -1,
    move: { kind: 'spin', t: 0.2, from: -1 }, finish: null, reach: 0, reachSide: 1, deny: 0, passAnim: 0, releases: 3,
    contest: 0.25, greenScale: 1.1,
  };
  const msg = encodeSnapshot({
    players: [{ p, stats: { pts: 5, reb: 1, ast: 2, fgm: 2, fga: 4 } }],
    ball: { p: { x: 1, y: 2, z: 3 }, v: { x: 0, y: -1, z: 0 } },
    offense: 1,
    full: true,
  });
  const s = decodeSnapshot(JSON.parse(JSON.stringify(msg)), 1);
  const q = s.players[0];
  assert.equal(q.x, 1.235);
  assert.equal(q.hasBall, true);
  assert.equal(q.charging, true);
  assert.equal(q.handsUp, false);
  assert.equal(q.hand, -1);
  assert.deepEqual(q.move, { kind: 'spin', t: 0.2, from: -1 });
  assert.equal(q.releases, 3);
  assert.equal(q.stats.pts, 5);
  assert.equal(s.offense, 1);
  assert.equal(s.full, true);
  assert.equal(s.ball.v.y, -1);
  assert.equal(decodeSnapshot(msg, 2), null); // wrong player count
  assert.equal(decodeSnapshot({ t: 's' }, 1), null);
});
