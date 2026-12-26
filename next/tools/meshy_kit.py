"""What the converters for Gus's Meshy cars share (c5-widebody.py, z-widebody.py, meshy-cars.py): reading, cutting a skin along its painted colours, turning wheels, writing.
Setup: pip install numpy scipy opencv-python-headless"""
import json, struct
import cv2, numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

def spots(uv, S, grow):
    """Every spot of the texture a triangle covers, and a little around it: its place, and its shares of the three corners."""
    q = uv * S - .5; lo, hi = np.maximum(np.floor(q.min(0)).astype(int) - 2, 0), np.minimum(np.ceil(q.max(0)).astype(int) + 3, S); (ax, ay), (bx, by) = q[1] - q[0], q[2] - q[0]; det = ax * by - ay * bx
    if abs(det) < 1e-9 or (hi <= lo).any(): return None
    x, y = np.meshgrid(np.arange(lo[0], hi[0]) - q[0, 0], np.arange(lo[1], hi[1]) - q[0, 1]); b, c = (x * by - y * bx) / det, (ax * y - ay * x) / det
    pad = grow * max(abs(ax) + abs(ay), abs(bx) + abs(by), 1) / abs(det); ok = (b >= -pad) & (c >= -pad) & (b + c <= 1 + pad); inside = ((b >= -.001) & (c >= -.001) & (b + c <= 1.001))[ok]; yy, xx = np.nonzero(ok)
    return yy + lo[1], xx + lo[0], b[ok], c[ok], inside, (ax, ay, bx, by, det)

