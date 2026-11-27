'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { resolveAppPath } = require('../app-path');

const root = path.resolve(__dirname, '..');

test('maps app://game/ paths to files inside the app folder', () => {
  assert.equal(resolveAppPath('app://game/index.html', root), path.join(root, 'index.html'));
  assert.equal(resolveAppPath('app://game/src/main.js', root), path.join(root, 'src', 'main.js'));
  assert.equal(resolveAppPath('app://game/', root), path.join(root, 'index.html'));
});

test('never resolves outside the app folder', () => {
  const attempts = [
    'app://game/../secret.txt',
    'app://game/%2e%2e/%2e%2e/Windows/win.ini',
    'app://game/..%5C..%5Cwin.ini',
    'app://game/%5C%5Cserver%5Cshare',
    'app://game/C:%5CWindows%5Cwin.ini',
  ];
  for (const u of attempts) {
    const r = resolveAppPath(u, root);
    assert.ok(r === null || r.startsWith(root + path.sep), `${u} -> ${r}`);
  }
});

test('rejects other schemes, hosts and bad input', () => {
  assert.equal(resolveAppPath('file:///C:/Windows/win.ini', root), null);
  assert.equal(resolveAppPath('app://other/index.html', root), null);
  assert.equal(resolveAppPath('not a url', root), null);
  assert.equal(resolveAppPath('app://game/%E0%A4%A', root), null);
});
