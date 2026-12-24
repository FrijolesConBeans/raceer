// Two browsers, connected directly. Trystero finds the other one through public relays by the room's code (the introduction is encrypted with that code);
// after that everything goes straight from computer to computer. No server and no account of ours.
// connect(code, { up, down, message, packet, trouble }) -> { say(object), fast(buffer), close() }. say always arrives; fast may get lost, and never waits.
export async function connect(code, on) {
  const { joinRoom } = await import('../vendor/trystero.js'), room = joinRoom({ appId: 'dusk-rally-together-1', password: code, identity: 'none' }, code), words = room.makeAction('words'); let peer = null, lane = null, closed = false;
  words.onMessage((data, { peerId }) => { if (peerId === peer && data && typeof data === 'object') on.message(data); });
  room.onPeerJoin(({ peerId }) => {
    if (closed) return; if (peer) { words.send({ k: 'full' }, { target: peerId }).catch(() => {}); return; } peer = peerId; const pc = room.getPeers()[peerId]?.connection;
    // Car positions: a second channel that drops what is late. Both sides open it with the same number, so nothing has to be agreed first.
    try { lane = pc.createDataChannel('cars', { negotiated: true, id: 77, ordered: false, maxRetransmits: 0 }); lane.binaryType = 'arraybuffer'; lane.onmessage = e => { if (peer === peerId && e.data instanceof ArrayBuffer) on.packet(e.data); }; } catch (e) { console.warn('no fast lane', e); lane = null; }
    on.up();
  });
  room.onPeerLeave(({ peerId }) => { if (peerId !== peer) return; peer = lane = null; if (!closed) on.down(); });
  room.onError(e => { if (closed || peer) return; if (e.code === 'peer-connect-failed') on.trouble('Your friend is there, but the two networks would not connect. Phone hotspots and school or work Wi-Fi often block this. Try home Wi-Fi.'); else if (e.code === 'relay-failed') on.trouble('Could not reach the meeting point. Check the connection.'); else if (e.code === 'decrypt-failed') on.trouble('That code does not match.'); });
  return { say(m) { if (peer) words.send(m, { target: peer }).catch(() => {}); }, fast(b) { if (lane?.readyState === 'open' && lane.bufferedAmount < 4000) lane.send(b); }, close() { closed = true; peer = lane = null; room.leave().catch(() => {}); } };
}
