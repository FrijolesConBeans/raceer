"""Turns Gus's Meshy C5 (one sealed skin with painted textures) into the parts the game wants.
    python3 next/tools/c5-widebody.py Raceer-C5-widebody_1.glb     writes models/c5.glb
    node next/tools/lite-models.mjs drive c5 && node next/tools/lite-models.mjs lite c5
    python3 next/tools/c5-widebody.py Raceer-C5-widebody_1.glb shade     puts the paint's fine detail on models/drive/c5.glb
    node next/tools/pack.mjs models/c5.glb models/drive/c5.glb models/lite/c5.glb
Setup: pip install numpy scipy opencv-python-headless
The skin is cut where the painted colours change: triangles near an edge are split small and then cut along it, so edges are smooth.
One rear wheel is straightened and used at all four corners, with a tyre, barrel and brakes turned new."""
import json, struct, sys
from pathlib import Path
import cv2, numpy as np
from scipy.optimize import least_squares
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

SIZE = 2.4       # the file is 1.9 long, the car 4.57 m
LIFT = .06       # the body sat on the ground; this is room to drive
TYRE = .33       # wheel radius
HUBS = {'FL': (.835, TYRE, 1.29), 'FR': (-.835, TYRE, 1.29), 'RL': (.895, TYRE, -1.378), 'RR': (-.895, TYRE, -1.378)}
OLD = {'FL': (.979, .305, 1.29, .0327), 'FR': (-.979, .305, 1.29, .0327), 'RL': (1.052, .3155, -1.378, .0578), 'RR': (-1.052, .3155, -1.378, .0578)}  # wheels in the file: middle of the lip, camber

# ---- Read
raw = Path(sys.argv[1]).read_bytes()
size = struct.unpack('<I', raw[12:16])[0]
gltf, blob = json.loads(raw[20:20 + size]), raw[28 + size:]
def view(i, more=0):
    v = gltf['bufferViews'][i]
    return blob[v.get('byteOffset', 0) + more:v.get('byteOffset', 0) + v['byteLength']]
