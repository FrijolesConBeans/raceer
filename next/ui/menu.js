import { artwork } from './cards.js';
// One menu for everything: a title, a note and a column of rows. Works the same on mouse, keyboard and controller.
// { label, text, value, max, set(v) } something to type.
// Rows: { label, tag, dim, go() } a button · { label, options: [[value, text]], value, set(v) } a choice · { label, min, max, step, value, set(v) } a slider. Any row can have see(), called when it is picked out, and swatch, a colour shown before its name.
// buys: pressing it spends money. A finger can't point first like a mouse, so its first tap only shows what it is.
// side: an element shown beside the rows, kind: a class for the whole menu (the career's shops use both).
export function createMenu(root) {
  let rail = null, rows = [], at = 0, back = null, name = ''; const seen = {}; // seen: where you were on each screen, so going back lands there
  const focus = (i, reveal = true) => {
    at = seen[name] = (i + rows.length) % rows.length;
    rows.forEach((r, k) => r.el.classList.toggle('on', k === at));
    (rows[at].type || rows[at].el).focus({ preventScroll: true });
    if (reveal) rows[at].el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (rail) rail.dataset.position = String(at + 1).padStart(2, '0') + ' / ' + String(rows.length).padStart(2, '0');
    rows[at].see?.();
  };
  const turn = (r, d) => {
    if (r.go || r.text) return;
    if (r.options) { const n = r.options.length, i = r.options.findIndex(o => o[0] === r.value); r.value = r.options[(i + d + n) % n][0]; } else r.value = Math.min(r.max, Math.max(r.min, r.value + d * r.step));
    r.set(r.value); draw(r);
  };
  const draw = r => { if (r.go || r.text) return; r.el.querySelector('.value').textContent = r.options ? r.options.find(o => o[0] === r.value)?.[1] : r.value; if (!r.options) r.el.style.setProperty('--fill', (r.value - r.min) / (r.max - r.min)); r.el.setAttribute('aria-label', `${r.label}, ${r.el.querySelector('.value').textContent}`); };
  return {
    snapshot() { return rows.map(r => [r.label, r.go ? r.tag : r.text ? r.type.value : '‹ ' + r.el.querySelector('.value').textContent + ' ›']); },
    get open() { return !root.hidden; }, get at() { return at; }, pick(i) { if (rows.length) focus(Math.min(i, rows.length - 1)); }, get loads() { return !root.hidden && !rows.length; }, // loads: only the loading screen is up
    close() { root.hidden = true; root.replaceChildren(); rows = []; back = null; document.activeElement?.blur?.(); },
    show({ title, note, list, onBack, cover, start, side, kind = '', deck = false }) {
      deck = deck && !list.some(r => r.text);
      rail = deck ? root : null;
      root.ontouchstart = root.ontouchend = null;
      const same = title === name && rows[at] ? list.findIndex(r => r.label === rows[at].label) : -1; name = title; start = Math.min(start ?? (same >= 0 ? same : seen[title] ?? 0), list.length - 1); // drawn again with other rows: stay on the one you were on
      root.hidden = false; root.className = (cover ? 'cover ' : '') + (deck ? kind === 'city' || kind === 'tour' ? 'deck ' + kind : 'deck' : kind); back = onBack;
      const box = document.createElement('div'), h = document.createElement('h1'), ul = document.createElement('div'); box.className = 'panel'; h.textContent = title; ul.className = 'rows'; box.append(h);
      if (note) { const p = document.createElement('p'); p.textContent = note; box.append(p); }
      rows = list.map((r, i) => {
        r = { ...r }; const el = r.el = document.createElement(r.text ? 'label' : 'button'); if (!r.text) el.type = 'button'; el.className = r.text ? 'write' : r.go ? 'go' + (r.dim ? ' dim' : '') : r.options ? 'pick' : 'slide'; el.append(Object.assign(document.createElement('span'), { textContent: r.label }));
        if (deck) el.prepend(artwork(r));
        if (r.lit) el.classList.add('lit'); // the tutorial points at this one
        if (!deck && r.swatch) { const dot = document.createElement('i'); dot.className = 'swatch'; dot.style.background = r.swatch; el.firstChild.prepend(dot); }
        if (r.status) el.dataset.status = r.status;
        if (r.go && r.tag) el.append(Object.assign(document.createElement('span'), { className: 'tag', textContent: r.tag }));
        if (r.text) { const box = r.type = document.createElement('input'); Object.assign(box, { type: 'text', value: r.value || '', maxLength: r.max || 14, placeholder: r.hint || '', spellcheck: false, autocomplete: 'off' }); box.oninput = () => r.set(r.value = box.value); box.onkeydown = e => { if (!['ArrowUp', 'ArrowDown', 'Enter', 'NumpadEnter', 'Escape', 'F3'].includes(e.code)) e.stopPropagation(); }; el.append(box); } // while typing, W and A are letters
        else if (!r.go) { const side = document.createElement('span'); side.className = 'set'; for (const [d, t] of [[-1, '‹'], [0, ''], [1, '›']]) { const s = document.createElement('span'); s.className = d ? 'arrow' : 'value'; s.textContent = t; if (d) s.onclick = e => { e.stopPropagation(); focus(i); turn(r, d); }; side.append(s); } el.append(side); }
        el.onclick = e => { if (e.detail === 0) return; focus(i); if (r.buys && r.first) { r.first = false; return; } if (r.text) return; r.go ? r.go() : turn(r, 1); }; // detail 0 = a key press, which move() already handles
        el.onpointerenter = e => { const touch = e.pointerType === 'touch';
          r.first = touch && at !== i;
          // A swipe starts with pointerenter too. Wait for a tap before focusing or previewing.
          if (!deck && (!touch || kind !== 'shop' || !root.hasAttribute('data-phone'))) focus(i);
        };
        if (deck) el.onpointermove = e => { if (e.pointerType === 'mouse' && at !== i) focus(i, false); };
        draw(r); ul.append(el); return r;
      });
      if (deck) {
        // A trackpad, wheel, D-pad or swipe can all browse the same strip.
        ul.onwheel = e => {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            e.preventDefault();
            ul.scrollLeft += e.deltaY * (e.deltaMode ? 32 : 1);
          }
        };
        // A swipe on the car advances one item. On the strip itself use native scrolling.
        let startPoint;
        root.ontouchstart = e => {
          startPoint = e.touches.length === 1 && !e.target.closest('button,.rows,.sheet') ? e.touches[0] : null;
        };
        root.ontouchend = e => {
          if (!startPoint || !rows.length || !ul.isConnected) return;
          const end = e.changedTouches[0], dx = end.clientX - startPoint.clientX;
          if (Math.abs(dx) > 32 && Math.abs(dx) > Math.abs(end.clientY - startPoint.clientY)) focus(at - Math.sign(dx));
          startPoint = null;
        };
        ul.onscrollend = () => {
          if (!ul.isConnected || !rows.length) return;
          const box = ul.getBoundingClientRect(), current = rows[at].el.getBoundingClientRect();
          if (current.right <= box.left || current.left >= box.right) {
            const first = rows.findIndex(r => r.el.getBoundingClientRect().left >= box.left - 1);
            if (first >= 0) focus(first, false);
          }
        };
        const hint = document.createElement('div');
        hint.className = 'legend';
        hint.textContent = root.hasAttribute('data-phone') ? 'Swipe to browse' : '← →  Browse     A / Enter  Select' + (back ? '     B / Esc  Back' : '');
        box.append(hint);
        for (const d of [-1, 1]) {
          const step = document.createElement('button');
          step.className = d < 0 ? 'prev' : 'next';
          step.textContent = d < 0 ? '‹' : '›';
          step.setAttribute('aria-label', d < 0 ? 'Previous' : 'Next');
          step.onclick = () => focus(at + d);
          box.append(step);
        }
      }
      box.append(ul); root.replaceChildren(box, ...(side ? [side] : [])); focus(start);
      if (kind === 'shop' && !start && root.hasAttribute('data-phone')) root.scrollTop = 0;
    },
    side(element) { root.querySelector('.side')?.replaceWith(element); }, // another card for the row that is picked out
    loading(name) { // returns say(text, share)
      root.hidden = false; root.className = 'cover'; rows = []; back = null;
      root.innerHTML = '<div class="panel load" role="status"><h1></h1><p></p><i></i></div>'; root.querySelector('h1').textContent = name;
      return (text, share) => { root.querySelector('p').textContent = text; root.querySelector('i').style.setProperty('--fill', share); return new Promise(ok => { const c = new MessageChannel(); c.port1.onmessage = ok; this.immersive ? c.port2.postMessage(0) : requestAnimationFrame(() => c.port2.postMessage(0)); }); };
    },
    move(moves) {
      if (!rows.length) return;
      if (moves.has('up')) focus(at - 1); if (moves.has('down')) focus(at + 1); for (const [key, d] of [['left', -1], ['right', 1]]) {
        if (moves.has(key)) rail ? focus(at + d) : turn(rows[at], d);
      }
      if (moves.has('back') && back) return back(); if (moves.has('ok')) { const r = rows[at]; r.go ? r.go() : r.text ? r.enter ? r.enter() : focus(at + 1) : turn(r, 1); }
    },
  };
}
