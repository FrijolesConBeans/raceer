// Two browsers, connected directly. Trystero finds the other one through public relays by the room's code (the introduction is encrypted with that code);
// after that everything goes straight from computer to computer. No server and no account of ours.
// connect(code, { up, down, message, packet, trouble }) -> { say(object), fast(buffer), close(), lanes }. say always arrives; fast may get lost, and never waits.
//
// Why four lanes: on a line that loses a quarter of its packets, a browser's own traffic control goes silent for one to two seconds at a time, although most
// packets would still get through. It does that per connection. So car positions go over four connections, each one on two of them in turn: measured with 30%
// loss, the news is then never more than 0.11 s old.
const EXTRA = 3, COPIES = 2, GRACE = 6000, CARS = { negotiated: true, id: 77, ordered: false, maxRetransmits: 0 }, ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] };

// The meeting itself outlives a visit: leave the map and come back within a minute, and the two computers are still connected. So who is in the room is said in
// words ('~here', '~bye'), and only the rest depends on the connection.
const WARM = 60000, meetings = new Map();
async function meeting(code) {
  const old = meetings.get(code); if (old) { clearTimeout(old.end); return old; } const { joinRoom } = await import('../vendor/trystero.js'); if (meetings.has(code)) return meetings.get(code);
  const room = joinRoom({ appId: 'dusk-rally-together-2', password: code, identity: 'none' }, code), words = room.makeAction('words'), m = { room, words, peers: new Set(), visit: null, end: 0 }; meetings.set(code, m);
  words.onMessage((data, { peerId }) => { if (data && typeof data === 'object') m.visit?.hear(data, peerId); }); room.onPeerJoin(({ peerId }) => { m.peers.add(peerId); m.visit?.came(peerId); }); room.onPeerLeave(({ peerId }) => { m.peers.delete(peerId); m.visit?.went(peerId); }); room.onError(e => m.visit?.wrong(e)); return m;
}

