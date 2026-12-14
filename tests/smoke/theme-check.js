// Electron smoke script for the court themes and the crowd. STREETBALL_THEME picks the theme through
// the URL hash is not possible here, so the theme comes from the global below (the runner sets it in
// the script text): __THEME__ and __MODE__. The camera looks at the court from behind you; after 1.5 s
// the Moon team scores (the crowd reacts) and the screenshot is taken while the fans are in the air.
(() => {
  const g = window.__streetball;
  g.input.active = true;
  g.startMode('__MODE__', 0);
  g.themes.set('__THEME__');
  setTimeout(() => {
    g.crowd.react('score', 0);
    setTimeout(() => {
      document.getElementById('info').textContent = `theme ${g.themes.current}`;
    }, 300);
  }, 1500);
  return 1;
})();
