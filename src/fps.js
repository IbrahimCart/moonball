// Frames-per-second counter, refreshed twice a second. Also keeps the worst frame time in the window.
export function makeFpsMeter(el) {
  let frames = 0;
  let windowStart = performance.now();
  let last = windowStart;
  let worst = 0;
  const meter = { fps: 0, worstMs: 0 };
  meter.tick = () => {
    const now = performance.now();
    worst = Math.max(worst, now - last);
    last = now;
    frames++;
    const elapsed = now - windowStart;
    if (elapsed >= 500) {
      meter.fps = Math.round((frames * 1000) / elapsed);
      meter.worstMs = Math.round(worst);
      if (el) el.textContent = `${meter.fps} fps`;
      frames = 0;
      worst = 0;
      windowStart = now;
    }
  };
  return meter;
}