def accessor(i):
    a, n = gltf['accessors'][i], {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[gltf['accessors'][i]['type']]
    return np.frombuffer(view(a['bufferView'], a.get('byteOffset', 0)), {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a['componentType']], a['count'] * n).reshape(-1, n)
prim = gltf['meshes'][0]['primitives'][0]
file, file_n, F = accessor(prim['attributes']['POSITION']), accessor(prim['attributes']['NORMAL']), accessor(prim['indices']).reshape(-1, 3).astype(int)
file_uv, file_F = accessor(prim['attributes']['TEXCOORD_0']).astype(float), F
UV = file_uv[F]     # per corner: the texture has seams
place = np.unique(np.round(file * 2e4).astype(int), axis=0, return_index=True, return_inverse=True)
P, F = file[place[1]].astype(float) * SIZE, place[2].ravel()[F]
P = np.c_[P[:, 2], P[:, 1] - P[:, 1].min(), -P[:, 0]]                  # x to the left, y up, z forwards
mat = gltf['materials'][0]['pbrMetallicRoughness']
picture = [view(gltf['images'][gltf['textures'][mat[k]['index']]['source']]['bufferView']) for k in ('baseColorTexture', 'metallicRoughnessTexture')]
paint = cv2.imdecode(np.frombuffer(picture[0], np.uint8), 1)[:, :, ::-1].astype(np.float32)
paint = cv2.GaussianBlur(paint, (0, 0), 1)

def surface():
    """The file's bumps lean on its own corners, which a lighter copy no longer has. So: the whole normal of every spot of the texture, in the car's space."""
    im = cv2.imdecode(np.frombuffer(view(gltf['images'][gltf['textures'][gltf['materials'][0]['normalTexture']['index']]['source']]['bufferView']), np.uint8), 1)[:, :, ::-1].astype(np.float32) / 127.5 - 1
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
def spots(uv, S, grow):
    """Every spot of the texture a triangle covers, and a little around it: its place, and its shares of the three corners."""
    q = uv * S - .5; lo, hi = np.maximum(np.floor(q.min(0)).astype(int) - 2, 0), np.minimum(np.ceil(q.max(0)).astype(int) + 3, S); (ax, ay), (bx, by) = q[1] - q[0], q[2] - q[0]; det = ax * by - ay * bx
    if abs(det) < 1e-9 or (hi <= lo).any(): return None
    x, y = np.meshgrid(np.arange(lo[0], hi[0]) - q[0, 0], np.arange(lo[1], hi[1]) - q[0, 1]); b, c = (x * by - y * bx) / det, (ax * y - ay * x) / det
    pad = grow * max(abs(ax) + abs(ay), abs(bx) + abs(by), 1) / abs(det); ok = (b >= -pad) & (c >= -pad) & (b + c <= 1 + pad); inside = ((b >= -.001) & (c >= -.001) & (b + c <= 1.001))[ok]; yy, xx = np.nonzero(ok)
    return yy + lo[1], xx + lo[0], b[ok], c[ok], inside, (ax, ay, bx, by, det)

def shade(path):
    """The light copy's paint gets smooth corners, and a picture of what is left to the real surface at every spot (panel gaps, creases).
    The picture holds square roots, so the small differences of flat paint are finest. models.js adds it back."""
    fine, base, some = surface(); S = fine.shape[0]; raw = path.read_bytes(); n = struct.unpack('<I', raw[12:16])[0]; g, body = json.loads(raw[20:20 + n]), raw[28 + n:]
    chunks = [body[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']] for v in g['bufferViews']]
    def read(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]; t = np.dtype({5126: '<f4', 5125: '<u4', 5123: '<u2'}[a['componentType']]); step = v.get('byteStride', t.itemsize * n); d = chunks[a['bufferView']][a.get('byteOffset', 0):]
        return np.ndarray((a['count'], n), t, d, 0, (step, t.itemsize)).copy()
    m = next(i for i, m in enumerate(g['materials']) if m['name'].startswith('Candy apple')); prim = next(p for x in g['meshes'] for p in x['primitives'] if p['material'] == m)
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
if 'shade' in sys.argv: shade(Path(sys.argv[3]) if len(sys.argv) > 3 else Path(__file__).parents[2] / 'models/drive/c5.glb'); sys.exit()

# ---- Small tools
def mids(P, F): return P[F].mean(1)
def normals(P, F):
    n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    return n / np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]
def areas(P, F): return np.linalg.norm(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]), axis=1) / 2
def look(uv):
    q = np.clip((uv * paint.shape[0]).astype(int), 0, paint.shape[0] - 1)
    return paint[q[..., 1], q[..., 0]]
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
def to_wheel(p, name):
    """Into the frame of a wheel: x along its axle, out is plus."""
    x, y, z, camber = OLD[name]; s = np.sign(x)
    q = (p - [x, y, z]) * [s, 1, 1]; axle = np.array([1, camber, 0]) / np.hypot(1, camber)
    return np.c_[q @ axle, q @ [-axle[1], axle[0], 0], q[:, 2]]

def facing(q, F, name): return normals(q, F) * np.sign(OLD[name][0])  # a mirrored wheel is inside out
def middle(name):
    """Where a tyre really turns, and how it leans: a cylinder through its tread."""
    q = to_wheel(P, name); m, n = mids(q, F), facing(q, F, name); mr = np.hypot(m[:, 1], m[:, 2])
    t = (m[:, 0] > -.24) & (m[:, 0] < -.08) & (mr > .275) & (mr < .345) & ((n[:, 1] * m[:, 1] + n[:, 2] * m[:, 2]) / np.maximum(mr, 1e-6) > .85); w = np.sqrt(areas(q, F[t])); m = m[t]
    off = lambda v: (np.hypot(m[:, 1] - v[0] - v[3] * m[:, 0], m[:, 2] - v[1] - v[4] * m[:, 0]) - v[2])
    v = least_squares(lambda v: off(v) * w / w.max(), [0, 0, .31, 0, 0], loss='soft_l1', f_scale=.002).x; return v
ROUND = {}
for name in OLD:
    dy, dz, R, lean, toe = middle(name); x, y, z, camber = OLD[name]; OLD[name] = (x, y + dy, z + dz, camber - lean); ROUND[name] = R  # the axle runs outwards and down
    print(name, 'tyre', round(R, 4), 'at', np.round([y + dy, z + dz], 4), 'leans', round(np.degrees(camber - lean), 1), 'toe', round(np.degrees(toe), 1))
