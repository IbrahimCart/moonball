// Electron smoke script imitating a WEBSITE: the camera list is hidden until the camera is allowed,
// and the browser's default camera is a capture card. With "Automatic", hand mode should open the
// default (that's all it can do), then see the real list, switch to the webcam, and close the
// capture card. Fake cameras only (canvas streams). Writes results into #info. Not a unit test.
(async () => {
  try {
    const g = window.__streetball;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const log = [];
    let allowed = false;
    const asked = [];
    const opened = [];
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 48;
    const ctx = canvas.getContext('2d');
    let n = 0;
    const paint = setInterval(() => {
      ctx.fillStyle = n++ % 2 ? '#777' : '#787878';
      ctx.fillRect(0, 0, 64, 48);
    }, 33);
    const md = navigator.mediaDevices;
    md.enumerateDevices = async () =>
      allowed
        ? [
            { kind: 'videoinput', deviceId: 'hd60-id', label: 'Game Capture HD60 S (0fd9:005e)', groupId: 'a' },
            { kind: 'videoinput', deviceId: 'c920-id', label: 'HD Pro Webcam C920 (046d:082d)', groupId: 'b' },
          ]
        : [{ kind: 'videoinput', deviceId: '', label: '', groupId: '' }];
    md.getUserMedia = async (c) => {
      asked.push(c.video.deviceId ? `exact ${c.video.deviceId.exact}` : 'browser default');
      allowed = true; // the "Allow camera?" prompt was accepted
      const id = c.video.deviceId ? c.video.deviceId.exact : 'hd60-id'; // the default is the capture card
      const s = canvas.captureStream(10);
      const t = s.getVideoTracks()[0];
      t.getSettings = () => ({ deviceId: id });
      opened.push({ id, track: t });
      return s;
    };

    g.startMode('freestyle');
    g.settings.hands.deviceId = ''; // Automatic
    await g.hands.enable();
    await wait(300);
    log.push(`opened in order: ${asked.join(' -> ')}`);
    log.push(`capture card stream stopped: ${opened.filter((o) => o.id === 'hd60-id').every((o) => o.track.readyState === 'ended')}`);
    log.push(`using: ${opened.filter((o) => o.track.readyState === 'live').map((o) => o.id).join(',')}`);
    g.hands.disable();
    clearInterval(paint);
    document.getElementById('info').textContent = log.join(' || ');
  } catch (e) {
    document.getElementById('info').textContent = 'ERROR ' + e.message;
  }
})();
1;
