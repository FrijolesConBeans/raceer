// The driving display. It only reads the game's state and listens to events.
export const clock = t => t == null ? '-:--.--' : `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
const gap = d => (d < 0 ? '−' : '+') + Math.abs(d).toFixed(2);

export function createHud(root, events) {
  root.innerHTML = `<div class="time" data-k="times"><b data-k="now">0:00.00</b><span>Best <em data-k="best"></em></span><span>Last <em data-k="last"></em></span></div><div class="rank"><b data-k="place"></b><span data-k="lap"></span></div>
    <div class="heat" data-k="heat" hidden>
      <div>Heat <b data-k="stars"></b></div>
      <span data-k="pursuit"></span><div class="chain"><i data-k="timer"></i></div><span class="bounty" data-k="bounty"></span>
    </div>
    <div class="drift-score" data-k="drift" hidden>
      <span>Drift <strong data-k="multi"></strong></span>
      <b data-k="pending"></b><div class="chain"><i data-k="build"></i></div>
      <span data-k="bank"></span><span data-k="record"></span>
      <em data-k="notice" role="status"></em>
    </div>
    <div class="purse" data-k="purse" hidden><b data-k="cash"></b><span data-k="level"></span><div class="track"><i data-k="rep"></i></div><em data-k="paid"></em></div>
    <div class="call" data-k="call" role="status"></div><div class="turn" data-k="turn" role="status"></div><div class="hint" data-k="hint" role="status"></div><div class="tag" data-k="tag"></div>
    <div class="speed"><div class="revs"><i data-k="revs"></i></div><b data-k="kmh">0</b><span data-k="unit"></span><strong data-k="gear">1</strong><div class="nitro" data-k="nitroBox" hidden><i data-k="nitro"></i></div></div>`;
  const $ = {}, was = {}; for (const el of root.querySelectorAll('[data-k]')) $[el.dataset.k] = el;
  const put = (k, v) => { if (was[k] !== v) $[k].textContent = was[k] = v; }; let timer = 0, paidTimer = 0, warn = '';
  const call = (text, kind = '', ms = 0) => { clearTimeout(timer); $.call.textContent = text; $.call.className = 'call ' + kind; if (ms) timer = setTimeout(() => call(''), ms); };
  const off = [events.on('sector', e => $.drift.hidden && call(e.delta == null ? clock(e.t) : gap(e.delta), e.delta == null ? '' : e.delta < 0 ? 'up' : 'down', 2600)),
    events.on('lap', e => call(e.best ? 'Best lap ' + clock(e.t) : `${clock(e.t)}   ${gap(e.t - e.old)}`, e.best ? 'up' : 'down', 4000)),
    events.on('wrongway', e => { warn = e.on ? 'Wrong way' : ''; put('hint', warn); }), events.on('missed', e => { warn = e.on ? (document.body.classList.contains('mobile') ? 'Off the route. Tap Reset' : 'Off the route. R or View puts you back') : ''; put('hint', warn); })];
  // Money coming in or going out shows for a moment under the cash.
  off.push(events.on('money', e => { clearTimeout(paidTimer); put('paid', (e.amount < 0 ? '−$' : '+$') + Math.abs(e.amount).toLocaleString('en-US')); $.paid.className = e.amount < 0 ? 'loss' : ''; paidTimer = setTimeout(() => put('paid', ''), 4500); }));
  return {
    off, show(on) { root.hidden = !on; }, call, hint(t) { put('hint', warn || t); },
    mode(g) { warn = ''; put('hint', ''); $.times.hidden = !g.route || !!g.drift; $.drift.hidden = !g.drift; put('place', ''); put('lap', ''); put('turn', ''); },
    tag(text, x = 0, y = 0) { put('tag', text); if (text) $.tag.style.transform = `translate(-50%,-100%) translate(${((x + 1) * innerWidth / 2).toFixed(1)}px,${((1 - y) * innerHeight / 2).toFixed(1)}px)`; }, // the friend's name, over their car
    turn(t) { put('turn', t); }, // where the plotted course goes next
    // The career: cash, level and how far to the next, shown only while driving round (street = null hides it).
    career(street, bounty) {
      $.purse.hidden = !street; if (!street) { put('bounty', ''); return; }
      put('cash', '$' + street.money.toLocaleString('en-US')); put('level', 'Level ' + street.level); $.rep.style.width = Math.round(street.progress.share * 100) + '%';
      put('bounty', bounty ? 'Bounty $' + bounty.toLocaleString('en-US') : '');
    },
    nitro(share) { $.nitroBox.hidden = share === null; if (share !== null) $.nitro.style.transform = `scaleX(${share.toFixed(3)})`; },
    update({ car, run, race, drift, police }, units) {
      put('kmh', String(Math.round(Math.abs(car.speedKmh) * (units === 'mph' ? .62137 : 1)))); put('unit', units); put('gear', car.gear < 0 ? 'R' : String(car.gear)); const r = Math.min(1, car.rpm / (car.spec.redline || 7000)); $.revs.style.transform = `scaleX(${r.toFixed(3)})`; $.revs.className = r > .94 ? 'hot' : '';
      $.heat.hidden = !police;
      if (police) {
        const { level, away, pinned } = police.heat;
        put('stars', '★'.repeat(level) + '☆'.repeat(5 - level));
        put('pursuit', pinned ? 'Busted in ' + Math.ceil(5 - pinned) + 's' : away ? 'Escape in ' + Math.ceil(10 - away) + 's' :
          level === 5 ? 'SVJs in pursuit' : level ? 'In pursuit' : police.nearest <= police.range ? 'Patrol nearby' : 'Clear');
        $.heat.dataset.mode = pinned ? 'pinned' : away ? 'away' : level ? 'chase' : 'clear';
        $.timer.style.transform = 'scaleX(' + (pinned / 5 || away / 10) + ')';
      }
      if (drift) {
        const fmt = n => n.toLocaleString('en-US');
        put('multi', drift.multiplier + '×');
        put('pending', '+' + fmt(drift.pending));
        $.build.style.transform = 'scaleX(' + drift.fill + ')';
        put('bank', 'Banked  ' + fmt(drift.total));
        put('record', 'Best  ' + fmt(drift.best));
        put('notice', drift.message);
        $.notice.classList.toggle('lost', drift.lost);
        return;
      }
      if (!run) return; put('now', clock(race ? run.total : run.t)); put('best', clock(run.best?.t)); put('last', clock(run.last));
      if (race) put('place', `${1 + race.standings().findIndex(x => x.me)} / ${race.rivals.length + 1}`); if (run.laps !== Infinity && run.laps > 1) put('lap', `Lap ${Math.min(run.lap, run.laps)} of ${run.laps}`);
    },
  };
}
