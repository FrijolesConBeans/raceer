// Two browsers, connected directly. Trystero finds the other one through public relays by the room's code (the introduction is encrypted with that code);
// after that everything goes straight from computer to computer. No server and no account of ours.
// connect(code, { up, down, message, packet, trouble }) -> { say(object), fast(buffer), close(), lanes }. say always arrives; fast may get lost, and never waits.
//
// Why four lanes: on a line that loses a quarter of its packets, a browser's own traffic control goes silent for one to two seconds at a time, although most
// packets would still get through. It does that per connection. So car positions go over four connections, each one on two of them in turn: measured with 30%
// loss, the news is then never more than 0.11 s old.
const EXTRA = 3, COPIES = 2, GRACE = 6000, CARS = { negotiated: true, id: 77, ordered: false, maxRetransmits: 0 }, ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] };

export async function connect(code, on) {
  const { joinRoom } = await import('../vendor/trystero.js'), room = joinRoom({ appId: 'dusk-rally-together-1', password: code, identity: 'none' }, code), words = room.makeAction('words');
  let peer = null, away = 0, closed = false, dice = 0, extra = [], main = null, turn = 0, unsent = []; // away: a timer while the first connection is being repaired
  const post = m => { if (!peer) return; if (away) { if (unsent.length < 50) unsent.push(m); return; } words.send(m, { target: peer }).catch(() => {}); };
  const lane = pc => { try { const c = pc.createDataChannel('cars', CARS), from = peer; c.binaryType = 'arraybuffer'; c.onmessage = e => { if (peer === from && e.data instanceof ArrayBuffer) on.packet(e.data); }; return c; } catch (e) { console.warn('no lane', e); return null; } };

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

  words.onMessage((data, { peerId }) => { if (peerId !== peer || !data || typeof data !== 'object') return; if (data.k === '~bye') { drop(); if (!closed) on.down(); return; } if (String(data.k)[0] === '~') { repair(data).catch(e => console.warn('extra lane', e)); return; } on.message(data); });
  room.onPeerJoin(({ peerId }) => {
    if (closed) return; if (peer && peerId !== peer && !away) { words.send({ k: 'full' }, { target: peerId }).catch(() => {}); return; }
    const back = away && peerId === peer; if (away && !back) { drop(); on.down(); } clearTimeout(away); away = 0; peer = peerId; main = lane(room.getPeers()[peerId]?.connection); if (back) { for (const m of unsent.splice(0)) post(m); return; }
    dice = Math.random(); post({ k: '~dice', n: dice }); on.up();
  });
  room.onPeerLeave(({ peerId }) => { if (peerId !== peer || away) return; main = null; away = setTimeout(() => { drop(); if (!closed) on.down(); }, GRACE); }); // often back within a few seconds, and the other lanes go on meanwhile
  room.onError(e => { if (closed || peer) return; if (e.code === 'peer-connect-failed') on.trouble('Your friend is there, but the two networks would not connect. Phone hotspots and school or work Wi-Fi often block this. Try home Wi-Fi.'); else if (e.code === 'relay-failed') on.trouble('Could not reach the meeting point. Check the connection.'); else if (e.code === 'decrypt-failed') on.trouble('That code does not match.'); });
  const ready = () => [main, ...extra.map(x => x?.lane)].filter(c => c?.readyState === 'open');
  return { say: post, get lanes() { return ready().length; },
    fast(b) { const all = ready(); for (let k = Math.min(COPIES, all.length); k--;) { const c = all[turn++ % all.length]; if (c.bufferedAmount < 1) c.send(b); } }, // old news is not worth queueing for
    close() { const m = peer && !away && words.send({ k: '~bye' }, { target: peer }).catch(() => {}); closed = true; Promise.race([m, new Promise(r => setTimeout(r, 200))]).then(() => { drop(); room.leave().catch(() => {}); }); } };
}

// The lobby where open rooms are listed (lobby.js): the same way of meeting, with everybody in it.
export async function enterLobby(on) {
  const { joinRoom } = await import('../vendor/trystero.js'), room = joinRoom({ appId: 'dusk-rally-lobby-1', identity: 'none' }, 'houston'), words = room.makeAction('rooms');
  words.onMessage((data, { peerId }) => on.message(data, peerId)); room.onPeerJoin(({ peerId }) => on.came(peerId)); room.onPeerLeave(({ peerId }) => on.went(peerId)); room.onError(() => {});
  return { say(m, to) { words.send(m, to ? { target: to } : undefined).catch(() => {}); }, close() { room.leave().catch(() => {}); } };
}