def shade(path, fine, base, some, name):
    """The light copy's paint gets smooth corners, and a picture of what is left to the real surface at every spot (panel gaps, creases).
    The picture holds square roots, so the small differences of flat paint are finest. models.js adds it back."""
    S = fine.shape[0]; raw = path.read_bytes(); n = struct.unpack('<I', raw[12:16])[0]; g, body = json.loads(raw[20:20 + n]), raw[28 + n:]
    chunks = [body[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']] for v in g['bufferViews']]
    def read(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]; t = np.dtype({5126: '<f4', 5125: '<u4', 5123: '<u2'}[a['componentType']]); step = v.get('byteStride', t.itemsize * n); d = chunks[a['bufferView']][a.get('byteOffset', 0):]
        return np.ndarray((a['count'], n), t, d, 0, (step, t.itemsize)).copy()
    m = next(i for i, m in enumerate(g['materials']) if m['name'] == name); prim = next(p for x in g['meshes'] for p in x['primitives'] if p['material'] == m)
    P, uv, F = read(prim['attributes']['POSITION']), read(prim['attributes']['TEXCOORD_0']), read(prim['indices']).reshape(-1, 3).astype(int); U = uv[F].astype(float)
    e = np.clip(((U * .7 + U.mean(1, keepdims=True) * .3) * S).astype(int), 0, S - 1); N = base[e[..., 1], e[..., 0]].reshape(-1, 3).astype(float)
    place = np.unique(np.round(P * 2e4).astype(int), axis=0, return_inverse=True)[1].ravel()[F].ravel(); area = np.repeat(np.linalg.norm(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]), axis=1), 3) + 1e-7
    sums = np.stack([np.bincount(place, N[:, k] * area) for k in range(3)], 1)[place]; sums /= np.maximum(np.linalg.norm(sums, axis=1), 1e-12)[:, None]; N = np.where(((sums * N).sum(1) > .95)[:, None], sums, N)
    rows, idx = np.unique(np.c_[P[F].reshape(-1, 3), N, U.reshape(-1, 2)].astype(np.float32), axis=0, return_inverse=True); corner = N.reshape(-1, 3, 3)
    rest, have = np.zeros((S, S, 3), np.float32), np.zeros((S, S), np.uint8)
    for t in range(len(F)):
        h = spots(U[t], S, 1.2)
        if h is None: continue
        yi, xi, b, c, inside, _ = h; free = (inside | (have[yi, xi] == 0)) & some[yi, xi]; yi, xi, b, c, inside = yi[free], xi[free], b[free, None], c[free, None], inside[free]
        n = corner[t, 0] * (1 - b - c) + corner[t, 1] * b + corner[t, 2] * c; n /= np.linalg.norm(n, axis=1)[:, None] + 1e-9; have[yi, xi] = np.maximum(have[yi, xi], 1 + inside)
        f = fine[yi, xi]; rest[yi, xi] = f / np.maximum((f * n).sum(1), .35)[:, None] - n  # so that n + rest points exactly along f
    seen = (have > 0).astype(np.float32); e = np.sign(rest) * np.sqrt(np.minimum(np.abs(rest) / 2, 1)); w = cv2.GaussianBlur(seen, (0, 0), 2); e = np.where(have[..., None] > 0, e, cv2.GaussianBlur(e, (0, 0), 2) / np.maximum(w, .02)[..., None])
    img = cv2.imencode('.jpg', np.uint8(np.clip(np.round(e * 127 + 128), 1, 255))[:, :, ::-1], [cv2.IMWRITE_JPEG_QUALITY, 90, cv2.IMWRITE_JPEG_SAMPLING_FACTOR, 0x111111])[1].tobytes()
    def add(data, **a):
        g['bufferViews'].append({}); chunks.append(data)
        if a: g['accessors'].append(dict(bufferView=len(chunks) - 1, **a)); return len(g['accessors']) - 1
        return len(chunks) - 1
    v = lambda a, kind, **k: add(a.tobytes(), componentType=5126, count=len(a), type=kind, **k)
    prim['attributes'] = dict(POSITION=v(rows[:, :3].copy(), 'VEC3', min=rows[:, :3].min(0).tolist(), max=rows[:, :3].max(0).tolist()), NORMAL=v(rows[:, 3:6].copy(), 'VEC3'), TEXCOORD_0=v(rows[:, 6:].copy(), 'VEC2'))
    small = len(rows) < 65536; prim['indices'] = add(idx.ravel().astype(np.uint16 if small else np.uint32).tobytes(), componentType=5123 if small else 5125, count=len(idx), type='SCALAR')
    pic = g['images'][g['textures'][g['materials'][m]['normalTexture']['index']]['source']]; pic.clear(); pic.update(bufferView=add(img), mimeType='image/jpeg')
    # pack again without what is no longer used
    used = sorted({i for x in g['meshes'] for p in x['primitives'] for i in [*p['attributes'].values(), p['indices']]}); g2 = {a: k for k, a in enumerate(used)}; g['accessors'] = [g['accessors'][i] for i in used]
    for x in g['meshes']:
        for p in x['primitives']: p['attributes'] = {k: g2[i] for k, i in p['attributes'].items()}; p['indices'] = g2[p['indices']]
    live = sorted({a['bufferView'] for a in g['accessors']} | {i['bufferView'] for i in g['images']}); to = {a: k for k, a in enumerate(live)}; out, views = bytearray(), []
    for i in live: out.extend(b'\0' * (-len(out) % 4)); views.append({**{k: q for k, q in g['bufferViews'][i].items() if k in ('byteStride', 'target')}, 'buffer': 0, 'byteOffset': len(out), 'byteLength': len(chunks[i])}); out.extend(chunks[i])
    for a in [*g['accessors'], *g['images']]: a['bufferView'] = to[a['bufferView']]
    out.extend(b'\0' * (-len(out) % 4)); g['bufferViews'] = views; g['buffers'] = [dict(byteLength=len(out))]; doc = json.dumps(g, separators=(',', ':')).encode(); doc += b' ' * (-len(doc) % 4)
    path.write_bytes(struct.pack('<III', 0x46546C67, 2, 28 + len(doc) + len(out)) + struct.pack('<II', len(doc), 0x4E4F534A) + doc + struct.pack('<II', len(out), 0x4E4942) + bytes(out)); print('paint', len(F), 'triangles, detail', len(img) // 1024, 'KB, file', path.stat().st_size // 1024, 'KB')
class Skin:
    """A whole Meshy car: one sealed skin with painted textures. P in metres (x to the left, y up from the ground, z forwards), F its triangles, UV per corner."""
    def __init__(self, path, size):
        raw = path.read_bytes(); n = struct.unpack('<I', raw[12:16])[0]; gltf, blob = json.loads(raw[20:20 + n]), raw[28 + n:]
        def view(i, more=0):
            v = gltf['bufferViews'][i]; return blob[v.get('byteOffset', 0) + more:v.get('byteOffset', 0) + v['byteLength']]
        def accessor(i):
            a, n = gltf['accessors'][i], {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[gltf['accessors'][i]['type']]
            return np.frombuffer(view(a['bufferView'], a.get('byteOffset', 0)), {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a['componentType']], a['count'] * n).reshape(-1, n)
        prim = gltf['meshes'][0]['primitives'][0]
        self.file, self.file_n, F = accessor(prim['attributes']['POSITION']), accessor(prim['attributes']['NORMAL']), accessor(prim['indices']).reshape(-1, 3).astype(int)
        self.file_uv, self.file_F = accessor(prim['attributes']['TEXCOORD_0']).astype(float), F
        self.UV = self.file_uv[F]     # per corner: the texture has seams
        place = np.unique(np.round(self.file * 2e4).astype(int), axis=0, return_index=True, return_inverse=True)
        P, self.F = self.file[place[1]].astype(float) * size, place[2].ravel()[F]
        self.P = np.c_[P[:, 2], P[:, 1] - P[:, 1].min(), -P[:, 0]]
        mat = gltf['materials'][0]; image = lambda i: view(gltf['images'][gltf['textures'][i['index']]['source']]['bufferView'])
        self.picture = [image(mat['pbrMetallicRoughness'][k]) for k in ('baseColorTexture', 'metallicRoughnessTexture')]; self.bumps = image(mat['normalTexture'])
        self.paint = cv2.GaussianBlur(cv2.imdecode(np.frombuffer(self.picture[0], np.uint8), 1)[:, :, ::-1].astype(np.float32), (0, 0), 1)
    def surface(self):
        """The file's bumps lean on its own corners, which a lighter copy no longer has. So: the whole normal of every spot of the texture, in the car's space."""
        file, file_n, file_uv, file_F = self.file, self.file_n, self.file_uv, self.file_F
        im = cv2.imdecode(np.frombuffer(self.bumps, np.uint8), 1)[:, :, ::-1].astype(np.float32) / 127.5 - 1
        S = im.shape[0]; out = np.zeros((S, S, 3), np.float32); have = np.zeros((S, S), np.uint8); turn = lambda a: np.c_[a[:, 2], a[:, 1], -a[:, 0]]
        pos, nor = turn(file).astype(float), turn(file_n).astype(float)
        for t in file_F:
            h = spots(file_uv[t], S, .8); p = pos[t]
            if h is None: continue
            yi, xi, b, c, inside, (ax, ay, bx, by, det) = h; free = inside | (have[yi, xi] == 0); yi, xi, b, c, inside = yi[free], xi[free], b[free], c[free], inside[free]
            bb, cc = b[:, None], c[:, None]; n = nor[t[0]] * (1 - bb - cc) + nor[t[1]] * bb + nor[t[2]] * cc; n /= np.linalg.norm(n, axis=1)[:, None] + 1e-9
            e1, e2 = p[1] - p[0], p[2] - p[0]; du, dv = (e1 * by - e2 * ay) / det, (e2 * ax - e1 * bx) / det; sq = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
            T = sq(du - n * (n @ du)[:, None]); B = sq(-dv - n * (n @ -dv)[:, None]); m = im[yi, xi]
            out[yi, xi] = sq(T * m[:, :1] + B * m[:, 1:2] + n * m[:, 2:]); have[yi, xi] = np.maximum(have[yi, xi], 1 + inside)
        seen = (have > 0).astype(np.float32); some = seen > 0
        def soft(a, by):
            a = cv2.GaussianBlur(a * seen[..., None], (0, 0), by) / np.maximum(cv2.GaussianBlur(seen, (0, 0), by), 1e-4)[..., None]; return a / np.maximum(np.linalg.norm(a, axis=2), 1e-6)[..., None]
        return soft(out, .8), soft(out, 2), some
# ---- Small tools
def mids(P, F): return P[F].mean(1)
def normals(P, F):
    n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    return n / np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]
def areas(P, F): return np.linalg.norm(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]), axis=1) / 2
def use(picture):
    """The picture whose colours say where to cut."""
    global _paint; _paint = picture
