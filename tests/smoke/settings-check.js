// Electron smoke script for the settings screen and face-the-rim:
//  1. open Settings from the menu, visit every tab (screenshots are taken by separate runs);
//  2. rebind "Shoot" from Space to J by clicking its button and pressing J, check Space is free;
//  3. close Settings, start Freestyle, press J: the player should charge a shot, release = shot;
//  4. rebind back; change graphics (Low, 75% resolution, hide FPS) and check they applied;
//  5. walk left, stop, and check the player turns back to face the rim.
// Writes results into #info. Not a unit test.
(async () => {
  const g = window.__streetball;
  const log = [];
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
  const tap = async (code, hold = 40) => {
    key('keydown', code);
    await wait(hold);
    key('keyup', code);
  };

  // 1. open settings via the menu button
  document.querySelector('#menu button[data-action="settings"]').click();
  await wait(100);
  const tabs = [...document.querySelectorAll('#settings .tab')].map((t) => t.textContent);
  log.push(`settings open=${g.settingsUI.isOpen}, tabs: ${tabs.join(' / ')}`);
  const rowsPerTab = [];
  for (const t of document.querySelectorAll('#settings .tab')) {
    t.click();
    await wait(30);
    rowsPerTab.push(document.querySelectorAll('#settings .row').length);
  }
  log.push(`rows per tab: ${rowsPerTab.join(', ')}`);

  // 2. rebind Shoot to J
  document.querySelectorAll('#settings .tab')[0].click();
  await wait(30);
  const shootRow = [...document.querySelectorAll('#settings .row')].find((r) => r.textContent.startsWith('Shoot'));
  shootRow.querySelector('button.bind').click();
  await wait(30);
  key('keydown', 'KeyJ');
  key('keyup', 'KeyJ');
  await wait(30);
  log.push(`rebound: shoot=${g.settings.controls.keys.shoot}, button shows "${[...document.querySelectorAll('#settings .row')].find((r) => r.textContent.startsWith('Shoot')).querySelector('button').textContent}"`);

  // 3. close (Esc), start Freestyle, shoot with J
  await tap('Escape');
  await wait(50);
  log.push(`after Esc: settings open=${g.settingsUI.isOpen}`);
  g.startMode('freestyle');
  g.player.placeAt(0, 2.5, Math.PI);
  await wait(300);
  key('keydown', 'Space');
  await wait(200);
  const spaceCharged = g.player.charging;
  key('keyup', 'Space');
  await wait(100);
  key('keydown', 'KeyJ');
  await wait(300);
  const jCharged = g.player.charging;
  key('keyup', 'KeyJ');
  await wait(100);
  log.push(`Space charges=${spaceCharged} (expected false), J charges=${jCharged}, shots=${g.stats().attempts}`);
  log.push(`help line: "${document.getElementById('help').textContent.slice(0, 60)}..."`);

  // 4. rebind back, graphics settings
  g.settings.controls.keys.shoot = 'Space';
  g.settings.graphics.quality = 'low';
  g.settings.graphics.resolution = 0.75;
  g.settings.graphics.showFps = false;
  g.applySettings('graphics.quality');
  await wait(100);
  log.push(`graphics: quality=${g.stats().quality}, fps shown=${document.getElementById('fps').style.display !== 'none'}`);
  g.settings.graphics.quality = 'high';
  g.settings.graphics.resolution = 1;
  g.settings.graphics.showFps = true;
  g.applySettings('graphics.quality');

  // 5. face the rim after moving left
  await wait(2500); // let the shot finish
  g.player.placeAt(2, 3, Math.PI);
  g.player.hasBall = true;
  const deg = (r) => Math.round((Math.atan2(Math.sin(r), Math.cos(r)) * 180) / Math.PI);
  key('keydown', 'KeyA');
  await wait(700);
  const movingFacing = deg(g.player.facing);
  key('keyup', 'KeyA');
  await wait(1200);
  const p = g.player.pos;
  const rim = deg(Math.atan2(0 - p.x, -5.425 - p.z));
  log.push(`face rim: while moving left facing=${movingFacing}, after stopping facing=${deg(g.player.facing)} (rim direction ${rim})`);
  document.getElementById('info').textContent = log.join('; ');
})();
1;
