// Everything the game remembers, in one versioned object. Storage can be blocked or full, so the game never relies on it.
const KEY = 'dusk.save', VERSION = 1;
const fresh = () => ({ v: VERSION, settings: { car: 'kaze', place: 'akagi', kind: 'time', street: 'sprint', level: 'medium', ghost: true, volume: 80, engine: 80, effects: 80, ambience: 70, quality: 'auto', fps: false, units: 'mph', feel: 'rally', traction: false, stability: false, abs: true, steering: 50, brakes: 35, view: 'chase' }, best: {} });

export function createSave(storage) {
  let data = fresh();
  try {
    storage ??= globalThis.localStorage;
    const old = JSON.parse(storage.getItem(KEY));
    if (old?.v === VERSION) data = { ...data, ...old, settings: { ...data.settings, ...old.settings }, best: { ...old.best } };
  } catch {}
  const write = () => { try { storage.setItem(KEY, JSON.stringify(data)); } catch {} };
  return {
    settings: data.settings,
    set(key, value) { data.settings[key] = value; write(); },
    best: id => data.best[id] || null,          // { t, sectors }
    setBest(id, lap) { data.best[id] = lap; write(); },
  };
}