def look(uv):
    q = np.clip((uv * _paint.shape[0]).astype(int), 0, _paint.shape[0] - 1)
    return _paint[q[..., 1], q[..., 0]]
def field(of, P, F, UV, rounds=2):
    """A number for every corner of the skin, from the colour beside it, a little smoothed."""
    v = of(look(UV * .9 + UV.mean(1, keepdims=True) * .1)).ravel()
    n = np.maximum(np.bincount(F.ravel(), minlength=len(P)), 1)
    f = np.bincount(F.ravel(), v, len(P)) / n
    a, b = np.r_[F[:, 0], F[:, 1], F[:, 2]], np.r_[F[:, 1], F[:, 2], F[:, 0]]
    k = np.maximum(np.bincount(a, minlength=len(P)), 1)
    for _ in range(rounds): f = (f + np.bincount(a, f[b], len(P)) / k) / 2
    return f
def split(P, F, UV, mark):
    """Halve the marked edges; neighbours always agree. mark(a, b) -> bool per edge."""
    e = np.sort(np.stack([F, np.roll(F, -1, 1)], 2), 2)
    edges, back = np.unique(e.reshape(-1, 2), axis=0, return_inverse=True)
    hit = mark(edges[:, 0], edges[:, 1])
    new = np.full(len(edges), -1); new[hit] = len(P) + np.arange(hit.sum())
    P = np.r_[P, P[edges[hit]].mean(1)]
    M, half = new[back.reshape(-1, 3)], (UV + np.roll(UV, -1, 1)) / 2
    outF, outU = [], []
    pattern = (M >= 0) @ [1, 2, 4]
    plans = {0: ['abc'], 1: ['axc', 'xbc'], 2: ['aby', 'ayc'], 4: ['abz', 'zbc'], 3: ['xby', 'axy', 'ayc'], 6: ['zyc', 'abz', 'zby'], 5: ['axz', 'xbc', 'xcz'], 7: ['axz', 'xby', 'zyc', 'xyz']}
    for k, plan in plans.items():
        t = pattern == k
        if not t.any(): continue
        ids, uvs = np.c_[F[t], M[t]], np.concatenate([UV[t], half[t]], 1)
        for tri in plan:
            q = ['abcxyz'.index(c) for c in tri]
            outF.append(ids[:, q]); outU.append(uvs[:, q])
    return P, np.concatenate(outF), np.concatenate(outU)