# ---- Wheels out
rim = None; keep = np.ones(len(F), bool)
for name in OLD:
    q = to_wheel(P, name); r = np.hypot(q[:, 1], q[:, 2]); deep = -.40 if name[0] == 'R' else -.36
    m = mids(q, F); mr = np.hypot(m[:, 1], m[:, 2]); n = facing(q, F, name)
    radial = (n[:, 1] * m[:, 1] + n[:, 2] * m[:, 2]) / np.maximum(mr, 1e-6)
    edge = ROUND[name] + .005
    side = np.interp(ROUND[name] - mr, [-.01, .007, .017, .027, .047, .067], [-.05, -.045, -.03, -.008, .012, .022]) + .012; side[mr < ROUND[name] - .045] = .04  # how far out the tyre comes: beyond that it is fender
    gone = (r[F].max(1) < edge) & (m[:, 0] > deep) & (m[:, 0] < side) & ~((mr > edge - .03) & (radial < -.2))
    if name == 'RL':
        t = gone & (r[F].max(1) < .2435) & (m[:, 0] > -.126)
        rim = (q[F[t]] * (TYRE / ROUND['RL']), None)
    keep &= ~gone
F, UV = F[keep], UV[keep]

# ---- Colours
QUARTER = np.float32([(-1.5, .86), (-1.45, 1.0), (-1.0, 1.06), (-.985, 1.047), (-.935, .99), (-.905, .89), (-.885, .777), (-1.185, .807), (-1.42, .845)])  # side window behind the door, z and y. On the right the picture is too dark to find it
def add_window(f, P):
    near = np.flatnonzero((P[:, 0] < -.35) & (np.abs(P[:, 2] + 1.2) < .4) & (P[:, 1] > .7))
    d = np.array([cv2.pointPolygonTest(QUARTER, (float(P[i, 2]), float(P[i, 1])), True) for i in near]); f[near] = np.maximum(f[near], 45 + np.clip(d * 3000, -40, 40)); return f
bright = lambda c: np.minimum(c.mean(-1), 100)
red = lambda c: np.clip(c[..., 0] - c[..., 1], 0, 160)
P, F, UV, light = carve(P, F, UV, bright, 45, lambda p: ~((p[:, 1] < .5) & (np.abs(p[:, 0]) > .6) & (np.minimum(np.abs(p[:, 2] - 1.29), np.abs(p[:, 2] + 1.378)) < .36))
    & ~((np.abs(p[:, 0]) > .7) & (np.abs(p[:, 2] + 1.06) < .16) & (np.abs(p[:, 1] - .66) < .105)), more=add_window)  # not in the arches, nor the fuel door
light = tidy(P, F, light, .0009)
tail = lambda p: (p[:, 2] < -1.95) & (p[:, 1] > .62)
# the lamps: red inside the light parts at the back
P2, F2, UV2, ruby = carve(P, F[light], UV[light], red, 50, tail, .006)
ruby = tidy(P2, F2, ruby, .0006)
P2 = P2.copy()
parts = {}
def add(node, name, P, F, UV=None):
    if len(F): parts.setdefault(node, []).append((name, P, F, UV))