export async function connect(code, on) {
  const M = await meeting(code), { room, words } = M;
  let peer = null, away = 0, closed = false, dice = 0, extra = [], main = null, turn = 0, unsent = []; // away: a timer while the first connection is being repaired
  const to = (id, m) => words.send(m, { target: id })?.catch(() => {}), post = m => { if (!peer) return; if (away) { if (unsent.length < 50) unsent.push(m); return; } to(peer, m); };
  const lane = pc => { try { const old = pc.dusk, c = old?.readyState === 'open' ? old : pc.dusk = pc.createDataChannel('cars', CARS); c.binaryType = 'arraybuffer'; const from = peer; c.onmessage = e => { if (!closed && peer === from && e.data instanceof ArrayBuffer) on.packet(e.data); }; return c; } catch (e) { console.warn('no lane', e); return null; } }; // on a warm connection the lane is still there

  // The extra connections. Whoever threw the higher number makes the offers; the two talk about it over the first connection.
  function open(i, n) { // n: which try. An answer to an older one is ignored
    extra[i]?.pc.close(); const pc = new RTCPeerConnection(ICE), x = extra[i] = { pc, n, early: [], lane: lane(pc) }; pc.onicecandidate = e => { if (e.candidate && extra[i] === x) post({ k: '~ice', i, n, c: e.candidate.toJSON() }); };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' && extra[i] === x && x.first && n < 6) setTimeout(() => { if (extra[i] === x && !closed) offer(i, n + 1); }, 1500); }; return x;
  }
  async function offer(i, n) { const x = open(i, n); x.first = true; await x.pc.setLocalDescription(); post({ k: '~sdp', i, n, d: x.pc.localDescription.toJSON() }); }
  async function repair(m) {
    if (m.k === '~dice') { if (dice > m.n) for (let i = 0; i < EXTRA; i++) offer(i, 0).catch(e => console.warn('no extra lane', e)); return; }
    const i = m.i; if (!(i >= 0 && i < EXTRA) || !Number.isInteger(i)) return;
    if (m.k === '~sdp') { let x = extra[i]; if (m.d.type === 'offer') { x = open(i, m.n); await x.pc.setRemoteDescription(m.d); await x.pc.setLocalDescription(); post({ k: '~sdp', i, n: m.n, d: x.pc.localDescription.toJSON() }); } else if (x?.n === m.n) await x.pc.setRemoteDescription(m.d); else return; for (const c of x.early.splice(0)) await x.pc.addIceCandidate(c); }
    else if (m.k === '~ice') { const x = extra[i]; if (x?.n !== m.n) return; if (x.pc.remoteDescription) await x.pc.addIceCandidate(m.c); else x.early.push(m.c); }
  }
  const drop = () => { clearTimeout(away); away = 0; peer = main = null; unsent = []; for (const x of extra) x?.pc.close(); extra = []; };
  // '~here' goes to whoever turns up, and is answered. again: they already know us
  function pair(id, again) {
    if (peer && peer !== id && !away) { to(id, { k: 'full' }); return; } if (peer === id && !away) return; if (peer) { drop(); on.down(); } peer = id; main = lane(room.getPeers()[id]?.connection); if (!again) to(id, { k: '~here', again: true });
    dice = Math.random(); post({ k: '~dice', n: dice }); on.up();
  }
  const visit = M.visit = {
    hear(data, id) { if (data.k === '~here') { if (data.again || peer !== id) return pair(id, data.again); return to(id, { k: '~here', again: true }); } if (id !== peer) { if (data.k === 'full') on.message(data); return; } if (data.k === '~bye') { drop(); on.down(); return; } if (String(data.k)[0] === '~') { repair(data).catch(e => console.warn('extra lane', e)); return; } on.message(data); },
    came(id) { if (away && id === peer) { clearTimeout(away); away = 0; main = lane(room.getPeers()[id]?.connection); for (const m of unsent.splice(0)) post(m); return; } if (!peer || away) to(id, { k: '~here' }); },
    went(id) { if (id !== peer || away) return; main = null; away = setTimeout(() => { drop(); on.down(); }, GRACE); }, // often back within a few seconds, and the other lanes go on meanwhile
    wrong(e) { if (peer) return; if (e.code === 'peer-connect-failed') on.trouble('Your friend is there, but the two networks would not connect. Phone hotspots and school or work Wi-Fi often block this. Try home Wi-Fi.'); else if (e.code === 'relay-failed') on.trouble('Could not reach the meeting point. Check the connection.'); else if (e.code === 'decrypt-failed') on.trouble('That code does not match.'); },
  };
  const knock = () => { if (!peer) for (const id of M.peers) to(id, { k: '~here' }); }, knocking = setInterval(knock, 3000); setTimeout(() => { if (!closed) knock(); }); // still connected from last time; or the place was taken, and is free now
  const ready = () => [main, ...extra.map(x => x?.lane)].filter(c => c?.readyState === 'open');
  return { say: post, get lanes() { return ready().length; },
    fast(b) { const all = ready(); for (let k = Math.min(COPIES, all.length); k--;) { const c = all[turn++ % all.length]; if (c.bufferedAmount < 1) c.send(b); } }, // old news is not worth queueing for
    close() { if (closed) return; if (peer) to(peer, { k: '~bye' }); closed = true; clearInterval(knocking); drop(); if (M.visit === visit) M.visit = null; M.end = setTimeout(() => { if (M.visit) return; meetings.delete(code); room.leave().catch(() => {}); }, WARM); } };
}

// The lobby where open rooms are listed (lobby.js): the same way of meeting, with everybody in it.
export async function enterLobby(on) {
  const { joinRoom } = await import('../vendor/trystero.js'), room = joinRoom({ appId: 'dusk-rally-lobby-1', identity: 'none' }, 'houston'), words = room.makeAction('rooms');
  words.onMessage((data, { peerId }) => on.message(data, peerId)); room.onPeerJoin(({ peerId }) => on.came(peerId)); room.onPeerLeave(({ peerId }) => on.went(peerId)); room.onError(() => {});
  return { say(m, to) { words.send(m, to ? { target: to } : undefined).catch(() => {}); }, close() { room.leave().catch(() => {}); } };
}
