// Check the physical screen's short side, so rotation and small desktop windows don't change the choice.
export function isPhone(nav = navigator, display = screen, coarse = globalThis.matchMedia?.('(pointer: coarse)').matches) {
  const ua = nav.userAgent || '';
  if (!nav.maxTouchPoints || /iPad|Tablet|Macintosh/i.test(ua)) return false;
  if (nav.userAgentData?.mobile || /iPhone|iPod|Windows Phone|Android.*Mobile/i.test(ua)) return true;
  if (/Android|Windows NT|CrOS/i.test(ua)) return false;
  return !!coarse && Math.min(display.width, display.height) <= 540;
}

export const MOBILE = [['off', 'Off'], ['touch', 'Touch'], ['tilt', 'Tilt'], ['controller', 'Controller']];