def carve(P, F, UV, of, level, where=lambda p: np.ones(len(p), bool), fine=.007, more=lambda f, P: f):
    """Cut the skin along of(colour) = level. Returns the skin and, per triangle, whether it is above."""
    for _ in range(6):
        f = more(field(of, P, F, UV, 0), P)
        def mark(a, b):
            m = (f[a] > level) != (f[b] > level)
            near = np.zeros(len(P), bool); near[a[m]] = near[b[m]] = True
            return (near[a] | near[b]) & (np.linalg.norm(P[a] - P[b], axis=1) > fine) & where((P[a] + P[b]) / 2)
        n = len(P); P, F, UV = split(P, F, UV, mark)
        if len(P) == n: break
    f = more(field(of, P, F, UV), P) - level
    ok = where(P); f[~ok] = -np.abs(f[~ok]) - 1e-6
    # corners almost on the line go onto it, so no slivers are left
    cross = lambda a, b: f[a] / (f[a] - f[b])
    a, b = np.r_[F[:, 0], F[:, 1], F[:, 2]], np.r_[F[:, 1], F[:, 2], F[:, 0]]
    m = (f[a] > 0) != (f[b] > 0); t = cross(a[m], b[m]); s = t < .2
    f[a[m][s]] = 0
    side = np.sign(f)
    tri = side[F]; up, down = (tri > 0).any(1), (tri < 0).any(1); whole = ~(up & down)
    keepF, keepU, flag = [F[whole]], [UV[whole]], [up[whole]]
    made, newP = {}, []
    for t in np.flatnonzero(~whole):
        ring = []
        for k in range(3):
            i, j = F[t, k], F[t, (k + 1) % 3]
            ring.append((i, UV[t, k], side[i]))
            if side[i] * side[j] < 0:
                key = (min(i, j), max(i, j))
                if key not in made: made[key] = len(P) + len(newP); newP.append(P[key[0]] + (P[key[1]] - P[key[0]]) * cross(*key))
                ring.append((made[key], UV[t, k] + (UV[t, (k + 1) % 3] - UV[t, k]) * cross(i, j), 0))
        for want in (1, -1):
            q = [r for r in ring if r[2] * want >= 0]
            for k in range(1, len(q) - 1):
                keepF.append(np.array([[q[0][0], q[k][0], q[k + 1][0]]])); keepU.append(np.array([[q[0][1], q[k][1], q[k + 1][1]]])); flag.append(np.array([want > 0]))
    if newP: P = np.r_[P, newP]
    return P, np.concatenate(keepF), np.concatenate(keepU), np.concatenate(flag)
