// Choosing a webcam for hand mode (pure, testable). Windows' "default" camera is often not a
// webcam: capture cards (Elgato Game Capture, AVerMedia...) give a black picture without a signal,
// and virtual cameras (OBS, Snap, NVIDIA Broadcast...) only show what another app sends them.
// "Automatic" therefore prefers a real webcam.

const CAPTURE_CARD = /game capture|cam link|capture|hdmi|avermedia|live gamer|magewell|blackmagic|usb video|uvc capture/i;
const VIRTUAL = /virtual|obs|snap camera|xsplit|manycam|nvidia broadcast|droidcam|iriun|epoccam|camo|mmhmm|vcam/i;

/** 'virtual' | 'capture' | 'webcam' (by name; a guess, but a good one for common devices) */
export function cameraKind(label = '') {
  if (VIRTUAL.test(label)) return 'virtual';
  if (CAPTURE_CARD.test(label) && !/webcam/i.test(label)) return 'capture';
  return 'webcam';
}

/**
 * Pick the camera to open.
 * @param cameras  [{deviceId, label}] as listed by the system (in its order)
 * @param chosen   the deviceId the player picked in Settings ('' = Automatic)
 * @returns deviceId to open, or '' to let the system choose (nothing better known)
 */
export function pickCamera(cameras, chosen = '') {
  const list = (cameras || []).filter((c) => c && c.deviceId);
  if (chosen && list.some((c) => c.deviceId === chosen)) return chosen;
  const webcam = list.find((c) => cameraKind(c.label) === 'webcam');
  if (webcam) return webcam.deviceId;
  return '';
}
