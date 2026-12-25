// One menu for everything: a title, a note and a column of rows. Works the same on mouse, keyboard and controller.
// { label, text, value, max, set(v) } something to type.
// Rows: { label, tag, dim, go() } a button · { label, options: [[value, text]], value, set(v) } a choice · { label, min, max, step, value, set(v) } a slider. Any row can have see(), called when it is picked out, and swatch, a colour shown before its name.
// buys: pressing it spends money. A finger can't point first like a mouse, so its first tap only shows what it is.
// side: an element shown beside the rows, kind: a class for the whole menu (the career's shops use both).
export function createMenu(root) {
  let rows = [], at = 0, back = null, name = ''; const seen = {}; // seen: where you were on each screen, so going back lands there
  const focus = i => { at = seen[name] = (i + rows.length) % rows.length; rows.forEach((r, k) => r.el.classList.toggle('on', k === at)); (rows[at].type || rows[at].el).focus({ preventScroll: true }); rows[at].el.scrollIntoView({ block: 'nearest' }); rows[at].see?.(); };
  const turn = (r, d) => {
    if (r.go || r.text) return;
    if (r.options) { const n = r.options.length, i = r.options.findIndex(o => o[0] === r.value); r.value = r.options[(i + d + n) % n][0]; } else r.value = Math.min(r.max, Math.max(r.min, r.value + d * r.step));
    r.set(r.value); draw(r);
  };
  const draw = r => { if (r.go || r.text) return; r.el.querySelector('.value').textContent = r.options ? r.options.find(o => o[0] === r.value)?.[1] : r.value; if (!r.options) r.el.style.setProperty('--fill', (r.value - r.min) / (r.max - r.min)); r.el.setAttribute('aria-label', `${r.label}, ${r.el.querySelector('.value').textContent}`); };
  return {
    get open() { return !root.hidden; }, get loads() { return !root.hidden && !rows.length; }, // loads: only the loading screen is up
    close() { root.hidden = true; root.replaceChildren(); rows = []; back = null; document.activeElement?.blur?.(); },
    show({ title, note, list, onBack, cover, start, side, kind = '' }) {
      const same = title === name && rows[at] ? list.findIndex(r => r.label === rows[at].label) : -1; name = title; start = Math.min(start ?? (same >= 0 ? same : seen[title] ?? 0), list.length - 1); // drawn again with other rows: stay on the one you were on
      root.hidden = false; root.className = (cover ? 'cover ' : '') + kind; back = onBack;
      const box = document.createElement('div'), h = document.createElement('h1'), ul = document.createElement('div'); box.className = 'panel'; h.textContent = title; ul.className = 'rows'; box.append(h);
      if (note) { const p = document.createElement('p'); p.textContent = note; box.append(p); }
      rows = list.map((r, i) => {
        r = { ...r }; const el = r.el = document.createElement(r.text ? 'label' : 'button'); if (!r.text) el.type = 'button'; el.className = r.text ? 'write' : r.go ? 'go' + (r.dim ? ' dim' : '') : r.options ? 'pick' : 'slide'; el.append(Object.assign(document.createElement('span'), { textContent: r.label }));
        if (r.swatch) { const dot = document.createElement('i'); dot.className = 'swatch'; dot.style.background = r.swatch; el.firstChild.prepend(dot); }
        if (r.status) el.dataset.status = r.status;
        if (r.go && r.tag) el.append(Object.assign(document.createElement('span'), { className: 'tag', textContent: r.tag }));
        if (r.text) { const box = r.type = document.createElement('input'); Object.assign(box, { type: 'text', value: r.value || '', maxLength: r.max || 14, placeholder: r.hint || '', spellcheck: false, autocomplete: 'off' }); box.oninput = () => r.set(r.value = box.value); box.onkeydown = e => { if (!['ArrowUp', 'ArrowDown', 'Enter', 'NumpadEnter', 'Escape', 'F3'].includes(e.code)) e.stopPropagation(); }; el.append(box); } // while typing, W and A are letters
        else if (!r.go) { const side = document.createElement('span'); side.className = 'set'; for (const [d, t] of [[-1, '‹'], [0, ''], [1, '›']]) { const s = document.createElement('span'); s.className = d ? 'arrow' : 'value'; s.textContent = t; if (d) s.onclick = e => { e.stopPropagation(); focus(i); turn(r, d); }; side.append(s); } el.append(side); }
        el.onclick = e => { if (e.detail === 0) return; focus(i); if (r.buys && r.first) { r.first = false; return; } if (r.text) return; r.go ? r.go() : turn(r, 1); }; // detail 0 = a key press, which move() already handles
        el.onpointerenter = e => { const touch = e.pointerType === 'touch';
          r.first = touch && at !== i;
          // A swipe starts with pointerenter too. Wait for a tap before focusing or previewing.
          if (!touch || kind !== 'shop' || !root.hasAttribute('data-phone')) focus(i);
        }; draw(r); ul.append(el); return r;
      });
      box.append(ul); root.replaceChildren(box, ...(side ? [side] : [])); focus(start);
      if (kind === 'shop' && !start && root.hasAttribute('data-phone')) root.scrollTop = 0;
    },
    side(element) { root.querySelector('.side')?.replaceWith(element); }, // another card for the row that is picked out
    loading(name) { // returns say(text, share)
      root.hidden = false; root.className = 'cover'; rows = []; back = null;
      root.innerHTML = '<div class="panel load" role="status"><h1></h1><p></p><i></i></div>'; root.querySelector('h1').textContent = name;
      return (text, share) => { root.querySelector('p').textContent = text; root.querySelector('i').style.setProperty('--fill', share); return new Promise(ok => { const c = new MessageChannel(); c.port1.onmessage = ok; requestAnimationFrame(() => c.port2.postMessage(0)); }); };
    },
    move(moves) {
      if (!rows.length) return;
      if (moves.has('up')) focus(at - 1); if (moves.has('down')) focus(at + 1); if (moves.has('left')) turn(rows[at], -1); if (moves.has('right')) turn(rows[at], 1);
      if (moves.has('back') && back) return back(); if (moves.has('ok')) { const r = rows[at]; r.go ? r.go() : r.text ? r.enter ? r.enter() : focus(at + 1) : turn(r, 1); }
    },
  };
}