def islands(n, F):
    a, b = np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]]
    return connected_components(coo_matrix((np.ones(len(a)), (a, b)), shape=(n, n)), directed=False)[1][F[:, 0]]
def tidy(P, F, flag, least):
    """Specks of one colour in the other are noise."""
    for want in (True, False):
        t = np.flatnonzero(flag == want)
        if not len(t): continue
        k = islands(len(P), F[t]); size = np.bincount(k, areas(P, F[t]))
        flag[t[size[k] < least]] = not want
    return flag
# ---- Wheels
def turned(ring, n=72):
    """Spin [x, r] points round the axle. The first side faces out."""
    a = np.arange(n) / n * 2 * np.pi; p = np.concatenate([np.c_[np.full(n, x), np.cos(a) * r, np.sin(a) * r] for x, r in ring]); f = []
    for i in range(len(ring) - 1):
        j = np.arange(n); k = (j + 1) % n; A, B, C, D = i * n + j, i * n + k, i * n + n + k, i * n + n + j
        f += [np.c_[A, B, C], np.c_[A, C, D]]
    return p, np.concatenate(f)
def block(a0, a1, r0, r1, x0, x1, n=10):
    a = np.linspace(a0, a1, n + 1); ring = [np.array([[x1, np.cos(t) * r0, np.sin(t) * r0], [x1, np.cos(t) * r1, np.sin(t) * r1], [x0, np.cos(t) * r1, np.sin(t) * r1], [x0, np.cos(t) * r0, np.sin(t) * r0]]) for t in a]
    p = np.concatenate(ring); f = []
    for i in range(n):
        for k in range(4): A, B = i * 4 + k, i * 4 + (k + 1) % 4; f += [[A, B, B + 4], [A, B + 4, A + 4]]
    e = n * 4; f += [[0, 2, 1], [0, 3, 2], [e, e + 1, e + 2], [e, e + 2, e + 3]]
    return p, np.array(f)
def spoke(a, n, r0, r1, w0, w1, x0, x1, deep):
    """One spoke at angle a: from r0 to r1, w wide, its face from x0 to x1."""
    p = []; steps = 7
    for i in range(steps):
        t = i / (steps - 1); r, w, fx = r0 + (r1 - r0) * t, w0 + (w1 - w0) * t, x0 + (x1 - x0) * t ** 1.6
        for u, back in ((-1, 1), (-.72, 0), (.72, 0), (1, 1)): p.append([fx - back * .012, r * np.cos(a) - u * w / 2 * np.sin(a), r * np.sin(a) + u * w / 2 * np.cos(a)])
        for u in (1, -1): p.append([fx - deep, r * np.cos(a) - u * w / 2 * np.sin(a), r * np.sin(a) + u * w / 2 * np.cos(a)])
    f = [[i * 6 + j, i * 6 + (j + 1) % 6, i * 6 + 6 + (j + 1) % 6] for i in range(steps - 1) for j in range(6)] + [[i * 6 + j, i * 6 + 6 + (j + 1) % 6, i * 6 + 6 + j] for i in range(steps - 1) for j in range(6)]
    return np.array(p), np.array(f)[:, ::-1]
