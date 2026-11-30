// Electron smoke script: the webcam picker, WITHOUT real cameras. The camera list is faked the way
// browsers behave: hidden (one nameless entry) until a camera has been opened, then two named
// cameras (an Elgato and a Logitech). Checks: the "hidden" note, "Find my cameras" unlocking the
// list, picking the Logitech, and hand mode then asking for exactly that camera.
// Writes results into #info. Not a unit test.
(async () => {
  try {
    const g = window.__streetball;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const log = [];
    const progress = (m) => (document.getElementById('info').textContent = 'stopped at: ' + m + ' || ' + log.join(' || '));
    let unlocked = false;
    const asked = [];
    const fakeCanvas = document.createElement('canvas');
    fakeCanvas.width = 64;
    fakeCanvas.height = 48;
    const fctx = fakeCanvas.getContext('2d');
    let n = 0;
    const paint = setInterval(() => {
      fctx.fillStyle = n++ % 2 ? '#777' : '#787878'; // keeps changing so the fake camera sends frames
      fctx.fillRect(0, 0, 64, 48);
    }, 33);
    const md = navigator.mediaDevices;
    md.enumerateDevices = async () =>
      unlocked
        ? [
            { kind: 'videoinput', deviceId: 'elgato-id', label: 'Elgato Cam Link 4K', groupId: 'a' },
            { kind: 'videoinput', deviceId: 'logi-id', label: 'Logitech BRIO', groupId: 'b' },
          ]
        : [{ kind: 'videoinput', deviceId: '', label: '', groupId: '' }];
    md.getUserMedia = async (c) => {
      asked.push(JSON.stringify(c.video));
      unlocked = true;
      return fakeCanvas.captureStream(10);
    };

    document.querySelector('#menu button[data-action="settings"]').click();
    await wait(50);
    [...document.querySelectorAll('#settings .tab')].find((t) => t.textContent === 'Hand camera').click();
    await wait(100);
    const options = () => [...document.querySelectorAll('#settings select')][0].options;
    log.push(`before: options=[${[...options()].map((o) => o.text).join(' | ')}], note="${document.querySelector('.cam-note').textContent.slice(0, 50)}..."`);

    const find = [...document.querySelectorAll('#settings button')].find((b) => b.textContent === 'Find my cameras');
    progress('find');
    find.click();
    await wait(300);
    log.push(`after Find: options=[${[...options()].map((o) => o.text).join(' | ')}], note="${document.querySelector('.cam-note').textContent}", camera opened ${asked.length}x to unlock`);

    const sel = [...document.querySelectorAll('#settings select')][0];
    sel.value = 'logi-id';
    sel.dispatchEvent(new Event('change'));
    await wait(350);
    log.push(`picked: settings.hands.deviceId=${g.settings.hands.deviceId}`);

    g.settingsUI.close();
    g.startMode('freestyle');
    asked.length = 0;
    progress('enable');
    await g.hands.enable();
    await wait(200);
    log.push(`hand mode asked for: ${asked[0]}`);
    g.hands.disable();
    // Automatic must skip the capture card and pick the Logitech
    g.settings.hands.deviceId = '';
    g.applySettings('hands.deviceId');
    asked.length = 0;
    await g.hands.enable();
    await wait(200);
    log.push(`Automatic asked for: ${asked[0]}`);
    g.hands.disable();
    g.settings.hands.deviceId = '';
    g.applySettings('hands.deviceId');
    clearInterval(paint);
    document.getElementById('info').textContent = log.join(' || ');
  } catch (e) {
    document.getElementById('info').textContent = 'ERROR ' + e.message;
  }
})();
1;
