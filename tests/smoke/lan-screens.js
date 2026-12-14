// Electron smoke script for the Multiplayer screens. As the host (STREETBALL_LAN_ROLE in the script
// text: __ROLE__): host a 2v2 and show the lobby. As the finder: open Multiplayer and list the games
// found on the network (the host's answer comes back over UDP).
(() => {
  const g = window.__streetball;
  const role = '__ROLE__';
  document.getElementById('menu').classList.remove('on');
  g.lan.open();
  if (role === 'host') setTimeout(() => g.lan.debug.host(), 300);
  setTimeout(() => {
    const found = document.querySelector('#lan .found').innerText.replace(/\s+/g, ' ').trim();
    const seats = document.querySelector('#lan .seats').innerText.replace(/\s+/g, ' ').trim();
    document.getElementById('info').textContent = `${role}: found [${found}] seats [${seats}] status [${document.querySelector('#lan .status').textContent}]`;
  }, 3500);
  return 1;
})();
