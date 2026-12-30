// The card beside a career menu: cash and level at the top, and a car's numbers as bars, with what would change.
export const money = n => '$' + Math.round(n).toLocaleString('en-US');
const el = (tag, className, text) => { const e = document.createElement(tag); if (className) e.className = className; if (text !== undefined) e.textContent = text; return e; };

// What each bar shows, and the numbers at its empty and full ends. zero60 runs backwards: less is better.
export const BARS = [
  ['Top speed, est.', 'topSpeed', 110, 225, n => `${Math.round(n)} mph`],
  ['0 to 60', 'zero60', 9, 2, n => `${n.toFixed(1)} s`],
  ['Power', 'power', 150, 1000, n => `${Math.round(n)} hp`],
  ['Weight', 'weight', 4300, 2400, n => `${Math.round(n).toLocaleString('en-US')} lb`],
  ['Grip', 'grip', .9, 1.4, n => n.toFixed(2)],
  ['Braking', 'braking', .7, 1.6, n => `${n.toFixed(2)} g`],
];
const share = (n, lo, hi) => Math.max(.03, Math.min(1, (n - lo) / (hi - lo)));

export function wallet(C) {
  const box = el('div', 'wallet'), p = C.progress, bar = el('i'); box.append(el('b', '', money(C.money)), el('span', '', `Level ${C.level}`)); const track = el('div', 'track'); bar.style.width = `${Math.round(p.share * 100)}%`; track.append(bar); box.append(track); return box;
}

// facts: rows of { name, was, now, turn } measured with and without the part (career/measure.js). bars false: leave the bars out, where there is no room for both.
// stats: what to show. against: the numbers to compare with (your car, or this car without the part). lines: short facts under the bars.
export function sheet(C, { title = '', cls = '', stats = null, against = null, versus = '', price = '', status = '', good = true, lines = [], facts = [], bars = true } = {}) {
  const side = el('aside', 'side'); side.append(wallet(C)); if (!title) return side;
  const card = el('div', 'sheet'), head = el('header'); head.append(el('h2', '', title)); if (cls) head.append(el('b', 'class', cls)); card.append(head);
  if (stats && bars) {
    const list = el('dl'); for (const [name, key, lo, hi, say] of BARS) {
      const now = share(stats[key], lo, hi), was = against ? share(against[key], lo, hi) : now, diff = say(stats[key]) !== say((against || stats)[key]) ? Math.sign(now - was) : 0; if (facts.length && !diff) continue; // next to measurements, only the bars that move
      const track = el('dd', 'track'), base = el('i'), change = el('i', diff > 0 ? 'more' : 'less'); base.style.width = `${Math.min(now, was) * 100}%`; change.style.left = base.style.width; change.style.width = `${Math.abs(now - was) * 100}%`; track.append(base, change);
      const value = el('dd', 'value', say(stats[key])); if (diff) value.classList.add(diff > 0 ? 'up' : 'down'); list.append(el('dt', '', name), track, value);
    } card.append(list); if (versus) card.append(el('p', 'versus', versus));
  }
  if (facts.length) { const list = el('dl', 'facts'); for (const f of facts) { const v = el('dd', 'value' + (f.turn > 0 ? ' up' : f.turn < 0 ? ' down' : '')); if (f.was !== f.now) v.append(el('s', '', f.was), document.createTextNode?.(' ') || '', el('b', '', f.now)); else v.append(el('b', '', f.now)); list.append(el('dt', '', f.name), v); } card.append(list, el('p', 'versus', 'Measured with this car on a test lot')); }
  for (const l of lines) card.append(el('p', '', l));
  if (price || status) { const foot = el('footer'); if (price) foot.append(el('strong', '', price)); if (status) foot.append(el('span', good ? 'good' : 'bad', status)); card.append(foot); }
  side.append(card); return side;
}
