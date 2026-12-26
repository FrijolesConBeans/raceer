// The one door to the browser's storage. Once it is shut, nothing that happens until the page is loaded again is kept: not money, not times, not settings.
let shut = false;
const real = () => globalThis.localStorage;
export const disk = {
  getItem: key => real().getItem(key),
  setItem(key, value) { if (!shut) real().setItem(key, value); },
  get shut() { return shut; },
  shutDown() { shut = true; },
};
