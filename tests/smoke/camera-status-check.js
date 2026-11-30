// Electron smoke script: check hand mode's camera status messages WITHOUT a real camera.
// getUserMedia is replaced with a fake "camera" that streams a canvas: first all black (like a
// covered lens or an idle virtual camera), then a grey scene (picture OK, no hands).
// Writes the status lines into #info. Not a unit test.
(async () => {
  try {
  const g = window.__streetball;
  g.startMode('freestyle');
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const fake = document.createElement('canvas');
  fake.width = 320;
  fake.height = 240;
  const fc = fake.getContext('2d');
  let colour = '#000';
  const paint = setInterval(() => {
    fc.fillStyle = colour;
    fc.fillRect(0, 0, 320, 240);
    fc.fillStyle = colour === '#000' ? '#000' : '#9a9a9a';
    fc.fillRect(100, 60, 120, 120);
  }, 33);
  navigator.mediaDevices.getUserMedia = async () => fake.captureStream(30); // fake camera
  const status = () => `[${document.querySelector('#hands .status').dataset.kind}] ${document.querySelector('#hands .status').textContent}`;
  const log = [];
  await g.hands.enable();
  await wait(400);
  log.push(`just on: ${status()}`);
  await wait(2200);
  log.push(`black picture: ${status()}`);
  colour = '#555';
  await wait(1500);
  log.push(`grey picture: ${status()}`);
  g.hands.disable();
  clearInterval(paint);
  log.push(`off: ${status()}`);
  document.getElementById('info').textContent = log.join(' || ');
  } catch (e) {
    document.getElementById('info').textContent = 'ERROR ' + e.message;
  }
})();
1;
