// One place for things that happen: shift, land, hit, lap, sector, finish, money, unlock.
// Sound, HUD and career listen; only the game loop and physics emit.
export function createEvents() {
  const all = new Map();
  return {
    on(name, fn) { (all.get(name) || all.set(name, new Set()).get(name)).add(fn); return () => all.get(name).delete(fn); },
    emit(name, data) { for (const fn of all.get(name) || []) fn(data); },
  };
}
