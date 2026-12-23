// Online play + leaderboard. Wraps the artifact `room` (live presence) and `db`
// (best times + ghosts). Everything degrades to null/no-op when unavailable.
// Dev: with ?devnet in the URL, a BroadcastChannel fake room lets two local tabs race.

const SEND_HZ = 15, DELAY = 0.12; // remote cars are drawn 120 ms in the past

function fakeRoom() {
  const bc = new BroadcastChannel('rally-dev'), me = Math.random().toString(36).slice(2, 10);
  let mine = {}, others = new Map(), subs = [];
  const peers = () => [{ peer: me, isMe: true, sameTab: true, presence: mine, updatedAt: Date.now() }, ...others.values()];
  const fire = () => subs.forEach(f => f({ peers: peers() }));
  bc.onmessage = e => { const { peer, presence, bye } = e.data; if (bye) others.delete(peer); else others.set(peer, { peer, isMe: false, presence, updatedAt: Date.now() }); fire(); };
  addEventListener('beforeunload', () => bc.postMessage({ peer: me, bye: 1 }));
  setInterval(() => bc.postMessage({ peer: me, presence: mine }), 1000);
  return {
    presence(p) { mine = { ...mine, ...p }; for (const k in p) if (p[k] === null) delete mine[k]; bc.postMessage({ peer: me, presence: mine }); return Promise.resolve(); },
    peers, onPeers(f) { subs.push(f); setTimeout(fire, 0); return () => {}; }, connected: () => true,
  };
}

async function use(name) {
  try { return window.claude?.use ? await Promise.race([window.claude.use(name), new Promise(r => setTimeout(() => r(null), 15000))]) : null; }
  catch { return null; }
}

export function createNet() {
  let course='rally';
  const dev = location.search.includes('devnet');
  let room = dev ? fakeRoom() : null, db = null, uid = null;
  const remotes = new Map(); // peer -> { name, car, state, buf: [{t, p}], progress, finish }
  let onChange = () => {}, lastGo = null, onGo = null, sendAcc = 0;

  const ready = (async () => {
    if (!room) room = await use('room');
    if (!dev) { db = await use('db'); const user = await use('user'); try { uid = user ? await user.id() : null; } catch { uid = null; } }
    if (room) room.onPeers(() => sync(), () => {});
  })();

  function sync() {
    const now = performance.now() / 1000, seen = new Set();
    for (const p of room.peers()) {
      if (p.isMe || p.kind === 'agent') continue;
      const pr=p.presence||{};
      if((pr.course||'rally')!==course)continue;
      seen.add(p.peer);
      let r = remotes.get(p.peer);
      if (!r) { r = { buf: [] }; remotes.set(p.peer, r); }
      r.name = String(pr.n || 'Driver').slice(0, 16); r.car = ['c5', 'm4', 'svj'].includes(pr.c) ? pr.c : 'gt';
      r.state = pr.st || 'lobby'; r.progress = +pr.s || 0; r.finish = pr.f ? +pr.f : null; r.stamp = +pr.ts || 0;
      if (Array.isArray(pr.p) && pr.p.length === 9 && pr.ts !== r.lastTs) { r.lastTs = pr.ts; r.buf.push({ t: now, p: pr.p.map(Number) }); if (r.buf.length > 30) r.buf.shift(); }
      // a fresh start signal from anyone in the lobby
      if (pr.go && pr.go !== lastGo && Date.now() - (+pr.goAt || 0) < 60000 && p.updatedAt > Date.now() - 4000) { lastGo = pr.go; onGo?.(pr.go); }
    }
    for (const k of remotes.keys()) if (!seen.has(k)) remotes.delete(k);
    onChange();
  }

  return {
    ready,
    setCourse(key){course=key; remotes.clear();room?.presence({course,go:null,p:null,st:'lobby'}).catch(()=>{});},
    get online() { return !!room; },
    get canSave() { return !!(db && uid); },
    remotes,
    onChange(f) { onChange = f; },
    onGo(f) { onGo = f; },
    // lobby state: 'lobby' | 'ready' | 'racing' | 'done'
    setState(st, extra = {}) { room?.presence({ st, ...extra }).catch(() => {}); },
    hello(name, car) { room?.presence({ course,n: name, c: car, st: 'lobby' }).catch(() => {}); },
    startRace() { const go = Math.random().toString(36).slice(2, 9); lastGo = go; room?.presence({ go, goAt: Date.now(), st: 'racing', f: null }).catch(() => {}); return go; },
    // call every frame while racing; throttled to SEND_HZ
    sendPose(dt, car, progress) {
      if (!room || (sendAcc += dt) < 1 / SEND_HZ) return; sendAcc = 0;
      const { pos: a, quat: q } = car, r = v => Math.round(v * 1000) / 1000;
      room.presence({ p: [r(a.x), r(a.y), r(a.z), r(q.x), r(q.y), r(q.z), r(q.w), r(car.steerAngle || 0), r(car.speedKmh || 0)], s: Math.round(progress), ts: Date.now() }).catch(() => {});
    },
    finish(time) { room?.presence({ st: 'done', f: Math.round(time * 1000) / 1000 }).catch(() => {}); },
    // interpolated pose of a remote car, or null
    sample(r) {
      const t = performance.now() / 1000 - DELAY, b = r.buf;
      if (!b.length) return null;
      let i = b.length - 1; while (i > 0 && b[i - 1].t > t) i--;
      const A = b[Math.max(0, i - 1)], B = b[i];
      const k = B.t === A.t ? 1 : Math.min(1, Math.max(0, (t - A.t) / (B.t - A.t)));
      const L = j => A.p[j] + (B.p[j] - A.p[j]) * k;
      let qx = L(3), qy = L(4), qz = L(5), qw = L(6); const m = Math.hypot(qx, qy, qz, qw) || 1;
      if (A.p[3] * B.p[3] + A.p[4] * B.p[4] + A.p[5] * B.p[5] + A.p[6] * B.p[6] < 0) { qx = B.p[3]; qy = B.p[4]; qz = B.p[5]; qw = B.p[6]; }
      return { pos: { x: L(0), y: L(1), z: L(2) }, quat: { x: qx / m, y: qy / m, z: qz / m, w: qw / m }, steer: L(7), speedKmh: L(8) };
    },

    // ---- leaderboard (db). times/<uid> = {name, wedge_t, boxy_t}; ghosts/<uid>/runs/<car> = {name, t, g}
    async leaderboard(car) {
      if (!db) return null;
      try {
        const snap = await db.collection('times').orderBy(car + '_t').limit(20).get();
        return snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(r => typeof r[car + '_t'] === 'number')
          .map(r => ({ id: r.id, name: String(r.name || 'Driver').slice(0, 16), time: r[car + '_t'], me: r.id === uid }));
      } catch { return null; }
    },
    async submit(name, car, time, ghostStr) {
      if (!db || !uid) return false;
      try {
        const ref = db.doc('times/' + uid), cur = (await ref.get()).data() || {};
        if (typeof cur[car + '_t'] === 'number' && cur[car + '_t'] <= time) return false;
        await ref.set({ ...cur, name, [car + '_t']: time });
        await db.doc(`ghosts/${uid}/runs/${car}`).set({ name, t: time, g: ghostStr });
        return true;
      } catch { return false; }
    },
    async topGhost(car) {
      const rows = await this.leaderboard(car);
      if (!rows?.length) return null;
      try { const d = (await db.doc(`ghosts/${rows[0].id}/runs/${car}`).get()).data(); return d?.g ? { name: rows[0].name, time: d.t, g: d.g } : null; }
      catch { return null; }
    },
  };
}
