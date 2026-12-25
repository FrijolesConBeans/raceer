// Steering by turning the phone like a wheel. The sensors say which way is up; from that comes how far the screen's long edge is off level.
// It works the same however far the phone leans back, and in every rotation of the screen.
const RAD = Math.PI / 180, clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Degrees the screen is turned clockwise (right side down), from a deviceorientation event and the screen's rotation (0, 90, 180, 270 or -90).
export function wheelAngle(beta, gamma, screen = 0) {
  const b = beta * RAD, g = gamma * RAD, a = screen * RAD, x = -Math.cos(b) * Math.sin(g), y = Math.sin(b); // "up", along the phone's own right and top edge
  return Math.asin(clamp(-(x * Math.cos(a) - y * Math.sin(a)) / Math.max(.7, Math.hypot(x, y)), -1, 1)) / RAD; // leaned back up to 45 degrees a turn counts in full, flatter than that a bit less
}
// Degrees to steering, -1 to 1. sensitivity 0 to 100: full steering at 45 down to 15 degrees. The first degree and a half does nothing, so hands may shake.
export function steerFrom(degrees, sensitivity = 50) {
  const t = clamp((Math.abs(degrees) - 1.5) / (45 - .3 * sensitivity - 1.5), 0, 1); return Math.sign(degrees) * t ** 1.2;
}

export function createTilt(target = window) {
  let angle = null, middle = 0, asked = false, denied = false;
  const turned = () => target.orientation ?? target.screen?.orientation?.angle ?? 0, Sensor = target.DeviceOrientationEvent;
  target.addEventListener('deviceorientation', e => { if (e.beta === null || e.gamma === null) return; angle = wheelAngle(e.beta, e.gamma, turned()); });
  const self = {
    get live() { return angle !== null; }, // a phone held still sends nothing new, so the last reading counts until the next one
    get denied() { return denied; }, get asks() { return !!Sensor?.requestPermission; },
    // iPhones only share the sensors after a yes, and only ask during a tap. Everywhere else this does nothing.
    ask() {
      if (self.live || asked || !Sensor?.requestPermission) return; asked = true;
      Sensor.requestPermission().then(a => { denied = a !== 'granted'; asked = !denied; }, () => { asked = false; }); // no tap, no question: the next tap tries again
    },
    center() { if (angle !== null) middle = clamp(angle, -40, 40); }, // however it is held now is straight ahead
    steer(sensitivity) { return self.live ? steerFrom(angle - middle, sensitivity) : null; },
  };
  return self;
}
