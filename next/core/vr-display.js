// Draw the live menu and map on the same cockpit panel. All selections,
// prices, rewards and route edits still go through the flat game's handlers.
export function displays(card, menu, g) {
  const mini = card(.255, .255, 368, 368), board = card(1.27, .82, 1240, 800);
  const map = document.getElementById('map'), root = document.getElementById('menu'), chart = document.getElementById('chart');
  mini.m.position.set(-.54, -.21, -.97);
  mini.m.lookAt(0, 0, 0);
  board.m.position.set(0, .04, -1.16);
  board.m.renderOrder = 25;
  board.m.visible = false;
  let next = 0, last = '', page = 0, pages = 1;
  const x = board.x;
  function text(s, left, y, size, color = '#fff3dc', width = 1140, align = 'left') {
    x.fillStyle = color; x.textAlign = align; x.textBaseline = 'middle';
    x.font = 'bold ' + size + 'px Barlow, sans-serif';
    x.fillText(s, left, y, width);
  }
  const orange = '#ffb35c', ink = '#10151b';
  function background() {
    x.clearRect(0, 0, 1240, 800);
    x.fillStyle = '#10151bf7'; x.beginPath(); x.roundRect(0, 0, 1240, 800, 32); x.fill();
    board.map.needsUpdate = true;
  }
  function big() {
    const cv = chart.querySelector('canvas');
    const key = 'chart' + g.chart.revision;
    if (key === last) return;
    last = key; background();
    text(chart.querySelector('.bar b').textContent || 'Houston', 36, 42, 40, orange, 530);
    text(chart.querySelector('.bar span').textContent, 1200, 42, 32, '#fff3dc', 610, 'right');
    const scale = Math.min(1170 / cv.width, 620 / cv.height);
    const w = cv.width * scale, h = cv.height * scale;
    x.drawImage(cv, 620 - w/2, 395 - h/2, w, h);
    text('Stick  Pan     Triggers  Zoom     A  Add     X  Undo     Y  Clear     B  Return', 620, 749, 33, orange, 1160, 'center');
  }
  function list() {
    const header = root.querySelector('h1')?.textContent || '';
    const note = root.querySelector('.panel > p')?.textContent || '';
    const side = root.querySelector('.side')?.innerText || '';
    const lines = (note + '\n' + side).replace(/\s*\n\s*/g, '\n').match(/[^\n]{1,26}(?:\s|$)|[^\n]{1,26}/g)?.map(l => l.trim()).filter(Boolean) || [];
    const rows = menu.snapshot(), at = menu.at;
    const key = JSON.stringify([header, at, lines, rows]);
    if (last === key + '/' + page) return;
    if (!last.startsWith(key + '/')) page = 0;
    pages = Math.max(1, Math.ceil(lines.length / 14));
    last = key + '/' + page; background();
    text(header, 42, 64, 58, orange, 960);
    if (rows.length) text((at + 1) + ' / ' + rows.length, 1190, 64, 34, orange, 165, 'right');
    const first = Math.max(0, Math.min(at - 4, rows.length - 9));
    rows.slice(first, first + 9).forEach(([label, value], i) => {
      const y = 151 + i * 65, selected = i + first === at;
      x.fillStyle = selected ? '#fff3dc' : '#202c38'; x.fillRect(34, y - 29, 685, 58);
      text(label, 52, y, 34, selected ? ink : '#fff3dc', value ? 358 : 640);
      if (value) text(value, 700, y, 30, selected ? '#ac3516' : orange, 266, 'right');
    });
    lines.slice(14*page, 14*page+14).forEach((line, i) => text(line, 755, 147 + i*39, 31, '#fff3dc', 450));
    if (pages > 1) text('X  More   ' + (page+1) + ' / ' + pages, 755, 700, 29, orange);
    text(rows.length ? 'Stick  Browse or adjust      A  Select      B  Back' : 'Loading…', 42, 752, 32, orange);
  }
  return {
    more() { page = (page + 1) % pages; },
    update(dt, settings) {
      board.m.visible = !!(g.chart?.open || menu.open);
      mini.m.visible = !settings && !board.m.visible && !map.hidden;
      if (g.chart?.open) big(); else if (menu.open) list(); else last = '';
      if (mini.m.visible && (next -= dt) <= 0) {
        next = .1; mini.x.clearRect(0, 0, 368, 368); mini.x.drawImage(map, 0, 0, 368, 368); mini.map.needsUpdate = true;
      }
    }
  };
}