def write(to, parts, materials, pictures):
    """parts: {node or (node, place): [(material, points, triangles, texture places or None)]}. The first material is the paint."""
    buf, views, accs = bytearray(), [], []
    def push(data):
        buf.extend(b'\0' * (-len(buf) % 4)); views.append(dict(buffer=0, byteOffset=len(buf), byteLength=len(data))); buf.extend(data); return len(views) - 1
    def number(a, kind, code, span=False):
        accs.append(dict(bufferView=push(a.tobytes()), componentType=code, count=len(a), type=kind, **(dict(min=a.min(0).tolist(), max=a.max(0).tolist()) if span else {}))); return len(accs) - 1
    nodes, meshes, order, total = [], [], list(materials), 0
    for node, prims in parts.items():
        node, at = node if isinstance(node, tuple) else (node, (0, 0, 0)); out = []
        for mat, p, f, uv in prims:
            total += len(f); fn = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]); vn = np.stack([np.bincount(f.ravel(), np.repeat(fn[:, k], 3), len(p)) for k in range(3)], 1)[f].reshape(-1, 3)
            vn /= np.maximum(np.linalg.norm(vn, axis=1), 1e-12)[:, None]
            rows = np.c_[p[f].reshape(-1, 3), vn, (uv.reshape(-1, 2) if uv is not None else np.zeros((f.size, 0)))].astype(np.float32); rows, idx = np.unique(rows, axis=0, return_inverse=True)
            at_ = dict(POSITION=number(rows[:, :3].copy(), 'VEC3', 5126, True), NORMAL=number(rows[:, 3:6].copy(), 'VEC3', 5126))
            if uv is not None: at_['TEXCOORD_0'] = number(rows[:, 6:].copy(), 'VEC2', 5126)
            out.append(dict(attributes=at_, indices=number(idx.ravel().astype(np.uint32), 'SCALAR', 5125), material=order.index(mat)))
        meshes.append(dict(name=node, primitives=out)); nodes.append(dict(name=node, mesh=len(meshes) - 1, translation=[float(x) for x in at]))
    def small(data):
        im = cv2.resize(cv2.imdecode(np.frombuffer(data, np.uint8), 1), (1024, 1024), interpolation=cv2.INTER_AREA); return cv2.imencode('.jpg', im, [cv2.IMWRITE_JPEG_QUALITY, 90])[1].tobytes()
    images = [dict(bufferView=push(small(d)), mimeType='image/jpeg') for d in pictures]
    images.append(dict(bufferView=push(cv2.imencode('.jpg', np.full((8, 8, 3), 128, np.uint8))[1].tobytes()), mimeType='image/jpeg'))
    stuff = [dict(name=k, pbrMetallicRoughness=dict(baseColorFactor=[*v[0], 1], roughnessFactor=v[1], metallicFactor=v[2]) if v else dict(baseColorTexture=dict(index=0), metallicRoughnessTexture=dict(index=1))) for k, v in materials.items()]
    stuff[0]['normalTexture'] = dict(index=2)  # filled in by shade()
    buf.extend(b'\0' * (-len(buf) % 4))
    doc = json.dumps(dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, materials=stuff, accessors=accs, bufferViews=views, images=images, textures=[dict(source=i) for i in range(3)], buffers=[dict(byteLength=len(buf))])).encode()
    doc += b' ' * (-len(doc) % 4)
    to.write_bytes(struct.pack('<III', 0x46546C67, 2, 28 + len(doc) + len(buf)) + struct.pack('<II', len(doc), 0x4E4F534A) + doc + struct.pack('<II', len(buf), 0x4E4942) + bytes(buf))
    for node, prims in parts.items(): print(node if isinstance(node, str) else node[0], {m: len(f) for m, _, f, _ in prims})
    print(total, 'triangles', to.stat().st_size // 1024, 'KB')
