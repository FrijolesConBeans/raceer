// The same result appears in the picker, the maps and the light at the starting line.
export const MARK = {
  drift: { color: '#c79aff' },
  done: { tag: '✓ Done', color: '#62ed99' },
  next: { tag: 'New race', color: '#428aff' },
  locked: { tag: 'Locked', color: '#7d8894' },
  retry: { tag: 'Retry', color: '#ff6459' },
};
export const streetLabel = (name, status) => MARK[status] ? name + '  ·  ' + MARK[status].tag : name;
