// The list of open rooms. There is no server: everybody who has a room open, and everybody looking at the list, meets in one lobby, and the rooms tell what they
// are. A room is on the list as long as one of its players is still in it. enter(on) -> { say(object, to), close() }, on = { came(id), went(id), message(object, id) }.
import { cleanCode, tidy, VERSION } from './together.js';

export function createLobby({ enter, on = () => {}, linger = 20000 }) { // linger: ms to stay after the last look, so in and out of the menu doesn't mean finding everybody again
  let line = null, opening = false, looking = false, mine = null, turn = 0, bye = 0; const seen = new Map();
  const note = to => { if (mine) line?.say({ k: 'room', v: VERSION, ...mine }, to); else line?.say({ k: 'none' }, to); };
  const take = (m, id) => { const code = m?.k === 'room' && cleanCode(m.code); if (code && code.length > 3 && seen.size < 60) seen.set(id, { code, name: tidy(m.name) || 'Player', players: m.players === 2 ? 2 : 1, racing: !!m.racing, old: m.v !== VERSION }); else if (!seen.delete(id)) return; on(); };
  function shut() { clearTimeout(bye); bye = 0; turn++; opening = false; line?.close(); line = null; if (seen.size) { seen.clear(); on(); } }
  async function sync() { // in the lobby while there is something to show or to see
    const want = looking || !!mine; if (!want) { if (line || opening) bye ||= setTimeout(shut, linger); if (line) note(); return; } clearTimeout(bye); bye = 0; if (line || opening) return; opening = true; const me = ++turn, guard = f => (...a) => { if (me === turn) f(...a); };
    try { const l = await enter({ came: guard(id => { if (mine) note(id); }), went: guard(id => { if (seen.delete(id)) on(); }), message: guard(take) }); if (me !== turn) return l.close(); line = l; opening = false; if (mine) note(); } catch (e) { console.warn('no lobby', e); if (me === turn) opening = false; }
  }
  return {
    look(yes) { looking = yes; return sync(); },
    host(room) { if (JSON.stringify(room) === JSON.stringify(mine)) return; mine = room; if (line) note(); return sync(); }, // { code, name, players, racing }, or null
    leave() { looking = false; mine = null; shut(); },
    get rooms() { const by = new Map(); for (const r of seen.values()) { if (r.code === mine?.code) continue; const o = by.get(r.code); by.set(r.code, o ? { ...o, players: 2, racing: o.racing || r.racing } : r); } return [...by.values()].sort((a, b) => a.players - b.players || a.name.localeCompare(b.name)); }, // two players of one room are one row
  };
}