m = mids(P2, F2); ax = np.abs(m[:, 0]); c = look(UV2.mean(1)); lum = c.mean(-1)
glass = ~ruby & (m[:, 1] > .68) & (m[:, 2] < .85) & (m[:, 2] > -1.75) & (ax < .86)
popup = ~ruby & (m[:, 2] > 1.35) & (m[:, 1] > .5) & (ax > .45)
marker = (m[:, 2] < -1.6) & (m[:, 1] > .45) & (m[:, 1] < .6) & (ax > .85)
pipe = ~ruby & (m[:, 2] < -1.8) & (m[:, 1] < .24) & (ax < .24) & (lum > 60)
trim = ~(ruby | glass | popup | marker | pipe)
m1, n1 = mids(P, F), normals(P, F); a1 = np.abs(m1[:, 0])
# dark places: the floor and inside the wheel arches
floor = (m1[:, 1] < .13) & (n1[:, 1] < -.6) & (m1[:, 2] < 2.0) | (m1[:, 1] < .17) & (n1[:, 1] < -.9)
def arches(P, F):
    m, n = mids(P, F), normals(P, F); out = np.zeros(len(F), bool)
    for name in OLD:
        q = to_wheel(P, name); w = mids(q, F); wn = facing(q, F, name); wr = np.hypot(w[:, 1], w[:, 2]); inward = (wn[:, 1] * w[:, 1] + wn[:, 2] * w[:, 2]) / np.maximum(wr, 1e-6)
        out |= (wr < .47) & (w[:, 0] > -.65) & (w[:, 0] < .06) & ((inward < -.45) | (w[:, 0] < -.30) & (wr < .40) & (inward < .3) & (m[:, 1] < .5)) & (m[:, 1] < .56) & (np.abs(m[:, 2] - OLD[name][2]) < .40) & ((m[:, 1] < .5) | (m[:, 2] < 1.40)) & (m[:, 0] * OLD[name][0] > 0)
        out |= (wr < ROUND[name] + .03) & (w[:, 0] > -.65) & (w[:, 0] < -.07) & (m[:, 0] * OLD[name][0] > 0)  # what is left under the fender's lip
    return out
arch = arches(P, F); well = arches(P2, F2) & ~(ruby | glass | popup | marker | pipe)
dark = (floor | arch) & ~light
up = np.array([0, LIFT, 0])
dark |= ~light & (m1[:, 2] < -1.8) & (m1[:, 1] < .27) & (a1 < .28)  # behind and inside the pipes
add('Body', 'Candy apple red', P + up, F[~light & ~dark], UV[~light & ~dark])
add('Body', 'Recess shadow', P + up, F[dark])
add('Body', 'Recess shadow', P2 + up, F2[well])
add('Glass', 'Smoked graphite', P2 + up, F2[glass])
add('Lamps', 'Tail light ruby', P2 + up, F2[ruby & ~marker])
add('Lamps', 'LED ivory headlamp', P2 + up, F2[popup])
add('Lamps', 'Side marker', P2 + up, F2[marker])
add('Pipes', 'Aluminium', P2 + up, F2[pipe])
add('Trim', 'Painted trim', P2 + up, F2[trim & ~well], UV2[trim & ~well])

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
for name, (x, y, z, camber) in OLD.items():  # a liner over each tyre: the skin was open where the wheel grew out of it
    a = np.linspace(-.35, np.pi + .35, 25); inner, outer = .44, .05
    p = np.concatenate([np.c_[np.full(25, abs(x) - k), np.sin(a) * (.664 - LIFT - y) + y, np.cos(a) * .35 + z] for k in (inner, outer)]); i = np.arange(24)
    f = np.r_[np.c_[i, i + 1, i + 26], np.c_[i, i + 26, i + 25]]
    if x < 0: p, f = p * [-1, 1, 1], f[:, ::-1]
    add('Body', 'Recess shadow', p + up, f)
# ---- One wheel
L = .2475 * TYRE / ROUND['RL']
def wheel(name):
    front = name[0] == 'F'; W = .275 if front else .315; out = HUBS[name]; lip = (.979 if front else 1.052) - abs(out[0]); node = '10 spoke ' + name
    tyre = [(-.004, L - .003), (.0035, L + .012), (.002, L + .026), (-.007, L + .042), (-.021, TYRE - .017), (-.036, TYRE - .006), (-.055, TYRE), (-W + .055, TYRE), (-W + .034, TYRE - .006), (-W + .02, TYRE - .017), (-W + .006, L + .036), (-W, L + .01), (-W + .01, L - .02)]
    barrel = [(-W + .01, L - .02), (-W + .03, L - .036), (-.13, L - .024), (-.108, L - .012)]
    rotor = [(-.150, .158), (-.150, .083), (-.143, .08), (-.143, .0), ]
    disc = [(-.172, .06), (-.172, .160), (-.150, .160), (-.150, .083), (-.139, .079), (-.139, 0)]
    at = np.array([lip, 0, 0]); s = np.sign(out[0])
    def put(mat, p, f, node=node):
        p = p + at
        if s < 0: p, f = p * [-1, 1, 1], f[:, ::-1]
        add((node, out), mat, p, f)
    flip = lambda pf: (pf[0], pf[1][:, ::-1])
    n = len(rim[0]); put('Titanium silver', rim[0].reshape(-1, 3), np.arange(n * 3).reshape(-1, 3)); put('Titanium silver', *flip(turned([(-.034, .2325 * TYRE / ROUND['RL']), (-.016, .2395 * TYRE / ROUND['RL']), (-.002, .2445 * TYRE / ROUND['RL']), (-.002, L)])))
    put('Sport rubber', *flip(turned(tyre[:6]))); put('Tread', *flip(turned(tyre[5:9]))); put('Sport rubber', *flip(turned(tyre[8:])))
    put('Inner barrel', *flip(turned(barrel)))
    put('Brake rotor', *flip(turned(disc[::-1], 48)))
    put('Brake caliper', *block(.45, 1.55, .105, .178, -.188, -.134))
