// Electron smoke script for the score box (bottom right) and the possession pop-up: 2v2, you step
// out over the sideline, and the screenshot is taken while the pop-up says why and whose ball it is.
// #info gets the pop-up and box text. Run with STREETBALL_SMOKE_WAIT=2600.
(() => {
  const g = window.__streetball;
  g.input.active = true;
  g.startMode('2v2', 0);
  const me = g.player;
  setTimeout(() => {
    me.placeAt(7.3, 1, Math.PI / 2);
    setTimeout(() => me.placeAt(7.8, 1, Math.PI / 2), 200);
    setTimeout(() => {
      const box = document.getElementById('teambox');
      document.getElementById('info').textContent = `pop: "${box.querySelector('.pop').textContent}" (${box.querySelector('.pop').className}); box: ${box.querySelector('.row').textContent.replace(/\s+/g, ' ')}; dot on ${box.querySelector('.ball') ? box.querySelector('.ball').className : 'nobody'}; note: ${box.querySelector('.rules').textContent}`;
    }, 900);
  }, 1000);
  return 1;
})();
