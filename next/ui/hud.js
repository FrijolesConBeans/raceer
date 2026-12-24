// The driving display. It only reads the car's state and listens to events.
export const clock = t => t == null ? '-:--.--' : `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
const gap = d => (d < 0 ? '−' : '+') + Math.abs(d).toFixed(2);

export function createHud(root, events) {
  root.innerHTML = `<div class="time"><b data-k="now">0:00.00</b><span>Best <em data-k="best"></em></span><span>Last <em data-k="last"></em></span></div>
    <div class="call" data-k="call" role="status"></div>
    <div class="speed"><div class="revs"><i data-k="revs"></i></div><b data-k="kmh">0</b><span data-k="unit"></span><strong data-k="gear">1</strong></div>`;
  const $ = {}, was = {}; for (const el of root.querySelectorAll('[data-k]')) $[el.dataset.k] = el;
  const put = (k, v) => { if (was[k] !== v) $[k].textContent = was[k] = v; }; let timer = 0;
  const call = (text, kind = '', ms = 0) => { clearTimeout(timer); $.call.textContent = text; $.call.className = 'call ' + kind; if (ms) timer = setTimeout(() => call(''), ms); };
  const off = [events.on('sector', e => call(e.delta == null ? clock(e.t) : gap(e.delta), e.delta == null ? '' : e.delta < 0 ? 'up' : 'down', 2600)),
    events.on('lap', e => call(e.best ? 'Best lap ' + clock(e.t) : `${clock(e.t)}   ${gap(e.t - e.old)}`, e.best ? 'up' : 'down', 4000))];
  return {
    off, show(on) { root.hidden = !on; }, call,
    update(car, t, best, last, units) {
      put('now', clock(t)); put('best', clock(best)); put('last', clock(last)); put('kmh', String(Math.round(Math.abs(car.speedKmh) * (units === 'mph' ? .62137 : 1)))); put('unit', units); put('gear', car.gear < 0 ? 'R' : String(car.gear));
      const r = Math.min(1, car.rpm / (car.spec.redline || 7000)); $.revs.style.transform = `scaleX(${r.toFixed(3)})`; $.revs.className = r > .94 ? 'hot' : '';
    },
  };
}