for name in HUBS: wheel(name)

# ---- Write
MATERIALS = {  # linear colour, roughness, metalness: the same as on the C5 before
    'Candy apple red': ((.509, 0, .0075), .24, .62), 'Recess shadow': ((.0021, .0021, .0033), .8, .02), 'Smoked graphite': ((.0116, .0144, .0307), .19, .32),
    'Tail light ruby': ((.665, .0024, .011), .175, .27), 'LED ivory headlamp': ((.74, .75, .79), .16, .53), 'Side marker': ((.55, .004, .008), .2, .2),
    'Aluminium': ((.468, .509, .591), .22, .8), 'Painted trim': None, 'Titanium silver': ((.55, .56, .58), .27, .72), 'Sport rubber': ((.005, .0055, .0104), .64, .015),
    'Tread': ((.0023, .0026, .005), .75, 0), 'Inner barrel': ((.05, .052, .058), .38, .6), 'Brake rotor': ((.122, .125, .145), .4, .71), 'Brake caliper': ((.267, .005, .017), .35, .4)}
buf, views, accs = bytearray(), [], []
def push(data):
    buf.extend(b'\0' * (-len(buf) % 4)); views.append(dict(buffer=0, byteOffset=len(buf), byteLength=len(data))); buf.extend(data); return len(views) - 1
def number(a, kind, code, span=False):
    accs.append(dict(bufferView=push(a.tobytes()), componentType=code, count=len(a), type=kind, **(dict(min=a.min(0).tolist(), max=a.max(0).tolist()) if span else {}))); return len(accs) - 1
nodes, meshes, order, total = [], [], list(MATERIALS), 0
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
def small(data, jpg):
    im = cv2.resize(cv2.imdecode(np.frombuffer(data, np.uint8), 1), (1024, 1024), interpolation=cv2.INTER_AREA); return cv2.imencode('.jpg', im, [cv2.IMWRITE_JPEG_QUALITY, 90])[1].tobytes()
images = [dict(bufferView=push(small(d, True)), mimeType='image/jpeg') for d in picture]
images.append(dict(bufferView=push(cv2.imencode('.jpg', np.full((8, 8, 3), 128, np.uint8))[1].tobytes()), mimeType='image/jpeg'))
materials = [dict(name=k, pbrMetallicRoughness=dict(baseColorFactor=[*v[0], 1], roughnessFactor=v[1], metallicFactor=v[2]) if v else dict(baseColorTexture=dict(index=0), metallicRoughnessTexture=dict(index=1))) for k, v in MATERIALS.items()]
materials[0]['normalTexture'] = dict(index=2)  # filled in by shade()
buf.extend(b'\0' * (-len(buf) % 4))
doc = json.dumps(dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, materials=materials, accessors=accs, bufferViews=views, images=images, textures=[dict(source=i) for i in range(3)], buffers=[dict(byteLength=len(buf))])).encode()
doc += b' ' * (-len(doc) % 4)
to = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(__file__).parents[2] / 'models/c5.glb'
to.write_bytes(struct.pack('<III', 0x46546C67, 2, 28 + len(doc) + len(buf)) + struct.pack('<II', len(doc), 0x4E4F534A) + doc + struct.pack('<II', len(buf), 0x4E4942) + bytes(buf))
for node, prims in parts.items(): print(node if isinstance(node, str) else node[0], {m: len(f) for m, _, f, _ in prims})
print(total, 'triangles', to.stat().st_size // 1024, 'KB')
