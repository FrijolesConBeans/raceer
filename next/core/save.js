// Everything the game remembers, in one versioned object. Storage can be blocked or full, so the game never relies on it.
const KEY = 'dusk.save', VERSION = 1;
const fresh = () => ({ v: VERSION, settings: { mobile: 'off', tilt: 50, car: 'kaze', place: 'akagi', kind: 'time', street: 'sprint', level: 'medium', ghost: true, volume: 80, engine: 80, effects: 80, ambience: 70, quality: 'auto', fps: false, units: 'mph', feel: 'rally', traction: false, stability: false, abs: true, steering: 50, brakes: 35, view: 'chase', line: 'full', listed: true, time: 'night' }, best: {} });

export function createSave(storage) {
  let data = fresh();
  try {
    storage ??= globalThis.localStorage;
    const old = JSON.parse(storage.getItem(KEY));
    if (old?.v === VERSION) data = { ...data, ...old, settings: { ...data.settings, ...old.settings }, best: { ...old.best } };
    if (data.settings.feel === 'drift2') data.settings.feel = 'drift'; // the trial name of the drift he chose; its best times move along
    for (const k in data.best) if (k.endsWith('/drift2')) { const to = k.slice(0, -1); if (!(data.best[to]?.t <= data.best[k].t)) data.best[to] = data.best[k]; delete data.best[k]; }
  } catch {}
  const write = () => { try { storage.setItem(KEY, JSON.stringify(data)); } catch {} };
  return {
    settings: data.settings,
    set(key, value) { data.settings[key] = value; write(); },
    best: id => data.best[id] || null,          // { t, sectors }
    setBest(id, lap) { data.best[id] = lap; write(); },
  };
}
